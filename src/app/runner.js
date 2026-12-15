import { BRIDGE_TOKEN, bridgeFetch, executeLiveStep, handleRunEvent, liveMode, newConsole, refreshConsole, runMeta, runOptionsFor, runtime, streamRun } from './bridge.js';
import { ROLES, SCOPES, STATUS, roleLabel } from './catalog.js';
import { CHAT_RUN, chatClean, feWait, lenientJSON, parseCoWrite, soulBlock } from './chat.js';
import { agentSystemPrompt } from './conventions-ui.js';
import { $, E, clock, id, nowISO, renderMarkdown, slugOf, toast } from './dom.js';
import { icon } from './icons.js';
import { squadById } from './squads.js';
import { activeFeature, agentById, agentSlug, bootMemory, currentSprint, diskSync, featureById, guardMutation, log, portrait, project, projectDirLabel, recordHandoff, runner, save, setRunner, setTimer, sprintById, sprintCode, sprintFeatures, sprintOf, squad, state, timer, ui } from './state.js';
import { cancelButton, closeModal, depsReady, emptyPanel, goView, openFeatures, openOpsFeature, openOpsSection, refreshBlocked, refreshFeatureModal, render, runGate, showModal } from './views.js';

// Specialists of the same family can take a scope's step (e.g. a Node.js dev covers the backend step).
export const ROLE_FAMILY={backend:['backend','node','java','dotnet','dba'],frontend:['frontend','react','angular']};
export function scopeRoles(scope){return({setup:['architect','backend','frontend','qa'],fullstack:['po','architect','backend','frontend','qa'],backend:['po','architect','backend','qa'],frontend:['po','architect','frontend','qa'],mobile:['po','architect','mobile','qa']})[scope]||[scope];}
export function routeFor(f){
 const roles=scopeRoles(f.scope);
 const members=squad(),route=[],missing=[];
 for(const role of roles){const fam=ROLE_FAMILY[role]||[role],a=fam.map(r=>members.find(m=>m.role===r)).find(Boolean);if(a)route.push(a.id);else missing.push(ROLES[role].label);}
 // A preference is advisory and cannot produce recursive routing or leave the project.
 for(const agentId of [...route]){const a=agentById(agentId),next=agentById(a?.nextId);if(next&&members.some(x=>x.id===next.id)&&!route.includes(next.id)){const qa=route.findIndex(id=>agentById(id)?.role==='qa');route.splice(qa>=0?qa:route.length,0,next.id);}}
 return{featureId:f.id,route,missing};
}
export function openDistribution(scope=null){
 if(!guardMutation())return;const p=project(),commander=agentById(p.commanderId),sp=sprintById(scope?.sprintId,p),only=scope?.featureId?featureById(scope.featureId):null;if(!sp&&!only)scope=null;
 if(!commander||commander.role!=='commander'||!p.agentIds.includes(commander.id))return toast('A squad da operação precisa de um comandante.','error');
 if(!p.briefing.trim())return toast('Escreva o briefing antes de distribuir features.','error');
 const sIdx=f=>p.sprints.indexOf(sprintOf(f,p)),pending=p.features.filter(f=>!['done','review'].includes(f.status)&&(!sp||sprintOf(f,p)===sp)&&(!only||f===only)).sort((a,b)=>(sIdx(a)-sIdx(b))||(b.setup-a.setup)||a.priority.localeCompare(b.priority));
 const scopeLabel=only?`${only.key} / ${only.title}`:sp?sp.name:'';
 if(!pending.length)return toast(scopeLabel?`${scopeLabel}: não há features pendentes de distribuição.`:p.features.length?'Não há features pendentes de distribuição. Revise as entregas.':'Adicione features ao projeto antes de distribuir.','error');
 const plan=pending.map(routeFor),valid=plan.filter(x=>!x.missing.length);
 const body=`<div class="state-bar">${icon('crown')}<strong>${E(commander.name)}</strong><span>BRIEFING RECEBIDO / ${scopeLabel?E(scopeLabel.toUpperCase())+' / ':''}${pending.length} FEATURE${pending.length>1?'S':''} ANALISADA${pending.length>1?'S':''}</span></div><p class="prose" style="margin-bottom:18px;font-size:12px">O comandante propõe esta sequência de especialistas a partir do escopo. A distribuição abaixo e determinística: nenhum modelo de IA foi consultado.</p><div style="overflow:auto"><table class="plan-table"><thead><tr><th>FEATURE</th><th>PRIORIDADE</th><th>ROTA DE EXECUÇÃO / HANDOFF</th></tr></thead><tbody>${plan.map(item=>{const f=featureById(item.featureId);return`<tr><td><span class="plan-key">${E(f.key)}</span>${E(f.title)}<small class="plan-sprint">${E(sprintCode(sprintOf(f,p),p))} / ${E(sprintOf(f,p)?.name||'')}</small></td><td><span class="priority ${f.priority.toLowerCase()}">${f.priority}</span></td><td><div class="route-pills">${item.route.map(id=>`<span class="tag">${E(agentById(id)?.name)}</span>`).join(icon('arrow'))}</div>${item.missing.length?`<div class="plan-error">Falta no squad: ${E(item.missing.join(', '))}</div>`:!depsReady(f)?`<div class="plan-error">${icon('lock')} Aguarda ${f.dependencies.filter(id=>featureById(id)?.status!=='done').map(id=>E(featureById(id)?.key)).join(', ')}</div>`:'<div class="hint" style="margin-top:6px">Pronta para iniciar.</div>'}</td></tr>`;}).join('')}</tbody></table></div><div class="notice">${icon('info')}Aplicar o plano não inicia a simulação. Features com dependências aguardam aprovação das anteriores. Features sem especialistas suficientes permanecem em A fazer.</div>`;
 ui.opsPlan={plan,html:body,valid:valid.length,total:plan.length,commander:commander.name,scope,scopeLabel};openOpsSection('opsPlan');
}
function assignPlannedRoute(f,route,briefs=[]){
 const sameRoute=route.length===(f.route||[]).length&&route.every((id,i)=>id===f.route[i]);
 f.route=[...route];f.briefs=[...briefs];f.step=0;f.currentAgentId=null;
 if(!sameRoute){f.resumeStep=0;f.resumeSessionId=null;}
 f.status=depsReady(f)?'ready':'blocked';
}
export function applyPlan(run=false){
 const plan=ui.opsPlan?.plan,scope=ui.opsPlan?.scope;if(!guardMutation()||!plan)return;let count=0;
 for(const item of plan){const f=featureById(item.featureId);if(!f||item.missing.length)continue;assignPlannedRoute(f,item.route);count++;}
 log(`Plano aplicado: ${count} features distribuídas entre os especialistas.`,'plan',project().commanderId);ui.opsPlan=null;save();render();if(run&&scope)return startRun(scope);toast(scope?'Plano aplicado. Execute a sprint ou a feature para iniciar os handoffs.':'Plano aplicado. Execute uma sprint ou uma feature para iniciar os handoffs.');
}

/* Operation room: the commander plans the run and the squad talks in a group chat (steps, calls between agents, baton passes).
   Memory only, per project (ui.rooms); logs and handoffs stay the persisted record. */
