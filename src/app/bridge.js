import { SCOPES, TOOLS, roleLabel, roleShort } from './catalog.js';
import { agentSystemPrompt } from './conventions-ui.js';
import { $, E, clock, id, nowISO, splitList, toast } from './dom.js';
import { icon } from './icons.js';
import { scopeLabel, t } from './i18n.js';
import { agentEffort, setClaudeModels } from './models.js';
import { applyServerRoomEvent, roomCalling, roomChrome, roomCtx, roomEvent, squadSubagents, startRun, stepRunOptions } from './runner.js';
import { DEFAULT_RUNTIME, adoptServerProject, agentById, featureById, hasAnyRunner, isStreamSilent, log, normalizeRuntime, orphanOf, project, projectDirLabel, runner, save, setLastRun, setOrphanRun, setServerLastRun, setServerRunner, silenceThresholdMs, silentDurationMs, sprintOf, squad, state, syncActiveProjectRunner, ui } from './state.js';
import { dbSetupStatusHTML, emptyPanel, refreshFeatureModal, render, showModal, versionWhen } from './views.js';

/* Claude Code bridge (server.js). The page talks to it only when it was served by the bridge. */
export const BRIDGE_TOKEN=document.querySelector('meta[name="squad-bridge-token"]')?.content||'';
export const runtime=()=>state.settings.runtime||(state.settings.runtime={...DEFAULT_RUNTIME});
export const liveMode=()=>runtime().mode==='claude'&&ui.bridge.online;
export const serverRunnerMode=()=>liveMode()&&!!ui.bridge.runner;
export const runTag=()=>liveMode()?'CLAUDE':'DEMO';
// Who ran it and where, for the bridge's run history (console > History).
export function runMeta(p,a,f,kind){return{projectId:p?.id||null,agentId:a?.id||null,featureId:f&&f.id!=='new'?f.id:null,kind};}
export async function bridgeFetch(path,init={}){
 if(!BRIDGE_TOKEN)throw Error(t('bridge.err.unavailable'));
 const res=await fetch(path,{...init,headers:{'content-type':'application/json','x-squad-token':BRIDGE_TOKEN,...(init.headers||{})}});
 let body={};try{body=await res.json();}catch{}
 if(!res.ok||body.ok===false)throw Object.assign(Error(body.error||t('bridge.err.http',{status:res.status})),{status:res.status,body});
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
/* Boot-time recovery: if the browser reloaded while a standalone step/spawn/plan process was still alive on the bridge (not owned by
   the autonomous server runner), restore its orphan record from GET /api/runs so the UI surfaces Re-attach / Cancel. */
export const RELOAD_REPLAY_TAIL=100;
export async function hydrateOrphanRuns(){
 if(!BRIDGE_TOKEN)return 0;
 let d;try{d=await bridgeFetch('/api/runs?limit=50');}catch{return 0;}
 if(!Array.isArray(d?.runs))return 0;
 let found=0;
 for(const r of d.runs){
  if(r?.managed)continue;
  if(!(r?.alive||r?.status==='running')||!['step','spawn','plan'].includes(r.kind))continue;
  if(ui.serverRunners?.[r.projectId])continue;
  if(runner&&(r.id===runner.runId||r.id===runner.planRunId))continue;
  const p=state?.projects?.find(x=>x.id===r.projectId);
  if(!p||orphanOf(p))continue;
  const f=r.featureId?p.features.find(x=>x.id===r.featureId):null;
  const route=Array.isArray(f?.route)?f.route:[];
  const step=f?(Number.isInteger(f.resumeStep)&&f.resumeStep>=0&&f.resumeStep<route.length?f.resumeStep:(r.agentId&&route.includes(r.agentId)?route.indexOf(r.agentId):0)):0;
  const seq=Number.isInteger(r.eventSeq)&&r.eventSeq>0?r.eventSeq:0;
  const lastSeq=seq>RELOAD_REPLAY_TAIL?seq-RELOAD_REPLAY_TAIL:0;
  const otherWindow=(Number(r.clients)||0)>0;
  const rec={
   state:'disconnected',
   runId:r.id,
   lastSeq,
   reloadedTail:lastSeq>0?RELOAD_REPLAY_TAIL:0,
   fromReload:true,
   otherWindow,
   kind:r.kind==='spawn'?'spawn':r.kind==='plan'?'plan':'feature',
   single:true,
   sprintId:f?(sprintOf(f,p)?.id||''):'',
   label:r.label||f?.key||p.code,
   step,
   projectId:p.id,
   featureId:f?.id||r.featureId||null,
   featureKey:f?.key||r.label||p.code,
   agentId:r.agentId||p.commanderId||null,
   at:r.lastActivityAt||r.startedAt||nowISO(),
   message:t(otherWindow?'orphan.otherWindowMsg':'orphan.reloadedMsg'),
  };
  setOrphanRun(p.id,rec);
  if(p.id===state.projectId&&!ui.lastRun)setLastRun(rec);
  found++;
 }
 if(found&&!runner){render();refreshFeatureModal();refreshConsole();}
 return found;
}
/* Live server-runner SSE feed (/api/runner/events) and automatic per-step Console tab attachment. */
const attachedManagedRuns=new Set();
let runnerStreamAbort=null,runnerStreamActive=false;
export function syncServerRunnerConsoles(r){
 if(!r||!BRIDGE_TOKEN)return;
 const p=state?.projects?.find(x=>x.id===r.projectId);
 const items=[];
 if(r.planRunId)items.push({runId:r.planRunId,agentId:p?.commanderId||null,featureId:null,lastActivityAt:r.lastActivityAt||Date.now()});
 for(const s of Array.isArray(r.active)?r.active:[]){
  if(s.runId)items.push({runId:s.runId,agentId:s.agentId||null,featureId:s.featureId||null,lastActivityAt:s.lastActivityAt||Date.now()});
 }
 for(const it of items){
  if(attachedManagedRuns.has(it.runId))continue;
  attachedManagedRuns.add(it.runId);
  let c=ui.consoles.find(x=>x.id===it.runId);
  if(!c)c=newConsole({runId:it.runId,agentId:it.agentId,featureId:it.featureId,lastActivityAt:it.lastActivityAt,streamState:isStreamSilent(it.lastActivityAt)?'unknown':'working',lastSeq:0});
  startSilenceWatch();
  streamRun(it.runId,evt=>handleRunEvent(c,evt),{
   onActivity(_evt,seq){
    if(Number.isInteger(seq)&&seq>0)c.lastSeq=seq;
    const ts=Date.now(),wasC=c.streamState;
    c.lastActivityAt=ts;c.streamState='working';
    const sr=ui.serverRunners?.[r.projectId];
    if(sr){
     const step=Array.isArray(sr.active)?sr.active.find(s=>s.runId===it.runId):null;
     if(step){step.lastActivityAt=ts;if(step.streamState&&step.streamState!=='working'){step.streamState='working';render();refreshFeatureModal();}}
     const times=(sr.active||[]).map(s=>s.lastActivityAt).filter(n=>Number.isFinite(n)&&n>0);
     sr.lastActivityAt=times.length?Math.min(...times):ts;
     if(sr.streamState&&sr.streamState!=='working'){sr.streamState='working';render();refreshFeatureModal();}
    }
    if(wasC!=='working')scheduleConsoleRefresh();
   },
   onState(st){
    if(st==='disconnected'){c.streamState='disconnected';scheduleConsoleRefresh();}
    else if(st==='reconnected'){c.streamState=isStreamSilent(c.lastActivityAt)?'unknown':'working';scheduleConsoleRefresh();}
   },
  }).then(exit=>{
   if(exit?.disconnected){c.status='disconnected';c.streamState='disconnected';}
   scheduleConsoleRefresh();
  },()=>{}).finally(()=>{
   attachedManagedRuns.delete(it.runId);
   syncSilenceWatchLifecycle();
  });
 }
}
function syncSilenceWatchLifecycle(){
 const anyActive=Object.values(ui.serverRunners||{}).some(r=>r.planRunId||(Array.isArray(r.active)&&r.active.length>0))||!!(runner&&(runner.runId||runner.planRunId));
 if(anyActive)startSilenceWatch();else stopSilenceWatch();
}
export function applyRunnerEvent(evt){
 if(!evt||typeof evt!=='object')return;
 if(evt.type==='snapshot'){
  ui.serverRunners={};ui.serverLastRuns={};
  for(const r of Array.isArray(evt.runners)?evt.runners:[]){
   if(r?.projectId){ui.serverRunners[r.projectId]={...r,server:true};syncServerRunnerConsoles(r);}
  }
  for(const [pid,lr] of Object.entries(evt.lastRuns||{}))if(lr)ui.serverLastRuns[pid]={...lr};
  syncActiveProjectRunner();
  if(ui.serverLastRuns[state?.projectId])setLastRun(ui.serverLastRuns[state.projectId]);
  syncSilenceWatchLifecycle();
  render();refreshFeatureModal();refreshConsole();
  return;
 }
 if(evt.type==='runner'&&evt.projectId){
  setServerRunner(evt.projectId,evt.runner||null);
  setServerLastRun(evt.projectId,evt.lastRun||null);
  if(evt.runner)syncServerRunnerConsoles(evt.runner);
  syncSilenceWatchLifecycle();
  render();refreshFeatureModal();refreshConsole();
  return;
 }
 if(evt.type==='room'&&evt.projectId){
  applyServerRoomEvent(evt);
  return;
 }
 if(evt.type==='workspace'&&evt.projectId&&evt.project){
  adoptServerProject(evt.projectId,evt.project,evt.rev,evt.savedAt,evt.prevRev);
  render();refreshFeatureModal();
  return;
 }
 if(evt.type==='toast'){
  if(!evt.projectId||evt.projectId===state?.projectId){
   const msg=evt.key?t(evt.key):evt.message;
   if(msg)toast(msg,evt.tone==='error'?'error':'ok');
  }
 }
}
export function stopRunnerStream(){
 runnerStreamActive=false;
 if(runnerStreamAbort){try{runnerStreamAbort.abort();}catch{}runnerStreamAbort=null;}
}
export async function connectRunnerStream(){
 if(!BRIDGE_TOKEN||!ui.bridge.runner||runnerStreamActive)return;
 runnerStreamActive=true;
 let attempt=0;
 while(runnerStreamActive&&ui.bridge.runner){
  const ctrl=typeof AbortController==='function'?new AbortController():null;
  runnerStreamAbort=ctrl;
  let res=null;
  try{res=await fetch('/api/runner/events',{headers:{'x-squad-token':BRIDGE_TOKEN},...(ctrl?{signal:ctrl.signal}:{})});}catch{}
  if(!runnerStreamActive)break;
  if(!res||!res.ok||!res.body){
   for(const r of Object.values(ui.serverRunners||{}))r.streamState='disconnected';
   if(Object.keys(ui.serverRunners||{}).length)render();
   attempt=Math.min(attempt+1,6);
   await streamWait(500*attempt);
   continue;
  }
  if(attempt>0){
   attempt=0;
   for(const r of Object.values(ui.serverRunners||{}))if(r.streamState==='disconnected')r.streamState='working';
  }
  const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='';
  try{
   for(;runnerStreamActive;){
    const {value,done}=await reader.read();if(done)break;
    buffer+=decoder.decode(value,{stream:true});
    let cut;while((cut=buffer.indexOf('\n\n'))>=0){
     const chunk=buffer.slice(0,cut);buffer=buffer.slice(cut+2);
     const data=chunk.split('\n').filter(l=>l.startsWith('data: ')).map(l=>l.slice(6)).join('\n');
     if(!data)continue;
     let evt;try{evt=JSON.parse(data);}catch{continue;}
     applyRunnerEvent(evt);
    }
   }
  }catch{}
  if(!runnerStreamActive)break;
  for(const r of Object.values(ui.serverRunners||{}))r.streamState='disconnected';
  if(Object.keys(ui.serverRunners||{}).length)render();
  attempt=Math.min(attempt+1,6);
  await streamWait(500*attempt);
 }
}
export async function checkBridge(notify=false){
 if(!BRIDGE_TOKEN){ui.bridge={online:false,checked:true,version:null,error:t('bridge.err.noBridge'),models:null,account:null,modelsAt:0,runner:false};renderIndicator();return ui.bridge;}
 try{
  const h=await bridgeFetch('/api/health'+(runtime().claudePath?'?claudePath='+encodeURIComponent(runtime().claudePath):''));
  ui.bridge={...ui.bridge,online:!!h.claudeVersion,checked:true,version:h.claudeVersion,path:h.claudePath,error:h.claudeError,defaultCwd:h.defaultCwd,projectsDir:h.projectsDir,home:h.home,platform:h.platform,runner:!!h.runner};
  bridgeFetch('/api/config',{method:'POST',body:JSON.stringify({concurrency:runtime().concurrency})}).catch(()=>{});
  if(h.claudeVersion)await loadClaudeModels(notify);
  if(h.runner){
   for(const r of Object.values(ui.serverRunners||{}))syncServerRunnerConsoles(r);
   syncSilenceWatchLifecycle();
   connectRunnerStream();
  }
  await hydrateOrphanRuns();
  if(notify)toast(h.claudeVersion?t('bridge.toastConnected',{version:h.claudeVersion}):t('bridge.toastClaudeFailed',{error:h.claudeError||''}),h.claudeVersion?'ok':'error');
 }catch(error){ui.bridge={...ui.bridge,online:false,checked:true,version:null,error:error.message,runner:false};stopRunnerStream();if(notify)toast(error.message,'error');}
 const setupStatus=$('#dbSetupStatus');if(setupStatus)setupStatus.innerHTML=dbSetupStatusHTML();
 renderIndicator();if(!hasAnyRunner())render();return ui.bridge;
}
export function renderIndicator(){
 const el=$('#modeIndicator');if(!el)return;const live=liveMode(),b=ui.bridge,version=String(b.version||'').split(' ')[0];
 el.classList.toggle('live',live);el.classList.toggle('warn',b.online&&!live);el.classList.toggle('offline',!b.online);
 const status=!b.checked?t('bridge.checking'):live?`v${version} / ${runtime().permissionMode.toUpperCase()}`:b.online?`v${version} / ${t('bridge.off')}`:BRIDGE_TOKEN?t('bridge.missing'):t('bridge.disconnected');
 el.innerHTML=`<i></i>CLAUDE CODE / ${E(status)}`;
 el.title=live?t('bridge.titleLive',{version:b.version,path:b.path}):(b.error||t('bridge.titleDefault'));
 const banner=$('#demoBanner'),ws=$('#workspace'),showDemo=b.checked&&!live;
 if(banner){
  banner.hidden=!showDemo;
  const txt=banner.querySelector('.demo-banner-text');
  if(txt)txt.textContent=b.online?t('demo.paused'):t('demo.offline');
 }
 if(ws){
  const had=ws.classList.contains('demo-mode');
  ws.classList.toggle('demo-mode',showDemo);
  if(had!==showDemo&&typeof MapNetwork!=='undefined')MapNetwork.resize?.();
 }
}
const streamWait=ms=>ms>0?new Promise(r=>setTimeout(r,ms)):Promise.resolve();
/** Reads a text/event-stream through fetch (keeps the token in a header), resumes via ?after= on transient drops, and resolves on exit or confirmed disconnect. */
export async function streamRun(runId,onEvent,opts={}){
 const maxRetries=Number.isInteger(opts.retries)?opts.retries:(Number.isInteger(ui.reconnectRetries)?ui.reconnectRetries:3);
 const baseDelay=Number.isFinite(opts.retryDelayMs)?opts.retryDelayMs:(Number.isFinite(ui.reconnectDelayMs)?ui.reconnectDelayMs:350);
 let lastSeq=Number.isInteger(opts.after)&&opts.after>0?opts.after:0,exit=null,attempt=0,opened=lastSeq>0;
 while(!exit){
  const q=lastSeq>0?`?after=${lastSeq}`:'';
  let res=null;
  try{res=await fetch(`/api/runs/${encodeURIComponent(runId)}/events${q}`,{headers:{'x-squad-token':BRIDGE_TOKEN}});}
  catch{if(!opened&&attempt===0&&maxRetries<=0)throw Error(t('bridge.err.streamStart'));}
  if(!res||!res.ok||!res.body){
   if(!opened&&res&&res.status>=400&&res.status<500)throw Error(t('bridge.err.streamStart'));
   opts.onState?.('disconnected');
   if(attempt>=maxRetries)return{type:'exit',status:'disconnected',disconnected:true,isError:false,result:'',runId,lastSeq,error:t('bridge.err.streamDisconnected')};
   attempt++;await streamWait(baseDelay*attempt);continue;
  }
  opened=true;
  if(attempt>0){attempt=0;opts.onState?.('reconnected');}
  const reader=res.body.getReader(),decoder=new TextDecoder();let buffer='';
  try{
   for(;;){
    const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});
    let cut;while((cut=buffer.indexOf('\n\n'))>=0){
     const chunk=buffer.slice(0,cut);buffer=buffer.slice(cut+2);
     const lines=chunk.split('\n'),idLine=lines.find(l=>l.startsWith('id: '));
     const data=lines.filter(l=>l.startsWith('data: ')).map(l=>l.slice(6)).join('\n');
     if(!data)continue;
     let evt;try{evt=JSON.parse(data);}catch{continue;}
     const parsedId=idLine?Number(idLine.slice(4)):NaN;
     lastSeq=Number.isInteger(parsedId)&&parsedId>lastSeq?parsedId:lastSeq+1;
     opts.onActivity?.(evt,lastSeq);
     onEvent(evt);
     if(evt.type==='exit')exit=evt;
    }
   }
  }catch{}
  if(exit)break;
  opts.onState?.('disconnected');
  if(attempt>=maxRetries)return{type:'exit',status:'disconnected',disconnected:true,isError:false,result:'',runId,lastSeq,error:t('bridge.err.streamDisconnected')};
  attempt++;await streamWait(baseDelay*attempt);
 }
 return{...exit,lastSeq};
}
/* Stream silence watchdog: marks live runs as 'unknown' when no stream events arrive past silenceThresholdMs(),
   never cancelling or marking them 'error', and immediately restoring 'working' on the next stream event. */
