import { SCOPES, TOOLS, roleLabel, roleShort } from './catalog.js';
import { agentSystemPrompt } from './conventions-ui.js';
import { $, E, clock, id, nowISO, splitList, toast } from './dom.js';
import { icon } from './icons.js';
import { agentEffort, setClaudeModels } from './models.js';
import { roomCalling, roomChrome, roomCtx, roomEvent, squadSubagents, startRun, stepRunOptions } from './runner.js';
import { DEFAULT_RUNTIME, agentById, featureById, log, normalizeRuntime, project, projectDirLabel, runner, save, sprintOf, squad, state, ui } from './state.js';
import { dbSetupStatusHTML, emptyPanel, refreshFeatureModal, render, showModal, versionWhen } from './views.js';

/* Claude Code bridge (server.js). The page talks to it only when it was served by the bridge. */
export const BRIDGE_TOKEN=document.querySelector('meta[name="squad-bridge-token"]')?.content||'';
export const runtime=()=>state.settings.runtime||(state.settings.runtime={...DEFAULT_RUNTIME});
export const liveMode=()=>runtime().mode==='claude'&&ui.bridge.online;
export const runTag=()=>liveMode()?'CLAUDE':'DEMO';
// Who ran it and where, for the bridge's run history (console > Histórico).
export function runMeta(p,a,f,kind){return{projectId:p?.id||null,agentId:a?.id||null,featureId:f&&f.id!=='new'?f.id:null,kind};}
export async function bridgeFetch(path,init={}){
 if(!BRIDGE_TOKEN)throw Error('Bridge indisponível. Inicie com "node server.js" e abra http://127.0.0.1:4317.');
 const res=await fetch(path,{...init,headers:{'content-type':'application/json','x-squad-token':BRIDGE_TOKEN,...(init.headers||{})}});
 let body={};try{body=await res.json();}catch{}
 if(!res.ok||body.ok===false)throw Object.assign(Error(body.error||`Bridge respondeu ${res.status}.`),{status:res.status});
 return body;
}
export async function loadClaudeModels(refresh=false){
 if(!BRIDGE_TOKEN)return null;
 try{
  const q=new URLSearchParams();if(runtime().claudePath)q.set('claudePath',runtime().claudePath);if(refresh)q.set('refresh','1');
  const d=await bridgeFetch('/api/claude/models'+(q.toString()?'?'+q:''));
  if(d.ok&&Array.isArray(d.models)){setClaudeModels(d.models,d.account);return d;}
 }catch{}
 return null;
}
export async function checkBridge(notify=false){
 if(!BRIDGE_TOKEN){ui.bridge={online:false,checked:true,version:null,error:'Página aberta sem o bridge.',models:null,account:null,modelsAt:0};renderIndicator();return ui.bridge;}
 try{
  const h=await bridgeFetch('/api/health'+(runtime().claudePath?'?claudePath='+encodeURIComponent(runtime().claudePath):''));
  ui.bridge={...ui.bridge,online:!!h.claudeVersion,checked:true,version:h.claudeVersion,path:h.claudePath,error:h.claudeError,defaultCwd:h.defaultCwd,projectsDir:h.projectsDir,home:h.home,platform:h.platform};
  bridgeFetch('/api/config',{method:'POST',body:JSON.stringify({concurrency:runtime().concurrency})}).catch(()=>{});
  if(h.claudeVersion)await loadClaudeModels(notify);
  if(notify)toast(h.claudeVersion?`Claude Code ${h.claudeVersion} conectado.`:`Bridge ativo, mas o Claude Code falhou: ${h.claudeError}`,h.claudeVersion?'ok':'error');
 }catch(error){ui.bridge={...ui.bridge,online:false,checked:true,version:null,error:error.message};if(notify)toast(error.message,'error');}
 const setupStatus=$('#dbSetupStatus');if(setupStatus)setupStatus.innerHTML=dbSetupStatusHTML();
 renderIndicator();if(!runner)render();return ui.bridge;
}
export function renderIndicator(){
 const el=$('#modeIndicator');if(!el)return;const live=liveMode(),b=ui.bridge,version=String(b.version||'').split(' ')[0];
 el.classList.toggle('live',live);el.classList.toggle('warn',b.online&&!live);el.classList.toggle('offline',!b.online);
 const status=!b.checked?'VERIFICANDO':live?`v${version} / ${runtime().permissionMode.toUpperCase()}`:b.online?`v${version} / EXECUÇÃO DESLIGADA`:BRIDGE_TOKEN?'NÃO ENCONTRADO':'NÃO CONECTADO';
 el.innerHTML=`<i></i>CLAUDE CODE / ${E(status)}`;
 el.title=live?`Claude Code ${b.version} em ${b.path}. Clique para configurar.`:(b.error||'Clique para configurar o Claude Code');
 const banner=$('#demoBanner'),ws=$('#workspace'),showDemo=b.checked&&!live;
 if(banner){
  banner.hidden=!showDemo;
  const txt=banner.querySelector('.demo-banner-text');
  if(txt)txt.textContent=b.online?'MODO DEMONSTRAÇÃO — EXECUÇÃO REAL DESLIGADA (DADOS SIMULADOS)':'MODO DEMONSTRAÇÃO — DADOS SIMULADOS (SEM BRIDGE ATIVO)';
 }
 if(ws){
  const had=ws.classList.contains('demo-mode');
  ws.classList.toggle('demo-mode',showDemo);
  if(had!==showDemo&&typeof dispatchEvent==='function'&&typeof Event==='function')dispatchEvent(new Event('resize'));
 }
}
/** Reads a text/event-stream through fetch (keeps the token in a header) and resolves on the exit event. */
export async function streamRun(runId,onEvent){
 const res=await fetch(`/api/runs/${encodeURIComponent(runId)}/events`,{headers:{'x-squad-token':BRIDGE_TOKEN}});
 if(!res.ok||!res.body)throw Error('Não foi possível acompanhar a execução.');
 const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='',exit=null;
 for(;;){
  const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});
  let cut;while((cut=buffer.indexOf('\n\n'))>=0){const chunk=buffer.slice(0,cut);buffer=buffer.slice(cut+2);const data=chunk.split('\n').filter(l=>l.startsWith('data: ')).map(l=>l.slice(6)).join('\n');if(!data)continue;let evt;try{evt=JSON.parse(data);}catch{continue;}onEvent(evt);if(evt.type==='exit')exit=evt;}
 }
 if(!exit)throw Error('Conexão com o bridge encerrada antes do fim da execução.');
 return exit;
}
export function runOptionsFor(a,r=runtime(),p=project()){
 const model=r.model||(a.model&&a.model!=='inherit'?a.model:'');
 const allowed=[...a.tools,...splitList(r.extraAllowedTools)];
 return{claudePath:r.claudePath,project:p?.folder||'',model,permissionMode:r.permissionMode,effort:agentEffort(a,r).effort,maxBudgetUsd:r.maxBudgetUsd,timeoutSec:r.timeoutSec,addDirs:splitList(r.addDirs),allowedTools:[...new Set(allowed)],tools:r.restrictTools?a.tools.filter(t=>TOOLS.includes(t)):undefined};
}
/* Command preview: mirrors the argument order built by server.js (startRun). */
export function claudeArgs(o,systemFile){
 const args=[['-p'],['--output-format','stream-json'],['--verbose'],['--permission-prompts','none']];
 if(systemFile)args.push(['--append-system-prompt-file',systemFile]);
 if(o.project)args.push(['--settings','squad.settings.json']);
 if(o.agents)args.push(['--agents','squad.agents.json']);
 if(o.forwardSubagents)args.push(['--forward-subagent-text']);
 if(o.model)args.push(['--model',o.model]);
 if(o.permissionMode)args.push(['--permission-mode',o.permissionMode]);
 if(o.effort)args.push(['--effort',o.effort]);
 if(o.maxBudgetUsd)args.push(['--max-budget-usd',String(Number(o.maxBudgetUsd))]);
 if(o.tools)args.push(['--tools',o.tools.join(',')]);
 if(o.allowedTools.length)args.push(['--allowedTools',o.allowedTools.join(',')]);
 for(const d of o.addDirs)args.push(['--add-dir',d]);
 return args;
}
export function shellQuote(value,shell){
 const v=String(value);if(/^[A-Za-z0-9_\-.:\\/=@,+]+$/.test(v))return v;
 return shell==='bash'?`'${v.replace(/'/g,`'\\''`)}'`:`'${v.replace(/'/g,"''")}'`;
}
export function commandPreview(a,r,shell){
 const o=stepRunOptions(a,project(),r).options,bin=r.claudePath||'claude',cwd=projectDirLabel(),slug=a.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'agente';
 const sys=agentSystemPrompt(a).trim()?`${slug}.system.md`:'',q=v=>shellQuote(v,shell),cont=shell==='bash'?' \\':' `';
 const flags=claudeArgs(o,sys).map(pair=>'  '+pair.map((t,i)=>i===0?`<b>${E(t)}</b>`:`<i>${E(q(t))}</i>`).join(' '));
 const lines=[`<em># ${E(a.name)} / ${E(roleLabel(a))} / modelo ${E(o.model||'padrão do Claude Code')} / limite ${E(o.timeoutSec)}s</em>`];
 lines.push(`<span>cd ${E(q(cwd))}</span>`);
 const head=shell==='bash'?`<span>${E(q(bin))}</span>`:`<span>Get-Content .\\${E(slug)}.prompt.md -Raw | ${bin.includes(' ')?'& ':''}${E(q(bin))}</span>`;
 const body=[head,...flags];
 const joined=body.map((l,i)=>i<body.length-1?l+cont:l);
 if(shell==='bash')joined[joined.length-1]+=` <span>&lt; ${E(slug)}.prompt.md</span>`;
 return lines.concat(joined).join('\n');
}
export function previewDraftRuntime(){const form=$('#runtimeForm');if(!form)return runtime();const d=new FormData(form),raw=Object.fromEntries(d.entries());raw.restrictTools=d.has('restrictTools');return normalizeRuntime(raw);}
export function refreshCommandPreview(){
 const out=$('#cmdPreview');if(!out)return;const a=agentById($('#cmdAgent')?.value)||agentById(ui.selectedId)||squad()[0];if(!a){out.innerHTML='<em># Nenhum agente no squad.</em>';return;}
 const shell=$('#cmdShell')?.value||'powershell',r=previewDraftRuntime();
 out.innerHTML=commandPreview(a,r,shell);
 const note=$('#cmdNote');if(note)note.textContent=r.mode==='demo'?'Modo demo: nenhum comando é executado. Este é o comando que rodaria no modo Claude Code real.':`O bridge envia o prompt da etapa por stdin e grava as instruções de ${a.name} em um arquivo temporário. Em squad.settings.json vai o claudeMdExcludes que tira o CLAUDE.md do SQUAD/CODE do contexto dos agentes. Para testar manualmente, crie ${a.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.prompt.md, .system.md e squad.settings.json.`;
}
export function commandPreviewHTML(){
 const team=squad(),sel=team.some(a=>a.id===ui.selectedId)?ui.selectedId:team[0]?.id,win=(ui.bridge.platform||navigator.platform||'').toLowerCase().startsWith('win');
 return`<div class="cmd-preview"><div class="cmd-preview-head"><span class="eyebrow">PREVIEW DA CHAMADA NO TERMINAL</span><div class="flex wrap"><select id="cmdAgent" aria-label="Agente do preview">${team.map(a=>`<option value="${E(a.id)}" ${a.id===sel?'selected':''}>${E(a.name)} / ${E(roleShort(a))}</option>`).join('')}</select><select id="cmdShell" aria-label="Shell do preview"><option value="powershell" ${win?'selected':''}>PowerShell</option><option value="bash" ${win?'':'selected'}>Bash</option></select><button type="button" class="btn ghost sm" data-action="cmd-copy">${icon('copy')}Copiar</button></div></div><pre id="cmdPreview" class="cmd-lines"></pre><span class="hint" id="cmdNote"></span></div>`;
}
export function buildStepPrompt(f,a,p){
 const route=f.route.map(id=>agentById(id)),next=route[f.step+1],clip=(t,n)=>t.length>n?t.slice(0,n)+'\n[...]':t,sp=sprintOf(f,p);
 const brief=f.briefs?.length===f.route.length?f.briefs[f.step]:'',mates=Object.entries(squadSubagents(a,p).keys).map(([key,id])=>{const m=agentById(id);return`- ${key}: ${m.name}, ${roleLabel(m)}`;});
 const deps=f.dependencies.map(id=>p.features.find(x=>x.id===id)).filter(Boolean).map(d=>{const last=[...d.outputs].reverse().find(o=>!o.error);return`- ${d.key} / ${d.title}${last?`\n  Entrega aprovada (${agentById(last.agentId)?.name||'agente'}):\n  ${clip(last.text,2000).replace(/\n/g,'\n  ')}`:''}`;}).join('\n');
 const previous=f.outputs.slice(f.runStart??f.outputs.length).filter(o=>!o.error).slice(-4).map(o=>`### ${agentById(o.agentId)?.name||'Agente'} (${agentById(o.agentId)?roleLabel(agentById(o.agentId)):''})\n${clip(o.text,6000)}`).join('\n\n');
 return[
  `# Operação ${p.code}: ${p.name}`,
  `## Briefing do projeto\n${p.briefing||'(sem briefing)'}`,
  `## Sua atribuição\nVocê é ${a.name}, ${roleLabel(a)}. Etapa ${f.step+1} de ${f.route.length} da rota: ${route.map(x=>x?.name||'?').join(' > ')}.`,
  `## Feature ${f.key}: ${f.title}\nPrioridade: ${f.priority} / Área: ${SCOPES[f.scope]}${sp?` / Sprint: ${sp.name}${sp.goal?`\nObjetivo da sprint: ${sp.goal}`:''}`:''}\n\nEscopo:\n${f.description||'(não detalhado)'}\n\nCritérios de aceitação:\n${f.criteria}`,
  deps?`## Dependências já aprovadas\n${deps}`:'',
  f.context?`## Contexto de handoff registrado\n${clip(f.context,6000)}`:'',
  f.reworkNotes?`## Ajustes solicitados pelo operador\n${clip(f.reworkNotes,4000)}`:'',
  previous?`## Entregas anteriores nesta rota\n${previous}`:'',
  brief?`## Instrução do comandante para você\n${brief}`:'',
  mates.length?`## Colegas que você pode chamar\nUse a ferramenta Agent com subagent_type igual ao identificador para pedir a um colega uma decisão, uma revisão ou uma parte que é da especialidade dele. Explique no pedido o que precisa e o contexto. O colega trabalha na mesma pasta, com as ferramentas dele, e devolve a resposta para você. Não delegue a sua etapa inteira.\n${mates.join('\n')}`:'',
  `## Entrega esperada\nSiga rigorosamente o guia de convenções e boas práticas anexado às suas instruções. Trabalhe na pasta desta operação, que é o diretório de trabalho atual (projects/${p.folder}): todo código, teste e documento da implementação fica dentro dela, e nada fora dela deve ser criado ou alterado. Execute a sua parte respeitando o seu papel. Não declare testes ou verificações que não executou.\n${next?`Ao terminar, responda com um resumo de handoff para ${next.name} (${roleLabel(next)}): o que foi feito, arquivos alterados, decisões, pendências e o próximo passo.`:'Você é a última etapa. Responda com um relatório para a revisão humana: o que foi entregue, arquivos alterados, evidências de verificação executadas, lacunas e riscos.'}\nResponda em português do Brasil.`
 ].filter(Boolean).join('\n\n');
}
export function newConsole(meta){const c={id:meta.runId||id('console'),lines:[],status:'running',startedAt:nowISO(),...meta};ui.consoles.push(c);if(ui.consoles.length>12)ui.consoles.shift();ui.consoleId=c.id;return c;}
export function consoleLine(c,kind,text){c.lines.push({kind,text:String(text).slice(0,6000),at:nowISO()});if(c.lines.length>1500)c.lines.splice(0,c.lines.length-1500);scheduleConsoleRefresh();}
export function describeTool(block){const input=block.input||{};const hint=input.command||input.file_path||input.path||input.pattern||input.url||input.query||input.description||Object.values(input).find(v=>typeof v==='string')||'';return`${block.name}${hint?'  '+String(hint).replace(/\s+/g,' ').slice(0,160):''}`;}
export function handleRunEvent(c,evt){
 if(evt.type==='bridge'&&evt.subtype==='spawned')consoleLine(c,'cmd',`$ claude ${evt.args.join(' ')}\n  cwd: ${evt.cwd} / pid ${evt.pid}`);
 else if(evt.type==='bridge')consoleLine(c,'warn',evt.subtype==='timeout'?`Tempo limite de ${evt.timeoutSec}s atingido. Encerrando processo.`:'Cancelamento solicitado.');
 else if(evt.type==='system'&&evt.subtype==='init'){c.sessionId=evt.session_id;consoleLine(c,'sys',`sessão ${evt.session_id} / modelo ${evt.model||'?'} / permissão ${evt.permissionMode||'?'} / ${evt.tools?.length??0} ferramentas`);}
 else if(evt.type==='assistant')for(const b of evt.message?.content||[]){if(b.type==='text'&&b.text.trim())consoleLine(c,'text',b.text);else if(b.type==='tool_use')consoleLine(c,'tool',describeTool(b));}
 else if(evt.type==='user')for(const b of evt.message?.content||[]){if(b.type==='tool_result'&&b.is_error)consoleLine(c,'error',typeof b.content==='string'?b.content.slice(0,600):'Falha na ferramenta.');}
 else if(evt.type==='result'){c.costUsd=evt.total_cost_usd??null;if(evt.permission_denials?.length)consoleLine(c,'warn',`Permissões negadas: ${evt.permission_denials.map(d=>d.tool_name).join(', ')}. Ajuste ferramentas ou o modo de permissão.`);}
 else if(evt.type==='stderr'&&evt.text.trim())consoleLine(c,'dim',evt.text.trim());
 else if(evt.type==='raw')consoleLine(c,'dim',evt.text);
 else if(evt.type==='exit'){c.status=evt.status;c.costUsd=evt.costUsd??c.costUsd;consoleLine(c,evt.isError?'error':'ok',evt.isError?`FALHOU: ${evt.error}`:`CONCLUÍDO em ${evt.durationMs?Math.round(evt.durationMs/1000)+'s':'?'} / ${evt.numTurns??'?'} turnos / US$ ${(evt.costUsd??0).toFixed(4)}`);}
}
export let consoleFrame=0;
export function scheduleConsoleRefresh(){if(consoleFrame||ui.modal!=='console')return;consoleFrame=requestAnimationFrame(()=>{consoleFrame=0;refreshConsole();});}
export function consoleHTML(c){
 if(!c)return emptyPanel('Nenhuma execução ainda','Distribua as features e inicie a operação, ou faça um spawn individual com o bridge conectado.');
 return`<div class="console-meta"><span class="tag ${c.status==='running'?'accent':''}">${E(c.status.toUpperCase())}</span><span>${E(agentById(c.agentId)?.name||'AGENTE')} / ${E(featureById(c.featureId)?.key||'')}</span>${c.sessionId?`<span>SESSÃO ${E(c.sessionId.slice(0,8))}</span>`:''}${c.costUsd!=null?`<span>US$ ${Number(c.costUsd).toFixed(4)}</span>`:''}</div><div class="console-lines" id="consoleLines">${c.lines.map(l=>`<div class="console-line ${l.kind}"><time>${clock(l.at)}</time><pre>${E(l.text)}</pre></div>`).join('')||'<div class="console-line dim"><pre>Aguardando saída do processo...</pre></div>'}</div>`;
}
export function consoleTabsHTML(){const current=ui.consoleId||ui.consoles.at(-1)?.id;return ui.consoles.slice().reverse().map(c=>`<button class="btn sm ${c.id===current?'white':'ghost'}" data-action="console-pick" data-id="${E(c.id)}">${E(agentById(c.agentId)?.name||'AGENTE')} / ${E(featureById(c.featureId)?.key||'')} ${c.status==='running'?'&bull;':''}</button>`).join('')||'<span class="hint">Sem execuções nesta sessão.</span>';}
export function refreshConsole(){
 if(ui.modal!=='console')return;const root=$('#consoleRoot');if(!root)return;const lines=$('#consoleLines'),stick=!lines||lines.scrollHeight-lines.scrollTop-lines.clientHeight<60;
 const tabs=$('#consoleTabs'),html=consoleTabsHTML();if(tabs&&tabs.dataset.html!==html){tabs.innerHTML=html;tabs.dataset.html=html;}
 root.innerHTML=ui.consoleHistory?consoleHistoryHTML(ui.consoleHistory):consoleHTML(ui.consoles.find(c=>c.id===ui.consoleId)||ui.consoles.at(-1));
 const next=$('#consoleLines');if(next&&stick)next.scrollTop=next.scrollHeight;
 const cancel=$('.modal-footer [data-action=stop]');if(cancel)cancel.hidden=!runner;
}
export function openConsole(consoleId){
 if(consoleId)ui.consoleId=consoleId;ui.consoleHistory=null;
 showModal('CONSOLE DO <span class="word-tag">CLAUDE CODE</span>',project().code+' / claude -p / STREAM-JSON',`<div class="modal-toolbar"><div class="flex wrap" id="consoleTabs"></div><div class="flex wrap">${BRIDGE_TOKEN?`<button class="btn ghost sm" data-action="console-history">${icon('clock')}Histórico</button>`:''}<button class="btn ghost sm" data-action="logs">${icon('radio')}Transmissões</button></div></div><div id="consoleRoot"></div>`,`<span class="footer-note">${liveMode()?'EXECUÇÃO REAL / '+E(projectDirLabel()):'BRIDGE DESCONECTADO'}</span><span class="grow"></span><button class="btn danger" data-action="stop" ${runner?'':'hidden'}>${icon('stop')}Encerrar operação</button>`,'wide','console');
 refreshConsole();
}
/* Run history from the bridge database: this operation's earlier runs (also from before a restart) replay into a console. */
export const RUN_KIND={step:'etapa',spawn:'spawn',plan:'plano',chat:'conversa',cowrite:'co-escrita',doc:'Agent Teams'};
export async function openConsoleHistory(){
 if(!BRIDGE_TOKEN)return toast('O histórico de execuções precisa do bridge.','error');
 try{const d=await bridgeFetch(`/api/runs?projectId=${encodeURIComponent(project().id)}&limit=40`);ui.consoleHistory=d.runs;refreshConsole();}
 catch(error){toast(error.message,'error');}
}
export function consoleHistoryHTML(list){return`<div class="console-history"><div class="console-history-head"><strong>HISTÓRICO DE EXECUÇÕES / ${E(project().code)}</strong><button class="btn ghost sm" data-action="console-history-close">${icon('close')}Fechar histórico</button></div>${list.length?list.map(r=>`<button class="console-run" data-action="console-replay" data-id="${E(r.id)}"><span class="tag ${r.status==='running'?'accent':''}">${E(String(r.status||'').toUpperCase())}</span><strong>${E(r.label||'Execução')}</strong><span>${E(RUN_KIND[r.kind]||'')}</span><time>${E(versionWhen(r.startedAt))}</time>${r.costUsd!=null?`<span>US$ ${Number(r.costUsd).toFixed(4)}</span>`:''}</button>`).join(''):emptyPanel('Sem execuções salvas','As execuções desta operação com o bridge aparecem aqui, inclusive as de sessões anteriores.')}</div>`;}
export async function replayRun(runId){
 const r=ui.consoleHistory?.find(x=>x.id===runId);ui.consoleHistory=null;
 if(ui.consoles.some(c=>c.id===runId)){ui.consoleId=runId;return refreshConsole();}
 const c=newConsole({runId,agentId:r?.agentId||null,featureId:r?.featureId||null,history:true});c.startedAt=r?.startedAt||c.startedAt;c.status=r?.status||'done';
 consoleLine(c,'sys',`Reprodução do histórico / ${r?.label||runId}`);refreshConsole();
 try{await streamRun(runId,evt=>handleRunEvent(c,evt));}catch(error){consoleLine(c,'error',error.message);}
 refreshConsole();
}
export async function executeLiveStep(f,a,p,owner){
 f.runStart??=f.outputs.length;
 const prompt=buildStepPrompt(f,a,p),{options,keys}=stepRunOptions(a,p),ctx=roomCtx(a,f,keys);
 if(f.resumeSessionId){
  if((f.outputs||[]).some(o=>o.agentId===a.id&&!o.simulated&&!o.error&&o.sessionId===f.resumeSessionId)){
   options.resume=f.resumeSessionId;
  }
  f.resumeSessionId=null;
 }
 let started;
 try{started=await bridgeFetch('/api/runs',{method:'POST',body:JSON.stringify({prompt,systemPrompt:agentSystemPrompt(a),label:`${a.name} / ${f.key}`,meta:runMeta(p,a,f,owner?.kind==='spawn'?'spawn':'step'),options})});}
 catch(error){return{error:error.message};}
 if(runner!==owner){bridgeFetch(`/api/runs/${started.runId}/cancel`,{method:'POST'}).catch(()=>{});return{cancelled:true};}
 owner.runId=started.runId;
 const c=newConsole({runId:started.runId,agentId:a.id,featureId:f.id});
 log(`${a.name}: claude -p iniciado para ${f.key} (${options.model||'modelo padrão'} / ${options.permissionMode}).`,'agent',a.id,p);p.logs.at(-1).simulated=false;save();render();refreshFeatureModal();refreshConsole();
 try{const exit=await streamRun(started.runId,evt=>{handleRunEvent(c,evt);if(runner===owner)roomEvent(ctx,evt);});exit.room=ctx;return exit;}
 catch(error){c.status='error';consoleLine(c,'error',error.message);return{error:error.message};}
 finally{if(owner.runId===started.runId)owner.runId=null;ctx.calls.forEach(id=>roomCalling.delete(id));roomChrome();}
}

