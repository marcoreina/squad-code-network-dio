import { BRIDGE_TOKEN, bridgeFetch, liveMode, loadClaudeModels, runtime } from './bridge.js';
import { ADR_STATUS, AGENT_STAGES, EFFORTS, PERMISSION_MODES, ROLES, SCOPES, STATUS, TEMPLATE_AVATARS, TOOLS, defaultSoul, normalizeAdrStatus, rolePortrait, rolePrompt, roleText, setupFeature, templateAvatarKey, templatePortrait } from './catalog.js';
import { conventionFamilyOf, defaultConventions } from './conventions-ui.js';
import { $, id, nowISO, pad, slugOf, toast } from './dom.js';
import { placeAgents, placeDesks, sanitizeLinks, validDesk, validHex } from './grid.js';
import { AGENT_ICONS, icon } from './icons.js';
import { applyShellI18n, lang, normalizeLang, setLang, t } from './i18n.js';
import { roomOf } from './runner.js';
import { squadById, squadDraft } from './squads.js';
import { openDbSetup, render } from './views.js';

export const DEFAULT_RUNTIME={mode:'claude',claudePath:'',permissionMode:'acceptEdits',model:'',effort:'',maxBudgetUsd:'',timeoutSec:900,concurrency:2,addDirs:'',restrictTools:true,extraAllowedTools:''};
export const STORE='squad-code.network.v2';
// catalogVersion: catalog format version of this workspace, kept so future migrations can be written. New workspaces start current.
// teamsChat: width of the Agent Teams chat panel in px (0 = default). opsChat: width of the docked operation chat (0 = default).
// mapQuality: graphics of the hex city ('high': shadows, ambient occlusion and bloom; 'low': plain render).
export const DEFAULT_SETTINGS={lang:'en',motion:true,stepMs:1800,squadView:'city',cityShape:'flat',mapQuality:'high',catalogVersion:3,teamsChat:0,opsChat:0,runtime:{...DEFAULT_RUNTIME}};
export function normalizeRuntime(r={}){const str=(v,max)=>typeof v==='string'?v.slice(0,max).trim():'';const n=Number(r.timeoutSec),c=Number(r.concurrency),b=Number(r.maxBudgetUsd);return{mode:r.mode==='demo'?'demo':'claude',claudePath:str(r.claudePath,400),permissionMode:Object.hasOwn(PERMISSION_MODES,r.permissionMode)?r.permissionMode:'acceptEdits',model:/^[A-Za-z0-9._\-\[\]]{0,80}$/.test(r.model||'')?(r.model||''):'',effort:EFFORTS.includes(r.effort)?r.effort:'',maxBudgetUsd:Number.isFinite(b)&&b>0&&b<=1000?String(b):'',timeoutSec:Number.isFinite(n)&&n>=10&&n<=7200?Math.round(n):900,concurrency:Number.isInteger(c)&&c>=1&&c<=8?c:2,addDirs:str(r.addDirs,2000),restrictTools:r.restrictTools!==false,extraAllowedTools:str(r.extraAllowedTools,2000)};}
export function createFeature(title,index,extra={},l=lang()){return{id:id('feature'),key:'F'+pad(index),title,description:'',criteria:l==='pt-BR'?'Critérios de aceitação definidos no briefing.':'Acceptance criteria defined in the briefing.',scope:'fullstack',priority:'P1',status:'backlog',dependencies:[],route:[],currentAgentId:null,step:0,outputs:[],context:'',tasks:'',sprintId:'',briefs:[],branch:'',mergeConflict:null,setup:false,...extra};}
export function setupOf(p=project()){return p?.features?.find(f=>f.setup)||null;}
export function ensureSetup(p,l=lang()){
 const first=p?.sprints?.[0];if(!first||!Array.isArray(p.features))return null;
 let s=p.features.find(f=>f.setup);for(const f of p.features)if(f.setup&&f!==s)f.setup=false;
 if(!s){if(p.features.length>=150)return null;const sf=setupFeature(l);s=createFeature(sf.title,0,{...sf,setup:true,sprintId:first.id},l);p.features.unshift(s);}
 s.sprintId=first.id;s.dependencies=[];if(p.features[0]!==s){p.features.splice(p.features.indexOf(s),1);p.features.unshift(s);}
 for(const f of p.features){if(f===s)continue;if(!f.dependencies.includes(s.id))f.dependencies.unshift(s.id);if(s.status!=='done'&&f.status==='ready')f.status='blocked';}
 return s;
}
// Sprints group a project's features (every feature belongs to exactly one); the first sprint absorbs orphans.
export function createSprint(index,extra={}){return{id:id('sprint'),name:'Sprint '+pad(index),goal:'',...extra};}
export function sprintById(sid,p=project()){return(p?.sprints||[]).find(s=>s.id===sid)||null;}
export function sprintOf(f,p=project()){return sprintById(f?.sprintId,p)||p?.sprints?.[0]||null;}
export function sprintFeatures(s,p=project()){const first=p.sprints?.[0];return p.features.filter(f=>f.sprintId===s.id||(s===first&&!sprintById(f.sprintId,p)));}
export function sprintCode(s,p=project()){return'S'+pad(Math.max(0,(p?.sprints||[]).indexOf(s))+1);}
export function currentSprint(p=project()){const list=p?.sprints||[];return list.find(s=>sprintFeatures(s,p).some(f=>f.status!=='done'))||list.at(-1)||null;}
export function seedWorkspace(l=lang()){
 const lg=normalizeLang(l),pt=lg==='pt-BR',sf=setupFeature(lg);
 const agents=['commander','po','architect','backend','frontend','qa'].map(role=>[role,roleText(role,lg)]).map(([role,r])=>({id:'agent-'+role,name:r.name,role,specialty:'',icon:'',description:r.description,prompt:r.prompt,model:r.model,effort:'',tools:['Read','Glob','Grep',...(['backend','frontend'].includes(role)?['Edit','Write']:[])],image:'',nextId:'',productionStage:'ready',hex:{...r.hex},linkId:'',...defaultSoul({name:r.name,role},lg)}));
 placeDesks(agents);
 const features=pt?[
  createFeature('Autenticação e acesso',1,{priority:'P0',status:'done',description:'Cadastro, login, logout e recuperação de acesso.',criteria:'Validar entradas; restringir acesso administrativo; testar estados de sucesso e erro.',outputs:[{agentId:'agent-qa',at:nowISO(),text:'Registro de exemplo para demonstrar uma feature concluída. Não há código, testes ou execução real associados.',simulated:true}]},lg),
  createFeature('Catálogo de produtos',2,{priority:'P0',description:'Listagem de produtos com busca, categorias, filtros e página de detalhes.',criteria:'Listagem paginada; filtros combináveis; estados vazio, carregando e erro; layout responsivo.'},lg),
  createFeature('Carrinho e checkout',3,{priority:'P0',description:'Carrinho persistente e fechamento de pedido em sandbox.',criteria:'Recalcular valores no servidor; validar estoque; não armazenar dados de cartão.'},lg),
  createFeature('Painel administrativo',4,{priority:'P1',scope:'frontend',description:'Interface para gerenciar produtos, estoque e pedidos.',criteria:'Acesso restrito; validação dos formulários; confirmação de exclusão.'},lg),
  createFeature('Histórico de pedidos',5,{priority:'P1',scope:'backend',description:'Consulta paginada de pedidos por cliente.',criteria:'Isolamento por cliente; paginação; validação e estados de erro.'},lg),
  createFeature('Qualidade e acessibilidade',6,{priority:'P2',scope:'qa',description:'Revisão final dos fluxos e checklist de acessibilidade.',criteria:'Listar evidências, lacunas e bloqueios; não declarar testes executados sem execução.'},lg)
 ]:[
  createFeature('Authentication and access',1,{priority:'P0',status:'done',description:'Sign-up, login, logout, and password recovery.',criteria:'Validate inputs; restrict admin access; test success and error states.',outputs:[{agentId:'agent-qa',at:nowISO(),text:'Sample record demonstrating a completed feature. No real code, tests, or execution are associated.',simulated:true}]},lg),
  createFeature('Product catalog',2,{priority:'P0',description:'Product listing with search, categories, filters, and detail page.',criteria:'Paginated listing; combinable filters; empty, loading, and error states; responsive layout.'},lg),
  createFeature('Cart and checkout',3,{priority:'P0',description:'Persistent cart and sandbox order checkout.',criteria:'Recalculate totals on the server; validate stock; never store card data.'},lg),
  createFeature('Admin dashboard',4,{priority:'P1',scope:'frontend',description:'Interface to manage products, inventory, and orders.',criteria:'Restricted access; form validation; delete confirmation.'},lg),
  createFeature('Order history',5,{priority:'P1',scope:'backend',description:'Paginated order lookup per customer.',criteria:'Per-customer isolation; pagination; validation and error states.'},lg),
  createFeature('Quality and accessibility',6,{priority:'P2',scope:'qa',description:'Final flow review and accessibility checklist.',criteria:'List evidence, gaps, and blockers; never claim tests ran without execution.'},lg)
 ];
 features[2].dependencies=[features[1].id];features[3].dependencies=[features[0].id];features[4].dependencies=[features[0].id,features[2].id];features[5].dependencies=features.slice(0,5).map(f=>f.id);
 const sprints=pt?[createSprint(1,{id:'sprint-atlas-1',goal:'Base da loja: acesso, catálogo e compra.'}),createSprint(2,{id:'sprint-atlas-2',goal:'Gestão e pós-venda: painel administrativo, histórico de pedidos e qualidade.'})]:[createSprint(1,{id:'sprint-atlas-1',goal:'Store foundation: access, catalog, and checkout.'}),createSprint(2,{id:'sprint-atlas-2',goal:'Management and post-purchase: admin dashboard, order history, and quality.'})];features.forEach((f,i)=>{f.sprintId=sprints[i<3?0:1].id;});
 const setup=createFeature(sf.title,0,{...sf,setup:true,sprintId:sprints[0].id,status:'done',outputs:[{agentId:'agent-architect',at:nowISO(),text:pt?'Registro de exemplo para demonstrar o setup concluído. Não há código, testes ou execução real associados.':'Sample record demonstrating completed project setup. No real code, tests, or execution are associated.',simulated:true}]},lg);features.forEach(f=>f.dependencies.unshift(setup.id));features.unshift(setup);
 agents.forEach(a=>{a.conventions=defaultConventions(a,undefined,lg);});
 const projDocs=pt?{
  briefing:'Construir uma plataforma de e-commerce completa, do catálogo a gestão de pedidos.\n\nO cliente deve descobrir produtos, comprar com segurança e acompanhar seus pedidos. A equipe interna precisa de um painel para gerenciar catálogo, estoque e vendas.\n\nPriorizar uma primeira entrega pequena e funcional. Pagamentos somente em sandbox. Respeitar o design system e os critérios de aceitação. Todas as entregas passam por revisão humana antes de concluídas.',
  vision:'Para lojistas que querem vender online sem montar uma operação complexa, o Atlas Commerce é uma loja completa: o cliente encontra produtos, compra com segurança e acompanha os pedidos, e a equipe interna gerencia catálogo, estoque e vendas num só painel.\n\nMetas da primeira entrega: um fluxo de compra de ponta a ponta em sandbox, catálogo com busca e filtros, e um painel administrativo com acesso restrito.',
  scopeIn:'Cadastro, login e recuperação de acesso\nCatálogo com busca, categorias, filtros e página de produto\nCarrinho persistente e checkout com pagamento em sandbox\nPainel administrativo de produtos, estoque e pedidos\nHistórico de pedidos por cliente\nChecklist de qualidade e acessibilidade dos fluxos',
  scopeOut:'Pagamentos reais e armazenamento de dados de cartão\nAplicativo mobile nativo\nMarketplace com vários vendedores\nIntegração com transportadoras',
  glossary:'SKU: código único que identifica um produto e sua variação\nCarrinho: itens escolhidos pelo cliente antes do checkout, guardados entre sessões\nCheckout: fechamento do pedido, com endereço, frete e pagamento\nSandbox: ambiente de pagamento de teste, sem cobrança real\nPedido: compra confirmada, com itens, valores e status',
  architecture:'Aplicação web com frontend SPA e uma API REST. A API concentra as regras de negócio: preços, estoque e totais do pedido são sempre recalculados no servidor.\n\nDados em banco relacional (usuários, produtos, estoque, carrinhos e pedidos). O pagamento passa por um provedor em modo sandbox via integração server-side. O painel administrativo usa a mesma API, com autorização por papel.',
  adrs:[{id:'adr-atlas-1',title:'Recalcular valores do pedido no servidor',status:'Accepted',date:nowISO().slice(0,10),content:'## Contexto\nO cliente pode alterar preços e quantidades enviados pelo navegador.\n\n## Decisão\nA API recalcula preços, descontos, frete e total a partir do catálogo e do estoque em toda criação e atualização de pedido. Valores vindos do cliente servem só para exibição.\n\n## Consequências\nTotais sempre confiáveis e validação de estoque num só lugar, ao custo de uma consulta a mais por operação do carrinho.'}],
  logMsg:'Workspace de exemplo carregado. Nenhum processo Claude conectado.'
 }:{
  briefing:'Build a complete e-commerce platform, from product catalog to order management.\n\nCustomers must discover products, check out safely, and track their orders. The internal team needs a dashboard to manage catalog, inventory, and sales.\n\nPrioritize a small, working first release. Sandbox payments only. Follow the design system and acceptance criteria. Every delivery goes through human review before being marked done.',
  vision:'For merchants who want to sell online without running complex infrastructure, Atlas Commerce is a complete storefront: customers find products, buy safely, and track orders, while the internal team manages catalog, inventory, and sales from one dashboard.\n\nFirst release goals: an end-to-end sandbox checkout flow, a catalog with search and filters, and a role-restricted admin dashboard.',
  scopeIn:'Sign-up, login, and password recovery\nCatalog with search, categories, filters, and product detail page\nPersistent cart and sandbox payment checkout\nAdmin dashboard for products, inventory, and orders\nPer-customer order history\nQuality and accessibility checklist across flows',
  scopeOut:'Live payments and card data storage\nNative mobile app\nMulti-vendor marketplace\nShipping carrier integrations',
  glossary:'SKU: unique code identifying a product and its variant\nCart: items selected by a customer before checkout, persisted across sessions\nCheckout: order completion with address, shipping, and payment\nSandbox: test payment environment with no real charges\nOrder: confirmed purchase with line items, totals, and status',
  architecture:'Web application with an SPA frontend and a REST API. The API owns business rules: prices, stock, and order totals are always recalculated on the server.\n\nData stored in a relational database (users, products, inventory, carts, and orders). Payments go through a sandbox provider via server-side integration. The admin dashboard uses the same API with role-based authorization.',
  adrs:[{id:'adr-atlas-1',title:'Recalculate order totals on the server',status:'Accepted',date:nowISO().slice(0,10),content:'## Context\nThe client can tamper with prices and quantities sent from the browser.\n\n## Decision\nThe API recalculates prices, discounts, shipping, and totals from the catalog and inventory on every order create and update. Client-supplied values are for display only.\n\n## Consequences\nTotals remain trustworthy and stock validation lives in one place, at the cost of one extra query per cart operation.'}],
  logMsg:'Sample workspace loaded. No Claude process connected.'
 };
 return{version:2,agents,conventionLibrary:{templates:[],subsets:[]},squads:[{id:'squad-atlas',name:'SQUAD ATLAS',commanderId:'agent-commander',adrId:'agent-architect',prdId:'agent-po',operatorIds:['agent-backend','agent-frontend','agent-qa'],agentIds:agents.map(a=>a.id),createdAt:nowISO()}],projects:[{id:'project-atlas',squadId:'squad-atlas',code:'OP-001',name:'Atlas Commerce',folder:'op-001-atlas-commerce',briefing:projDocs.briefing,vision:projDocs.vision,scopeIn:projDocs.scopeIn,scopeOut:projDocs.scopeOut,glossary:projDocs.glossary,architecture:projDocs.architecture,adrs:projDocs.adrs,commanderId:'agent-commander',agentIds:agents.map(a=>a.id),sprints,features,logs:[{id:id('event'),at:nowISO(),agentId:null,type:'system',message:projDocs.logMsg,simulated:true}],handoffs:[],createdAt:nowISO()}],projectId:'project-atlas',settings:{...DEFAULT_SETTINGS,lang:lg,runtime:{...DEFAULT_RUNTIME}}};
}
export function hasCycle(features){const map=new Map(features.map(f=>[f.id,f.dependencies])),active=new Set(),visited=new Set();const visit=id=>{if(active.has(id))return true;if(visited.has(id))return false;active.add(id);for(const next of map.get(id)||[])if(visit(next))return true;active.delete(id);visited.add(id);return false;};return features.some(f=>visit(f.id));}
// Backup normalization: explicit fields, bounded sizes, safe identifiers, and image data URLs only.
export function normalizeWorkspace(raw,opts={}){
 if(!raw||raw.version!==2||!Array.isArray(raw.agents)||!Array.isArray(raw.projects)||raw.agents.length>80||!raw.projects.length||raw.projects.length>30)throw Error(t('import.err.format'));
 const keepRunning=opts?.keepRunning===true?true:typeof opts?.keepRunning?.has==='function'?opts.keepRunning:Array.isArray(opts?.keepRunning)?new Set(opts.keepRunning):null;
 const wsLang=normalizeLang(raw.settings?.lang);
 const catalogVersion=Number.isInteger(raw.settings?.catalogVersion)&&raw.settings.catalogVersion>0?raw.settings.catalogVersion:3;
 const seen=new Set(),str=(v,max=20000)=>typeof v==='string'?v.slice(0,max):'';
 const validId=v=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(v)||seen.has(v))throw Error(t('import.err.id'));seen.add(v);return v;};
 const ref=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)?v:'';
 // Log and handoff ids stay as saved (unique ones), so the database rewrites only what changed.
 const kept=new Set(),keepId=(v,prefix)=>{const k=ref(v);if(k&&!kept.has(k)&&!seen.has(k)){kept.add(k);return k;}return id(prefix);};
 const arr=(v,max=100)=>Array.isArray(v)?v.slice(0,max):[];
 const image=v=>typeof v==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<800000?v:'';
 const conv=c=>c&&typeof c==='object'?{family:Object.hasOwn(CONVENTION_FAMILIES,c.family)?c.family:'',template:str(c.template,80),base:str(c.base,20000),subsets:arr(c.subsets,20).filter(x=>x&&typeof x==='object').map(x=>({id:ref(x.id)||id('conv'),name:str(x.name,60).trim()||'Subset',content:str(x.content,8000),source:str(x.source,80)||'custom'})).filter(x=>x.content.trim())}:null;
 const date=v=>Number.isFinite(Date.parse(v))?new Date(v).toISOString():nowISO();
 const cleanBranch=v=>typeof v==='string'&&/^squad\/[a-z0-9][a-z0-9-]{0,63}$/.test(v)?v:'';
 const cleanConflict=c=>c&&typeof c==='object'&&!Array.isArray(c)&&(c.branch||c.error)?{branch:str(c.branch,80),baseBranch:str(c.baseBranch,80)||'main',files:arr(c.files,50).map(x=>str(x,260).trim()).filter(Boolean),error:str(c.error,800)}:null;
 const cleanHellos=(a,l)=>Array.isArray(a.hellos)?a.hellos.filter(x=>typeof x==='string').map(x=>x.trim().slice(0,300)).filter(Boolean).slice(0,8):typeof a.hello==='string'?(a.hello.trim()?[a.hello.trim().slice(0,300)]:[]):defaultSoul(a,l).hellos;
 const agents=raw.agents.map(a=>{
  if(!a||!Object.hasOwn(ROLES,a.role))throw Error(t('import.err.role'));
  return{id:validId(a.id),name:str(a.name,32)||ROLES[a.role].name,role:a.role,specialty:str(a.specialty,40).trim(),icon:AGENT_ICONS.includes(a.icon)?a.icon:'',description:str(a.description,1200),prompt:str(a.prompt,20000)||rolePrompt(a.role,wsLang),model:typeof a.model==='string'&&/^[A-Za-z0-9._\-\[\]]{1,80}$/.test(a.model)?a.model:'sonnet',effort:EFFORTS.includes(a.effort)?a.effort:'',tools:arr(a.tools,TOOLS.length).filter(t=>TOOLS.includes(t)),image:image(a.image),nextId:ref(a.nextId),productionStage:Object.hasOwn(AGENT_STAGES,a.productionStage)?a.productionStage:'discovery',hex:validHex(a.hex)?{q:a.hex.q,r:a.hex.r}:null,linkId:ref(a.linkId),desk:typeof a.desk==='string'?a.desk:'',template:str(a.template,32),soul:typeof a.soul==='string'?str(a.soul,1200):defaultSoul(a,wsLang).soul,hellos:cleanHellos(a,wsLang),conventions:conv(a.conventions)};
 });
 // Agents without a conventions guide get the default of their type.
 agents.forEach(a=>{if(!a.conventions)a.conventions=defaultConventions(a,undefined,wsLang);else if(!a.conventions.family)a.conventions.family=conventionFamilyOf(a);});
 const agentIds=new Set(agents.map(a=>a.id));agents.forEach(a=>{if(!agentIds.has(a.nextId)||a.nextId===a.id)a.nextId='';});placeAgents(agents);agents.forEach(a=>{if(!validDesk(a.desk))a.desk='';});sanitizeLinks(agents);
 const projects=raw.projects.map(p=>{
  if(!p||!Array.isArray(p.features)||p.features.length>150)throw Error(t('import.err.project'));
  const pid=validId(p.id);
  const liveRun=keepRunning===true||!!keepRunning?.has(pid);
  const ids=arr(p.agentIds,80).filter(a=>agentIds.has(a));
  const sprints=arr(p.sprints,50).filter(s=>s&&typeof s==='object').map(s=>({id:validId(s.id),name:str(s.name,60)||'Sprint',goal:str(s.goal,2000)}));if(!sprints.length)sprints.push(createSprint(1));const sprintIds=new Set(sprints.map(s=>s.id));
  const features=p.features.map(f=>{if(!f)throw Error(t('import.err.feature'));const route=arr(f.route,80).filter(a=>ids.includes(a)),keepFeatRun=liveRun&&f.status==='running'&&route.length>0;return{id:validId(f.id),key:str(f.key,15),title:str(f.title,120)||t('import.untitled'),description:str(f.description,8000),criteria:str(f.criteria,8000),scope:Object.hasOwn(SCOPES,f.scope)?f.scope:'fullstack',priority:['P0','P1','P2'].includes(f.priority)?f.priority:'P1',status:Object.hasOwn(STATUS,f.status)?(f.status==='running'?(keepFeatRun?'running':'ready'):f.status):'backlog',dependencies:arr(f.dependencies,150).map(ref),route,currentAgentId:keepFeatRun&&ids.includes(f.currentAgentId)?f.currentAgentId:null,step:keepFeatRun&&Number.isInteger(f.step)&&f.step>=0&&f.step<route.length?f.step:0,resumeStep:Number.isInteger(f.resumeStep)&&f.resumeStep>=0?f.resumeStep:0,resumeSessionId:ref(f.resumeSessionId)||null,runStart:Number.isInteger(f.runStart)&&f.runStart>=0?f.runStart:null,reworkNotes:str(f.reworkNotes,4000),outputs:arr(f.outputs,300).filter(o=>o&&typeof o==='object').map(o=>({agentId:ref(o.agentId),at:date(o.at),text:str(o.text,40000),simulated:o.simulated!==false,error:o.error===true,costUsd:Number.isFinite(o.costUsd)?o.costUsd:null,durationMs:Number.isFinite(o.durationMs)?o.durationMs:null,sessionId:ref(o.sessionId)||null})),context:str(f.context,10000),tasks:str(f.tasks,8000),sprintId:sprintIds.has(f.sprintId)?f.sprintId:sprints[0].id,briefs:arr(f.briefs,80).map(b=>str(b,2000)),branch:cleanBranch(f.branch),mergeConflict:cleanConflict(f.mergeConflict),setup:f.setup===true};});
  const featureIds=new Set(features.map(f=>f.id));features.forEach(f=>{f.dependencies=[...new Set(f.dependencies.filter(d=>featureIds.has(d)&&d!==f.id))];if(f.briefs.length!==f.route.length)f.briefs=[];if(f.resumeStep>=f.route.length)f.resumeStep=0;if(!f.route.length&&['ready','blocked'].includes(f.status))f.status='backlog';});
  if(hasCycle(features))throw Error(t('import.err.cycle'));
  return{id:pid,code:str(p.code,20),name:str(p.name,70)||t('import.newProject'),folder:str(p.folder,80),briefing:str(p.briefing,20000),vision:str(p.vision,8000),scopeIn:str(p.scopeIn,8000),scopeOut:str(p.scopeOut,8000),glossary:str(p.glossary,8000),architecture:str(p.architecture,12000),adrs:arr(p.adrs,50).filter(x=>x&&typeof x==='object').map(x=>({id:ref(x.id)||id('adr'),title:str(x.title,120),status:normalizeAdrStatus(x.status,'Proposed'),date:/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')?x.date:'',content:str(x.content,12000)})).filter(x=>x.title),squadId:ref(p.squadId),commanderId:ids.includes(p.commanderId)&&agents.find(a=>a.id===p.commanderId)?.role==='commander'?p.commanderId:'',agentIds:[...new Set(ids)],sprints,features,logs:arr(p.logs,500).filter(l=>l&&typeof l==='object').map(l=>({id:keepId(l.id,'event'),at:date(l.at),agentId:ref(l.agentId)||null,type:['system','plan','agent','handoff','review'].includes(l.type)?l.type:'system',message:str(l.message,3000),simulated:l.simulated!==false})),handoffs:arr(p.handoffs,500).filter(h=>h&&agentIds.has(h.from)&&agentIds.has(h.to)).map(h=>({id:keepId(h.id,'handoff'),at:date(h.at),from:h.from,to:h.to,featureId:ref(h.featureId),context:str(h.context,10000),manual:!!h.manual,simulated:h.simulated!==false})),createdAt:date(p.createdAt)};
 });
 projects.forEach(p=>ensureSetup(p,wsLang));
 // Project folders stay as saved when valid and unique; older backups get one derived from code and name.
 {const taken=[];projects.forEach(p=>{if(!validFolder(p.folder)||taken.includes(p.folder))p.folder=projectFolderName(p,taken);taken.push(p.folder);});}
 // Squads: named teams with a mandatory commander. Backups without squads are migrated (one squad per distinct project team).
 const cmdIds=agents.filter(a=>a.role==='commander').map(a=>a.id),isCmd=a=>cmdIds.includes(a);
 const roleOfId=x=>agents.find(a=>a.id===x)?.role;
 // Slots: commander (role commander), ADR (architect), PRD (po) and operators (any other role); old squads are derived from their members.
 const fixSquad=q=>{const pool=[...new Set([q.commanderId,q.adrId,q.prdId,...(q.operatorIds||[]),...(q.agentIds||[])].filter(a=>agentIds.has(a)))];
  const c=roleOfId(q.commanderId)==='commander'?q.commanderId:(pool.find(isCmd)||cmdIds[0]||''),adr=roleOfId(q.adrId)==='architect'?q.adrId:(pool.find(a=>roleOfId(a)==='architect')||''),prd=roleOfId(q.prdId)==='po'?q.prdId:(pool.find(a=>roleOfId(a)==='po')||'');
  const operatorIds=[...new Set((q.operatorIds&&q.operatorIds.length?q.operatorIds:pool).filter(a=>agentIds.has(a)&&![c,adr,prd].includes(a)&&!isCmd(a)))];
  return{...q,commanderId:c,adrId:adr,prdId:prd,operatorIds,agentIds:[...new Set([c,adr,prd,...operatorIds].filter(Boolean))]};};
 const squads=arr(raw.squads,30).filter(q=>q&&typeof q==='object').map(q=>fixSquad({id:validId(q.id),name:(str(q.name,60).trim()||'SQUAD').toUpperCase(),commanderId:ref(q.commanderId),adrId:ref(q.adrId),prdId:ref(q.prdId),operatorIds:arr(q.operatorIds,80).map(ref),agentIds:arr(q.agentIds,80).map(ref),createdAt:date(q.createdAt)}));
 const sameTeam=(q,p)=>q.commanderId===p.commanderId&&q.agentIds.length===p.agentIds.length&&p.agentIds.every(a=>q.agentIds.includes(a));
 projects.forEach(p=>{
  let q=squads.find(x=>x.id===p.squadId)||squads.find(x=>sameTeam(x,p));
  if(!q&&(!Array.isArray(raw.squads)||!squads.length)&&squads.length<30){const base=('SQUAD '+p.name.toUpperCase()).slice(0,54);let name=base,n=2;while(squads.some(x=>x.name===name))name=base+' '+n++;q=fixSquad({id:id('squad'),name,commanderId:p.commanderId,agentIds:p.agentIds,createdAt:p.createdAt});squads.push(q);}
  q=q||squads[0];p.squadId=q.id;p.agentIds=[...q.agentIds];p.commanderId=isCmd(q.commanderId)?q.commanderId:'';
  p.features.forEach(f=>{if(f.route.some(a=>!q.agentIds.includes(a))&&!['done','review'].includes(f.status)){f.route=[];f.status='backlog';}});
 });
 const projectId=projects.some(p=>p.id===raw.projectId)?raw.projectId:projects[0].id;
 const rawLib=raw.conventionLibrary&&typeof raw.conventionLibrary==='object'?raw.conventionLibrary:{};
 const conventionLibrary={templates:arr(rawLib.templates,60).filter(t=>t&&typeof t==='object'&&typeof t.content==='string').map(t=>({id:ref(t.id)||id('ctpl'),name:str(t.name,60).trim()||'Template',family:Object.hasOwn(CONVENTION_FAMILIES,t.family)?t.family:'general',content:str(t.content,20000),createdAt:date(t.createdAt)})),subsets:arr(rawLib.subsets,60).filter(t=>t&&typeof t==='object'&&typeof t.content==='string').map(t=>({id:ref(t.id)||id('csub'),name:str(t.name,60).trim()||'Subset',content:str(t.content,8000),createdAt:date(t.createdAt)}))};
 return{version:2,agents,conventionLibrary,squads,projects,projectId,settings:{lang:wsLang,motion:raw.settings?.motion!==false,stepMs:[600,1000,1800,3200].includes(raw.settings?.stepMs)?raw.settings.stepMs:1800,squadView:raw.settings?.squadView==='office'?'office':'city',cityShape:raw.settings?.cityShape==='planet'?'planet':'flat',mapQuality:raw.settings?.mapQuality==='low'?'low':'high',squadNodes:raw.settings?.squadNodes==='photo'?'photo':'icon',catalogVersion,teamsChat:Number.isInteger(raw.settings?.teamsChat)&&raw.settings.teamsChat>=280&&raw.settings.teamsChat<=1600?raw.settings.teamsChat:0,opsChat:Number.isInteger(raw.settings?.opsChat)&&raw.settings.opsChat>=280&&raw.settings.opsChat<=1600?raw.settings.opsChat:0,runtime:normalizeRuntime(raw.settings?.runtime)}};
}
/* Saved copy. Served by the bridge, the page gets the workspace from its SQLite database (data/squad.db) in #squad-disk and every
   save() also goes there (diskFlush,
   debounced); the disk is the shared truth and localStorage a cache. STORE_DISK = {rev, pending} per browser: the disk rev the copy
   was built on and whether it holds saves the disk never got (bridge down, page with an old token). Boot takes the disk, unless the
   browser has pending saves on top of that same rev; when both changed (or the browser copy predates disk sync and differs), the one
   with the latest activity (wsActivity) wins and the other becomes a saved version. A stale page gets 409 on write (diskConflict). */
export const STORE_DISK=STORE+'.disk';
export const diskSync={on:false,rev:'',path:'',savedAt:'',status:'',error:'',last:'',json:null,timer:null,busy:false,again:false,force:false,backup:null,notice:'',fromDisk:false,setup:false,localCopy:null};
export function wsActivity(w){let t=0;const at=v=>{const n=Date.parse(v);if(n>t)t=n;};for(const p of Array.isArray(w?.projects)?w.projects:[]){at(p?.createdAt);(Array.isArray(p?.logs)?p.logs:[]).forEach(l=>at(l?.at));(Array.isArray(p?.features)?p.features:[]).forEach(f=>(Array.isArray(f?.outputs)?f.outputs:[]).forEach(o=>at(o?.at)));}(Array.isArray(w?.squads)?w.squads:[]).forEach(q=>at(q?.createdAt));return t;}
export let state,storageAvailable=true,loadNotice='';
export function invalidateUiShells(){
 for(const k of Object.keys(opsSig))delete opsSig[k];
 if(typeof document==='undefined')return;
 for(const sel of ['#projectsView','#squadsView','#opsChat']){const el=$(sel);if(el)el.innerHTML='';}
 if(ui?.opsChat)ui.opsChat.pid='';
}
export const RUN_STATES=Object.freeze(['working','waiting','done','error','disconnected','unknown']);
export const STREAM_SILENCE_MS=30000;
export function silenceThresholdMs(){const n=Number(ui?.silenceThresholdMs);return Number.isFinite(n)&&n>=50?n:STREAM_SILENCE_MS;}
export function silentDurationMs(ts,now=Date.now()){return Number.isFinite(ts)&&ts>0?Math.max(0,now-ts):0;}
export function isStreamSilent(ts,now=Date.now()){return Number.isFinite(ts)&&ts>0&&now-ts>=silenceThresholdMs();}
export function setLastRun(next){ui.lastRun=next?{...next}:null;}
export function lastRunOf(p=project()){if(!p)return null;if(ui?.lastRun&&ui.lastRun.projectId===p.id)return ui.lastRun;return ui?.serverLastRuns?.[p.id]||null;}
export function setServerLastRun(projectId,next){
 if(!ui||!projectId)return;ui.serverLastRuns??={};
 if(next){ui.serverLastRuns[projectId]={...next};if(projectId===state?.projectId)ui.lastRun={...next};}
 else{delete ui.serverLastRuns[projectId];if(ui.lastRun?.projectId===projectId)ui.lastRun=null;}
}
export function runnerOf(p=project()){
 if(!p)return null;
 if(runner&&(!runner.projectId||runner.projectId===p.id)&&p.id===state?.projectId)return runner;
 return ui?.serverRunners?.[p.id]||null;
}
export function hasAnyRunner(){return!!runner||Object.keys(ui?.serverRunners||{}).length>0;}
export function syncActiveProjectRunner(){
 if(!ui)return runner;
 if(runner&&!runner.server)return runner;
 runner=ui.serverRunners?.[state?.projectId]||null;
 return runner;
}
export function setServerRunner(projectId,next){
 if(!ui||!projectId)return;ui.serverRunners??={};
 if(next)ui.serverRunners[projectId]={...next,server:true,projectId};
 else delete ui.serverRunners[projectId];
 if(projectId===state?.projectId&&(!runner||runner.server))runner=ui.serverRunners[projectId]||null;
}
export function orphanOf(p=project()){return(p&&ui?.orphanedRuns?.[p.id])||null;}
export function setOrphanRun(projectId,next){if(!ui||!projectId)return;if(!ui.orphanedRuns)ui.orphanedRuns={};if(next)ui.orphanedRuns[projectId]={...next};else delete ui.orphanedRuns[projectId];}
export function setState(next){const prev=lang();state=next;if(ui){ui.lastRun=null;ui.orphanedRuns={};ui.orphanProceed=null;}setLang(state?.settings?.lang);if(lang()!==prev)invalidateUiShells();applyShellI18n();syncActiveProjectRunner();}
export function setStorageAvailable(v){storageAvailable=v;}
export function setLoadNotice(v){loadNotice=v;}
export function setRunner(next){runner=next;if(ui&&state?.projectId&&runner?.server)ui.serverRunners[state.projectId]=runner;}
export function setTimer(next){timer=next;}
export let bootMemory=null,bootRunner=null;
export function initState(){
let bootNotice=null,syncNoticeKey='';
{const el=document.getElementById('squad-runner');try{bootRunner=el?JSON.parse(el.textContent):null;}catch{}el?.remove();}
const livePids=new Set((Array.isArray(bootRunner?.runners)?bootRunner.runners:[]).map(r=>r?.projectId).filter(Boolean));
{
 const el=document.getElementById('squad-disk');let tag=null;try{tag=el?JSON.parse(el.textContent):null;}catch{}el?.remove();
 let saved=null,meta=null,local=null;try{saved=localStorage.getItem(STORE);meta=JSON.parse(localStorage.getItem(STORE_DISK)||'null');}catch{}if(saved)try{local=JSON.parse(saved);}catch{}
 const disk=tag?.workspace&&typeof tag.workspace==='object'?tag.workspace:null;let raw=local;
 // No database yet (first start on this machine): nothing loads or saves until the person picks how to start (openDbSetup); the
 // example only fills the screen behind the dialog, and this browser's copy, if any, is offered there and kept untouched.
 if(tag?.setup){Object.assign(diskSync,{setup:true,path:String(tag.path||''),localCopy:local});raw=null;}
 else if(tag){
  Object.assign(diskSync,{on:true,rev:String(tag.rev||''),path:String(tag.path||''),savedAt:String(tag.savedAt||'')});
  if(tag.error)bootNotice=['disk.loadReadErr',{error:tag.error}];
  if(!disk||!local)raw=disk||local;
  else if(livePids.size>0||JSON.stringify(disk)===saved||meta&&!meta.pending)raw=disk;
  else if(!(meta?.pending&&meta.rev===diskSync.rev)){
   if(wsActivity(local)>wsActivity(disk)){diskSync.force=true;syncNoticeKey='disk.localNewer';}
   else{raw=disk;diskSync.backup=saved;syncNoticeKey='disk.diskNewer';}
  }
 }
 for(const w of diskSync.setup?[]:[raw,raw===local?disk:local])if(w&&!state)try{state=normalizeWorkspace(w,{keepRunning:w===disk?livePids:null});raw=w;}catch(error){if(w===disk)Object.assign(diskSync,{force:true,backup:null,notice:''});else if(!tag)storageAvailable=false;syncNoticeKey='';bootNotice=['disk.restoreErr',{whereKey:w===disk?'disk.whereDb':'disk.whereBrowser',error:error.message}];}
 if(!state){state=seedWorkspace();raw=null;}
 diskSync.fromDisk=!!raw&&raw===disk;
 // A saved workspace from before the setup rule gets its F00 on this load: written at once, so its id stays the same.
 diskSync.migrated=diskSync.fromDisk&&!disk.projects.every(p=>Array.isArray(p?.features)&&p.features.some(f=>f?.setup===true));
 if(raw?.projects?.some?.(p=>!livePids.has(p?.id)&&p?.features?.some?.(f=>f?.status==='running'))&&!bootNotice)bootNotice=['disk.interrupted'];
}
// Operation rooms and chats saved by the bridge (#squad-memory): rooms hydrate lazily in roomOf, chats fill ui right below.
{const el=document.getElementById('squad-memory');try{bootMemory=el?JSON.parse(el.textContent):null;}catch{}el?.remove();}
// Template agents keep no copy of their identity photo: a stored copy of the current preset photo becomes "Automatic" (it follows TEMPLATE_AVATARS).
state.agents.forEach(a=>{const k=templateAvatarKey(a);if(k&&a.image&&PORTRAITS[TEMPLATE_AVATARS[k]]===a.image)a.image='';});
 ui.selectedId=state.projects.find(p=>p.id===state.projectId)?.commanderId||state.agents[0]?.id;
 setLang(state.settings?.lang);
 if(bootRunner){
  ui.serverRunners={};ui.serverLastRuns={};
  for(const r of Array.isArray(bootRunner.runners)?bootRunner.runners:[])if(r?.projectId)ui.serverRunners[r.projectId]={...r,server:true};
  for(const [pid,lr] of Object.entries(bootRunner.lastRuns||{}))if(lr)ui.serverLastRuns[pid]={...lr};
  runner=ui.serverRunners[state.projectId]||null;
  if(ui.serverLastRuns[state.projectId])ui.lastRun={...ui.serverLastRuns[state.projectId]};
 }
 if(syncNoticeKey)diskSync.notice=t(syncNoticeKey);
 if(bootNotice){
  const [key,vars]=bootNotice;
  loadNotice=vars?.whereKey?t(key,{where:t(vars.whereKey),error:vars.error}):t(key,vars);
 }
}
export const ui={dismissedId:null,squadSel:null,squadDraft:null,squadPick:null,squadSlotPending:null,squadFlash:null,opsNew:null,opsFeature:null,opsFeatureDraft:null,opsPlan:null,opsFeatView:'list',opsLast:{scope:'fullstack',priority:'P1',sprintId:''},sprintOpen:{},selectedId:null,view:'home',lastView:'home',focus:false,modal:null,returnFocus:null,draft:null,pendingPlan:null,confirm:null,featureQuery:'',logFilter:'all',bridge:{online:false,checked:false,version:null,error:null,models:null,account:null,modelsAt:0,runner:false},opsChat:{open:false,min:false,unread:0,pid:''},consoles:[],consoleId:null,lastRun:null,serverRunners:{},serverLastRuns:{},follow:false,attnFilter:'all',orphanedRuns:{},orphanProceed:null,silenceThresholdMs:0,reconnectRetries:3,reconnectDelayMs:350,settingsTab:'workspace',settingsScope:'user',settingsFile:null};
if(bootMemory?.chats){ui.featureChats=bootMemory.chats.feature||{};ui.agentChats=bootMemory.chats.agent||{};ui.docChats=bootMemory.chats.doc||{};}
export let runner=null,timer=null;
export const project=()=>state.projects.find(p=>p.id===state.projectId)||state.projects[0];
export const agentById=id=>state.agents.find(a=>a.id===id);
export const featureById=id=>project().features.find(f=>f.id===id);
export const squad=()=>project().agentIds.map(agentById).filter(Boolean);
export const autoPortrait=a=>templatePortrait(a)||rolePortrait(a.role);
export const portrait=a=>a.image||autoPortrait(a);
export function activeFeatures(p=project()){
 const r=runnerOf(p);if(!r||!p)return[];
 if(Array.isArray(r.active)&&r.active.length)return r.active.map(s=>p.features.find(f=>f.id===s.featureId)).filter(Boolean);
 if(r.featureId){const f=p.features.find(x=>x.id===r.featureId);return f?[f]:[];}
 return p.features.filter(f=>f.status==='running'&&f.currentAgentId);
}
export const activeFeature=()=>activeFeatures()[0]||null;
export const activeAgents=(p=project())=>activeFeatures(p).map(f=>f.currentAgentId).filter(Boolean);
export const activeAgent=()=>activeAgents()[0]||null;
export const stageMeta=stage=>AGENT_STAGES[stage]||AGENT_STAGES.discovery;
export function adoptServerProject(projectId,projData,rev='',savedAt='',prevRev=''){
 if(!state||!projData)return;
 const idx=state.projects.findIndex(p=>p.id===projectId);
 if(idx<0)return;
 const hasUnsaved=diskSync.busy||diskSync.timer!==null||(diskSync.json!=null&&diskSync.json!==diskSync.last);
 state.projects[idx]=projData;
 syncActiveProjectRunner();
 const nextJson=JSON.stringify(state);
 try{localStorage.setItem(STORE,nextJson);}catch{}
 if(hasUnsaved){
  // Keep local unsaved edits queued with the merged server project; never cancel the timer, mark unsaved data as `last`, or advance `rev`.
  if(diskSync.on){
   diskSync.json=nextJson;
   diskMeta(true);
   if(diskSync.busy)diskSync.again=true;
   else if(!diskSync.timer)diskSync.timer=setTimeout(diskFlush,250);
  }
  return;
 }
 // Only advance `rev` and `last` when this server write followed directly from our known `diskSync.rev` (no unseen edits from other tabs).
 if(rev&&prevRev&&diskSync.rev===String(prevRev)){
  diskSync.rev=String(rev);
  if(savedAt)diskSync.savedAt=String(savedAt);
  diskSync.last=nextJson;
  diskSync.json=null;
  diskMeta(false);
 }
}
export function save(){if(diskSync.setup)return;const json=JSON.stringify(state);try{localStorage.setItem(STORE,json);storageAvailable=true;}catch(error){if(storageAvailable&&!diskSync.on)toast(t('storage.fullToast'),'error');storageAvailable=false;}diskQueue(json);updateStorage();}
export function updateStorage(){const el=$('#storageState');if(!el)return;const off=diskSync.on&&diskSync.status==='error';el.innerHTML=!storageAvailable&&(!diskSync.on||off)?t('storage.none'):off?t('storage.browserOnly',{reason:t(diskSync.error==='token'?'storage.reloadPage':'storage.diskUnavailable')}):'';}
// Disk writes (see diskSync): the latest JSON goes out 250 ms after the last save, one request at a time, built on diskSync.rev.
export function diskMeta(pending){try{localStorage.setItem(STORE_DISK,JSON.stringify({rev:diskSync.rev,pending}));}catch{}}
export function diskQueue(json){if(!diskSync.on||json===diskSync.last)return;diskSync.json=json;diskMeta(true);clearTimeout(diskSync.timer);diskSync.timer=setTimeout(diskFlush,250);}
export async function diskFlush(leaving=false){
 clearTimeout(diskSync.timer);diskSync.timer=null;if(diskSync.busy){diskSync.again=true;return;}
 const json=diskSync.json;if(json==null||json===diskSync.last)return;
 diskSync.busy=true;let status=0,conflict=false;
 try{
  if(diskSync.backup){await bridgeFetch('/api/workspace/backups',{method:'POST',body:diskSync.backup});diskSync.backup=null;}
  const res=await fetch(`/api/workspace?base=${encodeURIComponent(diskSync.rev)}${diskSync.force?'&force=1':''}`,{method:'PUT',keepalive:leaving&&json.length<60000,headers:{'content-type':'application/json','x-squad-token':BRIDGE_TOKEN},body:json});
  status=res.status;let body={};try{body=await res.json();}catch{}
  if(status===409)conflict=true;
  else{
   if(!res.ok||body.ok===false)throw Error(body.error||t('bridge.err.http',{status}));
   Object.assign(diskSync,{rev:body.rev,savedAt:body.savedAt,path:body.path||diskSync.path,last:json,status:'ok',error:'',force:false});diskMeta(diskSync.json!==json);
   if(diskSync.notice){toast(diskSync.notice);diskSync.notice='';}
  }
 }catch(error){
  const first=diskSync.status!=='error';diskSync.status='error';diskSync.error=status===401?'token':error.message;
  if(first)toast(status===401?t('disk.restarted'):t('disk.saveErr',{error:error.message}),'error');
  if(!leaving&&(!status||status>=500))diskSync.timer=setTimeout(diskFlush,10000);
 }finally{diskSync.busy=false;}
 updateStorage();
 if(conflict){diskSync.again=false;return diskConflict(json);}
 if(diskSync.again){diskSync.again=false;return diskFlush();}
}
function mergeChangedList(diskList,localList,baseList,skipIds=null){
 if(!baseList)return diskList;
 const baseMap=new Map(baseList.map(x=>[x.id,JSON.stringify(x)]));
 const localIds=new Set(localList.map(x=>x.id));
 const out=diskList.filter(x=>skipIds?.has(x.id)||localIds.has(x.id)||!baseMap.has(x.id));
 for(const item of localList){
  if(skipIds?.has(item.id))continue;
  const baseStr=baseMap.get(item.id);
  if(baseStr===undefined||JSON.stringify(item)!==baseStr){
   const i=out.findIndex(x=>x.id===item.id);
   if(i>=0)out[i]=item;else out.push(item);
  }
 }
 return out;
}
// Another tab or window (or the server runner) saved newer data. A browser-local run forces its data; when the server runner is active,
// adopt the server's live project progress while preserving local unsaved edits (3-way merged against `diskSync.last`).
export async function diskConflict(json){
 const serverActive=runner?.server||Object.keys(ui.serverRunners||{}).length>0;
 if(runner&&!serverActive){diskSync.force=true;diskSync.notice=t('disk.conflictLive');return diskFlush();}
 diskSync.busy=true;
 try{
  const d=await bridgeFetch('/api/workspace');if(!d.workspace)throw Error(d.error||t('disk.missing'));
  if(serverActive){
   let baseWs=null;try{if(diskSync.last)baseWs=JSON.parse(diskSync.last);}catch{}
   const liveSet=new Set(Object.keys(ui.serverRunners||{}));
   const next=normalizeWorkspace(d.workspace,{keepRunning:liveSet});
   if(state){
    if(!baseWs||JSON.stringify(state.settings)!==JSON.stringify(baseWs.settings))next.settings=JSON.parse(JSON.stringify(state.settings));
    if(baseWs&&JSON.stringify(state.conventionLibrary)!==JSON.stringify(baseWs.conventionLibrary))next.conventionLibrary=JSON.parse(JSON.stringify(state.conventionLibrary));
    if(baseWs){
     next.agents=mergeChangedList(next.agents,state.agents,baseWs.agents);
     next.squads=mergeChangedList(next.squads,state.squads,baseWs.squads);
     next.projects=mergeChangedList(next.projects,state.projects,baseWs.projects,liveSet);
    }
    if(state.projectId&&next.projects.some(p=>p.id===state.projectId))next.projectId=state.projectId;
   }
   const diskNormJson=JSON.stringify(normalizeWorkspace(d.workspace,{keepRunning:liveSet}));
   state=next;syncActiveProjectRunner();
   Object.assign(diskSync,{rev:d.rev,savedAt:d.savedAt,status:'ok',error:'',json:null,last:diskNormJson});
   const mergedJson=JSON.stringify(state);
   try{localStorage.setItem(STORE,mergedJson);}catch{}
   if(mergedJson!==diskSync.last)diskQueue(mergedJson);else diskMeta(false);
   render();return;
  }
  await bridgeFetch('/api/workspace/backups',{method:'POST',body:json}).catch(()=>{});
  adoptDisk(d);toast(t('disk.conflictAdopted'),'error');
 }catch(error){diskSync.status='error';diskSync.error=error.message;toast(t('disk.saveFail',{error:error.message}),'error');}
 finally{diskSync.busy=false;updateStorage();}
}
// Takes the disk version as is: it counts as already saved (last), so it is not written back and other tabs stay current.
export function adoptDisk(d){
 const liveSet=new Set(Object.keys(ui?.serverRunners||{}));
 const next=normalizeWorkspace(d.workspace,{keepRunning:liveSet});setState(next);
 Object.assign(diskSync,{rev:d.rev,savedAt:d.savedAt,status:'ok',error:'',json:null,last:JSON.stringify(state)});
 try{localStorage.setItem(STORE,diskSync.last);}catch{}diskMeta(false);
 if(!agentById(ui.selectedId))ui.selectedId=project().commanderId;if(ui.squadSel&&!squadById(ui.squadSel))ui.squadSel=null;render();
}
// A tab coming back (visible or focused) catches up with what other tabs or windows saved meanwhile, before the person edits there.
export async function diskRefresh(){
 if(ui.bridge.online&&!hasAnyRunner()&&!document.hidden&&Date.now()-(ui.bridge.modelsAt||0)>60000)loadClaudeModels(false);
 const idle=()=>diskSync.on&&diskSync.status!=='error'&&!diskSync.busy&&!diskSync.timer&&(diskSync.json==null||diskSync.json===diskSync.last)&&!hasAnyRunner()&&!document.hidden;
 if(!idle())return;
 try{const m=await bridgeFetch('/api/workspace?meta=1');if(!m.exists||m.rev===diskSync.rev||!idle())return;
  const d=await bridgeFetch('/api/workspace');if(!d.workspace||!idle())return;adoptDisk(d);toast(t('disk.refreshed'));}
 catch{}
}
export function log(message,type='system',agentId=null,p=project(),simulated=true){const entry={id:id('event'),at:nowISO(),agentId,type,message,simulated};p.logs.push(entry);if(p.logs.length>500)p.logs.splice(0,p.logs.length-500);return entry;}
export function recordHandoff(from,to,feature,context,manual=false){project().handoffs.push({id:id('handoff'),at:nowISO(),from,to,featureId:feature.id,context,manual,simulated:true});if(project().handoffs.length>500)project().handoffs.shift();log(t(manual?'log.handoffManual':liveMode()?'log.handoffLive':'log.handoffDemo',{from:agentById(from)?.name||t('log.sourceFallback'),to:agentById(to)?.name||t('log.targetFallback'),key:feature.key}),'handoff',from);}
export function guardMutation(){if(runnerOf()||hasAnyRunner()){toast(t('disk.guardRunning'),'error');return false;}return true;}
// Each project works in its own folder under the bridge's projects/ root. The name is set once, at creation: renaming keeps it.
export function validFolder(v){return typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v)&&!/^(con|prn|aux|nul|com\d|lpt\d)$/.test(v);}
export function projectFolderName(p,taken=[]){const slug=[slugOf(p.code),slugOf(p.name)].filter(Boolean).join('-').slice(0,72).replace(/-+$/,''),base=validFolder(slug)?slug:'project';let name=base,n=2;while(taken.includes(name))name=`${base}-${n++}`;return name;}
export function projectDirLabel(p=project()){const dir=ui.bridge.projectsDir;if(!p?.folder)return dir||'projects/';return dir?dir+(dir.includes('\\')?'\\':'/')+p.folder:'projects/'+p.folder;}
export function agentSlug(a){return slugOf(a.name)||'agent';}
/* PROJECTS page: operations list + inline briefing + features of the active operation.
   Each block re-renders only when the data it shows changes, so background renders never wipe what is being typed. */
export const opsSig={};
