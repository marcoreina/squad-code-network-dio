import { runOptionsFor, runtime } from './bridge.js';
import { SCOPES, TOOLS, roleLabel } from './catalog.js';
import { agentSystemPrompt, convSubsetOf, convTemplateOf, conventionFamilyOf } from './conventions-ui.js';
import { $, download, id, slugOf, splitList, toast } from './dom.js';
import { adrStatusLabel, roleName, scopeLabel, statusLabel, t } from './i18n.js';
import { modelEffortSupport } from './models.js';
import { ROLE_FAMILY, routeFor, scopeRoles } from './runner.js';
import { squadById } from './squads.js';
import { agentById, agentSlug, project, runner, sprintCode, sprintFeatures, sprintOf, squad, state } from './state.js';
import { adrSkeleton, realOutputs } from './views.js';

/* Claude Code export: one agent (.md, agent studio) or a whole squad (.zip with CLAUDE.md, .claude/agents/*.md and .claude/settings.json). */
export function soulMarkdown(a){const soul=String(a?.soul||'').trim(),hellos=(a?.hellos||[]).map(h=>String(h).trim()).filter(Boolean);if(!soul&&!hellos.length)return'';return`\n\n## Soul\n${soul?`${soul}\n`:''}${hellos.length?`\n${t('export.soul.hellosIntro')}\n${hellos.map(h=>`- "${h}"`).join('\n')}\n`:''}\n${t('export.soul.footer')}`;}
export function agentMarkdown(a,{slug=agentSlug(a),description=a.description,extra='',tools=a.tools,color=''}={}){return`---\nname: ${slug}\ndescription: ${JSON.stringify(String(description||'').replace(/\s+/g,' ').trim())}\ntools: ${tools.join(', ')}\nmodel: ${a.model}${a.effort&&modelEffortSupport(a.model)?`\neffort: ${a.effort}`:''}${color?`\ncolor: ${color}`:''}\n---\n\n${agentSystemPrompt(a)}${soulMarkdown(a)}${extra?`\n\n${extra}`:''}\n`;}
export function exportAgent(agentId){const a=agentById(agentId);if(!a)return;const slug=agentSlug(a);download(slug+'.md',agentMarkdown(a),'text/markdown;charset=utf-8');toast(t('export.agentToast'));}
// Store-only ZIP (no compression) with UTF-8 names: enough for a handful of text files, no dependencies.
export function zipFiles(files){
 const enc=new TextEncoder(),table=zipFiles.table||(zipFiles.table=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0;}));
 const crc32=b=>{let c=0xFFFFFFFF;for(const x of b)c=table[(c^x)&0xFF]^(c>>>8);return(c^0xFFFFFFFF)>>>0;};
 const now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1),date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 const parts=[],central=[];let offset=0;
 for(const f of files){
  const name=enc.encode(f.name),data=enc.encode(f.data),crc=crc32(data);
  const h=new DataView(new ArrayBuffer(30));[[0,0x04034b50,4],[4,20],[6,0x0800],[8,0],[10,time],[12,date],[14,crc,4],[18,data.length,4],[22,data.length,4],[26,name.length],[28,0]].forEach(([o,v,n])=>n===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
  const c=new DataView(new ArrayBuffer(46));[[0,0x02014b50,4],[4,20],[6,20],[8,0x0800],[10,0],[12,time],[14,date],[16,crc,4],[20,data.length,4],[24,data.length,4],[28,name.length],[30,0],[32,0],[34,0],[36,0],[38,0,4],[42,offset,4]].forEach(([o,v,n])=>n===4?c.setUint32(o,v,true):c.setUint16(o,v,true));
  parts.push(new Uint8Array(h.buffer),name,data);central.push(new Uint8Array(c.buffer),name);offset+=30+name.length+data.length;
 }
 const size=central.reduce((s,b)=>s+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);
 const out=new Uint8Array(offset+size+22);let p=0;for(const b of[...parts,...central,new Uint8Array(e.buffer)]){out.set(b,p);p+=b.length;}return out;
}
// Runtime permission mode -> settings.json defaultMode. bypassPermissions is deliberately left out (see projectExportFiles).
export const EXPORT_PERMISSION_MODE={acceptEdits:'acceptEdits',plan:'plan',auto:'auto',dontAsk:'dontAsk',manual:'default'};
// Subagent colors accepted by Claude Code (/agents): position first, then specialty.
export function agentColor(a,slot){if(slot==='commander')return'red';if(slot==='adr')return'purple';if(slot==='prd')return'yellow';return({qa:'green',devops:'orange',security:'orange',mobile:'pink',designer:'pink',docs:'yellow',pm:'yellow',architect:'purple',po:'yellow',frontend:'cyan',react:'cyan',angular:'cyan'})[a.role]||'blue';}
/* Project export (PROJECTS page): the operation's squad as Claude Code subagents + the project docs in the layout
   docs/project · docs/architecture (overview, adr/, diagrams/) · docs/standards · docs/features/<NNN-slug>/{spec,acceptance-criteria,tasks}.md.
   .claude/ only holds Claude Code configuration. */
