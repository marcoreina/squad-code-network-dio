import { runOptionsFor, runtime } from './bridge.js';
import { ROLES, SCOPES, STATUS, TOOLS, roleLabel } from './catalog.js';
import { agentSystemPrompt, convSubsetOf, convTemplateOf, conventionFamilyOf } from './conventions-ui.js';
import { $, download, id, slugOf, splitList, toast } from './dom.js';
import { modelEffortSupport } from './models.js';
import { ROLE_FAMILY, routeFor, scopeRoles } from './runner.js';
import { squadById } from './squads.js';
import { agentById, agentSlug, project, runner, sprintCode, sprintFeatures, sprintOf, squad, state } from './state.js';
import { ADR_SKELETON, realOutputs } from './views.js';

/* Claude Code export: one agent (.md, agent studio) or a whole squad (.zip with CLAUDE.md, .claude/agents/*.md and .claude/settings.json). */
export function soulMarkdown(a){const soul=String(a?.soul||'').trim(),hellos=(a?.hellos||[]).map(h=>String(h).trim()).filter(Boolean);if(!soul&&!hellos.length)return'';return`\n\n## Soul\n${soul?`${soul}\n`:''}${hellos.length?`\nComo você inicia uma conversa (escolha uma destas e varie, sempre no seu jeito):\n${hellos.map(h=>`- "${h}"`).join('\n')}\n`:''}\nUse essa personalidade como temperamento, não como personagem: converse de forma natural e humana, sem bordões e sem travessões. Ela não muda as regras, o conteúdo técnico nem o formato das entregas. Você está sempre de prontidão.`;}
export function agentMarkdown(a,{slug=agentSlug(a),description=a.description,extra='',tools=a.tools,color=''}={}){return`---\nname: ${slug}\ndescription: ${JSON.stringify(String(description||'').replace(/\s+/g,' ').trim())}\ntools: ${tools.join(', ')}\nmodel: ${a.model}${a.effort&&modelEffortSupport(a.model)?`\neffort: ${a.effort}`:''}${color?`\ncolor: ${color}`:''}\n---\n\n${agentSystemPrompt(a)}${soulMarkdown(a)}${extra?`\n\n${extra}`:''}\n`;}
export function exportAgent(agentId){const a=agentById(agentId);if(!a)return;const slug=agentSlug(a);download(slug+'.md',agentMarkdown(a),'text/markdown;charset=utf-8');toast('Definição salva exportada. Nenhum arquivo foi instalado automaticamente.');}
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
/* Project export (PROJETOS page): the operation's squad as Claude Code subagents + the project docs in the layout
   docs/project · docs/architecture (overview, adr/, diagrams/) · docs/standards · docs/features/<NNN-slug>/{spec,acceptance-criteria,tasks}.md.
   .claude/ only holds Claude Code configuration. */
