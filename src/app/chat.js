import { BRIDGE_TOKEN, bridgeFetch, liveMode, runMeta, runOptionsFor, runtime, streamRun } from './bridge.js';
import { ADR_STATUS, SCOPES, STATUS, roleLabel } from './catalog.js';
import { agentSystemPrompt } from './conventions-ui.js';
import { $, $$, E, clock, clone, id, renderMarkdown, toast } from './dom.js';
import { icon } from './icons.js';
import { adrStatusLabel, feFieldLabel, joinList, lang, priorityLabel, scopeLabel, statusLabel, t } from './i18n.js';
import { coWriterModel, effortChipHTML } from './models.js';
import { openDistribution, openSpawn, routeFor, startRun } from './runner.js';
import { squadById } from './squads.js';
import { activeAgent, activeFeature, agentById, createFeature, currentSprint, diskSync, ensureSetup, featureById, guardMutation, hasCycle, log, portrait, project, runner, save, setupOf, sprintById, sprintCode, sprintFeatures, sprintOf, squad, state, ui } from './state.js';
import { DOC_MD, DOC_ROWS, PRIORITIES, PROJECT_DOCS, TEAMS_AGENDA, adrBlockHTML, adrSkeleton, adrValues, cancelButton, closeModal, confirmAction, depsReady, docBadges, openOpsFeature, openOpsSection, projectGaps, refreshBlocked, render, renumberAdrs, saveProject, setSprintOpen, showModal } from './views.js';

/* Feature editor (modal) with co-writing by the squad's PRD scout: the person talks in natural language, the agent
   fills Scope, Criteria, and Tasks through the bridge (claude -p, no tools) and every change can be undone. */