let silenceWatchTimer=null;
export function checkStreamSilence(now=Date.now()){
 let changed=false,anySilent=false;
 for(const c of ui.consoles){
  if(c.history||c.status!=='running'||c.streamState==='disconnected')continue;
  const next=isStreamSilent(c.lastActivityAt,now)?'unknown':'working';
  if(next==='unknown')anySilent=true;
  if(c.streamState!==next){c.streamState=next;changed=true;}
 }
 if(runner&&!runner.server&&(runner.runId||runner.planRunId)&&runner.streamState!=='disconnected'){
  const next=isStreamSilent(runner.lastActivityAt,now)?'unknown':'working';
  if(next==='unknown')anySilent=true;
  if(runner.streamState!==next){runner.streamState=next;changed=true;}
 }
 for(const sr of Object.values(ui.serverRunners||{})){
  if(sr.streamState==='disconnected')continue;
  if(Array.isArray(sr.active)&&sr.active.length){
   let stepSilent=false;
   for(const s of sr.active){
    const next=isStreamSilent(s.lastActivityAt,now)?'unknown':'working';
    if(next==='unknown'){anySilent=true;stepSilent=true;}
    if(s.streamState!==next){s.streamState=next;changed=true;}
   }
   const srNext=stepSilent?'unknown':'working';
   if(sr.streamState!==srNext){sr.streamState=srNext;changed=true;}
  }else if(sr.planRunId){
   const next=isStreamSilent(sr.lastActivityAt,now)?'unknown':'working';
   if(next==='unknown')anySilent=true;
   if(sr.streamState!==next){sr.streamState=next;changed=true;}
  }
 }
 if(changed){render();refreshFeatureModal();scheduleConsoleRefresh();}
 else if(anySilent){roomChrome();scheduleConsoleRefresh();if(['home','network','handoffs'].includes(ui.view))render();}
 return changed;
}
export function startSilenceWatch(){
 stopSilenceWatch();
 const step=Math.min(1000,Math.max(40,Math.floor(silenceThresholdMs()/3)));
 if(typeof setInterval==='function')silenceWatchTimer=setInterval(()=>checkStreamSilence(),step);
}
export function stopSilenceWatch(){
 if(silenceWatchTimer!=null&&typeof clearInterval==='function')clearInterval(silenceWatchTimer);
 silenceWatchTimer=null;
}
export function bindStreamTracking(c,owner){
 return{
  onActivity(_evt,seq){
   if(Number.isInteger(seq)&&seq>0)c.lastSeq=seq;
   const ts=Date.now(),wasC=c.streamState;
   c.lastActivityAt=ts;c.streamState='working';
   if(owner&&runner===owner){
    owner.lastActivityAt=ts;
    if(owner.streamState!=='working'){owner.streamState='working';render();refreshFeatureModal();}
   }
   if(wasC!=='working')scheduleConsoleRefresh();
  },
  onState(st){
   if(st==='disconnected'){
    c.streamState='disconnected';
    if(owner&&runner===owner){owner.streamState='disconnected';render();refreshFeatureModal();}
    scheduleConsoleRefresh();
   }else if(st==='reconnected'){
    const next=isStreamSilent(c.lastActivityAt)?'unknown':'working';
    c.streamState=next;
    if(owner&&runner===owner){owner.streamState=next;render();refreshFeatureModal();}
    scheduleConsoleRefresh();
   }
  }
 };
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
 const o=stepRunOptions(a,project(),r).options,bin=r.claudePath||'claude',cwd=projectDirLabel(),slug=a.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'agent';
 const sys=agentSystemPrompt(a).trim()?`${slug}.system.md`:'',q=v=>shellQuote(v,shell),cont=shell==='bash'?' \\':' `';
 const flags=claudeArgs(o,sys).map(pair=>'  '+pair.map((t,i)=>i===0?`<b>${E(t)}</b>`:`<i>${E(q(t))}</i>`).join(' '));
 const lines=[`<em># ${E(a.name)} / ${E(roleLabel(a))} / ${E(t('bridge.preview.model'))} ${E(o.model||t('bridge.preview.defaultModel'))} / ${E(t('bridge.preview.timeout'))} ${E(o.timeoutSec)}s</em>`];
 lines.push(`<span>cd ${E(q(cwd))}</span>`);
 const head=shell==='bash'?`<span>${E(q(bin))}</span>`:`<span>Get-Content .\\${E(slug)}.prompt.md -Raw | ${bin.includes(' ')?'& ':''}${E(q(bin))}</span>`;
 const body=[head,...flags];
 const joined=body.map((l,i)=>i<body.length-1?l+cont:l);
 if(shell==='bash')joined[joined.length-1]+=` <span>&lt; ${E(slug)}.prompt.md</span>`;
 return lines.concat(joined).join('\n');
}
export function previewDraftRuntime(){const form=$('#runtimeForm');if(!form)return runtime();const d=new FormData(form),raw=Object.fromEntries(d.entries());raw.restrictTools=d.has('restrictTools');return normalizeRuntime(raw);}
export function refreshCommandPreview(){
 const out=$('#cmdPreview');if(!out)return;const a=agentById($('#cmdAgent')?.value)||agentById(ui.selectedId)||squad()[0];if(!a){out.innerHTML=`<em># ${E(t('bridge.preview.noAgent'))}</em>`;return;}
 const shell=$('#cmdShell')?.value||'powershell',r=previewDraftRuntime();
 out.innerHTML=commandPreview(a,r,shell);
 const slug=a.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'agent';
 const note=$('#cmdNote');if(note)note.textContent=r.mode==='demo'?t('bridge.preview.noteDemo'):t('bridge.preview.noteLive',{name:a.name,slug});
}
export function commandPreviewHTML(){
 const team=squad(),sel=team.some(a=>a.id===ui.selectedId)?ui.selectedId:team[0]?.id,win=(ui.bridge.platform||navigator.platform||'').toLowerCase().startsWith('win');
 return`<div class="cmd-preview"><div class="cmd-preview-head"><span class="eyebrow">${E(t('bridge.preview.heading'))}</span><div class="flex wrap"><select id="cmdAgent" aria-label="${E(t('bridge.preview.agentAria'))}">${team.map(a=>`<option value="${E(a.id)}" ${a.id===sel?'selected':''}>${E(a.name)} / ${E(roleShort(a))}</option>`).join('')}</select><select id="cmdShell" aria-label="${E(t('bridge.preview.shellAria'))}"><option value="powershell" ${win?'selected':''}>PowerShell</option><option value="bash" ${win?'':'selected'}>Bash</option></select><button type="button" class="btn ghost sm" data-action="cmd-copy">${icon('copy')}${E(t('bridge.preview.copy'))}</button></div></div><pre id="cmdPreview" class="cmd-lines"></pre><span class="hint" id="cmdNote"></span></div>`;
}
export function buildStepPrompt(f,a,p){
 const route=f.route.map(id=>agentById(id)),next=route[f.step+1],clip=(t,n)=>t.length>n?t.slice(0,n)+'\n[...]':t,sp=sprintOf(f,p);
 const brief=f.briefs?.length===f.route.length?f.briefs[f.step]:'',mates=Object.entries(squadSubagents(a,p).keys).map(([key,id])=>{const m=agentById(id);return`- ${key}: ${m.name}, ${roleLabel(m)}`;});
 const deps=f.dependencies.map(id=>p.features.find(x=>x.id===id)).filter(Boolean).map(d=>{const last=[...d.outputs].reverse().find(o=>!o.error);return`- ${d.key} / ${d.title}${last?t('prompt.step.depDelivery',{agent:agentById(last.agentId)?.name||t('prompt.step.agentLower'),text:clip(last.text,2000).replace(/\n/g,'\n  ')}):''}`;}).join('\n');
 const previous=f.outputs.slice(f.runStart??f.outputs.length).filter(o=>!o.error).slice(-4).map(o=>`### ${agentById(o.agentId)?.name||t('prompt.step.agentCap')} (${agentById(o.agentId)?roleLabel(agentById(o.agentId)):''})\n${clip(o.text,6000)}`).join('\n\n');
 const sprintMeta=sp?t('prompt.step.sprintMeta',{name:sp.name,goal:sp.goal?t('prompt.step.sprintGoal',{goal:sp.goal}):''}):'';
 return[
  t('prompt.step.opTitle',{code:p.code,name:p.name}),
  `${t('prompt.step.briefingHead')}\n${p.briefing||t('prompt.step.noBriefing')}`,
  `${t('prompt.step.assignmentHead')}\n${t('prompt.step.assignmentBody',{name:a.name,role:roleLabel(a),step:f.step+1,total:f.route.length,route:route.map(x=>x?.name||'?').join(' > ')})}`,
  `${t('prompt.step.featureHead',{key:f.key,title:f.title})}\n${t('prompt.step.featureMeta',{priority:f.priority,scope:scopeLabel(f.scope),sprint:sprintMeta})}\n\n${t('prompt.step.scopeLabel')}\n${f.description||t('prompt.step.notDetailed')}\n\n${t('prompt.step.criteriaLabel')}\n${f.criteria}`,
  deps?`${t('prompt.step.depsHead')}\n${deps}`:'',
  f.context?`${t('prompt.step.handoffHead')}\n${clip(f.context,6000)}`:'',
  f.reworkNotes?`${t('prompt.step.reworkHead')}\n${clip(f.reworkNotes,4000)}`:'',
  previous?`${t('prompt.step.previousHead')}\n${previous}`:'',
  brief?`${t('prompt.step.cmdBriefHead')}\n${brief}`:'',
  mates.length?`${t('prompt.step.matesHead')}\n${t('prompt.step.matesIntro')}\n${mates.join('\n')}`:'',
  `${t('prompt.step.expectedHead')}\n${t('prompt.step.expectedRules',{folder:p.folder})}\n${next?t('prompt.step.expectedHandoff',{name:next.name,role:roleLabel(next)}):t('prompt.step.expectedFinal')}\n${t('prompt.step.replyLang')}`
 ].filter(Boolean).join('\n\n');
}
export function newConsole(meta){const now=Date.now(),c={id:meta.runId||id('console'),lines:[],status:'running',streamState:meta.history?'':'working',lastActivityAt:meta.history?0:now,startedAt:nowISO(),...meta};ui.consoles.push(c);if(ui.consoles.length>12)ui.consoles.shift();ui.consoleId=c.id;return c;}
export function consoleLine(c,kind,text){c.lines.push({kind,text:String(text).slice(0,6000),at:nowISO()});if(c.lines.length>1500)c.lines.splice(0,c.lines.length-1500);scheduleConsoleRefresh();}
export function consoleState(c,now=Date.now()){
 if(!c)return'idle';
 if(c.status==='disconnected'||c.streamState==='disconnected')return'disconnected';
 if(c.status==='running')return!c.history&&(c.streamState==='unknown'||isStreamSilent(c.lastActivityAt,now))?'unknown':'working';
 if(c.status==='waiting')return'waiting';
 if(c.status==='done')return'done';
 if(c.status==='cancelled')return'cancelled';
 return'error';
}
export function consoleBadge(c,now=Date.now()){
 const st=consoleState(c,now);
 if(st==='working')return{cls:'accent',state:st,label:t('console.state.working'),tip:''};
 if(st==='waiting')return{cls:'tone-wait',state:st,label:t('console.state.waiting'),tip:''};
 if(st==='unknown'){const secs=Math.max(1,Math.floor(silentDurationMs(c.lastActivityAt,now)/1000));return{cls:'tone-unknown',state:st,label:t('console.state.unknown',{secs}),tip:t('console.state.unknownTip')};}
 if(st==='disconnected')return{cls:'tone-disconnected',state:st,label:t('console.state.disconnected'),tip:t('console.state.disconnectedTip')};
 if(st==='done')return{cls:'tone-done',state:st,label:t('console.state.done'),tip:''};
 if(st==='cancelled')return{cls:'',state:st,label:t('console.state.cancelled'),tip:''};
 return{cls:'tone-error',state:'error',label:c?.status==='timeout'?t('console.state.timeout'):c?.status==='interrupted'?t('console.state.interrupted'):t('console.state.error'),tip:''};
}
export function describeTool(block){const input=block.input||{};const hint=input.command||input.file_path||input.path||input.pattern||input.url||input.query||input.description||Object.values(input).find(v=>typeof v==='string')||'';return`${block.name}${hint?'  '+String(hint).replace(/\s+/g,' ').slice(0,160):''}`;}
export function handleRunEvent(c,evt){
 if(evt.type==='bridge'&&evt.subtype==='spawned')consoleLine(c,'cmd',`$ claude ${evt.args.join(' ')}\n  cwd: ${evt.cwd} / pid ${evt.pid}`);
 else if(evt.type==='bridge'&&evt.subtype==='dropped')consoleLine(c,'warn',t('console.evtDropped',{count:evt.dropped}));
 else if(evt.type==='bridge')consoleLine(c,'warn',evt.subtype==='timeout'?t('console.evtTimeout',{sec:evt.timeoutSec}):t('console.evtCancel'));
 else if(evt.type==='system'&&evt.subtype==='init'){c.sessionId=evt.session_id;consoleLine(c,'sys',t('console.evtInit',{id:evt.session_id,model:evt.model||'?',perm:evt.permissionMode||'?',tools:evt.tools?.length??0}));}
 else if(evt.type==='assistant')for(const b of evt.message?.content||[]){if(b.type==='text'&&b.text.trim())consoleLine(c,'text',b.text);else if(b.type==='tool_use')consoleLine(c,'tool',describeTool(b));}
 else if(evt.type==='user')for(const b of evt.message?.content||[]){if(b.type==='tool_result'&&b.is_error)consoleLine(c,'error',typeof b.content==='string'?b.content.slice(0,600):t('console.evtToolFailed'));}
 else if(evt.type==='result'){c.costUsd=evt.total_cost_usd??null;if(evt.permission_denials?.length)consoleLine(c,'warn',t('console.evtPermDenied',{tools:evt.permission_denials.map(d=>d.tool_name).join(', ')}));}
 else if(evt.type==='stderr'&&evt.text.trim())consoleLine(c,'dim',evt.text.trim());
 else if(evt.type==='raw')consoleLine(c,'dim',evt.text);
 else if(evt.type==='exit'){c.status=evt.status;c.streamState=evt.disconnected?'disconnected':'';c.sessionId=evt.sessionId||c.sessionId;c.costUsd=evt.costUsd??c.costUsd;if(evt.disconnected)consoleLine(c,'warn',t('console.evtDisconnected',{error:evt.error||t('bridge.err.streamDisconnected')}));else consoleLine(c,evt.isError?'error':'ok',evt.isError?t('console.evtFailed',{error:evt.error}):t('console.evtDone',{secs:evt.durationMs?Math.round(evt.durationMs/1000)+'s':'?',turns:evt.numTurns??'?',cost:(evt.costUsd??0).toFixed(4)}));}
}
export let consoleFrame=0;
export function scheduleConsoleRefresh(){if(consoleFrame||ui.modal!=='console')return;consoleFrame=requestAnimationFrame(()=>{consoleFrame=0;refreshConsole();});}
export function consoleHTML(c,now=Date.now()){
 if(!c)return emptyPanel(t('console.emptyTitle'),t('console.emptyBody'));
 const b=consoleBadge(c,now);
 return`<div class="console-meta"><span class="tag ${b.cls}" data-state="${b.state}"${b.tip?` title="${E(b.tip)}"`:''}>${E(b.label)}</span><span>${E(agentById(c.agentId)?.name||t('common.agentUpper'))} / ${E(featureById(c.featureId)?.key||'')}</span>${c.sessionId?`<span>${E(t('console.sessionTag',{id:c.sessionId.slice(0,8)}))}</span>`:''}${c.costUsd!=null?`<span>US$ ${Number(c.costUsd).toFixed(4)}</span>`:''}</div><div class="console-lines" id="consoleLines">${c.lines.map(l=>`<div class="console-line ${l.kind}"><time>${clock(l.at)}</time><pre>${E(l.text)}</pre></div>`).join('')||`<div class="console-line dim"><pre>${E(t('console.waitingOutput'))}</pre></div>`}</div>`;
}
export function consoleTabsHTML(){const current=ui.consoleId||ui.consoles.at(-1)?.id;return ui.consoles.slice().reverse().map(c=>{const st=consoleState(c),mark=st==='working'?'&bull;':st==='unknown'?'?':st==='disconnected'?'!':'';return`<button class="btn sm ${c.id===current?'white':'ghost'}" data-action="console-pick" data-id="${E(c.id)}" data-state="${st}">${E(agentById(c.agentId)?.name||t('common.agentUpper'))} / ${E(featureById(c.featureId)?.key||'')} ${mark}</button>`;}).join('')||`<span class="hint">${E(t('console.noRunsSession'))}</span>`;}
export function refreshConsole(){
 if(ui.modal!=='console')return;const root=$('#consoleRoot');if(!root)return;const lines=$('#consoleLines'),stick=!lines||lines.scrollHeight-lines.scrollTop-lines.clientHeight<60;
 const tabs=$('#consoleTabs'),html=consoleTabsHTML();if(tabs&&tabs.dataset.html!==html){tabs.innerHTML=html;tabs.dataset.html=html;}
 root.innerHTML=ui.consoleHistory?consoleHistoryHTML(ui.consoleHistory):consoleHTML(ui.consoles.find(c=>c.id===ui.consoleId)||ui.consoles.at(-1));
 const next=$('#consoleLines');if(next&&stick)next.scrollTop=next.scrollHeight;
 const cancel=$('.modal-footer [data-action=stop]');if(cancel)cancel.hidden=!runner;
 const orph=!runner?orphanOf():null;
 const reBtn=$('.modal-footer [data-action=run-reattach]'),caBtn=$('.modal-footer [data-action=run-cancel-orphan]');
 if(reBtn)reBtn.hidden=!orph||orph.kind==='plan';
 if(caBtn)caBtn.hidden=!orph;
}
export function openConsole(consoleId){
 if(consoleId)ui.consoleId=consoleId;ui.consoleHistory=null;
 const orph=!runner?orphanOf():null;
 showModal(t('console.title'),project().code+' / claude -p / STREAM-JSON',`<div class="modal-toolbar"><div class="flex wrap" id="consoleTabs"></div><div class="flex wrap">${BRIDGE_TOKEN?`<button class="btn ghost sm" data-action="console-history">${icon('clock')}${E(t('console.history'))}</button>`:''}<button class="btn ghost sm" data-action="logs">${icon('radio')}${E(t('console.logs'))}</button></div></div><div id="consoleRoot"></div>`,`<span class="footer-note">${E(liveMode()?t('console.footerLive',{dir:projectDirLabel()}):t('console.footerOff'))}</span><span class="grow"></span><button class="btn ghost" data-action="run-cancel-orphan" ${orph?'':'hidden'}>${icon('stop')}${E(t('orphan.cancelBtn'))}</button><button class="btn primary" data-action="run-reattach" ${orph&&orph.kind!=='plan'?'':'hidden'}>${icon('radio')}${E(t('orphan.reattachBtn'))}</button><button class="btn danger" data-action="stop" ${runner?'':'hidden'}>${icon('stop')}${E(t('console.stop'))}</button>`,'wide','console');
 refreshConsole();
}
/* Run history from the bridge database: this operation's earlier runs (also from before a restart) replay into a console. */
export const RUN_KIND={step:'step',spawn:'spawn',plan:'plan',chat:'chat',cowrite:'cowrite',doc:'doc'};
const runKindLabel=k=>RUN_KIND[k]?t(`console.kind.${k}`):'';
function historyRunBadge(r){
 const lastTs=Date.parse(r?.lastActivityAt||'');
 if(r?.status==='running'){
  if(r.alive&&isStreamSilent(lastTs)){const secs=Math.max(1,Math.floor(silentDurationMs(lastTs)/1000));return{cls:'tone-unknown',state:'unknown',label:t('console.state.unknown',{secs})};}
  return{cls:'accent',state:'working',label:t('console.state.working')};
 }
 if(r?.status==='done')return{cls:'tone-done',state:'done',label:t('console.state.done')};
 if(r?.status==='disconnected')return{cls:'tone-disconnected',state:'disconnected',label:t('console.state.disconnected')};
 if(r?.status==='cancelled')return{cls:'',state:'cancelled',label:t('console.state.cancelled')};
 if(r?.status==='timeout')return{cls:'tone-error',state:'error',label:t('console.state.timeout')};
 if(r?.status==='interrupted')return{cls:'tone-error',state:'error',label:t('console.state.interrupted')};
 return{cls:'tone-error',state:'error',label:t('console.state.error')};
}
export async function openConsoleHistory(){
 if(!BRIDGE_TOKEN)return toast(t('console.historyNeedsBridge'),'error');
 try{const d=await bridgeFetch(`/api/runs?projectId=${encodeURIComponent(project().id)}&limit=40`);ui.consoleHistory=d.runs;refreshConsole();}
 catch(error){toast(error.message,'error');}
}
export function consoleHistoryHTML(list){return`<div class="console-history"><div class="console-history-head"><strong>${E(t('console.historyHead',{code:project().code}))}</strong><button class="btn ghost sm" data-action="console-history-close">${icon('close')}${E(t('console.historyClose'))}</button></div>${list.length?list.map(r=>{const b=historyRunBadge(r);return`<button class="console-run" data-action="console-replay" data-id="${E(r.id)}"><span class="tag ${b.cls}" data-state="${b.state}">${E(b.label)}</span><strong>${E(r.label||t('console.historyRunFallback'))}</strong><span>${E(runKindLabel(r.kind))}</span><time>${E(versionWhen(r.startedAt))}</time>${r.costUsd!=null?`<span>US$ ${Number(r.costUsd).toFixed(4)}</span>`:''}</button>`;}).join(''):emptyPanel(t('console.historyEmptyTitle'),t('console.historyEmptyBody'))}</div>`;}
export async function replayRun(runId){
 const r=ui.consoleHistory?.find(x=>x.id===runId);ui.consoleHistory=null;
 if(ui.consoles.some(c=>c.id===runId)){ui.consoleId=runId;return refreshConsole();}
 const c=newConsole({runId,agentId:r?.agentId||null,featureId:r?.featureId||null,history:true});c.startedAt=r?.startedAt||c.startedAt;c.status=r?.status||'done';
 consoleLine(c,'sys',t('console.replayLine',{label:r?.label||runId}));refreshConsole();
 try{const exit=await streamRun(runId,evt=>handleRunEvent(c,evt),{retries:0});if(exit?.disconnected){c.status='disconnected';consoleLine(c,'warn',exit.error);}}catch(error){c.status='disconnected';consoleLine(c,'warn',error.message);}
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
 catch(error){return error?.status?{error:error.message}:{disconnected:true,status:'disconnected',error:t('bridge.err.streamDisconnected')};}
 if(runner!==owner){bridgeFetch(`/api/runs/${started.runId}/cancel`,{method:'POST'}).catch(()=>{});return{cancelled:true};}
 const now=Date.now();
 owner.runId=started.runId;owner.lastActivityAt=now;owner.streamState='working';
 const c=newConsole({runId:started.runId,agentId:a.id,featureId:f.id,lastActivityAt:now,streamState:'working',lastSeq:0});
 startSilenceWatch();
 log(t('log.claudeStepStarted',{name:a.name,key:f.key,model:options.model||t('bridge.preview.defaultModel'),perm:options.permissionMode}),'agent',a.id,p);p.logs.at(-1).simulated=false;save();render();refreshFeatureModal();refreshConsole();
 try{
  const exit=await streamRun(started.runId,evt=>{handleRunEvent(c,evt);if(runner===owner)roomEvent(ctx,evt);},bindStreamTracking(c,owner));
  if(exit.disconnected){exit.runId=started.runId;exit.lastSeq=exit.lastSeq||c.lastSeq||0;c.status='disconnected';c.streamState='disconnected';consoleLine(c,'warn',t('console.evtDisconnected',{error:exit.error||t('bridge.err.streamDisconnected')}));}
  exit.room=ctx;return exit;
 }catch(error){c.status='disconnected';c.streamState='disconnected';consoleLine(c,'warn',error.message);return{disconnected:true,status:'disconnected',runId:started.runId,lastSeq:c.lastSeq||0,error:error.message,room:ctx};}
 finally{if(owner.runId===started.runId)owner.runId=null;if(!runner||(!runner.runId&&!runner.planRunId))stopSilenceWatch();ctx.calls.forEach(id=>roomCalling.delete(id));roomChrome();}
}