// Paths used by older DIRETRIZES texts; exported agent files are rewritten to the docs/ layout above.
export const LEGACY_DOC_PATHS=[['`docs/adr/NNNN-titulo-em-kebab-case.md`, com numeração sequencial de 4 dígitos','`docs/architecture/adr/ADR-NNN-titulo-em-kebab-case.md`, com numeração sequencial de 3 dígitos'],['Índice em `docs/adr/README.md`','Índice na seção **Decisões** de `docs/architecture/overview.md`'],['`docs/prd/<feature-em-kebab-case>.md`','`docs/features/<NNN-feature>/spec.md`'],['versionados em `docs/architecture/`','versionados em `docs/architecture/diagrams/`'],['docs/adr/','docs/architecture/adr/'],['docs/prd/','docs/features/']];
export function modernDocPaths(t,isAdr){for(const [a,b] of LEGACY_DOC_PATHS)t=t.split(a).join(b);return isAdr?t.replace(/NNNN/g,'ADR-NNN').replace(/# ADR-NNN\. /g,'# ADR-NNN: '):t;}
// docs/standards: which DIRETRIZES (base guides by agent family, built-in subsets by group) feed each file; fallback = catalog subsets.
export const STANDARD_FILES=[
 {file:'coding-style',title:'Padrões de código',intro:'Nomenclatura, formatação, estrutura, padrões de projeto e testes.',families:['backend','node','java','dotnet','python','go','php','frontend','vanilla','react','angular','vue','next','mobile','qa'],groups:['style','quality','architecture','tests','frontend'],fallback:['review-checklist','errors']},
 {file:'api-guidelines',title:'Diretrizes de API',intro:'Contratos, rotas, status, paginação, versionamento e integrações.',families:[],groups:['backend'],fallback:['api-rest']},
 {file:'database-guidelines',title:'Diretrizes de banco de dados',intro:'Modelagem, migrações, consultas e dados.',families:['dba','supabase','firebase','data'],groups:['data'],fallback:['migrations','sql-naming']},
 {file:'git-conventions',title:'Convenções de Git',intro:'Commits, branches, pull requests e releases.',families:[],groups:['delivery'],fallback:['commits','git-flow']},
 {file:'security-guidelines',title:'Diretrizes de segurança',intro:'Autenticação, autorização, segredos, dados pessoais e dependências.',families:['security'],groups:['security'],fallback:['security-owasp','secrets']}
];
export function projectExportFiles(p){
 const q=squadById(p.squadId);if(!q)return null;
 const r=runtime(),cell=t=>String(t??'').replace(/\|/g,'\\|').replace(/\s+/g,' ').trim(),clip=(t,n)=>t.length>n?t.slice(0,n)+'\n[...]':t,lines=t=>String(t||'').split('\n').map(x=>x.trim()).filter(Boolean),yq=v=>JSON.stringify(String(v??''));
 const POS={commander:'Comandante',adr:'Reconhecedor ADR',prd:'Reconhecedor PRD',op:'Operador'},LAYER={commander:'01 Comando',adr:'02 Inteligência',prd:'02 Inteligência',op:'03 Operadores'};
 const today=new Date().toISOString().slice(0,10),opTitle=`${p.code} — ${p.name}`,todo=hint=>`_A definir._ ${hint}`;
 // Members in chain-of-command order; an agent holding two positions gets one file.
 const byId=new Map();for(const [slot,aid] of [['commander',q.commanderId],['adr',q.adrId],['prd',q.prdId],...(q.operatorIds||[]).map(x=>['op',x])]){const a=agentById(aid);if(!a)continue;if(byId.has(a.id))byId.get(a.id).slots.push(slot);else byId.set(a.id,{a,slots:[slot]});}
 const list=[...byId.values()],used=new Set();for(const m of list){const base=agentSlug(m.a);let s=base,n=2;while(used.has(s))s=`${base}-${n++}`;used.add(s);m.slug=s;}
 const slugFor=aid=>byId.get(aid)?.slug,ref=aid=>slugFor(aid)?'`'+slugFor(aid)+'`':'',cmd=list.find(m=>m.slots.includes('commander')),adr=list.find(m=>m.slots.includes('adr')),prd=list.find(m=>m.slots.includes('prd'));
 const cmdRef=cmd?`\`${cmd.slug}\``:'o comandante',adrRef=adr?`\`${adr.slug}\``:'o reconhecedor ADR',prdRef=prd?`\`${prd.slug}\``:'o reconhecedor PRD',members=list.map(m=>m.a);
 // Routes (same role mapping as routeFor); a feature keeps its applied route when it is inside the squad.
 const scopeRoute=scope=>{const route=[],missing=[];for(const role of scopeRoles(scope)){const a=(ROLE_FAMILY[role]||[role]).map(x=>members.find(y=>y.role===x)).find(Boolean);if(a)route.push(a.id);else missing.push(ROLES[role].label);}return{route,missing};};
 const featureRoute=f=>f.route?.length&&f.route.every(x=>byId.has(x))?{route:f.route,missing:[]}:scopeRoute(f.scope);
 const routeText=ids=>ids.map(ref).join(' → ');
 // Features: docs/features/<NNN>-<slug>/ (NNN from the key), real deliveries only, suggested order.
 const byFid=new Map(p.features.map(f=>[f.id,f])),featDir=new Map(),takenDirs=new Set();
 p.features.forEach((f,i)=>{const num=String(parseInt(String(f.key).match(/\d+/)?.[0]||String(i+1),10)).padStart(3,'0'),base=`${num}-${slugOf(f.title)||'feature'}`;let s=base,n=2;while(takenDirs.has(s))s=`${base}-${n++}`;takenDirs.add(s);featDir.set(f.id,s);});
 const realOutputs=f=>(f.outputs||[]).filter(o=>!o.error&&o.simulated===false);
 const onlySimulated=f=>['done','review'].includes(f.status)&&!realOutputs(f).length;
 const specStatus=f=>onlySimulated(f)?'backlog':f.status,statusLabel=f=>STATUS[specStatus(f)]||specStatus(f);
 const depsOf=f=>f.dependencies.map(d=>byFid.get(d)).filter(Boolean);
 const criteriaItems=t=>{let items=lines(t).filter(x=>!/^#{1,6}\s/.test(x)).map(x=>x.replace(/^(?:[-*•]\s*|\d+[.)]\s*)?(?:\[[ xX]\]\s*)?/,'').trim()).filter(Boolean);if(items.length===1&&items[0].includes(';'))items=items[0].split(';').map(x=>x.trim()).filter(Boolean);return items.map(x=>{const t2=x.replace(/[.;]\s*$/,'');return t2.charAt(0).toUpperCase()+t2.slice(1);});};
 const taskItems=t=>lines(t).filter(x=>!/^#{1,6}\s/.test(x)).map(x=>{const m=x.match(/^(?:[-*•]\s*|\d+[.)]\s*)?(\[[ xX]\])?\s*(.*)$/);return{done:/x/i.test(m[1]||''),text:m[2].trim()};}).filter(x=>x.text);
 // Suggested order: sprint by sprint; inside a sprint, dependency levels, then priority (dependencies outside the sprint count as resolved).
 const sprintName=f=>sprintOf(f,p)?.name||'',order=[];{const placed=new Set(),prio={P0:0,P1:1,P2:2};for(const sp of p.sprints){const mine=new Set(sprintFeatures(sp,p).map(f=>f.id));let rest=sprintFeatures(sp,p);while(rest.length){let level=rest.filter(f=>f.dependencies.every(d=>placed.has(d)||!byFid.has(d)||!mine.has(d)));if(!level.length)level=rest;level=[...level].sort((a,b)=>(prio[a.priority]-prio[b.priority])||String(a.key).localeCompare(String(b.key),undefined,{numeric:true}));level.forEach(f=>{order.push(f);placed.add(f.id);});rest=rest.filter(f=>!placed.has(f.id));}}}
 const featLink=(f,from)=>`${from}${featDir.get(f.id)}/spec.md`;
 const STEP={po:'PRD: histórias, escopo e critérios de aceitação',architect:'ADR: decisões de arquitetura',qa:'QA: verificação dos critérios de aceitação'};
 const featureFiles=p.features.flatMap(f=>{const dir=`docs/features/${featDir.get(f.id)}`,fr=featureRoute(f),deps=depsOf(f),real=realOutputs(f),done=specStatus(f)==='done',box=done?'[x]':'[ ]';
  const steps=fr.route.map((aid,i)=>{const a=agentById(aid);return`${i+1}. \`${slugFor(aid)}\` — ${a.name} (${roleLabel(a)})`;});
  const spec=['---',`id: ${yq(f.key)}`,`title: ${yq(f.title)}`,`operation: ${yq(p.code)}`,`area: ${f.scope}`,`priority: ${f.priority}`,`sprint: ${yq(sprintName(f))}`,`status: ${specStatus(f)}`,`depends_on: [${deps.map(d=>yq(d.key)).join(', ')}]`,`route: [${fr.route.map(slugFor).join(', ')}]`,'---','',
   `# ${f.key} — ${f.title}`,'',
   `**Área:** ${SCOPES[f.scope]||f.scope} · **Prioridade:** ${f.priority} · **Sprint:** ${sprintName(f)} · **Status:** ${statusLabel(f)} · **Operação:** [${opTitle}](../../project/briefing.md)`,'',
   'Critérios de aceitação: [acceptance-criteria.md](acceptance-criteria.md) · Tarefas: [tasks.md](tasks.md)','',
   '## Escopo','',f.description?.trim()||'(não detalhado)','',
   '## Dependências','',...(deps.length?deps.map(d=>`- [${d.key} — ${d.title}](${featLink(d,'../')}) · ${statusLabel(d)}`):['Nenhuma.']),'',
   '## Rota de execução','',...(steps.length?steps:['(sem especialistas na squad para esta área)']),...(fr.missing.length?['',`Falta na squad: ${fr.missing.join(', ')}.`]:[]),'',
   ...(f.context?.trim()?['## Contexto de handoff','',clip(f.context.trim(),4000),'']:[]),
   '## Entregas','',...(real.length?real.slice(-3).flatMap(o=>[`### ${agentById(o.agentId)?.name||'Agente'} · ${String(o.at).slice(0,10)}`,'',clip(String(o.text||'').trim(),2500),'']):[onlySimulated(f)?`_No SQUAD/CODE esta feature está "${STATUS[f.status]}" só em simulação, sem entrega real: trate como não implementada._`:'_Nenhuma entrega registrada._',''])].join('\n');
  const crit=criteriaItems(f.criteria),criteria=[`# Critérios de aceitação — ${f.key} ${f.title}`,'','> Spec: [spec.md](spec.md). Marque `- [x]` só depois de verificar, com a evidência registrada em spec.md → Entregas.','',...(crit.length?crit.map(x=>`- ${box} ${x}`):['- [ ] (critérios não definidos)']),''].join('\n');
  const tasks=taskItems(f.tasks),tasksMd=[`# Tarefas — ${f.key} ${f.title}`,'','> Spec: [spec.md](spec.md) · Critérios: [acceptance-criteria.md](acceptance-criteria.md)','',
   '## Tarefas técnicas','',...(tasks.length?tasks.map(t=>`- [${t.done||done?'x':' '}] ${t.text}`):['_Nenhuma tarefa detalhada no SQUAD/CODE. O PRD e o ADR desta rota quebram o trabalho aqui._']),'',
   '## Etapas da rota','',...fr.route.map(aid=>{const a=agentById(aid);return`- ${box} ${STEP[a.role]||`Implementação: ${roleLabel(a)}`} — \`${slugFor(aid)}\``;}),`- ${box} Revisão humana e aprovação`,''].join('\n');
  return[{name:`${dir}/spec.md`,data:spec},{name:`${dir}/acceptance-criteria.md`,data:criteria},{name:`${dir}/tasks.md`,data:tasksMd}];});
 // docs/project
 const featureTable=from=>p.features.length?['| Feature | Sprint | Área | Prioridade | Status | Depende de | Rota |','|---|---|---|---|---|---|---|',...order.map(f=>`| [${cell(f.key)} — ${cell(f.title)}](${featLink(f,from)}) | ${cell(sprintName(f))} | ${cell(SCOPES[f.scope]||f.scope)} | ${f.priority} | ${cell(statusLabel(f))} | ${depsOf(f).map(d=>d.key).join(', ')||'—'} | ${routeText(featureRoute(f).route)||'—'} |`)]:['_Nenhuma feature cadastrada nesta operação._'];
 const bullets=(t,hint)=>lines(t).length?lines(t).map(x=>`- ${x.replace(/^[-*•]\s*/,'')}`):[todo(hint)];
 const glossary=lines(p.glossary).map(l=>{const m=l.match(/^(.+?)\s*(?::|—|–|\s-\s)\s*(.*)$/);return m?[m[1].trim(),m[2].trim()]:[l,''];});
 const projectFiles=[
  {name:'docs/project/briefing.md',data:[`# ${opTitle}`,'',`> Operação executada pela squad **${q.name}**. Exportada do SQUAD/CODE em ${today}.`,'','## Briefing','',p.briefing?.trim()||'(sem briefing)','','## Documentos do projeto','','- [Visão do produto](product-vision.md)','- [Escopo e features](scope.md)','- [Glossário](glossary.md)','- [Arquitetura](../architecture/overview.md)',''].join('\n')},
  {name:'docs/project/product-vision.md',data:[`# Visão do produto · ${opTitle}`,'',p.vision?.trim()||todo('Descreva para quem é o produto, o problema que resolve, a proposta de valor, os diferenciais e as metas.'),''].join('\n')},
  {name:'docs/project/scope.md',data:[`# Escopo · ${opTitle}`,'','## Dentro do escopo','',...bullets(p.scopeIn,'Liste o que esta operação entrega.'),'','## Fora do escopo','',...bullets(p.scopeOut,'Liste o que fica de fora, para evitar ambiguidade.'),'','## Features','',...featureTable('../features/'),'',...(p.features.length?['## Sprints','','Cada feature pertence a uma sprint. `/executar-sprint <sprint>` roda, nesta ordem, as features da sprint que já podem começar.','',...p.sprints.flatMap((sp,i)=>{const fs=order.filter(f=>sprintOf(f,p)===sp),dn=fs.filter(f=>specStatus(f)==='done').length;return[`### S${String(i+1).padStart(2,'0')} · ${sp.name}`,'',...(sp.goal?[`**Objetivo:** ${sp.goal}`,'']:[]),`Andamento: ${dn}/${fs.length} concluídas.`,'',...(fs.length?fs.map((f,j)=>`${j+1}. [${f.key} — ${f.title}](${featLink(f,'../features/')}) · ${statusLabel(f)}`):['_Sem features._']),''];})]:[]),...(order.length?['## Ordem sugerida','','Sprint por sprint; dentro de cada sprint, respeita as dependências e, em cada nível, a prioridade (P0 primeiro):','',...order.map((f,i)=>`${i+1}. [${f.key} — ${f.title}](${featLink(f,'../features/')})`),'']:[]),'## Status das features','','O `status` fica no frontmatter de cada `spec.md` e é a fonte da verdade do andamento.','','| Valor | Significado |','|---|---|','| `backlog` | A fazer |','| `blocked` | Aguarda dependências |','| `ready` | Pronta para executar |','| `review` | Rota concluída, aguardando revisão humana |','| `done` | Aprovada na revisão humana |',''].join('\n')},
  {name:'docs/project/glossary.md',data:[`# Glossário · ${opTitle}`,'',...(glossary.length?['| Termo | Definição |','|---|---|',...glossary.map(([t,d])=>`| ${cell(t)} | ${cell(d)||'—'} |`)]:[todo(`Registre os termos do domínio (um por linha, "Termo: definição"). ${prdRef} acrescenta termos novos aqui.`)]),''].join('\n')}
 ];
 // docs/architecture
 const adrs=(p.adrs||[]).map((a,i)=>({...a,num:`ADR-${String(i+1).padStart(3,'0')}`,file:`ADR-${String(i+1).padStart(3,'0')}-${slugOf(a.title)||'decisao'}.md`}));
 const architectureFiles=[
  {name:'docs/architecture/overview.md',data:[`# Arquitetura · ${opTitle}`,'','## Visão geral','',p.architecture?.trim()||todo(`Componentes, integrações, dados, ambientes e restrições técnicas. ${adrRef} completa esta visão a cada decisão.`),'',
   '## Decisões','',...(adrs.length?['| ADR | Título | Status | Data |','|---|---|---|---|',...adrs.map(a=>`| [${a.num}](adr/${a.file}) | ${cell(a.title)} | ${a.status} | ${a.date||'—'} |`)]:[`_Nenhuma decisão registrada ainda._ ${adrRef} registra cada decisão em \`adr/ADR-NNN-<titulo>.md\` e atualiza esta tabela.`]),'',
   '## Diagramas','','Diagramas (Mermaid ou C4) ficam em [`diagrams/`](diagrams/), versionados junto com o ADR que os motivou.',''].join('\n')},
  ...adrs.map(a=>({name:`docs/architecture/adr/${a.file}`,data:[`# ${a.num}: ${a.title}`,'',`- Status: ${a.status}`,`- Data: ${a.date||today}`,`- Operação: ${opTitle}`,'',a.content?.trim()||ADR_SKELETON.trim(),''].join('\n')})),
  ...(adrs.length?[]:[{name:'docs/architecture/adr/.gitkeep',data:''}]),
  {name:'docs/architecture/diagrams/.gitkeep',data:''}
 ];
 // docs/standards, compiled from the squad's DIRETRIZES (identical blocks are merged, citing every source agent)
 const demote=md=>{let fence=false;return String(md).split('\n').map(l=>{if(/^\s*```/.test(l))fence=!fence;return!fence&&/^#{1,5} /.test(l)?'#'+l:l;}).join('\n');};
 const standardFiles=STANDARD_FILES.map(def=>{const blocks=new Map(),add=(key,title,content,src)=>{const c=String(content||'').trim();if(!c)return;const k=key+'\n'+c;if(!blocks.has(k))blocks.set(k,{title,content:c,sources:[]});if(src&&!blocks.get(k).sources.includes(src))blocks.get(k).sources.push(src);};
  for(const a of members){const c=a.conventions;if(!c)continue;const fam=c.family||conventionFamilyOf(a);
   if(def.families.includes(fam)&&c.base?.trim()){const t=convTemplateOf(fam,c.template);add('base:'+fam,`${CONVENTION_FAMILIES[fam]?.label||fam}${t?' — '+t.name:''}`,c.base,a.name);}
   for(const s of c.subsets||[]){const key=String(s.source||'').startsWith('builtin:')?s.source.slice(8):'',meta=key?convSubsetOf(key):null;if(meta&&def.groups.includes(meta.group))add('sub:'+key,s.name||meta.name,s.content,a.name);}}
  let items=[...blocks.values()];const fromCatalog=!items.length;if(fromCatalog)items=def.fallback.map(convSubsetOf).filter(Boolean).map(m=>({title:m.name,content:m.content,sources:[]}));
  const body=items.map(b=>{const md=demote(b.content),head=/^\s*#/.test(md)?'':`## ${b.title}\n\n`;return`${head}${md}${b.sources.length?`\n\n_Fonte: diretrizes de ${b.sources.join(', ')}._`:''}`;}).join('\n\n');
  return{name:`docs/standards/${def.file}.md`,data:[`# ${def.title}`,'',`> ${def.intro} Compilado das diretrizes (aba DIRETRIZES) dos agentes da squad **${q.name}** em ${today}. Em conflito com um padrão já existente no repositório, siga o repositório e registre a divergência na entrega.`,...(fromCatalog?['','> Nenhum agente da squad define regras deste tema: este arquivo traz o padrão do catálogo do SQUAD/CODE.']:[]),'',body,''].join('\n')};});
 // Subagents (same format as /agents); legacy doc paths in the saved guides are rewritten.
 const USE={commander:'Use para receber o briefing, decompor o trabalho em features e delegar cada etapa ao especialista certo.',adr:'Use antes da implementação para registrar as decisões de arquitetura (ADR).',prd:'Use no início de cada feature para escrever o PRD: histórias, escopo e critérios de aceitação.'};
 const WHERE={adr:['','## Onde registrar','- ADRs em `docs/architecture/adr/ADR-NNN-<titulo-em-kebab-case>.md`, com numeração sequencial de 3 dígitos; atualize a tabela **Decisões** de `docs/architecture/overview.md`.','- Diagramas (Mermaid ou C4) em `docs/architecture/diagrams/`.'],prd:['','## Onde registrar','- Complete a `spec.md` (histórias, requisitos e regras) e a `acceptance-criteria.md` (critérios verificáveis) da feature em `docs/features/<NNN-feature>/`, e quebre o trabalho em `tasks.md`.','- Termos novos do domínio vão para `docs/project/glossary.md`.'],op:['','## Onde registrar','- Siga os padrões de `docs/standards/` e marque em `tasks.md` da feature as tarefas que concluir.']};
 const agentFiles=list.map(m=>{const a=m.a,main=m.slots[0],next=a.nextId&&byId.has(a.nextId)?byId.get(a.nextId):null;
  const description=`${m.slots.map(s=>POS[s]).join(' e ')} da squad ${q.name} — ${roleLabel(a)}. ${a.description} ${USE[main]||`Use para as etapas de ${roleLabel(a)}.`}`;
  const position=[`## Posição na squad ${q.name}`,`- Camada: ${[...new Set(m.slots.map(s=>LAYER[s]))].join(', ')} · Posição: ${m.slots.map(s=>POS[s]).join(', ')}`,main==='commander'?'- Você distribui as features da operação: a cadeia de comando e as rotas por área estão em CLAUDE.md; briefing, visão, escopo e glossário em `docs/project/`; as features em `docs/features/`.':`- Reporta a: ${cmd?`${cmd.a.name} (\`${cmd.slug}\`), que distribui as features`:'o comandante da squad'}.`,main==='commander'?'':'- Antes de cada etapa leia `docs/project/briefing.md`, a pasta da feature em `docs/features/` e os padrões de `docs/standards/`.',next?`- Preferência de handoff: ${next.a.name} (\`${next.slug}\`).`:''].filter(Boolean);
  // Subagents cannot call other subagents: the commander orchestrates only as the main session (claude --agent <slug>), with the Agent tool.
  const orchestration=main==='commander'?['','## Como orquestrar no Claude Code',`- Como sessão principal (\`claude --agent ${m.slug}\`): delegue cada etapa com a ferramenta Agent ao subagente da rota da feature, uma etapa por vez. No prompt de cada etapa envie o briefing, a spec, os critérios de aceitação e as tarefas da feature, as entregas das dependências e os resumos de handoff das etapas anteriores.`,'- Nunca pule o PRD e o ADR quando a rota os incluir, e pare ao final da rota para a revisão humana.','- Quando chamado como subagente, você não delega: devolva o plano de distribuição (feature → rota, dependências e riscos) para a sessão principal executar.']:[];
  const handoff=['','## Handoff','- Ao terminar sua etapa, responda com um resumo de handoff para o próximo especialista da rota: o que foi feito, arquivos alterados, decisões, pendências e o próximo passo.','- Se for a última etapa, entregue um relatório para a revisão humana: o que foi entregue, arquivos alterados, evidências de verificação executadas, lacunas e riscos.','- Não declare testes ou verificações que não executou.','- Responda em português do Brasil.'];
  const tools=main==='commander'?[...new Set([...a.tools,'Agent'])]:a.tools,fam=a.conventions?.family||conventionFamilyOf(a);
  return{name:`.claude/agents/${m.slug}.md`,data:modernDocPaths(agentMarkdown(a,{slug:m.slug,description,tools,color:agentColor(a,main),extra:[...position,...(WHERE[main]||[]),...orchestration,...handoff].join('\n')}),fam==='adr')};});
 // Slash commands: the orchestration the SQUAD/CODE runner does, for the terminal (review -> human approval -> done).
 const commandFiles=[
  {name:'.claude/commands/planejar-operacao.md',data:['---',`description: ${yq(`Monta o plano de distribuição das features pendentes de ${opTitle}, sem executar nada.`)}`,'---','',`Você está coordenando a squad **${q.name}** na operação **${opTitle}**. Leia \`CLAUDE.md\`, os documentos de \`docs/project/\` (briefing, visão, escopo e glossário), \`docs/architecture/overview.md\` e o frontmatter de cada \`docs/features/*/spec.md\`.`,'',`Use o subagente ${cmdRef} (comandante) para montar o plano de distribuição:`,'','1. Liste as features com `status` diferente de `done`, na ordem sugerida de `docs/project/scope.md`.','2. Para cada uma, mostre a rota (`route`), as dependências (`depends_on`) e se já pode começar (todas as dependências com `status: done`).','3. Aponte especialistas que faltam na squad, decisões de arquitetura pendentes e riscos.','','Não execute nenhuma etapa nem altere arquivos: apresente o plano e aguarde a decisão humana.',''].join('\n')},
  {name:'.claude/commands/executar-feature.md',data:['---',`description: ${yq(`Executa uma feature de ${opTitle} pela rota da squad (PRD → ADR → operadores → QA), com handoff entre os subagentes, e para na revisão humana.`)}`,'argument-hint: "<feature, ex.: F02>"','---','',`Execute a feature **$ARGUMENTS** da operação **${opTitle}** com a squad **${q.name}**.`,'',
   '1. Encontre a pasta da feature em `docs/features/`: é a que tem `id: "$ARGUMENTS"` no frontmatter do `spec.md`. Leia `spec.md`, `acceptance-criteria.md` e `tasks.md`, além de `CLAUDE.md`, `docs/project/briefing.md`, `docs/architecture/overview.md` e `docs/standards/`.',
   '2. Confira `depends_on`: se alguma feature dependente não estiver com `status: done`, pare e informe quais faltam.',
   '3. Mude o `status` do `spec.md` para `ready` e siga a `route`, uma etapa por vez, chamando cada subagente pelo nome com a ferramenta Agent. No prompt de cada etapa envie:','   - o briefing da operação;','   - a spec, os critérios de aceitação e as tarefas da feature;','   - as entregas registradas nas features das dependências;','   - os resumos de handoff das etapas anteriores desta rota;','   - "Etapa N de M da rota" com a sequência completa.',
   '4. Depois de cada etapa, marque-a em **Etapas da rota** do `tasks.md` (e as tarefas técnicas concluídas) e repasse o resumo de handoff para a próxima. Não pule etapas nem rode duas ao mesmo tempo.',
   '5. Ao terminar a rota, mude o `status` para `review` e apresente o relatório da última etapa para a revisão humana.',
   '6. Só depois que a pessoa aprovar: mude o `status` para `done`, marque em `acceptance-criteria.md` os critérios verificados (`- [x]`), marque a revisão humana em `tasks.md` e registre um resumo da entrega em `## Entregas` do `spec.md`.',''].join('\n')},
  {name:'.claude/commands/executar-sprint.md',data:['---',`description: ${yq(`Executa uma sprint de ${opTitle}: roda, na ordem sugerida, as features da sprint que já podem começar, cada uma pela rota da squad, e para na revisão humana.`)}`,'argument-hint: "<sprint, ex.: S01 ou Sprint 01>"','---','',`Execute a sprint **$ARGUMENTS** da operação **${opTitle}** com a squad **${q.name}**.`,'',
   '1. Em `docs/project/scope.md`, seção **Sprints**, encontre a sprint `$ARGUMENTS` (pelo código, ex.: `S01`, ou pelo nome) e a lista das features dela, na ordem sugerida. O `spec.md` de cada feature também traz a sprint no frontmatter (`sprint:`).',
   '2. Separe as features da sprint com `status` diferente de `done` e `review`. Uma feature só começa quando todas as de `depends_on` estão com `status: done`; as demais ficam para depois e entram no relatório final.',
   '3. Para cada feature que pode começar, na ordem, siga o procedimento de `/executar-feature` (rota completa, uma etapa por vez, com handoff entre os subagentes) até ela chegar a `status: review`. Não rode duas features ao mesmo tempo.',
   '4. Uma feature em `review` ainda não está concluída: as que dependem dela esperam a aprovação humana.',
   '5. Ao final, apresente o relatório da sprint: features enviadas para revisão, features que aguardam dependências (e quais) e bloqueios encontrados. Não marque nada como `done` sem a aprovação da pessoa.',''].join('\n')}
 ];
 const routes=[],gaps=[];for(const [scope,label] of Object.entries(SCOPES)){const sr=scopeRoute(scope);if(sr.missing.length)gaps.push(label);else routes.push(`| ${label} | ${routeText(sr.route)} |`);}
 const bypass=r.permissionMode==='bypassPermissions';
 const flags=[`--permission-mode ${bypass?'bypassPermissions':(r.permissionMode==='manual'?'default':r.permissionMode)}`,r.model?`--model ${r.model}`:'',r.effort?`--effort ${r.effort}`:'',r.maxBudgetUsd?`--max-budget-usd ${Number(r.maxBudgetUsd)}`:''].filter(Boolean).join(' ');
 const nextFeat=order.find(f=>specStatus(f)!=='done')?.key||p.features[0]?.key||'F01',nextSprint=(()=>{const f=order.find(x=>specStatus(x)!=='done');return f?sprintCode(sprintOf(f,p),p):'S01';})(),firstOp=list.find(m=>m.slots.includes('op'));
 const claudeMd=[
  '# CLAUDE.md','',`Projeto **${opTitle}**, executado pela squad **${q.name}**. Exportado do SQUAD/CODE em ${today}.`,'',
  '## Mapa da documentação','','| Caminho | Conteúdo |','|---|---|',
  '| `docs/project/` | `briefing.md` (missão), `product-vision.md`, `scope.md` (dentro/fora do escopo, features e ordem sugerida) e `glossary.md`. |',
  '| `docs/architecture/` | `overview.md` (visão geral e índice de decisões), `adr/ADR-NNN-*.md` e `diagrams/`. |',
  '| `docs/standards/` | `coding-style`, `api-guidelines`, `database-guidelines`, `git-conventions` e `security-guidelines`, compilados das diretrizes da squad. |',
  '| `docs/features/<NNN-feature>/` | `spec.md` (frontmatter com `status`), `acceptance-criteria.md` e `tasks.md`. |',
  '| `.claude/agents/` | Subagentes da squad. |','| `.claude/commands/` | `/planejar-operacao`, `/executar-sprint` e `/executar-feature`. |','| `.claude/settings.json` | Permissões do Claude Code. |','',
  'Estes caminhos prevalecem sobre caminhos citados nos guias dos agentes.','',
  '## Cadeia de comando','','| Camada | Posição | Agente | Especialidade | Modelo | Esforço | Subagente |','|---|---|---|---|---|---|---|',...list.flatMap(m=>m.slots.map(s=>`| ${LAYER[s]} | ${POS[s]} | ${cell(m.a.name)} | ${cell(roleLabel(m.a))} | \`${m.a.model}\` | ${m.a.effort&&modelEffortSupport(m.a.model)?`\`${m.a.effort}\``:'padrão'} | \`${m.slug}\` |`)),'',
  '## Como trabalhamos','',
  `1. **Comando**: ${cmdRef} recebe o briefing, toma decisões e delega. Quebra o trabalho em features com escopo, prioridade, dependências e critérios de aceitação verificáveis, e escolhe o especialista de cada etapa.`,
  `2. **Inteligência**: ${prdRef} completa a spec e os critérios de aceitação de cada feature, e ${adrRef} registra as decisões de arquitetura (ADR) antes da implementação.`,
  '3. **Operadores**: executam tecnicamente a missão, cada um na sua especialidade, seguindo `docs/standards/` e o guia de diretrizes do próprio arquivo de agente.',
  '4. Cada etapa termina com um resumo de handoff para a próxima: o que foi feito, arquivos alterados, decisões, pendências e o próximo passo. A última etapa entrega um relatório para a revisão humana.',
  '5. O `spec.md` é a fonte da verdade: `review` ao fim da rota, `done` só com **aprovação humana**. Features dependentes só começam depois que as anteriores estiverem `done`.',
  '6. Não declare testes ou verificações que não foram executados.',
  '7. Se o repositório já tiver um padrão diferente de `docs/standards/`, siga o repositório e registre a divergência na entrega.',
  '8. Responda em português do Brasil.','',
  '## Features','',...(p.features.length?['| Feature | Sprint | Área | Prioridade | Status |','|---|---|---|---|---|',...order.map(f=>`| [${cell(f.key)} — ${cell(f.title)}](${featLink(f,'docs/features/')}) | ${cell(sprintName(f))} | ${cell(SCOPES[f.scope]||f.scope)} | ${f.priority} | ${cell(statusLabel(f))} |`),'','Sprints, dependências, rotas e ordem sugerida: `docs/project/scope.md`.']:['_Nenhuma feature cadastrada._']),'',
  '## Como usar no terminal','',
  '- Abra o Claude Code na raiz do repositório (`claude`). Este arquivo, os subagentes (`/agents` lista todos) e as permissões são carregados automaticamente.',
  '- Na primeira vez, abra `claude` de forma interativa e aceite o aviso de confiança do diretório: até lá o Claude Code ignora as permissões de `.claude/settings.json`.',
  `- \`/planejar-operacao\` monta o plano de distribuição; \`/executar-sprint ${nextSprint}\` roda as features da sprint que já podem começar; \`/executar-feature ${nextFeat}\` roda a rota de uma feature com handoffs. Os dois param na revisão humana.`,
  `- Para delegar direto a um especialista, peça pelo nome: "use o subagente ${firstOp?`\`${firstOp.slug}\``:'`<nome>`'} para …".`,
  `- Para a sessão inteira atuar como o comandante: \`claude --agent ${cmd?.slug||'<comandante>'}\`.`,
  `- Sem interação: \`claude -p "/executar-feature ${nextFeat}" ${flags}\`.`,
  '- Subagentes não chamam outros subagentes: a orquestração acontece na sessão principal (ou na sessão `--agent` do comandante).','',
  '## Rotas por área','','Sequência de subagentes para cada área de feature:','','| Área | Rota |','|---|---|',...routes,...(gaps.length?['',`Áreas sem especialista nesta squad: ${gaps.join(', ')}.`]:[]),'',
  '## Execução headless no SQUAD/CODE (referência)','',
  `Configuração usada pelo SQUAD/CODE ao rodar cada etapa com \`claude -p\`: orçamento por etapa ${r.maxBudgetUsd?`US$ ${Number(r.maxBudgetUsd)}`:'sem limite'}, timeout de ${r.timeoutSec} s, ${r.concurrency} etapa(s) em paralelo.`,
  ...(bypass?['','> O SQUAD/CODE está configurado com `bypassPermissions` para as execuções headless. Esse modo **não** foi exportado para `.claude/settings.json`, porque valeria para qualquer pessoa que abrir este repositório. Use-o só em execuções controladas.']:[]),''
 ].join('\n');
 // settings.json: the same allow rule runOptionsFor applies to every run (agent tools + extra allowed tools).
 const tools=new Set(members.flatMap(a=>a.tools)),allow=[...new Set([...TOOLS.filter(t=>tools.has(t)),...splitList(r.extraAllowedTools)])];
 const permissions={allow,defaultMode:EXPORT_PERMISSION_MODE[r.permissionMode]||'default'},dirs=splitList(r.addDirs);if(dirs.length)permissions.additionalDirectories=dirs;
 const settings={$schema:'https://json.schemastore.org/claude-code-settings.json',permissions};if(r.model)settings.model=r.model;if(['low','medium','high','xhigh'].includes(r.effort))settings.effortLevel=r.effort; // effortLevel accepts up to xhigh (max is per session)
 return[{name:'CLAUDE.md',data:claudeMd},...projectFiles,...architectureFiles,...standardFiles,...featureFiles,{name:'.claude/settings.json',data:JSON.stringify(settings,null,2)+'\n'},...agentFiles,...commandFiles];
}
export function exportProject(projectId){
 const p=state.projects.find(x=>x.id===projectId);if(!p)return;
 const files=projectExportFiles(p);if(!files)return toast('Associe uma squad à operação antes de exportar.','error');
 const n=files.filter(f=>f.name.startsWith('.claude/agents/')).length,c=files.filter(f=>f.name.startsWith('.claude/commands/')).length,s=p.features.length;
 download(`${[slugOf(p.code),slugOf(p.name)].filter(Boolean).join('-')||'operacao'}.zip`,zipFiles(files),'application/zip');
 toast(`${p.code} exportada: CLAUDE.md, docs (projeto, arquitetura, ${STANDARD_FILES.length} padrões, ${s} feature${s===1?'':'s'}), ${n} agente${n===1?'':'s'}, ${c} comando${c===1?'':'s'} e settings.json. Extraia o .zip na raiz do repositório.`);
}
