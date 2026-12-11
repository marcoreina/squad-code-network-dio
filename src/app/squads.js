import { AGENT_PRESETS, OP_CATEGORIES, ROLES, createPresetAgent, opCategoryOf, presetPrompt, retiredPresetName, roleLabel, roleShort } from './catalog.js';
import { feReduced } from './chat.js';
import { conventionLabel, defaultConventions } from './conventions-ui.js';
import { $, E, clone, id, nowISO, pad, toast } from './dom.js';
import { agentIcon, icon } from './icons.js';
import { agentById, autoPortrait, guardMutation, log, opsSig, portrait, project, runner, save, squad, state, timer, ui } from './state.js';
import { closeModal, confirmAction, createOperation, editorTab, invalidateAgentRoutes, openAgentEditor, opsBlock, render } from './views.js';

/* SQUAD STUDIO: every squad has a chain of command — 1 COMANDANTE, 2 RECONHECEDORES (1 ADR + 1 PRD) and N OPERADORES.
   Operations use one whole squad and mirror its members in p.agentIds / p.commanderId (applySquad), so the runner and the map keep reading the project. */
export const SQUAD_SLOTS={commander:{label:'COMANDANTE',short:'CMD',role:'commander'},adr:{label:'RECONHECEDOR ADR',short:'ADR',role:'architect'},prd:{label:'RECONHECEDOR PRD',short:'PRD',role:'po'},op:{label:'OPERADOR',short:'OPS',role:'backend'}};
export const slotFits=(slot,a)=>!!a&&(slot==='op'?a.role!=='commander':a.role===SQUAD_SLOTS[slot].role);
export const squadById=id=>state.squads.find(q=>q.id===id);
export const projectsOfSquad=q=>state.projects.filter(p=>p.squadId===q.id);
export const squadMembers=q=>[...new Set([q.commanderId,q.adrId,q.prdId,...(q.operatorIds||[])].filter(x=>x&&agentById(x)))];
export const squadCommanderOk=q=>!!q&&agentById(q.commanderId)?.role==='commander';
export function squadMissing(q,withName=true){const m=[];if(withName&&!String(q.name||'').trim())m.push('nome');if(!slotFits('commander',agentById(q.commanderId)))m.push('comandante');if(!slotFits('adr',agentById(q.adrId)))m.push('agente de ADR');if(!slotFits('prd',agentById(q.prdId)))m.push('agente de PRD');if(!(q.operatorIds||[]).some(x=>slotFits('op',agentById(x))))m.push('ao menos 1 operador');return m;}
export const squadComplete=q=>!squadMissing(q).length;
export function squadSlotsOf(agentId){const out=[];for(const q of state.squads){if(q.commanderId===agentId)out.push({squad:q,slot:'commander'});if(q.adrId===agentId)out.push({squad:q,slot:'adr'});if(q.prdId===agentId)out.push({squad:q,slot:'prd'});if((q.operatorIds||[]).includes(agentId))out.push({squad:q,slot:'op'});}return out.map(h=>({...h,label:SQUAD_SLOTS[h.slot].label}));}
// A new agent created on the map joins its squad: operator, or the ADR/PRD seat when it is free; a second commander has no seat (null).
export function squadJoinSlot(q,a){if(a.role==='commander')return squadCommanderOk(q)?null:'commander';if(a.role==='architect'&&!slotFits('adr',agentById(q.adrId)))return 'adr';if(a.role==='po'&&!slotFits('prd',agentById(q.prdId)))return 'prd';return 'op';}
export function squadJoin(q,slot,agentId){if(slot==='op'){q.operatorIds=(q.operatorIds||[]).filter(x=>x!==agentId).concat(agentId);}else if(SQUAD_SLOTS[slot])q[slot+'Id']=agentId;}
export function applySquad(p,q){q.agentIds=squadMembers(q);const next=q.agentIds;p.agentIds.filter(a=>!next.includes(a)).forEach(a=>invalidateAgentRoutes(p,a));p.squadId=q.id;p.agentIds=[...next];p.commanderId=squadCommanderOk(q)?q.commanderId:'';}
export function syncSquad(q){q.agentIds=squadMembers(q);projectsOfSquad(q).forEach(p=>applySquad(p,q));}

