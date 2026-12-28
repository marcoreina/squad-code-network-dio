import { BRIDGE_TOKEN, bindStreamTracking, bridgeFetch, consoleLine, executeLiveStep, handleRunEvent, liveMode, newConsole, refreshConsole, runMeta, runOptionsFor, runtime, serverRunnerMode, startSilenceWatch, stopSilenceWatch, streamRun, syncServerRunnerConsoles } from './bridge.js';
import { ROLES, SCOPES, STATUS, roleLabel } from './catalog.js';
import { CHAT_RUN, chatClean, feWait, lenientJSON, parseCoWrite, soulBlock } from './chat.js';
import { agentSystemPrompt } from './conventions-ui.js';
import { $, E, clock, id, nowISO, renderMarkdown, slugOf, toast } from './dom.js';
import { icon } from './icons.js';
import { roleName, scopeLabel, statusLabel, t } from './i18n.js';
import { squadById } from './squads.js';
import { RUN_STATES, activeFeature, activeFeatures, adoptServerProject, agentById, agentSlug, bootMemory, currentSprint, diskSync, featureById, guardMutation, isStreamSilent, lastRunOf, log, orphanOf, portrait, project, projectDirLabel, recordHandoff, runner, runnerOf, save, setLastRun, setOrphanRun, setRunner, setServerLastRun, setServerRunner, setTimer, silentDurationMs, sprintById, sprintCode, sprintFeatures, sprintOf, squad, state, timer, ui } from './state.js';
import { cancelButton, closeModal, depsReady, emptyPanel, goView, openFeatures, openOpsFeature, openOpsSection, refreshBlocked, refreshFeatureModal, render, runGate, showModal } from './views.js';

// Specialists of the same family can take a scope's step (e.g. a Node.js dev covers the backend step).
export const ROLE_FAMILY={backend:['backend','node','java','dotnet','dba'],frontend:['frontend','react','angular']};
export function scopeRoles(scope){return({setup:['architect','backend','frontend','qa'],fullstack:['po','architect','backend','frontend','qa'],backend:['po','architect','backend','qa'],frontend:['po','architect','frontend','qa'],mobile:['po','architect','mobile','qa']})[scope]||[scope];}
export function routeFor(f){
 const roles=scopeRoles(f.scope);
 const members=squad(),route=[],missing=[];
 for(const role of roles){const fam=ROLE_FAMILY[role]||[role],a=fam.map(r=>members.find(m=>m.role===r)).find(Boolean);if(a)route.push(a.id);else missing.push(roleName(role));}
 // A preference is advisory and cannot produce recursive routing or leave the project.
 for(const agentId of [...route]){const a=agentById(agentId),next=agentById(a?.nextId);if(next&&members.some(x=>x.id===next.id)&&!route.includes(next.id)){const qa=route.findIndex(id=>agentById(id)?.role==='qa');route.splice(qa>=0?qa:route.length,0,next.id);}}
 return{featureId:f.id,route,missing};
}
export function openDistribution(scope=null){
 if(!guardMutation())return;const p=project(),commander=agentById(p.commanderId),sp=sprintById(scope?.sprintId,p),only=scope?.featureId?featureById(scope.featureId):null;if(!sp&&!only)scope=null;
 if(!commander||commander.role!=='commander'||!p.agentIds.includes(commander.id))return toast(t('plan.errNeedCmd'),'error');
 if(!p.briefing.trim())return toast(t('plan.errNeedBrief'),'error');
 const sIdx=f=>p.sprints.indexOf(sprintOf(f,p)),pending=p.features.filter(f=>!['done','review'].includes(f.status)&&(!sp||sprintOf(f,p)===sp)&&(!only||f===only)).sort((a,b)=>(sIdx(a)-sIdx(b))||(b.setup-a.setup)||a.priority.localeCompare(b.priority));
 const scopeLbl=only?`${only.key} / ${only.title}`:sp?sp.name:'';
 if(!pending.length)return toast(scopeLbl?t('plan.errNoPendingScope',{scope:scopeLbl}):p.features.length?t('plan.errNoPendingAll'):t('plan.errNoFeatures'),'error');
 const plan=pending.map(routeFor),valid=plan.filter(x=>!x.missing.length);
 const body=`<div class="state-bar">${icon('crown')}<strong>${E(commander.name)}</strong><span>${E(t('plan.bar',{scope:scopeLbl?scopeLbl.toUpperCase()+' / ':'',count:pending.length,plural:pending.length>1?'S':''}))}</span></div><p class="prose" style="margin-bottom:18px;font-size:12px">${E(t('plan.intro'))}</p><div style="overflow:auto"><table class="plan-table"><thead><tr><th>${E(t('plan.colFeature'))}</th><th>${E(t('plan.colPriority'))}</th><th>${E(t('plan.colRoute'))}</th></tr></thead><tbody>${plan.map(item=>{const f=featureById(item.featureId);return`<tr><td><span class="plan-key">${E(f.key)}</span>${E(f.title)}<small class="plan-sprint">${E(sprintCode(sprintOf(f,p),p))} / ${E(sprintOf(f,p)?.name||'')}</small></td><td><span class="priority ${f.priority.toLowerCase()}">${f.priority}</span></td><td><div class="route-pills">${item.route.map(id=>`<span class="tag">${E(agentById(id)?.name)}</span>`).join(icon('arrow'))}</div>${item.missing.length?`<div class="plan-error">${E(t('plan.missingSquad',{list:item.missing.join(', ')}))}</div>`:!depsReady(f)?`<div class="plan-error">${icon('lock')} ${E(t('plan.awaitsDeps',{keys:f.dependencies.filter(id=>featureById(id)?.status!=='done').map(id=>featureById(id)?.key).join(', ')}))}</div>`:`<div class="hint" style="margin-top:6px">${E(t('plan.readyToStart'))}</div>`}</td></tr>`;}).join('')}</tbody></table></div><div class="notice">${icon('info')}${E(t('plan.notice'))}</div>`;
 ui.opsPlan={plan,html:body,valid:valid.length,total:plan.length,commander:commander.name,scope,scopeLabel:scopeLbl};openOpsSection('opsPlan');
}
function assignPlannedRoute(f,route,briefs=[]){
 const sameRoute=route.length===(f.route||[]).length&&route.every((id,i)=>id===f.route[i]);
 f.route=[...route];f.briefs=[...briefs];f.step=0;f.currentAgentId=null;
 if(!sameRoute){f.resumeStep=0;f.resumeSessionId=null;}
 f.status=depsReady(f)?'ready':'blocked';
}
export function applyPlan(run=false){
 const plan=ui.opsPlan?.plan,scope=ui.opsPlan?.scope;if(!guardMutation()||!plan)return;let count=0;
 for(const item of plan){const f=featureById(item.featureId);if(!f||item.missing.length)continue;assignPlannedRoute(f,item.route);count++;}
 log(t('log.planApplied',{count}),'plan',project().commanderId);ui.opsPlan=null;save();render();if(run&&scope)return startRun(scope);toast(t('plan.appliedToast'));
}

/* Operation room: the commander plans the run and the squad talks in a group chat (steps, calls between agents, baton passes).
   Memory only, per project (ui.rooms); logs and handoffs stay the persisted record. */
