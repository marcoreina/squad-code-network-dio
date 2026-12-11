import { $, $$, E, id, nowISO, pad, renderMarkdown, toast } from './dom.js';
import { agentIcon, icon } from './icons.js';
import { reducedMotionOn } from './squads.js';
import { save, state, ui } from './state.js';

/* Agent studio: all tabs are part of the same form, só changing tabs preserves input. */
/* Conventions & best practices (AVANÇADO tab). Catalog lives in conventions.js; an agent's guide = base + subsets,
   appended to its instructions on every run (agentSystemPrompt). */
export function conventionFamilyOf(a){
 const r=a?.role,t=`${a?.specialty||''} ${a?.icon||''}`.toLowerCase();
 if(r==='commander')return'commander';if(r==='architect')return'adr';if(r==='po')return'prd';if(r==='pm')return'pm';
 if(['backend','dba'].includes(r)){const sp=String(a?.specialty||'').trim().toLowerCase(),src=sp||String(a?.icon||'');if(/supabase/.test(src))return'supabase';if(/firebase|firestore/.test(src))return'firebase';}
 if(['node','java','dotnet','react','angular'].includes(r))return r;
 if(r==='backend'){if(/node/.test(t))return'node';if(/python|fastapi|django/.test(t))return'python';if(/\bgo\b|golang/.test(t))return'go';if(/php|laravel|symfony/.test(t))return'php';if(/java|spring/.test(t))return'java';if(/c#|\.net|csharp|dotnet/.test(t))return'dotnet';return'backend';}
 if(r==='frontend'){if(/vue|nuxt/.test(t))return'vue';if(/next/.test(t))return'next';if(/react/.test(t))return'react';if(/angular/.test(t))return'angular';if(/html|vanilla|\bjs\b/.test(t))return'vanilla';return'frontend';}
 return({dba:'dba',devops:'devops',qa:'qa',mobile:'mobile',security:'security',data:'data',designer:'design',docs:'docs'})[r]||'general';
}
// Coding style of an agent: the style-* subsets of its stack (CONV_STYLE_SUGGEST by family, refined by the specialty).
export function codeStyleKeys(a){
 const fam=conventionFamilyOf(a),t=`${a?.specialty||''} ${a?.icon||''}`.toLowerCase();
 if(fam==='mobile')return /flutter|dart/.test(t)?['style-dart']:/react/.test(t)?['style-ts']:/swift|ios/.test(t)?['style-swift']:/kotlin|android/.test(t)?['style-kotlin']:[];
 if(fam==='dba')return /mongo/.test(t)?['style-js']:/redis/.test(t)?[]:['style-sql'];
 if(fam==='devops')return /terraform|iac/.test(t)?['style-hcl','style-shell']:/docker|kubernetes|ci\/cd|\bgit\b/.test(t)?['style-yaml','style-shell']:['style-shell'];
 if(fam==='qa'&&/acessib|a11y|\beye\b/.test(t))return[];
 if(fam==='data')return /kafka|stream/.test(t)?[]:/analytics|\bbi\b/.test(t)?['style-sql']:['style-sql','style-python'];
 return[...(CONV_STYLE_SUGGEST[fam]||[])];
}
export function convTemplateOf(family,key){return CONVENTION_FAMILIES[family]?.templates.find(t=>t.key===key);}
export function convSubsetOf(key){return CONVENTION_SUBSETS.find(s=>s.key===key);}
export function defaultConventionTemplate(family,a){const fam=CONVENTION_FAMILIES[family]||CONVENTION_FAMILIES.general,t=`${a?.specialty||''} ${a?.icon||''} ${a?.name||''}`;return fam.templates.find(x=>x.hint&&x.hint.test(t))||fam.templates[0];}
export function defaultConventions(a,preset){
 const family=conventionFamilyOf(a),tpl=(preset?.template&&convTemplateOf(family,preset.template))||defaultConventionTemplate(family,a);
 const keys=[...new Set([...codeStyleKeys(a),...(preset?.subsets||[])])];
 return{family,template:tpl.key,base:tpl.content,subsets:keys.map(convSubsetOf).filter(Boolean).map(s=>({id:id('conv'),name:s.name,content:s.content,source:'builtin:'+s.key}))};
}
export function conventionsMarkdown(c){if(!c)return'';const parts=[];if(c.base?.trim())parts.push(c.base.trim());for(const s of c.subsets||[])if(s.content?.trim())parts.push(`## ${s.name||'Subset'}\n${s.content.trim()}`);return parts.join('\n\n');}
export const CONV_HEADER='# Convenções e boas práticas (obrigatório)\nSiga este guia em todo código, nome, estrutura, teste e entrega desta etapa. Se o repositório já tiver um padrão diferente, siga o padrão do repositório e registre a divergência na entrega.';
export function agentSystemPrompt(a){const g=conventionsMarkdown(a?.conventions),base=String(a?.prompt||'').trim();return(g?`${base}\n\n${CONV_HEADER}\n\n${g}`:base).slice(0,99000);}
export function conventionLabel(a){
 const c=a?.conventions||defaultConventions(a);if(!c)return'';
 const lib=c.template?.startsWith('lib:')?state.conventionLibrary.templates.find(t=>'lib:'+t.id===c.template):null,t=lib||convTemplateOf(c.family,c.template),n=(c.subsets||[]).length;
 return(t?t.name+(t.content!==c.base?' (editado)':''):(c.base?.trim()?'Personalizado':'Sem guia'))+(n?` + ${n} subset${n>1?'s':''}`:'');
}
export function conventionsPaneHTML(a){
 const c=a.conventions||defaultConventions(a),fam=CONVENTION_FAMILIES[c.family]?c.family:conventionFamilyOf(a);
 return`<div class="editor-pane hidden" data-pane="advanced"><div class="conv-head"><div><div class="eyebrow">DIRETRIZES DO AGENTE</div><p class="hint">Convenções e boas práticas em Markdown que o agente segue sempre que é executado: nomenclatura, formatação, padrões de projeto, testes e entregas. São anexadas às instruções enviadas ao Claude Code em toda etapa.</p></div><span class="tag accent" id="convFamilyLabel">${E((CONVENTION_FAMILIES[fam]?.label||'').toUpperCase())}</span></div><input type="hidden" id="convFamily" name="convFamily" value="${fam}"><input type="hidden" id="convTemplate" name="convTemplate" value="${E(c.template||'')}"><div class="field conv-tpl-field"><label for="convTemplateSelect">TEMPLATE BASE</label><div class="conv-tpl-row"><select id="convTemplateSelect" aria-describedby="convTplSummary"></select><button type="button" class="icon-button small" id="convLibDel" data-action="conv-lib-del-template" data-id="" hidden title="Excluir da biblioteca" aria-label="Excluir template da biblioteca">${icon('trash')}</button></div><span class="hint" id="convTplSummary"></span></div><div class="conv-undo" id="convUndo" hidden>${icon('check')}<span id="convUndoText">Template aplicado.</span><button type="button" class="link-button" data-action="conv-undo">DESFAZER</button></div><div class="field"><label for="convBase">GUIA BASE (MARKDOWN)</label><textarea id="convBase" name="convBase" class="code conv-base" maxlength="20000" spellcheck="false">${E(c.base||'')}</textarea></div><div class="conv-save"><input id="convTplName" maxlength="60" placeholder="Nome do template na biblioteca" aria-label="Nome do template"><button type="button" class="btn ghost sm" data-action="conv-save-template">${icon('upload')}Salvar como template</button></div><div class="conv-sub-head"><div><div class="eyebrow">SUBSETS</div><span class="hint">Blocos de regras extras anexados depois do guia base. Cada bloco pode ser editado, salvo na biblioteca ou removido.</span></div><button type="button" class="btn ghost sm" data-action="conv-add-toggle" id="convAddBtn" aria-expanded="false">${icon('search')}Adicionar subset</button></div><div class="conv-picker" id="convPicker" hidden></div><div class="conv-subsets" id="convSubsets">${(c.subsets||[]).map(convSubsetHTML).join('')}</div><details class="conv-preview"><summary>PRÉ-VISUALIZAÇÃO FINAL <span id="convCount"></span></summary><div class="conv-md" id="convPreview"></div></details></div>`;
}
// Template dropdown: only the agent's own type (3-5 options) plus same-type templates from the library.
export function convTemplateContent(fam,key){if(!key)return undefined;if(key.startsWith('lib:'))return state.conventionLibrary.templates.find(t=>'lib:'+t.id===key)?.content;return convTemplateOf(fam,key)?.content;}
export function convTemplateSummary(fam,key){if(key?.startsWith('lib:')){const t=state.conventionLibrary.templates.find(x=>'lib:'+x.id===key);return t?`Da sua biblioteca · salvo em ${new Date(t.createdAt).toLocaleDateString('pt-BR')}`:'';}return convTemplateOf(fam,key)?.summary||'';}
export function refreshConvTemplates(){
 const sel=$('#convTemplateSelect');if(!sel)return;
 const fam=$('#convFamily')?.value||'general',key=$('#convTemplate')?.value||'',base=$('#convBase')?.value??'',f=CONVENTION_FAMILIES[fam]||CONVENTION_FAMILIES.general,lib=state.conventionLibrary.templates.filter(t=>t.family===fam);
 const content=convTemplateContent(fam,key),edited=content===undefined||content!==base;
 sel.innerHTML=`${edited?`<option value="__custom" selected>${base.trim()?'Personalizado (editado)':'Sem guia base'}</option>`:''}<optgroup label="${E(f.label)}">${f.templates.map(t=>`<option value="${t.key}" ${!edited&&t.key===key?'selected':''}>${E(t.name)}</option>`).join('')}</optgroup>${lib.length?`<optgroup label="Minha biblioteca">${lib.map(t=>`<option value="lib:${E(t.id)}" ${!edited&&'lib:'+t.id===key?'selected':''}>${E(t.name)}</option>`).join('')}</optgroup>`:''}`;
 const sum=$('#convTplSummary');if(sum)sum.textContent=edited?(content!==undefined?`Baseado em "${sel.querySelector(`option[value="${CSS.escape(key)}"]`)?.textContent||''}" com alterações suas.`:'Guia escrito por você.'):convTemplateSummary(fam,key);
 const del=$('#convLibDel');if(del){const libSel=!edited&&key.startsWith('lib:');del.hidden=!libSel;del.dataset.id=libSel?key.slice(4):'';}
 const lbl=$('#convFamilyLabel');if(lbl)lbl.textContent=(f.label||'').toUpperCase();
}
export function convApplyValue(value){
 const base=$('#convBase');if(!base||!value||value==='__custom')return;const fam=$('#convFamily')?.value||'general',content=convTemplateContent(fam,value);if(content===undefined)return;
 if(ui.draft)ui.draft.convUndo={base:base.value,template:$('#convTemplate').value};
 base.value=content;$('#convTemplate').value=value;refreshConvTemplates();
 const u=$('#convUndo');if(u){u.hidden=false;$('#convUndoText').textContent=`Template "${$('#convTemplateSelect').selectedOptions[0]?.textContent||''}" aplicado ao guia base.`;}updateConvPreview();
}
// The guide follows the agent's type: when role/specialty change, the family is re-derived (an untouched catalog text is swapped).
export function syncConvFamily(){
 const famEl=$('#convFamily'),base=$('#convBase');if(!famEl||!base)return;
 const who={role:$('#agentRole')?.value,specialty:$('#agentSpecialty')?.value||'',icon:$('#agentIcon')?.value||'',name:$('#agentName')?.value||''},nf=conventionFamilyOf(who);if(nf===famEl.value)return;
 const untouched=!base.value.trim()||(CONVENTION_FAMILIES[famEl.value]?.templates||[]).some(t=>t.content===base.value);famEl.value=nf;
 if(untouched){const t=defaultConventionTemplate(nf,who);base.value=t.content;$('#convTemplate').value=t.key;}
 refreshConvTemplates();refreshConvPicker();updateConvPreview();
}
export function convSubsetIcon(src){if(String(src).startsWith('builtin:'))return convSubsetOf(src.slice(8))?.icon||'layers';return String(src).startsWith('lib:')?'star':'edit';}
export function convSubsetHTML(s){return`<div class="conv-subset"><input type="hidden" name="convSubId" value="${E(s.id||id('conv'))}"><input type="hidden" name="convSubSource" value="${E(s.source||'custom')}"><div class="conv-subset-head"><span class="conv-subset-icon">${icon(convSubsetIcon(s.source||'custom'))}</span><input name="convSubName" value="${E(s.name||'')}" maxlength="60" placeholder="Nome do subset" aria-label="Nome do subset"><button type="button" class="icon-button small" data-action="conv-sub-save" title="Salvar na biblioteca" aria-label="Salvar subset na biblioteca">${icon('upload')}</button><button type="button" class="icon-button small" data-action="conv-sub-remove" title="Remover subset" aria-label="Remover subset">${icon('trash')}</button></div><textarea name="convSubContent" class="code conv-sub-content" maxlength="8000" spellcheck="false" placeholder="- Regra 1&#10;- Regra 2">${E(s.content||'')}</textarea></div>`;}
/* Subset search menu: search by theme (groups with icons), keyboard navigation, library and blank subset. */
export let convTheme='',convCursor=0,convFlat=[];
export function setConvTheme(v){convTheme=v;}
export function setConvCursor(v){convCursor=v;}
export const convNorm=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
export function convPickerHTML(){
 const lib=state.conventionLibrary.subsets.length;
 return`<div class="conv-search"><span class="conv-search-field">${icon('search')}<input id="convSearch" type="search" autocomplete="off" spellcheck="false" placeholder="Pesquise por tema: testes, segurança, git, acessibilidade..." aria-label="Pesquisar subsets por tema" aria-controls="convResults"></span><div class="conv-themes" role="group" aria-label="Temas">${CONVENTION_GROUPS.map(g=>`<button type="button" class="conv-theme" data-action="conv-theme" data-group="${g.key}" aria-pressed="false">${icon(g.icon)}${E(g.label)}</button>`).join('')}${lib?`<button type="button" class="conv-theme" data-action="conv-theme" data-group="lib" aria-pressed="false">${icon('star')}Minha biblioteca</button>`:''}</div><div class="conv-results" id="convResults" role="listbox" aria-label="Subsets"></div></div>`;
}
export function convSearchSections(){
 const fam=$('#convFamily')?.value||'general',suggest=CONVENTION_FAMILIES[fam]?.suggest||[],q=convNorm($('#convSearch')?.value||'').trim(),words=q.split(/\s+/).filter(Boolean);
 const groupLabel=k=>CONVENTION_GROUPS.find(g=>g.key===k)?.label||'';
 const match=(s,g)=>{if(convTheme&&g!==convTheme)return false;if(!words.length)return true;const hay=convNorm(`${s.name} ${s.desc||''} ${s.tags||''} ${groupLabel(g)}`);return words.every(w=>hay.includes(w));};
 const sections=[];
 if(!words.length&&!convTheme&&suggest.length)sections.push({key:'suggest',label:'Sugeridos para este agente',icon:'sparkle',items:suggest.map(convSubsetOf).filter(Boolean).map(s=>({s,src:'builtin:'+s.key}))});
 for(const g of CONVENTION_GROUPS){const items=CONVENTION_SUBSETS.filter(s=>s.group===g.key&&match(s,g.key)).map(s=>({s,src:'builtin:'+s.key}));if(items.length)sections.push({key:g.key,label:g.label,icon:g.icon,items});}
 const lib=state.conventionLibrary.subsets.filter(s=>match({name:s.name,desc:s.content.slice(0,400),tags:'minha biblioteca'},'lib'));
 if(lib.length)sections.push({key:'lib',label:'Minha biblioteca',icon:'star',items:lib.map(s=>({s:{...s,icon:'star',desc:s.content.replace(/\s+/g,' ').slice(0,90)},src:'lib:'+s.id,lib:true}))});
 return sections;
}
export function renderConvResults(){
 const box=$('#convResults');if(!box)return;const sections=convSearchSections(),used=new Set($$('#convSubsets [name=convSubSource]').map(i=>i.value)),flat=[];
 const row=it=>{const u=used.has(it.src),idx=u?-1:flat.push(it.src)-1;return`<div class="conv-row ${u?'used':''}" ${u?'':`data-ci="${idx}"`}><button type="button" data-action="conv-add-subset" data-src="${E(it.src)}" ${u?'disabled':''} role="option"><span class="conv-row-icon">${icon(it.s.icon||'layers')}</span><span class="conv-row-text"><strong>${E(it.s.name)}</strong><small>${E(u?'Já adicionado a este agente':it.s.desc||'')}</small></span>${icon(u?'check':'plus')}</button>${it.lib?`<button type="button" class="conv-row-del" data-action="conv-lib-del-subset" data-id="${E(it.s.id)}" title="Excluir da biblioteca" aria-label="Excluir ${E(it.s.name)} da biblioteca">${icon('trash')}</button>`:''}</div>`;};
 box.innerHTML=sections.map(sec=>`<div class="conv-rgroup"><div class="conv-rhead">${icon(sec.icon)}<span>${E(sec.label)}</span><em>${pad(sec.items.length)}</em></div>${sec.items.map(row).join('')}</div>`).join('')+(sections.length?'':'<p class="hint conv-empty">Nenhum subset encontrado para esse tema.</p>')+`<div class="conv-rgroup"><div class="conv-row" data-ci="${flat.push('custom')-1}"><button type="button" data-action="conv-add-subset" data-src="custom" role="option"><span class="conv-row-icon">${icon('edit')}</span><span class="conv-row-text"><strong>Subset em branco</strong><small>Escreva suas próprias regras.</small></span>${icon('plus')}</button></div></div>`;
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
 const content=($('#convBase')?.value||'').trim(),lib=state.conventionLibrary.templates;if(!content)return toast('O guia base está vazio.','error');if(lib.length>=60)return toast('Limite de 60 templates na biblioteca.','error');
 const t={id:id('ctpl'),name:(($('#convTplName').value||'').trim()||`Guia de ${($('#agentName')?.value||'agente').trim().toUpperCase()||'AGENTE'}`).slice(0,60),family:$('#convFamily')?.value||'general',content:content.slice(0,20000),createdAt:nowISO()};
 lib.push(t);$('#convBase').value=content;$('#convTemplate').value='lib:'+t.id;$('#convTplName').value='';save();refreshConvTemplates();toast(`Template "${t.name}" salvo na biblioteca.`);
}
export function convAddSubset(src){
 const box=$('#convSubsets');if(!box)return;if(box.querySelectorAll('.conv-subset').length>=20)return toast('Limite de 20 subsets por agente.','error');let s;
 if(src.startsWith('builtin:')){const b=convSubsetOf(src.slice(8));if(!b)return;s={name:b.name,content:b.content,source:src};}
 else if(src.startsWith('lib:')){const l=state.conventionLibrary.subsets.find(x=>x.id===src.slice(4));if(!l)return;s={name:l.name,content:l.content,source:src};}
 else s={name:'',content:'',source:'custom'};
 box.insertAdjacentHTML('beforeend',convSubsetHTML({...s,id:id('conv')}));const el=box.lastElementChild;el.classList.add('fresh');toggleConvPicker(false);
 (src==='custom'?el.querySelector('[name=convSubName]'):el.querySelector('textarea')).focus();el.scrollIntoView({block:'nearest'});updateConvPreview();
}
export function convSaveSubset(control){
 const block=control.closest('.conv-subset'),lib=state.conventionLibrary.subsets;if(!block)return;
 const name=block.querySelector('[name=convSubName]').value.trim(),content=block.querySelector('[name=convSubContent]').value.trim();
 if(!content)return toast('O subset está vazio.','error');if(lib.length>=60)return toast('Limite de 60 subsets na biblioteca.','error');
 const s={id:id('csub'),name:(name||'Subset').slice(0,60),content:content.slice(0,8000),createdAt:nowISO()};lib.push(s);block.querySelector('[name=convSubSource]').value='lib:'+s.id;block.querySelector('.conv-subset-icon').innerHTML=icon('star');save();refreshConvPicker();toast(`Subset "${s.name}" salvo na biblioteca.`);
}
export function convDeleteLibrary(kind,itemId){
 const lib=state.conventionLibrary,list=kind==='template'?lib.templates:lib.subsets,item=list.find(x=>x.id===itemId);if(!item)return;
 if(kind==='template')lib.templates=list.filter(x=>x.id!==itemId);else lib.subsets=list.filter(x=>x.id!==itemId);
 save();refreshConvTemplates();refreshConvPicker();toast(`"${item.name}" excluído da biblioteca. Os agentes que já usam esse texto não mudam.`);
}
export function convFormGuide(){const f=$('#agentForm');if(!f)return'';const d=new FormData(f),contents=d.getAll('convSubContent');return conventionsMarkdown({base:String(d.get('convBase')||''),subsets:d.getAll('convSubName').map((n,i)=>({name:String(n).trim()||'Subset',content:String(contents[i]||'')}))});}
export let convPreviewTimer=null;
export function updateConvPreview(){clearTimeout(convPreviewTimer);convPreviewTimer=setTimeout(()=>{const g=convFormGuide(),box=$('#convPreview'),c=$('#convCount');if(box)box.innerHTML=g?renderMarkdown(g):'<p class="hint">Nenhuma convenção definida para este agente.</p>';if(c)c.textContent=`${g.length.toLocaleString('pt-BR')} caracteres`;},120);}
export function convUndo(){const u=ui.draft?.convUndo;if(!u)return;$('#convBase').value=u.base;$('#convTemplate').value=u.template;ui.draft.convUndo=null;$('#convUndo').hidden=true;refreshConvTemplates();updateConvPreview();}