export const ROOM_MAX=800,roomCalling=new Set();
// With the bridge the room is saved too (POST /api/rooms/:projectId): changed and removed messages, 600 ms after the last change.
export const roomOwner=new WeakMap(),roomSaveQ=new Map();let roomSaveTimer=0;
export function roomQueue(m,pid,removed=false){
 if(!diskSync.on||!m||!pid)return;let q=roomSaveQ.get(pid);if(!q)roomSaveQ.set(pid,q={up:new Map(),rm:new Set()});
 if(removed){q.up.delete(m.id);q.rm.add(m.id);}else{q.rm.delete(m.id);q.up.set(m.id,m);}
 clearTimeout(roomSaveTimer);roomSaveTimer=setTimeout(roomFlush,600);
}
export function roomFlush(leaving=false){
 clearTimeout(roomSaveTimer);roomSaveTimer=0;
 for(const [pid,q] of roomSaveQ){roomSaveQ.delete(pid);
  const url=`/api/rooms/${encodeURIComponent(pid)}`,body=JSON.stringify({seq:ui.rooms?.[pid]?.seq||0,upserts:[...q.up.values()],removes:[...q.rm]});
  if(leaving&&navigator.sendBeacon&&body.length<60000&&navigator.sendBeacon(`${url}?token=${BRIDGE_TOKEN}`,new Blob([body],{type:'application/json'})))continue;
  // A failed save goes back to the queue and leaves with the next change.
  bridgeFetch(url,{method:'POST',body,keepalive:leaving&&body.length<60000}).catch(()=>{for(const [k,m] of q.up)if(!roomSaveQ.get(pid)?.rm.has(k))roomQueue(m,pid);for(const k of q.rm)roomQueue({id:k},pid,true);clearTimeout(roomSaveTimer);roomSaveTimer=0;});}
}
export const COMMANDER_PLAN_SYSTEM=['# Modo planejamento de execução (SQUAD/CODE)','Você é o comandante da squad e vai montar o plano de execução que a pessoa aprova antes de a squad começar. Não execute nada, não use ferramentas e não escreva código.','- Para cada feature listada, defina a rota: a ordem dos colegas que vão trabalhar nela, do primeiro ao último, usando só os codinomes da squad. Você coordena e não entra na rota.','- A rota sugerida é um ponto de partida: mantenha, encurte ou reordene quando o escopo da feature pedir. Quando houver QA na squad, termine com quem verifica a entrega.','- Para cada colega da rota escreva uma instrução curta e concreta (1 ou 2 frases) do que ele entrega naquela feature.','- Primeiro escreva para a squad, em português do Brasil, de 2 a 4 frases no seu jeito: a estratégia e a ordem de ataque. Sem travessões e sem listas longas.','- Termine com UM bloco ```json exatamente neste formato:','{"plan":[{"feature":"F02","route":["CODINOME","CODINOME"],"briefs":{"CODINOME":"instrução"}}]}'].join('\n');
export const CALLED_AGENT_SYSTEM=['# Chamado por um colega (SQUAD/CODE)','Um colega da squad chamou você no meio da etapa dele. Faça só o que ele pediu, dentro da sua especialidade, na pasta do projeto (o diretório de trabalho atual). Não refaça a etapa dele e não avance a rota.','Responda para ele em português do Brasil, de forma objetiva: o que você decidiu ou fez, os arquivos que alterou e o que ele precisa saber para continuar. Não declare testes ou verificações que não executou.'].join('\n');
// Setup of the project (F00): each colleague prepares their part of the base, never a feature.
export const SETUP_BRIEF={architect:'Definir a estrutura do repositório, a stack e as convenções de {f} a partir da arquitetura, das ADRs e das diretrizes, sem implementar features.',backend:'Criar a base do backend em {f}: projeto, dependências, configuração, scripts de build e teste e um endpoint de saúde.',frontend:'Criar a base do frontend em {f}: projeto, dependências, estrutura de pastas, lint e um teste de exemplo.',mobile:'Criar a base do app em {f}: projeto, dependências, estrutura de pastas, lint e um teste de exemplo.',qa:'Verificar {f}: o projeto instala, roda, passa no lint e nos testes com os comandos do README.'};
export const ROLE_BRIEF={po:'Refinar o escopo e os critérios de aceitação de {f} e deixar o handoff claro para quem implementa.',architect:'Definir contratos, fronteiras e decisões técnicas de {f} antes da implementação.',backend:'Implementar a API, as regras de negócio e a persistência de {f}.',frontend:'Implementar a interface de {f} com os estados de carregamento, vazio e erro, integrada à API.',mobile:'Implementar as telas de {f} no app, integradas à API.',qa:'Verificar {f} contra os critérios de aceitação e reportar evidências, lacunas e riscos.'};
export const SIM_WORK={po:['Fechei o escopo e os critérios de aceitação. O handoff já diz o que entra e o que fica de fora.',[['file','Leu docs/project/briefing.md'],['edit','Editou docs/features/{k}/acceptance-criteria.md']]],architect:['Contratos e fronteiras definidos, com a decisão registrada.',[['file','Leu docs/architecture/overview.md'],['edit','Criou docs/architecture/adr/{k}.md']]],backend:['API e validações prontas, com os totais recalculados no servidor.',[['file','Leu docs/features/{k}/spec.md'],['edit','Editou src/api/{k}.ts'],['terminal','Rodou npm test']]],frontend:['Tela pronta, com os estados de carregamento, vazio e erro.',[['file','Leu src/api/{k}.ts'],['edit','Editou src/ui/{k}.tsx'],['terminal','Rodou npm run build']]],qa:['Conferi a entrega contra os critérios e listei as evidências.',[['file','Leu docs/features/{k}/acceptance-criteria.md'],['terminal','Rodou npm test'],['check','Checklist de acessibilidade']]],default:['Minha parte está feita.',[['file','Leu docs/features/{k}/spec.md'],['edit','Editou os arquivos da feature']]]};
export const SIM_CALL={backend:'Antes de fechar a {f}: o contrato da API segue o que ficou decidido ou mudou algo?',frontend:'Qual formato de erro a API da {f} devolve? Quero tratar isso na tela.',default:'Pode confirmar o que ficou combinado para a {f} antes de eu seguir?'};
export function roleFamilyOf(a){const r=a?.role;return Object.entries(ROLE_FAMILY).find(([,list])=>list.includes(r))?.[0]||r;}
export function defaultBrief(a,f){const t=(f.setup?SETUP_BRIEF:ROLE_BRIEF)[roleFamilyOf(a)];return t?t.replace('{f}',`${f.key} (${f.title})`):`Executar a parte de ${roleLabel(a)} em ${f.key} (${f.title}).`;}
export function runControl(){if(!runner)return null;if(runner.phase==='planning')return{icon:'radio',label:'Planejando',busy:true};if(runner.phase==='awaiting')return{icon:'check',label:'Aprovar plano'};return runner.paused?{icon:'play',label:'Retomar'}:{icon:'pause',label:'Pausar'};}
export function roomOf(p=project()){ui.rooms??={};return ui.rooms[p.id]??=roomHydrate(p.id);}
// A project's saved room (#squad-memory, read once): what was live when the page closed ends there (no pending plan, no open call).
export function roomHydrate(pid){
 const r={messages:[],seq:0,typing:null},saved=bootMemory?.rooms?.[pid];if(!saved)return r;delete bootMemory.rooms[pid];
 for(const m of Array.isArray(saved.messages)?saved.messages:[]){if(!m||typeof m.id!=='string'||!/^rm\d+$/.test(m.id))continue;if(m.kind==='plan'&&m.status==='awaiting')m.status='cancelled';if(m.kind==='call'&&m.status==='open')m.status='cancelled';if(m.live)m.live=false;roomOwner.set(m,pid);r.messages.push(m);}
 r.seq=Math.max(Number(saved.seq)||0,...r.messages.map(m=>Number(m.id.slice(2))||0));return r;
}
export function roomAgentName(id){const a=agentById(id);return a?a.name:String(id||'').startsWith('sub:')?String(id).slice(4).toUpperCase():'AGENTE';}
export function roomFace(id,cls=''){const a=agentById(id);return a?`<img class="room-face ${cls}" src="${portrait(a)}" alt="">`:`<span class="room-face ${cls} none">${icon('robot')}</span>`;}
export function roomMetaHTML(m,who,extra=''){const a=agentById(who);return`<div class="room-meta"><strong>${E(m.human?'VOCÊ':roomAgentName(who))}</strong>${a&&!extra?`<span>${E(roleLabel(a))}</span>`:''}${extra}${m.featureKey?`<em>${E(m.featureKey)}</em>`:''}<time>${clock(m.at)}</time></div>`;}
export function roomClip(t,n){t=String(t||'');return t.length>n?t.slice(0,n)+'…':t;}
export function roomMsgHTML(m){
 if(m.kind==='system')return`<div class="room-row system" data-rid="${m.id}"><p class="room-note ${m.tone||''}">${E(m.text)}</p></div>`;
 if(m.kind==='say'){const a=agentById(m.agentId),acts=m.activity||[],shown=acts.slice(-6);return`<div class="room-row say${m.thread?' thread':''}${m.human?' human':''}${a?.role==='commander'?' cmd':''}${m.error?' error':''}" data-rid="${m.id}">${m.human?'<span class="room-face human">VOCÊ</span>':roomFace(m.agentId)}<div class="room-msg">${roomMetaHTML(m,m.agentId)}${m.text?`<div class="room-bubble">${renderMarkdown(m.text)}</div>`:''}${acts.length?`<ul class="room-acts">${acts.length>shown.length?`<li class="more">+${acts.length-shown.length} ações antes</li>`:''}${shown.map(x=>`<li class="${x.error?'error':''}">${icon(x.icon)}<span>${E(x.text)}</span></li>`).join('')}</ul>`:''}</div></div>`;}
 if(m.kind==='call'){const to=m.to?roomAgentName(m.to):(m.toLabel||'SUBAGENTE').toUpperCase(),state=m.status==='open'?'aguardando resposta':m.status==='cancelled'?'encerrada com a operação':m.status==='error'?'a chamada falhou':m.status==='async'?'segue em segundo plano':'respondeu';
  return`<div class="room-row call ${m.status}" data-rid="${m.id}"><div class="room-call"><div class="room-call-faces">${roomFace(m.from)}<span class="room-call-line"><i></i></span>${roomFace(m.to||'sub:'+to)}</div><div class="room-msg">${roomMetaHTML(m,m.from,`<span>chamou</span><strong>${E(to)}</strong>`)}${m.text?`<p class="room-call-ask">${E(roomClip(m.text,900))}</p>`:''}${m.answer?`<div class="room-call-answer"><b>${E(to)} ${state}</b>${renderMarkdown(roomClip(m.answer,1600))}</div>`:`<span class="room-call-state ${m.status}">${state}</span>`}</div></div></div>`;}
 if(m.kind==='baton'){const to=m.to?roomAgentName(m.to):'VOCÊ';return`<div class="room-row baton" data-rid="${m.id}"><div class="room-baton"><div class="room-baton-track">${roomFace(m.from)}<span class="room-baton-run"><i></i></span>${m.to?roomFace(m.to):'<span class="room-face human">VOCÊ</span>'}</div><div class="room-msg">${roomMetaHTML(m,m.from,`<span>passou o bastão para</span><strong>${E(to)}</strong>${m.to?'':'<span>para revisão</span>'}`)}${m.text?`<details class="room-delivery"><summary>Entrega${m.simulated?' simulada':''}</summary><div class="room-md">${renderMarkdown(roomClip(m.text,8000))}</div></details>`:''}</div></div></div>`;}
 if(m.kind==='plan')return roomPlanHTML(m);
 if(m.kind==='review'){const f=featureById(m.featureId);return`<div class="room-row review" data-rid="${m.id}"><div class="room-card room-review">${icon('check')}<span><b>${E(m.featureKey)}</b> ${E(f?.title||'')} ${f?.status==='review'?'aguarda a sua revisão.':'saiu da revisão.'}</span>${f?.status==='review'?`<button class="btn sm primary" data-action="feature-open" data-id="${E(f.id)}">Revisar</button>`:f?`<em>${E(STATUS[f.status]||'')}</em>`:''}</div></div>`;}
 return'';
}
export function roomPlanHTML(m){
 const src={commander:'MONTADO PELO COMANDANTE',demo:'MONTADO NA DEMONSTRAÇÃO',default:'DISTRIBUIÇÃO PADRÃO DA SQUAD'}[m.source]||'';
 const items=m.items.map(it=>{const f=featureById(it.featureId);if(!f)return'';const briefs=it.route.map((id,i)=>it.briefs[i]?`<li><b>${E(roomAgentName(id))}</b>${E(it.briefs[i])}</li>`:'').join('');
  return`<div class="room-plan-item"><div class="room-plan-f"><b>${E(f.key)}</b><span>${E(f.title)}</span><em class="tag">${E(f.priority)}</em>${depsReady(f)?'':'<em class="tag">AGUARDA DEPENDÊNCIAS</em>'}</div>${it.route.length?`<div class="room-route">${it.route.map((id,i)=>`${i?icon('arrow'):''}<span class="room-pill">${roomFace(id,'sm')}${E(roomAgentName(id))}</span>`).join('')}</div>`:`<p class="plan-error">Sem rota: faltam ${E(it.missing.join(', ')||'especialistas')} na squad.</p>`}${briefs?`<details${m.status==='awaiting'?' open':''}><summary>Instruções do comandante</summary><ul class="room-briefs">${briefs}</ul></details>`:''}</div>`;}).join('');
 const foot=m.status==='awaiting'?`<div class="room-card-actions"><button class="btn ghost sm" data-action="room-cancel">${icon('close')}Cancelar</button><button class="btn primary sm" data-action="room-approve">${icon('play')}Executar plano</button></div>`:`<p class="room-card-state ${m.status}">${m.status==='approved'?'Plano aprovado. A squad está executando.':'Plano cancelado. Nenhuma feature foi alterada.'}</p>`;
 return`<div class="room-row plan" data-rid="${m.id}"><div class="room-card room-plan ${m.status}"><div class="room-card-head">${icon('flow')}<strong>PLANO DE EXECUÇÃO</strong><span>${E(m.label||'')}</span><em>${src}</em></div>${items}${foot}</div></div>`;
}
export function roomFeedEl(){return ui.opsChat.open&&ui.opsChat.pid===project().id?$('#roomFeed'):null;}
export function roomNear(el){return el.scrollHeight-el.scrollTop-el.clientHeight<140;}
export function roomPush(msg,p=project()){
 const r=roomOf(p),m={id:'rm'+(++r.seq),at:nowISO(),...msg};r.messages.push(m);roomOwner.set(m,p.id);roomQueue(m,p.id);if(r.messages.length>ROOM_MAX)r.messages.splice(0,r.messages.length-ROOM_MAX);
 const feed=roomFeedEl();if(feed&&p===project()){const near=roomNear(feed);feed.querySelector('.room-empty')?.remove();feed.querySelector('.room-typing')?.remove();feed.insertAdjacentHTML('beforeend',roomMsgHTML(m)+roomTypingHTML(r));if(near)feed.scrollTop=feed.scrollHeight;}
 if(ui.opsChat.open&&ui.opsChat.min&&p===project()){ui.opsChat.unread++;opsChatMini();}
 officeFeed();return m;
}
export const roomDirty=new Set();let roomFrame=0;
export function roomUpdate(m){if(!m)return;roomQueue(m,roomOwner.get(m));officeFeed();roomDirty.add(m);if(roomFrame)return;roomFrame=requestAnimationFrame(()=>{roomFrame=0;const list=[...roomDirty],feed=roomFeedEl();roomDirty.clear();if(!feed)return;const near=roomNear(feed);for(const x of list){const el=feed.querySelector(`[data-rid="${x.id}"]`);if(el)el.outerHTML=roomMsgHTML(x);}if(near)feed.scrollTop=feed.scrollHeight;});}
export function roomRemove(m){const r=roomOf(),i=r.messages.indexOf(m);if(i>=0)r.messages.splice(i,1);roomQueue(m,roomOwner.get(m)||project().id,true);roomFeedEl()?.querySelector(`[data-rid="${m.id}"]`)?.remove();officeFeed();}
export function roomTypingHTML(r){const t=r.typing;return t?`<div class="room-row room-typing">${roomFace(t.agentId,'sm')}<span><b>${E(roomAgentName(t.agentId))}</b> ${E(t.label||'está digitando')}</span><i class="room-dots"><b></b><b></b><b></b></i></div>`:'';}
export function roomTyping(agentId,label=''){const r=roomOf();r.typing=agentId?{agentId,label}:null;const feed=roomFeedEl();if(feed){const near=roomNear(feed);feed.querySelector('.room-typing')?.remove();feed.insertAdjacentHTML('beforeend',roomTypingHTML(r));if(near)feed.scrollTop=feed.scrollHeight;}roomChrome();}
// Already passed the baton in feature f (route index up to the current step, not the one holding it): room crew and office ✓.
export function deliveredIn(f,id){if(!f||f.currentAgentId===id)return false;const i=f.route.indexOf(id);return i>=0&&i<=f.step;}
// What a squad member is doing in the current run (room crew column and office popups).
export function crewStatus(a,p,f){if(a.id===p.commanderId&&runner&&['planning','awaiting'].includes(runner.phase))return['plan',runner.phase==='planning'?'montando o plano':'aguardando aprovação'];if(runner&&roomCalling.has(a.id))return['call','atendendo chamada'];if(f&&f.currentAgentId===a.id)return['baton','com o bastão'];if(f&&f.route.indexOf(a.id)>f.step)return['queue','na fila'];if(deliveredIn(f,a.id))return['done','entregou'];if(a.id===p.commanderId&&runner)return['plan','coordenando'];return['idle','livre'];}
export function roomCrewHTML(p=project()){
 const team=p.agentIds.map(agentById).filter(Boolean).sort((a,b)=>(b.role==='commander')-(a.role==='commander')),f=activeFeature();
 return`<div class="room-crew-head">SQUAD / ${E(squadById(p.squadId)?.name||'')}</div>${team.map(a=>{const [k,label]=crewStatus(a,p,f);return`<div class="room-crew-row ${k}">${roomFace(a.id,'sm')}<strong>${E(a.name)}</strong><span>${E(roleLabel(a))}</span><em>${E(label)}</em></div>`;}).join('')}`;
}
export function roomStatus(){
 if(!runner)return roomOf().messages.length?'SEM EXECUÇÃO EM ANDAMENTO':'NENHUMA EXECUÇÃO AINDA';if(runner.phase==='planning')return'COMANDANTE MONTANDO O PLANO';if(runner.phase==='awaiting')return'PLANO AGUARDA A SUA APROVAÇÃO';
 const f=activeFeature(),a=agentById(f?.currentAgentId);if(runner.paused)return runner.inFlight?'PAUSANDO APÓS A ETAPA':'PAUSADA';return f&&a?`${f.key} / ETAPA ${f.step+1} DE ${f.route.length} / ${a.name}`:'SELECIONANDO A PRÓXIMA FEATURE';
}
export function roomControlsHTML(){const rc=runControl();return`${ui.consoles.length?`<button class="btn ghost sm" data-action="console">${icon('terminal')}Console</button>`:''}${rc?`<button class="btn sm${runner.phase==='awaiting'?' primary':''}" data-action="run" ${rc.busy?'disabled':''}>${icon(rc.icon)}${E(rc.label)}</button><button class="btn danger sm" data-action="stop">${icon('stop')}Encerrar</button>`:''}`;}
export function roomChrome(){officeFeed();if(!ui.opsChat.open)return;if(ui.opsChat.min)opsChatMini();const close=$('#opsChatClose');if(close)close.hidden=!!runner;const st=$('#roomStatus');if(st){st.textContent=roomStatus();st.parentElement.classList.toggle('idle',!runner);}const crew=$('#roomCrew');if(crew)crew.innerHTML=roomCrewHTML();const ctl=$('#roomControls'),html=roomControlsHTML();if(ctl&&ctl.dataset.html!==html){ctl.innerHTML=html;ctl.dataset.html=html;}}
/* Office view of the run (MapNetwork.ops): a popup over each agent at work (who it is, what it is doing now) and the errands the
   office walks (the commander's briefing, the baton carried to the next desk, the delivery to the commander for review). Errands are
   room messages numbered by their seq, so the last delivery still plays after the run ends. Sent by render() and on room changes. */