export const FE_FIELD_ID={title:'featureTitle',description:'featureDescription',criteria:'featureCriteria',tasks:'featureTasks',briefing:'docBriefing',vision:'docVision',scopeIn:'docScopeIn',scopeOut:'docScopeOut',glossary:'docGlossary',architecture:'docArchitecture',adrs:'docAdrList'},FE_FIELD_LABEL={title:'Título',description:'Escopo',criteria:'Critérios',tasks:'Tarefas',briefing:'Briefing',vision:'Visão do produto',scopeIn:'Dentro do escopo',scopeOut:'Fora do escopo',glossary:'Glossário',architecture:'Visão geral',adrs:'ADRs'};
export const COWRITE_SYSTEM=['# Modo co-escrita de feature (SQUAD/CODE)','Você está co-escrevendo UMA feature com a pessoa, dentro do editor do SQUAD/CODE. Não execute nada, não use ferramentas e não escreva código.','- Responda em português do Brasil, com mensagens curtas de chat (até 5 frases), no jeito da sua SOUL. Se faltar informação importante, faça no máximo 2 perguntas.','- A mensagem é conversa: texto corrido, sem travessões, sem listas e sem negrito. Markdown, listas e subtítulos ficam só dentro dos campos do JSON, sempre sem emojis.','- Se houver o que atualizar ou uma pergunta com opções, termine com UM bloco ```json contendo só as chaves necessárias:','  - "ask": {"question": "pergunta curta", "options": ["opção 1", "opção 2"]} para perguntar com 2 a 4 opções curtas de escolha única. As opções viram botões e a pessoa também pode responder escrevendo. Use quando uma escolha ajudar a decidir; a pergunta vai só aí, não a repita no texto;','  - "scope": escopo em Markdown (o que deve ser entregue, comportamento esperado e limites; parágrafos curtos, listas e subtítulos ### quando ajudarem);','  - "criteria": lista de critérios de aceitação verificáveis, um por item;','  - "tasks": lista de tarefas técnicas pequenas e ordenadas, uma por item;','  - "title": só se o título estiver vazio ou se a pessoa pedir.','- Os campos são Markdown. Nos itens de "criteria" e "tasks", escreva só o texto de cada item, sem marcadores.','- Parta do conteúdo atual do formulário: preserve o que a pessoa escreveu e mude só o necessário. Cada valor do JSON substitui o campo inteiro.','- Siga as suas diretrizes de PRD no formato dos critérios e das histórias.'].join('\n');
// Bridge options of every chat turn (co-writing and agent chat), over runOptionsFor: text only, streamed (partial).
export const CHAT_RUN={tools:[],allowedTools:[],permissionMode:'dontAsk',partial:true,timeoutSec:180};
export function coWriterAgent(){const p=project(),q=squadById(p.squadId);return agentById(q?.prdId)||agentById(q?.commanderId)||agentById(p.commanderId)||null;}
export function featureDraftFor(featureId,sprintId){const p=project(),f=featureById(featureId),sid=(sprintById(sprintId,p)||sprintById(ui.opsLast?.sprintId,p)||currentSprint(p))?.id||'',maxKey=Math.max(0,...p.features.map(x=>parseInt(x.key.replace(/\D/g,''),10)||0));return{key:f?f.id:'new',feature:f?clone(f):createFeature('',maxKey+1,{criteria:'',scope:ui.opsLast?.scope&&ui.opsLast.scope!=='setup'?ui.opsLast.scope:'fullstack',priority:ui.opsLast?.priority||'P1',sprintId:sid,dependencies:setupOf(p)?[setupOf(p).id]:[]}),isNew:!f};}
export function openFeatureEditor(featureId,sprintId){
 if(!guardMutation())return;const existing=featureById(featureId);if(!existing&&project().features.length>=150)return toast(t('fe.limitReached'),'error');
 if(existing&&['done','review','running'].includes(existing.status))return openOpsFeature(existing.id);
 ui.opsFeature=null;render();
 ui.opsFeatureDraft=featureDraftFor(existing?.id,sprintId);ui.featureChat=newFeatureChat(existing?.id||'new');
 const d=ui.opsFeatureDraft,f=d.feature,p=project();
 showModal(d.isNew?t('fe.newTitle'):t('fe.editTitle'),`${p.code} / ${f.key}${d.isNew?` / ${t('fe.newTag')}`:` / ${statusLabel(f.status)}`}`,featureEditorHTML(f),`${d.isNew||f.setup?'':`<button class="btn danger square" data-action="feature-delete" data-id="${E(f.id)}" aria-label="${E(t('fe.deleteAria'))}" title="${E(t('fe.deleteAria'))}">${icon('trash')}</button>`}<span class="grow"></span>${cancelButton()}<button class="btn primary" type="submit" form="featureForm">${icon('check')}${E(t('fe.saveBtn'))}</button>`,'wide feature-editor','feature');
 renderFeatureChat();requestAnimationFrame(()=>$$('#featureForm .fe-area').forEach(autoGrow));
}
export function featureEditorHTML(f){
 const others=project().features.filter(x=>x.id!==f.id),a=coWriterAgent(),model=coWriterModel(a),live=liveMode(),depKeys=f.dependencies.map(x=>featureById(x)?.key).filter(Boolean);
 return`<div class="fe-layout"><form id="featureForm" class="fe-form" novalidate>
<input id="featureTitle" class="fe-title" name="title" value="${E(f.title)}" maxlength="120" placeholder="${E(t('fe.titlePlaceholder'))}" autocomplete="off" autofocus aria-label="${E(t('fe.titlePlaceholder'))}">
<div class="fe-meta"><label class="fe-select"><span>${E(t('fe.areaLabel'))}</span><select id="featureScope" name="scope">${Object.keys(SCOPES).filter(k=>k!=='setup'||f.setup).map(k=>`<option value="${k}" ${f.scope===k?'selected':''}>${E(scopeLabel(k))}</option>`).join('')}</select></label><label class="fe-select"><span>${E(t('fe.priorityLabel'))}</span><select id="featurePriority" name="priority">${PRIORITIES.map(([v])=>`<option value="${v}" ${f.priority===v?'selected':''}>${E(priorityLabel(v))}</option>`).join('')}</select></label><label class="fe-select"><span>${E(t('fe.sprintLabel'))}</span><select id="featureSprint" name="sprintId"${f.setup?` disabled title="${E(t('sprint.setupLocked'))}"`:''}>${project().sprints.map(s=>`<option value="${E(s.id)}" ${sprintOf(f)===s?'selected':''}>${E(sprintCode(s))} / ${E(s.name)}</option>`).join('')}</select></label></div>
${FE_MD.map(def=>feMdFieldHTML(def,f[def.field]||'')).join('')}
<details class="fe-deps"${f.dependencies.some(x=>!featureById(x)?.setup)?' open':''}><summary>${E(t('fe.depsLabel'))} <small id="feDepSummary">${depKeys.length?E(depKeys.join(', ')):E(t('common.none'))}</small></summary><div class="fe-dep-list">${f.setup?`<p class="hint">${E(t('fe.setupDepsHint'))}</p>`:others.map(x=>`<label class="fe-dep"${x.setup?` title="${E(t('fe.setupDepTip'))}"`:''}><input type="checkbox" name="dependencies" value="${E(x.id)}" ${f.dependencies.includes(x.id)||x.setup?'checked':''}${x.setup?' disabled':''}><span><b>${E(x.key)}</b> ${E(x.title)}</span></label>`).join('')||`<p class="hint">${E(t('fe.noOtherFeatures'))}</p>`}</div></details>
</form>${feChatHTML(a,model,live)}</div>`;
}
export function autoGrow(el){if(!el)return;el.style.height='auto';el.style.height=Math.max(el.classList.contains('fe-area')?84:0,el.scrollHeight+2)+'px';}
export function flashField(el){el.classList.remove('fe-updated');void el.offsetWidth;el.classList.add('fe-updated');setTimeout(()=>el.classList.remove('fe-updated'),1800);}
// Markdown blocks (Scope, Criteria, Tasks): rendered like the guidelines preview, click to edit the source, collapsible.
export const FE_MD=[
 {field:'description',id:'featureDescription',name:'description',get label(){return t('fe.md.scopeLabel');},get hint(){return t('fe.md.scopeHint');},get placeholder(){return t('fe.md.scopePlaceholder');},get empty(){return t('fe.md.scopeEmpty');}},
 {field:'criteria',id:'featureCriteria',name:'criteria',get label(){return t('fe.md.criteriaLabel');},get hint(){return t('fe.md.criteriaHint');},get placeholder(){return t('fe.md.criteriaPlaceholder');},get empty(){return t('fe.md.criteriaEmpty');}},
 {field:'tasks',id:'featureTasks',name:'tasks',get label(){return t('fe.md.tasksLabel');},get hint(){return t('fe.md.tasksHint');},get placeholder(){return t('fe.md.tasksPlaceholder');},get empty(){return t('fe.md.tasksEmpty');}}
];
export const FE_MD_TOOLS=[['bold','B','fe.tool.bold'],['italic','I','fe.tool.italic'],['h','H','fe.tool.h'],['ul','•','fe.tool.ul'],['check','☐','fe.tool.check'],['code','</>','fe.tool.code']];
export function feCount(field,v){const txt=String(v||'').trim();if(!txt)return t('common.empty');if(['description','briefing','vision','architecture'].includes(field)){const n=txt.split(/\s+/).length;return t(n===1?'fe.count.wordOne':'fe.count.wordMany',{n});}if(DOC_MD.some(d=>d.list&&d.field===field)){const n=txt.split('\n').filter(l=>l.trim()).length;return t(field==='glossary'?(n===1?'fe.count.termOne':'fe.count.termMany'):(n===1?'fe.count.itemOne':'fe.count.itemMany'),{n});}const lines=txt.split('\n').filter(l=>l.trim()&&!/^#{1,6}\s/.test(l.trim())),bullets=lines.filter(l=>/^\s*(?:[-*•]|\d+[.)])\s+/.test(l)).length,n=bullets||lines.length;return t(field==='tasks'?(n===1?'fe.count.taskOne':'fe.count.taskMany'):(n===1?'fe.count.critOne':'fe.count.critMany'),{n});}
// List fields (scope, glossary) hold one item per line, like the export: one bullet per line, the glossary term in bold.
export function feViewHTML(def,v){if(!String(v||'').trim())return`<p class="fe-md-empty">${E(def.empty)}</p>`;if(!def.list)return renderMarkdown(v);return`<ul>${String(v).split('\n').map(l=>l.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,'')).filter(Boolean).map(l=>{const m=def.field==='glossary'&&l.match(/^(.+?)\s*(?::|—|–|\s-\s)\s*(.+)$/);return`<li>${m?`<b>${E(m[1])}</b>: ${E(m[2])}`:E(l)}</li>`;}).join('')}</ul>`;}
export function feMdFieldHTML(def,value){const edit=!String(value||'').trim(),lbl=def.label;return`<section class="fe-md${edit?' editing':''}" data-field="${def.field}"><header class="fe-md-head"><button type="button" class="fe-md-toggle" data-action="fe-collapse" aria-expanded="true"><span class="fe-chev"></span>${E(lbl)}<small>${E(def.hint)}</small></button><em class="fe-md-count">${E(feCount(def.field,value))}</em><div class="fe-md-modes" role="group" aria-label="${E(t('fe.modeAria',{label:lbl.toLowerCase()}))}"><button type="button" data-action="fe-md-mode" data-mode="view" class="${edit?'':'on'}">${E(t('fe.modeView'))}</button><button type="button" data-action="fe-md-mode" data-mode="edit" class="${edit?'on':''}">${E(t('fe.modeEdit'))}</button></div></header><div class="fe-md-body">${def.list?'':`<div class="fe-md-tools">${FE_MD_TOOLS.map(([k,l,tk])=>{const tip=t(tk);return`<button type="button" data-action="fe-md-tool" data-tool="${k}" title="${E(tip)}" aria-label="${E(tip)}">${E(l)}</button>`;}).join('')}</div>`}<div class="conv-md fe-md-view" data-action="fe-md-open" tabindex="0" role="button" aria-label="${E(t('fe.editFieldAria',{label:lbl.toLowerCase()}))}">${feViewHTML(def,value)}</div><textarea id="${def.id}" class="fe-area" name="${def.name}" maxlength="${def.max||8000}" placeholder="${E(def.placeholder)}" aria-label="${E(lbl)}">${E(value||'')}</textarea></div></section>`;}
export function feMdRefresh(sec){const def=[...FE_MD,...DOC_MD].find(d=>d.field===sec?.dataset.field),ta=sec?.querySelector('.fe-area');if(!def||!ta)return;sec.querySelector('.fe-md-view').innerHTML=feViewHTML(def,ta.value);sec.querySelector('.fe-md-count').textContent=feCount(def.field,ta.value);}
export function feMdMode(sec,mode){if(!sec)return;const ta=sec.querySelector('.fe-area');sec.classList.toggle('editing',mode==='edit');sec.querySelectorAll('[data-action="fe-md-mode"]').forEach(b=>b.classList.toggle('on',b.dataset.mode===mode));if(mode==='edit'){sec.classList.remove('collapsed');sec.querySelector('[data-action="fe-collapse"]')?.setAttribute('aria-expanded','true');autoGrow(ta);ta.focus();}else feMdRefresh(sec);}
// Toolbar: wraps the selection (bold/italic/code) or prefixes the selected lines (heading/list/checklist); applying again removes it.
export function feMdTool(ta,tool){
 if(!ta)return;const s=ta.selectionStart,e=ta.selectionEnd,v=ta.value,wrap={bold:'**',italic:'*',code:'`'}[tool];
 if(wrap){const sel=v.slice(s,e),around=v.slice(s-wrap.length,s)===wrap&&v.slice(e,e+wrap.length)===wrap,inside=sel.length>2*wrap.length&&sel.startsWith(wrap)&&sel.endsWith(wrap);
  if(around){ta.value=v.slice(0,s-wrap.length)+sel+v.slice(e+wrap.length);ta.setSelectionRange(s-wrap.length,e-wrap.length);}
  else if(inside){const txt=sel.slice(wrap.length,-wrap.length);ta.value=v.slice(0,s)+txt+v.slice(e);ta.setSelectionRange(s,s+txt.length);}
  else{const txt=sel||t('fe.tool.sampleText');ta.value=v.slice(0,s)+wrap+txt+wrap+v.slice(e);ta.setSelectionRange(s+wrap.length,s+wrap.length+txt.length);}}
 else{const prefix={h:'### ',ul:'- ',check:'- [ ] '}[tool];if(!prefix)return;const ls=v.lastIndexOf('\n',s-1)+1,nl=v.indexOf('\n',e),le=nl<0?v.length:nl,lines=v.slice(ls,le).split('\n'),all=lines.every(l=>l.startsWith(prefix));const block=lines.map(l=>all?l.slice(prefix.length):prefix+l.replace(/^(?:#{1,6}\s+|[-*]\s+(?:\[[ xX]\]\s+)?)/,'')).join('\n');ta.value=v.slice(0,ls)+block+v.slice(le);ta.setSelectionRange(ls,ls+block.length);}
 ta.focus();ta.dispatchEvent(new Event('input',{bubbles:true}));
}
// Single path for programmatic changes (agent replies, undo): value + render + expand + highlight.
export function setFeField(field,value,opts={}){
 const el=document.getElementById(FE_FIELD_ID[field]);if(!el)return;el.value=value;autoGrow(el);const sec=el.closest('.fe-md');if(!sec){flashField(el);if(opts.write)el.scrollIntoView({block:'nearest',behavior:feReduced()?'auto':'smooth'});return;}
 sec.classList.remove('collapsed');sec.querySelector('[data-action="fe-collapse"]')?.setAttribute('aria-expanded','true');if(document.activeElement!==el&&value.trim())feMdMode(sec,'view');else feMdRefresh(sec);
 sec.classList.remove('fe-updated');void sec.offsetWidth;sec.classList.add('fe-updated');setTimeout(()=>sec.classList.remove('fe-updated'),1800);
 if(opts.write&&!feReduced()){const view=sec.querySelector('.fe-md-view'),parts=[...view.querySelectorAll('p,li,h3,h4,h5,h6,pre')];parts.forEach((n,i)=>n.style.setProperty('--i',i));view.classList.remove('fe-writing');void view.offsetWidth;view.classList.add('fe-writing');
  sec.querySelector('.fe-agent-badge')?.remove();sec.querySelector('.fe-md-toggle')?.insertAdjacentHTML('afterend',`<span class="fe-agent-badge">✎ ${E(chatAgent(chatNow())?.name||t('common.agentUpper'))}</span>`);
  setTimeout(()=>{view.classList.remove('fe-writing');sec.querySelector('.fe-agent-badge')?.remove();},900+70*parts.length);sec.scrollIntoView({block:'nearest',behavior:'smooth'});}
}
// Co-writing chat, iMessage style: incremental DOM (bubbles pop in, smooth scroll), typing dots, sends queued while the agent
// replies, and replies that edit the fields one at a time. The conversation lives in memory per feature for the session only.
export function feQuick(){return[[t('chat.quick1Label'),t('chat.quick1Text')],[t('chat.quick2Label'),t('chat.quick2Text')],[t('chat.quick3Label'),t('chat.quick3Text')]];}
export const FE_QUICK=[['chat.quick1Label','chat.quick1Text'],['chat.quick2Label','chat.quick2Text'],['chat.quick3Label','chat.quick3Text']];
export function feReduced(){return document.body.classList.contains('reduce-motion')||matchMedia('(prefers-reduced-motion: reduce)').matches;}
export function feWait(ms){return new Promise(r=>setTimeout(r,feReduced()?0:ms));}
export function newFeatureChat(featureId){const saved=ui.featureChats?.[featureId];return{kind:'feature',featureId,greeting:saved?.greeting||feGreeting(coWriterAgent()),messages:saved?saved.messages.map(m=>({...m})):[],seq:saved?.seq||0,queue:[],busy:false,runId:null,started:0,token:null,read:false,opened:Date.now()};}
export function feClock(ts){const d=new Date(ts),today=d.toDateString()===new Date().toDateString();return`${today?t('chat.today'):d.toLocaleDateString(lang(),{day:'2-digit',month:'short'})} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}
// SOUL in the conversation: tone, rhythm and greeting of the agent (never the rules, the technical content or the JSON).
export function feGreeting(a,fallback){const list=(a?.hellos||[]).map(h=>String(h).trim()).filter(Boolean);return list.length?list[Math.floor(Math.random()*list.length)]:fallback||t('chat.defaultGreeting');}
export function soulBlock(a,greeting){const soul=String(a?.soul||'').trim(),hello=String(greeting||'').trim();if(!soul&&!hello)return'';return['## SOUL: como você conversa',soul,'- A SOUL é o seu temperamento, não um personagem. Converse como uma pessoa de verdade mandando mensagem para um colega de trabalho: primeira pessoa, frases naturais e variadas, no seu ritmo e com o seu humor.','- Nada de bordões, trocadilhos repetidos ou metáforas temáticas forçadas. Se uma comparação vier natural, uma basta.','- Nunca use travessão (— ou –) nem hífen como pontuação. Use vírgula, ponto ou dois-pontos.','- Fuja do jeito de texto de IA: não abra com "Claro!", "Boa pergunta" ou "Ótima pergunta!", não feche com "Espero ter ajudado" ou "Em resumo", não use títulos, negrito ou listas com marcadores na mensagem, não enfileire adjetivos nem itens de três em três e não termine toda mensagem com uma pergunta genérica.','- Você está sempre de prontidão: responde na hora, pronto para agir.','- A SOUL muda só o tom da conversa: não muda as regras, o conteúdo técnico nem o formato do JSON dos campos.',hello?`- Você abriu esta conversa dizendo: "${hello}". Não repita o cumprimento.`:''].filter(Boolean).join('\n');}
export function coWriteRoleTag(a){return a?.role==='po'?t('slot.prd'):a?.role==='architect'?t('slot.adr'):a?roleLabel(a).toUpperCase():'';}
export function feChatHTML(a,model,live,opts={}){
 const rawName=a?.name||opts.none||t('chat.noPrd'),name=E(rawName),send='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>';
 // Header unchanged (avatar, name + model chip, role); only the conversation below follows the iMessage style.
 return`<aside class="fe-chat" aria-label="${E(t('chat.ariaWith',{name:rawName}))}"><header class="fe-chat-head">${a?`<img src="${portrait(a)}" alt="">`:''}<div><div class="fe-chat-id"><strong>${name}</strong>${a?`<span class="fe-model" title="${E(model.title)}">${E(model.label)}</span>${effortChipHTML(model.effort)}`:''}</div><small>${E(t('chat.cowriteSub',{role:coWriteRoleTag(a)}))}</small></div></header>
<div class="fe-msgs" id="feMsgs" aria-live="polite"></div><button type="button" class="fe-jump" id="feJump" data-action="fe-jump" hidden>${E(t('chat.newMsg'))}</button>
${live&&a?`<div class="fe-compose"><div class="fe-suggest" id="feSuggest">${(opts.quick||feQuick()).map(([l,txt])=>`<button type="button" data-action="fe-quick" data-text="${E(txt)}">${E(l)}</button>`).join('')}</div><div class="fe-pill"><textarea id="feChatInput" rows="1" maxlength="4000" placeholder="${E(t('chat.msgPlaceholder',{name:rawName}))}" aria-label="${E(t('chat.msgPlaceholder',{name:rawName}))}"></textarea><button type="button" class="fe-send" data-action="fe-send" aria-label="${E(t('chat.sendAria'))}" title="${E(t('chat.sendTip'))}" disabled>${send}</button></div></div>`:`<div class="fe-compose offline"><p class="fe-note">${a?t('chat.offlineNote'):E(opts.missing||t('chat.missingPrd'))}</p></div>`}</aside>`;
}
export function feFootHTML(m){
 const out=[];
 if(m.editing)out.push(`<span class="fe-editing">${E(t('chat.editingField',{field:feFieldLabel(m.editing)}))}</span>`);
 else if(m.updated?.length)out.push(`<span class="fe-edits">${m.updated.map(k=>`<button type="button" class="fe-field-chip" data-action="fe-field" data-field="${k}">${E(feFieldLabel(k))}</button>`).join('')}${m.prev?`<button type="button" class="link-button" data-action="fe-undo" data-mid="${m.id}">${E(t('common.undo'))}</button>`:`<em>${E(t('common.undone'))}</em>`}</span>`);
 const fmtCost=v=>lang()==='pt-BR'?Number(v).toFixed(4).replace('.',','):Number(v).toFixed(4);
 const meta=[m.cost!=null?`US$ ${fmtCost(m.cost)}`:'',m.secs?`${m.secs} s`:''].filter(Boolean).join(' · ');
 if(meta)out.push(`<small class="fe-meta-line">${meta}</small>`);
 return out.join('');
}
export function feMsgHTML(m){
 if(m.role==='system')return`<div class="fe-row system" data-mid="${m.id}"><p class="fe-note${m.error?' error':''}">${E(m.text)}${m.retry?` <button type="button" class="link-button" data-action="fe-retry" data-mid="${m.id}">${E(t('chat.retry'))}</button>`:''}</p></div>`;
 const c=chatNow(),tag=h=>teamsMentionOn(c)?teamsMentionHTML(h,c):h,body=m.role==='agent'?`<div class="fe-bubble-md">${tag(renderMarkdown(m.text))}</div>`:tag(E(m.text).replace(/\n/g,'<br>')),who=c?.group&&m.agentId?` data-who="${E(m.agentId)}"`:'';
 return`<div class="fe-row ${m.role}" data-mid="${m.id}"${who}>${feSenderFor(m)}<div class="fe-bubble ${m.role}${m.live?' live':''}">${body}</div>${m.role==='agent'?`<div class="fe-foot">${feFootHTML(m)}</div>${acPickHTML(m)}`:''}</div>`;
}
// Group chat (c.group): the agent's portrait and name above the first bubble of each run of its messages.
export function feSenderHTML(a,at){return a?`<span class="fe-sender"><img src="${portrait(a)}" alt="">${E(a.name)}${at&&ui.modal==='teams'?`<time>${feClock(at).split(' ').pop()}</time>`:''}</span>`:'';}
export function feSenderFor(m){const c=chatNow();if(!c?.group||m.role!=='agent'||!m.agentId)return'';const i=c.messages.indexOf(m),prev=i>0?c.messages[i-1]:null,before=prev?(prev.role==='agent'?prev.agentId:null):c.group.at(-1);return before===m.agentId?'':feSenderHTML(agentById(m.agentId),m.at);}
// Who is typing in a group chat (name over the dots); the row's data-who keeps the bubble tails per author.
export function chatWho(a){const row=$('#feMsgs .fe-typing-row'),el=row?.querySelector('.fe-typing-who');if(!el)return;const on=!!(a&&chatNow()?.group);el.innerHTML=on?`<img src="${portrait(a)}" alt="">${E(a.name)}`:'';if(on)row.dataset.who=a.id;else delete row.dataset.who;}
export function feTimeBefore(list,i){const m=list[i],p=list[i-1];return p&&m.at-p.at>5*60e3?`<div class="fe-time">${feClock(m.at)}</div>`:'';}
// The chat on screen: the agent chat (phone) or the co-writing chat of the feature editor; both use the same DOM ids.
export function chatNow(){return ui.modal==='agent-chat'?ui.agentChat:ui.modal==='teams'?ui.docChat:ui.featureChat;}
/* Chats between openings (ui.featureChats / agentChats / docChats) and, with the bridge, in the database (PUT /api/chats/:kind/:key):
   each turn 800 ms after the last change, at once when the chat closes, by beacon when the page closes. */
export const CHAT_MAPS={feature:'featureChats',agent:'agentChats',doc:'docChats'},chatSaveQ=new Map();let chatSaveTimer=0;
export function chatKey(c){return c?.kind==='feature'?(c.featureId&&c.featureId!=='new'?c.featureId:''):c?.kind==='doc'?c.key||'':c?.kind==='agent'?c.agentId||'':'';}
// What a chat keeps: no live bubble, undo snapshot or retry handle; an agent chat's old options are spent.
export function chatSnapshot(c){
 const msgs=c.messages.filter(m=>!m.live);
 if(c.kind==='agent')return{seq:c.seq,greeting:c.greeting,focus:c.focus,messages:msgs.map(m=>({...m,used:m.used||!!(m.options||m.list),retry:null}))};
 const out={seq:c.seq,greeting:c.greeting,messages:msgs.map(m=>({...m,prev:null,editing:null,retry:null}))};
 if(c.kind==='doc')Object.assign(out,{greetings:c.greetings,since:c.since});return out;
}
export function chatStash(c){const key=chatKey(c),map=CHAT_MAPS[c?.kind];if(!key||!map||!c.messages.length)return;(ui[map]||(ui[map]={}))[key]=chatSnapshot(c);chatPersist(c);chatFlush();}
export function chatPersist(c){if(!diskSync.on||!chatKey(c))return;chatSaveQ.set(c.kind+':'+chatKey(c),c);clearTimeout(chatSaveTimer);chatSaveTimer=setTimeout(chatFlush,800);}
export function chatFlush(leaving=false){
 clearTimeout(chatSaveTimer);chatSaveTimer=0;
 for(const [qid,c] of chatSaveQ){chatSaveQ.delete(qid);const key=chatKey(c);if(!key||!c.messages.length)continue;
  const url=`/api/chats/${c.kind}/${encodeURIComponent(key)}`,body=JSON.stringify({projectId:c.kind==='feature'?project().id:null,data:chatSnapshot(c)});
  if(leaving&&navigator.sendBeacon&&body.length<60000&&navigator.sendBeacon(`${url}?token=${BRIDGE_TOKEN}`,new Blob([body],{type:'application/json'})))continue;
  bridgeFetch(url,{method:'PUT',body,keepalive:leaving&&body.length<60000}).catch(()=>{});}
}
export function chatAgent(c){return c?.kind==='agent'||c?.kind==='doc'?agentById(c.speakerId||c.agentId):coWriterAgent();}
export function renderFeatureChat(onReady){
 const box=$('#feMsgs'),c=chatNow();if(!box||!c)return;
 const greet=!c.greeted&&!c.messages.length&&!feReduced(),hellos=c.group?c.group.map(id=>({a:agentById(id),text:c.greetings?.[id]})).filter(h=>h.a&&h.text):[{text:c.greeting||feGreeting(chatAgent(c))}];
 box.innerHTML=`<div class="fe-time">${feClock(c.messages[0]?.at||c.opened)}</div>`+hellos.map((h,i)=>`<div class="fe-row agent" data-mid="welcome${i||''}"${h.a?` data-who="${E(h.a.id)}"`:''}${greet?' hidden':''}>${h.a?feSenderHTML(h.a):''}<div class="fe-bubble agent">${teamsMentionOn(c)?teamsMentionHTML(E(h.text),c):E(h.text)}</div></div>`).join('')+c.messages.map((m,i)=>feTimeBefore(c.messages,i)+feMsgHTML(m)).join('')+`<div class="fe-row agent fe-typing-row" hidden><span class="fe-sender fe-typing-who"></span><div class="fe-bubble agent fe-typing" aria-label="${E(t('chat.typingAria'))}"><i></i><i></i><i></i></div><button type="button" class="link-button fe-stop" data-action="fe-stop">${E(t('chat.stop'))}</button></div>`;
 chatWho(c.busy?agentById(c.speakerId):null);chatTyping(c.busy&&!!c.runId,false);chatReceipt();chatSuggest();chatTails();box.scrollTop=box.scrollHeight;feSendState();
 // Each greeting pops after its own typing dots: a group chat greets agent by agent.
 if(greet){const row=box.querySelector('.fe-typing-row'),ws=[...box.querySelectorAll('[data-mid^="welcome"]')];let k=0;row.classList.add('greet');chatWho(hellos[0]?.a);chatTyping(true);
  const next=()=>{if(chatNow()!==c)return;const w=ws[k++];if(w){w.hidden=false;w.classList.add('fe-pop');}if(k<ws.length){chatWho(hellos[k].a);chatTails();setTimeout(next,700);return;}row.classList.remove('greet');chatWho(null);if(!c.busy)chatTyping(false);c.greeted=true;chatTails();onReady?.();};
  setTimeout(next,850);}else{c.greeted=true;onReady?.();}
}
// Tail only on the last bubble of each run of the same author (the typing bubble has its own "thought" dots).
export function chatTails(){const rows=$$('#feMsgs .fe-row:not([hidden])');rows.forEach((r,i)=>{const b=r.querySelector('.fe-bubble');if(!b||b.classList.contains('fe-typing'))return;const who=r.classList.contains('user')?'user':'agent',next=rows[i+1];b.classList.toggle('tail',!(next&&next.classList.contains(who)&&next.querySelector('.fe-bubble')&&next.dataset.who===r.dataset.who));});}
export function chatReceipt(){const box=$('#feMsgs'),c=chatNow();if(!box||!c)return;box.querySelector('.fe-receipt')?.remove();const last=c.messages.at(-1);if(last?.role!=='user')return;box.querySelector(`[data-mid="${last.id}"]`)?.insertAdjacentHTML('afterend',`<div class="fe-receipt">${E(c.read?t('chat.read'):t('chat.delivered'))}</div>`);}
export function chatSuggest(){const s=$('#feSuggest');if(s)s.hidden=chatNow()?.messages.some(m=>m.role==='user');}
export function feNearBottom(box){return box.scrollHeight-box.scrollTop-box.clientHeight<90;}
export function feScroll(box,follow){if(!box)return;const jump=$('#feJump');if(follow){box.scrollTo({top:box.scrollHeight,behavior:feReduced()?'auto':'smooth'});if(jump)jump.hidden=true;}else if(jump)jump.hidden=false;}
export function chatTyping(on,animate=true){const box=$('#feMsgs'),row=box?.querySelector('.fe-typing-row');if(!row)return;const near=feNearBottom(box);if(on&&row.hidden){row.hidden=false;row.classList.remove('streaming');if(animate){row.classList.remove('fe-pop');void row.offsetWidth;row.classList.add('fe-pop');}}else if(!on)row.hidden=true;chatTails();if(on)feScroll(box,near);}
export function chatPush(m){
 const c=chatNow();if(!c)return m;m.id=m.id||'m'+(++c.seq);m.at=m.at||Date.now();const box=$('#feMsgs');
 // Only the latest agent message keeps its options: a new message from the person retires the earlier ones.
 if(m.role==='user')for(const x of c.messages)if(!x.used&&(x.options||x.list)){x.used=true;box?.querySelector(`[data-mid="${x.id}"] .ac-pick`)?.remove();}
 c.messages.push(m);chatPersist(c);if(!box)return m;const near=feNearBottom(box),i=c.messages.length-1;
 if(m.role==='agent'&&ui.modal==='teams'&&$('#atRoot')?.dataset.tab==='docs'){const u=$('#atUnread');if(u)u.hidden=false;}
 box.querySelector('.fe-typing-row').insertAdjacentHTML('beforebegin',feTimeBefore(c.messages,i)+feMsgHTML(m));
 box.querySelector(`[data-mid="${m.id}"]`)?.classList.add('fe-pop');
 chatTails();chatReceipt();chatSuggest();feScroll(box,near||m.role==='user');return m;
}
export function chatFooter(m){chatPersist(chatNow());const f=$(`#feMsgs [data-mid="${m.id}"] .fe-foot`);if(f)f.innerHTML=feFootHTML(m);}
export function feSendState(){const i=$('#feChatInput'),b=$('.fe-send');if(i&&b)b.disabled=!i.value.trim();}
export function coWritePrompt(a,msgs){
 const p=project(),f=ui.opsFeatureDraft?.feature,val=id=>(document.getElementById(id)?.value||'').trim(),clip=(s,n)=>s.length>n?s.slice(0,n)+' […]':s,c=ui.featureChat,fresh=new Set(msgs.map(m=>m.id));
 const deps=[...document.querySelectorAll('#featureForm [name=dependencies]:checked')].map(x=>featureById(x.value)?.key).filter(Boolean);
 const others=p.features.filter(x=>x.id!==f?.id).map(x=>`- ${x.key}: ${x.title} (${SCOPES[x.scope]||x.scope}, ${x.priority})`).join('\n');
 const history=[`${a.name}: ${c.greeting||feGreeting(a)}`,...c.messages.filter(m=>!fresh.has(m.id)&&m.role!=='system').slice(-12).map(m=>`${m.role==='user'?'Pessoa':a.name}: ${m.text}`)].join('\n\n');
 return[`# Co-escrita da feature ${f?.key||''} · ${p.code} ${p.name}`,`## Projeto\n${clip(p.briefing||'(sem briefing)',3000)}`,p.scopeIn?.trim()?`Dentro do escopo:\n${clip(p.scopeIn,1500)}`:'',p.scopeOut?.trim()?`Fora do escopo:\n${clip(p.scopeOut,1500)}`:'',others?`## Outras features do projeto\n${others}`:'',
  `## Formulário agora (a pessoa pode ter editado)\nTítulo: ${val('featureTitle')||'(vazio)'}\nÁrea: ${SCOPES[val('featureScope')]||''} · Prioridade: ${val('featurePriority')}${deps.length?` · Depende de: ${deps.join(', ')}`:''}\n\n### Escopo\n${val('featureDescription')||'(vazio)'}\n\n### Critérios de aceitação\n${val('featureCriteria')||'(vazio)'}\n\n### Tarefas\n${val('featureTasks')||'(vazio)'}`,
  history?`## Conversa até aqui\n${history}`:'',`## ${msgs.length>1?'Novas mensagens':'Nova mensagem'} da pessoa\n${msgs.map(m=>m.text).join('\n\n')}`].filter(Boolean).join('\n\n');
}
// Chat bubbles never show a dash used as punctuation (em/en dash, or a hyphen between spaces). Code and numeric ranges stay.
export function chatClean(str){return String(str||'').split(/(```[\s\S]*?```|`[^`\n]*`)/).map((part,i)=>i%2?part:part.replace(/^([ \t]*)[—–][ \t]*/gm,'$1').replace(/[ \t]*[—–][ \t]*$/gm,'').replace(/(\S)([ \t]*)[—–]([ \t]*)(?=(\S))/g,(m,a,s1,s2,b)=>!s1&&!s2&&/\d/.test(a)&&/\d/.test(b)?m:a+', ').replace(/(\S)[ \t]+-[ \t]+(?=\S)/g,'$1, ').replace(/,[ \t]*([,.;:!?])/g,'$1').replace(/(\S)[ \t]{2,}/g,'$1 ')).join('').trim();}
export function lenientJSON(src){try{return JSON.parse(src);}catch{}let out='',str=false,esc=false;for(const ch of String(src)){if(str){if(esc){esc=false;out+=ch;continue;}if(ch==='\\'){esc=true;out+=ch;continue;}if(ch==='"')str=false;out+=ch==='\n'?'\\n':ch==='\r'?'':ch==='\t'?'\\t':ch;}else{if(ch==='"')str=true;out+=ch;}}try{return JSON.parse(out);}catch{return null;}}
export function parseCoWrite(text){const s=String(text||''),blocks=[...s.matchAll(/```json\s*([\s\S]*?)```/gi)],last=blocks.at(-1);let data=null;if(last)data=lenientJSON(last[1]);return{reply:(last?s.slice(0,last.index)+s.slice(last.index+last[0].length):s).trim(),data};}
// The agents' way to ask (claude -p has no AskUserQuestion): "ask" in the reply's ```json block, one question with 2 to 6
// short options that become buttons (id 'ask'); the person may also just write. The question closes the bubble text.
export function chatAsk(data){let q=data&&typeof data==='object'?data.ask:null;if(Array.isArray(q))q=q[0];if(!q||typeof q!=='object')return null;const question=chatClean(String(q.question||'').slice(0,300)),options=[...new Set((Array.isArray(q.options)?q.options:[]).map(o=>String(o&&typeof o==='object'?o.label??'':o??'').trim().slice(0,80)).filter(Boolean))].slice(0,6);return options.length>=2?{question,options}:null;}
export function chatAskText(text,ask){return ask?.question&&!text.includes(ask.question)?[text,ask.question].filter(Boolean).join('\n\n'):text;}
export function chatAskOptions(ask){return ask?ask.options.map(o=>({id:'ask',arg:o,label:o,say:o})):[];}
// Live reply (bridge option partial → --include-partial-messages): text deltas grow one agent bubble while the model writes;
// from ```json on nothing shows (the block is parsed at the end). The typing row stays only for its Stop button.
export function chatStream(mine,agentId,onFirst){
 const s={text:'',m:null,raf:0};
 const paint=()=>{s.raf=0;if(!mine())return;const txt=chatClean(s.text.split('```json')[0].replace(/`{1,3}(?:j(?:s(?:o(?:n)?)?)?)?$/,''));if(!txt||s.m?.text===txt)return;const box=$('#feMsgs');
  if(!s.m){box?.querySelector('.fe-typing-row')?.classList.add('streaming');s.m=chatPush({role:'agent',...(agentId?{agentId}:{}),text:txt,live:true});onFirst?.();return;}
  s.m.text=txt;const el=box?.querySelector(`[data-mid="${s.m.id}"] .fe-bubble-md`);if(!el)return;const near=feNearBottom(box),c=chatNow();el.innerHTML=teamsMentionOn(c)?teamsMentionHTML(renderMarkdown(txt),c):renderMarkdown(txt);if(near)box.scrollTop=box.scrollHeight;};
 s.onEvent=evt=>{const d=evt?.type==='stream_event'&&evt.event?.type==='content_block_delta'?evt.event.delta:null;if(d?.type!=='text_delta'||typeof d.text!=='string')return;s.text+=d.text;if(!s.raf)s.raf=requestAnimationFrame(paint);};
 s.stop=()=>{if(s.raf)cancelAnimationFrame(s.raf);s.raf=0;return s.m;};
 return s;
}
// Final state of an agent message: fills the live bubble when there is one (re-rendered in place), otherwise a new bubble.
export function chatSettle(m,fields){if(!m)return chatPush({role:'agent',...fields});Object.assign(m,fields,{live:false});chatPersist(chatNow());chatRefresh(m);return m;}
export function chatRefresh(m){const box=$('#feMsgs'),row=box?.querySelector(`[data-mid="${m.id}"]`);if(!row)return;const near=feNearBottom(box);row.outerHTML=feMsgHTML(m);chatTails();if(near)feScroll(box,true);}
// Agent reply: the bubble pops in first, then the fields are edited one at a time ("✎ editing…" in the bubble, reveal in the block).
export async function applyCoWrite(result,cost,meta={}){
 const c=ui.featureChat;if(!c)return null;const {reply,data}=parseCoWrite(result),changes=[];
 const asList=(items,check)=>items.map(x=>String(x).trim().replace(/^•\s*/,'- ')).filter(Boolean).map(x=>check?(/^[-*]\s+\[[ xX]\]\s/.test(x)?x:`- [ ] ${x.replace(/^(?:[-*]|\d+[.)])\s+/,'')}`):(/^(?:[-*]|\d+[.)])\s/.test(x)?x:`- ${x}`)).join('\n');
 if(data&&typeof data==='object')for(const [k,field] of [['title','title'],['scope','description'],['criteria','criteria'],['tasks','tasks']]){if(!(k in data))continue;const raw=data[k],v=Array.isArray(raw)?(field==='title'?raw.join(' ').trim():asList(raw,field==='tasks')):typeof raw==='string'?raw.trim():null;const el=document.getElementById(FE_FIELD_ID[field]);if(v===null||!el||el.value.trim()===v)continue;changes.push({field,value:v.slice(0,el.maxLength>0?el.maxLength:8000)});}
 return chatApply(c,reply,data,changes,cost,meta);
}
// Shared by both co-writing chats (feature and project document): the bubble settles, then each change lands with its undo value.
export async function chatApply(c,reply,data,changes,cost,meta){
 const ask=chatAsk(data),m=chatSettle(meta.m,{...(meta.agent?{agentId:meta.agent.id}:{}),text:chatAskText(chatClean(reply),ask)||(changes.length?t('chat.updatingFields'):t('chat.noReply')),updated:[],prev:null,cost:cost??null,secs:meta.secs||null,editing:changes[0]?.field||null,options:chatAskOptions(ask)});
 // In the meetup each field stays on the shared screen long enough to be read before the next one.
 const prev={},gap=c.group&&ui.modal==='teams'?1500:420;
 for(const [i,ch] of changes.entries()){
  await feWait(i?gap:340);if(chatNow()!==c)return m;
  m.editing=ch.field;chatFooter(m);
  if(ch.field==='adrs'){prev.adrs=adrValues($('#docAdrList'));applyDocAdrs(ch.value);}else{prev[ch.field]=document.getElementById(FE_FIELD_ID[ch.field])?.value??'';setFeField(ch.field,ch.value,{write:true});}m.updated.push(ch.field);
  teamsShow(c,meta.agent,ch.field);
 }
 m.editing=null;m.prev=changes.length?prev:null;chatFooter(m);return m;
}
export function undoCoWrite(mid){const c=chatNow(),m=c?.messages.find(x=>x.id===mid);if(!m?.prev)return;for(const [k,v] of Object.entries(m.prev)){if(k==='adrs')setDocAdrs(v);else setFeField(k,v);}m.prev=null;chatFooter(m);if(c.group){c.sharing=null;teamsSync();}}
// One turn for a block of new messages; messages sent meanwhile wait in the queue and go together next. In the meetup (c.group)
// the round is a queue of agents (docTurnCrew): each one is its own claude -p (own instructions, SOUL, model and effort), sees what
// the previous ones said in this round and can pass the word to a colleague ("next"), at most TEAMS_ROUND turns per round.
export const TEAMS_ROUND=3;
export async function runCoWrite(msgs){
 const c=chatNow(),doc=c?.kind==='doc'?PROJECT_DOCS[c.doc]:null;if(!c||c.kind==='agent'||!msgs.length)return;
 const crew=c.group?docTurnCrew(c,msgs):[chatAgent(c)].filter(Boolean);if(!crew.length)return;
 const token={};c.token=token;c.busy=true;c.read=false;c.sharing=null;const mine=()=>chatNow()===c&&c.token===token,round=[];
 let limit=TEAMS_ROUND;
 try{
  for(let i=0;i<crew.length&&i<limit;i++){
   const a=crew[i];c.speakerId=c.group?a.id:null;c.phase=c.group?'thinking':null;c.started=Date.now();chatWho(a);teamsSync();let live=null;
   const turn={i,crew,round};
   try{
    // Chat runs: no tools and no plan mode (its planning flow slowed replies and made the model fake tool calls); text streams live.
    const started=await bridgeFetch('/api/runs',{method:'POST',body:JSON.stringify({prompt:doc?docCoWritePrompt(a,c,msgs,turn):coWritePrompt(a,msgs),systemPrompt:agentSystemPrompt(a)+'\n\n'+[soulBlock(a,chatGreeting(c,a)),doc?docCoWriteSystem(doc,a,c,turn):COWRITE_SYSTEM].filter(Boolean).join('\n\n'),label:doc?`${a.name} / co-escrita ${doc.title.toLowerCase()}`:`${a.name} / co-escrita ${ui.opsFeatureDraft?.feature.key||''}`,meta:runMeta(doc&&ui.opsNew?null:project(),a,doc?null:ui.opsFeatureDraft?.feature,doc?'doc':'cowrite'),options:{...runOptionsFor(a,runtime(),doc&&ui.opsNew?null:project()),...CHAT_RUN}})});
    if(!mine()){bridgeFetch(`/api/runs/${started.runId}/cancel`,{method:'POST'}).catch(()=>{});return;}
    c.runId=started.runId;c.read=true;chatReceipt();chatTyping(true);
    // The tile goes from "thinking" to "speaking" with the first words; a screen still shared by a colleague goes back to the gallery.
    live=chatStream(mine,c.group?a.id:null,()=>{if(!c.group)return;c.phase='speaking';if(c.sharing?.agentId!==a.id)c.sharing=null;teamsSync();});const exit=await streamRun(started.runId,live.onEvent);
    if(!mine())return;
    const lm=live.stop();c.runId=null;chatTyping(false);const secs=Math.max(1,Math.round((Date.now()-c.started)/1000));
    if(exit.isError){if(lm)chatSettle(lm,{});chatPush(exit.status==='cancelled'?{role:'system',text:t('chat.interrupted')}:{role:'system',text:t('chat.replyErr',{error:exit.error||t('chat.claudeFail')}),error:true,retry:msgs.map(x=>x.id)});break;}
    const out={},m=await (doc?applyDocWrite:applyCoWrite)(exit.result||'',exit.costUsd,{secs,m:lm,agent:c.group?a:null,out});
    if(!mine())return;
    round.push({agent:a,mid:m?.id,text:m?.text||'',updated:m?.updated||[]});
    // A guest leaves once it delivered (it waits when it asked the person something); a host can call guests, who speak next.
    const guest=c.guests?.get(a.id);
    if(guest){if(m?.options?.some(o=>o.id==='ask'))guest.waiting=true;else{await feWait(700);if(!mine())return;teamsGuestOut(c,a.id);}}
    else{
     let at=i+1;for(const inv of out.invite||[])if(teamsJoin(c,inv.agent,a.name,inv.reason)){crew.splice(at++,0,inv.agent);limit++;}
     if(out.next&&!crew.includes(out.next))crew.push(out.next);
    }
   }catch(error){if(mine()){const lm=live?.stop();if(lm)chatSettle(lm,{});chatTyping(false);chatPush({role:'system',text:t('chat.replyErr',{error:error.message}),error:true,retry:msgs.map(x=>x.id)});}break;}
  }
 }finally{if(mine()){
  // Guests left over leave too: one that did not get to speak (error, limit) or that waited for an answer the person did not give.
  for(const [id,g] of [...(c.guests||[])])if(!g.waiting||!crew.some(x=>x.id===id))teamsGuestOut(c,id);
  c.busy=false;c.runId=null;c.speakerId=null;c.phase=null;chatWho(null);chatTyping(false);teamsSync();if(c.queue.length)runCoWrite(c.queue.splice(0));}}
}
export function chatGreeting(c,a){return c?.greetings?.[a?.id]||c?.greeting||'';}
// Mentions in the meetup: @CODENAME or @role of a participant, any case (longest first, so "MOTHER WOLF" wins over "MOTHER").
// Only a mention directs a message: a name written without @ does not.
export const DOC_ROLE_WORDS={commander:['commander','comandante'],po:['prd'],architect:['adr','architect','arquiteto']};
// Squad members outside the meeting count too: tagging one of them calls it in (teamsMentionsPool).
export function teamsMentionKeys(c){return[...(c?.group||[]),...teamsPool(c).map(a=>a.id)].map(agentById).filter(Boolean).flatMap(a=>[[a.name,a],...(DOC_ROLE_WORDS[a.role]||[]).map(w=>[w,a])]).sort((x,y)=>y[0].length-x[0].length);}
export function teamsMentionRe(c){const keys=teamsMentionKeys(c);return keys.length?new RegExp(`@(${keys.map(([k])=>k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')})(?![\\p{L}\\p{N}])`,'giu'):null;}
export function teamsMentionAgent(keys,word){return keys.find(([k])=>k.toLowerCase()===String(word).toLowerCase())?.[1]||null;}
export function teamsMentionHits(c,text){const re=teamsMentionRe(c);if(!re)return new Set();const keys=teamsMentionKeys(c);return new Set([...String(text||'').matchAll(re)].map(m=>teamsMentionAgent(keys,m[1])).filter(Boolean));}
export function teamsMentions(c,text){const hit=teamsMentionHits(c,text);return c.group.map(agentById).filter(a=>hit.has(a));}
export function teamsMentionsPool(c,text){const hit=teamsMentionHits(c,text);return teamsPool(c).filter(a=>hit.has(a));}
// Rendered chat HTML: participants' @mentions become clickable chips (text between tags only, never inside code).
export function teamsMentionOn(c){return!!c?.group&&ui.modal==='teams';}
export function teamsMentionHTML(html,c){
 const re=teamsMentionRe(c);if(!re)return html;const keys=teamsMentionKeys(c);let code=0;
 return String(html).split(/(<[^>]+>)/).map(part=>{if(part.startsWith('<')){if(/^<(code|pre)\b/i.test(part))code++;else if(/^<\/(code|pre)>/i.test(part))code=Math.max(0,code-1);return part;}if(code)return part;
  return part.replace(re,(m,w)=>{const a=teamsMentionAgent(keys,w);return a?`<button type="button" class="at-mention" data-action="teams-mention" data-name="${E(a.name)}" title="${E(t('teams.mentionChipTip',{name:a.name,role:roleLabel(a)}))}">@${E(w.toLowerCase()===a.name.toLowerCase()?a.name:w)}</button>`:m;});}).join('');
}
// Who opens a round of the meetup: squad members the person calls in with @ (they join and speak first), the participants it tags
// with @ (in the squad's order), else the one whose question is being answered, else the commander, who conducts.
export function docTurnCrew(c,msgs){
 const text=msgs.map(m=>m.text).join('\n'),called=teamsMentionsPool(c,text).filter(a=>teamsJoin(c,a,t('common.you'),text));
 const list=c.group.map(agentById).filter(Boolean),named=teamsMentions(c,text).filter(a=>!called.includes(a));if(called.length||named.length)return[...called,...named];
 const first=c.messages.indexOf(msgs[0]),prev=c.messages.slice(0,first<0?c.messages.length:first).reverse().find(m=>m.role!=='system');
 if(prev?.role==='agent'&&prev.options?.some(o=>o.id==='ask')){const a=list.find(x=>x.id===prev.agentId);if(a)return[a];}
 return list.slice(0,1);
}
export function sendFeatureChat(preset){
 const c=chatNow(),a=chatAgent(c),input=$('#feChatInput');if(!c||c.kind==='agent')return;const text=String(preset??input?.value??'').trim();if(!text)return;
 if(!liveMode())return toast(t('chat.connectToCowrite'),'error');if(!a)return toast(t(c.kind==='doc'?'chat.missingDocRole':'chat.missingPrd'),'error');
 if(preset==null&&input){input.value='';autoGrow(input);feSendState();input.focus();teamsMentionClose();teamsSync();}
 c.read=false;const m=chatPush({role:'user',text});
 if(c.busy)c.queue.push(m);else runCoWrite([m]);
}
export function featureCoWrite(text){sendFeatureChat(text);}
export function retryCoWrite(mid){const c=chatNow(),note=c?.messages.find(x=>x.id===mid);if(!note?.retry||c.busy)return;const msgs=note.retry.map(id=>c.messages.find(x=>x.id===id)).filter(Boolean);note.retry=null;$(`#feMsgs [data-mid="${mid}"]`)?.remove();c.messages=c.messages.filter(x=>x!==note);if(c.kind==='agent')runAgentChat(msgs,note.task);else runCoWrite(msgs);}
// Stops the running turn; on close the conversation is kept in memory for this feature (not in the workspace) and late results are ignored.
export function featureChatStop(discard=false){
 const c=ui.featureChat;if(!c)return;if(c.runId)bridgeFetch(`/api/runs/${c.runId}/cancel`,{method:'POST'}).catch(()=>{});
 if(discard){chatStash(c);c.token=null;ui.featureChat=null;}
}
/* Agent Teams: the first data of an operation (PROJECT_DOCS.kickoff) is co-written in an online meetup, Teams style: a video stage
   with the squad's commander, PRD and ADR reconhecedores, the chat beside it and a Documentos tab. The conversation is a group chat
   of the co-writing engine (kind 'doc', ui.docChat, same DOM ids) shown in the modal kind 'teams'. The commander conducts: a round
   starts with whoever docTurnCrew picks and an agent can pass the word to a colleague ("next"). It starts from the page form, the
   person's unsaved edits included, and "Salvar no projeto" writes back into the form and saves the project (a new operation only
   fills it). It only opens with the bridge: there is no demo of it. */
export function docSquad(){const sid=$('#projectForm [name=squadId]:checked')?.value;return squadById(sid)||squadById((ui.opsNew||project()).squadId);}
// Agents of a document (or of a page row), in the order they answer; an empty seat falls back to the commander.
export function docAgents(key,q=docSquad()){const d=PROJECT_DOCS[DOC_ROWS[key]?.doc||key];if(!d)return[];const seat={commander:q?.commanderId,prd:q?.prdId,adr:q?.adrId},list=[...new Set(d.agents.map(r=>agentById(seat[r])).filter(Boolean))];return list.length?list:[agentById(q?.commanderId)].filter(Boolean);}
export function teamsNames(list){return joinList(list);}
export function docAgentButton(row,list){if(!list?.length)return'';const tip=E(t('teams.openWithTip',{names:teamsNames(list.map(a=>`${a.name} (${roleLabel(a)})`))}));return`<button type="button" class="ops-doc-agent${list.length>1?' group':''}" data-action="agent-teams" title="${tip}" aria-label="${tip}">${list.map(a=>`<img src="${portrait(a)}" alt="">`).join('')}</button>`;}
export function teamsCtaHTML(list){return`<button type="button" class="at-cta" data-action="agent-teams" title="${E(t('teams.ctaTip'))}"><span class="at-cta-faces">${list.map(a=>`<img src="${portrait(a)}" alt="">`).join('')}</span><span><b>${icon('video')}Agent Teams</b><small>${list.length?E(t('teams.ctaKickoff',{names:teamsNames(list.map(a=>a.name))})):E(t('teams.ctaNoAgents'))}</small></span></button>`;}
// Picking another squad in the form does not re-render the page: the briefing, the document rows and the Agent Teams button follow it here.
export function refreshDocAgents(){$$('#projectForm [data-doc-row]').forEach(el=>{const row=el.dataset.docRow,html=docAgentButton(row,docAgents(row)),b=el.querySelector('.ops-doc-agent');if(b)b.outerHTML=html;else(el.querySelector('summary')||el.querySelector('.doc-label-row'))?.insertAdjacentHTML('beforeend',html);});const cta=$('#opsBriefing .at-cta');if(cta)cta.outerHTML=teamsCtaHTML(docAgents('kickoff'));}
export function newDocChat(key,list){
 const ids=list.map(a=>a.id),k=ui.opsNew||!ids.length?null:`${project().id}:${key}:${ids.join('+')}`,saved=k&&ui.docChats?.[k];
 // Greetings when the agent has none of its own (SOUL hellos win, like in every chat): each one says its part of the meetup.
 const fallback={commander:t('teams.greetCmd'),prd:t('teams.greetPrd'),adr:t('teams.greetAdr')};
 const greetings=saved?.greetings||Object.fromEntries(list.map(a=>[a.id,feGreeting(a,fallback[chatFamily(a)]||fallback.commander)]));
 return{kind:'doc',doc:key,key:k,agentId:ids[0]||null,group:ids.length>1?ids:null,hosts:ids.slice(),guests:new Map(),greetings,greeting:greetings[ids[0]]||'',messages:saved?saved.messages.map(m=>({...m})):[],seq:saved?.seq||0,queue:[],busy:false,runId:null,speakerId:null,phase:null,sharing:null,started:0,token:null,read:false,opened:Date.now()};
}
/* Guests of the meetup: squad members outside it (the operators) are called in for a demand, by an agent ("invite" in its reply)
   or by the person (@CODENAME). A guest joins (camera + note), answers in the same round and leaves; when it asked the person
   something it waits for the answer, replies and then leaves. While present its id is part of c.group, like the hosts. */
export const TEAMS_GUESTS=3;
export function teamsPool(c){const q=docSquad();if(!q||!c?.group)return[];return[...new Set([q.commanderId,q.prdId,q.adrId,...(q.operatorIds||[])])].filter(id=>id&&!c.group.includes(id)).map(agentById).filter(Boolean);}
export function teamsJoin(c,a,by,reason){
 if(!c?.group||!a||c.group.includes(a.id)||c.guests.size>=TEAMS_GUESTS)return false;
 c.guests.set(a.id,{by,reason:String(reason||'').trim().slice(0,200),waiting:false});c.group=[...c.group,a.id];
 const why=acClip(reason,140);
 chatPush({role:'system',text:t('teams.guestJoined',{by,name:a.name,why:why?`: ${why}${/[.!?…]$/.test(why)?'':'.'}`:'.'})});
 teamsAddTile(a);teamsSync();return true;
}
export function teamsGuestOut(c,id,quiet=false){
 if(!c?.guests?.has(id))return;c.guests.delete(id);c.group=c.group.filter(x=>x!==id);
 if(!quiet)chatPush({role:'system',text:t('teams.guestLeft',{name:agentById(id)?.name||t('teams.guestFallback')})});
 teamsRemoveTile(id);teamsSync();
}
// Who writes a field in the meetup: its owner, or the commander when that seat is empty.
export function docOwner(f,c){const fams=(c?.group||[c?.agentId]).map(agentById).filter(Boolean).map(chatFamily);return fams.includes(f.owner)?f.owner:'commander';}
export function docCoWriteSystem(def,a,c,turn){
 const keys={briefing:'  - "briefing": o briefing do projeto em Markdown (objetivo, usuários, restrições, prioridades e definição de pronto; parágrafos curtos e subtítulos ### quando ajudarem);',vision:'  - "vision": a visão do produto em Markdown (para quem é, problema que resolve, proposta de valor, diferenciais e metas; parágrafos curtos e subtítulos ### quando ajudarem);',scopeIn:'  - "scopeIn": lista do que fica dentro do escopo, um item curto por entrada;',scopeOut:'  - "scopeOut": lista do que fica fora do escopo, um item curto por entrada;',glossary:'  - "glossary": lista de termos do domínio, cada entrada no formato "Termo: definição curta";',architecture:'  - "architecture": a visão geral da arquitetura em Markdown (componentes, integrações, dados, ambientes e restrições técnicas; subtítulos ### quando ajudarem);'};
 // In the meetup each agent writes only the fields it owns; the colleagues' fields go through "next".
 const group=c?.group?c.group.map(agentById).filter(Boolean):[],mates=group.filter(x=>x.id!==a?.id),fam=chatFamily(a),names=l=>teamsNames(l.map(x=>x.name)),label=f=>FE_FIELD_LABEL[f.field].toLowerCase();
 const mine=f=>!group.length||docOwner(f,c)===fam,fields=def.fields.filter(mine),adrs=def.adrs&&(!group.length||docOwner({owner:'adr'},c)===fam),rest=def.fields.filter(f=>!mine(f));
 const parts=x=>{const fx=chatFamily(x),fs=def.fields.filter(f=>docOwner(f,c)===fx).map(label);if(def.adrs&&docOwner({owner:'adr'},c)===fx)fs.push('os ADRs');return fs.length?`${x.name} (${roleLabel(x)}) escreve ${teamsNames(fs)}`:'';};
 const role={commander:'Você é o comandante e organizador da reunião: conduz a pauta (briefing, visão do produto, escopo, glossário e arquitetura com ADRs) e escreve o briefing (objetivo, usuários, restrições, prioridades e definição de pronto).',prd:'Você é o reconhecedor PRD: escreve a visão do produto, o escopo (dentro e fora) e o glossário, sempre coerentes com o briefing.',adr:'Você é o reconhecedor ADR: escreve a visão geral da arquitetura e registra as decisões em ADRs, com ao menos um ADR completo (contexto, decisão e consequências).'}[fam];
 const prev=turn?.i>0?turn.crew.slice(0,turn.i):[];
 // Guests (called in for a demand) only answer it; the hosts can call squad members outside the meeting ("invite").
 const guest=c?.guests?.get(a?.id),hosts=mates.filter(x=>!c?.guests?.has(x.id)),pool=group.length&&!guest?teamsPool(c):[];
 const guestByPerson=guest&&(guest.by==='Você'||guest.by===t('common.you'));
 if(guest)return['# Agent Teams: convidado numa reunião de kickoff (SQUAD/CODE)',`Você (${a.name}, ${roleLabel(a)}) foi chamado para uma reunião online da sua squad por ${guestByPerson?'a pessoa':guest.by}. A demanda: ${guest.reason||'contribuir com a sua especialidade para os primeiros documentos da operação'}. Não execute nada, não use ferramentas e não escreva código.`,
  `- Na reunião, ${hosts.map(parts).filter(Boolean).join('; ')}. Os documentos são deles: você não escreve campos, diz o que eles precisam levar em conta, citando-os com @CODINOME.`,
  '- Responda a demanda com a sua especialidade, direto ao ponto (até 4 frases), falando com a pessoa como numa chamada. Depois de responder, você sai da chamada.',
  '- Se precisar de uma decisão da pessoa antes, termine com UM bloco ```json {"ask": {"question": "pergunta curta", "options": ["opção 1", "opção 2"]}} com 2 a 4 opções curtas; você responde quando ela escolher e então sai.',
  '- A mensagem é conversa: texto corrido em português do Brasil, no jeito da sua SOUL, sem travessões, sem listas, sem negrito e sem emojis.'].join('\n');
 const head=group.length?['# Agent Teams: reunião de kickoff (SQUAD/CODE)',`Você está numa reunião online com a pessoa e com ${names(mates)}, da sua squad, para co-escrever os primeiros documentos de uma operação. A conversa é consultiva: vocês entendem o que a pessoa quer, propõem caminhos e escrevem juntos. Não execute nada, não use ferramentas e não escreva código.`,role?`- ${role}`:'',
  `- Na reunião, ${mates.map(parts).filter(Boolean).join('; ')}.`,
  fam==='commander'?'- Você conduz: siga a pauta pelo que ainda falta (veja "## Pauta"), faça uma ou duas perguntas por vez, resuma o que ficou decidido e escreva o briefing assim que ele estiver claro. Quando o assunto for de um colega, passe a palavra a ele com "next" em vez de responder ou escrever no lugar dele.':'- O comandante conduz a reunião. Responda à sua parte, escreva os seus campos e, se precisar de uma decisão, pergunte à pessoa. A próxima mensagem da pessoa volta sozinha para o comandante: não devolva a palavra só por devolver.',
  prev.length?`- ${names(prev)} já falou nesta rodada (veja "## Nesta rodada"): não repita o que foi dito, complemente com a sua parte.`:'',
  '- Fale com a pessoa, como numa chamada, sem conversar só entre vocês. Cite os colegas sempre com @CODINOME (ex.: @'+(mates[0]?.name||'ECHO')+'), como no Teams. Para passar a palavra, escreva @CODINOME no texto e mande "next".',
  '- A pessoa direciona perguntas com @: quando ela marcar você, responda direto a ela.',
  pool.length?`- Colegas da squad fora da reunião: ${pool.map(x=>`${x.name} (${roleLabel(x)})`).join(', ')}. Se uma demanda precisar da especialidade de um deles, chame-o com "invite": ele entra na chamada, responde a demanda e sai.`:'']
  :['# Modo co-escrita de documento do projeto (SQUAD/CODE)',`Você está co-escrevendo com a pessoa os documentos de uma operação, dentro do SQUAD/CODE. Não execute nada, não use ferramentas e não escreva código.`];
 return[...head,`- Responda em português do Brasil, com mensagens curtas de chat (até ${group.length?4:5} frases), no jeito da sua SOUL. Se faltar informação importante, faça no máximo 2 perguntas.`,'- A mensagem é conversa: texto corrido, sem travessões, sem listas e sem negrito. Markdown, listas e subtítulos ficam só dentro dos campos do JSON, sempre sem emojis.','- Se houver o que atualizar, uma pergunta com opções ou um colega para chamar, termine com UM bloco ```json contendo só as chaves necessárias:','  - "ask": {"question": "pergunta curta", "options": ["opção 1", "opção 2"]} para perguntar com 2 a 4 opções curtas de escolha única. As opções viram botões e a pessoa também pode responder escrevendo. Use quando uma escolha ajudar a decidir; a pergunta vai só aí, não a repita no texto;',...fields.map(f=>keys[f.field]),
  adrs?`  - "adrs": lista só com os ADRs que você registra ou revisa, cada um {"ref": "ADR-002", "title": "título curto da decisão", "status": "Proposto", "content": "## Contexto\\n...\\n\\n## Decisão\\n...\\n\\n## Consequências\\n..."}. Use "ref" apenas para revisar um ADR que já existe (mande o ADR inteiro); sem "ref" o ADR é novo. Status: ${ADR_STATUS.join(', ')}.`:'',
  mates.length?`  - "next": o codinome de um colega (${names(mates)}) para falar logo depois de você, quando a parte dele for necessária agora; cite-o com @ no texto. No máximo um.`:'',
  pool.length?'  - "invite": [{"agent": "CODINOME", "reason": "o que ele precisa resolver"}] para chamar colegas da squad que não estão na reunião (no máximo dois); cite-os com @ no texto. Eles falam logo depois de você;':'',
  rest.length||(def.adrs&&!adrs)?`- ${teamsNames([...rest.map(label),...(def.adrs&&!adrs?['os ADRs']:[])])} são dos colegas: não mande essas chaves; se precisar deles agora, use "next".`:'',
  '- Nas listas, escreva só o texto de cada item, sem marcadores.','- Parta do conteúdo atual dos documentos: preserve o que a pessoa escreveu e mude só o necessário. Cada valor do JSON substitui o campo inteiro.','- Use o briefing, as features e os outros documentos do projeto como contexto, sem contradizê-los.',`- Siga as suas diretrizes de ${fam==='adr'?'ADR e arquitetura':fam==='commander'?'comando':'PRD'}.`].filter(Boolean).join('\n');
}
// Agenda of the meetup from the Documents tab (filled like projectGaps checks it): top bar chips and "## Pauta" of the prompt.
export function teamsValue(field){return String(document.getElementById(FE_FIELD_ID[field])?.value||'').trim();}
export function teamsAgenda(){const adrs=adrValues($('#docAdrList')),okAdrs=adrs.length&&adrs.every(x=>x.title.trim()&&x.content.trim());return TEAMS_AGENDA.map(([key,labelKey,fields,withAdrs])=>{const label=t(labelKey),filled=fields.every(f=>teamsValue(f));let detail=fields.map(f=>feCount(f,teamsValue(f))).join(' / ');if(withAdrs)detail+=` · ${adrs.length?`${adrs.length} ADR${adrs.length>1?'s':''}${okAdrs?'':t('teams.agendaIncomplete')}`:t('teams.agendaNoAdr')}`;return{key,label,field:fields[0],done:filled&&(!withAdrs||okAdrs),detail};});}
export function docCoWritePrompt(a,c,msgs,turn){
 const def=PROJECT_DOCS[c.doc],pf=$('#projectForm'),cur=ui.opsNew||project(),q=docSquad(),fv=k=>String(pf?.elements.namedItem(k)?.value??cur[k]??'').trim(),mv=el=>(document.getElementById(el)?.value||'').trim(),num=i=>'ADR-'+String(i+1).padStart(3,'0');
 // This round's replies go in their own section below, after the person's new messages.
 const round=turn?.round||[],skip=new Set([...msgs.map(m=>m.id),...round.map(r=>r.mid).filter(Boolean)]),who=m=>m.role==='user'?'Pessoa':agentById(m.agentId)?.name||a.name;
 const team=(q?.agentIds||[]).map(agentById).filter(Boolean).map(x=>`- ${x.name}: ${roleLabel(x)}${x.id===a.id?' (você)':c.group?.includes(x.id)?' (na reunião)':''}`).join('\n');
 const feats=ui.opsNew?fv('features').split('\n').map(s=>s.trim()).filter(Boolean).map(s=>`- ${s}`).join('\n'):cur.sprints.map(s=>{const fs=sprintFeatures(s,cur);return fs.length?`### ${s.name}${s.goal?`: ${s.goal}`:''}\n${fs.map(f=>`- ${f.key}: ${f.title} (${SCOPES[f.scope]||f.scope}, ${f.priority})`).join('\n')}`:'';}).filter(Boolean).join('\n');
 const guests=[...(c.guests||[])].map(([id,g])=>`- ${agentById(id)?.name||id}: chamado por ${g.by}${g.reason?`, para: ${g.reason}`:''}`).join('\n'),called=c.guests?.get(a.id);
 const calledByPerson=called&&(called.by==='Você'||called.by===t('common.you'));
 const adrs=def.adrs?adrValues($('#docAdrList')).map((x,i)=>`#### ${num(i)}: ${x.title.trim()||'(sem título)'} (${x.status})\n${acClip(x.content,1200)||'(sem conteúdo)'}`).join('\n\n'):'';
 const now=def.fields.map(f=>`### ${FE_FIELD_LABEL[f.field]}\n${mv(f.id)||'(vazio)'}`).join('\n\n')+(def.adrs?`\n\n### ADRs\n${adrs||'(nenhum registrado)'}`:'');
 const agenda=teamsAgenda().map(x=>`- ${x.label}: ${x.done?'ok':'falta'} (${x.detail})`).join('\n');
 const hellos=(c.group||[c.agentId]).map(id=>[agentById(id)?.name||a.name,chatGreeting(c,agentById(id))]).filter(([,s])=>s).map(([n,s])=>`${n}: ${s}`);
 const history=[...hellos,...c.messages.filter(m=>!skip.has(m.id)&&m.role!=='system').slice(-14).map(m=>`${who(m)}: ${m.text}`)].join('\n\n');
 const tagged=c.group?teamsMentions(c,msgs.map(m=>m.text).join('\n')):[];
 const said=round.map(r=>`${r.agent.name}: ${r.text}${r.updated.length?`\n(atualizou: ${r.updated.map(k=>FE_FIELD_LABEL[k]).join(', ')})`:''}`).join('\n\n');
 return[`# Agent Teams · kickoff de ${cur.code} ${fv('name')||cur.name||'Nova operação'}`,team?`## Squad ${q.name}\n${team}`:'',guests?`## Convidados na reunião\n${guests}`:'',called?`## Por que você está aqui\n${calledByPerson?'A pessoa':called.by} chamou você para: ${called.reason||'contribuir com a sua especialidade'}. Responda essa demanda; depois você sai da chamada.`:'',feats?`## Features\n${feats}`:'',`## Pauta\n${agenda}`,
  `## Documentos agora (a pessoa pode ter editado)\n${now}`,`## Conversa até aqui\n${history}`,`## ${msgs.length>1?'Novas mensagens':'Nova mensagem'} da pessoa${tagged.length?` (marcou ${tagged.map(x=>'@'+x.name).join(', ')})`:''}\n${msgs.map(m=>m.text).join('\n\n')}`,said?`## Nesta rodada\n${said}\n\nAgora é a sua vez, ${a.name}.`:''].filter(Boolean).join('\n\n');
}
/* Meetup screen: top bar (clock, agenda, tabs, save, leave), stage (agent tiles in a gallery or a shared screen while an agent writes)
   and the side panel (chat and Documents). The tiles follow the chat state (c.speakerId + c.phase: thinking, speaking, sharing). */
export const TEAMS_STATE={
 get thinking(){return`<i></i><i></i><i></i>${E(t('teams.state.thinking'))}`;},
 get speaking(){return`<span class="at-eq"><i></i><i></i><i></i><i></i></span>${E(t('teams.state.speaking'))}`;},
 get sharing(){return E(t('teams.state.sharing'));},
 get typing(){return`<i></i><i></i><i></i>${E(t('teams.state.typing'))}`;}
};
export function openAgentTeams(){
 if(!guardMutation())return;if(!liveMode())return toast(t('teams.needBridge'),'error');
 const def=PROJECT_DOCS.kickoff,pf=$('#projectForm'),cur=ui.opsNew||project(),list=docAgents('kickoff');if(!list.length)return toast(t('teams.noHosts'),'error');
 const vals=Object.fromEntries(def.fields.map(f=>[f.field,pf?.elements.namedItem(f.name)?.value??cur[f.field]??''])),adrs=pf?adrValues(pf.querySelector('#adrList')):clone(cur.adrs||[]);
 ui.docChat=newDocChat('kickoff',list);const c=ui.docChat;
 showModal('AGENT TEAMS',`${cur.code} / KICKOFF`,teamsHTML(cur,list,vals,adrs),'','agent-teams','teams');ui.teamsT0=performance.now();
 c.snapshot=teamsSnapshot();teamsSideSet(state.settings.teamsChat||0);teamsTick();clearInterval(ui.teamsTimer);ui.teamsTimer=setInterval(teamsTick,1000);teamsSync();
 renderFeatureChat(()=>teamsOpening(c));
}
export function teamsHTML(cur,list,vals,adrs){
 const def=PROJECT_DOCS.kickoff,name=$('#projectForm')?.elements.namedItem('name')?.value.trim()||cur.name||t('ops.newOpDefaultName'),send='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>';
 return`<div class="at" id="atRoot" data-tab="chat">
<header class="at-bar"><div class="at-brand"><span class="at-logo">${icon('video')}</span><div><strong>Agent Teams</strong><small>Kickoff · ${E(cur.code)} ${E(name)}</small></div></div><span class="at-clock" id="atClock" title="${E(t('teams.clockTip'))}">00:00</span>
<nav class="at-agenda" id="atAgenda" aria-label="${E(t('teams.agendaAria'))}"></nav>
<div class="at-actions"><div class="at-tabs" role="tablist"><button type="button" role="tab" data-action="teams-tab" data-tab="chat" class="on" aria-selected="true">${icon('chat')}${E(t('teams.tabChat'))}<i class="at-unread" id="atUnread" hidden></i></button><button type="button" role="tab" data-action="teams-tab" data-tab="docs" aria-selected="false">${icon('file')}${E(t('teams.tabDocs'))} <em id="atDocCount"></em></button></div><button class="btn primary sm" type="submit" form="docForm">${icon('check')}${E(ui.opsNew?t('teams.applyForm'):t('teams.saveProject'))}</button><button type="button" class="btn sm at-leave" data-action="teams-leave">${icon('leave')}${E(t('teams.leave'))}</button></div>
<div class="at-confirm" id="atConfirm" hidden><span>${E(t('teams.confirmUnsaved'))}</span><button type="button" class="btn primary sm" data-action="teams-save-leave">${E(t('teams.saveAndLeave'))}</button><button type="button" class="btn danger sm" data-action="teams-leave-now">${E(t('teams.leaveWithoutSaving'))}</button><button type="button" class="btn ghost sm" data-action="teams-stay">${E(t('common.continue'))}</button></div></header>
<section class="at-stage" id="atStage" data-mode="gallery" aria-label="${E(t('teams.stageAria'))}"><div class="at-tiles" data-n="${list.length + 1}" style="--n:${list.length + 1}">${list.map((a, i) => teamsTileHTML(a, i)).join('')}<figure class="at-tile you" data-state="idle" style="--i:${list.length}"><span class="at-you">${icon('user')}</span><span class="at-tile-state"></span><figcaption class="at-plate"><strong>${E(t('common.you'))}</strong><small>${E(cur.code)}</small></figcaption></figure></div>
<div class="at-screen" id="atScreen" hidden><header class="at-screen-head" id="atScreenWho"></header><div class="at-screen-body conv-md" id="atScreenBody"></div><button type="button" class="btn ghost sm at-unshare" data-action="teams-unshare">${E(t('teams.backToGallery'))}</button></div></section>
<div class="at-split" id="atSplit" role="separator" tabindex="0" aria-orientation="vertical" aria-controls="atSide" aria-label="${E(t('teams.splitAria'))}" title="${E(t('teams.splitTip'))}"></div>
<aside class="at-side" id="atSide"><div class="at-pane at-chat fe-chat" data-pane="chat" aria-label="${E(t('teams.chatAria'))}"><div class="fe-msgs" id="feMsgs" aria-live="polite"></div><button type="button" class="fe-jump" id="feJump" data-action="fe-jump" hidden>${E(t('chat.newMsg'))}</button>
<div class="fe-compose"><div class="fe-suggest" id="feSuggest">${def.quick.map(([l,txt])=>`<button type="button" data-action="fe-quick" data-text="${E(txt)}">${E(l)}</button>`).join('')}</div><div class="at-mention-menu" id="atMention" role="listbox" aria-label="${E(t('teams.mentionAria'))}" hidden></div><div class="at-to" id="atTo" aria-live="polite"></div><div class="fe-pill"><textarea id="feChatInput" rows="1" maxlength="4000" placeholder="${E(t('teams.inputPlaceholder'))}" aria-label="${E(t('teams.inputAria'))}" autofocus></textarea><button type="button" class="fe-send" data-action="fe-send" aria-label="${E(t('chat.sendAria'))}" title="${E(t('chat.sendTip'))}" disabled>${send}</button></div></div></div>
<div class="at-pane at-docs" data-pane="docs" hidden><form id="docForm" class="fe-form doc-form" novalidate><p class="hint doc-hint">${t('teams.docsHint')}</p>${def.fields.map(f=>feMdFieldHTML(f,vals[f.field]||'')).join('')}<div class="field full doc-adrs"><span class="label adr-label">${E(t('ops.docAdrsLabel'))}</span><div class="adr-list" id="docAdrList">${adrs.map(adrBlockHTML).join('')}</div><button type="button" class="btn ghost sm" data-action="adr-add">${icon('plus')}${E(t('ops.docAddAdr'))}</button></div></form></div></aside></div>`;
}
export function teamsTileHTML(a,i,guest=false){return`<figure class="at-tile${guest?' guest':''}" data-agent="${E(a.id)}" data-state="idle" style="--i:${i}${guest?`;--crt-t:${(-(performance.now()-(ui.teamsT0||0))/1000).toFixed(3)}s`:''}" data-action="teams-mention" data-name="${E(a.name)}" title="${E(t('teams.tileMentionTip',{name:a.name}))}"><img class="at-tile-bg" src="${portrait(a)}" alt=""><img class="at-tile-face" src="${portrait(a)}" alt="${E(a.name)}"><span class="at-tile-state"></span><span class="at-tile-typing" aria-hidden="true"><i></i><i></i><i></i></span>${guest?`<span class="at-guest-tag">${E(t('teams.guestTag'))}</span>`:''}<figcaption class="at-plate"><strong>${E(a.name)}</strong><small>${E(coWriteRoleTag(a))}${a.role==='commander'?E(t('teams.organizerTag')):''}</small></figcaption></figure>`;}
// Guest cameras join before "You" and leave with a short fade; the grid takes 3 or 4 columns as the call grows (data-n / --n).
export function teamsTilesCount(){const box=$('#atRoot .at-tiles');if(!box)return;const n=box.querySelectorAll('.at-tile:not(.leaving)').length;box.dataset.n=n;box.style.setProperty('--n',n);}
export function teamsAddTile(a){const box=$('#atRoot .at-tiles');if(!box||box.querySelector(`[data-agent="${CSS.escape(a.id)}"]`))return;box.querySelector('.at-tile.you')?.insertAdjacentHTML('beforebegin',teamsTileHTML(a,0,true));teamsTilesCount();}
export function teamsRemoveTile(id){const el=$(`#atRoot .at-tile[data-agent="${CSS.escape(id)}"]`);if(!el)return;el.classList.add('leaving');teamsTilesCount();setTimeout(()=>{el.remove();teamsTilesCount();},feReduced()?0:450);}
export function teamsSnapshot(){return JSON.stringify([PROJECT_DOCS.kickoff.fields.map(f=>teamsValue(f.field)),adrValues($('#docAdrList'))]);}
export function teamsDirty(){const c=ui.docChat;return!!c&&ui.modal==='teams'&&c.snapshot!==teamsSnapshot();}
export function teamsTick(){const el=$('#atClock'),c=ui.docChat;if(!el||!c){clearInterval(ui.teamsTimer);return;}const s=Math.floor((performance.now()-(ui.teamsT0||0))/1000),h=Math.floor(s/3600),p=n=>String(n).padStart(2,'0');el.textContent=`${h?h+':':''}${p(Math.floor(s/60)%60)}:${p(s%60)}`;}
export function teamsStop(){clearInterval(ui.teamsTimer);ui.teamsTimer=null;}
// Leave: the meetup powers off like a CRT (flash, the screen collapses to a bright line, then a dot). closeModal hands the overlay to
// the page as an inert ghost (ids stripped, so the next modal's #feMsgs/#feChatInput are found first; .at-off freezes its animations)
// and tears the modal down at once; the ghost removes itself. Skipped with reduced motion. The clock (teamsTick) counts from ui.teamsT0,
// set on every open, so it restarts even when the conversation is restored from ui.docChats.
export function teamsPowerOff(){const ov=$('#modalRoot>.overlay');if(!ov||feReduced())return;ov.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));ov.setAttribute('inert','');ov.setAttribute('aria-hidden','true');ov.classList.add('at-off');document.body.appendChild(ov);setTimeout(()=>ov.remove(),860);}
// Tiles, agenda chips and the Documents counter follow the chat; the shared screen follows c.sharing. No-op outside the meetup.
export function teamsSync(){
 if(ui.modal!=='teams')return;const c=ui.docChat,root=$('#atRoot');if(!c||!root)return;
 for(const tile of root.querySelectorAll('.at-tile[data-agent]')){const st=c.busy&&c.speakerId===tile.dataset.agent&&c.phase?c.phase:'idle';if(tile.dataset.state!==st){tile.dataset.state=st;tile.querySelector('.at-tile-state').innerHTML=TEAMS_STATE[st]||'';}}
 const you=root.querySelector('.at-tile.you'),ys=$('#feChatInput')?.value.trim()?'typing':'idle';if(you&&you.dataset.state!==ys){you.dataset.state=ys;you.querySelector('.at-tile-state').innerHTML=TEAMS_STATE[ys]||'';}
 // "To:" above the field: who will answer the message being written (the @tagged, else the pending question's author or the commander).
 const to=$('#atTo');if(to&&c.group){const val=$('#feChatInput')?.value||'',calling=teamsMentionsPool(c,val),tagged=teamsMentions(c,val),next=tagged.length||calling.length?tagged:docTurnCrew(c,[{text:''}]),line=next.length||calling.length?`${E(t('teams.toPrefix'))} ${[...calling.map(a=>`<b>@${E(a.name)}</b> <span>${E(t('teams.toJoining'))}</span>`),...next.map(a=>`<b>@${E(a.name)}</b>`)].join(' ')}${tagged.length||calling.length?'':` <span>${E(next[0].id===c.group[0]?t('teams.toLeads'):t('teams.toAnswers'))}</span>`}`:'';if(to.innerHTML!==line)to.innerHTML=line;}
 const ag=teamsAgenda(),html=ag.map(x=>`<button type="button" class="at-chip${x.done?' done':''}" data-action="teams-agenda" data-field="${x.field}" title="${E(x.label)}: ${E(x.detail)}"><i></i>${E(x.label)}</button>`).join(''),bar=$('#atAgenda');if(bar&&bar.dataset.html!==html){bar.innerHTML=html;bar.dataset.html=html;}
 const n=$('#atDocCount');if(n)n.textContent=`${ag.filter(x=>x.done).length}/${ag.length}`;
 const stage=$('#atStage'),sc=$('#atScreen'),s=c.sharing,mode=s?'share':'gallery';if(stage&&stage.dataset.mode!==mode){stage.dataset.mode=mode;sc.hidden=!s;}
 if(s){const a=agentById(s.agentId),live=c.busy&&c.speakerId===s.agentId,head=`${a?`<img src="${portrait(a)}" alt="">`:''}<span><b>${E(a?.name||t('common.agentUpper'))}</b> ${E(live?t('teams.sharingLive'):t('teams.sharingDone'))}</span><em>${E(s.field==='adrs'?t('teams.adrsTitle'):feFieldLabel(s.field))}</em>`,w=$('#atScreenWho');if(w&&w.innerHTML!==head)w.innerHTML=head;}
}
// The agent "shares its screen" while it writes a field: the stage shows the field rendered, revealed block by block.
export function teamsShow(c,a,field){
 if(ui.modal!=='teams'||!c?.group||chatNow()!==c)return;c.sharing={agentId:a?.id||c.speakerId,field};c.phase='sharing';teamsSync();
 const body=$('#atScreenBody');if(!body)return;const def=DOC_MD.find(d=>d.field===field);
 body.innerHTML=field==='adrs'?(adrValues($('#docAdrList')).map((x,i)=>`<section class="at-adr"><h3>ADR-${String(i+1).padStart(3,'0')}: ${E(x.title||t('teams.untitled'))} <em>${E(adrStatusLabel(x.status))}</em></h3>${renderMarkdown(x.content||'')}</section>`).join('')||`<p class="fe-md-empty">${E(t('teams.noAdrs'))}</p>`):`<h2 class="at-screen-title">${E(def?.label||'')}</h2>${def?feViewHTML(def,teamsValue(field)):''}`;
 body.scrollTop=0;if(feReduced())return;const parts=[...body.querySelectorAll('p,li,h3,h4,h5,h6,pre,.at-adr')];parts.forEach((n,i)=>n.style.setProperty('--i',Math.min(i,24)));body.classList.remove('fe-writing');void body.offsetWidth;body.classList.add('fe-writing');
}
export function teamsTab(tab){
 const root=$('#atRoot');if(!root)return;root.dataset.tab=tab;root.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab);root.querySelectorAll('[data-action="teams-tab"]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on));});
 if(tab==='docs')$$('#docForm .fe-area').forEach(autoGrow);else{const u=$('#atUnread');if(u)u.hidden=true;const box=$('#feMsgs');if(box)box.scrollTop=box.scrollHeight;$('#feChatInput')?.focus();}
}
export function teamsAgendaOpen(field){teamsTab('docs');const el=field==='architecture'?document.getElementById(FE_FIELD_ID.architecture)?.closest('.fe-md'):document.getElementById(FE_FIELD_ID[field])?.closest('.fe-md');if(!el)return;el.classList.remove('collapsed');el.scrollIntoView({block:'start',behavior:feReduced()?'auto':'smooth'});el.classList.remove('fe-updated');void el.offsetWidth;el.classList.add('fe-updated');setTimeout(()=>el.classList.remove('fe-updated'),1400);}
// Scripted opening (no run): after the greetings the commander presents the agenda by what is missing.
export function teamsOpening(c){
 if(chatNow()!==c||c.messages.length||c.busy)return;const a=agentById(c.group?.[0]||c.agentId);if(!a)return;
 const ag=teamsAgenda(),miss=ag.filter(x=>!x.done).map(x=>x.label.toLowerCase()),done=ag.filter(x=>x.done).map(x=>x.label.toLowerCase());
 const text=!miss.length?t('teams.openAllDone'):!done.length?t('teams.openNoneDone',{miss:teamsNames(miss)}):t('teams.openPartial',{done:teamsNames(done),miss:teamsNames(miss)});
 c.busy=true;c.speakerId=a.id;c.phase='thinking';chatWho(a);chatTyping(true);teamsSync();
 setTimeout(()=>{if(chatNow()!==c)return;chatTyping(false);chatPush({role:'agent',agentId:a.id,text});c.busy=false;c.speakerId=null;c.phase=null;chatWho(null);teamsSync();if(c.queue.length)runCoWrite(c.queue.splice(0));},feReduced()?0:900);
}
// Leaving with unsaved documents asks in the top bar (confirmAction would replace this modal).
export function teamsLeave(){if(teamsDirty()){const box=$('#atConfirm');if(box){box.hidden=false;box.querySelector('.btn.primary')?.focus();}return;}closeModal();}
// Composer mentions: "@" opens the participants filtered by what follows (codename or role); ↑/↓ and Enter/Tab pick (capture
// listener), Esc closes. Picking, or clicking a tile or a mention in the chat, writes "@CODENAME ".
export function teamsMentionQuery(){const i=$('#feChatInput');if(!i)return null;const upto=i.value.slice(0,i.selectionStart??i.value.length),m=upto.match(/(^|\s)@([\p{L}\p{N}-]*)$/u);return m?{q:m[2].toLowerCase(),start:upto.length-m[2].length-1}:null;}
export function teamsMentionMenu(){
 const box=$('#atMention'),c=ui.docChat;if(!box||!c?.group)return;const q=teamsMentionQuery();
 const match=a=>!q.q||a.name.toLowerCase().startsWith(q.q)||(DOC_ROLE_WORDS[a.role]||[]).some(w=>w.startsWith(q.q));
 // In the meeting first, then the squad members outside it ("Invite": tagging one calls it in).
 const here=q?c.group.map(agentById).filter(Boolean).filter(match):[],invite=q?teamsPool(c).filter(match):[],all=[...here,...invite];
 if(!all.length)return teamsMentionClose();
 const keep=box.querySelector('.on')?.dataset.name,on=all.some(a=>a.name===keep)?keep:all[0].name;
 const item=(a,tag)=>`<button type="button" role="option" class="at-mention-item${a.name===on?' on':''}" data-action="teams-mention-pick" data-name="${E(a.name)}" aria-selected="${a.name===on}"><img src="${portrait(a)}" alt=""><b>@${E(a.name)}</b><small>${E(tag)}</small></button>`;
 box.innerHTML=here.map(a=>item(a,c.guests.has(a.id)?t('teams.guestTag'):coWriteRoleTag(a))).join('')+(invite.length?`<div class="at-mention-head">${E(t('teams.inviteHeading'))}</div>${invite.map(a=>item(a,coWriteRoleTag(a))).join('')}`:'');box.hidden=false;
}
export function teamsMentionClose(){const b=$('#atMention');if(b&&!b.hidden){b.hidden=true;b.innerHTML='';}}
export function teamsMentionPick(name){const i=$('#feChatInput'),q=teamsMentionQuery();if(!i||!q)return teamsMentionInsert(name);const end=i.selectionStart??i.value.length,ins=`@${name} `;i.value=i.value.slice(0,q.start)+ins+i.value.slice(end);const pos=q.start+ins.length;i.focus();i.setSelectionRange(pos,pos);teamsMentionClose();autoGrow(i);feSendState();teamsSync();}
export function teamsMentionInsert(name){
 if($('#atRoot')?.dataset.tab!=='chat')teamsTab('chat');const i=$('#feChatInput');if(!i)return;if(teamsMentionQuery())return teamsMentionPick(name);
 const s=i.selectionStart??i.value.length,before=i.value.slice(0,s),ins=`${before&&!/\s$/.test(before)?' ':''}@${name} `;i.value=before+ins+i.value.slice(i.selectionEnd??s);const pos=s+ins.length;i.focus();i.setSelectionRange(pos,pos);autoGrow(i);feSendState();teamsSync();
}
// Chat width: drag the bar between the stage and the panel (pointer capture), ←/→ by 24 px, Home/End go to the limits, double click
// goes back to the default. Kept in the workspace (state.settings.teamsChat, 0 = default); CSS also caps it at 60vw.
export function teamsSideLimits(){const w=$('#atRoot')?.getBoundingClientRect().width||innerWidth;return[300,Math.max(300,Math.round(w*.6))];}
export function teamsSideSet(px,persist){
 const root=$('#atRoot');if(!root)return;const [lo,hi]=teamsSideLimits();px=px?Math.round(Math.min(hi,Math.max(lo,px))):0;
 if(px)root.style.setProperty('--at-side',px+'px');else root.style.removeProperty('--at-side');
 const split=$('#atSplit');if(split){split.setAttribute('aria-valuemin',lo);split.setAttribute('aria-valuemax',hi);split.setAttribute('aria-valuenow',Math.round($('#atSide')?.getBoundingClientRect().width||px||lo));}
 if(persist&&state.settings.teamsChat!==px){state.settings.teamsChat=px;save();}
}
export function teamsSplitDrag(event){
 const split=event.target.closest?.('#atSplit');if(!split||event.button>0)return;event.preventDefault();split.focus();split.setPointerCapture?.(event.pointerId);document.body.classList.add('at-resizing');
 const right=$('#atRoot').getBoundingClientRect().right;let px=0;const move=e=>{px=right-e.clientX;teamsSideSet(px);};
 const up=()=>{split.removeEventListener('pointermove',move);split.removeEventListener('pointerup',up);split.removeEventListener('pointercancel',up);document.body.classList.remove('at-resizing');if(px)teamsSideSet(px,true);};
 split.addEventListener('pointermove',move);split.addEventListener('pointerup',up);split.addEventListener('pointercancel',up);
}
export function teamsSplitKey(event){const [lo,hi]=teamsSideLimits(),cur=$('#atSide')?.getBoundingClientRect().width||384,px={ArrowLeft:cur+24,ArrowRight:cur-24,Home:lo,End:hi}[event.key];if(px==null)return;event.preventDefault();teamsSideSet(px,true);}
// Collect only fields whose docOwner matches the replying agent's chatFamily during a group meetup.
export function docWriteChanges(c,def,data,meta={}){
 const changes=[];if(!c||!def||!data||typeof data!=='object')return changes;
 const owns=f=>!c.group?.length||!meta.agent||docOwner(f,c)===chatFamily(meta.agent);
 const item=x=>x&&typeof x==='object'?[x.term??x.termo??x.title??x.name,x.definition??x.definicao??x.description].filter(Boolean).join(': '):String(x??'');
 const lines=v=>(Array.isArray(v)?v.map(item):String(v??'').split('\n')).map(x=>x.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,'')).filter(Boolean).join('\n');
 for(const f of def.fields){
  if(!(f.field in data))continue;
  if(!owns(f)){if(Array.isArray(meta.rejected))meta.rejected.push({field:f.field,owner:docOwner(f,c)});continue;}
  const raw=data[f.field],v=f.list?lines(raw):typeof raw==='string'?raw.trim():null,el=document.getElementById(f.id);if(v===null||!el||el.value.trim()===v)continue;changes.push({field:f.field,value:v.slice(0,f.max||8000)});
 }
 if(def.adrs&&Array.isArray(data.adrs)){
  const v=data.adrs.filter(x=>x&&typeof x==='object'&&String(x.title||x.ref||'').trim()).slice(0,50).map(x=>({ref:String(x.ref||'').trim(),title:String(x.title||'').trim().slice(0,120),status:ADR_STATUS.includes(x.status)?x.status:'',content:String(x.content||'').trim().slice(0,12000)}));
  if(v.length){
   if(owns({owner:'adr'}))changes.push({field:'adrs',value:v});
   else if(Array.isArray(meta.rejected))meta.rejected.push({field:'adrs',owner:docOwner({owner:'adr'},c)});
  }
 }
 return changes;
}
// Agent reply: list fields become one item per line; ADRs with "ref" revise that block, the others are appended.
export async function applyDocWrite(result,cost,meta={}){
 const c=ui.docChat,def=PROJECT_DOCS[c?.doc];if(!c||!def)return null;const {reply,data}=parseCoWrite(result),rejected=[];
 // A meetup guest only talks (and may ask): the documents keep their owners, and it neither passes the word nor calls others.
 const guest=!!(meta.agent&&c.guests?.has(meta.agent.id));
 const changes=guest?[]:docWriteChanges(c,def,data,{...meta,rejected});
 // Meetup: "next" passes the word to a colleague of the meeting, who speaks right after in this round (runCoWrite).
 if(meta.out&&c.group&&!guest&&data&&typeof data==='object'&&data.next){const n=String(Array.isArray(data.next)?data.next[0]:data.next).trim().replace(/^@/,'').toUpperCase(),x=c.group.map(agentById).find(g=>g&&g.name.toUpperCase()===n&&g.id!==meta.agent?.id);if(x)meta.out.next=x;}
 // "invite" calls squad members outside the meeting (at most 2 per reply), each with what it has to solve.
 if(meta.out&&c.group&&!guest&&data&&typeof data==='object'&&data.invite){
  const pool=teamsPool(c),seen=new Set();
  meta.out.invite=(Array.isArray(data.invite)?data.invite:[data.invite]).map(x=>{const obj=x&&typeof x==='object',name=String(obj?x.agent??x.name??x.codename??'':x).trim().replace(/^@/,'').toUpperCase(),a=pool.find(p=>p.name.toUpperCase()===name);if(!a||seen.has(a.id))return null;seen.add(a.id);return{agent:a,reason:String(obj?x.reason??x.motivo??x.task??'':'').trim().slice(0,200)};}).filter(Boolean).slice(0,2);
 }
 const m=await chatApply(c,reply,data,changes,cost,meta);
 if(rejected.length&&chatNow()===c){
  const famLabel={commander:t('teams.owner.commander'),prd:t('teams.owner.prd'),adr:t('teams.owner.adr')},who=meta.agent?.name||t('common.agent');
  chatPush({role:'system',text:t('teams.nonOwnerNotice',{who,fields:rejected.map(r=>`${feFieldLabel(r.field)} (${famLabel[r.owner]||r.owner})`).join(', ')})});
 }
 return m;
}
export function applyDocAdrs(items){
 const list=$('#docAdrList');if(!list)return;const hit=[];
 for(const x of items){const n=parseInt(x.ref.match(/\d+/)?.[0],10),b=n>0?list.children[n-1]:null;
  if(b){if(x.title)b.querySelector('[name=adrTitle]').value=x.title;if(x.status)b.querySelector('[name=adrStatus]').value=x.status;if(x.content)b.querySelector('[name=adrContent]').value=x.content;hit.push(b);}
  else if(x.title&&list.children.length<50){list.insertAdjacentHTML('beforeend',adrBlockHTML({id:id('adr'),title:x.title,status:x.status||'Proposto',content:x.content||adrSkeleton()},list.children.length));hit.push(list.lastElementChild);}}
 renumberAdrs(list);hit.forEach(b=>{b.classList.remove('fe-updated');void b.offsetWidth;b.classList.add('fe-updated');setTimeout(()=>b.classList.remove('fe-updated'),1800);});
 hit[0]?.scrollIntoView({block:'nearest',behavior:feReduced()?'auto':'smooth'});
}
export function setDocAdrs(list){const el=$('#docAdrList');if(el)el.innerHTML=list.map(adrBlockHTML).join('');}
export function docChatStop(discard=false){
 const c=ui.docChat;if(!c)return;if(c.runId)bridgeFetch(`/api/runs/${c.runId}/cancel`,{method:'POST'}).catch(()=>{});
 if(discard){teamsStop();for(const id of [...(c.guests?.keys()||[])])teamsGuestOut(c,id,true);chatStash(c);c.token=null;ui.docChat=null;}
}
export function saveProjectDoc(form){
 const key=ui.docChat?.doc,def=PROJECT_DOCS[key];if(!def)return closeModal();
 const vals=def.fields.map(f=>[f.name,String(form.elements.namedItem(f.name)?.value||'').trim().slice(0,f.max||8000)]),adrs=def.adrs?adrValues($('#docAdrList')):null;
 closeModal();
 let pf=$('#projectForm');if(!pf){ui.view='projects';render();pf=$('#projectForm');if(!pf)return;}
 for(const [k,v] of vals){const el=pf.elements.namedItem(k);if(el)el.value=v;}
 if(adrs){const list=pf.querySelector('#adrList');if(list)list.innerHTML=adrs.map(adrBlockHTML).join('');}
 const creating=!!ui.opsNew;if(!creating)saveProject(pf);
 // Every place of the document on the page opens and lights up together: briefing, vision, scope, glossary and architecture.
 const val=Object.fromEntries(vals),rows=Object.entries(DOC_ROWS).filter(([,r])=>r.doc===key).map(([row,r])=>[$(`#projectForm [data-doc-row="${row}"]`),r]).filter(([el])=>el);
 for(const [el,r] of rows){
  if(creating){const b=el.querySelector('.ops-doc-badges');if(b)b.innerHTML=docBadges(r.fields.map(f=>val[f]||'').join(''),adrs&&r.fields.includes('architecture')?adrs.filter(x=>x.title.trim()).length:0);}
  if(el.tagName==='DETAILS')el.open=true;el.classList.remove('fe-updated');void el.offsetWidth;el.classList.add('fe-updated');setTimeout(()=>el.classList.remove('fe-updated'),1800);
 }
 if(creating)toast(t('teams.docsFilledToast'));
 rows[0]?.[0].scrollIntoView({block:'nearest',behavior:feReduced()?'auto':'smooth'});
}
/* Agent chat: in the Squad view, clicking an agent opens a phone (iMessage) with it. The agent greets (SOUL), offers the options
   of its function (AGENT_CHAT_MENUS) and, with the bridge, talks freely (claude -p, no tools). It shares the chat engine and the
   DOM of the co-writing chat (chatNow): only one modal is open at a time. The conversation lives in memory per agent, for the session. */
export const AGENT_CHAT_SYSTEM=['# Modo conversa no celular (SQUAD/CODE)','Você está trocando mensagens com a pessoa pelo celular do SQUAD/CODE, no seu papel na squad. Aqui é só conversa: não execute nada, não use ferramentas e não altere arquivos.','- Escreva como no WhatsApp ou no iMessage: mensagens curtas, normalmente de 1 a 3 frases. Vá além disso só se a pessoa pedir detalhes.','- Texto corrido, sem títulos, sem negrito e sem listas com marcadores. Se precisar citar vários itens, use uma frase ou linhas curtas sem marcador.','- Nunca use travessão (— ou –) nem hífen como pontuação.','- Emojis são bem-vindos quando combinarem com a sua SOUL e com o momento: no máximo um ou dois, nunca em toda mensagem e nunca vários seguidos.','- Use o contexto do projeto, da squad e das features abaixo. Se faltar informação, diga o que falta e, se fizer sentido, indique quem da squad pode ajudar.','- Não invente status de execução, entregas ou resultados de testes.','- Você não altera features, ADRs nem o plano por aqui: para isso, indique as opções do chat ou as telas do SQUAD/CODE.','- Responda sempre por texto. Para perguntar algo com opções, termine com UM bloco ```json {"ask": {"question": "pergunta curta", "options": ["opção 1", "opção 2"]}} com 2 a 4 opções curtas de escolha única: elas viram botões e a pessoa também pode responder escrevendo. Use só quando uma escolha ajudar; a pergunta vai só no bloco, não a repita no texto.'].join('\n');
// Options by function: [id, labelKey, needs the bridge]. Without the bridge the free-talk options are hidden; the others work in demo mode.
export const AGENT_CHAT_MENUS={
 prd:[['ask','ac.menu.ask',1],['edit','ac.menu.edit'],['create','ac.menu.create'],['free','ac.menu.free',1]],
 adr:[['ask','ac.menu.ask',1],['adrs','ac.menu.adrs'],['adr-new','ac.menu.adrNew'],['review','ac.menu.review',1],['free','ac.menu.free',1]],
 commander:[['status','ac.menu.status'],['distribute','ac.menu.distribute'],['run','ac.menu.run'],['reviews','ac.menu.reviews'],['free','ac.menu.free',1]],
 op:[['mine','ac.menu.mine'],['spawn','ac.menu.spawn'],['ask','ac.menu.askTech',1],['free','ac.menu.free',1]]
};
// Line above the options: after the greeting it does not ask again, it just points to the shortcuts (picked at random).
export const AGENT_CHAT_MENU_LINES={first:['ac.line.first1','ac.line.first2','ac.line.first3'],firstOff:['ac.line.firstOff1','ac.line.firstOff2'],again:['ac.line.again1','ac.line.again2'],menu:['ac.line.menu1','ac.line.menu2']};
export const AGENT_CHAT_ASK={get prd(){return t('ac.ask.prd');},get adr(){return t('ac.ask.adr');},get commander(){return t('ac.ask.commander');},get op(){return t('ac.ask.op');}};
export const AC_MENU={id:'menu',get label(){return t('ac.backMenu');}};
export function acMenuLine(kind){const l=AGENT_CHAT_MENU_LINES[kind==='first'&&!liveMode()?'firstOff':kind];return t(l[Math.floor(Math.random()*l.length)]);}
export function chatFamily(a){return a?.role==='commander'?'commander':a?.role==='architect'?'adr':a?.role==='po'?'prd':'op';}
export function agentMenuOptions(a){const rev=project().features.filter(f=>f.status==='review').length;return AGENT_CHAT_MENUS[chatFamily(a)].filter(([,,live])=>!live||liveMode()).map(([id,labelKey])=>{const label=t(labelKey);return{id,label:id==='reviews'&&rev?`${label} (${rev})`:label};});}
export function acFeatureRow(f,id){return{id,arg:f.id,key:f.key,title:f.title,tag:statusLabel(f.status),tone:f.status};}
export function acClip(str,n){str=String(str||'').trim();return str.length>n?str.slice(0,n).trimEnd()+'…':str;}
export function acPickHTML(m){
 if(m.used||(!m.options?.length&&!m.list?.length))return'';const attrs=o=>`data-action="ac-opt" data-mid="${E(m.id)}" data-opt="${E(o.id)}" data-arg="${E(o.arg||'')}"`;
 return`<div class="ac-pick">${m.list?.length?`<div class="ac-list">${m.list.map(o=>`<button type="button" class="ac-list-row" ${attrs(o)}><b>${E(o.key||'')}</b><span>${E(o.title||o.label||'')}</span>${o.tag?`<em class="${E(o.tone||'')}">${E(o.tag)}</em>`:''}</button>`).join('')}</div>`:''}${m.options?.length?`<div class="ac-options">${m.options.map(o=>`<button type="button" class="ac-opt" ${attrs(o)}>${E(o.label)}</button>`).join('')}</div>`:''}${m.options?.some(o=>o.id==='ask')?`<small class="ac-hint">${E(t('ac.hintOther'))}</small>`:''}</div>`;
}
export function agentPhoneHTML(a){
 const name=E(a.name),model=coWriterModel(a),now=new Date(),clk=`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`,send='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>';
 return`<div class="ac-phone"><div class="ac-screen fe-chat" role="group" aria-label="${E(t('chat.ariaWith',{name:a.name}))}">
<div class="ac-status"><span class="ac-clock">${clk}</span><span class="ac-island" aria-hidden="true"></span><span class="ac-icons" aria-hidden="true"><svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg viewBox="0 0 16 12"><path d="M8 11.6 5.7 9.2a3.3 3.3 0 0 1 4.6 0Z"/><path d="M3.4 6.9a6.5 6.5 0 0 1 9.2 0l-1.5 1.5a4.4 4.4 0 0 0-6.2 0Z"/><path d="M1.1 4.6a9.8 9.8 0 0 1 13.8 0l-1.5 1.5a7.7 7.7 0 0 0-10.8 0Z"/></svg><svg viewBox="0 0 27 12" class="ac-battery"><rect x=".5" y=".5" width="23" height="11" rx="3.3"/><rect x="2" y="2" width="18" height="8" rx="2"/><path d="M25 4.2v3.6c.8-.3 1.3-1 1.3-1.8S25.8 4.5 25 4.2Z"/></svg></span></div>
<header class="fe-chat-head ac-head"><img src="${portrait(a)}" alt=""><div><div class="fe-chat-id"><strong>${name}</strong><span class="fe-model" title="${E(model.title)}">${E(model.label)}</span>${effortChipHTML(model.effort)}</div><small>${E(roleLabel(a).toUpperCase())}</small></div><button type="button" class="icon-button small ac-close" data-action="modal-close" aria-label="${E(t('ac.closeAria'))}" title="${E(t('ac.closeTip'))}">${icon('close')}</button></header>
<div class="fe-msgs" id="feMsgs" aria-live="polite"></div><button type="button" class="fe-jump" id="feJump" data-action="fe-jump" hidden>${E(t('chat.newMsg'))}</button>
${liveMode()?`<div class="fe-compose"><div class="fe-pill"><textarea id="feChatInput" rows="1" maxlength="4000" placeholder="iMessage" aria-label="${E(t('chat.msgPlaceholder',{name:a.name}))}" autofocus></textarea><button type="button" class="fe-send" data-action="fe-send" aria-label="${E(t('chat.sendAria'))}" title="${E(t('chat.sendTip'))}" disabled>${send}</button></div></div>`:`<div class="fe-compose offline"><p class="fe-note">${t('ac.offlineNote')}</p></div>`}
<div class="ac-home" aria-hidden="true"></div></div></div>`;
}
export function openAgentChat(agentId){
 const a=agentById(agentId);if(!a)return;if(ui.modal)closeModal();ui.selectedId=a.id;ui.dismissedId=null;render();
 const saved=ui.agentChats?.[a.id];
 ui.agentChat={kind:'agent',agentId:a.id,greeting:saved?.greeting||feGreeting(a),messages:saved?saved.messages.map(m=>({...m})):[],seq:saved?.seq||0,queue:[],busy:false,runId:null,started:0,token:null,read:true,opened:Date.now(),focus:saved?.focus||null,flow:null,greeted:!!saved};
 showModal(E(a.name),t('ac.sub'),agentPhoneHTML(a),'','agent-phone','agent-chat');
 const c=ui.agentChat;renderFeatureChat(()=>agentChatMenu(c));
}
// Every time the chat opens, the agent offers the options of its function (once the greeting is on screen).
export function agentChatMenu(c){const a=agentById(c?.agentId);if(!a||chatNow()!==c)return;const last=c.messages.at(-1);if(last?.menu&&!last.used)return;agentSay(c,{text:acMenuLine(c.messages.length?'again':'first'),options:agentMenuOptions(a),menu:true},c.messages.length?520:640);}
// Scripted reply: typing dots for a moment, then the bubble with its options. Messages typed meanwhile wait in the queue.
export async function agentSay(c,msg,ms=560){
 if(chatNow()!==c)return false;c.busy=true;const row=$('#feMsgs .fe-typing-row');row?.classList.add('greet');chatTyping(true);await feWait(ms);
 if(chatNow()!==c)return false;row?.classList.remove('greet');chatTyping(false);chatPush({role:'agent',...msg});c.busy=false;
 if(c.queue.length)runAgentChat(c.queue.splice(0));return true;
}
// A tapped option goes out as the person's bubble; the agent answers it (text + new options, or opens the right screen).
export async function agentChatChoose(mid,opt,arg=''){
 const c=chatNow();if(!c||c.busy)return;const m=c.messages.find(x=>x.id===mid);if(!m||m.used)return;
 const o=[...(m.list||[]),...(m.options||[])].find(x=>x.id===opt&&(x.arg||'')===arg);if(!o)return;
 // An answer to the agent's own question ("ask") goes back to it as the person's message, in both chats.
 if(o.id==='ask'){if(!liveMode())return toast(t('chat.connectToReply'),'error');c.read=false;const u=chatPush({role:'user',text:o.say});return c.kind==='agent'?runAgentChat([u]):runCoWrite([u]);}
 const a=c.kind==='agent'?agentById(c.agentId):null;if(!a)return;
 chatPush({role:'user',text:o.say||(o.key?`${o.key} · ${o.title}`:o.label)});
 await agentChatAct(c,a,opt,arg);
}
export function operationStatusMD(p){
 const n=s=>p.features.filter(f=>f.status===s).length,total=p.features.length,pct=total?Math.round(n('done')/total*100):0,who=agentById(activeAgent()),cur=activeFeature();
 if(!total)return t('ac.statusEmpty',{name:p.name});
 const counts=['done','review','running','ready','blocked','backlog'].filter(k=>n(k)).map(k=>t(`ac.statusCount.${k}.${n(k)===1?'one':'many'}`,{n:n(k)}));
 const cs=currentSprint(p),csf=cs?sprintFeatures(cs,p):[],next=csf.filter(f=>f.status==='ready'&&f.route.length&&depsReady(f)).slice(0,3).map(f=>`${f.key} (${f.title})`);
 return[
  t('ac.statusBody',{name:p.name,pct,totalText:total===1?t('ac.statusTotalOne'):t('ac.statusTotalMany',{n:total}),counts:joinList(counts)}),
  cs?t('ac.statusSprint',{name:cs.name,done:csf.filter(f=>f.status==='done').length,total:csf.length}):'',
  who?t('ac.statusWorking',{who:who.name,what:cur?cur.key:t('ac.statusCurrentStep'),paused:runner?.paused?t('ac.statusPausedSuffix'):''}):runner?t('ac.statusRunning'):t('ac.statusIdle'),
  next.length?(next.length===1?t('ac.statusNextOne',{next:next[0]}):t('ac.statusNextMany',{next:joinList(next)})):''
 ].filter(Boolean).join(' ');
}
// Project documentation (Architecture > ADRs) in the operation page; with add, a new ADR block ready to fill.
export function openProjectAdrs(add){
 openOpsSection('opsBriefing');
 setTimeout(()=>{const list=$('#adrList');if(!list)return;const doc=list.closest('details');if(doc)doc.open=true;if(add)$('[data-action="adr-add"]')?.click();(add?list.lastElementChild:doc)?.scrollIntoView({behavior:'smooth',block:'center'});if(add)toast(t('ac.adrNewToast'));},140);
}
export async function agentChatAct(c,a,opt,arg){
 const p=project(),fam=chatFamily(a),f=featureById(arg),live=liveMode(),num=i=>'ADR-'+String(i+1).padStart(3,'0');
 const say=(text,x={})=>agentSay(c,{text,options:[...(x.options||[]),{id:'menu',label:t('ac.backMenu')}].filter(Boolean),list:x.list});
 const go=async(text,fn)=>{if(await agentSay(c,{text})){await feWait(380);if(chatNow()===c)fn();}};
 const listen=async text=>{await say(text);setTimeout(()=>$('#feChatInput')?.focus(),30);};
 const missing=()=>say(t('ac.missingItem'));
 c.flow=null;
 switch(opt){
  case 'menu':c.focus=null;return agentSay(c,{text:acMenuLine('menu'),options:agentMenuOptions(a),menu:true});
  case 'ask':c.focus=null;return listen(AGENT_CHAT_ASK[fam]);
  case 'free':c.focus=null;return listen(t('ac.freeReply'));
  // PRD
  case 'edit':{const l=p.features.filter(x=>!['done','review','running'].includes(x.status));return l.length?say(t('ac.editWhich'),{list:l.map(x=>acFeatureRow(x,'edit-pick'))}):say(t('ac.editNone'),{options:[{id:'create',label:t('ac.menu.create')}]});}
  case 'edit-pick':return f?go(t('ac.editOpening',{key:f.key}),()=>openFeatureEditor(f.id)):missing();
  case 'create':if(!live)return go(t('ac.createDemo'),()=>openFeatureEditor(null));await say(t('ac.createAsk'),{options:[{id:'create-blank',label:t('ac.createBlankOpt')}]});c.flow='create';setTimeout(()=>$('#feChatInput')?.focus(),30);return;
  case 'create-blank':return go(t('ac.createBlankOpening'),()=>openFeatureEditor(null));
  // ADR
  case 'adrs':{const l=p.adrs||[];return l.length?say(t('ac.adrsList'),{list:l.map((x,i)=>({id:'adr-pick',arg:x.id,key:num(i),title:x.title,tag:adrStatusLabel(x.status),tone:'adr'}))}):say(t('ac.adrsNone'),{options:[{id:'adr-new',label:t('ac.menu.adrNew')}]});}
  case 'adr-pick':{const l=p.adrs||[],i=l.findIndex(x=>x.id===arg),x=l[i];if(!x)return missing();return say(`${num(i)}: ${x.title} (${adrStatusLabel(x.status)}${x.date?', '+x.date:''}).\n\n${acClip(x.content,900)||t('ac.adrNoContent')}`,{options:[{id:'adr-open',label:t('ac.adrOpenOpt')},live&&{id:'adr-ask',arg:x.id,label:t('ac.adrAskOpt')}]});}
  case 'adr-ask':c.focus={adr:arg};return listen(t('ac.adrAskPrompt'));
  case 'adr-open':return go(t('ac.adrOpening'),()=>openProjectAdrs(false));
  case 'adr-new':return go(t('ac.adrNewOpening'),()=>openProjectAdrs(true));
  case 'review':{const l=p.features.filter(x=>x.status!=='done');return l.length?say(t('ac.reviewWhich'),{list:l.map(x=>({...acFeatureRow(x,'review-pick'),say:t('ac.reviewSay',{key:x.key,title:x.title})}))}):say(t('ac.reviewNone'));}
  case 'review-pick':if(!f)return missing();c.focus={feature:f.id};return runAgentChat([c.messages.at(-1)],`Revise a arquitetura da feature ${f.key}: riscos, contratos de API, modelo de dados, integrações e ADRs relacionados. Diga o que precisa ser decidido antes de implementar.`);
  // Commander
  case 'status':return say(operationStatusMD(p),{options:[{id:'distribute',label:t('ac.menu.distribute')},{id:'run',label:t('ac.statusRunSprint')},p.features.some(x=>x.status==='review')&&{id:'reviews',label:t('ac.menu.reviews')}]});
  case 'distribute':if(!p.briefing.trim())return say(t('ac.distNeedBrief'),{options:[{id:'open-briefing',label:t('ac.openBriefingOpt')}]});return go(t('ac.distOpening'),()=>openDistribution());
  case 'run':{if(runner)return say(t('ac.runAlready'));{const miss=projectGaps(p);if(miss.length)return say(t('ac.runIncomplete',{list:miss.join(', ')}),{options:[{id:'open-briefing',label:t('ac.openBriefingOpt')}]});}refreshBlocked();const s=currentSprint(p),fs=s?sprintFeatures(s,p):[];
   if(fs.some(x=>x.status==='backlog'&&!routeFor(x).missing.length))return go(t('ac.runNeedsPlan',{name:s.name}),()=>{closeModal();startRun();});
   if(fs.some(x=>x.status==='ready'&&x.route.length&&depsReady(x)))return go(t(live?'ac.runStartingLive':'ac.runStartingDemo',{name:s.name}),()=>{closeModal();startRun();});
   return say(t('ac.runNoneReady',{name:s?.name||t('ac.currentSprintFallback')}),{options:[fs.some(x=>x.status==='review')&&{id:'reviews',label:t('ac.menu.reviews')},p.features.some(x=>x.status==='backlog')&&{id:'distribute',label:t('ac.menu.distribute')}]});}
  case 'reviews':{const l=p.features.filter(x=>x.status==='review');return l.length?say(t('ac.reviewsList'),{list:l.map(x=>acFeatureRow(x,'review-open'))}):say(t('ac.reviewsNone'));}
  case 'review-open':return f?go(t('ac.reviewOpening',{key:f.key}),()=>openOpsFeature(f.id)):missing();
  case 'open-briefing':return go(t('ac.briefingOpening'),()=>openOpsSection('opsBriefing'));
  // Operators
  case 'mine':{const l=p.features.filter(x=>x.route.includes(a.id));return l.length?say(t('ac.mineList'),{list:l.map(x=>acFeatureRow(x,'mine-pick'))}):say(t('ac.mineNone'),{options:[{id:'spawn',label:t('ac.menu.spawn')}]});}
  case 'mine-pick':{if(!f)return missing();const i=f.route.indexOf(a.id),prev=agentById(f.route[i-1]),st=t(`ac.mineStatus.${f.status}`);
   const stepInfo=i>=0?t('ac.mineStep',{step:i+1,total:f.route.length,after:prev?t('ac.mineAfter',{name:prev.name}):''}):'';
   return say([t('ac.mineDetail',{key:f.key,title:f.title,status:st,priority:f.priority,stepInfo}),acClip(f.description,320)].filter(Boolean).join('\n\n'),{options:[{id:'feature-open',arg:f.id,label:t('ac.openFeatureOpt')},live&&{id:'feature-ask',arg:f.id,label:t('ac.askFeatureOpt')},{id:'spawn',label:t('ac.menu.spawn')}]});}
  case 'feature-open':return f?go(t('ac.openingKey',{key:f.key}),()=>openFeatureEditor(f.id)):missing();
  case 'feature-ask':if(!f)return missing();c.focus={feature:f.id};return listen(t('ac.askFeaturePrompt',{key:f.key}));
  case 'spawn':return go(t('ac.openingSpawn'),()=>openSpawn(a.id));
 }
}
export function sendAgentChat(){
 const c=chatNow(),input=$('#feChatInput');if(c?.kind!=='agent')return;const text=String(input?.value||'').trim();if(!text)return;
 if(!liveMode())return toast(t('chat.connectToTalk'),'error');
 input.value='';autoGrow(input);feSendState();input.focus();
 c.read=false;const m=chatPush({role:'user',text});
 // "Create new feature": the idea opens the editor and becomes the first co-writing message of the PRD.
 if(c.flow==='create'&&!c.busy){c.flow=null;return agentSay(c,{text:t('ac.createLaunching')}).then(ok=>ok&&feWait(380)).then(()=>{if(chatNow()!==c)return;openFeatureEditor(null);if(ui.modal==='feature')sendFeatureChat(text);});}
 if(c.busy)c.queue.push(m);else runAgentChat([m]);
}
export function agentChatPrompt(a,c,msgs,task){
 const p=project(),q=squadById(p.squadId),clip=(s,n)=>acClip(s,n),fresh=new Set(msgs.map(m=>m.id)),names=ids=>ids.map(x=>agentById(x)?.name).filter(Boolean).join(' → ');
 const team=p.agentIds.map(agentById).filter(Boolean).map(x=>`- ${x.name}: ${roleLabel(x)}${x.id===a.id?' (você)':''}`).join('\n');
 const feats=!p.features.length?'':p.sprints.map(s=>{const fs=sprintFeatures(s,p);return`### ${s.name}${s.goal?`: ${s.goal}`:''}\n${fs.map(f=>`- ${f.key}: ${f.title} (${STATUS[f.status]||f.status}, ${f.priority}${f.route.length?`, rota: ${names(f.route)}`:''})`).join('\n')||'(sem features)'}`;}).join('\n');
 const f=c.focus?.feature?featureById(c.focus.feature):null,adr=c.focus?.adr?(p.adrs||[]).find(x=>x.id===c.focus.adr):null;
 const history=[`${a.name}: ${c.greeting}`,...c.messages.filter(m=>!fresh.has(m.id)&&m.role!=='system').slice(-12).map(m=>`${m.role==='user'?'Pessoa':a.name}: ${m.text}`)].join('\n\n');
 return[`# Conversa com ${a.name} · ${p.code} ${p.name}`,`## Projeto\n${clip(p.briefing,3000)||'(sem briefing)'}`,p.scopeIn?.trim()?`Dentro do escopo:\n${clip(p.scopeIn,1500)}`:'',p.scopeOut?.trim()?`Fora do escopo:\n${clip(p.scopeOut,1500)}`:'',`## Squad ${q?.name||''}\n${team}`,`## Features\n${feats||'(nenhuma ainda)'}`,
  a.role==='architect'&&p.architecture?.trim()?`## Visão de arquitetura\n${clip(p.architecture,2500)}`:'',a.role==='architect'&&(p.adrs||[]).length?`## ADRs\n${p.adrs.map((x,i)=>`- ADR-${String(i+1).padStart(3,'0')}: ${x.title} (${x.status})`).join('\n')}`:'',
  f?`## Feature em foco: ${f.key}, ${f.title}\n${STATUS[f.status]||f.status} · ${f.priority} · ${SCOPES[f.scope]||f.scope}\n\n### Escopo\n${clip(f.description,2500)||'(vazio)'}\n\n### Critérios de aceitação\n${clip(f.criteria,2000)||'(vazio)'}\n\n### Tarefas\n${clip(f.tasks,2000)||'(vazio)'}`:'',
  adr?`## ADR em foco: ${adr.title} (${adr.status})\n${clip(adr.content,4000)||'(sem conteúdo)'}`:'',
  `## Conversa até aqui\n${history}`,`## ${msgs.length>1?'Novas mensagens':'Nova mensagem'} da pessoa\n${msgs.map(m=>m.text).join('\n\n')}`,task?`## O que fazer agora\n${task}`:'',`## Como responder\nComo mensagem de celular, no seu jeito: curta (1 a 3 frases; se precisar citar vários pontos, poucas linhas curtas), sem travessões, sem elogiar a pergunta e sem oferecer mais ajuda no final.`].filter(Boolean).join('\n\n');
}
// Free conversation: one turn per block of new messages (the ones sent meanwhile wait and go together), like runCoWrite.
export async function runAgentChat(msgs,task){
 const c=chatNow(),a=agentById(c?.agentId);if(c?.kind!=='agent'||!a||!msgs.length)return;
 const token={};c.token=token;c.busy=true;c.started=Date.now();c.read=false;const mine=()=>chatNow()===c&&c.token===token;let live=null;
 try{
  const started=await bridgeFetch('/api/runs',{method:'POST',body:JSON.stringify({prompt:agentChatPrompt(a,c,msgs,task),systemPrompt:agentSystemPrompt(a)+'\n\n'+[soulBlock(a,c.greeting),AGENT_CHAT_SYSTEM].filter(Boolean).join('\n\n'),label:`${a.name} / conversa`,meta:runMeta(project(),a,null,'chat'),options:{...runOptionsFor(a),...CHAT_RUN}})});
  if(!mine()){bridgeFetch(`/api/runs/${started.runId}/cancel`,{method:'POST'}).catch(()=>{});return;}
  c.runId=started.runId;c.read=true;chatReceipt();chatTyping(true);
  live=chatStream(mine);const exit=await streamRun(started.runId,live.onEvent);
  if(!mine())return;
  const lm=live.stop();c.runId=null;chatTyping(false);const secs=Math.max(1,Math.round((Date.now()-c.started)/1000));
  if(exit.isError){if(lm)chatSettle(lm,{});chatPush(exit.status==='cancelled'?{role:'system',text:t('chat.interrupted')}:{role:'system',text:t('chat.replyErr',{error:exit.error||t('chat.claudeFail')}),error:true,retry:msgs.map(x=>x.id),task:task||null});}
  // A ```json block is only taken out of the reply when it carries an "ask" (a technical answer may show JSON on purpose).
  else{const raw=exit.result||'',{reply,data}=parseCoWrite(raw),ask=chatAsk(data);chatSettle(lm,{text:chatAskText(chatClean(ask?reply:raw),ask)||t('chat.noReply'),cost:exit.costUsd??null,secs,options:[...chatAskOptions(ask),{id:'menu',label:t('ac.backMenu')}]});}
 }catch(error){if(mine()){const lm=live?.stop();if(lm)chatSettle(lm,{});chatTyping(false);chatPush({role:'system',text:t('chat.replyErr',{error:error.message}),error:true,retry:msgs.map(x=>x.id),task:task||null});}}
 finally{if(mine()){c.busy=false;c.runId=null;chatTyping(false);if(c.queue.length)runAgentChat(c.queue.splice(0));}}
}
// Stops the running turn; on close the conversation is kept in memory for this agent (its pending options are retired).
export function agentChatStop(discard=false){
 const c=ui.agentChat;if(!c)return;if(c.runId)bridgeFetch(`/api/runs/${c.runId}/cancel`,{method:'POST'}).catch(()=>{});
 if(discard){chatStash(c);c.token=null;ui.agentChat=null;}
}
export function saveFeature(form){
 if(!guardMutation()||!ui.opsFeatureDraft)return;const d=new FormData(form),f=ui.opsFeatureDraft.feature,title=String(d.get('title')||'').trim(),criteria=String(d.get('criteria')||'').trim();
 if(!title){$('#featureTitle').focus();return toast(t('fe.errTitle'),'error');}if(!criteria){$('#featureCriteria').focus();return toast(t('fe.errCriteria'),'error');}
 const dependencies=d.getAll('dependencies').filter(id=>id!==f.id&&featureById(id));
 const candidate={...f,dependencies};const all=project().features.filter(x=>x.id!==f.id).concat(candidate);if(hasCycle(all))return toast(t('fe.errCycle'),'error');
 Object.assign(f,{title,criteria,tasks:String(d.get('tasks')||'').trim().slice(0,8000),description:String(d.get('description')||'').trim(),scope:d.get('scope'),priority:d.get('priority'),sprintId:sprintById(d.get('sprintId'))?.id||sprintOf(f)?.id||'',dependencies,route:[],briefs:[],status:'backlog',currentAgentId:null,step:0});
 const isNew=ui.opsFeatureDraft.isNew;if(isNew){project().features.push(f);ui.opsLast={scope:f.scope,priority:f.priority,sprintId:f.sprintId};if(ui.featureChat?.featureId==='new')ui.featureChat.featureId=f.id;}else project().features[project().features.findIndex(x=>x.id===f.id)]=f;
 ensureSetup(project());setSprintOpen(f.sprintId,true);log(t(isNew?'log.featureCreated':'log.featureUpdated',{key:f.key,title:f.title}),'plan');ui.opsFeature=null;ui.opsFeatureDraft=null;if(ui.modal==='feature')closeModal();save();render();toast(t('fe.savedToast'));
}
export function deleteFeature(featureId){
 if(!guardMutation())return;const f=featureById(featureId);if(!f)return;
 if(f.setup)return toast(t('fe.errDeleteSetup'),'error');
 const blocked=project().features.filter(x=>x.dependencies.includes(f.id));
 if(blocked.length)return toast(t('fe.errDeleteBlocked',{keys:blocked.map(x=>x.key).join(', ')}),'error');
 confirmAction(t('fe.deleteTitle'),t('fe.deleteMsg',{key:f.key,title:f.title}),()=>{project().features=project().features.filter(x=>x.id!==f.id);log(t('log.featureDeleted',{key:f.key}),'plan');if(ui.opsFeature===f.id){ui.opsFeature=null;ui.opsFeatureDraft=null;}save();render();},t('fe.deleteBtn'),true);
}
