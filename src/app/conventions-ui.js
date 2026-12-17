import { $, $$, E, id, nowISO, pad, renderMarkdown, toast } from './dom.js';
import { lang, t } from './i18n.js';
import { agentIcon, icon } from './icons.js';
import { reducedMotionOn } from './squads.js';
import { save, state, ui } from './state.js';

/* Agent studio: all tabs are part of the same form, so changing tabs preserves input. */
/* Conventions & best practices (GUIDELINES tab). Catalog lives in conventions.js; an agent's guide = base + subsets,
   appended to its instructions on every run (agentSystemPrompt). */
export function conventionFamilyOf(a){
 const r=a?.role,txt=`${a?.specialty||''} ${a?.icon||''}`.toLowerCase();
 if(r==='commander')return'commander';if(r==='architect')return'adr';if(r==='po')return'prd';if(r==='pm')return'pm';
 if(['backend','dba'].includes(r)){const sp=String(a?.specialty||'').trim().toLowerCase(),src=sp||String(a?.icon||'');if(/supabase/.test(src))return'supabase';if(/firebase|firestore/.test(src))return'firebase';}
 if(['node','java','dotnet','react','angular'].includes(r))return r;
 if(r==='backend'){if(/node/.test(txt))return'node';if(/python|fastapi|django/.test(txt))return'python';if(/\bgo\b|golang/.test(txt))return'go';if(/php|laravel|symfony/.test(txt))return'php';if(/java|spring/.test(txt))return'java';if(/c#|\.net|csharp|dotnet/.test(txt))return'dotnet';return'backend';}
 if(r==='frontend'){if(/vue|nuxt/.test(txt))return'vue';if(/next/.test(txt))return'next';if(/react/.test(txt))return'react';if(/angular/.test(txt))return'angular';if(/html|vanilla|\bjs\b/.test(txt))return'vanilla';return'frontend';}
 return({dba:'dba',devops:'devops',qa:'qa',mobile:'mobile',security:'security',data:'data',designer:'design',docs:'docs'})[r]||'general';
}
// Coding style of an agent: the style-* subsets of its stack (CONV_STYLE_SUGGEST by family, refined by the specialty).
export function codeStyleKeys(a){
 const fam=conventionFamilyOf(a),txt=`${a?.specialty||''} ${a?.icon||''}`.toLowerCase();
 if(fam==='mobile')return /flutter|dart/.test(txt)?['style-dart']:/react/.test(txt)?['style-ts']:/swift|ios/.test(txt)?['style-swift']:/kotlin|android/.test(txt)?['style-kotlin']:[];
 if(fam==='dba')return /mongo/.test(txt)?['style-js']:/redis/.test(txt)?[]:['style-sql'];
 if(fam==='devops')return /terraform|iac/.test(txt)?['style-hcl','style-shell']:/docker|kubernetes|ci\/cd|\bgit\b/.test(txt)?['style-yaml','style-shell']:['style-shell'];
 if(fam==='qa'&&/accessib|acessib|a11y|\beye\b/.test(txt))return[];
 if(fam==='data')return /kafka|stream/.test(txt)?[]:/analytics|\bbi\b/.test(txt)?['style-sql']:['style-sql','style-python'];
 return[...(CONV_STYLE_SUGGEST[fam]||[])];
}
export const convFamilies=(l=lang())=>conventionsFor(l).families;
export const convGroups=(l=lang())=>conventionsFor(l).groups;
export const convSubsets=(l=lang())=>conventionsFor(l).subsets;
export function convTemplateOf(family,key,l=lang()){return convFamilies(l)[family]?.templates.find(tpl=>tpl.key===key);}
export function convSubsetOf(key,l=lang()){return convSubsets(l).find(s=>s.key===key);}
export function convTemplateMatches(family,key,text){return['en','pt-BR'].some(l=>convTemplateOf(family,key,l)?.content===text);}
export function convSubsetMatches(key,text){return['en','pt-BR'].some(l=>convSubsetOf(key,l)?.content===text);}
export function defaultConventionTemplate(family,a,l=lang()){const fams=convFamilies(l),fam=fams[family]||fams.general,txt=`${a?.specialty||''} ${a?.icon||''} ${a?.name||''}`;return fam.templates.find(x=>x.hint&&x.hint.test(txt))||fam.templates[0];}
export function defaultConventions(a,preset,l=lang()){
 const family=conventionFamilyOf(a),tpl=(preset?.template&&convTemplateOf(family,preset.template,l))||defaultConventionTemplate(family,a,l);
 const keys=[...new Set([...codeStyleKeys(a),...(preset?.subsets||[])])];
 return{family,template:tpl.key,base:tpl.content,subsets:keys.map(k=>convSubsetOf(k,l)).filter(Boolean).map(s=>({id:id('conv'),name:s.name,content:s.content,source:'builtin:'+s.key}))};
}
export function conventionsMarkdown(c){if(!c)return'';const parts=[];if(c.base?.trim())parts.push(c.base.trim());for(const s of c.subsets||[])if(s.content?.trim())parts.push(`## ${s.name||'Subset'}\n${s.content.trim()}`);return parts.join('\n\n');}
export function convHeader(){return t('prompt.convHeader');}
export function agentSystemPrompt(a){const g=conventionsMarkdown(a?.conventions),base=String(a?.prompt||'').trim();return(g?`${base}\n\n${convHeader()}\n\n${g}`:base).slice(0,99000);}
export function conventionLabel(a){
 const c=a?.conventions||defaultConventions(a);if(!c)return'';
 const lib=c.template?.startsWith('lib:')?state.conventionLibrary.templates.find(tpl=>'lib:'+tpl.id===c.template):null,tpl=lib||convTemplateOf(c.family,c.template),n=(c.subsets||[]).length;
 const edited=lib?lib.content!==c.base:!convTemplateMatches(c.family,c.template,c.base);
 return(tpl?tpl.name+(edited?t('conv.edited'):''):(c.base?.trim()?t('conv.custom'):t('conv.noGuide')))+(n?` + ${n} subset${n>1?'s':''}`:'');
}
export function conventionsPaneHTML(a){
 const fams=convFamilies(),c=a.conventions||defaultConventions(a),fam=fams[c.family]?c.family:conventionFamilyOf(a);
 return`<div class="editor-pane hidden" data-pane="advanced"><div class="conv-head"><div><div class="eyebrow">${E(t('conv.heading'))}</div><p class="hint">${E(t('conv.desc'))}</p></div><span class="tag accent" id="convFamilyLabel">${E((fams[fam]?.label||'').toUpperCase())}</span></div><input type="hidden" id="convFamily" name="convFamily" value="${fam}"><input type="hidden" id="convTemplate" name="convTemplate" value="${E(c.template||'')}"><div class="field conv-tpl-field"><label for="convTemplateSelect">${E(t('conv.baseTemplate'))}</label><div class="conv-tpl-row"><select id="convTemplateSelect" aria-describedby="convTplSummary"></select><button type="button" class="icon-button small" id="convLibDel" data-action="conv-lib-del-template" data-id="" hidden title="${E(t('conv.delFromLibTip'))}" aria-label="${E(t('conv.delFromLibAria'))}">${icon('trash')}</button></div><span class="hint" id="convTplSummary"></span></div><div class="conv-undo" id="convUndo" hidden>${icon('check')}<span id="convUndoText">${E(t('conv.applied'))}</span><button type="button" class="link-button" data-action="conv-undo">${E(t('conv.undoUpper'))}</button></div><div class="field"><label for="convBase">${E(t('conv.baseGuide'))}</label><textarea id="convBase" name="convBase" class="code conv-base" maxlength="20000" spellcheck="false">${E(c.base||'')}</textarea></div><div class="conv-save"><input id="convTplName" maxlength="60" placeholder="${E(t('conv.tplNamePlaceholder'))}" aria-label="${E(t('conv.tplNameAria'))}"><button type="button" class="btn ghost sm" data-action="conv-save-template">${icon('upload')}${E(t('conv.saveTemplateBtn'))}</button></div><div class="conv-sub-head"><div><div class="eyebrow">${E(t('conv.subsetsHeading'))}</div><span class="hint">${E(t('conv.subsetsDesc'))}</span></div><button type="button" class="btn ghost sm" data-action="conv-add-toggle" id="convAddBtn" aria-expanded="false">${icon('search')}${E(t('conv.addSubsetBtn'))}</button></div><div class="conv-picker" id="convPicker" hidden></div><div class="conv-subsets" id="convSubsets">${(c.subsets||[]).map(convSubsetHTML).join('')}</div><details class="conv-preview"><summary>${E(t('conv.previewHeading'))} <span id="convCount"></span></summary><div class="conv-md" id="convPreview"></div></details></div>`;
}
// Template dropdown: only the agent's own type (3-5 options) plus same-type templates from the library.
export function convTemplateContent(fam,key,l=lang()){if(!key)return undefined;if(key.startsWith('lib:'))return state.conventionLibrary.templates.find(tpl=>'lib:'+tpl.id===key)?.content;return convTemplateOf(fam,key,l)?.content;}
export function convTemplateSummary(fam,key){if(key?.startsWith('lib:')){const tpl=state.conventionLibrary.templates.find(x=>'lib:'+x.id===key);return tpl?t('conv.fromLibrary',{date:new Date(tpl.createdAt).toLocaleDateString(lang())}):'';}return convTemplateOf(fam,key)?.summary||'';}
export function refreshConvTemplates(){
 const sel=$('#convTemplateSelect');if(!sel)return;
 const fams=convFamilies(),fam=$('#convFamily')?.value||'general',key=$('#convTemplate')?.value||'',base=$('#convBase')?.value??'',f=fams[fam]||fams.general,lib=state.conventionLibrary.templates.filter(tpl=>tpl.family===fam);
 const content=convTemplateContent(fam,key),edited=content===undefined||(key.startsWith('lib:')?content!==base:!convTemplateMatches(fam,key,base));
 sel.innerHTML=`${edited?`<option value="__custom" selected>${E(base.trim()?t('conv.customEdited'):t('conv.noBaseGuide'))}</option>`:''}<optgroup label="${E(f.label)}">${f.templates.map(tpl=>`<option value="${tpl.key}" ${!edited&&tpl.key===key?'selected':''}>${E(tpl.name)}</option>`).join('')}</optgroup>${lib.length?`<optgroup label="${E(t('conv.myLibrary'))}">${lib.map(tpl=>`<option value="lib:${E(tpl.id)}" ${!edited&&'lib:'+tpl.id===key?'selected':''}>${E(tpl.name)}</option>`).join('')}</optgroup>`:''}`;
 const sum=$('#convTplSummary');if(sum)sum.textContent=edited?(content!==undefined?t('conv.basedOnEdited',{name:sel.querySelector(`option[value="${CSS.escape(key)}"]`)?.textContent||''}):t('conv.writtenByYou')):convTemplateSummary(fam,key);
 const del=$('#convLibDel');if(del){const libSel=!edited&&key.startsWith('lib:');del.hidden=!libSel;del.dataset.id=libSel?key.slice(4):'';}
 const lbl=$('#convFamilyLabel');if(lbl)lbl.textContent=(f.label||'').toUpperCase();
}
export function convApplyValue(value){
 const base=$('#convBase');if(!base||!value||value==='__custom')return;const fam=$('#convFamily')?.value||'general',content=convTemplateContent(fam,value);if(content===undefined)return;
 if(ui.draft)ui.draft.convUndo={base:base.value,template:$('#convTemplate').value};
 base.value=content;$('#convTemplate').value=value;refreshConvTemplates();
 const u=$('#convUndo');if(u){u.hidden=false;$('#convUndoText').textContent=t('conv.appliedNamed',{name:$('#convTemplateSelect').selectedOptions[0]?.textContent||''});}updateConvPreview();
}
// The guide follows the agent's type: when role/specialty change, the family is re-derived (an untouched catalog text is swapped).
export function syncConvFamily(){
 const famEl=$('#convFamily'),base=$('#convBase');if(!famEl||!base)return;
 const who={role:$('#agentRole')?.value,specialty:$('#agentSpecialty')?.value||'',icon:$('#agentIcon')?.value||'',name:$('#agentName')?.value||''},nf=conventionFamilyOf(who);if(nf===famEl.value)return;
 const untouched=!base.value.trim()||['en','pt-BR'].some(l=>(convFamilies(l)[famEl.value]?.templates||[]).some(tpl=>tpl.content===base.value));famEl.value=nf;
 if(untouched){const tpl=defaultConventionTemplate(nf,who);base.value=tpl.content;$('#convTemplate').value=tpl.key;}
 refreshConvTemplates();refreshConvPicker();updateConvPreview();
}
export function convSubsetIcon(src){if(String(src).startsWith('builtin:'))return convSubsetOf(src.slice(8))?.icon||'layers';return String(src).startsWith('lib:')?'star':'edit';}
export function convSubsetHTML(s){return`<div class="conv-subset"><input type="hidden" name="convSubId" value="${E(s.id||id('conv'))}"><input type="hidden" name="convSubSource" value="${E(s.source||'custom')}"><div class="conv-subset-head"><span class="conv-subset-icon">${icon(convSubsetIcon(s.source||'custom'))}</span><input name="convSubName" value="${E(s.name||'')}" maxlength="60" placeholder="${E(t('conv.subsetNamePlaceholder'))}" aria-label="${E(t('conv.subsetNamePlaceholder'))}"><button type="button" class="icon-button small" data-action="conv-sub-save" title="${E(t('conv.subsetSaveTip'))}" aria-label="${E(t('conv.subsetSaveAria'))}">${icon('upload')}</button><button type="button" class="icon-button small" data-action="conv-sub-remove" title="${E(t('conv.subsetRemoveAria'))}" aria-label="${E(t('conv.subsetRemoveAria'))}">${icon('trash')}</button></div><textarea name="convSubContent" class="code conv-sub-content" maxlength="8000" spellcheck="false" placeholder="${E(t('conv.subsetContentPlaceholder'))}">${E(s.content||'')}</textarea></div>`;}
/* Subset search menu: search by theme (groups with icons), keyboard navigation, library and blank subset. */
export let convTheme='',convCursor=0,convFlat=[];
export function setConvTheme(v){convTheme=v;}
export function setConvCursor(v){convCursor=v;}
export const convNorm=txt=>String(txt||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
export function convPickerHTML(){
 const lib=state.conventionLibrary.subsets.length,groups=convGroups();
 return`<div class="conv-search"><span class="conv-search-field">${icon('search')}<input id="convSearch" type="search" autocomplete="off" spellcheck="false" placeholder="${E(t('conv.searchPlaceholder'))}" aria-label="${E(t('conv.searchAria'))}" aria-controls="convResults"></span><div class="conv-themes" role="group" aria-label="${E(t('conv.themesAria'))}">${groups.map(g=>`<button type="button" class="conv-theme" data-action="conv-theme" data-group="${g.key}" aria-pressed="false">${icon(g.icon)}${E(g.label)}</button>`).join('')}${lib?`<button type="button" class="conv-theme" data-action="conv-theme" data-group="lib" aria-pressed="false">${icon('star')}${E(t('conv.myLibrary'))}</button>`:''}</div><div class="conv-results" id="convResults" role="listbox" aria-label="Subsets"></div></div>`;
}
export function convSearchSections(){
 const fams=convFamilies(),groups=convGroups(),subsets=convSubsets(),fam=$('#convFamily')?.value||'general',suggest=fams[fam]?.suggest||[],q=convNorm($('#convSearch')?.value||'').trim(),words=q.split(/\s+/).filter(Boolean);
 const groupLabel=k=>groups.find(g=>g.key===k)?.label||'';
 const match=(s,g)=>{if(convTheme&&g!==convTheme)return false;if(!words.length)return true;const hay=convNorm(`${s.name} ${s.desc||''} ${s.tags||''} ${groupLabel(g)}`);return words.every(w=>hay.includes(w));};
 const sections=[];
 if(!words.length&&!convTheme&&suggest.length)sections.push({key:'suggest',label:t('conv.suggested'),icon:'sparkle',items:suggest.map(k=>convSubsetOf(k)).filter(Boolean).map(s=>({s,src:'builtin:'+s.key}))});
 for(const g of groups){const items=subsets.filter(s=>s.group===g.key&&match(s,g.key)).map(s=>({s,src:'builtin:'+s.key}));if(items.length)sections.push({key:g.key,label:g.label,icon:g.icon,items});}
 const lib=state.conventionLibrary.subsets.filter(s=>match({name:s.name,desc:s.content.slice(0,400),tags:'my library minha biblioteca'},'lib'));
 if(lib.length)sections.push({key:'lib',label:t('conv.myLibrary'),icon:'star',items:lib.map(s=>({s:{...s,icon:'star',desc:s.content.replace(/\s+/g,' ').slice(0,90)},src:'lib:'+s.id,lib:true}))});
 return sections;
}
export function renderConvResults(){
 const box=$('#convResults');if(!box)return;const sections=convSearchSections(),used=new Set($$('#convSubsets [name=convSubSource]').map(i=>i.value)),flat=[];
 const row=it=>{const u=used.has(it.src),idx=u?-1:flat.push(it.src)-1;return`<div class="conv-row ${u?'used':''}" ${u?'':`data-ci="${idx}"`}><button type="button" data-action="conv-add-subset" data-src="${E(it.src)}" ${u?'disabled':''} role="option"><span class="conv-row-icon">${icon(it.s.icon||'layers')}</span><span class="conv-row-text"><strong>${E(it.s.name)}</strong><small>${E(u?t('conv.alreadyAdded'):it.s.desc||'')}</small></span>${icon(u?'check':'plus')}</button>${it.lib?`<button type="button" class="conv-row-del" data-action="conv-lib-del-subset" data-id="${E(it.s.id)}" title="${E(t('conv.delFromLibTip'))}" aria-label="${E(t('conv.delSubsetAria',{name:it.s.name}))}">${icon('trash')}</button>`:''}</div>`;};
 box.innerHTML=sections.map(sec=>`<div class="conv-rgroup"><div class="conv-rhead">${icon(sec.icon)}<span>${E(sec.label)}</span><em>${pad(sec.items.length)}</em></div>${sec.items.map(row).join('')}</div>`).join('')+(sections.length?'':`<p class="hint conv-empty">${E(t('conv.noSubsetsFound'))}</p>`)+`<div class="conv-rgroup"><div class="conv-row" data-ci="${flat.push('custom')-1}"><button type="button" data-action="conv-add-subset" data-src="custom" role="option"><span class="conv-row-icon">${icon('edit')}</span><span class="conv-row-text"><strong>${E(t('conv.blankSubsetTitle'))}</strong><small>${E(t('conv.blankSubsetDesc'))}</small></span>${icon('plus')}</button></div></div>`;
 convFlat=flat;convCursor=Math.max(0,Math.min(convCursor,flat.length-1));markConvCursor();
 $$('.conv-theme').forEach(b=>{const on=b.dataset.group===convTheme;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
}
export function markConvCursor(){$$('#convResults .conv-row').forEach(r=>r.classList.toggle('active',Number(r.dataset.ci)===convCursor&&r.dataset.ci!==undefined));$('#convResults .conv-row.active')?.scrollIntoView({block:'nearest'});}
export function toggleConvPicker(force){
 const pk=$('#convPicker'),btn=$('#convAddBtn');if(!pk)return;const open=force??pk.hidden;pk.hidden=!open;btn?.setAttribute('aria-expanded',String(open));
 if(open){convTheme='';convCursor=0;pk.innerHTML=convPickerHTML();renderConvResults();$('#convSearch')?.focus({preventScroll:true});pk.scrollIntoView({block:'nearest',behavior:reducedMotionOn()?'auto':'smooth'});}
}
export function refreshConvPicker(){const p=$('#convPicker');if(p&&!p.hidden)renderConvResults();}
export function convSaveTemplate(){
 const content=($('#convBase')?.value||'').trim(),lib=state.conventionLibrary.templates;if(!content)return toast(t('conv.errEmptyBase'),'error');if(lib.length>=60)return toast(t('conv.errTplLimit'),'error');
 const tpl={id:id('ctpl'),name:(($('#convTplName').value||'').trim()||t('conv.defaultTplName',{name:($('#agentName')?.value||'').trim().toUpperCase()||t('common.agentUpper')})).slice(0,60),family:$('#convFamily')?.value||'general',content:content.slice(0,20000),createdAt:nowISO()};
 lib.push(tpl);$('#convBase').value=content;$('#convTemplate').value='lib:'+tpl.id;$('#convTplName').value='';save();refreshConvTemplates();toast(t('conv.tplSaved',{name:tpl.name}));
}
export function convAddSubset(src){
 const box=$('#convSubsets');if(!box)return;if(box.querySelectorAll('.conv-subset').length>=20)return toast(t('conv.errSubsetLimit'),'error');let s;
 if(src.startsWith('builtin:')){const b=convSubsetOf(src.slice(8));if(!b)return;s={name:b.name,content:b.content,source:src};}
 else if(src.startsWith('lib:')){const l=state.conventionLibrary.subsets.find(x=>x.id===src.slice(4));if(!l)return;s={name:l.name,content:l.content,source:src};}
 else s={name:'',content:'',source:'custom'};
 box.insertAdjacentHTML('beforeend',convSubsetHTML({...s,id:id('conv')}));const el=box.lastElementChild;el.classList.add('fresh');toggleConvPicker(false);
 (src==='custom'?el.querySelector('[name=convSubName]'):el.querySelector('textarea')).focus();el.scrollIntoView({block:'nearest'});updateConvPreview();
}
export function convSaveSubset(control){
 const block=control.closest('.conv-subset'),lib=state.conventionLibrary.subsets;if(!block)return;
 const name=block.querySelector('[name=convSubName]').value.trim(),content=block.querySelector('[name=convSubContent]').value.trim();
 if(!content)return toast(t('conv.errEmptySubset'),'error');if(lib.length>=60)return toast(t('conv.errSubLibLimit'),'error');
 const s={id:id('csub'),name:(name||'Subset').slice(0,60),content:content.slice(0,8000),createdAt:nowISO()};lib.push(s);block.querySelector('[name=convSubSource]').value='lib:'+s.id;block.querySelector('.conv-subset-icon').innerHTML=icon('star');save();refreshConvPicker();toast(t('conv.subSaved',{name:s.name}));
}
export function convDeleteLibrary(kind,itemId){
 const lib=state.conventionLibrary,list=kind==='template'?lib.templates:lib.subsets,item=list.find(x=>x.id===itemId);if(!item)return;
 if(kind==='template')lib.templates=list.filter(x=>x.id!==itemId);else lib.subsets=list.filter(x=>x.id!==itemId);
 save();refreshConvTemplates();refreshConvPicker();toast(t('conv.libDeleted',{name:item.name}));
}
export function convFormGuide(){const f=$('#agentForm');if(!f)return'';const d=new FormData(f),contents=d.getAll('convSubContent');return conventionsMarkdown({base:String(d.get('convBase')||''),subsets:d.getAll('convSubName').map((n,i)=>({name:String(n).trim()||'Subset',content:String(contents[i]||'')}))});}
export let convPreviewTimer=null;
export function updateConvPreview(){clearTimeout(convPreviewTimer);convPreviewTimer=setTimeout(()=>{const g=convFormGuide(),box=$('#convPreview'),c=$('#convCount');if(box)box.innerHTML=g?renderMarkdown(g):`<p class="hint">${E(t('conv.previewEmpty'))}</p>`;if(c)c.textContent=t('conv.chars',{count:g.length.toLocaleString(lang())});},120);}
export function convUndo(){const u=ui.draft?.convUndo;if(!u)return;$('#convBase').value=u.base;$('#convTemplate').value=u.template;ui.draft.convUndo=null;$('#convUndo').hidden=true;refreshConvTemplates();updateConvPreview();}