export let officeFrame=0,officeSig='';
export function officeText(t,n=120){return roomClip(String(t||'').replace(/```[\s\S]*$/,'').replace(/[`*_#>|]/g,'').replace(/\s+/g,' ').trim(),n);}
export function officeOps(){
 const p=project(),r=roomOf(p),f=activeFeature(),tag=liveMode()?'CLAUDE':'DEMO',from=runner?.roomSeq??-1,msgs=r.messages.slice(-60),seqOf=m=>+String(m.id).slice(2)||0,crew=[];
 const pop=(a,x)=>({id:a.id,name:a.name,role:roleLabel(a),img:portrait(a),say:speech(a.id),...x,ico:icon(x.icon||'radio')});
 const speech=id=>{const m=said(id,m=>!!String(m.text||'').trim());return m?officeText(m.text,160):'';};
 const said=(id,ok)=>{for(let i=msgs.length-1;i>=0;i--){const m=msgs[i];if(seqOf(m)<=from)break;if(m.kind==='say'&&!m.human&&m.agentId===id&&ok(m))return m;}return null;};
 const doing=(m,fb)=>{const act=m?.activity?.at(-1);return act?{icon:act.icon,doing:act.text}:fb;};
 const openCall=ok=>{for(let i=msgs.length-1;i>=0;i--){const m=msgs[i];if(seqOf(m)<=from)break;if(m.kind==='call'&&m.status==='open'&&ok(m))return m;}return null;};
 if(runner&&['planning','awaiting'].includes(runner.phase)){const c=agentById(p.commanderId),plan=runner.phase==='planning';
  if(c)crew.push(pop(c,{tone:plan?'plan':'wait',chip:plan?'PLANEJANDO':'AGUARDA APROVAÇÃO',...(plan?doing(said(c.id,m=>!m.featureKey),{icon:'flow',doing:`Montando o plano de ${runner.label}`}):{icon:'check',doing:'Plano pronto. Aprove no chat da operação.'}),foot:`${String(runner.label||'').toUpperCase()} · ${tag}`,hold:'war'}));}
 if(runner?.phase==='running'&&f){const a=agentById(f.currentAgentId);
  if(a){const call=openCall(m=>m.from===a.id),callee=call&&roomAgentName(call.to||'sub:'+(call.toLabel||'subagente')),waiting=call&&!runner.paused;
   crew.push(pop(a,{tone:runner.paused?'wait':waiting?'call':'work',chip:runner.paused?(runner.inFlight?'PAUSANDO APÓS A ETAPA':'PAUSADO'):waiting?`CHAMOU ${callee}`:'TRABALHANDO',...(waiting?{icon:'phone',doing:`Aguardando a resposta de ${callee}`}:doing(said(a.id,m=>m.featureKey===f.key&&!m.thread),{icon:'radio',doing:officeText(defaultBrief(a,f))})),foot:`${f.key} · ETAPA ${f.step+1}/${f.route.length} · ${tag}`}));
   for(const id of roomCalling){const b=agentById(id);if(!b||b.id===a.id)continue;const card=openCall(m=>m.to===id),caller=agentById(card?.from)||a;
    crew.push(pop(b,{tone:'call',chip:`ATENDENDO ${caller.name}`,...doing(card&&said(b.id,m=>m.thread===card.id),{icon:'phone',doing:officeText(card?.text||`Chamado por ${caller.name}`)}),foot:`${f.key} · CHAMADA · ${tag}`,hold:'call',peer:caller.id}));}}}
 const events=[];
 for(const m of msgs){const seq=seqOf(m);if(m.ops==='stop'){events.push({seq,stop:1});continue;}
  const mover=m.kind==='baton'?m.from:m.agentId,a=agentById(mover);if(!a)continue;let x=null;
  if(m.ops==='brief'&&m.to)x={peer:m.to,tone:'plan',chip:`BRIEFING → ${roomAgentName(m.to)}`,icon:'flow',doing:`Leva a ${m.featureKey} para ${roomAgentName(m.to)}`};
  else if(m.kind==='baton'&&m.to)x={peer:m.to,tone:'baton',chip:`PASSANDO O BASTÃO → ${roomAgentName(m.to)}`,icon:'arrow',doing:`Entrega a sua parte da ${m.featureKey}`};
  else if(m.kind==='baton'&&!m.spawn&&p.commanderId&&p.commanderId!==m.from&&agentById(p.commanderId))x={peer:p.commanderId,tone:'done',chip:'ENTREGA P/ REVISÃO',icon:'check',doing:`${m.featureKey} fechou a rota e vai para a sua revisão`};
  if(x)events.push({seq,mover,peer:x.peer,pop:pop(a,{...x,peer:undefined,foot:`${m.featureKey} · ${m.simulated===false?'CLAUDE':'DEMO'}`})});}
 return{room:p.id,seq:r.seq,run:runner?{phase:runner.phase,paused:!!runner.paused}:null,crew,events};
}
export function officeSigOf(d){return JSON.stringify(d,(k,v)=>k==='img'||k==='ico'?undefined:v);}
export function officeMark(d){officeSig=officeSigOf(d);return d;}
export function officeSend(){cancelAnimationFrame(officeFrame);officeFrame=0;const d=officeOps(),sig=officeSigOf(d);if(sig===officeSig)return;officeSig=sig;MapNetwork.ops?.(d);}
export function officeFeed(){if(!officeFrame)officeFrame=requestAnimationFrame(officeSend);}
// Somebody is watching the map ('office' | 'city', motion on): the demo spaces its beats (and waits for the office's walks).
export function officeLive(){return MapNetwork.officeOps?.live()||'';}
export function officeSettled(){officeSend();return MapNetwork.officeOps?.settled()??true;}
/* Operation chat: replaces the room modal. Opening it (every run start, the room action, the War Room) takes the person to the Squad
   map in the isometric office; the panel takes the left HUD's place (#workspace.ops-chat-on hides the roster and the agent/briefing
   buttons) and keeps the room's DOM ids, so roomPush/roomUpdate/roomTyping/roomChrome feed it as they fed the modal. It can be
   minimized (a bar with the last message and the unread count; the office popups carry the run) and closed only with no run. */
export function opsChatOn(){return ui.opsChat.open&&ui.view==='network';}
export function openOpsChat(){
 if(state.settings.squadView!=='office'){state.settings.squadView='office';save();}
 ui.opsChat={open:true,min:false,unread:0,pid:''};
 if(ui.view!=='network')goView('network');else render();
}
export function opsChatBuild(p=project()){
 const el=$('#opsChat'),r=roomOf(p),live=liveMode(),c=agentById(p.commanderId);ui.opsChat.pid=p.id;
 el.innerHTML=`<header class="oc-head">${c?`<img class="oc-avatar" src="${portrait(c)}" alt="">`:`<span class="oc-avatar none">${icon('squad')}</span>`}<div class="oc-title"><strong>${E(p.code)} · ${E(p.name)}</strong><span class="room-status${runner?'':' idle'}"><i></i><span id="roomStatus">${E(roomStatus())}</span></span></div>${live?'':'<em class="tag">DEMO</em>'}<button class="icon-button oc-min" data-action="ops-chat-min" aria-label="Minimizar o chat" title="Minimizar"><span></span></button><button class="icon-button" id="opsChatClose" data-action="ops-chat-close" aria-label="Fechar o chat" title="Fechar"${runner?' hidden':''}>${icon('close')}</button></header><div class="room-crew" id="roomCrew" aria-label="Squad">${roomCrewHTML(p)}</div><div class="room-feed" id="roomFeed" aria-live="polite">${r.messages.map(roomMsgHTML).join('')||'<p class="room-empty">Quando você executar uma sprint ou uma feature, o comandante monta o plano aqui e a squad conversa enquanto trabalha.</p>'}${roomTypingHTML(r)}</div><footer class="oc-foot"><div class="flex wrap" id="roomControls">${roomControlsHTML()}</div><span class="oc-dir">${live?`EXECUÇÃO REAL / ${E(projectDirLabel(p))}`:'SIMULAÇÃO LOCAL / NENHUMA IA EXECUTADA'}</span></footer><button class="oc-mini" id="opsChatMini" data-action="ops-chat-restore" aria-label="Abrir o chat da operação"></button><div class="oc-split" id="ocSplit" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Redimensionar o chat" title="Arraste para redimensionar. Duplo clique volta ao padrão."></div>`;
 opsChatMini();opsChatScroll();
}
export function opsChatScroll(){requestAnimationFrame(()=>{const feed=$('#roomFeed');if(feed)feed.scrollTop=feed.scrollHeight;});}
export const OPS_CHAT_KIND={plan:'Plano do comandante',call:'Chamada entre colegas',baton:'Passagem de bastão',review:'Entrega para revisão'};
export function opsChatMini(){
 const el=$('#opsChatMini');if(!el)return;const r=roomOf(),m=r.messages.at(-1),who=m?.human?'Você':m?.kind==='say'||m?.kind==='plan'?roomAgentName(m.agentId||project().commanderId):'',n=ui.opsChat.unread;
 const text=m?officeText(m.kind==='say'||m.kind==='system'?m.text:OPS_CHAT_KIND[m.kind]||m.text,90):'Nenhuma mensagem ainda';
 el.innerHTML=`<span class="oc-mini-dot${runner?' live':''}"></span><span class="oc-mini-text"><strong>${E(project().code)} · CHAT DA OPERAÇÃO</strong><small>${who?`<b>${E(who)}:</b> `:''}${E(text)}</small></span>${n?`<em class="oc-unread">${n>99?'99+':n}</em>`:''}`;
}
export function opsChatMin(min){ui.opsChat.min=min;if(!min)ui.opsChat.unread=0;renderOpsChat();if(!min){opsChatScroll();$('#roomFeed')?.focus?.({preventScroll:true});}}
export function opsChatClose(){if(runner)return opsChatMin(true);ui.opsChat.open=false;render();}
export function renderOpsChat(){
 const el=$('#opsChat');if(!el)return;const on=opsChatOn(),ws=$('#workspace'),dock=opsChatDockW();ws.classList.toggle('ops-chat-on',on);el.hidden=!on;
 ws.classList.toggle('ops-chat-dock',!!dock);ws.style.setProperty('--oc-w',opsChatWidth()+'px');MapNetwork.setInset?.(dock);if(!on)return;
 if(ui.opsChat.pid!==project().id||!el.firstChild)opsChatBuild();
 el.classList.toggle('min',ui.opsChat.min);if(ui.opsChat.min)opsChatMini();opsChatSplitAria();
}
/* Docked on the left edge, from under the top bar to the bottom (#workspace --oc-w, .ops-chat-dock moves the bottom strip aside and
   MapNetwork.setInset centres the map in the free area). Width: drag the right edge (#ocSplit, pointer capture), ←/→ by 24 px,
   Home/End go to the limits, double click goes back to the default. Kept in the workspace (state.settings.opsChat, 0 = default). */
export const OPS_CHAT_W=380;
// At most half the window (720 px), leaving the top bar room for its tabs and status (measured once per window width).
export let opsChatRoom=null;
export function opsChatLimits(){if(!opsChatRoom||opsChatRoom.w!==innerWidth){const nav=$('.topbar .mode-nav')?.offsetWidth||460,meta=$('.topbar .system-meta')?.offsetWidth||260;opsChatRoom={w:innerWidth,hi:Math.max(300,Math.round(Math.min(720,innerWidth*.5,innerWidth-nav-meta-90)))};}return[300,opsChatRoom.hi];}
export function opsChatWidth(px=state.settings.opsChat){const [lo,hi]=opsChatLimits();return Math.round(Math.min(hi,Math.max(lo,px||OPS_CHAT_W)));}
export function opsChatDockW(){return opsChatOn()&&!ui.opsChat.min&&innerWidth>900?opsChatWidth():0;}
export function opsChatSplitAria(w=opsChatWidth()){const split=$('#ocSplit');if(!split)return;const [lo,hi]=opsChatLimits();split.setAttribute('aria-valuemin',lo);split.setAttribute('aria-valuemax',hi);split.setAttribute('aria-valuenow',w);}
export function opsChatSideSet(px,persist){
 const w=opsChatWidth(px);$('#workspace').style.setProperty('--oc-w',w+'px');MapNetwork.setInset?.(opsChatDockW()?w:0);opsChatSplitAria(w);
 if(persist){const v=px?w:0;if(state.settings.opsChat!==v){state.settings.opsChat=v;save();}}
}
export function opsChatSplitDrag(event){
 const split=event.target.closest?.('#ocSplit');if(!split||event.button>0)return;event.preventDefault();split.focus();split.setPointerCapture?.(event.pointerId);document.body.classList.add('oc-resizing');
 opsChatRoom=null;const left=$('#workspace').getBoundingClientRect().left;let px=0;const move=e=>{px=e.clientX-left;opsChatSideSet(px);};
 const up=()=>{split.removeEventListener('pointermove',move);split.removeEventListener('pointerup',up);split.removeEventListener('pointercancel',up);document.body.classList.remove('oc-resizing');if(px)opsChatSideSet(px,true);};
 split.addEventListener('pointermove',move);split.addEventListener('pointerup',up);split.addEventListener('pointercancel',up);
}
export function opsChatSplitKey(event){const [lo,hi]=opsChatLimits(),cur=opsChatWidth(),px={ArrowLeft:cur-24,ArrowRight:cur+24,Home:lo,End:hi}[event.key];if(px==null)return;event.preventDefault();opsChatSideSet(px,true);}
// A step opens with the agent saying what it takes on (the commander's instruction when there is one).
export function roomStepStart(f,prevId){
 const a=agentById(f.currentAgentId);if(!a)return;const prev=agentById(prevId),brief=f.briefs?.length===f.route.length?f.briefs[f.step]:'',part=brief||defaultBrief(a,f);
 roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:`${prev?`Peguei a ${f.key} com ${prev.name}.`:`Começando a ${f.key}.`} Minha parte: ${part.charAt(0).toLowerCase()+part.slice(1)}`});
 roomTyping(a.id,'está trabalhando');
}
// A demo step is a list of beats (first action, a call to a colleague and its answer, the other actions, the summary). Nobody watching
// the map: simulationStep plays them all in one tick; watched: one per scheduleStep, so the office walks and the city shows each of them.
export function simBeats(f,a){
 const fam=roleFamilyOf(a),[say,acts]=SIM_WORK[fam]||SIM_WORK.default,k=slugOf(`${f.key} ${f.title}`).slice(0,40),chips=acts.map(([ic,t])=>({kind:'act',icon:ic,text:t.replace('{k}',k)}));
 const p=project(),adr=agentById(squadById(p.squadId)?.adrId),prev=agentById(f.route[f.step-1]),to=['po','architect','qa','commander'].includes(fam)?null:adr&&adr.id!==a.id&&p.agentIds.includes(adr.id)?adr:prev;
 const beats=chips.slice(0,1);if(to&&to.id!==a.id)beats.push({kind:'call',to:to.id},{kind:'answer'});beats.push(...chips.slice(1),{kind:'done',text:say});
 return{fid:f.id,aid:a.id,step:f.step,fam,i:0,beats,msg:null,card:null};
}
export function simBeat(s,b){
 const f=featureById(s.fid),a=agentById(s.aid);if(!f||!a||!b)return;
 if(b.kind==='act'){if(!s.msg)s.msg=roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:'',activity:[]});s.msg.activity.push({icon:b.icon,text:b.text});roomUpdate(s.msg);}
 else if(b.kind==='call'){s.card=roomPush({kind:'call',from:a.id,to:b.to,featureKey:f.key,status:'open',text:(SIM_CALL[s.fam]||SIM_CALL.default).replace('{f}',f.key)});roomCalling.add(b.to);roomChrome();}
 else if(b.kind==='answer'){const c=s.card;if(!c||c.status!=='open')return;c.status='answered';c.answer=agentById(c.to)?.role==='architect'?'Segue o que ficou decidido: contrato REST, validação no servidor e erros no formato padrão. Pode seguir.':'Confirmado. Mantém o que ficou no handoff e segue.';roomCalling.delete(c.to);roomUpdate(c);roomChrome();}
 else if(b.kind==='done'){if(s.msg){s.msg.text=b.text;roomUpdate(s.msg);}else s.msg=roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:b.text});}
}
// Live stream -> room: text becomes bubbles, tools become activity chips, the Agent tool becomes a call card whose subagent talks in a thread.
export function roomCtx(a,f,keys){return{agentId:a.id,key:f.key,keys:keys||{},calls:new Map(),cards:new Map(),last:{},lastMain:null};}
export function toolActivity(b){const i=b.input||{},hint=String(i.file_path||i.notebook_path||i.path||i.command||i.pattern||i.url||i.query||i.description||'').replace(/\s+/g,' ').trim().slice(0,160),file=['Read','Edit','MultiEdit','Write','NotebookEdit'].includes(b.name);
 const [ic,verb]={Read:['file','Leu'],Edit:['edit','Editou'],MultiEdit:['edit','Editou'],Write:['edit','Criou'],NotebookEdit:['edit','Editou'],Bash:['terminal','Rodou'],Glob:['search','Buscou arquivos'],Grep:['search','Buscou'],WebFetch:['globe','Abriu'],WebSearch:['globe','Pesquisou'],TodoWrite:['check','Atualizou a lista de tarefas']}[b.name]||['cog',b.name];
 return{icon:ic,text:`${verb}${hint&&b.name!=='TodoWrite'?' '+(file?hint.replace(/^.*[\\/](?=[^\\/]+$)/,''):hint):''}`};}
