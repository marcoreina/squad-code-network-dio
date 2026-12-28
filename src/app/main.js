import { BRIDGE_TOKEN, RELOAD_REPLAY_TAIL, applyRunnerEvent, bridgeFetch, buildStepPrompt, checkBridge, checkStreamSilence, consoleHTML, consoleState, handleRunEvent, hydrateOrphanRuns, liveMode, newConsole, openConsole, openConsoleHistory, refreshCommandPreview, refreshConsole, renderIndicator, replayRun, runtime, serverRunnerMode, stopRunnerStream, stopSilenceWatch, streamRun } from './bridge.js';
import { AGENT_PRESETS, CLAUDE_MODELS, OP_CATEGORIES, PRESETS_PT, ROLES, ROLES_PT, SETUP_FEATURE, SETUP_FEATURE_PT, TEMPLATE_AVATARS, codenameTaken, createPresetAgent, defaultSoul, presetByName, presetDefaults, presetPrompt, presetText, restoreAgentDefaults, roleDescription, rolePrompt, roleText, setupFeature } from './catalog.js';
import { FE_FIELD_ID, agentChatChoose, agentChatStop, applyDocWrite, autoGrow, chatFamily, chatFlush, chatNow, deleteFeature, docChatStop, docOwner, docWriteChanges, feCount, feMdMode, feMdTool, feNearBottom, feScroll, feSendState, featureChatStop, openAgentChat, openAgentTeams, openFeatureEditor, refreshDocAgents, retryCoWrite, saveFeature, saveProjectDoc, sendAgentChat, sendFeatureChat, teamsAgendaOpen, teamsLeave, teamsMentionClose, teamsMentionInsert, teamsMentionMenu, teamsMentionPick, teamsSideSet, teamsSplitDrag, teamsSplitKey, teamsSync, teamsTab, undoCoWrite } from './chat.js';
import { convAddSubset, convApplyValue, convCursor, convDeleteLibrary, convFlat, convSaveSubset, convSaveTemplate, convTheme, convUndo, defaultConventions, markConvCursor, refreshConvPicker, refreshConvTemplates, renderConvResults, setConvCursor, setConvTheme, syncConvFamily, toggleConvPicker, updateConvPreview } from './conventions-ui.js';
import { $, $$, clone, download, id, toast } from './dom.js';
import { exportAgent, exportProject, projectExportFiles } from './export.js';
import { deskRoomName, hexKey, takenDesks, takenHexes, validDesk, validHex } from './grid.js';
import { ICONS, agentIcon, closeLookPicker, icon, openLookPicker, pickAgentIcon, refreshPortraitPicker } from './icons.js';
import { applyShellI18n, lang, roleName, setLang, t } from './i18n.js';
import { claudeModelGroups, modelEffortSupport, modelFieldHTML, modelHint, modelInfo, modelLabel, setClaudeModels, syncEffortField } from './models.js';
import { advanceRoute, agentRunState, applyPlan, applyServerRoomEvent, approveFeature, cancelOrphanedRun, crewStatus, latestSessionFor, launchNext, liveStep, officeOps, openDistribution, openHandoffForm, openHandoffHistory, openOpsChat, openReworkModal, openSpawn, opsChatClose, opsChatMin, opsChatSideSet, opsChatSplitDrag, opsChatSplitKey, probeOrphanBeforeStart, reattachRun, renderOpsChat, roomApprove, roomFlush, roomStatus, runStateOf, saveHandoff, spawnAgent, startRun, stopRun, submitRework } from './runner.js';
import { clickPickItem, confirmPick, deleteSquad, moveCursor, newSquad, openPick, openSquadStudio, pickBack, pickMore, removeOperator, renderSquadStatus, saveSquad, selectSquad } from './squads.js';
import { RUN_STATES, STREAM_SILENCE_MS, activeAgents, activeFeature, activeFeatures, adoptServerProject, agentById, createFeature, diskFlush, diskMeta, diskRefresh, diskSync, ensureSetup, featureById, guardMutation, initState, invalidateUiShells, isStreamSilent, lastRunOf, loadNotice, log, normalizeRuntime, normalizeWorkspace, orphanOf, portrait, project, runner, runnerOf, save, seedWorkspace, setLastRun, setOrphanRun, setRunner, setServerLastRun, setState, setupOf, silenceThresholdMs, silentDurationMs, sprintById, squad, state, ui } from './state.js';
import { adrBlockHTML, adrSkeleton, closeModal, confirmAction, createOperation, dbSetupCreate, dbSetupFresh, dbSetupImport, dbSetupLocal, deleteAgent, deleteProject, deleteSprint, duplicateAgent, editorTab, freshWorkspace, goView, helloRowHTML, homeAgent, homeOpenProject, homeOpenReview, syncFollowUI, attentionOpen, homeAttentionHTML, attentionItems, attentionCount, ATTENTION_FILTERS, homeOpenTeams, homeRunHTML, importWorkspace, loadClaudeSettings, moveFeatureToSprint, nextView, opNewCreate, opNewNewSquad, opNewNext, opNewPickStep, opNewSquadStep, openAgentEditor, openBriefing, openDbSetup, openFeature, openFeatures, openHelp, openLogs, openOpNew, openProjectEditor, openProjects, openSettings, openSprintEditor, openSquadView, profileDismissed, refreshFeatureModal, render, renumberAdrs, renumberHellos, restoreVersion, rollCodename, saveAgent, saveClaudeSettings, saveProject, saveRuntime, saveSprint, selectAgent, setSprintOpen, squadViewOp, switchProject, syncGenericHellos, toggleFocus, validateSettingsText } from './views.js';