// Paths used by older GUIDELINES texts; exported agent files are rewritten to the docs/ layout above.
export const LEGACY_DOC_PATHS=[['`docs/adr/NNNN-titulo-em-kebab-case.md`, com numeração sequencial de 4 dígitos','`docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos'],['Índice em `docs/adr/README.md`','Índice na seção **Decisões** de `docs/architecture/overview.md`'],['`docs/prd/<feature-em-kebab-case>.md`','`docs/features/<NNN-feature>/spec.md`'],['versionados em `docs/architecture/`','versionados em `docs/architecture/diagrams/`'],['docs/adr/','docs/architecture/adr/'],['docs/prd/','docs/features/']];
export function modernDocPaths(text,isAdr){for(const [a,b] of LEGACY_DOC_PATHS)text=text.split(a).join(b);return isAdr?text.replace(/NNNN/g,'ADR-NNN').replace(/# ADR-NNN\. /g,'# ADR-NNN: '):text;}
// docs/standards: which guidelines (base guides by agent family, built-in subsets by group) feed each file; fallback = catalog subsets.
export const STANDARD_FILES=[
 {file:'coding-style',get title(){return t('export.std.codingStyle.title');},get intro(){return t('export.std.codingStyle.intro');},families:['backend','node','java','dotnet','python','go','php','frontend','vanilla','react','angular','vue','next','mobile','qa'],groups:['style','quality','architecture','tests','frontend'],fallback:['review-checklist','errors']},
 {file:'api-guidelines',get title(){return t('export.std.api.title');},get intro(){return t('export.std.api.intro');},families:[],groups:['backend'],fallback:['api-rest']},
 {file:'database-guidelines',get title(){return t('export.std.database.title');},get intro(){return t('export.std.database.intro');},families:['dba','supabase','firebase','data'],groups:['data'],fallback:['migrations','sql-naming']},
 {file:'git-conventions',get title(){return t('export.std.git.title');},get intro(){return t('export.std.git.intro');},families:[],groups:['delivery'],fallback:['commits','git-flow']},
 {file:'security-guidelines',get title(){return t('export.std.security.title');},get intro(){return t('export.std.security.intro');},families:['security'],groups:['security'],fallback:['security-owasp','secrets']}
];
export function projectExportFiles(p){
 const q=squadById(p.squadId);if(!q)return null;
 const r=runtime(),cell=s=>String(s??'').replace(/\|/g,'\\|').replace(/\s+/g,' ').trim(),clip=(s,n)=>s.length>n?s.slice(0,n)+'\n[...]':s,lines=s=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean),yq=v=>JSON.stringify(String(v??''));
 const POS={commander:t('export.pos.commander'),adr:t('export.pos.adr'),prd:t('export.pos.prd'),op:t('export.pos.op')},LAYER={commander:t('export.layer.commander'),adr:t('export.layer.adr'),prd:t('export.layer.prd'),op:t('export.layer.op')};
 const today=new Date().toISOString().slice(0,10),opTitle=`${p.code} — ${p.name}`,todo=hint=>t('export.todo',{hint});
 const planCmd=t('export.cmd.plan.file'),featureCmd=t('export.cmd.feature.file'),sprintCmd=t('export.cmd.sprint.file');
 // Members in chain-of-command order; an agent holding two positions gets one file.
 const byId=new Map();for(const [slot,aid] of [['commander',q.commanderId],['adr',q.adrId],['prd',q.prdId],...(q.operatorIds||[]).map(x=>['op',x])]){const a=agentById(aid);if(!a)continue;if(byId.has(a.id))byId.get(a.id).slots.push(slot);else byId.set(a.id,{a,slots:[slot]});}
 const list=[...byId.values()],used=new Set();for(const m of list){const base=agentSlug(m.a);let s=base,n=2;while(used.has(s))s=`${base}-${n++}`;used.add(s);m.slug=s;}
 const slugFor=aid=>byId.get(aid)?.slug,ref=aid=>slugFor(aid)?'`'+slugFor(aid)+'`':'',cmd=list.find(m=>m.slots.includes('commander')),adr=list.find(m=>m.slots.includes('adr')),prd=list.find(m=>m.slots.includes('prd'));
 const cmdRef=cmd?`\`${cmd.slug}\``:t('export.ref.commander'),adrRef=adr?`\`${adr.slug}\``:t('export.ref.adr'),prdRef=prd?`\`${prd.slug}\``:t('export.ref.prd'),members=list.map(m=>m.a);
 // Routes (same role mapping as routeFor); a feature keeps its applied route when it is inside the squad.
 const scopeRoute=scope=>{const route=[],missing=[];for(const role of scopeRoles(scope)){const a=(ROLE_FAMILY[role]||[role]).map(x=>members.find(y=>y.role===x)).find(Boolean);if(a)route.push(a.id);else missing.push(roleName(role));}return{route,missing};};
 const featureRoute=f=>f.route?.length&&f.route.every(x=>byId.has(x))?{route:f.route,missing:[]}:scopeRoute(f.scope);
 const routeText=ids=>ids.map(ref).join(' → ');
 // Features: docs/features/<NNN>-<slug>/ (NNN from the key), real deliveries only, suggested order.
 const byFid=new Map(p.features.map(f=>[f.id,f])),featDir=new Map(),takenDirs=new Set();
 p.features.forEach((f,i)=>{const num=String(parseInt(String(f.key).match(/\d+/)?.[0]||String(i+1),10)).padStart(3,'0'),base=`${num}-${slugOf(f.title)||'feature'}`;let s=base,n=2;while(takenDirs.has(s))s=`${base}-${n++}`;takenDirs.add(s);featDir.set(f.id,s);});
 const realOutputsOf=f=>(f.outputs||[]).filter(o=>!o.error&&o.simulated===false);
 const onlySimulated=f=>['done','review'].includes(f.status)&&!realOutputsOf(f).length;
 const specStatus=f=>onlySimulated(f)?'backlog':f.status,featStatus=f=>statusLabel(specStatus(f));
 const depsOf=f=>f.dependencies.map(d=>byFid.get(d)).filter(Boolean);
 const criteriaItems=s=>{let items=lines(s).filter(x=>!/^#{1,6}\s/.test(x)).map(x=>x.replace(/^(?:[-*•]\s*|\d+[.)]\s*)?(?:\[[ xX]\]\s*)?/,'').trim()).filter(Boolean);if(items.length===1&&items[0].includes(';'))items=items[0].split(';').map(x=>x.trim()).filter(Boolean);return items.map(x=>{const t2=x.replace(/[.;]\s*$/,'');return t2.charAt(0).toUpperCase()+t2.slice(1);});};
 const taskItems=s=>lines(s).filter(x=>!/^#{1,6}\s/.test(x)).map(x=>{const m=x.match(/^(?:[-*•]\s*|\d+[.)]\s*)?(\[[ xX]\])?\s*(.*)$/);return{done:/x/i.test(m[1]||''),text:m[2].trim()};}).filter(x=>x.text);
 // Suggested order: sprint by sprint; inside a sprint, dependency levels, then priority (dependencies outside the sprint count as resolved).
 const sprintName=f=>sprintOf(f,p)?.name||'',order=[];{const placed=new Set(),prio={P0:0,P1:1,P2:2};for(const sp of p.sprints){const mine=new Set(sprintFeatures(sp,p).map(f=>f.id));let rest=sprintFeatures(sp,p);while(rest.length){let level=rest.filter(f=>f.dependencies.every(d=>placed.has(d)||!byFid.has(d)||!mine.has(d)));if(!level.length)level=rest;level=[...level].sort((a,b)=>(prio[a.priority]-prio[b.priority])||String(a.key).localeCompare(String(b.key),undefined,{numeric:true}));level.forEach(f=>{order.push(f);placed.add(f.id);});rest=rest.filter(f=>!placed.has(f.id));}}}
 const featLink=(f,from)=>`${from}${featDir.get(f.id)}/spec.md`;
 const STEP={po:t('export.step.po'),architect:t('export.step.architect'),qa:t('export.step.qa')};
 const featureFiles=p.features.flatMap(f=>{const dir=`docs/features/${featDir.get(f.id)}`,fr=featureRoute(f),deps=depsOf(f),real=realOutputsOf(f),done=specStatus(f)==='done',box=done?'[x]':'[ ]';
  const steps=fr.route.map((aid,i)=>{const a=agentById(aid);return`${i+1}. \`${slugFor(aid)}\` — ${a.name} (${roleLabel(a)})`;});
  const spec=['---',`id: ${yq(f.key)}`,`title: ${yq(f.title)}`,`operation: ${yq(p.code)}`,`area: ${f.scope}`,`priority: ${f.priority}`,`sprint: ${yq(sprintName(f))}`,`status: ${specStatus(f)}`,`depends_on: [${deps.map(d=>yq(d.key)).join(', ')}]`,`route: [${fr.route.map(slugFor).join(', ')}]`,'---','',
   `# ${f.key} — ${f.title}`,'',
   t('export.spec.meta',{scope:scopeLabel(f.scope),priority:f.priority,sprint:sprintName(f),status:featStatus(f),opTitle}),'',
   t('export.spec.links'),'',
   t('export.spec.scopeHead'),'',f.description?.trim()||t('prompt.step.notDetailed'),'',
   t('export.spec.depsHead'),'',...(deps.length?deps.map(d=>`- [${d.key} — ${d.title}](${featLink(d,'../')}) · ${featStatus(d)}`):[t('export.spec.none')]),'',
   t('export.spec.routeHead'),'',...(steps.length?steps:[t('export.spec.noSpecialists')]),...(fr.missing.length?['',t('export.spec.missingSquad',{list:fr.missing.join(', ')})]:[]),'',
   ...(f.context?.trim()?[t('export.spec.handoffHead'),'',clip(f.context.trim(),4000),'']:[]),
   t('export.spec.deliveriesHead'),'',...(real.length?real.slice(-3).flatMap(o=>[`### ${agentById(o.agentId)?.name||t('prompt.step.agentCap')} · ${String(o.at).slice(0,10)}`,'',clip(String(o.text||'').trim(),2500),'']):[onlySimulated(f)?t('export.spec.simOnly',{status:statusLabel(f.status)}):t('export.spec.noDeliveries'),''])].join('\n');
  const crit=criteriaItems(f.criteria),criteria=[t('export.criteria.title',{key:f.key,title:f.title}),'',t('export.criteria.note'),'',...(crit.length?crit.map(x=>`- ${box} ${x}`):[t('export.criteria.empty')]),''].join('\n');
  const tasks=taskItems(f.tasks),tasksMd=[t('export.tasks.title',{key:f.key,title:f.title}),'',t('export.tasks.note'),'',
   t('export.tasks.techHead'),'',...(tasks.length?tasks.map(x=>`- [${x.done||done?'x':' '}] ${x.text}`):[t('export.tasks.techEmpty')]),'',
   t('export.tasks.routeHead'),'',...fr.route.map(aid=>{const a=agentById(aid);return`- ${box} ${STEP[a.role]||t('export.step.impl',{role:roleLabel(a)})} — \`${slugFor(aid)}\``;}),`- ${box} ${t('export.tasks.humanReview')}`,''].join('\n');
  return[{name:`${dir}/spec.md`,data:spec},{name:`${dir}/acceptance-criteria.md`,data:criteria},{name:`${dir}/tasks.md`,data:tasksMd}];});
 // docs/project
 const featureTable=from=>p.features.length?[t('export.table.head'),'|---|---|---|---|---|---|---|',...order.map(f=>`| [${cell(f.key)} — ${cell(f.title)}](${featLink(f,from)}) | ${cell(sprintName(f))} | ${cell(scopeLabel(f.scope))} | ${f.priority} | ${cell(featStatus(f))} | ${depsOf(f).map(d=>d.key).join(', ')||'—'} | ${routeText(featureRoute(f).route)||'—'} |`)]:[t('export.table.empty')];
 const bullets=(s,hint)=>lines(s).length?lines(s).map(x=>`- ${x.replace(/^[-*•]\s*/,'')}`):[todo(hint)];
 const glossary=lines(p.glossary).map(l=>{const m=l.match(/^(.+?)\s*(?::|—|–|\s-\s)\s*(.*)$/);return m?[m[1].trim(),m[2].trim()]:[l,''];});
 const projectFiles=[
  {name:'docs/project/briefing.md',data:[`# ${opTitle}`,'',t('export.briefing.meta',{squad:q.name,today}),'','## Briefing','',p.briefing?.trim()||t('prompt.step.noBriefing'),'',t('export.briefing.docsHead'),'',t('export.briefing.docVision'),t('export.briefing.docScope'),t('export.briefing.docGlossary'),t('export.briefing.docArch'),''].join('\n')},
  {name:'docs/project/product-vision.md',data:[t('export.vision.title',{opTitle}),'',p.vision?.trim()||todo(t('export.vision.hint')),''].join('\n')},
  {name:'docs/project/scope.md',data:[t('export.scope.title',{opTitle}),'',t('export.scope.inHead'),'',...bullets(p.scopeIn,t('export.scope.inHint')),'',t('export.scope.outHead'),'',...bullets(p.scopeOut,t('export.scope.outHint')),'','## Features','',...featureTable('../features/'),'',...(p.features.length?['## Sprints','',t('export.scope.sprintsIntro',{cmd:sprintCmd}),'',...p.sprints.flatMap((sp,i)=>{const fs=order.filter(f=>sprintOf(f,p)===sp),dn=fs.filter(f=>specStatus(f)==='done').length;return[`### S${String(i+1).padStart(2,'0')} · ${sp.name}`,'',...(sp.goal?[t('export.scope.sprintGoal',{goal:sp.goal}),'']:[]),t('export.scope.sprintProgress',{done:dn,total:fs.length}),'',...(fs.length?fs.map((f,j)=>`${j+1}. [${f.key} — ${f.title}](${featLink(f,'../features/')}) · ${featStatus(f)}`):[t('export.scope.noFeatures')]),''];})]:[]),...(order.length?[t('export.scope.orderHead'),'',t('export.scope.orderIntro'),'',...order.map((f,i)=>`${i+1}. [${f.key} — ${f.title}](${featLink(f,'../features/')})`),'']:[]),t('export.scope.statusHead'),'',t('export.scope.statusIntro'),'',t('export.scope.statusTable'),''].join('\n')},
  {name:'docs/project/glossary.md',data:[t('export.glossary.title',{opTitle}),'',...(glossary.length?[t('export.glossary.tableHead'),'|---|---|',...glossary.map(([term,def])=>`| ${cell(term)} | ${cell(def)||'—'} |`)]:[todo(t('export.glossary.hint',{prdRef}))]),''].join('\n')}
 ];
 // docs/architecture
 const adrs=(p.adrs||[]).map((a,i)=>({...a,num:`ADR-${String(i+1).padStart(3,'0')}`,file:`ADR-${String(i+1).padStart(3,'0')}-${slugOf(a.title)||t('export.adrSlugFallback')}.md`}));
 const architectureFiles=[
  {name:'docs/architecture/overview.md',data:[t('export.arch.title',{opTitle}),'',t('export.arch.overviewHead'),'',p.architecture?.trim()||todo(t('export.arch.overviewHint',{adrRef})),'',
   t('export.arch.decisionsHead'),'',...(adrs.length?[t('export.arch.decisionsTableHead'),'|---|---|---|---|',...adrs.map(a=>`| [${a.num}](adr/${a.file}) | ${cell(a.title)} | ${adrStatusLabel(a.status)} | ${a.date||'—'} |`)]:[t('export.arch.decisionsEmpty',{adrRef})]),'',
   t('export.arch.diagramsHead'),'',t('export.arch.diagramsBody'),''].join('\n')},
  ...adrs.map(a=>({name:`docs/architecture/adr/${a.file}`,data:[`# ${a.num}: ${a.title}`,'',t('export.adr.meta',{status:adrStatusLabel(a.status),date:a.date||today,opTitle}),'',a.content?.trim()||adrSkeleton().trim(),''].join('\n')})),
  ...(adrs.length?[]:[{name:'docs/architecture/adr/.gitkeep',data:''}]),
  {name:'docs/architecture/diagrams/.gitkeep',data:''}
 ];
 // docs/standards, compiled from the squad's guidelines (identical blocks are merged, citing every source agent)
 const demote=md=>{let fence=false;return String(md).split('\n').map(l=>{if(/^\s*```/.test(l))fence=!fence;return!fence&&/^#{1,5} /.test(l)?'#'+l:l;}).join('\n');};
 const standardFiles=STANDARD_FILES.map(def=>{const blocks=new Map(),add=(key,title,content,src)=>{const c=String(content||'').trim();if(!c)return;const k=key+'\n'+c;if(!blocks.has(k))blocks.set(k,{title,content:c,sources:[]});if(src&&!blocks.get(k).sources.includes(src))blocks.get(k).sources.push(src);};
  for(const a of members){const c=a.conventions;if(!c)continue;const fam=c.family||conventionFamilyOf(a);
   if(def.families.includes(fam)&&c.base?.trim()){const tpl=convTemplateOf(fam,c.template);add('base:'+fam,`${CONVENTION_FAMILIES[fam]?.label||fam}${tpl?' — '+tpl.name:''}`,c.base,a.name);}
   for(const s of c.subsets||[]){const key=String(s.source||'').startsWith('builtin:')?s.source.slice(8):'',meta=key?convSubsetOf(key):null;if(meta&&def.groups.includes(meta.group))add('sub:'+key,s.name||meta.name,s.content,a.name);}}
  let items=[...blocks.values()];const fromCatalog=!items.length;if(fromCatalog)items=def.fallback.map(convSubsetOf).filter(Boolean).map(m=>({title:m.name,content:m.content,sources:[]}));
  const body=items.map(b=>{const md=demote(b.content),head=/^\s*#/.test(md)?'':`## ${b.title}\n\n`;return`${head}${md}${b.sources.length?t('export.std.source',{sources:b.sources.join(', ')}):''}`;}).join('\n\n');
  return{name:`docs/standards/${def.file}.md`,data:[`# ${def.title}`,'',t('export.std.header',{intro:def.intro,squad:q.name,today}),...(fromCatalog?['',t('export.std.fromCatalog')]:[]),'',body,''].join('\n')};});
 // Subagents (same format as /agents); legacy doc paths in the saved guides are rewritten.
 const USE={commander:t('export.use.commander'),adr:t('export.use.adr'),prd:t('export.use.prd')};
 const WHERE={adr:['',t('export.where.head'),t('export.where.adr')],prd:['',t('export.where.head'),t('export.where.prd')],op:['',t('export.where.head'),t('export.where.op')]};
 const agentFiles=list.map(m=>{const a=m.a,main=m.slots[0],next=a.nextId&&byId.has(a.nextId)?byId.get(a.nextId):null;
  const description=t('export.agent.desc',{pos:m.slots.map(s=>POS[s]).join(t('export.and')),squad:q.name,role:roleLabel(a),desc:a.description,use:USE[main]||t('export.use.op',{role:roleLabel(a)})});
  const position=[t('export.agent.posHead',{squad:q.name}),t('export.agent.posMeta',{layers:[...new Set(m.slots.map(s=>LAYER[s]))].join(', '),positions:m.slots.map(s=>POS[s]).join(', ')}),main==='commander'?t('export.agent.posCmd'):t('export.agent.posReport',{cmd:cmd?t('export.agent.posReportCmd',{name:cmd.a.name,slug:cmd.slug}):t('export.agent.posReportFallback')}),main==='commander'?'':t('export.agent.posRead'),next?t('export.agent.posNext',{name:next.a.name,slug:next.slug}):''].filter(Boolean);
  // Subagents cannot call other subagents: the commander orchestrates only as the main session (claude --agent <slug>), with the Agent tool.
  const orchestration=main==='commander'?['',t('export.agent.orchHead'),t('export.agent.orchBody',{slug:m.slug})]:[];
  const handoff=['',t('export.agent.handoffHead'),t('export.agent.handoffBody')];
  const tools=main==='commander'?[...new Set([...a.tools,'Agent'])]:a.tools,fam=a.conventions?.family||conventionFamilyOf(a);
  return{name:`.claude/agents/${m.slug}.md`,data:modernDocPaths(agentMarkdown(a,{slug:m.slug,description,tools,color:agentColor(a,main),extra:[...position,...(WHERE[main]||[]),...orchestration,...handoff].join('\n')}),fam==='adr')};});
 // Slash commands: the orchestration the SQUAD/CODE runner does, for the terminal (review -> human approval -> done).
 const commandFiles=[
  {name:`.claude/commands/${planCmd}.md`,data:['---',`description: ${yq(t('export.cmd.plan.desc',{opTitle}))}`,'---','',t('export.cmd.plan.body',{squad:q.name,opTitle,cmdRef}),''].join('\n')},
  {name:`.claude/commands/${featureCmd}.md`,data:['---',`description: ${yq(t('export.cmd.feature.desc',{opTitle}))}`,`argument-hint: ${yq(t('export.cmd.feature.argHint'))}`,'---','',t('export.cmd.feature.body',{opTitle,squad:q.name}),''].join('\n')},
  {name:`.claude/commands/${sprintCmd}.md`,data:['---',`description: ${yq(t('export.cmd.sprint.desc',{opTitle}))}`,`argument-hint: ${yq(t('export.cmd.sprint.argHint'))}`,'---','',t('export.cmd.sprint.body',{opTitle,squad:q.name,featureCmd}),''].join('\n')}
 ];
 const routes=[],gaps=[];for(const scope of Object.keys(SCOPES)){const label=scopeLabel(scope),sr=scopeRoute(scope);if(sr.missing.length)gaps.push(label);else routes.push(`| ${label} | ${routeText(sr.route)} |`);}
 const bypass=r.permissionMode==='bypassPermissions';
 const flags=[`--permission-mode ${bypass?'bypassPermissions':(r.permissionMode==='manual'?'default':r.permissionMode)}`,r.model?`--model ${r.model}`:'',r.effort?`--effort ${r.effort}`:'',r.maxBudgetUsd?`--max-budget-usd ${Number(r.maxBudgetUsd)}`:''].filter(Boolean).join(' ');
 const nextFeat=order.find(f=>specStatus(f)!=='done')?.key||p.features[0]?.key||'F01',nextSprint=(()=>{const f=order.find(x=>specStatus(x)!=='done');return f?sprintCode(sprintOf(f,p),p):'S01';})(),firstOp=list.find(m=>m.slots.includes('op'));
 const claudeMd=[
  '# CLAUDE.md','',t('export.claude.intro',{opTitle,squad:q.name,today}),'',
  t('export.claude.mapHead'),'',t('export.claude.mapTable',{planCmd,sprintCmd,featureCmd}),'',
  t('export.claude.mapOverride'),'',
  t('export.claude.chainHead'),'',t('export.claude.chainTableHead'),'|---|---|---|---|---|---|---|',...list.flatMap(m=>m.slots.map(s=>`| ${LAYER[s]} | ${POS[s]} | ${cell(m.a.name)} | ${cell(roleLabel(m.a))} | \`${m.a.model}\` | ${m.a.effort&&modelEffortSupport(m.a.model)?`\`${m.a.effort}\``:t('export.claude.effortDefault')} | \`${m.slug}\` |`)),'',
  t('export.claude.howHead'),'',t('export.claude.howBody',{cmdRef,prdRef,adrRef}),'',
  '## Features','',...(p.features.length?[t('export.claude.featuresTableHead'),'|---|---|---|---|---|',...order.map(f=>`| [${cell(f.key)} — ${cell(f.title)}](${featLink(f,'docs/features/')}) | ${cell(sprintName(f))} | ${cell(scopeLabel(f.scope))} | ${f.priority} | ${cell(featStatus(f))} |`),'',t('export.claude.featuresFoot')]:[t('export.claude.featuresEmpty')]),'',
  t('export.claude.cliHead'),'',t('export.claude.cliBody',{planCmd,sprintCmd,nextSprint,featureCmd,nextFeat,firstOp:firstOp?`\`${firstOp.slug}\``:t('export.claude.opPlaceholder'),cmdSlug:cmd?.slug||t('export.claude.cmdPlaceholder'),flags}),'',
  t('export.claude.routesHead'),'',t('export.claude.routesIntro'),'',t('export.claude.routesTableHead'),'|---|---|',...routes,...(gaps.length?['',t('export.claude.routesGaps',{gaps:gaps.join(', ')})]:[]),'',
  t('export.claude.headlessHead'),'',t('export.claude.headlessBody',{budget:r.maxBudgetUsd?`US$ ${Number(r.maxBudgetUsd)}`:t('export.claude.noBudget'),timeout:r.timeoutSec,conc:r.concurrency}),
  ...(bypass?['',t('export.claude.bypassNote')]:[]),''
 ].join('\n');
 // settings.json: the same allow rule runOptionsFor applies to every run (agent tools + extra allowed tools).
 const tools=new Set(members.flatMap(a=>a.tools)),allow=[...new Set([...TOOLS.filter(x=>tools.has(x)),...splitList(r.extraAllowedTools)])];
 const permissions={allow,defaultMode:EXPORT_PERMISSION_MODE[r.permissionMode]||'default'},dirs=splitList(r.addDirs);if(dirs.length)permissions.additionalDirectories=dirs;
 const settings={$schema:'https://json.schemastore.org/claude-code-settings.json',permissions};if(r.model)settings.model=r.model;if(['low','medium','high','xhigh'].includes(r.effort))settings.effortLevel=r.effort; // effortLevel accepts up to xhigh (max is per session)
 return[{name:'CLAUDE.md',data:claudeMd},...projectFiles,...architectureFiles,...standardFiles,...featureFiles,{name:'.claude/settings.json',data:JSON.stringify(settings,null,2)+'\n'},...agentFiles,...commandFiles];
}
export function exportProject(projectId){
 const p=state.projects.find(x=>x.id===projectId);if(!p)return;
 const files=projectExportFiles(p);if(!files)return toast(t('export.errNoSquad'),'error');
 const n=files.filter(f=>f.name.startsWith('.claude/agents/')).length,c=files.filter(f=>f.name.startsWith('.claude/commands/')).length,s=p.features.length;
 download(`${[slugOf(p.code),slugOf(p.name)].filter(Boolean).join('-')||t('export.zipSlugFallback')}.zip`,zipFiles(files),'application/zip');
 toast(t('export.projectToast',{code:p.code,standards:STANDARD_FILES.length,features:s,featureWord:t(s===1?'export.word.feature.one':'export.word.feature.many'),agents:n,agentWord:t(n===1?'export.word.agent.one':'export.word.agent.many'),commands:c,commandWord:t(c===1?'export.word.command.one':'export.word.command.many')}));
}