export const ROOM_MAX=800,roomCalling=new Set();
// With the bridge the room is saved too (POST /api/rooms/:projectId): changed and removed messages, 600 ms after the last change.
export const roomOwner=new WeakMap(),roomSaveQ=new Map();let roomSaveTimer=0;
export function roomQueue(m,pid,removed=false){
 if(!diskSync.on||!m||!pid)return;let q=roomSaveQ.get(pid);if(!q)roomSaveQ.set(pid,q={up:new Map(),rm:new Set()});
 if(removed){q.up.delete(m.id);q.rm.add(m.id);}else{q.rm.delete(m.id);q.up.set(m.id,m);}
 clearTimeout(roomSaveTimer);roomSaveTimer=setTimeout(roomFlush,600);
}
export function roomFlush(leaving=false){
 clearTimeout(roomSaveTimer);roomSaveTimer=0;
 for(const [pid,q] of roomSaveQ){roomSaveQ.delete(pid);
  const url=`/api/rooms/${encodeURIComponent(pid)}`,body=JSON.stringify({seq:ui.rooms?.[pid]?.seq||0,upserts:[...q.up.values()],removes:[...q.rm]});
  if(leaving&&navigator.sendBeacon&&body.length<60000&&navigator.sendBeacon(`${url}?token=${BRIDGE_TOKEN}`,new Blob([body],{type:'application/json'})))continue;
  // A failed save goes back to the queue and leaves with the next change.
  bridgeFetch(url,{method:'POST',body,keepalive:leaving&&body.length<60000}).catch(()=>{for(const [k,m] of q.up)if(!roomSaveQ.get(pid)?.rm.has(k))roomQueue(m,pid);for(const k of q.rm)roomQueue({id:k},pid,true);clearTimeout(roomSaveTimer);roomSaveTimer=0;});}
}
export function commanderPlanSystem(){return t('prompt.plan.system');}
export function calledAgentSystem(){return t('prompt.called.system');}
// Setup of the project (F00): each colleague prepares their part of the base, never a feature.
const SETUP_BRIEF_ROLES=new Set(['architect','backend','frontend','mobile','qa']);
const ROLE_BRIEF_ROLES=new Set(['po','architect','backend','frontend','mobile','qa']);
const SIM_WORK_ACTS={po:[['file','a1'],['edit','a2']],architect:[['file','a1'],['edit','a2']],backend:[['file','a1'],['edit','a2'],['terminal','a3']],frontend:[['file','a1'],['edit','a2'],['terminal','a3']],qa:[['file','a1'],['terminal','a2'],['check','a3']],default:[['file','a1'],['edit','a2']]};
export function roleFamilyOf(a){const r=a?.role;return Object.entries(ROLE_FAMILY).find(([,list])=>list.includes(r))?.[0]||r;}
export function defaultBrief(a,f){const fam=roleFamilyOf(a),tag=`${f.key} (${f.title})`;if(f.setup&&SETUP_BRIEF_ROLES.has(fam))return t(`brief.setup.${fam}`,{f:tag});if(!f.setup&&ROLE_BRIEF_ROLES.has(fam))return t(`brief.role.${fam}`,{f:tag});return t('brief.fallback',{role:roleLabel(a),f:tag});}
export function runControl(r=runnerOf()){if(!r)return null;if(r.phase==='planning')return{icon:'radio',label:t('run.planning'),busy:true};if(r.phase==='awaiting')return{icon:'check',label:t('run.approvePlan')};return r.paused?{icon:'play',label:t('run.resume')}:{icon:'pause',label:t('run.pause')};}
export function roomOf(p=project()){ui.rooms??={};return ui.rooms[p.id]??=roomHydrate(p.id);}
// A project's saved room (#squad-memory, read once): unless the bridge's autonomous server runner is still live for this project,
// pending plans and open calls from before the reload become cancelled.
export function roomHydrate(pid){
 const r={messages:[],seq:0,typing:null},saved=bootMemory?.rooms?.[pid];if(!saved)return r;delete bootMemory.rooms[pid];
 const liveR=ui.serverRunners?.[pid]||null;
 for(const m of Array.isArray(saved.messages)?saved.messages:[]){
  if(!m||typeof m.id!=='string'||!/^rm\d+$/.test(m.id))continue;
  if(m.kind==='plan'&&m.status==='awaiting'&&!(liveR&&liveR.phase==='awaiting'&&liveR.planMsgId===m.id))m.status='cancelled';
  if(m.kind==='call'&&m.status==='open'&&!(liveR&&liveR.phase==='running'))m.status='cancelled';
  if(m.live&&!(liveR&&liveR.phase==='planning'))m.live=false;
  roomOwner.set(m,pid);r.messages.push(m);
 }
 r.seq=Math.max(Number(saved.seq)||0,...r.messages.map(m=>Number(m.id.slice(2))||0));return r;
}
export function applyServerRoomEvent({projectId,seq,upserts=[],removes=[],typing=undefined}){
 const p=state?.projects?.find(x=>x.id===projectId);if(!p)return;
 const r=roomOf(p);
 if(Number.isInteger(seq)&&seq>r.seq)r.seq=seq;
 const feed=p===project()?roomFeedEl():null,near=feed?roomNear(feed):false;
 let addedCount=0;
 for(const rmId of Array.isArray(removes)?removes:[]){
  const idx=r.messages.findIndex(x=>x.id===rmId);
  if(idx>=0)r.messages.splice(idx,1);
  feed?.querySelector(`[data-rid="${rmId}"]`)?.remove();
 }
 for(const m of Array.isArray(upserts)?upserts:[]){
  if(!m||typeof m.id!=='string')continue;
  const n=Number(m.id.slice(2))||0;if(n>r.seq)r.seq=n;
  roomOwner.set(m,p.id);
  const idx=r.messages.findIndex(x=>x.id===m.id);
  if(idx>=0){
   r.messages[idx]=m;
   const el=feed?.querySelector(`[data-rid="${m.id}"]`);
   if(el)el.outerHTML=roomMsgHTML(m);
  }else{
   r.messages.push(m);addedCount++;
   if(r.messages.length>ROOM_MAX)r.messages.splice(0,r.messages.length-ROOM_MAX);
   if(feed){
    feed.querySelector('.room-empty')?.remove();
    feed.querySelector('.room-typing')?.remove();
    feed.insertAdjacentHTML('beforeend',roomMsgHTML(m));
   }
  }
 }
 if(typing!==undefined)r.typing=typing||null;
 if(feed){
  feed.querySelector('.room-typing')?.remove();
  const tyHTML=roomTypingHTML(r);
  if(tyHTML)feed.insertAdjacentHTML('beforeend',tyHTML);
  if(near)feed.scrollTop=feed.scrollHeight;
 }
 if(addedCount&&ui.opsChat.open&&ui.opsChat.min&&p===project()){ui.opsChat.unread+=addedCount;opsChatMini();}
 roomChrome();
}
export function roomAgentName(id){const a=agentById(id);return a?a.name:String(id||'').startsWith('sub:')?String(id).slice(4).toUpperCase():t('common.agentUpper');}
export function roomFace(id,cls=''){const a=agentById(id);return a?`<img class="room-face ${cls}" src="${portrait(a)}" alt="">`:`<span class="room-face ${cls} none">${icon('robot')}</span>`;}
export function roomMetaHTML(m,who,extra=''){const a=agentById(who);return`<div class="room-meta"><strong>${E(m.human?t('common.youUpper'):roomAgentName(who))}</strong>${a&&!extra?`<span>${E(roleLabel(a))}</span>`:''}${extra}${m.featureKey?`<em>${E(m.featureKey)}</em>`:''}<time>${clock(m.at)}</time></div>`;}
export function roomClip(str,n){str=String(str||'');return str.length>n?str.slice(0,n)+'…':str;}
export function roomMsgHTML(m){
 if(m.kind==='system')return`<div class="room-row system" data-rid="${m.id}"><p class="room-note ${m.tone||''}">${E(m.text)}</p></div>`;
 if(m.kind==='say'){const a=agentById(m.agentId),acts=m.activity||[],shown=acts.slice(-6);return`<div class="room-row say${m.thread?' thread':''}${m.human?' human':''}${a?.role==='commander'?' cmd':''}${m.error?' error':''}" data-rid="${m.id}">${m.human?`<span class="room-face human">${E(t('common.youUpper'))}</span>`:roomFace(m.agentId)}<div class="room-msg">${roomMetaHTML(m,m.agentId)}${m.text?`<div class="room-bubble">${renderMarkdown(m.text)}</div>`:''}${acts.length?`<ul class="room-acts">${acts.length>shown.length?`<li class="more">${E(t('room.moreActs',{count:acts.length-shown.length}))}</li>`:''}${shown.map(x=>`<li class="${x.error?'error':''}">${icon(x.icon)}<span>${E(x.text)}</span></li>`).join('')}</ul>`:''}</div></div>`;}
 if(m.kind==='call'){const to=m.to?roomAgentName(m.to):(m.toLabel||t('room.subagentUpper')).toUpperCase(),stText=t(m.status==='open'?'room.call.open':m.status==='cancelled'?'room.call.cancelled':m.status==='error'?'room.call.error':m.status==='async'?'room.call.async':'room.call.answered');
  return`<div class="room-row call ${m.status}" data-rid="${m.id}"><div class="room-call"><div class="room-call-faces">${roomFace(m.from)}<span class="room-call-line"><i></i></span>${roomFace(m.to||'sub:'+to)}</div><div class="room-msg">${roomMetaHTML(m,m.from,`<span>${E(t('room.calledWord'))}</span><strong>${E(to)}</strong>`)}${m.text?`<p class="room-call-ask">${E(roomClip(m.text,900))}</p>`:''}${m.answer?`<div class="room-call-answer"><b>${E(to)} ${E(stText)}</b>${renderMarkdown(roomClip(m.answer,1600))}</div>`:`<span class="room-call-state ${m.status}">${E(stText)}</span>`}</div></div></div>`;}
 if(m.kind==='baton'){const to=m.to?roomAgentName(m.to):t('common.youUpper');return`<div class="room-row baton" data-rid="${m.id}"><div class="room-baton"><div class="room-baton-track">${roomFace(m.from)}<span class="room-baton-run"><i></i></span>${m.to?roomFace(m.to):`<span class="room-face human">${E(t('common.youUpper'))}</span>`}</div><div class="room-msg">${roomMetaHTML(m,m.from,`<span>${E(t('room.batonWord'))}</span><strong>${E(to)}</strong>${m.to?'':`<span>${E(t('room.forReviewWord'))}</span>`}`)}${m.text?`<details class="room-delivery"><summary>${E(t(m.simulated?'room.deliverySim':'room.delivery'))}</summary><div class="room-md">${renderMarkdown(roomClip(m.text,8000))}</div></details>`:''}</div></div></div>`;}
 if(m.kind==='plan')return roomPlanHTML(m);
 if(m.kind==='review'){const f=featureById(m.featureId);return`<div class="room-row review" data-rid="${m.id}"><div class="room-card room-review">${icon('check')}<span><b>${E(m.featureKey)}</b> ${E(f?.title||'')} ${E(t(f?.status==='review'?'room.reviewAwaits':'room.reviewDone'))}</span>${f?.status==='review'?`<button class="btn sm primary" data-action="feature-open" data-id="${E(f.id)}">${E(t('room.reviewBtn'))}</button>`:f?`<em>${E(statusLabel(f.status))}</em>`:''}</div></div>`;}
 return'';
}
export function roomPlanHTML(m){
 const src={commander:t('room.planSrc.commander'),demo:t('room.planSrc.demo'),default:t('room.planSrc.default')}[m.source]||'';
 const items=m.items.map(it=>{const f=featureById(it.featureId);if(!f)return'';const briefs=it.route.map((id,i)=>it.briefs[i]?`<li><b>${E(roomAgentName(id))}</b>${E(it.briefs[i])}</li>`:'').join('');
  return`<div class="room-plan-item"><div class="room-plan-f"><b>${E(f.key)}</b><span>${E(f.title)}</span><em class="tag">${E(f.priority)}</em>${depsReady(f)?'':`<em class="tag">${E(t('room.awaitsDepsTag'))}</em>`}</div>${it.route.length?`<div class="room-route">${it.route.map((id,i)=>`${i?icon('arrow'):''}<span class="room-pill">${roomFace(id,'sm')}${E(roomAgentName(id))}</span>`).join('')}</div>`:`<p class="plan-error">${E(t('room.noRoute',{list:it.missing.join(', ')||t('room.specialistsFallback')}))}</p>`}${briefs?`<details${m.status==='awaiting'?' open':''}><summary>${E(t('room.cmdBriefs'))}</summary><ul class="room-briefs">${briefs}</ul></details>`:''}</div>`;}).join('');
 const foot=m.status==='awaiting'?`<div class="room-card-actions"><button class="btn ghost sm" data-action="room-cancel">${icon('close')}${E(t('common.cancel'))}</button><button class="btn primary sm" data-action="room-approve">${icon('play')}${E(t('room.execPlanBtn'))}</button></div>`:`<p class="room-card-state ${m.status}">${E(t(m.status==='approved'?'room.planApproved':'room.planCancelled'))}</p>`;
 return`<div class="room-row plan" data-rid="${m.id}"><div class="room-card room-plan ${m.status}"><div class="room-card-head">${icon('flow')}<strong>${E(t('room.planHead'))}</strong><span>${E(m.label||'')}</span><em>${E(src)}</em></div>${items}${foot}</div></div>`;
}
export function roomFeedEl(){return ui.opsChat.open&&ui.opsChat.pid===project().id?$('#roomFeed'):null;}
export function roomNear(el){return el.scrollHeight-el.scrollTop-el.clientHeight<140;}
export function roomPush(msg,p=project()){
 const r=roomOf(p),m={id:'rm'+(++r.seq),at:nowISO(),...msg};r.messages.push(m);roomOwner.set(m,p.id);roomQueue(m,p.id);if(r.messages.length>ROOM_MAX)r.messages.splice(0,r.messages.length-ROOM_MAX);
 const feed=roomFeedEl();if(feed&&p===project()){const near=roomNear(feed);feed.querySelector('.room-empty')?.remove();feed.querySelector('.room-typing')?.remove();feed.insertAdjacentHTML('beforeend',roomMsgHTML(m)+roomTypingHTML(r));if(near)feed.scrollTop=feed.scrollHeight;}
 if(ui.opsChat.open&&ui.opsChat.min&&p===project()){ui.opsChat.unread++;opsChatMini();}
 officeFeed();return m;
}
export const roomDirty=new Set();let roomFrame=0;
export function roomUpdate(m){if(!m)return;roomQueue(m,roomOwner.get(m));officeFeed();roomDirty.add(m);if(roomFrame)return;roomFrame=requestAnimationFrame(()=>{roomFrame=0;const list=[...roomDirty],feed=roomFeedEl();roomDirty.clear();if(!feed)return;const near=roomNear(feed);for(const x of list){const el=feed.querySelector(`[data-rid="${x.id}"]`);if(el)el.outerHTML=roomMsgHTML(x);}if(near)feed.scrollTop=feed.scrollHeight;});}
export function roomRemove(m){const r=roomOf(),i=r.messages.indexOf(m);if(i>=0)r.messages.splice(i,1);roomQueue(m,roomOwner.get(m)||project().id,true);roomFeedEl()?.querySelector(`[data-rid="${m.id}"]`)?.remove();officeFeed();}
export function roomTypingHTML(r){const ty=r.typing;return ty?`<div class="room-row room-typing">${roomFace(ty.agentId,'sm')}<span><b>${E(roomAgentName(ty.agentId))}</b> ${E(ty.label||t('room.typingDefault'))}</span><i class="room-dots"><b></b><b></b><b></b></i></div>`:'';}
export function roomTyping(agentId,label=''){const r=roomOf();r.typing=agentId?{agentId,label}:null;const feed=roomFeedEl();if(feed){const near=roomNear(feed);feed.querySelector('.room-typing')?.remove();feed.insertAdjacentHTML('beforeend',roomTypingHTML(r));if(near)feed.scrollTop=feed.scrollHeight;}roomChrome();}
// Already passed the baton in feature f (route index up to the current step, not the one holding it): room crew and office ✓.
export function deliveredIn(f,id){if(!f||f.currentAgentId===id)return false;const i=f.route.indexOf(id);return i>=0&&i<=f.step;}
export function hasOpenCallFrom(agentId,p=project()){
 const r=runnerOf(p);if(!r||!agentId)return false;
 const from=r.roomSeq??-1,msgs=roomOf(p).messages;
 for(let i=msgs.length-1;i>=0;i--){const m=msgs[i],seq=+String(m.id).slice(2)||0;if(seq<=from)break;if(m.kind==='call'&&m.status==='open'&&m.from===agentId)return true;}
 return false;
}
function isAgentCalled(agentId,r){
 if(roomCalling.has(agentId))return true;
 return Array.isArray(r?.active)&&r.active.some(s=>Array.isArray(s.calling)&&s.calling.includes(agentId));
}
function activeStepOfAgent(agentId,r){
 return Array.isArray(r?.active)?r.active.find(s=>s.agentId===agentId)||null:null;
}
/* Canonical honest run states ('working' | 'waiting' | 'done' | 'error' | 'disconnected' | 'unknown', plus 'idle' when no run applies).
   Stream silence past silenceThresholdMs() yields 'unknown' and never transitions a run to 'error'. */
