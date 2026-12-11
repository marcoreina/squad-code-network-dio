import { runOptionsFor, runtime } from './bridge.js';
import { CLAUDE_META_ALIASES, CLAUDE_MODELS, EFFORTS, EFFORT_INFO } from './catalog.js';
import { $, E, id } from './dom.js';
import { ui } from './state.js';

export function setClaudeModels(models,account=null){ui.bridge.models=Array.isArray(models)&&models.length?models.map(m=>({value:String(m.value||''),resolvedModel:String(m.resolvedModel||m.value||''),displayName:String(m.displayName||m.value||''),description:String(m.description||''),supportsEffort:m.supportsEffort===true,supportedEffortLevels:Array.isArray(m.supportedEffortLevels)?m.supportedEffortLevels:[]})):null;ui.bridge.account=account&&typeof account==='object'?account:null;ui.bridge.modelsAt=Date.now();}
export function liveModelEntry(m){const list=ui.bridge?.models;if(!list||!m)return null;return list.find(x=>x.value===m)||list.find(x=>x.resolvedModel===m)||null;}
export function claudeModelGroups(){
 const live=ui.bridge?.models;if(!live?.length)return CLAUDE_MODELS;
 const aliases=[],pinned=[],seen=new Set();
 for(const m of live){if(!m.value||m.value==='default'||seen.has(m.value))continue;seen.add(m.value);const item=[m.value,m.displayName||m.value.toUpperCase(),m.description||m.displayName||m.value,m.resolvedModel&&m.resolvedModel!==m.value?m.resolvedModel:''];if(m.value.startsWith('claude-'))pinned.push(item);else aliases.push(item);}
 for(const [id,label,hint] of CLAUDE_META_ALIASES)if(!seen.has(id)){seen.add(id);aliases.push([id,label,hint,'']);}
 return[CLAUDE_MODELS[0],...(aliases.length?[['Sempre a versão mais recente',aliases]]:[]),...(pinned.length?[['Disponíveis na conta',pinned]]:[])];
}
// Per-agent effort ('' = the model's default). ultracode is left out on purpose: it plans multi-agent workflows.
export function modelInfo(m){for(const [,items] of claudeModelGroups())for(const [id,label,hint,resolved] of items)if(id===m)return{id,label,hint,resolved:resolved||''};return null;}
export function modelLabel(m){return m?modelInfo(m)?.label||String(m).toUpperCase():'PADRÃO';}
export function modelHint(m){return modelInfo(m)?.hint||'Modelo personalizado (ID aceito pelo Claude Code).';}
export function modelEffortSupport(m){const live=liveModelEntry(m);if(live)return live.supportsEffort;return !/^(claude-)?haiku-4/.test(String(m||''));}
export function modelDefaultEffort(m){const s=String(m||'');return /^(opus(\[1m\])?|best|claude-opus-4-7)$/.test(s)?'xhigh':s==='claude-opus-4-6'?'medium':'high';}
// Effective effort of a run: the global runtime effort overrides the agent's (like the model); none for models without effort.
export function agentEffort(a,r=runtime()){const model=r.model||(a?.model&&a.model!=='inherit'?a.model:'');if(!modelEffortSupport(model||a?.model))return{model,effort:'',source:'none'};if(r.effort)return{model,effort:r.effort,source:'global'};return{model,effort:a?.effort||'',source:a?.effort?'agent':'default'};}
// Agent studio: model (catalog groups, a custom ID stays selectable) and effort pills; syncEffortField follows the model live.
export function modelFieldHTML(a){const groups=claudeModelGroups(),custom=modelInfo(a.model)?'':`<option value="${E(a.model)}" selected>${E(a.model)} (personalizado)</option>`;return`<div class="field"><label for="agentModel"><span class="label-ico">🧠</span>MODELO</label><select id="agentModel" name="model">${custom}${groups.map(([g,items])=>`<optgroup label="${E(g)}">${items.map(([id,label,,resolved])=>`<option value="${E(id)}" ${a.model===id?'selected':''}>${E(label)}${resolved?' · '+E(resolved):id.startsWith('claude-')?' · '+E(id):''}</option>`).join('')}</optgroup>`).join('')}</select><span class="hint" id="agentModelHint">${E(modelHint(a.model))}</span></div>`;}
export function effortHint(m,e){if(!modelEffortSupport(m))return 'Haiku não usa nível de esforço.';const base=m&&m!=='inherit'?`Padrão do ${modelLabel(m)}: ${modelDefaultEffort(m)}.`:'Padrão: o do modelo da sessão.',g=runtime().effort?` Hoje o esforço global (${runtime().effort}) sobrescreve este, nas configurações do Claude Code.`:'';return`${EFFORT_INFO[e]?.[1]||''} ${base}${g}`;}
export function effortFieldHTML(a){const ok=modelEffortSupport(a.model),cur=ok&&EFFORTS.includes(a.effort)?a.effort:'';return`<div class="field effort-field"><span class="label">NÍVEL DE ESFORÇO</span><div class="effort-pills" role="radiogroup" aria-label="Nível de esforço">${EFFORTS.map(e=>`<label class="effort-pill" title="${E(EFFORT_INFO[e][1])}"><input type="radio" name="effort" value="${e}" ${cur===e?'checked':''} ${ok?'':'disabled'}><span>${EFFORT_INFO[e][0]}</span></label>`).join('')}</div><span class="hint" id="agentEffortHint">${E(effortHint(a.model,cur))}</span></div>`;}
export function syncEffortField(){const sel=$('#agentModel');if(!sel)return;const m=sel.value,ok=modelEffortSupport(m),radios=[...document.querySelectorAll('#agentForm input[name=effort]')];const mh=$('#agentModelHint');if(mh)mh.textContent=modelHint(m);radios.forEach(x=>{x.disabled=!ok;});if(!ok){const d=radios.find(x=>x.value==='');if(d)d.checked=true;}const eh=$('#agentEffortHint');if(eh)eh.textContent=effortHint(m,radios.find(x=>x.checked)?.value||'');}
// Effective co-writing model: same rule as runOptionsFor (global runtime model > agent model > Claude Code default).
export function coWriterModel(a){const global=runtime().model||'',own=a?.model&&a.model!=='inherit'?a.model:'',m=global||own,x=agentEffort(a);
 const mt=global?`Modelo global definido nas configurações do Claude Code${own&&own!==global?` (substitui o do agente: ${modelLabel(own)})`:''}.`:own?'Modelo definido no estúdio do agente.':'Sem modelo definido: usa o padrão do Claude Code.';
 // Effort gets its own chip (effortChipHTML); with no level set it shows the model's default, which is what the run uses.
 const lvl=x.effort||(m?modelDefaultEffort(m):''),effort=x.source==='none'?null:{level:lvl,source:x.source,label:lvl?EFFORT_INFO[lvl]?.[0]||lvl.toUpperCase():'PADRÃO',
  title:x.source==='global'?`Esforço ${x.effort} definido nas configurações do Claude Code (substitui o do agente).`:x.effort?`Esforço ${x.effort} definido no estúdio do agente. ${EFFORT_INFO[x.effort]?.[1]||''}`:m?`Esforço padrão do ${modelLabel(m)}: ${lvl}. Ajuste no estúdio do agente.`:'Esforço padrão do modelo do Claude Code. Ajuste no estúdio do agente.'};
 return{label:m?modelLabel(m):'PADRÃO',title:mt,effort};}
export function effortChipHTML(e){if(!e)return'';const n=EFFORTS.indexOf(e.level);return`<span class="fe-effort${e.source==='default'?' dflt':''}" title="${E(e.title)}" aria-label="Nível de esforço: ${E(e.label)}"><i class="fe-effort-bars" aria-hidden="true">${[1,2,3,4,5].map(k=>`<b${k<=n?' class="on"':''}></b>`).join('')}</i>${E(e.label)}</span>`;}