/* ---------- draft + selection state ---------- */
export const blankSquad=()=>({id:id('squad'),name:'',commanderId:'',adrId:'',prdId:'',operatorIds:[],agentIds:[],createdAt:nowISO(),isNew:true});
export function squadDraft(){
 const d=ui.squadDraft;if(d&&(d.isNew||(d.id===ui.squadSel&&squadById(d.id))))return d;
 const q=squadById(ui.squadSel)||state.squads[0];ui.squadSel=q?.id||null;ui.squadDraft=q?{...clone(q),isNew:false}:null;return ui.squadDraft;
}
export const squadDirty=d=>{if(!d)return false;if(d.isNew)return true;const q=squadById(d.id);return !q||JSON.stringify([q.name,q.commanderId,q.adrId,q.prdId,q.operatorIds])!==JSON.stringify([d.name.trim().toUpperCase(),d.commanderId,d.adrId,d.prdId,d.operatorIds]);};
export function openSquadStudio(squadId){
 if(ui.modal)closeModal();
 if(squadId&&squadById(squadId)&&ui.squadSel!==squadId){ui.squadSel=squadId;ui.squadDraft=null;ui.squadPick=null;ui.opPending=null;}
 if(!ui.squadDraft?.isNew&&!squadById(ui.squadSel))ui.squadSel=squadById(project().squadId)?.id||state.squads[0]?.id||null;
 ui.view='squads';render();
}
export function newSquad(){
 if(!guardMutation())return;if(state.squads.length>=30)return toast('Limite de 30 squads por workspace.','error');
 ui.squadDraft=blankSquad();ui.squadPick=null;if(ui.modal)closeModal();ui.view='squads';render();$('#squadName')?.focus();
}
export function selectSquad(squadId){if(!squadById(squadId))return;ui.squadSel=squadId;ui.squadDraft=null;ui.squadPick=null;ui.opPending=null;render();}
export function assignSlot(d,slot,index,agentId){
 if(slot==='commander')d.commanderId=agentId;else if(slot==='adr')d.adrId=agentId;else if(slot==='prd')d.prdId=agentId;
 else{d.operatorIds=d.operatorIds.filter(x=>x!==agentId);if(index>=0&&index<d.operatorIds.length)d.operatorIds[index]=agentId;else d.operatorIds.push(agentId);}
 if(slot!=='op')d.operatorIds=d.operatorIds.filter(x=>x!==agentId);
 ui.squadFlash=slot+':'+(slot==='op'?Math.max(0,index>=0?index:d.operatorIds.length-1):0);
}