export function runStateOf(p=project(),now=Date.now()){
 const r=runnerOf(p);
 if(r){
  if(r.streamState==='disconnected')return'disconnected';
  if(r.phase==='awaiting'||r.paused)return'waiting';
  const hasLiveChild=!!(r.runId||r.planRunId||(Array.isArray(r.active)&&r.active.some(s=>s.runId)));
  const stepSilent=Array.isArray(r.active)&&r.active.some(s=>s.runId&&(s.streamState==='unknown'||isStreamSilent(s.lastActivityAt,now)));
  if(hasLiveChild&&(stepSilent||r.streamState==='unknown'||isStreamSilent(r.lastActivityAt,now)))return'unknown';
  return'working';
 }
 if(orphanOf(p))return'disconnected';
 const lr=lastRunOf(p);
 if(lr&&RUN_STATES.includes(lr.state))return lr.state;
 if(p?.features?.some(f=>f.status==='review'))return'waiting';
 if(p?.features?.length&&p.features.every(f=>f.status==='done'))return'done';
 return'idle';
}
export function agentRunState(a,p=project(),f=undefined,now=Date.now()){
 if(!a)return'idle';
 const r=runnerOf(p);
 if(r){
  const disc=r.streamState==='disconnected';
  const fs=f!==undefined?(f?[f]:[]):activeFeatures(p);
  const af=fs.find(x=>x.currentAgentId===a.id)||null;
  const st=activeStepOfAgent(a.id,r);
  const actAt=st?.lastActivityAt??r.lastActivityAt;
  const hasProc=st?!!st.runId:!!(r.runId||r.planRunId);
  const silent=hasProc&&((st?st.streamState==='unknown':r.streamState==='unknown')||isStreamSilent(actAt,now));
  if(a.id===p.commanderId&&r.phase==='planning')return disc?'disconnected':silent?'unknown':'working';
  if(a.id===p.commanderId&&r.phase==='awaiting')return'waiting';
  if(isAgentCalled(a.id,r))return disc?'disconnected':r.paused?'waiting':silent?'unknown':'working';
  if(af){
   if(disc)return'disconnected';
   if(r.paused)return'waiting';
   if(silent)return'unknown';
   if(hasOpenCallFrom(a.id,p))return'waiting';
   return'working';
  }
  if(fs.some(x=>deliveredIn(x,a.id)))return'done';
  if(fs.some(x=>x.route.indexOf(a.id)>x.step))return'waiting';
  return'idle';
 }
 if(orphanOf(p)?.agentId===a.id)return'disconnected';
 const lr=lastRunOf(p);
 if(lr&&lr.agentId===a.id&&['done','error','disconnected'].includes(lr.state))return lr.state;
 return'idle';
}
// What a squad member is doing in the current run (room crew column and office popups).
export function crewStatus(a,p=project(),f=undefined,now=Date.now()){
 const r=runnerOf(p);
 if(r){
  const disc=r.streamState==='disconnected';
  const fs=f!==undefined?(f?[f]:[]):activeFeatures(p);
  const af=fs.find(x=>x.currentAgentId===a.id)||null;
  const st=activeStepOfAgent(a.id,r);
  const actAt=st?.lastActivityAt??r.lastActivityAt;
  const hasProc=st?!!st.runId:!!(r.runId||r.planRunId);
  const silent=hasProc&&((st?st.streamState==='unknown':r.streamState==='unknown')||isStreamSilent(actAt,now));
  const secs=Math.max(1,Math.floor(silentDurationMs(actAt,now)/1000));
  if(a.id===p.commanderId&&['planning','awaiting'].includes(r.phase)){
   if(r.phase==='awaiting')return['waiting',t('room.crew.awaiting')];
   if(disc)return['disconnected',t('room.crew.disconnected')];
   if(silent)return['unknown',t('room.crew.unknown',{secs})];
   return['plan',t('room.crew.planning')];
  }
  if(isAgentCalled(a.id,r)){
   if(disc)return['disconnected',t('room.crew.disconnected')];
   if(r.paused)return['waiting',t('room.crew.paused')];
   if(silent)return['unknown',t('room.crew.unknown',{secs})];
   return['call',t('room.crew.call')];
  }
  if(af){
   if(disc)return['disconnected',t('room.crew.disconnected')];
   if(r.paused)return['waiting',t('room.crew.paused')];
   if(silent)return['unknown',t('room.crew.unknown',{secs})];
   if(hasOpenCallFrom(a.id,p))return['waiting',t('room.crew.waitingCall')];
   return['baton',fs.length>1?`${t('room.crew.baton')} · ${af.key}`:t('room.crew.baton')];
  }
  if(fs.some(x=>x.route.indexOf(a.id)>x.step))return['queue',t('room.crew.queue')];
  if(fs.some(x=>deliveredIn(x,a.id)))return['done',t('room.crew.done')];
  if(a.id===p.commanderId)return['plan',t('room.crew.coord')];
  return['idle',t('room.crew.idle')];
 }
 if(orphanOf(p)?.agentId===a.id)return['disconnected',t('room.crew.disconnected')];
 const lr=lastRunOf(p);
 if(lr&&lr.agentId===a.id){
  if(lr.state==='error')return['error',t('room.crew.error')];
  if(lr.state==='disconnected')return['disconnected',t('room.crew.disconnected')];
  if(lr.state==='done')return['done',t('room.crew.done')];
 }
 return['idle',t('room.crew.idle')];
}
export function roomCrewHTML(p=project()){
 const team=p.agentIds.map(agentById).filter(Boolean).sort((a,b)=>(b.role==='commander')-(a.role==='commander'));
 return`<div class="room-crew-head">SQUAD / ${E(squadById(p.squadId)?.name||'')}</div>${team.map(a=>{const [k,label]=crewStatus(a,p);return`<div class="room-crew-row ${k}" data-state="${agentRunState(a,p)}">${roomFace(a.id,'sm')}<strong>${E(a.name)}</strong><span>${E(roleLabel(a))}</span><em>${E(label)}</em></div>`;}).join('')}`;
}
export function roomStatus(p=project(),now=Date.now()){
 const r=runnerOf(p);
 if(!r){
  if(orphanOf(p))return t('room.status.disconnectedIdle');
  const lr=lastRunOf(p);
  if(lr){
   if(lr.state==='error')return t('room.status.error',{key:lr.featureKey||p?.code||''});
   if(lr.state==='disconnected')return t('room.status.disconnectedIdle');
   if(lr.state==='done')return t('room.status.done');
  }
  return t(roomOf(p).messages.length?'room.status.idle':'room.status.none');
 }
 if(r.streamState==='disconnected')return t('room.status.disconnected');
 if(r.phase==='awaiting')return t('room.status.awaiting');
 if(r.paused)return t(r.inFlight?'room.status.pausing':'room.status.paused');
 const hasLiveChild=!!(r.runId||r.planRunId||(Array.isArray(r.active)&&r.active.some(s=>s.runId)));
 const stepSilent=Array.isArray(r.active)&&r.active.some(s=>s.runId&&(s.streamState==='unknown'||isStreamSilent(s.lastActivityAt,now)));
 if(hasLiveChild&&(stepSilent||r.streamState==='unknown'||isStreamSilent(r.lastActivityAt,now))){
  const secs=Math.max(1,Math.floor(silentDurationMs(r.lastActivityAt,now)/1000));
  return t('room.status.unknown',{secs});
 }
 if(r.phase==='planning')return t('room.status.planning');
 const fs=activeFeatures(p);
 if(fs.length>1)return t('room.status.parallel',{count:fs.length,items:fs.map(x=>`${x.key} · ${agentById(x.currentAgentId)?.name||'?'}`).join(', ')});
 const f=fs[0],a=agentById(f?.currentAgentId);
 return f&&a?t('room.status.step',{key:f.key,step:f.step+1,total:f.route.length,agent:a.name}):t('room.status.selecting');
}
export function roomControlsHTML(){const r=runnerOf(),rc=runControl(r),orph=!r?orphanOf():null;return`${ui.consoles.length?`<button class="btn ghost sm" data-action="console">${icon('terminal')}${E(t('home.consoleBtn'))}</button>`:''}${orph?`${orph.kind!=='plan'?`<button class="btn primary sm" data-action="run-reattach">${icon('radio')}${E(t('orphan.reattachBtn'))}</button>`:''}<button class="btn danger sm" data-action="run-cancel-orphan">${icon('stop')}${E(t('orphan.cancelBtn'))}</button>`:''}${rc?`<button class="btn sm${r.phase==='awaiting'?' primary':''}" data-action="run" ${rc.busy?'disabled':''}>${icon(rc.icon)}${E(rc.label)}</button><button class="btn danger sm" data-action="stop">${icon('stop')}${E(t('home.stopBtn'))}</button>`:''}`;}
export function roomChrome(){officeFeed();if(!ui.opsChat.open)return;const r=runnerOf();if(ui.opsChat.min)opsChatMini();const close=$('#opsChatClose');if(close)close.hidden=!!r;const st=$('#roomStatus');if(st){const rs=runStateOf();st.textContent=roomStatus();st.parentElement.dataset.state=rs;st.parentElement.classList.toggle('idle',!r&&rs==='idle');}const crew=$('#roomCrew');if(crew)crew.innerHTML=roomCrewHTML();const ctl=$('#roomControls'),html=roomControlsHTML();if(ctl&&ctl.dataset.html!==html){ctl.innerHTML=html;ctl.dataset.html=html;}}
/* Office view of the run (MapNetwork.ops): a popup over each agent at work (who it is, what it is doing now) and the errands the
   office walks (the commander's briefing, the baton carried to the next desk, the delivery to the commander for review). Errands are
   room messages numbered by their seq, so the last delivery still plays after the run ends. Sent by render() and on room changes. */