export function toolResultText(c){return typeof c==='string'?c:Array.isArray(c)?c.map(x=>typeof x==='string'?x:x?.text||'').join('\n').trim():'';}
// A foreground subagent's result is framed by Claude Code ("[Subagent hand-back] ... The report follows:", every report line indented, then agentId/usage): keep the report.
export function subagentReport(t){t=String(t||'');if(!/^\[Subagent hand-back\]/.test(t))return t.trim();const out=[];for(const l of t.slice(t.indexOf('\n')+1).split('\n')){if(l&&!l.startsWith('  '))break;out.push(l.slice(2));}return out.join('\n').trim();}
export function roomEvent(ctx,evt){
 if(evt.type==='assistant'){
  const parent=evt.parent_tool_use_id||null,who=parent?ctx.calls.get(parent):ctx.agentId,thread=parent?ctx.cards.get(parent)?.id:undefined;if(!who)return;
  for(const b of evt.message?.content||[]){
   if(b.type==='text'&&b.text.trim()){const raw=b.text.trim();const m=roomPush({kind:'say',agentId:who,featureKey:ctx.key,thread,text:roomClip(raw,1600),raw:raw.slice(0,400)});ctx.last[who]=m;if(!parent)ctx.lastMain=m;}
   else if(b.type==='tool_use'&&b.name==='Agent'&&!parent){const type=String(b.input?.subagent_type||'subagente'),target=ctx.keys[type]||null,id=target||'sub:'+type;ctx.calls.set(b.id,id);if(target)roomCalling.add(target);
    ctx.cards.set(b.id,roomPush({kind:'call',from:ctx.agentId,to:target,toLabel:target?'':type,featureKey:ctx.key,text:String(b.input?.prompt||b.input?.description||''),status:'open'}));ctx.lastMain=null;roomChrome();}
   else if(b.type==='tool_use'){let m=ctx.last[who];if(!m){m=roomPush({kind:'say',agentId:who,featureKey:ctx.key,thread,text:'',activity:[]});ctx.last[who]=m;}(m.activity??=[]).push({...toolActivity(b),toolId:b.id});roomUpdate(m);if(!parent)ctx.lastMain=null;}
  }
 }else if(evt.type==='user'){
  for(const b of evt.message?.content||[]){if(b.type!=='tool_result')continue;const card=ctx.cards.get(b.tool_use_id);
   if(card){const answer=subagentReport(toolResultText(b.content)),async=/^Async agent launched/i.test(answer),who=ctx.calls.get(b.tool_use_id),last=ctx.last[who];card.status=b.is_error?'error':async?'async':'answered';card.answer=async?'':answer;
    // The colleague's last line in the thread is usually the report itself: the card shows it once.
    if(last?.thread===card.id&&last.raw&&!last.activity?.length&&answer.startsWith(last.raw.slice(0,300)))roomRemove(last);roomCalling.delete(who);ctx.last[who]=null;roomUpdate(card);roomChrome();}
   else if(b.is_error){const m=Object.values(ctx.last).find(x=>x?.activity?.some(y=>y.toolId===b.tool_use_id)),act=m?.activity.find(y=>y.toolId===b.tool_use_id);if(act){act.error=true;roomUpdate(m);}}}
 }
}
// Colleagues the agent may call (Claude Code subagents, --agents): each keeps its own instructions, tools, model and effort, never beyond the caller's session.
export function squadSubagents(a,p=project(),r=runtime()){
 const defs={},keys={};
 for(const m of p.agentIds.map(agentById).filter(Boolean)){if(m.id===a.id)continue;const base=(agentSlug(m).slice(0,40).replace(/-+$/,'')||'agente');let key=base,n=2;while(keys[key])key=`${base}-${n++}`;
  const o=runOptionsFor(m,r,p),def={description:`${m.name}, ${roleLabel(m)} da squad. ${String(m.description||'').replace(/\s+/g,' ').trim()}`.slice(0,760)+` Chame ${m.name} para uma decisão, uma revisão ou uma parte que é da especialidade dele.`,prompt:(agentSystemPrompt(m)+'\n\n'+CALLED_AGENT_SYSTEM).slice(0,58000)};
  if(o.tools)def.tools=o.tools;if(o.model)def.model=o.model;if(o.effort)def.effort=o.effort;defs[key]=def;keys[key]=m.id;}
 return{defs,keys};
}
export function stepRunOptions(a,p=project(),r=runtime()){
 const o=runOptionsFor(a,r,p),{defs,keys}=squadSubagents(a,p,r);if(!Object.keys(defs).length)return{options:o,keys};
 return{options:{...o,agents:defs,forwardSubagents:true,tools:o.tools?[...o.tools,'Agent']:undefined,allowedTools:[...new Set([...o.allowedTools,'Agent'])]},keys};
}
/* The commander plans the scope before anything runs: routes and one instruction per agent, approved by the person in the room. */
export function commanderPlanPrompt(p,owner,suggest){
 const clip=(t,n)=>{t=String(t||'').trim();return t.length>n?t.slice(0,n)+' [...]':t;},sp=sprintById(owner.sprintId,p);
 return[`# Operação ${p.code}: ${p.name}`,`## Briefing\n${clip(p.briefing,4000)}`,
  `## O que vai ser executado\n${owner.kind==='feature'?`Só a feature ${suggest[0].f.key}.`:`${sp?.name||'Sprint'}${sp?.goal?`: ${sp.goal}`:''}`}`,
  `## Squad (codinome / papel / descrição)\n${squad().filter(a=>a.role!=='commander').map(a=>`- ${a.name} / ${roleLabel(a)} / ${clip(a.description,220)}`).join('\n')}`,
  `## Features para planejar\n${suggest.map(({f,route,missing})=>[`### ${f.key}: ${f.title}`,`Prioridade ${f.priority} / Área: ${SCOPES[f.scope]||f.scope} / Status: ${STATUS[f.status]}${f.dependencies.length?` / Dependências: ${f.dependencies.map(id=>p.features.find(x=>x.id===id)).filter(Boolean).map(d=>`${d.key} (${STATUS[d.status]})`).join(', ')}`:''}`,f.description?`Escopo: ${clip(f.description,900)}`:'',`Critérios: ${clip(f.criteria,700)}`,f.context?`Contexto de handoff: ${clip(f.context,600)}`:'',`Rota sugerida: ${route.length?route.map(id=>agentById(id)?.name).join(' > '):'nenhuma'}${missing.length?` (faltam na squad: ${missing.join(', ')})`:''}`].filter(Boolean).join('\n')).join('\n\n')}`,
  'Monte o plano de execução.'].join('\n\n');
}
export function validatePlan(data,suggest){
 const items=Array.isArray(data?.plan)?data.plan:null;if(!items)return null;
 const team=squad().filter(a=>a.role!=='commander'),who=n=>{const v=String(n||'').trim();return team.find(a=>a.name.toUpperCase()===v.toUpperCase()||agentSlug(a)===v.toLowerCase());};let used=0;
 const plan=suggest.map(({f,route,missing})=>{const it=items.find(x=>String(x?.feature||'').trim().toUpperCase()===f.key.toUpperCase()),ids=[...new Set((Array.isArray(it?.route)?it.route:[]).map(who).filter(Boolean).map(a=>a.id))].slice(0,12);
  if(!ids.length)return{featureId:f.id,route:missing.length?[]:route,briefs:missing.length?[]:route.map(id=>defaultBrief(agentById(id),f)),missing:missing.length?missing:[]};
  used++;const b=it.briefs,briefs=ids.map((id,i)=>{const a=agentById(id),v=Array.isArray(b)?b[i]:b&&typeof b==='object'?(b[a.name]??b[a.name.toLowerCase()]??b[agentSlug(a)]):'';return String(v||'').trim().slice(0,2000)||defaultBrief(a,f);});
  return{featureId:f.id,route:ids,briefs,missing:[]};});
 return used?plan:null;
}
export async function commanderPlanRun(owner,cmd,p,suggest){
 let started;try{started=await bridgeFetch('/api/runs',{method:'POST',body:JSON.stringify({prompt:commanderPlanPrompt(p,owner,suggest),systemPrompt:agentSystemPrompt(cmd)+'\n\n'+[soulBlock(cmd),COMMANDER_PLAN_SYSTEM].filter(Boolean).join('\n\n'),label:`${cmd.name} / plano de ${owner.label}`,meta:runMeta(p,cmd,null,'plan'),options:{...runOptionsFor(cmd,runtime(),p),...CHAT_RUN,timeoutSec:300}})});}
 catch(error){return{error:error.message};}
 if(runner!==owner){bridgeFetch(`/api/runs/${started.runId}/cancel`,{method:'POST'}).catch(()=>{});return{cancelled:true};}
 owner.planRunId=started.runId;const c=newConsole({runId:started.runId,agentId:cmd.id,featureId:null});let text='',bubble=null;
 try{
  const exit=await streamRun(started.runId,evt=>{handleRunEvent(c,evt);const d=evt.type==='stream_event'&&evt.event?.delta?.type==='text_delta'?evt.event.delta.text:'';if(!d||runner!==owner)return;text+=d;const shown=chatClean(text.split('```')[0]);if(!shown)return;
   if(!bubble){roomTyping(null);bubble=roomPush({kind:'say',agentId:cmd.id,text:shown,live:true});roomTyping(cmd.id,'está montando o plano');}else{bubble.text=shown;roomUpdate(bubble);}});
  return exit.isError||exit.error?{error:exit.error||'falha na execução',bubble}:{text:exit.result||text,bubble,costUsd:exit.costUsd};
 }catch(error){return{error:error.message,bubble};}
 finally{if(owner.planRunId===started.runId)owner.planRunId=null;}
}
export async function planWithCommander(owner,pending){
 const p=project(),cmd=agentById(p.commanderId),live=liveMode(),suggest=pending.map(f=>({f,...routeFor(f)}));
 roomTyping(cmd?.id||null,'está montando o plano');render();
 let plan=null,message='',source=live?'commander':'demo',note='',bubble=null;
 if(live&&cmd){
  const res=await commanderPlanRun(owner,cmd,p,suggest);if(runner!==owner||res.cancelled)return;bubble=res.bubble;
  if(res.error)note=`O comandante não conseguiu planejar (${res.error.slice(0,220)}). Usei a distribuição padrão da squad.`;
  else{
   // The plan comes in the reply's ```json block; a bare {"plan": ...} object (no fence) is accepted too.
   const raw=String(res.text||'');owner.planRaw=raw.slice(0,20000);const parsed=parseCoWrite(raw),bare=raw.lastIndexOf('{"plan"');let data=parsed.data,reply=parsed.reply;
   if(!Array.isArray(data?.plan)&&bare>=0){data=lenientJSON(raw.slice(bare).replace(/```[\s\S]*$/,''));reply=raw.slice(0,bare);}
   message=chatClean(reply);plan=validatePlan(data,suggest);if(!plan)note='O comandante não devolveu um plano válido. Usei a distribuição padrão da squad.';
  }
 }else{await feWait(Math.min(state.settings.stepMs,1800));if(runner!==owner)return;}
 if(!plan){plan=suggest.map(({f,route,missing})=>({featureId:f.id,route:missing.length?[]:route,briefs:missing.length?[]:route.map(id=>defaultBrief(agentById(id),f)),missing}));if(live)source='default';}
 const routed=plan.filter(x=>x.route.length),first=routed.map(x=>featureById(x.featureId)).filter(f=>depsReady(f)).sort((a,b)=>a.priority.localeCompare(b.priority))[0],firstIt=first&&plan.find(x=>x.featureId===first.id);
 if(!message&&!live)message=`Plano pronto para ${owner.label}: ${routed.length} de ${plan.length} feature${plan.length>1?'s':''} com rota${first?`, começando pela ${first.key} com ${agentById(firstIt.route[0])?.name}`:''}. Confere as instruções e aprova que eu solto a squad.`;
 roomTyping(null);
 if(bubble){if(message)bubble.text=message;bubble.live=false;roomUpdate(bubble);}else if(message&&cmd)roomPush({kind:'say',agentId:cmd.id,text:message});
 if(note)roomPush({kind:'system',text:note,tone:'warn'});
 if(!routed.length){roomPush({kind:'system',text:'Nenhuma feature tem especialistas na squad para montar uma rota. Complete a squad no Squad Studio.',tone:'error'});setRunner(null);save();render();return;}
 owner.plan=plan;owner.phase='awaiting';owner.planMsgId=roomPush({kind:'plan',items:plan,status:'awaiting',source,label:owner.label}).id;
 log(`${cmd?.name||'COMANDANTE'} montou o plano de ${owner.label}: ${routed.length} de ${plan.length} features com rota. Aguardando aprovação.`,'plan',cmd?.id||null,p);if(live&&source==='commander')p.logs.at(-1).simulated=false;
 save();render();if(!opsChatOn()||ui.opsChat.min)toast('O comandante montou o plano. Aprove no chat da operação.');
}
export function beginPlan(r,what,pending){
 beginRun({...r,phase:'planning'},what);
 roomPush({kind:'system',text:`${what}. ${pending.length} feature${pending.length>1?'s':''} para o comandante planejar: ${pending.map(f=>f.key).join(', ')}.`});
 openOpsChat();planWithCommander(runner,pending);
}
export function roomApprove(){
 const r=runner;if(!r||r.phase!=='awaiting'||!r.plan)return;const p=project();
 roomPush({kind:'say',human:true,text:'Aprovado. Podem executar.'});
 let count=0;for(const it of r.plan){const f=featureById(it.featureId);if(!f||!it.route.length||['done','review','running'].includes(f.status))continue;assignPlannedRoute(f,it.route,it.briefs);count++;}
 const card=roomOf(p).messages.find(m=>m.id===r.planMsgId);if(card){card.status='approved';roomUpdate(card);}
 log(`Plano aprovado pelo operador: ${count} feature${count===1?'':'s'} com rota.`,'plan',p.commanderId);
 r.phase='running';save();render();launchNext(r.single?r.onlyId:null);
}
window.addEventListener('beforeunload',event=>{if(runner&&liveMode()){event.preventDefault();event.returnValue='';}});

/* Sequential simulator. Human review is a separate state transition. */
// In the demo, while the office is watched, the next beat also waits (at most 9 s more) until nobody is still walking to an errand.
export function scheduleStep(callback,ms=state.settings.stepMs){clearTimeout(timer);const t0=Date.now(),go=()=>{if(!runner||runner.paused||runner.phase!=='running')return;if(!liveMode()&&Date.now()-t0<ms+9000&&!officeSettled()){setTimer(setTimeout(go,200));return;}callback();};setTimer(setTimeout(go,ms));}
// Runs are scoped: a whole sprint (default: the current sprint) or a single feature with its full route.
// Every run starts with the commander planning it in the operation room; nothing executes before the person approves the plan.
export function startRun(scope=null){
 if(runner){
  if(runner.phase==='awaiting')return roomApprove();if(runner.phase==='planning'){if(!opsChatOn()||ui.opsChat.min)openOpsChat();return toast('O comandante ainda está montando o plano.');}
  runner.paused=!runner.paused;clearTimeout(timer);log(runner.paused?'Simulação pausada pelo operador.':'Simulação retomada.','system');roomPush({kind:'system',text:runner.paused?(runner.inFlight?'Pausa pedida: o agente termina a etapa em andamento e a squad para.':'Execução pausada pelo operador.'):'Execução retomada.'});if(!runner.paused&&!runner.runId&&!runner.inFlight)scheduleStep(runner.featureId?simulationStep:launchNext);if(runner.paused&&runner.inFlight)toast('O agente atual termina a etapa em andamento antes de pausar.');save();render();if(ui.modal==='features')openFeatures();return;
 }
 if(!runGate())return;refreshBlocked();const p=project();if(scope?.featureId)return startFeatureRun(featureById(scope.featureId));
 const s=sprintById(scope?.sprintId,p)||currentSprint(p);if(!s)return toast('Crie uma sprint antes de executar.','error');
 const fs=sprintFeatures(s,p);if(!fs.length)return toast(`${s.name} não tem features. Crie ou arraste features para ela.`,'error');if(fs.every(f=>f.status==='done'))return toast(`${s.name} já está concluída. Todas as entregas foram aprovadas.`);
 const pending=fs.filter(f=>['backlog','ready','blocked'].includes(f.status)),review=fs.filter(f=>f.status==='review');
 if(!pending.some(f=>depsReady(f)))return toast(pending.length?`${s.name}: ${blockedWhy(pending[0],p)}`:review.length?`${s.name}: ${review.map(f=>f.key).join(', ')} aguarda${review.length>1?'m':''} sua revisão.`:`${s.name}: nenhuma feature pendente.`,'error');
 beginPlan({featureId:null,paused:false,single:false,sprintId:s.id,kind:'sprint',label:s.name},`${s.name} iniciada`,pending);
}
export function startFeatureRun(f){
 if(!f)return;if(f.status==='done')return toast(`${f.key} já foi concluída.`);if(f.status==='review')return openReview(f.id);if(!depsReady(f))return toast(blockedWhy(f),'error');
 beginPlan({featureId:null,paused:false,single:true,sprintId:sprintOf(f)?.id||'',kind:'feature',label:f.key,onlyId:f.id},`${f.key} iniciada individualmente`,[f]);
}
export function beginRun(r,what){setRunner(r);r.roomSeq=roomOf().seq;if(liveMode()){log(`${what} com Claude Code ${ui.bridge.version} (claude -p).`,'system');project().logs.at(-1).simulated=false;}else log(`${what} em modo demonstracao. Nenhum processo Claude foi criado.`,'system');closeModal();}
export function pendingDeps(f,p=project()){return f.dependencies.map(id=>p.features.find(x=>x.id===id)).filter(d=>d&&d.status!=='done');}
export function blockedWhy(f,p=project()){const deps=pendingDeps(f,p);return deps.length?`${f.key} aguarda ${deps.map(d=>`${d.key} (${sprintOf(d,p)?.name||'sem sprint'})`).join(', ')}.`:`${f.key} está bloqueada.`;}
export function launchNext(preferredId=null){
 if(!runner||runner.paused||runner.phase!=='running')return;refreshBlocked();const p=project(),cmdId=p.commanderId;
 const f=preferredId?featureById(preferredId):p.features.filter(f=>f.status==='ready'&&f.route.length&&depsReady(f)&&(!runner.sprintId||sprintOf(f)?.id===runner.sprintId)).sort((a,b)=>a.priority.localeCompare(b.priority))[0];
 if(!f||!f.route.length||!depsReady(f)||f.status!=='ready'){
  const s=runner.kind==='sprint'?sprintById(runner.sprintId):null,tag=s?`${s.name}: `:'',scopeFs=s?sprintFeatures(s):[f].filter(Boolean),inReview=scopeFs.filter(x=>x.status==='review'),left=scopeFs.filter(x=>['backlog','ready','blocked'].includes(x.status));setRunner(null);clearTimeout(timer);const review=inReview.length;
  roomTyping(null);roomPush({kind:'say',agentId:cmdId,text:`${s?`${s.name} fechou esta rodada.`:'Fim da execução.'}${review?` ${inReview.map(x=>x.key).join(', ')} ${review>1?'aguardam':'aguarda'} a sua revisão.`:''}${left.length?` Ficam para depois: ${left.map(x=>`${x.key} (${STATUS[x.status].toLowerCase()})`).join(', ')}.`:''}${!review&&!left.length?' Nada pendente por aqui.':''}`});
  log(s?tag+(review?'execução aguardando revisão humana.':'nenhuma feature pronta para executar.'):review?'Execução simulada aguardando revisão humana.':'Nenhuma feature pronta para simular.','system');save();render();refreshFeatureModal();toast(s?tag+(review?'entregas aguardam sua revisão.':'fila da sprint encerrada.'):review?'Entregas aguardam sua revisão na tela de Features.':'Fila da simulação encerrada.');return;
 }
 if(!f.route.every(id=>p.agentIds.includes(id)&&agentById(id))){f.route=[];f.briefs=[];f.status='backlog';setRunner(null);roomTyping(null);roomPush({kind:'system',text:`A rota da ${f.key} tem um agente que saiu da squad. Redistribua a feature.`,tone:'error'});save();render();return toast('A rota contem um agente indisponível. Redistribua a feature.','error');}
 const startStep=Number.isInteger(f.resumeStep)&&f.resumeStep>=0&&f.resumeStep<f.route.length?f.resumeStep:0;
 f.status='running';f.step=startStep;f.currentAgentId=f.route[startStep];if(!f.reworkNotes&&startStep===0)f.runStart=f.outputs.length;f.resumeStep=0;runner.featureId=f.id;
 log(`${agentById(cmdId)?.name||'COMANDANTE'} atribuiu ${f.key} a ${agentById(f.currentAgentId).name}.`,'plan',cmdId);log(`${f.key}: briefing e contexto recebidos. Etapa ${startStep+1}/${f.route.length}.`,'agent',f.currentAgentId);
 if(runner.kind!=='spawn')roomPush({kind:'say',agentId:cmdId,featureKey:f.key,ops:'brief',to:f.currentAgentId,text:`${agentById(f.currentAgentId).name}, a ${f.key} (${f.title}) ${startStep?'retoma com você na etapa '+(startStep+1):'começa com você'}. Rota: ${f.route.map(id=>agentById(id)?.name).join(' > ')}.`});
 roomStepStart(f,null);save();render();refreshFeatureModal();scheduleStep(simulationStep);
}
export function simulationStep(){
 if(!runner||runner.paused||runner.phase!=='running')return;const f=activeFeature();if(!f){launchNext();return;}const a=agentById(f.currentAgentId);if(!a){stopRun();return;}
 if(liveMode())return liveStep(f,a);
 let s=runner.sim;if(!s||s.fid!==f.id||s.aid!==a.id||s.step!==f.step)s=runner.sim=simBeats(f,a);
 while(s.i<s.beats.length-1){simBeat(s,s.beats[s.i++]);const w=officeLive();if(w)return scheduleStep(simulationStep,w==='office'?Math.max(400,state.settings.stepMs*.6):Math.max(350,state.settings.stepMs*.4));}
 runner.sim=null;
 const texts={po:'Escopo e critérios organizados para o handoff de requisitos.',architect:'Contratos e fronteiras de componentes organizados para orientar a implementação.',backend:'Plano de API, validações e persistência preparado.',frontend:'Estados de interface e pontos de integracao organizados.',qa:'Checklist de verificação preparado para revisão humana.',commander:'Briefing decomposto em responsabilidades para o squad.'};
 const text=`[SIMULAÇÃO / SEM CÓDIGO EXECUTADO]\n${texts[roleFamilyOf(a)]||texts[a.role]||'Parte da especialidade organizada para o próximo agente.'}\n\nFeature: ${f.title}\nCriterios: ${f.criteria}\n\nEste e um registro ilustrativo. Nenhum arquivo foi escrito, teste executado ou resultado real verificado.`;
 f.outputs.push({agentId:a.id,at:nowISO(),text,simulated:true,error:false,costUsd:null,durationMs:null,sessionId:null});if(f.outputs.length>300)f.outputs.shift();
 roomTyping(null);simBeat(s,s.beats[s.i]);
 advanceRoute(f,a,text,false);
}
export function advanceRoute(f,a,text,real){
 const p=project(),mark=()=>{if(real)p.logs.at(-1).simulated=false;};
 if(f.step+1<f.route.length){const next=f.route[f.step+1];recordHandoff(a.id,next,f,real?text:`${text}\n\nContexto anterior: ${f.context.slice(0,1000)}`);if(real)p.handoffs.at(-1).simulated=false;mark();f.step++;f.currentAgentId=next;log(`${f.key}: etapa ${f.step+1}/${f.route.length} iniciada${real?'':' na demonstracao'}.`,'agent',next);mark();
  roomTyping(null);roomPush({kind:'baton',from:a.id,to:next,featureKey:f.key,text,simulated:!real});roomStepStart(f,a.id);save();render();refreshFeatureModal();scheduleStep(simulationStep);}
 else{f.status='review';f.currentAgentId=null;f.reworkNotes='';f.resumeSessionId=null;runner.featureId=null;log(`${f.key} enviada para revisão humana. Nenhuma entrega foi aprovada automaticamente.`,'review',a.id);mark();const single=runner.single,kind=runner.kind;
  roomTyping(null);roomPush({kind:'baton',from:a.id,to:null,featureKey:f.key,text,simulated:!real,spawn:kind==='spawn'});if(kind!=='spawn')roomPush({kind:'say',agentId:p.commanderId,featureKey:f.key,text:`${f.key} fechou a rota. A entrega está com você para revisão; aprovar libera quem depende dela.`});roomPush({kind:'review',featureId:f.id,featureKey:f.key});
  save();render();refreshFeatureModal();if(single){setRunner(null);save();render();toast(kind==='feature'?`${f.key} ${real?'concluída':'concluída na simulação'}. Revise a entrega.`:real?'Spawn concluído. Revise a entrega na tela de Features.':'Spawn simulado concluído. Revise a entrega na tela de Features.');}else scheduleStep(launchNext);}
}
export async function liveStep(f,a){
 const owner=runner,p=project();if(owner.inFlight)return;owner.inFlight=true;render();
 let exit;try{exit=await executeLiveStep(f,a,p,owner);}finally{owner.inFlight=false;}
 if(runner!==owner||exit.cancelled)return;
 if(exit.error||exit.isError){
  const message=exit.error||'Falha na execução do Claude Code.';
  f.outputs.push({agentId:a.id,at:nowISO(),text:`[FALHA] ${message}`,simulated:false,error:true,costUsd:exit.costUsd??null,durationMs:null,sessionId:exit.sessionId??null});
  f.status='ready';f.currentAgentId=null;f.step=0;setRunner(null);clearTimeout(timer);
  log(`${a.name} falhou em ${f.key}: ${message.slice(0,400)}. A feature voltou para Prontas.`,'agent',a.id,p);p.logs.at(-1).simulated=false;
  roomTyping(null);roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:`Não consegui concluir a ${f.key}: ${message.slice(0,600)}`,error:true});roomPush({kind:'system',text:`${f.key} voltou para Prontas e a execução parou.`,tone:'error'});
  save();render();refreshFeatureModal();refreshConsole();toast(`${a.name} falhou: ${message.slice(0,160)}`,'error');return;
 }
 const text=exit.result||'(o agente não retornou texto)';
 // The final report goes in the baton card: drop the bubble that only repeats it.
 const last=exit.room?.lastMain;if(last?.raw&&text.trim().startsWith(last.raw.slice(0,300)))roomRemove(last);
 f.outputs.push({agentId:a.id,at:nowISO(),text,simulated:false,error:false,costUsd:exit.costUsd??null,durationMs:exit.durationMs??null,sessionId:exit.sessionId??null});if(f.outputs.length>300)f.outputs.shift();
 log(`${a.name} concluiu a etapa de ${f.key}${exit.costUsd!=null?` / US$ ${exit.costUsd.toFixed(4)}`:''}.`,'agent',a.id,p);p.logs.at(-1).simulated=false;
 advanceRoute(f,a,text,true);
}
export function stopRun(){
 if(!runner)return;clearTimeout(timer);const planning=['planning','awaiting'].includes(runner.phase);
 for(const id of [runner.runId,runner.planRunId])if(id)bridgeFetch(`/api/runs/${id}/cancel`,{method:'POST'}).catch(error=>toast(error.message,'error'));
 const card=planning&&roomOf().messages.find(m=>m.id===runner.planMsgId);if(card){card.status='cancelled';roomUpdate(card);}
 const f=activeFeature();if(f){f.status='ready';f.currentAgentId=null;f.step=0;}setRunner(null);roomCalling.clear();
 for(const m of roomOf().messages)if(m.kind==='call'&&m.status==='open'){m.status='cancelled';roomUpdate(m);}
 roomTyping(null);roomPush({kind:'system',ops:'stop',text:planning?'Plano cancelado. Nenhuma feature foi alterada.':`Operação encerrada pelo operador.${f?` A ${f.key} voltou para Prontas.`:''}`,tone:'warn'});
 log(planning?'Plano cancelado pelo operador. Nenhuma feature foi alterada.':'Operação encerrada pelo operador. A feature interrompida volta para Prontas.','system');save();render();if(ui.modal==='features')openFeatures();refreshConsole();toast(planning?'Plano cancelado.':'Operação interrompida.');
}
export function openSpawn(agentId){
 if(!guardMutation()||!runGate())return;const a=agentById(agentId||ui.selectedId);if(!a)return;
 const candidates=project().features.filter(f=>!['done','review'].includes(f.status)&&depsReady(f));
 if(!candidates.length)return toast('Não há feature disponível para spawn. Adicione uma ou revise as dependências.','error');
 const live=liveMode();
 showModal('SPAWN <span class="word-tag">INDIVIDUAL</span>',(live?'CLAUDE CODE / claude -p / ':'SESSÃO SIMULADA / ')+a.name,`<form id="spawnForm"><div class="field"><label for="spawnFeature">FEATURE PARA ${E(a.name)}</label><select id="spawnFeature" name="featureId">${candidates.map(f=>`<option value="${E(f.id)}">${E(f.key)} / ${E(f.title)}</option>`).join('')}</select></div><div class="notice warning">${icon('info')}A rota desta feature será substituida por uma sessão individual de ${E(a.name)}. Depois, a entrega vai para revisão humana. ${live?`O Claude Code roda na pasta da operação, ${E(projectDirLabel())}, com permissão ${E(runtime().permissionMode)} e modelo ${E(runOptionsFor(a).model||'padrão')}.`:'Não há execução real de IA.'}</div><input type="hidden" name="agentId" value="${E(a.id)}"></form>`,cancelButton+'<button class="btn primary" type="submit" form="spawnForm">'+icon('play')+(live?'Spawn / claude -p':'Iniciar spawn / demo')+'</button>','narrow','spawn');
}
export function spawnAgent(form){if(!guardMutation()||!runGate())return;const d=new FormData(form),f=featureById(d.get('featureId')),a=agentById(d.get('agentId'));if(!f||!a||!project().agentIds.includes(a.id)||!depsReady(f)||['done','review'].includes(f.status))return toast('Feature ou agente indisponível.','error');f.route=[a.id];f.briefs=[];f.resumeStep=0;f.resumeSessionId=null;f.status='ready';setRunner({featureId:null,paused:false,single:true,phase:'running',kind:'spawn',label:f.key,sprintId:'',roomSeq:roomOf().seq});closeModal();log(`Spawn individual de ${a.name} solicitado para ${f.key}.`,'agent',a.id);roomPush({kind:'system',text:`Spawn individual de ${a.name} para ${f.key}. Sem comandante: a sessão é só dele.`});openOpsChat();launchNext(f.id);}
export function openReview(featureId){if(featureById(featureId))openOpsFeature(featureId);}
// Check the latest route pass so an earlier live run followed by a demo rework does not count as real.
export function hasRealDeliverable(f){
 const outputs=f?.outputs||[];
 if(!outputs.length)return false;
 const pass=outputs.slice(-Math.max(1,(f.route||[]).length));
 return pass.some(o=>o.simulated===false&&!o.error);
}
export function reviewHTML(f){
 const real=hasRealDeliverable(f);
 const outputs=f.outputs.map(o=>`<article class="review-output"><h3>${E(agentById(o.agentId)?.name||'AGENTE REMOVIDO')} / ${o.simulated?'REGISTRO SIMULADO':o.error?'FALHA NA EXECUÇÃO':'CLAUDE CODE'}</h3><time>${clock(o.at)}${o.costUsd!=null?` / US$ ${Number(o.costUsd).toFixed(4)}`:''}${o.durationMs?` / ${Math.round(o.durationMs/1000)}s`:''}${o.sessionId?` / sessão ${E(o.sessionId.slice(0,8))}`:''}</time><p>${E(o.text)}</p></article>`).join('');
 const body=`<div class="between" style="margin-bottom:20px"><span class="tag">${E(f.key)} / ${E(SCOPES[f.scope])}</span><span class="status-label ${f.status}">${E(STATUS[f.status].toUpperCase())}</span></div><h3 style="font-size:20px;font-weight:450;margin-bottom:18px">${E(f.title)}</h3><div class="eyebrow" style="margin-bottom:8px">CRITÉRIOS DE ACEITAÇÃO</div><p class="prose" style="margin-bottom:25px">${E(f.criteria)}</p><div class="eyebrow" style="margin-bottom:18px">ENTREGAS DOS ESPECIALISTAS</div>${outputs||'<p class="prose">Nenhum registro de entrega disponível ainda.</p>'}<div class="notice warning">${icon('info')}${real?'Registros do Claude Code: revise os arquivos alterados no repositório antes de aprovar. Aprovar libera as features dependentes.':'Estes registros sao simulados. Aprovar altera apenas o estado demonstrativo da feature; não valida código real.'}</div>`;
 const footer=f.status==='review'?`<button class="btn ghost" data-action="feature-rework" data-id="${E(f.id)}">${icon('edit')}Solicitar ajustes</button><button class="btn primary" data-action="feature-approve" data-id="${E(f.id)}">${icon('check')}${real?'Aprovar entrega':'Aprovar entrega / demo'}</button>`:'';
 return body+(footer?`<div class="ops-detail-actions">${footer}</div>`:'');
}
export function latestSessionFor(f,agentId){
 return[...(f?.outputs||[])].reverse().find(o=>o.agentId===agentId&&!o.simulated&&!o.error&&o.sessionId)?.sessionId||null;
}
export function openReworkModal(featureId){
 const f=featureById(featureId);if(!f||f.status!=='review')return toast('Somente features em revisão podem receber ajustes.','error');
 const route=f.route||[],defStep=Math.max(0,route.length-1);
 const stepsHTML=route.length?route.map((id,i)=>{const a=agentById(id),sid=latestSessionFor(f,id);return`<option value="${i}" ${i===defStep?'selected':''}>Etapa ${i+1}: ${E(a?.name||'Agente')} (${E(a?roleLabel(a):'especialista')})${sid?` · sessão ${E(sid.slice(0,8))}`:''}</option>`;}).join(''):'<option value="0">Etapa 1 (redistribuir rota)</option>';
 const hasSession=route.some(id=>!!latestSessionFor(f,id));
 showModal('SOLICITAR <span class="word-tag">AJUSTES</span>',`${E(f.key)} / ${E(f.title)}`,
  `<form id="reworkForm" novalidate><input type="hidden" name="featureId" value="${E(f.id)}"><div class="form-grid"><div class="field full"><label for="reworkNotes">NOTAS / O QUE AJUSTAR</label><textarea id="reworkNotes" name="notes" maxlength="4000" style="min-height:110px" placeholder="Descreva os ajustes esperados nesta entrega..." autofocus>${E(f.reworkNotes||'')}</textarea></div><div class="field full"><label for="reworkStep">RETOMAR A PARTIR DA ETAPA</label><select id="reworkStep" name="step">${stepsHTML}</select></div><div class="field full"><label><input type="checkbox" id="reworkKeepContext" name="keepContext" checked> Manter contexto e entregas anteriores da rota</label></div><div class="field full"><label><input type="checkbox" id="reworkUseResume" name="useResume" ${hasSession?'checked':'disabled'}> Retomar sessão do Claude Code (--resume) quando disponível na etapa</label></div></div></form>`,
  cancelButton+'<button class="btn primary" type="submit" form="reworkForm">'+icon('edit')+'Devolver para ajustes</button>','narrow','rework');
}
export function submitRework(form){
 const d=new FormData(form),step=Number(d.get('step')||0);
 approveFeature(d.get('featureId'),false,{notes:d.get('notes'),step:Number.isInteger(step)?step:0,keepContext:d.has('keepContext'),useResume:d.has('useResume')});
}
export function approveFeature(featureId,approve,opts={}){
 const f=featureById(featureId);if(!f||f.status!=='review')return toast('Somente features em revisão podem ser aprovadas.','error');
 const real=hasRealDeliverable(f);
 if(approve){
  f.status='done';f.step=0;f.currentAgentId=null;f.reworkNotes='';f.resumeStep=0;f.resumeSessionId=null;
 }else{
  const maxStep=Math.max(0,(f.route||[]).length-1);
  const step=Number.isInteger(opts.step)&&opts.step>=0&&opts.step<=maxStep?opts.step:0;
  const notes=String(opts.notes||'').trim().slice(0,4000);
  const keepContext=opts.keepContext!==false;
  f.status='ready';f.step=step;f.resumeStep=step;f.currentAgentId=null;f.reworkNotes=notes;
  if(!keepContext){f.context='';f.runStart=f.outputs.length;}
  const stepAgentId=f.route?.[step];
  f.resumeSessionId=opts.useResume&&stepAgentId?latestSessionFor(f,stepAgentId):null;
 }
 const noteSuffix=!approve&&f.reworkNotes?` — ${f.reworkNotes.slice(0,140)}`:'';
 log(`${f.key}: ${approve?'entrega aprovada pelo operador':'ajustes solicitados pelo operador'+noteSuffix}.`,'review',null,project(),!real);
 refreshBlocked();save();closeModal();render();
 toast(approve?(real?'Entrega aprovada. Dependências liberadas.':'Entrega aprovada na demonstracao. Dependências liberadas.'):'Feature devolvida para ajustes.');
}
/* Explicit handoffs keep the activity and the context together. */
export function openHandoffForm(){
 if(!guardMutation())return;const members=squad(),candidates=project().features.filter(f=>!['done','review','running'].includes(f.status));
 if(members.length<2)return toast('Associe pelo menos dois agentes ao projeto.','error');if(!candidates.length)return toast('Adicione uma feature pendente antes de criar um handoff.','error');
 const from=members.find(a=>a.id===ui.selectedId)||members[0],preferred=from.nextId||members.find(a=>a.id!==from.id).id;
 showModal('NOVO <span class="word-tag">HANDOFF</span>','TRANSFERÊNCIA DE ATIVIDADE / CONTEXTO EXPLICITO',`<form id="handoffForm" novalidate><div class="form-grid"><div class="field"><label for="handoffFrom">AGENTE DE ORIGEM</label><select id="handoffFrom" name="from">${members.map(a=>`<option value="${E(a.id)}" ${a.id===from.id?'selected':''}>${E(a.name)}</option>`).join('')}</select></div><div class="field"><label for="handoffTo">AGENTE DE DESTINO</label><select id="handoffTo" name="to">${members.map(a=>`<option value="${E(a.id)}" ${a.id===preferred?'selected':''}>${E(a.name)} / ${E(roleLabel(a))}</option>`).join('')}</select></div><div class="field full"><label for="handoffFeature">FEATURE / ATIVIDADE</label><select id="handoffFeature" name="featureId">${candidates.map(f=>`<option value="${E(f.id)}">${E(f.key)} / ${E(f.title)}</option>`).join('')}</select></div><div class="field full"><label for="handoffContext">CONTEXTO PARA O PRÓXIMO AGENTE</label><textarea id="handoffContext" name="context" maxlength="10000" style="min-height:140px" placeholder="O que foi definido? Qual e o próximo passo? Quais sao os contratos, restrições e critérios?"></textarea></div></div><div class="notice">${icon('flow')}Este handoff substitui a rota pendente da feature por Origem > Destino e preserva suas dependências. O registro é local; não inicia execução automaticamente.</div></form>`,cancelButton+'<button class="btn primary" form="handoffForm" type="submit">'+icon('arrow')+'Registrar handoff</button>','','handoff');
}
export function saveHandoff(form){
 if(!guardMutation())return;const d=new FormData(form),from=d.get('from'),to=d.get('to'),f=featureById(d.get('featureId')),context=String(d.get('context')||'').trim();
 if(from===to)return toast('Origem e destino precisam ser diferentes.','error');if(!context){$('#handoffContext').focus();return toast('Descreva o contexto da transferência.','error');}
 if(!f||!project().agentIds.includes(from)||!project().agentIds.includes(to)||['done','review','running'].includes(f.status))return toast('Feature ou agente indisponível.','error');
 f.route=[from,to];f.briefs=[];f.context=context;f.step=0;f.resumeStep=0;f.resumeSessionId=null;f.currentAgentId=null;f.status=depsReady(f)?'ready':'blocked';recordHandoff(from,to,f,context,true);ui.view='handoffs';ui.selectedId=to;save();closeModal();render();toast('Handoff registrado. A rota e o contexto foram atualizados.');
}
export function openHandoffHistory(){
 const handoffs=[...project().handoffs].reverse();
 showModal('REDE DE <span class="word-tag">HANDOFFS</span>',project().code+' / TRANSMISSÕES ENTRE ESPECIALISTAS',`<div class="modal-toolbar"><p>A tarefa muda de agente, mas o contexto acompanha a entrega. Os registros abaixo pertencem a demonstracao local.</p><button class="btn primary" data-action="handoff-new" ${runner?'disabled':''}>${icon('plus')}Novo handoff</button></div>${handoffs.length?`<div class="timeline">${handoffs.map(h=>`<article class="timeline-row"><time>${clock(h.at)}</time>${icon('flow')}<div><h3>${E(agentById(h.from)?.name||'REMOVIDO')} &rarr; ${E(agentById(h.to)?.name||'REMOVIDO')} <span class="muted">/ ${E(featureById(h.featureId)?.key||'ARQUIVADA')}</span></h3><p>${E(h.context.slice(0,600))}${h.context.length>600?'...':''}</p></div><span class="tag">${h.manual?'MANUAL':h.simulated===false?'CLAUDE':'DEMO'}</span></article>`).join('')}</div>`:emptyPanel('Nenhuma transferência ainda','Distribua as features e inicie a demonstracao, ou configure um handoff manual.','handoff-new','Configurar handoff')}`,'','','handoff-history');
}