/* ---------- selector options (MGS-style item strip) ---------- */
export function pickOptions(slot,index){
 const d=squadDraft(),current=slot==='commander'?d.commanderId:slot==='adr'?d.adrId:slot==='prd'?d.prdId:d.operatorIds[index]||'';
 const taken=new Set(squadMembers(d).filter(x=>x!==current)),items=[],names=new Set();
 const cat=slot==='op'?OP_CATEGORIES.find(c=>c.key===ui.squadPick?.cat):null;
 if(slot==='op'&&!cat){
  const free=a=>slotFits('op',a)&&!taken.has(a.id);
  for(const c of OP_CATEGORIES){const extra=state.agents.filter(a=>c.roles.includes(a.role)&&free(a)&&!c.presets.some(p=>p.name===a.name));if(!c.presets.length&&!extra.length)continue;
   const subs=c.presets.map((p,i)=>i===0?'Generalista':p.specialty||ROLES[p.role].label);
   items.push({kind:'category',cat:c.key,name:c.label.toUpperCase(),icon:c.icon,photo:'',role:`${c.presets.length+extra.length} ${c.presets.length+extra.length===1?'AGENTE':'AGENTES'} NESTA CATEGORIA`,description:c.description+(subs.length?` Opções: ${subs.join(', ')}.`:''),tag:'CATEGORIA',prompt:''});}
  const cursor=Math.max(0,items.findIndex(it=>it.cat===opCategoryOf(agentById(current)?.role)));
  return{items,cursor,current};
 }
 for(const [pi,p] of (cat?cat.presets:AGENT_PRESETS[slot]).entries()){const a=state.agents.find(x=>x.name===p.name);names.add(p.name);if(a&&!slotFits(slot,a))continue;if(a&&taken.has(a.id)){if(cat&&pi===0)items.push({kind:'taken',agentId:a.id,name:p.name,photo:portrait(a),icon:agentIcon(a),role:'GENERALISTA / '+ROLES[p.role].label,description:a.description,tag:'GENERALISTA · JÁ NESTA SQUAD',prompt:a.prompt});continue;}items.push({kind:a?'agent':'preset',preset:p,agentId:a?.id||'',name:p.name,photo:a?portrait(a):autoPortrait({name:p.name,role:p.role}),icon:a?agentIcon(a):p.icon,role:cat&&pi===0?'GENERALISTA / '+ROLES[p.role].label:p.specialty?ROLES[p.role].label+' / '+p.specialty:ROLES[p.role].label,description:a?.description||p.description||ROLES[p.role].description,tag:(cat&&pi===0?'GENERALISTA · ':'')+(a?'NO WORKSPACE':'PRÉ-PRONTO'),prompt:a?a.prompt:presetPrompt(p),conv:conventionLabel(a||{conventions:defaultConventions({role:p.role,specialty:p.specialty,icon:p.icon,name:p.name},p.conv)})});}
 for(const a of state.agents)if(!names.has(a.name)&&slotFits(slot,a)&&!taken.has(a.id)&&(!cat||cat.roles.includes(a.role))&&!(retiredPresetName(a.name,a.role)&&a.id!==current))items.push({kind:'agent',agentId:a.id,name:a.name,photo:portrait(a),icon:agentIcon(a),role:roleLabel(a),description:a.description,tag:'NO WORKSPACE',prompt:a.prompt,conv:conventionLabel(a)});
 items.push({kind:'custom',name:'CUSTOMIZADO',icon:'sparkle',role:cat?cat.label+' / novo agente':SQUAD_SLOTS[slot].label,description:'Crie um agente do zero no estúdio: codinome, especialidade, instruções e ferramentas. Ele entra direto nesta posição.',tag:'NOVO AGENTE'});
 const cursor=Math.max(0,items.findIndex(it=>it.agentId&&it.agentId===current));
 return{items,cursor,current};
}
export function openPick(slot,index){
 const d0=squadDraft();if(!d0)return;const i=Number(index),idx=Number.isFinite(i)?i:-1,cur=slot==='op'&&idx>=0?agentById(d0.operatorIds[idx]):null;ui.squadPick={slot,index:idx,cursor:0,cat:null};
 const o=pickOptions(slot,ui.squadPick.index);ui.squadPick.cursor=o.cursor;render();
 requestAnimationFrame(()=>{updateDock(true);($('#sqDock .sq-strip')||$('#sqDock'))?.focus({preventScroll:true});});
}
export const reducedMotionOn=()=>!state.settings.motion||matchMedia('(prefers-reduced-motion: reduce)').matches;
export let dockTyping=null,dockMoving=null;
export function updateDock(instant){
 const pick=ui.squadPick,dock=$('#sqDock');if(!pick||!dock)return;
 const {items}=pickOptions(pick.slot,pick.index);if(!items.length)return;
 pick.cursor=Math.max(0,Math.min(items.length-1,pick.cursor));const it=items[pick.cursor],wrap=dock.querySelector('.sq-strip'),track=dock.querySelector('.sq-strip-track');
 if(wrap&&track){const cards=pick.slot==='op'&&!pick.cat,step=cards?180:102,off=wrap.clientWidth/2-(pick.cursor*step+(cards?85:46));track.style.transition=instant||reducedMotionOn()?'none':'';track.style.transform=`translateX(${off.toFixed(1)}px)`;
  track.querySelectorAll('.sq-item').forEach((el,i)=>{const dist=Math.abs(i-pick.cursor);el.classList.toggle('active',dist===0);el.classList.toggle('near',dist===1);el.classList.toggle('far',dist>1);});
  if(!instant&&!reducedMotionOn()){wrap.classList.add('moving');clearTimeout(dockMoving);dockMoving=setTimeout(()=>wrap.classList.remove('moving'),260);}}
 const title=dock.querySelector('.sq-type'),ico=dock.querySelector('.sq-detail-icon'),tag=dock.querySelector('.sq-detail-tag'),role=dock.querySelector('.sq-detail-role'),desc=dock.querySelector('.sq-detail-desc'),count=dock.querySelector('.sq-count');
 if(ico){ico.innerHTML=it.photo?`<img src="${it.photo}" alt="">`:icon(it.icon);ico.classList.remove('swap');void ico.offsetWidth;ico.classList.add('swap');}
 if(tag)tag.textContent=it.tag;if(role)role.textContent=it.role;if(desc)desc.textContent=it.description||'';if(count)count.textContent=`${pad(pick.cursor+1)} / ${pad(items.length)}`;
 const confirm=dock.querySelector('[data-action="sq-confirm"]');if(confirm)confirm.disabled=it.kind==='taken';confirm.innerHTML=it.kind==='category'?`${icon('chevron')}Ver agentes`:it.kind==='taken'?`${icon('check')}Já na squad`:`${icon(it.kind==='custom'?'plus':'check')}${it.kind==='custom'?'Criar customizado':it.agentId&&it.agentId===pickOptions(pick.slot,pick.index).current?'Manter':'Escolher'}`;
 const pr=dock.querySelector('.sq-detail-prompt');if(pr){const pe=pr.querySelector('.eyebrow');if(pe)pe.textContent='INSTRUÇÕES DO AGENTE'+(it.conv?' · CONVENÇÕES: '+it.conv.toUpperCase():'');pr.hidden=!it.prompt;const t=pr.querySelector('.sq-prompt-text');if(t)t.textContent=it.prompt||'';}
 if(title){clearInterval(dockTyping);if(reducedMotionOn()||instant){title.textContent=it.name;}else{let n=0;title.textContent='';dockTyping=setInterval(()=>{n++;title.textContent=it.name.slice(0,n)+(n<it.name.length?'▌':'');if(n>=it.name.length)clearInterval(dockTyping);},22);}}
}
export function moveCursor(dir){const pick=ui.squadPick;if(!pick)return;const n=pickOptions(pick.slot,pick.index).items.length;pick.cursor=(pick.cursor+dir+n)%n;updateDock();}
export function confirmPick(){
 const pick=ui.squadPick,d=squadDraft();if(!pick||!d)return;const {items}=pickOptions(pick.slot,pick.index),it=items[pick.cursor];if(!it)return;
 if(it.kind==='taken')return toast(`${it.name} já faz parte desta squad. Escolha outra especialidade ou crie um novo agente.`,'error');
 if(it.kind==='category'){toggleOpCategory(it.cat);return;}
 if(it.kind==='custom'){ui.squadSlotPending={slot:pick.slot,index:pick.index};const cr=OP_CATEGORIES.find(c=>c.key===pick.cat)?.roles[0],target=pick.slot==='op'?(cr&&cr!=='architect'?cr:'backend'):SQUAD_SLOTS[pick.slot].role;openAgentEditor(undefined,{role:target});return;}
 let a=it.agentId?agentById(it.agentId):null;if(!a&&it.preset){if(!guardMutation())return;a=state.agents.find(x=>x.name===it.preset.name)||createPresetAgent(it.preset);}
 if(!a)return;if(!slotFits(pick.slot,a))return toast(`${a.name} não pode ocupar a posição de ${SQUAD_SLOTS[pick.slot].label}.`,'error');
 assignSlot(d,pick.slot,pick.index,a.id);ui.squadPick=null;render();
}
// "Ver mais": opens the full agent studio on the Instruções tab (a preset is recruited into the workspace first).
export function pickMore(){
 const pick=ui.squadPick;if(!pick)return;const it=pickOptions(pick.slot,pick.index).items[pick.cursor];if(!it||it.kind==='custom')return;
 let a=it.agentId?agentById(it.agentId):null;if(!a&&it.preset){if(!guardMutation())return;a=state.agents.find(x=>x.name===it.preset.name)||createPresetAgent(it.preset);if(a)render();}
 if(!a)return;openAgentEditor(a.id);editorTab('prompt');
}
// Click centers an item; a double click picks it. The slide waits for the double-click window so the second click hits the same item.
export let sqClick=null;
export function clickPickItem(i){
 if(!ui.squadPick)return;
 if(sqClick&&sqClick.i===i&&performance.now()-sqClick.t<400){clearTimeout(sqClick.timer);sqClick=null;ui.squadPick.cursor=i;confirmPick();return;}
 clearTimeout(sqClick?.timer);sqClick={i,t:performance.now(),timer:setTimeout(()=>{sqClick=null;if(ui.squadPick){ui.squadPick.cursor=i;updateDock();}},230)};
}
// Specialty card inside the sliding strip (step 1 of the operator pop-up).
export function opCategoryItemHTML(it,i){
 const def=OP_CATEGORIES.find(c=>c.key===it.cat),chips=(def?.presets||[]).map((p,k)=>k===0?'Generalista':p.specialty||ROLES[p.role].label),cur=agentById(ui.squadPick?.index>=0?squadDraft()?.operatorIds[ui.squadPick.index]:''),isCur=cur&&opCategoryOf(cur.role)===it.cat;
 return`<button type="button" class="sq-item category" data-action="sq-cursor" data-i="${i}" aria-label="${E(it.name)}">${isCur?'<em class="sq-cat-now">ATUAL</em>':''}<span class="sq-cat-medal">${icon(it.icon)}</span><strong>${E(it.name)}</strong><small>${E(it.role)}</small><span class="sq-cat-chips">${chips.slice(0,4).map(t=>`<i>${E(t)}</i>`).join('')}${chips.length>4?`<i>+${chips.length-4}</i>`:''}</span></button>`;
}
export function toggleOpCategory(key){
 const pick=ui.squadPick;if(!pick||pick.slot!=='op'||pick.cat===key)return;
 pick.cat=key;const o=pickOptions('op',pick.index);pick.cursor=o.items.findIndex(it=>it.agentId&&it.agentId===o.current);if(pick.cursor<0)pick.cursor=0;
 render();requestAnimationFrame(()=>{updateDock(true);$('#sqDock .sq-strip')?.focus({preventScroll:true});});
}
export function pickBack(){const pick=ui.squadPick;if(!pick||pick.slot!=='op'||!pick.cat)return;const key=pick.cat;pick.cat=null;pick.cursor=Math.max(0,pickOptions('op',pick.index).items.findIndex(i=>i.cat===key));render();requestAnimationFrame(()=>{updateDock(true);$('#sqDock .sq-strip')?.focus({preventScroll:true});});}
export function removeOperator(){const pick=ui.squadPick,d=squadDraft();if(!pick||!d||pick.slot!=='op'||pick.index<0)return;d.operatorIds.splice(pick.index,1);ui.squadPick=null;render();}