export let officeFrame=0,officeSig='';
export function officeText(str,n=120){return roomClip(String(str||'').replace(/```[\s\S]*$/,'').replace(/[`*_#>|]/g,'').replace(/\s+/g,' ').trim(),n);}
export function officeOps(now=Date.now()){
 const p=project(),r=roomOf(p),run=runnerOf(p),fs=activeFeatures(p),tag=liveMode()?'CLAUDE':'DEMO',from=run?.roomSeq??-1,msgs=r.messages.slice(-60),seqOf=m=>+String(m.id).slice(2)||0,crew=[],seenCrew=new Set();
 const pop=(a,x)=>({id:a.id,name:a.name,role:roleLabel(a),img:portrait(a),say:speech(a.id),...x,ico:icon(x.icon||'radio')});
 const speech=id=>{const m=said(id,m=>!!String(m.text||'').trim());return m?officeText(m.text,160):'';};
 const said=(id,ok)=>{for(let i=msgs.length-1;i>=0;i--){const m=msgs[i];if(seqOf(m)<=from)break;if(m.kind==='say'&&!m.human&&m.agentId===id&&ok(m))return m;}return null;};
 const doing=(m,fb)=>{const act=m?.activity?.at(-1);return act?{icon:act.icon,doing:act.text}:fb;};
 const openCall=ok=>{for(let i=msgs.length-1;i>=0;i--){const m=msgs[i];if(seqOf(m)<=from)break;if(m.kind==='call'&&m.status==='open'&&ok(m))return m;}return null;};
 const disc=!!run&&run.streamState==='disconnected';
 const planSilent=!!run&&!disc&&!!(run.runId||run.planRunId)&&(run.streamState==='unknown'||isStreamSilent(run.lastActivityAt,now));
 const planSecs=run?Math.max(1,Math.floor(silentDurationMs(run.lastActivityAt,now)/1000)):0;
 if(run&&['planning','awaiting'].includes(run.phase)){const c=agentById(p.commanderId),plan=run.phase==='planning';
  if(c){seenCrew.add(c.id);crew.push(pop(c,{tone:!plan?'wait':disc?'disconnected':planSilent?'unknown':'plan',chip:!plan?t('office.chipAwaiting'):disc?t('office.chipDisconnected'):planSilent?t('office.chipUnknown',{secs:planSecs}):t('office.chipPlanning'),...(!plan?{icon:'check',doing:t('office.doingAwait')}:disc?{icon:'radio',doing:t('office.doingDisconnected')}:planSilent?{icon:'clock',doing:t('office.doingUnknown')}:doing(said(c.id,m=>!m.featureKey),{icon:'flow',doing:t('office.doingPlan',{label:run.label})})),foot:`${String(run.label||'').toUpperCase()} · ${tag}`,hold:'war'}));}}
 if(run?.phase==='running'){
  for(const f of fs){
   const a=agentById(f.currentAgentId);if(!a||seenCrew.has(a.id))continue;
   seenCrew.add(a.id);
   const st=activeStepOfAgent(a.id,run),actAt=st?.lastActivityAt??run.lastActivityAt;
   const hasProc=st?!!st.runId:!!(run.runId||run.planRunId);
   const silent=!disc&&hasProc&&((st?st.streamState==='unknown':run.streamState==='unknown')||isStreamSilent(actAt,now));
   const secs=Math.max(1,Math.floor(silentDurationMs(actAt,now)/1000));
   const call=openCall(m=>m.from===a.id),callee=call&&roomAgentName(call.to||'sub:'+(call.toLabel||t('room.subagentUpper'))),waiting=call&&!run.paused;
   crew.push(pop(a,{tone:disc?'disconnected':run.paused?'wait':silent?'unknown':waiting?'call':'work',chip:disc?t('office.chipDisconnected'):run.paused?t(run.inFlight?'office.chipPausing':'office.chipPaused'):silent?t('office.chipUnknown',{secs}):waiting?t('office.chipCalled',{name:callee}):t('office.chipWorking'),...(disc?{icon:'radio',doing:t('office.doingDisconnected')}:silent?{icon:'clock',doing:t('office.doingUnknown')}:waiting?{icon:'phone',doing:t('office.doingWaitCall',{name:callee})}:doing(said(a.id,m=>m.featureKey===f.key&&!m.thread),{icon:'radio',doing:officeText(defaultBrief(a,f))})),foot:t('office.footStep',{key:f.key,step:f.step+1,total:f.route.length,tag})}));
   const calledIds=new Set([...roomCalling,...(Array.isArray(st?.calling)?st.calling:[])]);
   for(const cid of calledIds){
    const b=agentById(cid);if(!b||seenCrew.has(b.id))continue;
    const card=openCall(m=>m.to===cid),caller=agentById(card?.from)||a;
    if(caller.id!==a.id)continue;
    seenCrew.add(b.id);
    crew.push(pop(b,{tone:disc?'disconnected':silent?'unknown':'call',chip:disc?t('office.chipDisconnected'):silent?t('office.chipUnknown',{secs}):t('office.chipAnswering',{name:caller.name}),...(disc?{icon:'radio',doing:t('office.doingDisconnected')}:silent?{icon:'clock',doing:t('office.doingUnknown')}:doing(card&&said(b.id,m=>m.thread===card.id),{icon:'phone',doing:officeText(card?.text||t('office.doingCalledBy',{name:caller.name}))})),foot:t('office.footCall',{key:f.key,tag}),hold:'call',peer:caller.id}));
   }
  }
 }
 const lr=lastRunOf(p);
 const postRun=!run?(orphanOf(p)||(lr&&['error','disconnected'].includes(lr.state)?lr:null)):null;
 if(postRun){
  const a=agentById(postRun.agentId);
  if(a&&p.agentIds.includes(a.id)){
   const isErr=postRun.state==='error';
   crew.push(pop(a,{tone:isErr?'error':'disconnected',chip:t(isErr?'office.chipError':'office.chipDisconnected'),icon:isErr?'close':'radio',doing:officeText(postRun.message||t(isErr?'office.doingError':'office.doingDisconnected')),foot:`${postRun.featureKey||p.code} · CLAUDE`}));
  }
 }
 const events=[];
 for(const m of msgs){const seq=seqOf(m);if(m.ops==='stop'){events.push({seq,stop:1});continue;}
  const mover=m.kind==='baton'?m.from:m.agentId,a=agentById(mover);if(!a)continue;let x=null;
  if(m.ops==='brief'&&m.to)x={peer:m.to,tone:'plan',chip:t('office.chipBriefing',{name:roomAgentName(m.to)}),icon:'flow',doing:t('office.doingBrief',{key:m.featureKey,name:roomAgentName(m.to)})};
  else if(m.kind==='baton'&&m.to)x={peer:m.to,tone:'baton',chip:t('office.chipBaton',{name:roomAgentName(m.to)}),icon:'arrow',doing:t('office.doingBaton',{key:m.featureKey})};
  else if(m.kind==='baton'&&!m.spawn&&p.commanderId&&p.commanderId!==m.from&&agentById(p.commanderId))x={peer:p.commanderId,tone:'done',chip:t('office.chipReview'),icon:'check',doing:t('office.doingReview',{key:m.featureKey})};
  if(x)events.push({seq,mover,peer:x.peer,pop:pop(a,{...x,peer:undefined,foot:`${m.featureKey} · ${m.simulated===false?'CLAUDE':'DEMO'}`})});}
 return{room:p.id,seq:r.seq,run:run?{phase:run.phase,paused:!!run.paused,state:runStateOf(p,now)}:null,crew,events};
}
export function officeSigOf(d){return JSON.stringify(d,(k,v)=>k==='img'||k==='ico'?undefined:v);}
export function officeMark(d){officeSig=officeSigOf(d);return d;}
export function officeSend(){cancelAnimationFrame(officeFrame);officeFrame=0;const d=officeOps(),sig=officeSigOf(d);if(sig===officeSig)return;officeSig=sig;MapNetwork.ops?.(d);}
export function officeFeed(){if(!officeFrame)officeFrame=requestAnimationFrame(officeSend);}
// Somebody is watching the map ('office' | 'city', motion on): the demo spaces its beats (and waits for the office's walks).
export function officeLive(){return MapNetwork.officeOps?.live()||'';}
export function officeSettled(){officeSend();return MapNetwork.officeOps?.settled()??true;}
/* Operation chat: replaces the room modal. Opening it (every run start, the room action, the War Room) takes the person to the Squad
   map in the isometric office; the panel takes the left HUD's place (#workspace.ops-chat-on hides the roster and the agent/briefing
   buttons) and keeps the room's DOM ids, so roomPush/roomUpdate/roomTyping/roomChrome feed it as they fed the modal. It can be
   minimized (a bar with the last message and the unread count; the office popups carry the run) and closed only with no run. */
export function opsChatOn(){return ui.opsChat.open&&ui.view==='network';}
export function openOpsChat(){
 if(state.settings.squadView!=='office'){state.settings.squadView='office';save();}
 ui.opsChat={open:true,min:false,unread:0,pid:''};
 if(ui.view!=='network')goView('network');else render();
}
export function opsChatBuild(p=project()){
 const el=$('#opsChat'),r=roomOf(p),live=liveMode(),c=agentById(p.commanderId),rs=runStateOf(p);ui.opsChat.pid=p.id;
 el.innerHTML=`<header class="oc-head">${c?`<img class="oc-avatar" src="${portrait(c)}" alt="">`:`<span class="oc-avatar none">${icon('squad')}</span>`}<div class="oc-title"><strong>${E(p.code)} · ${E(p.name)}</strong><span class="room-status${!runner&&rs==='idle'?' idle':''}" data-state="${rs}"><i></i><span id="roomStatus">${E(roomStatus(p))}</span></span></div>${live?'':'<em class="tag">DEMO</em>'}<button class="icon-button oc-min" data-action="ops-chat-min" aria-label="${E(t('room.minAria'))}" title="${E(t('room.minTip'))}"><span></span></button><button class="icon-button" id="opsChatClose" data-action="ops-chat-close" aria-label="${E(t('room.closeAria'))}" title="${E(t('common.close'))}"${runner?' hidden':''}>${icon('close')}</button></header><div class="room-crew" id="roomCrew" aria-label="Squad">${roomCrewHTML(p)}</div><div class="room-feed" id="roomFeed" aria-live="polite">${r.messages.map(roomMsgHTML).join('')||`<p class="room-empty">${E(t('room.empty'))}</p>`}${roomTypingHTML(r)}</div><footer class="oc-foot"><div class="flex wrap" id="roomControls">${roomControlsHTML()}</div><span class="oc-dir">${E(live?t('room.footLive',{dir:projectDirLabel(p)}):t('room.footDemo'))}</span></footer><button class="oc-mini" id="opsChatMini" data-action="ops-chat-restore" aria-label="${E(t('room.openAria'))}"></button><div class="oc-split" id="ocSplit" role="separator" aria-orientation="vertical" tabindex="0" aria-label="${E(t('room.splitAria'))}" title="${E(t('room.splitTip'))}"></div>`;
 opsChatMini();opsChatScroll();
}
export function opsChatScroll(){requestAnimationFrame(()=>{const feed=$('#roomFeed');if(feed)feed.scrollTop=feed.scrollHeight;});}
export const OPS_CHAT_KIND={plan:'room.kind.plan',call:'room.kind.call',baton:'room.kind.baton',review:'room.kind.review'};
export function opsChatMini(){
 const el=$('#opsChatMini');if(!el)return;const r=roomOf(),m=r.messages.at(-1),who=m?.human?t('common.you'):m?.kind==='say'||m?.kind==='plan'?roomAgentName(m.agentId||project().commanderId):'',n=ui.opsChat.unread,rs=runStateOf();
 const kindText=m&&OPS_CHAT_KIND[m.kind]?t(OPS_CHAT_KIND[m.kind]):m?.text;
 const text=m?officeText(m.kind==='say'||m.kind==='system'?m.text:kindText,90):t('room.miniEmpty');
 el.innerHTML=`<span class="oc-mini-dot${runner?' live':''}" data-state="${rs}"></span><span class="oc-mini-text"><strong>${E(t('room.miniTitle',{code:project().code}))}</strong><small>${who?`<b>${E(who)}:</b> `:''}${E(text)}</small></span>${n?`<em class="oc-unread">${n>99?'99+':n}</em>`:''}`;
}
export function opsChatMin(min){ui.opsChat.min=min;if(!min)ui.opsChat.unread=0;renderOpsChat();if(!min){opsChatScroll();$('#roomFeed')?.focus?.({preventScroll:true});}}
export function opsChatClose(){if(runner)return opsChatMin(true);ui.opsChat.open=false;render();}
export function renderOpsChat(){
 const el=$('#opsChat');if(!el)return;const on=opsChatOn(),ws=$('#workspace'),dock=opsChatDockW();ws.classList.toggle('ops-chat-on',on);el.hidden=!on;
 ws.classList.toggle('ops-chat-dock',!!dock);ws.style.setProperty('--oc-w',opsChatWidth()+'px');MapNetwork.setInset?.(dock);if(!on)return;
 if(ui.opsChat.pid!==project().id||!el.firstChild)opsChatBuild();
 el.classList.toggle('min',ui.opsChat.min);if(ui.opsChat.min)opsChatMini();opsChatSplitAria();
}
/* Docked on the left edge, from under the top bar to the bottom (#workspace --oc-w, .ops-chat-dock moves the bottom strip aside and
   MapNetwork.setInset centres the map in the free area). Width: drag the right edge (#ocSplit, pointer capture), ←/→ by 24 px,
   Home/End go to the limits, double click goes back to the default. Kept in the workspace (state.settings.opsChat, 0 = default). */
export const OPS_CHAT_W=380;
// At most half the window (720 px), leaving the top bar room for its tabs and status (measured once per window width).
export let opsChatRoom=null;
export function opsChatLimits(){if(!opsChatRoom||opsChatRoom.w!==innerWidth){const nav=$('.topbar .mode-nav')?.offsetWidth||460,meta=$('.topbar .system-meta')?.offsetWidth||260;opsChatRoom={w:innerWidth,hi:Math.max(300,Math.round(Math.min(720,innerWidth*.5,innerWidth-nav-meta-90)))};}return[300,opsChatRoom.hi];}
export function opsChatWidth(px=state.settings.opsChat){const [lo,hi]=opsChatLimits();return Math.round(Math.min(hi,Math.max(lo,px||OPS_CHAT_W)));}
export function opsChatDockW(){return opsChatOn()&&!ui.opsChat.min&&innerWidth>900?opsChatWidth():0;}
export function opsChatSplitAria(w=opsChatWidth()){const split=$('#ocSplit');if(!split)return;const [lo,hi]=opsChatLimits();split.setAttribute('aria-valuemin',lo);split.setAttribute('aria-valuemax',hi);split.setAttribute('aria-valuenow',w);}
export function opsChatSideSet(px,persist){
 const w=opsChatWidth(px);$('#workspace').style.setProperty('--oc-w',w+'px');MapNetwork.setInset?.(opsChatDockW()?w:0);opsChatSplitAria(w);
 if(persist){const v=px?w:0;if(state.settings.opsChat!==v){state.settings.opsChat=v;save();}}
}
export function opsChatSplitDrag(event){
 const split=event.target.closest?.('#ocSplit');if(!split||event.button>0)return;event.preventDefault();split.focus();split.setPointerCapture?.(event.pointerId);document.body.classList.add('oc-resizing');
 opsChatRoom=null;const left=$('#workspace').getBoundingClientRect().left;let px=0;const move=e=>{px=e.clientX-left;opsChatSideSet(px);};
 const up=()=>{split.removeEventListener('pointermove',move);split.removeEventListener('pointerup',up);split.removeEventListener('pointercancel',up);document.body.classList.remove('oc-resizing');if(px)opsChatSideSet(px,true);};
 split.addEventListener('pointermove',move);split.addEventListener('pointerup',up);split.addEventListener('pointercancel',up);
}
export function opsChatSplitKey(event){const [lo,hi]=opsChatLimits(),cur=opsChatWidth(),px={ArrowLeft:cur-24,ArrowRight:cur+24,Home:lo,End:hi}[event.key];if(px==null)return;event.preventDefault();opsChatSideSet(px,true);}
// A step opens with the agent saying what it takes on (the commander's instruction when there is one).
export function roomStepStart(f,prevId){
 const a=agentById(f.currentAgentId);if(!a)return;const prev=agentById(prevId),brief=f.briefs?.length===f.route.length?f.briefs[f.step]:'',part=brief||defaultBrief(a,f),partStr=part.charAt(0).toLowerCase()+part.slice(1);
 roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:prev?t('room.stepStartPrev',{key:f.key,prev:prev.name,part:partStr}):t('room.stepStartFirst',{key:f.key,part:partStr})});
 roomTyping(a.id,t('room.typingWorking'));
}
// A demo step is a list of beats (first action, a call to a colleague and its answer, the other actions, the summary). Nobody watching
// the map: simulationStep plays them all in one tick; watched: one per scheduleStep, so the office walks and the city shows each of them.
export function simBeats(f,a){
 const fam=roleFamilyOf(a),key=SIM_WORK_ACTS[fam]?fam:'default',say=t(`sim.work.${key}.say`),k=slugOf(`${f.key} ${f.title}`).slice(0,40),chips=SIM_WORK_ACTS[key].map(([ic,ak])=>({kind:'act',icon:ic,text:t(`sim.work.${key}.${ak}`,{k})}));
 const p=project(),adr=agentById(squadById(p.squadId)?.adrId),prev=agentById(f.route[f.step-1]),to=['po','architect','qa','commander'].includes(fam)?null:adr&&adr.id!==a.id&&p.agentIds.includes(adr.id)?adr:prev;
 const beats=chips.slice(0,1);if(to&&to.id!==a.id)beats.push({kind:'call',to:to.id},{kind:'answer'});beats.push(...chips.slice(1),{kind:'done',text:say});
 return{fid:f.id,aid:a.id,step:f.step,fam,i:0,beats,msg:null,card:null};
}
export function simBeat(s,b){
 const f=featureById(s.fid),a=agentById(s.aid);if(!f||!a||!b)return;
 if(b.kind==='act'){if(!s.msg)s.msg=roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:'',activity:[]});s.msg.activity.push({icon:b.icon,text:b.text});roomUpdate(s.msg);}
 else if(b.kind==='call'){const ck=s.fam==='backend'||s.fam==='frontend'?`sim.call.${s.fam}`:'sim.call.default';s.card=roomPush({kind:'call',from:a.id,to:b.to,featureKey:f.key,status:'open',text:t(ck,{f:f.key})});roomCalling.add(b.to);roomChrome();}
 else if(b.kind==='answer'){const c=s.card;if(!c||c.status!=='open')return;c.status='answered';c.answer=t(agentById(c.to)?.role==='architect'?'sim.answer.architect':'sim.answer.default');roomCalling.delete(c.to);roomUpdate(c);roomChrome();}
 else if(b.kind==='done'){if(s.msg){s.msg.text=b.text;roomUpdate(s.msg);}else s.msg=roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:b.text});}
}
// Live stream -> room: text becomes bubbles, tools become activity chips, the Agent tool becomes a call card whose subagent talks in a thread.
export function roomCtx(a,f,keys){return{agentId:a.id,key:f.key,keys:keys||{},calls:new Map(),cards:new Map(),last:{},lastMain:null};}
export function toolActivity(b){const i=b.input||{},hint=String(i.file_path||i.notebook_path||i.path||i.command||i.pattern||i.url||i.query||i.description||'').replace(/\s+/g,' ').trim().slice(0,160),file=['Read','Edit','MultiEdit','Write','NotebookEdit'].includes(b.name);
 const [ic,verb]={Read:['file',t('toolAct.Read')],Edit:['edit',t('toolAct.Edit')],MultiEdit:['edit',t('toolAct.Edit')],Write:['edit',t('toolAct.Write')],NotebookEdit:['edit',t('toolAct.Edit')],Bash:['terminal',t('toolAct.Bash')],Glob:['search',t('toolAct.Glob')],Grep:['search',t('toolAct.Grep')],WebFetch:['globe',t('toolAct.WebFetch')],WebSearch:['globe',t('toolAct.WebSearch')],TodoWrite:['check',t('toolAct.TodoWrite')]}[b.name]||['cog',b.name];
 return{icon:ic,text:`${verb}${hint&&b.name!=='TodoWrite'?' '+(file?hint.replace(/^.*[\\/](?=[^\\/]+$)/,''):hint):''}`};}