globalThis.t = t;
globalThis.lang = lang;
initState();
applyShellI18n();
window.addEventListener('pagehide',()=>{if(diskSync.timer)diskFlush(true);roomFlush(true);chatFlush(true);});
window.addEventListener('focus',diskRefresh);document.addEventListener('visibilitychange',diskRefresh);

// Delegated events keep dynamically rendered controls fully operational.

let lastSelected={id:null,at:0}; // double click on an agent (Squad view) opens the chat
document.addEventListener('click',event=>{
 const control=event.target.closest('[data-action]');if(!control||control.disabled)return;
 const action=control.dataset.action,agentId=control.dataset.id;
 switch(action){
  case 'home':goView('home');MapNetwork.home();break;
  case 'view':control.dataset.view==='network'?openSquadView():goView(control.dataset.view);break;case 'squad-view-op':squadViewOp(agentId);break;
  case 'nav-prev':nextView(-1);break;case 'nav-next':nextView(1);break;
  case 'select-agent':{if(MapNetwork.isMoving())MapNetwork.cancelMove();const double=lastSelected.id===agentId&&performance.now()-lastSelected.at<380;lastSelected={id:double?null:agentId,at:performance.now()};ui.actionsFor=agentId;if(double&&ui.view==='network')openAgentChat(agentId);else selectAgent(agentId);break;}
  case 'agent-new':openAgentEditor();break;case 'agent-edit':openAgentEditor(agentId);break;case 'agent-chat':openAgentChat(agentId);break;case 'agent-move':if(MapNetwork.isMoving()===agentId)MapNetwork.cancelMove();else MapNetwork.startMove(agentId);break;case 'agent-pipeline':case 'squad-studio':openSquadStudio();break;
  case 'agent-duplicate':duplicateAgent(agentId);break;case 'agent-restore':restoreAgentDefaults();break;case 'hello-add':{const list=$('#helloList');if(list&&list.children.length<8){list.insertAdjacentHTML('beforeend',helloRowHTML('',list.children.length));renumberHellos();list.lastElementChild.querySelector('input').focus();}break;}case 'hello-remove':control.closest('.hello-row')?.remove();renumberHellos();break;case 'agent-delete':deleteAgent(agentId);break;case 'agent-export':exportAgent(agentId);break;
  case 'conv-undo':convUndo();break;case 'conv-save-template':convSaveTemplate();break;case 'conv-add-toggle':toggleConvPicker();break;case 'conv-theme':setConvTheme(convTheme===control.dataset.group?'':control.dataset.group);setConvCursor(0);renderConvResults();$('#convSearch')?.focus();break;case 'conv-add-subset':convAddSubset(control.dataset.src||'custom');break;case 'conv-sub-remove':control.closest('.conv-subset')?.remove();refreshConvPicker();updateConvPreview();break;case 'conv-sub-save':convSaveSubset(control);break;case 'conv-lib-del-template':convDeleteLibrary('template',control.dataset.id);break;case 'conv-lib-del-subset':convDeleteLibrary('subset',control.dataset.id);break;
  case 'editor-tab':editorTab(control.dataset.tab);break;
  case 'codename-roll':rollCodename(control);break;
  case 'icon-pick':pickAgentIcon(control.dataset.iconKey||'');closeLookPicker();break;
  case 'look-open':openLookPicker(control.dataset.kind);break;case 'look-close':closeLookPicker();break;
  case 'portrait-pick':if(ui.draft?.kind==='agent'){ui.draft.agent.image=PORTRAITS[control.dataset.preset]||'';refreshPortraitPicker();closeLookPicker();}break;
  
  case 'prompt-reset':if(ui.draft?.kind==='agent')$('#agentPrompt').value=rolePrompt($('#agentRole').value);break;
  case 'projects':openProjects();break;case 'squad-select':selectSquad(agentId);break;case 'squad-open':openSquadStudio(agentId);break;case 'squad-new':newSquad();break;case 'squad-cancel-new':ui.squadDraft=null;ui.squadPick=null;ui.opPending=null;render();break;case 'squad-discard':ui.squadDraft=null;ui.squadPick=null;render();break;case 'squad-delete':deleteSquad(agentId);break;case 'project-export':exportProject(agentId);break;case 'fe-send':if(chatNow()?.kind==='agent')sendAgentChat();else sendFeatureChat();break;case 'fe-quick':sendFeatureChat(control.dataset.text);break;case 'fe-stop':{const k=chatNow()?.kind;if(k==='agent')agentChatStop();else if(k==='doc')docChatStop();else featureChatStop();break;}case 'agent-teams':event.preventDefault();openAgentTeams();break;case 'teams-mention':teamsMentionInsert(control.dataset.name);break;case 'teams-mention-pick':teamsMentionPick(control.dataset.name);break;case 'teams-tab':teamsTab(control.dataset.tab);break;case 'teams-agenda':teamsAgendaOpen(control.dataset.field);break;case 'teams-unshare':if(ui.docChat){ui.docChat.sharing=null;teamsSync();}break;case 'teams-leave':teamsLeave();break;case 'teams-leave-now':closeModal();break;case 'teams-stay':{const b=$('#atConfirm');if(b)b.hidden=true;$('#feChatInput')?.focus();break;}case 'teams-save-leave':$('#docForm')?.requestSubmit();break;case 'fe-undo':undoCoWrite(control.dataset.mid);break;case 'fe-jump':feScroll($('#feMsgs'),true);break;case 'fe-retry':retryCoWrite(control.dataset.mid);break;case 'ac-opt':agentChatChoose(control.dataset.mid,control.dataset.opt,control.dataset.arg||'');break;case 'fe-field':{if(ui.modal==='teams')teamsTab('docs');const el=document.getElementById(FE_FIELD_ID[control.dataset.field]),t=el?.closest('.fe-md')||el;if(t){t.classList.remove('collapsed');t.scrollIntoView({block:'nearest',behavior:'smooth'});t.classList.remove('fe-updated');void t.offsetWidth;t.classList.add('fe-updated');setTimeout(()=>t.classList.remove('fe-updated'),1400);}break;}case 'fe-collapse':{const sec=control.closest('.fe-md'),closed=sec.classList.toggle('collapsed');control.setAttribute('aria-expanded',String(!closed));break;}case 'fe-md-mode':feMdMode(control.closest('.fe-md'),control.dataset.mode);break;case 'fe-md-open':feMdMode(control.closest('.fe-md'),'edit');break;case 'fe-md-tool':feMdTool(control.closest('.fe-md')?.querySelector('.fe-area'),control.dataset.tool);break;case 'adr-add':{const list=control.closest('form')?.querySelector('.adr-list')||$('#adrList');if(list){list.insertAdjacentHTML('beforeend',adrBlockHTML({id:id('adr'),title:'',status:'Proposed',content:adrSkeleton()},list.children.length));renumberAdrs(list);list.lastElementChild.querySelector('[name=adrTitle]').focus();}teamsSync();break;}case 'adr-remove':{const list=control.closest('.adr-list');control.closest('.adr-block')?.remove();renumberAdrs(list);teamsSync();break;}case 'sq-pick':openPick(control.dataset.slot,control.dataset.index);break;case 'sq-move':moveCursor(Number(control.dataset.dir)||1);break;case 'sq-cursor':clickPickItem(Number(control.dataset.i)||0);break;case 'sq-confirm':confirmPick();break;case 'sq-remove':removeOperator();break;case 'sq-more':pickMore();break;case 'sq-back':pickBack();break;case 'sq-node-view':state.settings.squadNodes=control.dataset.view==='photo'?'photo':'icon';save();render();break;case 'sq-close':ui.squadPick=null;render();break;case 'ops-feature-close':ui.opsFeature=null;ui.opsFeatureDraft=null;render();break;case 'ops-feat-view':ui.opsFeatView=control.dataset.view==='board'?'board':'list';render();break;case 'ops-plan-discard':ui.opsPlan=null;render();break;case 'ops-select':ui.opsFeature=null;ui.opsFeatureDraft=null;ui.opsPlan=null;switchProject(agentId,true);break;case 'ops-cancel-new':ui.opsNew=null;render();break;case 'ops-open-squad':goView('network');MapNetwork.home();break;case 'project-new':openProjectEditor();break;case 'op-new-existing':opNewPickStep();break;case 'op-new-squad':opNewNewSquad();break;case 'op-new-back':openOpNew(ui.opNew?.name);break;case 'op-new-back-squad':opNewSquadStep();break;case 'project-edit':openProjectEditor(agentId);break;case 'project-switch':switchProject(agentId);break;case 'project-delete':deleteProject(agentId);break;case 'briefing':openBriefing();break;
  case 'features':openFeatures();break;case 'feature-new':openFeatureEditor(null,control.dataset.sprint);break;case 'feature-run':startRun({featureId:agentId});break;case 'sprint-run':startRun({sprintId:agentId});break;case 'sprint-new':openSprintEditor();break;case 'sprint-edit':openSprintEditor(agentId);break;case 'sprint-delete':deleteSprint(agentId);break;case 'sprint-toggle':{const s=sprintById(agentId);if(s){const open=control.getAttribute('aria-expanded')==='true';setSprintOpen(s.id,!open);render();}break;}case 'feature-open':openFeature(agentId);break;case 'feature-delete':deleteFeature(agentId);break;
  case 'feature-approve':approveFeature(agentId,true);break;case 'feature-rework':openReworkModal(agentId);break;
  case 'distribute':openDistribution();break;case 'plan-apply':applyPlan(control.dataset.run==='1');break;
  case 'run':startRun();break;case 'stop':stopRun();break;case 'run-reattach':case 'orphan-reattach':reattachRun();break;case 'run-cancel-orphan':cancelOrphanedRun(false);break;case 'orphan-cancel-start':cancelOrphanedRun(true);break;case 'room':openOpsChat();break;case 'ops-chat-min':opsChatMin(true);break;case 'ops-chat-restore':opsChatMin(false);break;case 'ops-chat-close':opsChatClose();break;case 'room-approve':roomApprove();break;case 'room-cancel':stopRun();break;case 'spawn':openSpawn(agentId);break;
  case 'handoff-new':openHandoffForm();break;case 'handoff-history':openHandoffHistory();break;
  case 'logs':if(runnerOf()&&liveMode()&&control.id==='transmissionStrip')openConsole();else openLogs();break;case 'log-filter':ui.logFilter=control.dataset.filter;openLogs();break;
  case 'logs-export':download('squad-code-transmissions.json',JSON.stringify(project().logs,null,2));break;
  case 'settings':openSettings();break;case 'settings-claude':openSettings('claude');break;
  case 'settings-tab':openSettings(control.dataset.tab);break;
  case 'bridge-test':{const form=$('#runtimeForm');if(form){const path=form.claudePath.value.trim();runtime().claudePath=path;}checkBridge(true).then(()=>{if(ui.modal==='settings')openSettings('claude');});break;}
  case 'settings-load':loadClaudeSettings();break;case 'settings-validate':validateSettingsText();break;case 'settings-save':saveClaudeSettings();break;
  case 'cmd-copy':{const text=$('#cmdPreview')?.textContent||'';navigator.clipboard?.writeText(text).then(()=>toast(t('bridge.preview.copied')),()=>toast(t('bridge.preview.copyFailed'),'error'));break;}
  case 'home-open-project':homeOpenProject(agentId);break;case 'home-open-teams':homeOpenTeams(agentId);break;case 'attn-filter':ui.attnFilter=control.dataset.filter;render();break;case 'attn-hud':ui.attnFilter='all';goView('home');break;case 'attn-dismiss':{const pid=control.dataset.project||project().id;if(pid===project().id)setLastRun(null);setServerLastRun(pid,null);if(BRIDGE_TOKEN&&ui.bridge.runner)bridgeFetch('/api/runner/'+encodeURIComponent(pid)+'/dismiss',{method:'POST',body:'{}'}).catch(()=>{});render();break;}case 'attn-open':attentionOpen(control.dataset.kind,control.dataset.project,control.dataset.id);break;case 'home-open-review':homeOpenReview(control.dataset.project,agentId);break;case 'home-agent':homeAgent(agentId);break;
  case 'city-shape':if(state.settings.squadView!=='office'){state.settings.cityShape=state.settings.cityShape==='planet'?'flat':'planet';save();render();}break;
  case 'squad-view':state.settings.squadView=['city','office'].includes(control.dataset.mode)?control.dataset.mode:state.settings.squadView==='office'?'city':'office';save();render();break;
  case 'console':openConsole();break;case 'console-pick':ui.consoleId=agentId;ui.consoleHistory=null;refreshConsole();break;case 'console-history':openConsoleHistory();break;case 'console-history-close':ui.consoleHistory=null;refreshConsole();break;case 'console-replay':replayRun(agentId);break;
  case 'setting-toggle':if(control.dataset.setting==='motion'){state.settings[control.dataset.setting]=!state.settings[control.dataset.setting];control.setAttribute('aria-checked',state.settings[control.dataset.setting]);save();render();}else if(control.dataset.setting==='cityShape'){state.settings.cityShape=state.settings.cityShape==='planet'?'flat':'planet';control.setAttribute('aria-checked',state.settings.cityShape==='planet');save();render();}else if(control.dataset.setting==='mapQuality'){state.settings.mapQuality=state.settings.mapQuality==='low'?'high':'low';control.setAttribute('aria-checked',state.settings.mapQuality!=='low');save();render();}break;
  case 'export':download('squad-code-network-workspace.json',JSON.stringify(state,null,2));toast(t('settings.export.toast'));break;
  case 'import':if(guardMutation())$('#importInput').click();break;case 'db-setup-demo':dbSetupCreate(seedWorkspace(),'demo');break;case 'db-setup-import':$('#dbSetupImport')?.click();break;case 'db-setup-local':{const copy=dbSetupLocal();if(copy)dbSetupCreate(diskSync.localCopy,'local');break;}case 'ws-restore':restoreVersion(agentId);break;
  case 'reset':if(guardMutation())confirmAction(t('settings.reset.confirmTitle'),t('settings.reset.confirmMsg'),()=>{setState(seedWorkspace());ui.selectedId=project().commanderId;ui.view='network';save();render();MapNetwork.home();toast(t('settings.reset.toast'));},t('settings.reset.btn'),true);break;
  case 'zoom-in':MapNetwork.zoom(1.18);break;case 'map-rotate':MapNetwork.rotate(Number(control.dataset.dir)||1);break;case 'zoom-out':MapNetwork.zoom(1/1.18);break;case 'map-reset':ui.follow=false;MapNetwork.home();syncFollowUI();break;case 'map-follow':toggleFollow();break;
  case 'focus':toggleFocus();break;case 'help':openHelp();break;
  case 'modal-close':closeModal();break;
  case 'confirm':{const callback=ui.confirm;closeModal();callback?.();break;}
 }
});
document.addEventListener('input',event=>{if(event.target.id!=='squadName'||!ui.squadDraft)return;ui.squadDraft.name=event.target.value;renderSquadStatus(ui.squadDraft);});
// Squad Studio selector: ← → move through the item strip, Enter picks, Esc closes (MGS-style menu).
document.addEventListener('keydown',event=>{if(ui.view!=='squads'||!ui.squadPick||ui.modal||event.target.closest?.('input,textarea,select'))return;const k=event.key;if(k==='ArrowLeft'||k==='ArrowRight'){event.preventDefault();event.stopImmediatePropagation();moveCursor(k==='ArrowLeft'?-1:1);}else if(k==='Enter'&&!event.target.closest?.('button:not(.sq-item)')){event.preventDefault();event.stopImmediatePropagation();confirmPick();}else if(k==='Backspace'&&ui.squadPick.slot==='op'&&ui.squadPick.cat){event.preventDefault();event.stopImmediatePropagation();pickBack();}else if(k==='Escape'){event.preventDefault();event.stopImmediatePropagation();ui.squadPick=null;render();}},true);
// GUIDELINES tab: live preview while typing; the catalog select only changes which templates are offered.
document.addEventListener('input',event=>{if(event.target.id==='convSearch'){setConvCursor(0);renderConvResults();return;}if(event.target.closest?.('[data-pane="advanced"]')){updateConvPreview();if(event.target.id==='convBase')refreshConvTemplates();}});
document.addEventListener('change',event=>{if(event.target.id==='convTemplateSelect')convApplyValue(event.target.value);else if(event.target.id==='agentSpecialty'&&ui.draft?.kind==='agent')syncConvFamily();});
// Subset search menu keyboard: arrows move, Enter adds, Esc closes only the menu (not the agent studio).
// Feature editor: textareas grow with the content, Enter sends to the co-writer (Shift+Enter breaks the line), dependency summary.
document.addEventListener('input',event=>{const t=event.target;if(t.classList?.contains('fe-area')||t.id==='feChatInput')autoGrow(t);if(t.id==='feChatInput')feSendState();if(ui.modal==='teams'&&(t.id==='feChatInput'||t.closest?.('#docForm')))teamsSync();if(ui.modal==='teams'&&t.id==='feChatInput')teamsMentionMenu();const sec=t.closest?.('.fe-md');if(sec&&t.classList.contains('fe-area'))sec.querySelector('.fe-md-count').textContent=feCount(sec.dataset.field,t.value);});
document.addEventListener('focusout',event=>{const t=event.target;if(!t.classList?.contains('fe-area'))return;const sec=t.closest('.fe-md');if(!sec||sec.contains(event.relatedTarget))return;if(t.value.trim())feMdMode(sec,'view');});
document.addEventListener('mousedown',event=>{if(event.target.closest?.('.fe-md-tools button'))event.preventDefault();});
document.addEventListener('change',event=>{if(ui.draft?.kind==='agent'&&(event.target.id==='agentModel'||event.target.name==='effort'))syncEffortField();});
document.addEventListener('change',event=>{if(['agentRole','agentSpecialty'].includes(event.target.id)&&ui.draft?.kind==='agent')syncGenericHellos();});
document.addEventListener('scroll',event=>{if(event.target.id==='feMsgs'&&feNearBottom(event.target))$('#feJump')?.setAttribute('hidden','');},true);
window.addEventListener('keydown',event=>{const t=event.target;if(!t.classList?.contains('fe-area')||!t.closest('.fe-md'))return;if(event.key==='Escape'){event.preventDefault();event.stopPropagation();feMdMode(t.closest('.fe-md'),'view');t.closest('.fe-md').querySelector('.fe-md-view')?.focus();}else if((event.ctrlKey||event.metaKey)&&!event.altKey&&['b','i'].includes(event.key.toLowerCase())){event.preventDefault();feMdTool(t,event.key.toLowerCase()==='b'?'bold':'italic');}},true);
document.addEventListener('keydown',event=>{if(event.target.id==='feChatInput'&&event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();if(chatNow()?.kind==='agent')sendAgentChat();else sendFeatureChat();}});
// Agent Teams: while the @ list is open its keys come first (Enter/Tab pick instead of sending, Esc closes it instead of leaving).
window.addEventListener('keydown',event=>{
 const box=$('#atMention');if(event.target.id!=='feChatInput'||!box||box.hidden||event.isComposing)return;const items=[...box.querySelectorAll('.at-mention-item')],k=event.key;if(!items.length)return;let i=Math.max(0,items.findIndex(x=>x.classList.contains('on')));
 if(k==='ArrowDown'||k==='ArrowUp'){i=(i+(k==='ArrowDown'?1:-1)+items.length)%items.length;items.forEach((x,j)=>{x.classList.toggle('on',j===i);x.setAttribute('aria-selected',String(j===i));});}
 else if(k==='Enter'||k==='Tab')teamsMentionPick(items[i].dataset.name);else if(k==='Escape')teamsMentionClose();else return;
 event.preventDefault();event.stopImmediatePropagation();
},true);
document.addEventListener('mousedown',event=>{if(event.target.closest?.('.at-mention-item'))event.preventDefault();});
document.addEventListener('focusout',event=>{if(event.target.id==='feChatInput')setTimeout(()=>{if(document.activeElement?.id!=='feChatInput')teamsMentionClose();},120);});
document.addEventListener('pointerdown',teamsSplitDrag);document.addEventListener('pointerdown',opsChatSplitDrag);addEventListener('resize',()=>{if(ui.opsChat.open)renderOpsChat();});
document.addEventListener('dblclick',event=>{if(event.target.closest?.('#atSplit'))teamsSideSet(0,true);else if(event.target.closest?.('#ocSplit'))opsChatSideSet(0,true);});
document.addEventListener('keydown',event=>{if(event.target.id==='atSplit')teamsSplitKey(event);else if(event.target.id==='ocSplit')opsChatSplitKey(event);});
document.addEventListener('change',event=>{if(event.target.name==='dependencies'&&event.target.closest('#featureForm.fe-form')){const keys=[...document.querySelectorAll('#featureForm [name=dependencies]:checked')].map(x=>featureById(x.value)?.key).filter(Boolean),el=$('#feDepSummary');if(el)el.textContent=keys.join(', ')||t('common.none');}});
document.addEventListener('change',event=>{if(event.target.name==='squadId'&&event.target.closest('#projectForm'))refreshDocAgents();});
document.addEventListener('keydown',event=>{if(event.target.id!=='convSearch')return;const k=event.key;
 if(k==='ArrowDown'||k==='ArrowUp'){event.preventDefault();setConvCursor(Math.max(0,Math.min(convFlat.length-1,convCursor+(k==='ArrowDown'?1:-1))));markConvCursor();}
 else if(k==='Enter'){event.preventDefault();const src=convFlat[convCursor];if(src)convAddSubset(src);}
 else if(k==='Escape'){event.preventDefault();event.stopImmediatePropagation();toggleConvPicker(false);$('#convAddBtn')?.focus();}},true);