/* ---------- page ---------- */
export function sqNode(d,slot,index=-1){
 const agentId=slot==='commander'?d.commanderId:slot==='adr'?d.adrId:slot==='prd'?d.prdId:d.operatorIds[index],a=agentById(agentId),pick=ui.squadPick,picking=pick&&pick.slot===slot&&(slot!=='op'||pick.index===index),flash=ui.squadFlash===slot+':'+(slot==='op'?index:0);
 const add=slot==='op'&&index<0,ok=a&&slotFits(slot,a);
 return`<button type="button" class="sq-node sq-${slot} ${ok?'filled':'empty'} ${add?'add':''} ${picking?'picking':''} ${flash?'flash':''}" data-action="sq-pick" data-slot="${slot}" data-index="${index}" aria-label="${add?'Adicionar operador':E(SQUAD_SLOTS[slot].label+(a?': '+a.name:': vazio'))}"><span class="sq-ring ${ok&&state.settings.squadNodes==='photo'?'photo':''}">${ok?(state.settings.squadNodes==='photo'?`<img src="${portrait(a)}" alt="">`:icon(agentIcon(a))):icon(add?'plus':'lock')}</span><span class="sq-node-label"><strong>${ok?E(a.name):add?'ADICIONAR':'VAZIO'}</strong><small>${ok?E(slot==='commander'?'COMANDANTE':roleShort(a)+' / '+(slot==='op'?roleLabel(a):SQUAD_SLOTS[slot].short)):E(add?'OPERADOR':SQUAD_SLOTS[slot].label)}</small></span></button>`;
}
export function squadTreeHTML(d){
 const ops=d.operatorIds.map((_,i)=>sqNode(d,'op',i)).join('');
 const photo=state.settings.squadNodes==='photo';
 return`<button type="button" class="sq-view-toggle ${photo?'on':''}" data-action="sq-node-view" data-view="${photo?'icon':'photo'}" aria-pressed="${photo}" aria-label="${photo?'Mostrar ícones dos agentes':'Mostrar fotos dos agentes'}" title="${photo?'Mostrar ícones':'Mostrar fotos'}">${icon(photo?'layers':'eye')}</button><div class="sq-tree"><div class="sq-band sq-band-cmd"><div class="sq-band-label"><span>01 / COMANDO</span><small>RECEBE O BRIEFING, TOMA DECISÕES E DELEGA</small></div><div class="sq-row">${sqNode(d,'commander')}</div></div><div class="sq-band"><div class="sq-band-label"><span>02 / INTELIGÊNCIA</span><small>TRANSFORMA REQUISITOS E CONTEXTO EM PLANO DE MISSÃO</small></div><div class="sq-row"><div class="sq-bus">${sqNode(d,'adr')}${sqNode(d,'prd')}</div></div></div><div class="sq-band"><div class="sq-band-label"><span>03 / OPERADORES</span><small>EXECUTA TECNICAMENTE A MISSÃO · ${pad(d.operatorIds.length)} OPERADOR(ES)</small></div><div class="sq-row"><div class="sq-bus">${ops}${sqNode(d,'op')}</div></div></div></div>`;
}
// Build-in of the command tree when the studio opens or shows another squad: the commander lights up, the trunk runs down
// (with a spark on its tip) and, as it reaches each band, the band line, its label and bus draw out and the nodes pop in after
// their stubs. The timeline goes into CSS custom properties, synced to the real layout; .sq-build is dropped at the end so the
// ambient pulses take over again.
export function sqBuild(){
 // Dropped first: a replay on the same element (or reduced motion mid-build) must not inherit the running build.
 clearTimeout(ui.sqBuildTimer);const tree=$('#sqTree .sq-tree');if(!tree)return;tree.classList.remove('sq-build');if(feReduced())return;
 const TOP=70,T0=380,TRUNK=900,span=Math.max(1,tree.offsetHeight-90-TOP),at=y=>T0+Math.min(1,Math.max(0,(y-TOP)/span))*TRUNK,tb=tree.getBoundingClientRect();let end=0;
 const set=(el,k,v,unit='ms')=>{el.style.setProperty(k,Math.round(v)+unit);if(unit==='ms')end=Math.max(end,v);};
 set(tree,'--sq-trunk-d',T0);set(tree,'--sq-trunk-t',TRUNK);set(tree,'--sq-span',span,'px');
 tree.querySelectorAll('.sq-band').forEach((band,i)=>{
  const hit=i?at(band.offsetTop):0,label=band.querySelector('.sq-band-label'),bus=band.querySelector('.sq-bus');
  set(band,'--sq-line',hit);if(label)set(label,'--sq-d',i?hit+60:60);
  if(!bus){const n=band.querySelector('.sq-node');if(n)set(n,'--sq-pop',120);return;}
  const r=bus.getBoundingClientRect(),cx=r.left+r.width/2,half=Math.max(1,r.width/2-48),dur=Math.min(700,Math.max(260,half*2.2)),t=at(r.top-tb.top);
  set(bus,'--sq-d',t);set(bus,'--sq-bus-t',dur);
  bus.querySelectorAll(':scope>.sq-node').forEach(n=>{const nr=n.getBoundingClientRect(),stub=t+Math.min(1,Math.abs(nr.left+nr.width/2-cx)/half)*dur;set(n,'--sq-stub',stub);set(n,'--sq-pop',stub+140);});
 });
 void tree.offsetWidth;tree.classList.add('sq-build');ui.sqBuildTimer=setTimeout(()=>tree.classList.remove('sq-build'),end+1100);
}
export function squadDockHTML(){
 const pick=ui.squadPick;if(!pick)return'';const {items}=pickOptions(pick.slot,pick.index),editing=pick.slot==='op'&&pick.index>=0;
 return`<div class="sq-pop-backdrop" data-action="sq-close"></div><section class="sq-dock sq-pop" id="sqDock" role="dialog" aria-modal="true" aria-label="Selecionar agente"><div class="sq-dock-head">${pick.slot==='op'&&pick.cat?`<button type="button" class="sq-back" data-action="sq-back" aria-label="Voltar para as especialidades">${icon('back')}Especialidades</button>`:''}<span class="eyebrow">SELECIONAR / ${E(pick.slot==='op'?(pick.index<0?'NOVO OPERADOR':'OPERADOR')+' / '+(pick.cat?(OP_CATEGORIES.find(c=>c.key===pick.cat)?.label||'').toUpperCase():'ESPECIALIDADE'):SQUAD_SLOTS[pick.slot].label)}</span><span class="sq-count"></span><button type="button" class="icon-button small" data-action="sq-close" aria-label="Fechar seletor">${icon('close')}</button></div><div class="sq-strip-wrap"><button type="button" class="sq-arrow" data-action="sq-move" data-dir="-1" aria-label="Anterior">${icon('back')}</button><div class="sq-strip${pick.slot==='op'&&!pick.cat?' cats':''}" tabindex="0" role="listbox" aria-label="Opções para a posição"><div class="sq-strip-track">${items.map((it,i)=>it.kind==='category'?opCategoryItemHTML(it,i):`<button type="button" class="sq-item ${it.kind}" data-action="sq-cursor" data-i="${i}" aria-label="${E(it.name)}"><span class="sq-item-photo">${it.photo?`<img src="${it.photo}" alt="">`:icon(it.icon)}</span><small>${E(it.name)}</small></button>`).join('')}</div></div><button type="button" class="sq-arrow" data-action="sq-move" data-dir="1" aria-label="Próximo">${icon('arrow')}</button></div><div class="sq-detail"><div class="sq-detail-icon"></div><div class="sq-detail-text"><span class="sq-detail-tag eyebrow"></span><h3 class="sq-type"></h3><span class="sq-detail-role"></span><p class="sq-detail-desc"></p><div class="sq-detail-prompt"><span class="eyebrow">INSTRUÇÕES DO AGENTE</span><p class="sq-prompt-text"></p><button type="button" class="link-button" data-action="sq-more">VER MAIS ${icon('chevron')}</button></div></div><div class="sq-detail-actions"><button type="button" class="btn primary" data-action="sq-confirm"></button>${editing?`<button type="button" class="btn danger" data-action="sq-remove">${icon('trash')}Remover</button>`:''}</div></div><p class="hint">Use ← → para navegar, Enter para escolher e Esc para fechar.</p></section>`;
}
export function renderSquadsPage(){
 const root=$('#squadsView');if(!root)return;
 if(!root.querySelector('#sqList')){['sqList','sqHead','sqStatus','sqTree','sqPopRoot'].forEach(k=>delete opsSig[k]);root.innerHTML=`<div class="home-inner ops-inner"><header class="home-head"><div><div class="eyebrow">SQUAD CODE / CADEIA DE COMANDO</div><h1>SQUAD <span>STUDIO.</span></h1><p>Toda squad tem 1 comandante, 2 reconhecedores (ADR e PRD) e operadores especialistas. Clique em uma posição da árvore para escolher o agente.</p></div><div class="flex wrap home-actions"><button class="btn primary" data-action="squad-new">${icon('squad')}Nova squad</button></div></header><div class="ops-layout"><aside class="ops-list" id="sqList" aria-label="Squads"></aside><div class="ops-main"><div id="sqHead"></div><div id="sqStatus"></div><section class="ops-section sq-stage" id="sqTree" aria-label="Hierarquia da squad"></section></div></div></div>`;}
 const d=squadDraft();
 opsBlock('sqList',JSON.stringify([ui.squadSel,!!d?.isNew,state.squads.map(q=>[q.id,q.name,squadMembers(q),projectsOfSquad(q).length]),state.agents.map(a=>[a.id,a.name,a.icon,a.role])]),()=>`<div class="ops-list-head"><span>SQUADS</span><span>${pad(state.squads.length)}</span></div>${state.squads.map(q=>`<button class="ops-item squad-card ${!d?.isNew&&q.id===ui.squadSel?'active':''}" data-action="squad-select" data-id="${E(q.id)}" aria-pressed="${!d?.isNew&&q.id===ui.squadSel}">${squadCardInner(q)}</button>`).join('')}<button class="ops-item new ${d?.isNew?'active':''}" data-action="squad-new">${icon('plus')}<strong>NOVA SQUAD</strong></button>`);
 if(!d){['sqHead','sqStatus','sqTree','sqPopRoot'].forEach(k=>opsBlock(k,'none',()=>k==='sqTree'?`<div class="mission-empty">Nenhuma squad ainda. Crie a primeira: nome, comandante, ADR, PRD e operadores.</div>`:''));return;}
 opsBlock('sqHead',JSON.stringify([d.id,d.isNew]),()=>`<form id="squadForm" class="sq-name-form" novalidate><label for="squadName" class="eyebrow">${d.isNew?'NOVA SQUAD / NOME OBRIGATÓRIO':'NOME DA SQUAD'}</label><input id="squadName" name="name" value="${E(d.name)}" maxlength="60" placeholder="Ex.: SQUAD ALPHA" autocomplete="off"></form>`);
 renderSquadStatus(d);
 opsBlock('sqTree',JSON.stringify([state.settings.squadNodes,d.id,d.commanderId,d.adrId,d.prdId,d.operatorIds,ui.squadPick&&[ui.squadPick.slot,ui.squadPick.index],ui.squadFlash,state.agents.map(a=>[a.id,a.name,a.icon,a.role,a.image.length])]),()=>squadTreeHTML(d));
 ui.squadFlash=null;
 // Opening the studio or showing another squad (a new draft included) plays the tree's build-in once.
 if(ui.sqShown!==d.id){ui.sqShown=d.id;sqBuild();}
 const pick=ui.squadPick,had=opsSig.sqPopRoot;
 opsBlock('sqPopRoot',pick?JSON.stringify([d.id,pick.slot,pick.index,pick.cat,pickOptions(pick.slot,pick.index).items.map(i=>[i.kind,i.name,i.agentId,i.icon,i.photo?.length])]):'',squadDockHTML);
 if(pick)requestAnimationFrame(()=>updateDock(true));
}
export function renderSquadStatus(d){
 const miss=squadMissing(d),ops=d.isNew?[]:projectsOfSquad(d),dirty=squadDirty(d),forOp=d.isNew?ui.opPending?.name||'':'';
 opsBlock('sqStatus',JSON.stringify([d.id,d.isNew,miss,ops.map(p=>p.code),dirty,forOp]),()=>`<div class="sq-status"><div class="ops-badges">${forOp?`<span class="tag accent">${icon('project')}PARA A OPERAÇÃO ${E(forOp.toUpperCase())}</span>`:''}${miss.length?`<span class="tag sq-warn">${icon('info')}FALTA: ${E(miss.join(', ').toUpperCase())}</span>`:'<span class="tag accent">SQUAD COMPLETA</span>'}${dirty&&!d.isNew?'<span class="tag sq-dirty">ALTERAÇÕES NÃO SALVAS</span>':''}${ops.map(p=>`<span class="tag">${E(p.code)} / ${E(p.name)}</span>`).join('')}</div><div class="flex wrap">${d.isNew?`<button class="btn" type="button" data-action="squad-cancel-new">Cancelar</button>`:`${dirty?`<button class="btn" type="button" data-action="squad-discard">Descartar</button>`:''}<button class="btn danger" type="button" data-action="squad-delete" data-id="${E(d.id)}">${icon('trash')}Excluir</button>`}<button class="btn primary" type="submit" form="squadForm">${icon('check')}${d.isNew?forOp?'Criar squad e operação':'Criar squad':'Salvar squad'}</button></div></div>`);
}
export function saveSquad(){
 if(!guardMutation())return;const d=squadDraft();if(!d)return;
 const name=String($('#squadName')?.value??d.name).trim().replace(/\s+/g,' ').toUpperCase();d.name=name;
 const miss=squadMissing(d);if(miss.length){if(miss.includes('nome'))$('#squadName')?.focus();return toast(`Squad incompleta. Falta: ${miss.join(', ')}.`,'error');}
 if(state.squads.some(x=>x.id!==d.id&&x.name.toUpperCase()===name)){$('#squadName')?.focus();return toast(`Já existe uma squad chamada ${name}.`,'error');}
 const isNew=d.isNew,q=isNew?{id:d.id,createdAt:d.createdAt}:squadById(d.id);if(!q)return;
 Object.assign(q,{name,commanderId:d.commanderId,adrId:d.adrId,prdId:d.prdId,operatorIds:[...new Set(d.operatorIds.filter(x=>slotFits('op',agentById(x))))]});q.agentIds=squadMembers(q);
 if(isNew)state.squads.push(q);ui.squadSel=q.id;ui.squadDraft=null;ui.squadPick=null;syncSquad(q);
 log(`Squad ${q.name} ${isNew?'criada':'atualizada'}.`,'system');if(isNew&&ui.opPending)return createOperation(ui.opPending.name,q,`Squad ${q.name} e operação ${ui.opPending.name} criadas. Escreva o briefing ou abra o Agent Teams para co-escrever com a squad.`);save();render();toast(isNew?'Squad criada. Associe-a a uma operação em Projetos.':projectsOfSquad(q).length?'Squad salva. As operações que usam esta squad foram atualizadas.':'Squad salva.');
}
export function deleteSquad(squadId){
 if(!guardMutation())return;const q=squadById(squadId);if(!q)return;const ops=projectsOfSquad(q);
 if(ops.length)return toast(`A squad ${q.name} está em uso por ${ops.map(p=>p.name).join(', ')}. Associe outra squad a essas operações antes de excluir.`,'error');
 confirmAction('EXCLUIR SQUAD',`Excluir a squad ${q.name}? Os agentes continuam no workspace.`,()=>{state.squads=state.squads.filter(x=>x.id!==q.id);if(ui.squadSel===q.id)ui.squadSel=state.squads[0]?.id||null;ui.squadDraft=null;ui.squadPick=null;log(`Squad ${q.name} excluída.`,'system');save();render();toast('Squad excluída.');},'Excluir squad',true);
}
/* Compact card used on the home page, the Studio list and the operation squad picker: the chain of command as icons. */
export function squadCardInner(q){
 const c=agentById(q.commanderId),adr=agentById(q.adrId),prd=agentById(q.prdId),ops=(q.operatorIds||[]).map(agentById).filter(Boolean),n=projectsOfSquad(q).length,miss=squadMissing(q);
 const chip=(a,slot)=>a?`<i class="sq-chip ${slot}" title="${E(a.name)} / ${E(SQUAD_SLOTS[slot].label)}">${icon(agentIcon(a))}</i>`:`<i class="sq-chip empty" title="${E(SQUAD_SLOTS[slot].label)}: vazio">${icon('lock')}</i>`;
 return`<span class="squad-card-top"><i class="sq-chip lead ${c?'':'empty'}">${icon(c?agentIcon(c):'lock')}</i><span class="grow"><strong>${E(q.name)}</strong><small>${c?`${icon('crown')} ${E(c.name)}`:'SEM COMANDANTE'}</small></span></span><span class="sq-chain">${chip(adr,'adr')}${chip(prd,'prd')}<span class="sq-chain-sep"></span>${ops.slice(0,6).map(a=>chip(a,'op')).join('')}${ops.length>6?`<em>+${ops.length-6}</em>`:''}${ops.length?'':'<em>SEM OPERADORES</em>'}</span><span class="squad-card-meta">${miss.length?`<b class="sq-inc">INCOMPLETA</b> · `:''}1 CMD · 2 REC · ${ops.length} OPS · ${n} ${n===1?'OPERAÇÃO':'OPERAÇÕES'}</span>`;
}
export function homeSquadsHTML(){return state.squads.map(q=>`<button class="home-squad squad-card" data-action="squad-open" data-id="${E(q.id)}">${squadCardInner(q)}</button>`).join('')+`<button class="home-squad new" data-action="squad-new">${icon('plus')}<strong>Nova squad</strong><small>Comandante, ADR, PRD e operadores.</small></button>`;}
export function squadPickerHTML(p){return`<div class="field full"><span class="label">SQUAD DA OPERAÇÃO</span><div class="squad-pick-grid">${state.squads.map(q=>{const miss=squadMissing(q,false);return`<label class="squad-pick ${miss.length?'incomplete':''}" ${miss.length?`title="Squad incompleta: falta ${E(miss.join(', '))}"`:''}><input type="radio" name="squadId" value="${E(q.id)}" ${p.squadId===q.id?'checked':''} ${miss.length?'disabled':''}><span class="squad-card">${squadCardInner(q)}</span></label>`;}).join('')}</div><span class="hint">Obrigatório. A operação usa a squad inteira: comandante, reconhecedores e operadores. Squads incompletas não podem ser escolhidas; complete-as no Squad Studio.</span></div>`;}
