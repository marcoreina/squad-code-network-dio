import { runOptionsFor, runtime } from './bridge.js';
import { CLAUDE_META_ALIASES, CLAUDE_MODELS, EFFORTS, EFFORT_INFO } from './catalog.js';
import { $, E, id } from './dom.js';
import { effortDesc, effortLabel, t } from './i18n.js';
import { ui } from './state.js';

const MODEL_HINT_KEYS={inherit:'model.inheritHint',opus:'model.opusHint',sonnet:'model.sonnetHint',haiku:'model.haikuHint',fable:'model.fableHint',best:'model.bestHint',opusplan:'model.opusplanHint','opus[1m]':'model.opus1mHint','sonnet[1m]':'model.sonnet1mHint'};
function localizedModelHint(id,fallback){return MODEL_HINT_KEYS[id]?t(MODEL_HINT_KEYS[id]):fallback;}
function inheritGroup(){return[t('model.groupInherit'),[['inherit',t('model.inheritLabel'),t('model.inheritHint')]]];}

export function setClaudeModels(models,account=null){ui.bridge.models=Array.isArray(models)&&models.length?models.map(m=>({value:String(m.value||''),resolvedModel:String(m.resolvedModel||m.value||''),displayName:String(m.displayName||m.value||''),description:String(m.description||''),supportsEffort:m.supportsEffort===true,supportedEffortLevels:Array.isArray(m.supportedEffortLevels)?m.supportedEffortLevels:[]})):null;ui.bridge.account=account&&typeof account==='object'?account:null;ui.bridge.modelsAt=Date.now();}
export function liveModelEntry(m){const list=ui.bridge?.models;if(!list||!m)return null;return list.find(x=>x.value===m)||list.find(x=>x.resolvedModel===m)||null;}
export function claudeModelGroups(){
 const live=ui.bridge?.models;
 if(!live?.length)return[inheritGroup(),[t('model.groupLatest'),CLAUDE_MODELS[1][1].map(([id,label,hint])=>[id,label,localizedModelHint(id,hint)])]];
 const aliases=[],pinned=[],seen=new Set();
 for(const m of live){if(!m.value||m.value==='default'||seen.has(m.value))continue;seen.add(m.value);const item=[m.value,m.displayName||m.value.toUpperCase(),localizedModelHint(m.value,m.description||m.displayName||m.value),m.resolvedModel&&m.resolvedModel!==m.value?m.resolvedModel:''];if(m.value.startsWith('claude-'))pinned.push(item);else aliases.push(item);}
 for(const [id,label,hint] of CLAUDE_META_ALIASES)if(!seen.has(id)){seen.add(id);aliases.push([id,label,localizedModelHint(id,hint),'']);}
 return[inheritGroup(),...(aliases.length?[[t('model.groupLatest'),aliases]]:[]),...(pinned.length?[[t('model.groupAccount'),pinned]]:[])];
}
// Per-agent effort ('' = the model's default). ultracode is left out on purpose: it plans multi-agent workflows.
export function modelInfo(m){for(const [,items] of claudeModelGroups())for(const [id,label,hint,resolved] of items)if(id===m)return{id,label,hint,resolved:resolved||''};return null;}
export function modelLabel(m){return m?modelInfo(m)?.label||String(m).toUpperCase():t('common.defaultUpper');}
export function modelHint(m){return modelInfo(m)?.hint||t('model.customHint');}
export function modelEffortSupport(m){const live=liveModelEntry(m);if(live)return live.supportsEffort;return !/^(claude-)?haiku-4/.test(String(m||''));}
export function modelDefaultEffort(m){const s=String(m||'');return /^(opus(\[1m\])?|best|claude-opus-4-7)$/.test(s)?'xhigh':s==='claude-opus-4-6'?'medium':'high';}
// Effective effort of a run: the global runtime effort overrides the agent's (like the model); none for models without effort.
export function agentEffort(a,r=runtime()){const model=r.model||(a?.model&&a.model!=='inherit'?a.model:'');if(!modelEffortSupport(model||a?.model))return{model,effort:'',source:'none'};if(r.effort)return{model,effort:r.effort,source:'global'};return{model,effort:a?.effort||'',source:a?.effort?'agent':'default'};}
// Agent studio: model (catalog groups, a custom ID stays selectable) and effort pills; syncEffortField follows the model live.
export function modelFieldHTML(a){const groups=claudeModelGroups(),custom=modelInfo(a.model)?'':`<option value="${E(a.model)}" selected>${E(a.model)} (${E(t('model.customTag'))})</option>`;return`<div class="field"><label for="agentModel"><span class="label-ico">🧠</span>${E(t('model.label'))}</label><select id="agentModel" name="model">${custom}${groups.map(([g,items])=>`<optgroup label="${E(g)}">${items.map(([id,label,,resolved])=>`<option value="${E(id)}" ${a.model===id?'selected':''}>${E(label)}${resolved?' · '+E(resolved):id.startsWith('claude-')?' · '+E(id):''}</option>`).join('')}</optgroup>`).join('')}</select><span class="hint" id="agentModelHint">${E(modelHint(a.model))}</span></div>`;}
export function effortHint(m,e){if(!modelEffortSupport(m))return t('model.effortNoSupport');const base=m&&m!=='inherit'?t('model.effortModelDefault',{model:modelLabel(m),level:modelDefaultEffort(m)}):t('model.effortSessionDefault'),g=runtime().effort?t('model.effortGlobalOverride',{effort:runtime().effort}):'';return`${effortDesc(e)} ${base}${g}`;}
export function effortFieldHTML(a){const ok=modelEffortSupport(a.model),cur=ok&&EFFORTS.includes(a.effort)?a.effort:'';return`<div class="field effort-field"><span class="label">${E(t('model.effortLabel'))}</span><div class="effort-pills" role="radiogroup" aria-label="${E(t('model.effortAria'))}">${EFFORTS.map(e=>`<label class="effort-pill" title="${E(effortDesc(e))}"><input type="radio" name="effort" value="${e}" ${cur===e?'checked':''} ${ok?'':'disabled'}><span>${E(effortLabel(e))}</span></label>`).join('')}</div><span class="hint" id="agentEffortHint">${E(effortHint(a.model,cur))}</span></div>`;}
export function syncEffortField(){const sel=$('#agentModel');if(!sel)return;const m=sel.value,ok=modelEffortSupport(m),radios=[...document.querySelectorAll('#agentForm input[name=effort]')];const mh=$('#agentModelHint');if(mh)mh.textContent=modelHint(m);radios.forEach(x=>{x.disabled=!ok;});if(!ok){const d=radios.find(x=>x.value==='');if(d)d.checked=true;}const eh=$('#agentEffortHint');if(eh)eh.textContent=effortHint(m,radios.find(x=>x.checked)?.value||'');}
// Effective co-writing model: same rule as runOptionsFor (global runtime model > agent model > Claude Code default).
export function coWriterModel(a){const global=runtime().model||'',own=a?.model&&a.model!=='inherit'?a.model:'',m=global||own,x=agentEffort(a);
 const mt=global?t('model.cowriterGlobal',{extra:own&&own!==global?t('model.cowriterGlobalExtra',{own:modelLabel(own)}):''}):own?t('model.cowriterAgent'):t('model.cowriterDefault');
 // Effort gets its own chip (effortChipHTML); with no level set it shows the model's default, which is what the run uses.
 const lvl=x.effort||(m?modelDefaultEffort(m):''),effort=x.source==='none'?null:{level:lvl,source:x.source,label:lvl?effortLabel(lvl):t('common.defaultUpper'),
  title:x.source==='global'?t('model.effortChipGlobal',{effort:x.effort}):x.effort?t('model.effortChipAgent',{effort:x.effort,desc:effortDesc(x.effort)}):m?t('model.effortChipModel',{model:modelLabel(m),level:lvl}):t('model.effortChipDefault')};
 return{label:m?modelLabel(m):t('common.defaultUpper'),title:mt,effort};}
export function effortChipHTML(e){if(!e)return'';const n=EFFORTS.indexOf(e.level);return`<span class="fe-effort${e.source==='default'?' dflt':''}" title="${E(e.title)}" aria-label="${E(t('model.effortChipAria',{label:e.label}))}"><i class="fe-effort-bars" aria-hidden="true">${[1,2,3,4,5].map(k=>`<b${k<=n?' class="on"':''}></b>`).join('')}</i>${E(e.label)}</span>`;}