document.addEventListener('submit',event=>{if(!event.target.matches('#agentForm,#projectForm,#featureForm,#docForm,#sprintForm,#spawnForm,#reworkForm,#handoffForm,#runtimeForm,#squadForm,#opNewForm,#opNewSquadForm,#dbSetupForm'))return;event.preventDefault();const form=event.target;({dbSetupForm:dbSetupFresh,agentForm:saveAgent,projectForm:saveProject,featureForm:saveFeature,docForm:saveProjectDoc,sprintForm:saveSprint,spawnForm:spawnAgent,reworkForm:submitRework,handoffForm:saveHandoff,runtimeForm:saveRuntime,squadForm:()=>saveSquad(),opNewForm:opNewNext,opNewSquadForm:opNewCreate})[form.id](form);});
// Dragging a feature row onto another sprint accordion moves it there, keeping its route and status.
let dragFeatureId=null;
function dragEnd(){dragFeatureId=null;$$('#opsFeatureList .dragging,#opsFeatureList .drop').forEach(x=>x.classList.remove('dragging','drop'));}
document.addEventListener('dragstart',event=>{const row=event.target.closest?.('#opsFeatureList .ops-feature[data-feature]');if(!row||runnerOf())return;dragFeatureId=row.dataset.feature;row.classList.add('dragging');event.dataTransfer.effectAllowed='move';try{event.dataTransfer.setData('text/plain',row.dataset.feature);}catch{}});
document.addEventListener('dragover',event=>{if(!dragFeatureId)return;const sec=event.target.closest?.('#opsFeatureList .sprint');$$('#opsFeatureList .sprint.drop').forEach(x=>{if(x!==sec)x.classList.remove('drop');});if(!sec)return;event.preventDefault();event.dataTransfer.dropEffect='move';sec.classList.add('drop');});
document.addEventListener('dragleave',event=>{if(!dragFeatureId)return;const sec=event.target.closest?.('#opsFeatureList .sprint');if(sec&&!sec.contains(event.relatedTarget))sec.classList.remove('drop');});
document.addEventListener('drop',event=>{if(!dragFeatureId)return;const sec=event.target.closest?.('#opsFeatureList .sprint'),fid=dragFeatureId;dragEnd();if(!sec)return;event.preventDefault();moveFeatureToSprint(fid,sec.dataset.sprint);});
document.addEventListener('dragend',dragEnd);
document.addEventListener('input',event=>{
 if(event.target.id==='featureSearch'){ui.featureQuery=event.target.value;refreshFeatureModal();}
 if(event.target.closest?.('#runtimeForm'))refreshCommandPreview();
});
document.addEventListener('change',event=>{
 if(event.target.id==='importInput')importWorkspace(event.target.files?.[0]);
 if(event.target.id==='dbSetupImport'){const file=event.target.files?.[0];event.target.value='';dbSetupImport(file);}
 if(event.target.id==='settingLang'){state.settings.lang=setLang(event.target.value);invalidateUiShells();applyShellI18n();save();renderIndicator();render();openSettings('workspace');return;}
 if(event.target.id==='demoSpeed'){const n=Number(event.target.value);if([600,1000,1800,3200].includes(n)){state.settings.stepMs=n;save();}}
 if(event.target.id==='agentRole'&&ui.draft?.kind==='agent'){
  const oldKey=ui.draft.roleShown||ui.draft.agent.role,old=ROLES[oldKey],role=roleText(event.target.value);
  if([roleDescription(oldKey,'en'),roleDescription(oldKey,'pt-BR')].includes($('#agentDescription').value))$('#agentDescription').value=role.description;
  if([rolePrompt(oldKey,'en'),rolePrompt(oldKey,'pt-BR')].includes($('#agentPrompt').value))$('#agentPrompt').value=role.prompt;
  $('#agentModel').value=role.model;syncEffortField();
  syncConvFamily();
  $('#agentSpecialty').placeholder=roleName(event.target.value);
  const nameEl=$('#agentName'),current=nameEl.value.trim().toUpperCase();
  if(!current||current===old.name)nameEl.value=codenameTaken(role.name,ui.draft.agent.id)?'':role.name;
  nameEl.placeholder=t('agent.codenameEx',{name:role.name});ui.draft.roleShown=event.target.value;
  if(!$('#agentIcon').value)$('#lookIcon').innerHTML=icon(role.icon);
  refreshPortraitPicker();
 }
 if(event.target.id==='agentStage'&&ui.draft?.kind==='agent')refreshPortraitPicker();
 if(event.target.id==='sjScope'){ui.settingsScope=event.target.value;loadClaudeSettings();}
 if(event.target.closest?.('#runtimeForm'))refreshCommandPreview();
});
document.addEventListener('keydown',event=>{
 const typing=event.target.matches('input,textarea,select,[contenteditable=true]');
 if(event.key==='Escape'&&$('#lookPicker')&&!$('#lookPicker').hidden){event.preventDefault();closeLookPicker();return;}
 if(event.key==='Escape'){if(ui.modal==='teams'){event.preventDefault();const box=$('#atConfirm');if(box&&!box.hidden){box.hidden=true;$('#feChatInput')?.focus();}else teamsLeave();}else if(ui.modal){event.preventDefault();closeModal();}else if(MapNetwork.isMoving())MapNetwork.cancelMove();else if(ui.focus)toggleFocus();return;}
 if(ui.modal){
  if(event.key==='Tab'){
   const focusable=$$('button:not(:disabled),input:not([type=hidden]),select,textarea,[tabindex="0"]',$('#modalRoot')).filter(el=>el.offsetParent!==null);
   const first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
  return;
 }
 if(typing||event.ctrlKey||event.metaKey||event.altKey)return;
 switch(event.key.toLowerCase()){
  case 'a':event.preventDefault();openAgentEditor();break;case 'b':openBriefing();break;case 'f':openFeatures();break;
  case 'g':openSquadStudio();break;case 'v':if(['network','handoffs'].includes(ui.view)){state.settings.squadView=state.settings.squadView==='office'?'city':'office';save();render();}break;case 'p':if(['network','handoffs'].includes(ui.view)&&state.settings.squadView!=='office'&&!$('#mapViewport').classList.contains('no-webgl')){state.settings.cityShape=state.settings.cityShape==='planet'?'flat':'planet';save();render();}break;case 'l':openLogs();break;case 'c':openConsole();break;case 'h':toggleFocus();break;case '?':openHelp();break;
  case 'q':nextView(-1);break;case 'e':nextView(1);break;
  case 't':case 'arrowleft':case 'arrowright':case 'arrowup':case 'arrowdown':cameraKey(event);break;
  case '0':ui.follow=false;MapNetwork.home();syncFollowUI();break;case '+':case '=':MapNetwork.zoom(1.15);break;case '-':MapNetwork.zoom(1/1.15);break;case '[':MapNetwork.rotate(-1);break;case ']':MapNetwork.rotate(1);break;
  case ' ':if(!event.target.closest('button')){event.preventDefault();startRun();}break;
 }
});
MapNetwork.onCreateAt(target=>{if(ui.modal||['home','projects','squads'].includes(ui.view))return;if(target.desk){if(!validDesk(target.desk)||takenDesks().has(target.desk))return;openAgentEditor(null,{desk:target.desk,squadId:project().squadId});return;}const hex=target.hex;if(!validHex(hex)||takenHexes().has(hexKey(hex)))return;openAgentEditor(null,{hex,squadId:project().squadId});});
MapNetwork.onEmptyClick(()=>{if(profileDismissed()||!ui.selectedId)return;ui.dismissedId=ui.selectedId;render();});
// Office: the War Room opens the operation room (the plan, the squad's talk and the calls of the current run).
MapNetwork.onFollowEnd(()=>{ui.follow=false;syncFollowUI();});
// Camera keys: T toggles follow; arrows pan (Shift = bigger step). Only on the map views and never behind a modal.
function cameraKey(event){const k=event.key.toLowerCase();if(!['network','handoffs'].includes(ui.view)||ui.modal)return false;if(k==='t'){toggleFollow();return true;}const step=event.shiftKey?260:90,dx=k==='arrowleft'?-step:k==='arrowright'?step:0,dy=k==='arrowup'?-step:k==='arrowdown'?step:0;if(!dx&&!dy)return false;event.preventDefault();MapNetwork.panBy(dx,dy);return true;}
function toggleFollow(){if(!['network','handoffs'].includes(ui.view)||ui.modal)return;if(!ui.follow&&(!ui.selectedId||profileDismissed())){toast(t('map.followNone'),'error');return;}ui.follow=!ui.follow;syncFollowUI();render();}
MapNetwork.onRoomClick(code=>{if(code==='WAR')openOpsChat();});
MapNetwork.onPosition((agentId,target)=>{const a=agentById(agentId);if(!a)return render();
 if(target.desk){if(validDesk(target.desk)&&!takenDesks(a.id).has(target.desk)){a.desk=target.desk;log(t('log.deskMoved',{name:a.name,desk:target.desk,room:deskRoomName(target.desk)}),'agent',a.id);save();}return render();}
 const hex=target.hex;if(validHex(hex)&&!takenHexes(a.id).has(hexKey(hex))){a.hex={q:hex.q,r:hex.r};log(t('log.hexMoved',{name:a.name,q:hex.q,r:hex.r}),'agent',a.id);save();}render();});
$$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
// In handoff mode, put explicit transfer controls in the same contextual inspector.

// Loaded from disk: that version (with the boot migrations) counts as saved, so opening a tab does not rewrite the file.
if(diskSync.fromDisk&&!diskSync.migrated){diskSync.last=JSON.stringify(state);diskMeta(false);}
render();MapNetwork.home();save();checkBridge();
if(diskSync.setup)openDbSetup();
if(loadNotice)setTimeout(()=>toast(loadNotice,'error'),250);
// Read-only export for debugging and integration planning; returns an isolated copy.
window.SquadCode={getSnapshot:()=>clone(state),version:'2.1-bridge',get runtime(){return liveMode()?'claude-code':'local-simulation';},bridge:()=>({...ui.bridge})};
// Compatibility globals for standalone tests (tests/ui_test.py, tests/app.test.mjs) and page debugging.
Object.defineProperties(globalThis, {
  state: { get: () => state, set: v => setState(v), configurable: true },
  runner: { get: () => runner, set: v => setRunner(v), configurable: true },
});
Object.assign(globalThis, {
  ui, ICONS, ROLES, ROLES_PT, AGENT_PRESETS, OP_CATEGORIES, PRESETS_PT, SETUP_FEATURE, SETUP_FEATURE_PT,
  CLAUDE_MODELS, TEMPLATE_AVATARS, RUN_STATES, STREAM_SILENCE_MS, RELOAD_REPLAY_TAIL, roleText, roleDescription, rolePrompt, presetByName, presetText, presetPrompt, presetDefaults, createPresetAgent,
  defaultSoul, defaultConventions, setupFeature, seedWorkspace, freshWorkspace, createOperation, createFeature, ensureSetup, openAgentEditor, saveAgent,
  claudeModelGroups, setClaudeModels, modelInfo, modelLabel, modelHint, modelEffortSupport, modelFieldHTML,
  normalizeWorkspace, normalizeRuntime, projectExportFiles, exportProject, approveFeature, openReworkModal, latestSessionFor,
  launchNext, advanceRoute, applyPlan, buildStepPrompt, renderIndicator, t, lang, setLang, applyShellI18n,
  docOwner, chatFamily, docWriteChanges, applyDocWrite,
  silenceThresholdMs, silentDurationMs, isStreamSilent, setLastRun, orphanOf, setOrphanRun, checkStreamSilence, stopSilenceWatch,
  consoleState, consoleHTML, handleRunEvent, hydrateOrphanRuns, newConsole, streamRun,
  runStateOf, cameraKey, attentionItems, attentionCount, homeAttentionHTML, agentRunState, crewStatus, officeOps, roomStatus, liveStep, startRun, stopRun, reattachRun, cancelOrphanedRun, probeOrphanBeforeStart, homeRunHTML,
  setupOf, activeFeature, activeFeatures, activeAgents, runnerOf, lastRunOf, serverRunnerMode, applyRunnerEvent, applyServerRoomEvent, stopRunnerStream, adoptServerProject, diskSync, diskFlush, save, render,
});