export function toolResultText(c){return typeof c==='string'?c:Array.isArray(c)?c.map(x=>typeof x==='string'?x:x?.text||'').join('\n').trim():'';}
// A foreground subagent's result is framed by Claude Code ("[Subagent hand-back] ... The report follows:", every report line indented, then agentId/usage): keep the report.
export function subagentReport(str){str=String(str||'');if(!/^\[Subagent hand-back\]/.test(str))return str.trim();const out=[];for(const l of str.slice(str.indexOf('\n')+1).split('\n')){if(l&&!l.startsWith('  '))break;out.push(l.slice(2));}return out.join('\n').trim();}
export function roomEvent(ctx,evt){
 if(evt.type==='assistant'){
  const parent=evt.parent_tool_use_id||null,who=parent?ctx.calls.get(parent):ctx.agentId,thread=parent?ctx.cards.get(parent)?.id:undefined;if(!who)return;
  for(const b of evt.message?.content||[]){
   if(b.type==='text'&&b.text.trim()){const raw=b.text.trim();const m=roomPush({kind:'say',agentId:who,featureKey:ctx.key,thread,text:roomClip(raw,1600),raw:raw.slice(0,400)});ctx.last[who]=m;if(!parent)ctx.lastMain=m;}
   else if(b.type==='tool_use'&&b.name==='Agent'&&!parent){const type=String(b.input?.subagent_type||t('room.subagentLower')),target=ctx.keys[type]||null,id=target||'sub:'+type;ctx.calls.set(b.id,id);if(target)roomCalling.add(target);
    ctx.cards.set(b.id,roomPush({kind:'call',from:ctx.agentId,to:target,toLabel:target?'':type,featureKey:ctx.key,text:String(b.input?.prompt||b.input?.description||''),status:'open'}));ctx.lastMain=null;roomChrome();}
   else if(b.type==='tool_use'){let m=ctx.last[who];if(!m){m=roomPush({kind:'say',agentId:who,featureKey:ctx.key,thread,text:'',activity:[]});ctx.last[who]=m;}(m.activity??=[]).push({...toolActivity(b),toolId:b.id});roomUpdate(m);if(!parent)ctx.lastMain=null;}
  }
 }else if(evt.type==='user'){
  for(const b of evt.message?.content||[]){if(b.type!=='tool_result')continue;const card=ctx.cards.get(b.tool_use_id);
   if(card){const answer=subagentReport(toolResultText(b.content)),async=/^Async agent launched/i.test(answer),who=ctx.calls.get(b.tool_use_id),last=ctx.last[who];card.status=b.is_error?'error':async?'async':'answered';card.answer=async?'':answer;
    // The colleague's last line in the thread is usually the report itself: the card shows it once.
    if(last?.thread===card.id&&last.raw&&!last.activity?.length&&answer.startsWith(last.raw.slice(0,300)))roomRemove(last);roomCalling.delete(who);ctx.last[who]=null;roomUpdate(card);roomChrome();}
   else if(b.is_error){const m=Object.values(ctx.last).find(x=>x?.activity?.some(y=>y.toolId===b.tool_use_id)),act=m?.activity.find(y=>y.toolId===b.tool_use_id);if(act){act.error=true;roomUpdate(m);}}}
 }
}
// Colleagues the agent may call (Claude Code subagents, --agents): each keeps its own instructions, tools, model and effort, never beyond the caller's session.
export function squadSubagents(a,p=project(),r=runtime()){
 const defs={},keys={};
 for(const m of p.agentIds.map(agentById).filter(Boolean)){if(m.id===a.id)continue;const base=(agentSlug(m).slice(0,40).replace(/-+$/,'')||'agent');let key=base,n=2;while(keys[key])key=`${base}-${n++}`;
  const o=runOptionsFor(m,r,p),def={description:t('prompt.called.desc',{name:m.name,role:roleLabel(m),desc:String(m.description||'').replace(/\s+/g,' ').trim()}).slice(0,760)+t('prompt.called.descCall',{name:m.name}),prompt:(agentSystemPrompt(m)+'\n\n'+calledAgentSystem()).slice(0,58000)};
  if(o.tools)def.tools=o.tools;if(o.model)def.model=o.model;if(o.effort)def.effort=o.effort;defs[key]=def;keys[key]=m.id;}
 return{defs,keys};
}
export function stepRunOptions(a,p=project(),r=runtime()){
 const o=runOptionsFor(a,r,p),{defs,keys}=squadSubagents(a,p,r);if(!Object.keys(defs).length)return{options:o,keys};
 return{options:{...o,agents:defs,forwardSubagents:true,tools:o.tools?[...o.tools,'Agent']:undefined,allowedTools:[...new Set([...o.allowedTools,'Agent'])]},keys};
}
/* The commander plans the scope before anything runs: routes and one instruction per agent, approved by the person in the room. */
export function commanderPlanPrompt(p,owner,suggest){
 const clip=(t,n)=>{t=String(t||'').trim();return t.length>n?t.slice(0,n)+' [...]':t;},sp=sprintById(owner.sprintId,p);
 return[t('prompt.plan.opTitle',{code:p.code,name:p.name}),`${t('prompt.plan.briefingHead')}\n${clip(p.briefing,4000)}`,
  `${t('prompt.plan.scopeHead')}\n${owner.kind==='feature'?t('prompt.plan.onlyFeature',{key:suggest[0].f.key}):`${sp?.name||'Sprint'}${sp?.goal?`: ${sp.goal}`:''}`}`,
  `${t('prompt.plan.squadHead')}\n${squad().filter(a=>a.role!=='commander').map(a=>`- ${a.name} / ${roleLabel(a)} / ${clip(a.description,220)}`).join('\n')}`,
  `${t('prompt.plan.featuresHead')}\n${suggest.map(({f,route,missing})=>[`### ${f.key}: ${f.title}`,t('prompt.plan.featureMeta',{priority:f.priority,scope:scopeLabel(f.scope),status:statusLabel(f.status),deps:f.dependencies.length?t('prompt.plan.depsPrefix',{deps:f.dependencies.map(id=>p.features.find(x=>x.id===id)).filter(Boolean).map(d=>`${d.key} (${statusLabel(d.status)})`).join(', ')}):''}),f.description?t('prompt.plan.scopePrefix',{text:clip(f.description,900)}):'',t('prompt.plan.criteriaPrefix',{text:clip(f.criteria,700)}),f.context?t('prompt.plan.handoffPrefix',{text:clip(f.context,600)}):'',t('prompt.plan.suggestedRoute',{route:route.length?route.map(id=>agentById(id)?.name).join(' > '):t('prompt.plan.routeNone'),missing:missing.length?t('prompt.plan.routeMissing',{list:missing.join(', ')}):''})].filter(Boolean).join('\n')).join('\n\n')}`,
  t('prompt.plan.cta')].join('\n\n');
}
export function validatePlan(data,suggest){
 const items=Array.isArray(data?.plan)?data.plan:null;if(!items)return null;
 const team=squad().filter(a=>a.role!=='commander'),who=n=>{const v=String(n||'').trim();return team.find(a=>a.name.toUpperCase()===v.toUpperCase()||agentSlug(a)===v.toLowerCase());};let used=0;
 const plan=suggest.map(({f,route,missing})=>{const it=items.find(x=>String(x?.feature||'').trim().toUpperCase()===f.key.toUpperCase()),ids=[...new Set((Array.isArray(it?.route)?it.route:[]).map(who).filter(Boolean).map(a=>a.id))].slice(0,12);
  if(!ids.length)return{featureId:f.id,route:missing.length?[]:route,briefs:missing.length?[]:route.map(id=>defaultBrief(agentById(id),f)),missing:missing.length?missing:[]};
  used++;const b=it.briefs,briefs=ids.map((id,i)=>{const a=agentById(id),v=Array.isArray(b)?b[i]:b&&typeof b==='object'?(b[a.name]??b[a.name.toLowerCase()]??b[agentSlug(a)]):'';return String(v||'').trim().slice(0,2000)||defaultBrief(a,f);});
  return{featureId:f.id,route:ids,briefs,missing:[]};});
 return used?plan:null;
}
export async function commanderPlanRun(owner,cmd,p,suggest){
 let started;try{started=await bridgeFetch('/api/runs',{method:'POST',body:JSON.stringify({prompt:commanderPlanPrompt(p,owner,suggest),systemPrompt:agentSystemPrompt(cmd)+'\n\n'+[soulBlock(cmd),commanderPlanSystem()].filter(Boolean).join('\n\n'),label:t('run.label.plan',{name:cmd.name,label:owner.label}),meta:runMeta(p,cmd,null,'plan'),options:{...runOptionsFor(cmd,runtime(),p),...CHAT_RUN,timeoutSec:300}})});}
 catch(error){return error?.status?{error:error.message}:{disconnected:true,error:t('bridge.err.streamDisconnected')};}
 if(runner!==owner){bridgeFetch(`/api/runs/${started.runId}/cancel`,{method:'POST'}).catch(()=>{});return{cancelled:true};}
 const now=Date.now();
 owner.planRunId=started.runId;owner.lastActivityAt=now;owner.streamState='working';
 const c=newConsole({runId:started.runId,agentId:cmd.id,featureId:null,lastActivityAt:now,streamState:'working',lastSeq:0});let text='',bubble=null;
 startSilenceWatch();
 try{
  const exit=await streamRun(started.runId,evt=>{handleRunEvent(c,evt);const d=evt.type==='stream_event'&&evt.event?.delta?.type==='text_delta'?evt.event.delta.text:'';if(!d||runner!==owner)return;text+=d;const shown=chatClean(text.split('```')[0]);if(!shown)return;
   if(!bubble){roomTyping(null);bubble=roomPush({kind:'say',agentId:cmd.id,text:shown,live:true});roomTyping(cmd.id,t('room.typingPlanning'));}else{bubble.text=shown;roomUpdate(bubble);}},bindStreamTracking(c,owner));
  if(exit.disconnected){c.status='disconnected';c.streamState='disconnected';consoleLine(c,'warn',t('console.evtDisconnected',{error:exit.error||t('bridge.err.streamDisconnected')}));return{disconnected:true,runId:started.runId,lastSeq:exit.lastSeq||c.lastSeq||0,error:exit.error||t('bridge.err.streamDisconnected'),bubble};}
  return exit.isError||exit.error?{error:exit.error||t('chat.claudeFail'),bubble}:{text:exit.result||text,bubble,costUsd:exit.costUsd};
 }catch(error){c.status='disconnected';c.streamState='disconnected';consoleLine(c,'warn',error.message);return{disconnected:true,runId:started.runId,lastSeq:c.lastSeq||0,error:error.message,bubble};}
 finally{if(owner.planRunId===started.runId)owner.planRunId=null;if(!runner||(!runner.runId&&!runner.planRunId))stopSilenceWatch();}
}
export async function planWithCommander(owner,pending){
 const p=project(),cmd=agentById(p.commanderId),live=liveMode(),suggest=pending.map(f=>({f,...routeFor(f)}));
 roomTyping(cmd?.id||null,t('room.typingPlanning'));render();
 let plan=null,message='',source=live?'commander':'demo',note='',bubble=null;
 if(live&&cmd){
  const res=await commanderPlanRun(owner,cmd,p,suggest);if(runner!==owner||res.cancelled)return;bubble=res.bubble;
  if(res.disconnected){
   roomTyping(null);if(bubble){bubble.live=false;roomUpdate(bubble);}
   const rec={state:'disconnected',runId:res.runId||null,lastSeq:res.lastSeq||0,kind:'plan',single:!!owner.single,sprintId:owner.sprintId||'',label:owner.label||'',projectId:p.id,featureId:null,featureKey:owner.label||'',agentId:cmd.id,at:nowISO(),message:res.error};
   setLastRun(rec);if(res.runId)setOrphanRun(p.id,rec);
   roomPush({kind:'system',text:t('room.planDisconnectedSys',{error:res.error}),tone:'warn'});
   setRunner(null);render();refreshConsole();toast(t('room.stepDisconnectedToast',{name:cmd.name}),'error');return;
  }
  if(res.error)note=t('room.planFallbackErr',{error:res.error.slice(0,220)});
  else{
   // The plan comes in the reply's ```json block; a bare {"plan": ...} object (no fence) is accepted too.
   const raw=String(res.text||'');owner.planRaw=raw.slice(0,20000);const parsed=parseCoWrite(raw),bare=raw.lastIndexOf('{"plan"');let data=parsed.data,reply=parsed.reply;
   if(!Array.isArray(data?.plan)&&bare>=0){data=lenientJSON(raw.slice(bare).replace(/```[\s\S]*$/,''));reply=raw.slice(0,bare);}
   message=chatClean(reply);plan=validatePlan(data,suggest);if(!plan)note=t('room.planFallbackInvalid');
  }
 }else{await feWait(Math.min(state.settings.stepMs,1800));if(runner!==owner)return;}
 if(!plan){plan=suggest.map(({f,route,missing})=>({featureId:f.id,route:missing.length?[]:route,briefs:missing.length?[]:route.map(id=>defaultBrief(agentById(id),f)),missing}));if(live)source='default';}
 const routed=plan.filter(x=>x.route.length),first=routed.map(x=>featureById(x.featureId)).filter(f=>depsReady(f)).sort((a,b)=>a.priority.localeCompare(b.priority))[0],firstIt=first&&plan.find(x=>featureById(x.featureId)===first);
 if(!message&&!live)message=t('room.planDemoSay',{label:owner.label,routed:routed.length,total:plan.length,first:first?t('room.planDemoFirst',{key:first.key,agent:agentById(firstIt.route[0])?.name||''}):''});
 roomTyping(null);
 if(bubble){if(message)bubble.text=message;bubble.live=false;roomUpdate(bubble);}else if(message&&cmd)roomPush({kind:'say',agentId:cmd.id,text:message});
 if(note)roomPush({kind:'system',text:note,tone:'warn'});
 if(!routed.length){roomPush({kind:'system',text:t('room.planNoSpecialists'),tone:'error'});setRunner(null);save();render();return;}
 owner.plan=plan;owner.phase='awaiting';owner.planMsgId=roomPush({kind:'plan',items:plan,status:'awaiting',source,label:owner.label}).id;
 log(t('log.commanderPlanned',{cmd:cmd?.name||t('slot.commander'),label:owner.label,routed:routed.length,total:plan.length}),'plan',cmd?.id||null,p);if(live&&source==='commander')p.logs.at(-1).simulated=false;
 save();render();if(!opsChatOn()||ui.opsChat.min)toast(t('room.planReadyToast'));
}
export function beginPlan(r,what,pending){
 beginRun({...r,phase:'planning'},what);
 roomPush({kind:'system',text:t('room.beginPlanNote',{what,count:pending.length,keys:pending.map(f=>f.key).join(', ')})});
 openOpsChat();planWithCommander(runner,pending);
}
export function roomApprove(){
 const p=project(),r=runnerOf(p);if(!r||r.phase!=='awaiting'||!r.plan)return;
 if(r.server){
  bridgeFetch(`/api/runner/${encodeURIComponent(p.id)}/approve`,{method:'POST',body:'{}'})
   .then(d=>{setServerRunner(p.id,d.runner||null);if(d.runner)syncServerRunnerConsoles(d.runner);render();})
   .catch(err=>toast(err.message,'error'));
  return;
 }
 roomPush({kind:'say',human:true,text:t('room.approvedSay')});
 let count=0;for(const it of r.plan){const f=featureById(it.featureId);if(!f||!it.route.length||['done','review','running'].includes(f.status))continue;assignPlannedRoute(f,it.route,it.briefs);count++;}
 const card=roomOf(p).messages.find(m=>m.id===r.planMsgId);if(card){card.status='approved';roomUpdate(card);}
 log(t('log.planApproved',{count}),'plan',p.commanderId);
 r.phase='running';save();render();launchNext(r.single?r.onlyId:null);
}
window.addEventListener('beforeunload',event=>{if(runner&&!runner.server&&liveMode()){event.preventDefault();event.returnValue='';}});

/* Sequential simulator (demo/offline) & server-runner client delegation (live). Human review is a separate state transition. */
// In the demo, while the office is watched, the next beat also waits (at most 9 s more) until nobody is still walking to an errand.
export function scheduleStep(callback,ms=state.settings.stepMs){clearTimeout(timer);const t0=Date.now(),go=()=>{if(!runner||runner.paused||runner.phase!=='running')return;if(!liveMode()&&Date.now()-t0<ms+9000&&!officeSettled()){setTimer(setTimeout(go,200));return;}callback();};setTimer(setTimeout(go,ms));}
function startServerRunner(p,payload){
 closeModal();openOpsChat();
 bridgeFetch('/api/runner/start',{method:'POST',body:JSON.stringify({projectId:p.id,...payload})})
  .then(d=>{setServerLastRun(p.id,null);setServerRunner(p.id,d.runner||null);if(d.runner)syncServerRunnerConsoles(d.runner);render();})
  .catch(err=>toast(err.message,'error'));
}
// Runs are scoped: a whole sprint (default: the current sprint) or a single feature with its full route.
// Every run starts with the commander planning it in the operation room; nothing executes before the person approves the plan.
export function startRun(scope=null){
 const p=project(),r=runnerOf(p);
 if(r){
  if(r.phase==='awaiting')return roomApprove();
  if(r.phase==='planning'){if(!opsChatOn()||ui.opsChat.min)openOpsChat();return toast(t('room.stillPlanningToast'));}
  if(r.server){
   bridgeFetch(`/api/runner/${encodeURIComponent(p.id)}/pause`,{method:'POST',body:'{}'})
    .then(d=>{setServerRunner(p.id,d.runner||null);if(d.runner?.paused&&d.runner.inFlight)toast(t('room.pauseInFlightToast'));render();if(ui.modal==='features')openFeatures();})
    .catch(err=>toast(err.message,'error'));
   return;
  }
  runner.paused=!runner.paused;clearTimeout(timer);log(t(runner.paused?'log.runPaused':'log.runResumed'),'system');roomPush({kind:'system',text:runner.paused?(runner.inFlight?t('room.pauseInFlightNote'):t('room.pausedNote')):t('room.resumedNote')});if(!runner.paused&&!runner.runId&&!runner.inFlight)scheduleStep(runner.featureId?simulationStep:launchNext);if(runner.paused&&runner.inFlight)toast(t('room.pauseInFlightToast'));save();render();if(ui.modal==='features')openFeatures();return;
 }
 if(!runGate())return;refreshBlocked();
 if((liveMode()||(BRIDGE_TOKEN&&runtime().mode==='claude'))&&orphanOf(p)){probeOrphanBeforeStart(p,()=>startRun(scope));return;}
 if(scope?.featureId)return startFeatureRun(featureById(scope.featureId));
 const s=sprintById(scope?.sprintId,p)||currentSprint(p);if(!s)return toast(t('room.needSprintToast'),'error');
 const fs=sprintFeatures(s,p);if(!fs.length)return toast(t('room.sprintEmptyToast',{name:s.name}),'error');if(fs.every(f=>f.status==='done'))return toast(t('room.sprintDoneToast',{name:s.name}));
 const pending=fs.filter(f=>['backlog','ready','blocked'].includes(f.status)),review=fs.filter(f=>f.status==='review');
 if(!pending.some(f=>depsReady(f)))return toast(pending.length?`${s.name}: ${blockedWhy(pending[0],p)}`:review.length?t('room.sprintReviewToast',{name:s.name,keys:review.map(f=>f.key).join(', ')}):t('room.sprintNoPendingToast',{name:s.name}),'error');
 if(serverRunnerMode())return startServerRunner(p,{kind:'sprint',sprintId:s.id});
 beginPlan({featureId:null,paused:false,single:false,sprintId:s.id,kind:'sprint',label:s.name},t('room.sprintStarted',{name:s.name}),pending);
}
export function startFeatureRun(f){
 if(!f)return;if(f.status==='done')return toast(t('room.featureDoneToast',{key:f.key}));if(f.status==='review')return openReview(f.id);if(!depsReady(f))return toast(blockedWhy(f),'error');
 const p=project();if((liveMode()||(BRIDGE_TOKEN&&runtime().mode==='claude'))&&orphanOf(p)){probeOrphanBeforeStart(p,()=>startFeatureRun(f));return;}
 if(serverRunnerMode())return startServerRunner(p,{kind:'feature',featureId:f.id});
 beginPlan({featureId:null,paused:false,single:true,sprintId:sprintOf(f)?.id||'',kind:'feature',label:f.key,onlyId:f.id},t('room.featureStarted',{key:f.key}),[f]);
}
export function beginRun(r,what){setLastRun(null);setRunner(r);r.roomSeq=roomOf().seq;if(liveMode()){log(t('log.runStartedLive',{what,version:ui.bridge.version}),'system');project().logs.at(-1).simulated=false;}else log(t('log.runStartedDemo',{what}),'system');closeModal();}
export function pendingDeps(f,p=project()){return f.dependencies.map(id=>p.features.find(x=>x.id===id)).filter(d=>d&&d.status!=='done');}
export function blockedWhy(f,p=project()){const deps=pendingDeps(f,p);return deps.length?t('room.blockedBy',{key:f.key,deps:deps.map(d=>`${d.key} (${sprintOf(d,p)?.name||t('room.noSprint')})`).join(', ')}):t('room.blockedGeneric',{key:f.key});}
export function launchNext(preferredId=null){
 if(!runner||runner.paused||runner.phase!=='running')return;refreshBlocked();const p=project(),cmdId=p.commanderId;
 const f=preferredId?featureById(preferredId):p.features.filter(f=>f.status==='ready'&&f.route.length&&depsReady(f)&&(!runner.sprintId||sprintOf(f)?.id===runner.sprintId)).sort((a,b)=>a.priority.localeCompare(b.priority))[0];
 if(!f||!f.route.length||!depsReady(f)||f.status!=='ready'){
  const s=runner.kind==='sprint'?sprintById(runner.sprintId):null,tag=s?`${s.name}: `:'',scopeFs=s?sprintFeatures(s):[f].filter(Boolean),inReview=scopeFs.filter(x=>x.status==='review'),left=scopeFs.filter(x=>['backlog','ready','blocked'].includes(x.status));setRunner(null);clearTimeout(timer);stopSilenceWatch();const review=inReview.length;
  setLastRun(review?null:{state:'done',projectId:p.id,featureId:null,featureKey:s?.name||'',agentId:cmdId,at:nowISO(),simulated:!liveMode()});
  roomTyping(null);roomPush({kind:'say',agentId:cmdId,text:`${s?t('room.roundEndSprint',{name:s.name}):t('room.roundEndSingle')}${review?t('room.roundEndReview',{keys:inReview.map(x=>x.key).join(', ')}):''}${left.length?t('room.roundEndLeft',{items:left.map(x=>`${x.key} (${statusLabel(x.status).toLowerCase()})`).join(', ')}):''}${!review&&!left.length?t('room.roundEndClean'):''}`});
  log(s?t(review?'log.sprintAwaitingReview':'log.sprintNoneReady',{tag}):t(review?'log.simAwaitingReview':'log.simNoneReady'),'system');save();render();refreshFeatureModal();toast(s?tag+(review?t('room.roundEndReviewToast'):t('room.roundEndDoneToast')):review?t('room.roundEndReviewToast'):t('room.roundEndSimDoneToast'));return;
 }
 if(!f.route.every(id=>p.agentIds.includes(id)&&agentById(id))){f.route=[];f.briefs=[];f.status='backlog';setRunner(null);stopSilenceWatch();roomTyping(null);roomPush({kind:'system',text:t('room.missingRouteAgent',{key:f.key}),tone:'error'});save();render();return toast(t('room.missingRouteToast'),'error');}
 const startStep=Number.isInteger(f.resumeStep)&&f.resumeStep>=0&&f.resumeStep<f.route.length?f.resumeStep:0;
 f.status='running';f.step=startStep;f.currentAgentId=f.route[startStep];if(!f.reworkNotes&&startStep===0)f.runStart=f.outputs.length;f.resumeStep=0;runner.featureId=f.id;
 log(t('log.assignedFeature',{cmd:agentById(cmdId)?.name||t('slot.commander'),key:f.key,agent:agentById(f.currentAgentId).name}),'plan',cmdId);log(t('log.stepBriefReceived',{key:f.key,step:startStep+1,total:f.route.length}),'agent',f.currentAgentId);
 if(runner.kind!=='spawn')roomPush({kind:'say',agentId:cmdId,featureKey:f.key,ops:'brief',to:f.currentAgentId,text:t('room.cmdBriefStart',{agent:agentById(f.currentAgentId).name,key:f.key,title:f.title,when:startStep?t('room.cmdBriefResume',{step:startStep+1}):t('room.cmdBriefFirst'),route:f.route.map(id=>agentById(id)?.name).join(' > ')})});
 roomStepStart(f,null);save();render();refreshFeatureModal();scheduleStep(simulationStep);
}
export function simulationStep(){
 if(!runner||runner.paused||runner.phase!=='running')return;const f=activeFeature();if(!f){launchNext();return;}const a=agentById(f.currentAgentId);if(!a){stopRun();return;}
 if(liveMode())return liveStep(f,a);
 let s=runner.sim;if(!s||s.fid!==f.id||s.aid!==a.id||s.step!==f.step)s=runner.sim=simBeats(f,a);
 while(s.i<s.beats.length-1){simBeat(s,s.beats[s.i++]);const w=officeLive();if(w)return scheduleStep(simulationStep,w==='office'?Math.max(400,state.settings.stepMs*.6):Math.max(350,state.settings.stepMs*.4));}
 runner.sim=null;
 const simRoles=new Set(['po','architect','backend','frontend','qa','commander']),fam=roleFamilyOf(a),outKey=simRoles.has(fam)?`sim.output.${fam}`:simRoles.has(a.role)?`sim.output.${a.role}`:'sim.output.fallback';
 const text=t('sim.output.body',{summary:t(outKey),title:f.title,criteria:f.criteria});
 f.outputs.push({agentId:a.id,at:nowISO(),text,simulated:true,error:false,costUsd:null,durationMs:null,sessionId:null});if(f.outputs.length>300)f.outputs.shift();
 roomTyping(null);simBeat(s,s.beats[s.i]);
 advanceRoute(f,a,text,false);
}
export function advanceRoute(f,a,text,real){
 const p=project(),mark=()=>{if(real)p.logs.at(-1).simulated=false;};
 if(f.step+1<f.route.length){const next=f.route[f.step+1];recordHandoff(a.id,next,f,real?text:`${text}\n\n${t('sim.prevContext')}: ${f.context.slice(0,1000)}`);if(real)p.handoffs.at(-1).simulated=false;mark();f.step++;f.currentAgentId=next;log(t(real?'log.stepStartedLive':'log.stepStartedDemo',{key:f.key,step:f.step+1,total:f.route.length}),'agent',next);mark();
  roomTyping(null);roomPush({kind:'baton',from:a.id,to:next,featureKey:f.key,text,simulated:!real});roomStepStart(f,a.id);save();render();refreshFeatureModal();scheduleStep(simulationStep);}
 else{f.status='review';f.currentAgentId=null;f.reworkNotes='';f.resumeSessionId=null;runner.featureId=null;log(t('log.sentForReview',{key:f.key}),'review',a.id);mark();const single=runner.single,kind=runner.kind;
  roomTyping(null);roomPush({kind:'baton',from:a.id,to:null,featureKey:f.key,text,simulated:!real,spawn:kind==='spawn'});if(kind!=='spawn')roomPush({kind:'say',agentId:p.commanderId,featureKey:f.key,text:t('room.cmdFinishedFeature',{key:f.key})});roomPush({kind:'review',featureId:f.id,featureKey:f.key});
  save();render();refreshFeatureModal();if(single){setLastRun({state:'done',projectId:p.id,featureId:f.id,featureKey:f.key,agentId:a.id,at:nowISO(),simulated:!real});setRunner(null);stopSilenceWatch();save();render();toast(kind==='feature'?t('room.singleFeatureDoneToast',{key:f.key,how:real?t('room.doneReal'):t('room.doneSim')}):real?t('room.spawnDoneReal'):t('room.spawnDoneSim'));}else scheduleStep(launchNext);}
}
function finishLiveStep(f,a,p,owner,stepAtStart,exit){
 if(runner!==owner||exit.cancelled)return;
 if(exit.disconnected){
  const message=exit.error||t('bridge.err.streamDisconnected');
  f.resumeStep=stepAtStart;f.status='ready';f.currentAgentId=null;f.step=0;
  const rec={state:'disconnected',runId:exit.runId||null,lastSeq:exit.lastSeq||0,kind:owner.kind||'step',single:!!owner.single,sprintId:owner.sprintId||'',label:owner.label||f.key,step:stepAtStart,projectId:p.id,featureId:f.id,featureKey:f.key,agentId:a.id,at:nowISO(),message};
  setLastRun(rec);if(exit.runId)setOrphanRun(p.id,{...rec,roomCtx:exit.room||null});
  setRunner(null);clearTimeout(timer);stopSilenceWatch();
  log(t('log.stepDisconnected',{agent:a.name,key:f.key,error:message.slice(0,400)}),'agent',a.id,p);p.logs.at(-1).simulated=false;
  roomTyping(null);roomPush({kind:'system',text:t('room.stepDisconnectedSys',{agent:a.name,key:f.key}),tone:'warn'});
  save();render();refreshFeatureModal();refreshConsole();toast(t('room.stepDisconnectedToast',{name:a.name}),'error');return;
 }
 setOrphanRun(p.id,null);
 if(exit.error||exit.isError){
  const message=exit.error||t('chat.claudeFail');
  f.outputs.push({agentId:a.id,at:nowISO(),text:`${t('room.failPrefix')} ${message}`,simulated:false,error:true,costUsd:exit.costUsd??null,durationMs:null,sessionId:exit.sessionId??null});
  f.status='ready';f.currentAgentId=null;f.step=0;
  setLastRun({state:'error',projectId:p.id,featureId:f.id,featureKey:f.key,agentId:a.id,at:nowISO(),message});
  setRunner(null);clearTimeout(timer);stopSilenceWatch();
  log(t('log.stepFailed',{agent:a.name,key:f.key,error:message.slice(0,400)}),'agent',a.id,p);p.logs.at(-1).simulated=false;
  roomTyping(null);roomPush({kind:'say',agentId:a.id,featureKey:f.key,text:t('room.stepFailedSay',{key:f.key,error:message.slice(0,600)}),error:true});roomPush({kind:'system',text:t('room.stepFailedSys',{key:f.key}),tone:'error'});
  save();render();refreshFeatureModal();refreshConsole();toast(t('room.stepFailedToast',{name:a.name,error:message.slice(0,160)}),'error');return;
 }
 const text=exit.result||t('room.emptyAgentOutput');
 // The final report goes in the baton card: drop the bubble that only repeats it.
 const last=exit.room?.lastMain;if(last?.raw&&text.trim().startsWith(last.raw.slice(0,300)))roomRemove(last);
 f.outputs.push({agentId:a.id,at:nowISO(),text,simulated:false,error:false,costUsd:exit.costUsd??null,durationMs:exit.durationMs??null,sessionId:exit.sessionId??null});if(f.outputs.length>300)f.outputs.shift();
 log(t('log.stepCompleted',{agent:a.name,key:f.key,cost:exit.costUsd!=null?` / US$ ${exit.costUsd.toFixed(4)}`:''}),'agent',a.id,p);p.logs.at(-1).simulated=false;
 advanceRoute(f,a,text,true);
}
export async function liveStep(f,a){
 const owner=runner,p=project(),stepAtStart=f.step;if(owner.inFlight)return;owner.inFlight=true;render();
 let exit;try{exit=await executeLiveStep(f,a,p,owner);}finally{owner.inFlight=false;}
 finishLiveStep(f,a,p,owner,stepAtStart,exit);
}
export async function reattachRun(){
 if(runnerOf())return;
 const p=project(),orphan=orphanOf(p);if(!orphan?.runId)return;
 let detail;
 try{detail=await bridgeFetch(`/api/runs/${encodeURIComponent(orphan.runId)}`);}
 catch(error){
  if(error?.status===404){
   setOrphanRun(p.id,null);if(ui.lastRun?.runId===orphan.runId)setLastRun(null);
   render();refreshConsole();return toast(t('orphan.notFoundToast'),'error');
  }
  return toast(error?.message||t('bridge.err.streamDisconnected'),'error');
 }
 if(runnerOf())return;
 if(orphan.kind==='plan')return cancelOrphanedRun(false);
 const f=featureById(orphan.featureId),a=agentById(orphan.agentId);
 if(!f||!a||['done','review'].includes(f.status)){
  setOrphanRun(p.id,null);if(ui.lastRun?.runId===orphan.runId)setLastRun(null);
  render();refreshConsole();return;
 }
 if(ui.modal==='orphan')closeModal();
 const info=detail.run||{},actTs=Date.parse(info.lastActivityAt||'')||Date.now();
 const initState=info.status==='running'&&isStreamSilent(actTs)?'unknown':'working';
 const step=Number.isInteger(orphan.step)&&orphan.step>=0&&orphan.step<Math.max(1,f.route.length)?orphan.step:0;
 f.status='running';f.step=step;f.currentAgentId=a.id;f.resumeStep=0;
 let c=ui.consoles.find(x=>x.id===orphan.runId);
 if(!c)c=newConsole({runId:orphan.runId,agentId:a.id,featureId:f.id,lastActivityAt:actTs,streamState:initState,lastSeq:orphan.lastSeq||0});
 else{c.status='running';c.lastActivityAt=actTs;c.streamState=initState;ui.consoleId=c.id;}
 consoleLine(c,'sys',orphan.reloadedTail?t('console.evtReattachedTail',{seq:orphan.lastSeq||0,tail:orphan.reloadedTail}):t('console.evtReattached',{seq:orphan.lastSeq||0}));
 const owner={featureId:f.id,paused:false,single:!!orphan.single,phase:'running',kind:orphan.kind||'step',label:orphan.label||f.key,sprintId:orphan.sprintId||'',runId:orphan.runId,lastActivityAt:actTs,streamState:initState,inFlight:true,roomSeq:roomOf(p).seq};
 const ctx=orphan.roomCtx||roomCtx(a,f,squadSubagents(a,p).keys);
 setOrphanRun(p.id,null);setLastRun(null);setRunner(owner);startSilenceWatch();
 log(t('log.stepReattached',{agent:a.name,key:f.key}),'agent',a.id,p);p.logs.at(-1).simulated=false;
 roomPush({kind:'system',text:t('room.stepReattachedSys',{agent:a.name,key:f.key})});
 save();render();refreshFeatureModal();refreshConsole();
 let exit;
 try{
  exit=await streamRun(orphan.runId,evt=>{handleRunEvent(c,evt);if(runner===owner)roomEvent(ctx,evt);},{...bindStreamTracking(c,owner),after:orphan.lastSeq||0});
  if(exit.disconnected){exit.runId=orphan.runId;exit.lastSeq=exit.lastSeq||c.lastSeq||orphan.lastSeq||0;c.status='disconnected';c.streamState='disconnected';consoleLine(c,'warn',t('console.evtDisconnected',{error:exit.error||t('bridge.err.streamDisconnected')}));}
  exit.room=ctx;
 }catch(error){
  c.status='disconnected';c.streamState='disconnected';consoleLine(c,'warn',error.message);
  exit={disconnected:true,status:'disconnected',runId:orphan.runId,lastSeq:c.lastSeq||orphan.lastSeq||0,error:error.message,room:ctx};
 }finally{
  owner.inFlight=false;if(owner.runId===orphan.runId)owner.runId=null;
  if(!runner||(!runner.runId&&!runner.planRunId))stopSilenceWatch();
  ctx.calls.forEach(cid=>roomCalling.delete(cid));roomChrome();
 }
 finishLiveStep(f,a,p,owner,step,exit);
}
export async function cancelOrphanedRun(andStart=false){
 const p=project(),orphan=orphanOf(p),proceed=andStart?ui.orphanProceed:null;
 ui.orphanProceed=null;
 if(!orphan?.runId){if(andStart){closeModal();proceed?.();}return;}
 try{await bridgeFetch(`/api/runs/${encodeURIComponent(orphan.runId)}/cancel`,{method:'POST'});}
 catch(error){if(error?.status!==404)return toast(error?.message||t('bridge.err.streamDisconnected'),'error');}
 const c=ui.consoles.find(x=>x.id===orphan.runId);
 if(c&&['running','disconnected'].includes(c.status)){c.status='cancelled';c.streamState='';consoleLine(c,'warn',t('console.evtCancel'));}
 setOrphanRun(p.id,null);if(ui.lastRun?.runId===orphan.runId)setLastRun(null);
 const label=orphan.featureKey||p.code;
 log(t('log.orphanCancelled',{key:label}),'system',orphan.agentId||null,p);p.logs.at(-1).simulated=false;
 roomPush({kind:'system',text:t('room.orphanCancelledSys',{key:label}),tone:'warn'});
 if(ui.modal==='orphan'||andStart)closeModal();
 save();render();refreshFeatureModal();refreshConsole();
 toast(t('orphan.cancelledToast',{key:label}));
 if(proceed)proceed();
}
export function openOrphanModal(orphan,info,proceed){
 ui.orphanProceed=proceed||null;
 const a=agentById(orphan.agentId),who=a?a.name:t('common.agentUpper'),key=orphan.featureKey||project().code;
 const alive=!!info?.alive||info?.status==='running';
 const clients=Number(info?.clients)||0,otherWin=alive&&(clients>0||!!orphan.otherWindow);
 const actTs=Date.parse(info?.lastActivityAt||''),ageSec=Number.isFinite(actTs)?Math.max(0,Math.floor((Date.now()-actTs)/1000)):null;
 const meta=[info?.pid?`PID ${info.pid}`:'',otherWin?t('orphan.clientsMeta',{count:Math.max(1,clients)}):'',ageSec!=null?t('orphan.lastActivity',{secs:ageSec}):''].filter(Boolean).join(' · ');
 const canReattach=orphan.kind!=='plan';
 const bodyKey=!alive?'orphan.modalDoneBody':otherWin?'orphan.modalOtherWindowBody':orphan.fromReload?'orphan.modalReloadBody':'orphan.modalAliveBody';
 const body=`<p class="confirm-copy">${E(t(bodyKey,{agent:who,key}))}</p>${meta?`<div class="notice warning" style="margin-top:12px">${icon('radio')}<span>${E(meta)}</span></div>`:''}`;
 const footer=`${cancelButton()}<button class="btn ${alive?'danger':'ghost'}" data-action="orphan-cancel-start">${icon('stop')}${E(t(alive?'orphan.cancelAndStartBtn':'orphan.discardAndStartBtn'))}</button>${canReattach?`<button class="btn primary" data-action="orphan-reattach">${icon('radio')}${E(t(alive?'orphan.reattachBtn':'orphan.applyDoneBtn'))}</button>`:''}`;
 showModal(E(t(alive?'orphan.modalAliveTitle':'orphan.modalDoneTitle')),`${project().code} / ${E(key)}`,body,footer,'narrow','orphan');
}
export async function probeOrphanBeforeStart(p,proceed){
 const orphan=orphanOf(p);if(!orphan?.runId)return proceed?.();
 let detail;
 try{detail=await bridgeFetch(`/api/runs/${encodeURIComponent(orphan.runId)}`);}
 catch(error){
  if(error?.status===404){setOrphanRun(p.id,null);if(ui.lastRun?.runId===orphan.runId)setLastRun(null);return proceed?.();}
  return toast(error?.message||t('bridge.err.streamDisconnected'),'error');
 }
 const info=detail?.run||{};
 if(info.alive||info.status==='running'||(info.status==='done'&&orphan.kind!=='plan')){
  return openOrphanModal(orphan,info,proceed);
 }
 setOrphanRun(p.id,null);if(ui.lastRun?.runId===orphan.runId)setLastRun(null);
 return proceed?.();
}
export function stopRun(){
 const p=project(),r=runnerOf(p);if(!r)return;
 const planning=['planning','awaiting'].includes(r.phase);
 if(r.server){
  bridgeFetch(`/api/runner/${encodeURIComponent(p.id)}/stop`,{method:'POST',body:'{}'})
   .then(()=>{setServerRunner(p.id,null);setServerLastRun(p.id,null);render();if(ui.modal==='features')openFeatures();refreshConsole();toast(planning?t('room.planCancelledToast'):t('room.stoppedToast'));})
   .catch(err=>toast(err.message,'error'));
  return;
 }
 clearTimeout(timer);stopSilenceWatch();setLastRun(null);
 for(const id of [runner.runId,runner.planRunId])if(id)bridgeFetch(`/api/runs/${id}/cancel`,{method:'POST'}).catch(error=>toast(error.message,'error'));
 const card=planning&&roomOf().messages.find(m=>m.id===runner.planMsgId);if(card){card.status='cancelled';roomUpdate(card);}
 const f=activeFeature();if(f){f.status='ready';f.currentAgentId=null;f.step=0;}setRunner(null);roomCalling.clear();
 for(const m of roomOf().messages)if(m.kind==='call'&&m.status==='open'){m.status='cancelled';roomUpdate(m);}
 roomTyping(null);roomPush({kind:'system',ops:'stop',text:planning?t('room.planCancelledSys'):t('room.stoppedSys',{extra:f?t('room.stoppedFeature',{key:f.key}):''}),tone:'warn'});
 log(t(planning?'log.planCancelled':'log.runStopped'),'system');save();render();if(ui.modal==='features')openFeatures();refreshConsole();toast(planning?t('room.planCancelledToast'):t('room.stoppedToast'));
}
export function openSpawn(agentId){
 if(!guardMutation()||!runGate())return;const a=agentById(agentId||ui.selectedId);if(!a)return;
 const candidates=project().features.filter(f=>!['done','review'].includes(f.status)&&depsReady(f));
 if(!candidates.length)return toast(t('spawn.noFeatures'),'error');
 const live=liveMode();
 showModal(t('spawn.title'),t(live?'spawn.subLive':'spawn.subDemo',{name:a.name}),`<form id="spawnForm"><div class="field"><label for="spawnFeature">${E(t('spawn.featureLabel',{name:a.name}))}</label><select id="spawnFeature" name="featureId">${candidates.map(f=>`<option value="${E(f.id)}">${E(f.key)} / ${E(f.title)}</option>`).join('')}</select></div><div class="notice warning">${icon('info')}${E(t('spawn.notice',{name:a.name,extra:live?t('spawn.noticeLive',{dir:projectDirLabel(),perm:runtime().permissionMode,model:runOptionsFor(a).model||t('spawn.defaultModel')}):t('spawn.noticeDemo')}))}</div><input type="hidden" name="agentId" value="${E(a.id)}"></form>`,cancelButton()+'<button class="btn primary" type="submit" form="spawnForm">'+icon('play')+E(t(live?'spawn.btnLive':'spawn.btnDemo'))+'</button>','narrow','spawn');
}
function runSpawn(fid,aid){
 const p=project(),f=featureById(fid),a=agentById(aid);
 if(!f||!a||!p.agentIds.includes(a.id)||!depsReady(f)||['done','review'].includes(f.status))return toast(t('spawn.unavailable'),'error');
 if(serverRunnerMode())return startServerRunner(p,{kind:'spawn',featureId:fid,agentId:aid});
 f.route=[a.id];f.briefs=[];f.resumeStep=0;f.resumeSessionId=null;f.status='ready';setLastRun(null);setRunner({featureId:null,paused:false,single:true,phase:'running',kind:'spawn',label:f.key,sprintId:'',roomSeq:roomOf().seq});closeModal();log(t('log.spawnRequested',{agent:a.name,key:f.key}),'agent',a.id);roomPush({kind:'system',text:t('spawn.sysNote',{name:a.name,key:f.key})});openOpsChat();launchNext(f.id);
}
export function spawnAgent(form){if(!guardMutation()||!runGate())return;const d=new FormData(form),fid=d.get('featureId'),aid=d.get('agentId'),p=project(),f=featureById(fid),a=agentById(aid);if(!f||!a||!p.agentIds.includes(a.id)||!depsReady(f)||['done','review'].includes(f.status))return toast(t('spawn.unavailable'),'error');if(liveMode()&&orphanOf(p)){probeOrphanBeforeStart(p,()=>runSpawn(fid,aid));return;}runSpawn(fid,aid);}
export function openReview(featureId){if(featureById(featureId))openOpsFeature(featureId);}
// Check the latest route pass so an earlier live run followed by a demo rework does not count as real.
export function hasRealDeliverable(f){
 const outputs=f?.outputs||[];
 if(!outputs.length)return false;
 const pass=outputs.slice(-Math.max(1,(f.route||[]).length));
 return pass.some(o=>o.simulated===false&&!o.error);
}
export function reviewHTML(f){
 const real=hasRealDeliverable(f);
 const outputs=f.outputs.map(o=>`<article class="review-output"><h3>${E(agentById(o.agentId)?.name||t('review.removedAgent'))} / ${o.simulated?E(t('review.kindSim')):o.error?E(t('review.kindErr')):'CLAUDE CODE'}</h3><time>${clock(o.at)}${o.costUsd!=null?` / US$ ${Number(o.costUsd).toFixed(4)}`:''}${o.durationMs?` / ${Math.round(o.durationMs/1000)}s`:''}${o.sessionId?` / ${E(t('review.session',{id:o.sessionId.slice(0,8)}))}`:''}</time><p>${E(o.text)}</p></article>`).join('');
 const conflict=f.mergeConflict;
 const conflictHTML=conflict?`<div class="notice warning" style="margin-bottom:18px">${icon('lock')}<div><strong>${E(t('review.mergeConflictTitle',{branch:conflict.branch||f.branch||'worktree',base:conflict.baseBranch||'main'}))}</strong><p style="margin-top:6px">${E(t('review.mergeConflictBody',{files:(conflict.files||[]).join(', ')||conflict.error||'',base:conflict.baseBranch||'main'}))}</p></div></div>`:'';
 const branchTag=f.branch?`<span class="tag accent">${E(t('review.branchTag',{branch:f.branch}))}</span>`:'';
 const body=`<div class="between" style="margin-bottom:20px"><div class="flex wrap"><span class="tag">${E(f.key)} / ${E(scopeLabel(f.scope))}</span>${branchTag}</div><span class="status-label ${f.status}">${E(statusLabel(f.status).toUpperCase())}</span></div><h3 style="font-size:20px;font-weight:450;margin-bottom:18px">${E(f.title)}</h3>${conflictHTML}<div class="eyebrow" style="margin-bottom:8px">${E(t('review.criteria'))}</div><p class="prose" style="margin-bottom:25px">${E(f.criteria)}</p><div class="eyebrow" style="margin-bottom:18px">${E(t('review.deliverables'))}</div>${outputs||`<p class="prose">${E(t('review.noDeliverables'))}</p>`}<div class="notice warning">${icon('info')}${E(real?t('review.noticeReal'):t('review.noticeDemo'))}</div>`;
 const footer=f.status==='review'?`<button class="btn ghost" data-action="feature-rework" data-id="${E(f.id)}">${icon('edit')}${E(t('review.rework'))}</button><button class="btn primary" data-action="feature-approve" data-id="${E(f.id)}">${icon('check')}${E(real?t('review.approve'):t('review.approveDemo'))}</button>`:'';
 return body+(footer?`<div class="ops-detail-actions">${footer}</div>`:'');
}
export function latestSessionFor(f,agentId){
 return[...(f?.outputs||[])].reverse().find(o=>o.agentId===agentId&&!o.simulated&&!o.error&&o.sessionId)?.sessionId||null;
}
export function openReworkModal(featureId){
 const f=featureById(featureId);if(!f||f.status!=='review')return toast(t('rework.onlyInReview'),'error');
 const route=f.route||[],defStep=Math.max(0,route.length-1);
 const stepsHTML=route.length?route.map((id,i)=>{const a=agentById(id),sid=latestSessionFor(f,id);return`<option value="${i}" ${i===defStep?'selected':''}>${E(t('rework.stepOption',{num:i+1,name:a?.name||t('rework.agentFallback'),role:a?roleLabel(a):t('rework.specialistFallback'),session:sid?` · ${t('review.session',{id:sid.slice(0,8)})}`:''}))}</option>`;}).join(''):`<option value="0">${E(t('rework.stepFallback'))}</option>`;
 const hasSession=route.some(id=>!!latestSessionFor(f,id));
 const prefill=f.reworkNotes||(f.mergeConflict?t('review.reworkConflictDefault',{base:f.mergeConflict.baseBranch||'main',branch:f.mergeConflict.branch||f.branch||'worktree',files:(f.mergeConflict.files||[]).join(', ')||f.key}):'');
 showModal(t('rework.title'),`${E(f.key)} / ${E(f.title)}`,
  `<form id="reworkForm" novalidate><input type="hidden" name="featureId" value="${E(f.id)}"><div class="form-grid"><div class="field full"><label for="reworkNotes">${E(t('rework.notesLabel'))}</label><textarea id="reworkNotes" name="notes" maxlength="4000" style="min-height:110px" placeholder="${E(t('rework.notesPlaceholder'))}" autofocus>${E(prefill)}</textarea></div><div class="field full"><label for="reworkStep">${E(t('rework.stepLabel'))}</label><select id="reworkStep" name="step">${stepsHTML}</select></div><div class="field full"><label><input type="checkbox" id="reworkKeepContext" name="keepContext" checked> ${E(t('rework.keepContext'))}</label></div><div class="field full"><label><input type="checkbox" id="reworkUseResume" name="useResume" ${hasSession?'checked':'disabled'}> ${E(t('rework.useResume'))}</label></div></div></form>`,
  `<button class="btn ghost" data-action="modal-close">${E(t('common.cancel'))}</button><button class="btn primary" type="submit" form="reworkForm">${icon('edit')}${E(t('rework.submit'))}</button>`,'narrow','rework');
}
export function submitRework(form){
 const d=new FormData(form),step=Number(d.get('step')||0);
 approveFeature(d.get('featureId'),false,{notes:d.get('notes'),step:Number.isInteger(step)?step:0,keepContext:d.has('keepContext'),useResume:d.has('useResume')});
}
async function reviewFeatureViaBridge(p,f,approve,opts,real){
 const endpoint=`/api/projects/${encodeURIComponent(p.id)}/features/${encodeURIComponent(f.id)}/${approve?'approve':'rework'}`;
 const payload=approve?{}:{notes:String(opts.notes||'').trim().slice(0,4000),step:Number.isInteger(opts.step)?opts.step:0,keepContext:opts.keepContext!==false,useResume:!!opts.useResume};
 try{
  const res=await bridgeFetch(endpoint,{method:'POST',body:JSON.stringify(payload)});
  if(res.project)adoptServerProject(p.id,res.project,res.rev,res.savedAt,res.prevRev);
  else if(approve){f.status='done';f.step=0;f.currentAgentId=null;f.reworkNotes='';f.resumeStep=0;f.resumeSessionId=null;f.branch='';f.mergeConflict=null;refreshBlocked();save();}
  else{const maxStep=Math.max(0,(f.route||[]).length-1),targetStep=Number.isInteger(opts.step)&&opts.step>=0&&opts.step<=maxStep?opts.step:0;f.status='ready';f.step=targetStep;f.resumeStep=targetStep;f.currentAgentId=null;f.reworkNotes=payload.notes;f.mergeConflict=null;refreshBlocked();save();}
  closeModal();render();refreshFeatureModal();
  toast(approve?(real?t('review.toastApproved'):t('review.toastApprovedDemo')):t('review.toastRework'));
  return res;
 }catch(err){
  if(err?.status===409&&err.body?.conflict){
   const mc=err.body.mergeConflict||err.body;
   if(err.body.project)adoptServerProject(p.id,err.body.project,err.body.rev,err.body.savedAt,err.body.prevRev);
   else f.mergeConflict={branch:mc.branch||f.branch,baseBranch:mc.baseBranch||'main',files:mc.files||[],error:mc.error||err.body.error||''};
   render();refreshFeatureModal();
   toast(t('review.mergeConflictToast',{files:(mc.files||[]).join(', ')||mc.branch||f.key}),'error');
   return err.body;
  }
  toast(err.message||t('bridge.err.streamDisconnected'),'error');
  return null;
 }
}
export function approveFeature(featureId,approve,opts={}){
 const f=featureById(featureId);if(!f||f.status!=='review')return toast(t('review.onlyInReview'),'error');
 const real=hasRealDeliverable(f),p=project();
 if(BRIDGE_TOKEN&&(f.branch||ui.bridge.runner||runnerOf(p)?.server)){
  return reviewFeatureViaBridge(p,f,approve,opts,real);
 }
 if(approve){
  f.status='done';f.step=0;f.currentAgentId=null;f.reworkNotes='';f.resumeStep=0;f.resumeSessionId=null;f.branch='';f.mergeConflict=null;
  setLastRun({state:'done',projectId:p.id,featureId:f.id,featureKey:f.key,agentId:f.outputs.at(-1)?.agentId||p.commanderId,at:nowISO(),simulated:!real});
 }else{
  const maxStep=Math.max(0,(f.route||[]).length-1);
  const step=Number.isInteger(opts.step)&&opts.step>=0&&opts.step<=maxStep?opts.step:0;
  const notes=String(opts.notes||'').trim().slice(0,4000);
  const keepContext=opts.keepContext!==false;
  f.status='ready';f.step=step;f.resumeStep=step;f.currentAgentId=null;f.reworkNotes=notes;f.mergeConflict=null;
  if(!keepContext){f.context='';f.runStart=f.outputs.length;}
  const stepAgentId=f.route?.[step];
  f.resumeSessionId=opts.useResume&&stepAgentId?latestSessionFor(f,stepAgentId):null;
  setLastRun(null);
 }
 const noteSuffix=!approve&&f.reworkNotes?` — ${f.reworkNotes.slice(0,140)}`:'';
 log(approve?t('log.featureApproved',{key:f.key}):t('log.featureRework',{key:f.key,notes:noteSuffix}),'review',null,p,!real);
 refreshBlocked();save();closeModal();render();
 toast(approve?(real?t('review.toastApproved'):t('review.toastApprovedDemo')):t('review.toastRework'));
}
/* Explicit handoffs keep the activity and the context together. */
export function openHandoffForm(){
 if(!guardMutation())return;const members=squad(),candidates=project().features.filter(f=>!['done','review','running'].includes(f.status));
 if(members.length<2)return toast(t('handoff.needTwo'),'error');if(!candidates.length)return toast(t('handoff.needPending'),'error');
 const from=members.find(a=>a.id===ui.selectedId)||members[0],preferred=from.nextId||members.find(a=>a.id!==from.id).id;
 showModal(t('handoff.title'),t('handoff.sub'),`<form id="handoffForm" novalidate><div class="form-grid"><div class="field"><label for="handoffFrom">${E(t('handoff.fromLabel'))}</label><select id="handoffFrom" name="from">${members.map(a=>`<option value="${E(a.id)}" ${a.id===from.id?'selected':''}>${E(a.name)}</option>`).join('')}</select></div><div class="field"><label for="handoffTo">${E(t('handoff.toLabel'))}</label><select id="handoffTo" name="to">${members.map(a=>`<option value="${E(a.id)}" ${a.id===preferred?'selected':''}>${E(a.name)} / ${E(roleLabel(a))}</option>`).join('')}</select></div><div class="field full"><label for="handoffFeature">${E(t('handoff.featureLabel'))}</label><select id="handoffFeature" name="featureId">${candidates.map(f=>`<option value="${E(f.id)}">${E(f.key)} / ${E(f.title)}</option>`).join('')}</select></div><div class="field full"><label for="handoffContext">${E(t('handoff.contextLabel'))}</label><textarea id="handoffContext" name="context" maxlength="10000" style="min-height:140px" placeholder="${E(t('handoff.contextPlaceholder'))}"></textarea></div></div><div class="notice">${icon('flow')}${E(t('handoff.notice'))}</div></form>`,cancelButton()+'<button class="btn primary" form="handoffForm" type="submit">'+icon('arrow')+E(t('handoff.submitBtn'))+'</button>','','handoff');
}
export function saveHandoff(form){
 if(!guardMutation())return;const d=new FormData(form),from=d.get('from'),to=d.get('to'),f=featureById(d.get('featureId')),context=String(d.get('context')||'').trim();
 if(from===to)return toast(t('handoff.errSame'),'error');if(!context){$('#handoffContext').focus();return toast(t('handoff.errContext'),'error');}
 if(!f||!project().agentIds.includes(from)||!project().agentIds.includes(to)||['done','review','running'].includes(f.status))return toast(t('spawn.unavailable'),'error');
 f.route=[from,to];f.briefs=[];f.context=context;f.step=0;f.resumeStep=0;f.resumeSessionId=null;f.currentAgentId=null;f.status=depsReady(f)?'ready':'blocked';recordHandoff(from,to,f,context,true);ui.view='handoffs';ui.selectedId=to;save();closeModal();render();toast(t('handoff.savedToast'));
}
export function openHandoffHistory(){
 const handoffs=[...project().handoffs].reverse();
 showModal(t('handoff.historyTitle'),t('handoff.historySub',{code:project().code}),`<div class="modal-toolbar"><p>${E(t('handoff.historyIntro'))}</p><button class="btn primary" data-action="handoff-new" ${runner?'disabled':''}>${icon('plus')}${E(t('handoff.newBtn'))}</button></div>${handoffs.length?`<div class="timeline">${handoffs.map(h=>`<article class="timeline-row"><time>${clock(h.at)}</time>${icon('flow')}<div><h3>${E(agentById(h.from)?.name||t('common.removedUpper'))} &rarr; ${E(agentById(h.to)?.name||t('common.removedUpper'))} <span class="muted">/ ${E(featureById(h.featureId)?.key||t('handoff.archived'))}</span></h3><p>${E(h.context.slice(0,600))}${h.context.length>600?'...':''}</p></div><span class="tag">${h.manual?'MANUAL':h.simulated===false?'CLAUDE':'DEMO'}</span></article>`).join('')}</div>`:emptyPanel(t('handoff.emptyTitle'),t('handoff.emptyBody'),'handoff-new',t('handoff.emptyBtn'))}`,'','','handoff-history');
}
