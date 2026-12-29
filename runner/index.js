'use strict';
/*
 * Autonomous server-side operation runner for SQUAD/CODE.
 *
 * Drives Commander planning, plan approval, multi-feature parallel execution across isolated `git worktree`s,
 * sequential step handoffs within each feature, room chat messages, workspace persistence (`db.js`), and
 * git worktree merge / conflict rollback on human feature approval — independent of any open browser tab.
 */
const crypto = require('node:crypto');
const {
  CHAT_RUN,
  normalizeLang,
  tr,
  statusLabel,
  roleLabel,
  uid,
  nowISO,
  roomClip,
  routeFor,
  defaultBrief,
  depsReady,
  refreshBlocked,
  sprintById,
  sprintOf,
  sprintFeatures,
  currentSprint,
  projectGaps,
  agentSystemPrompt,
  soulBlock,
  runOptionsFor,
  squadSubagents,
  stepRunOptions,
  buildStepPrompt,
  commanderPlanPrompt,
  chatClean,
  lenientJSON,
  parseCoWrite,
  validatePlan,
  toolActivity,
  toolResultText,
  subagentReport,
} = require('./prompts.js');
const {
  ensureFeatureWorktree,
  commitWorktreeStep,
  mergeFeatureWorktree,
  removeFeatureWorktree,
  isGitMissing,
} = require('./worktree.js');

const ROOM_MEM_MAX = 800;

function bad(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function createRunnerManager({
  getStore,
  projectsDir,
  getMaxConcurrent,
  activeProcessCount,
  getClaudeVersion,
  startChildRun,
  cancelChildRun,
}) {
  const runners = new Map(); // projectId -> op
  const lastRuns = new Map(); // projectId -> lastRun summary
  const rooms = new Map(); // projectId -> { seq, byId: Map, order: string[], typing: null }
  const subscribers = new Set(); // Set<http.ServerResponse>
  let shuttingDown = false;

  function needStore() {
    const s = getStore();
    if (!s) throw bad('No database yet. Create one on the SQUAD/CODE start screen.', 503);
    return s;
  }

  function broadcast(payload) {
    if (!subscribers.size) return;
    const frame = `data: ${JSON.stringify(payload)}\n\n`;
    for (const res of subscribers) {
      try { res.write(frame); } catch {}
    }
  }

  /* ---------- server room persistence & live broadcast ---------- */
  function getRoom(projectId) {
    let r = rooms.get(projectId);
    if (r) return r;
    const store = getStore();
    const saved = store ? store.loadRoom(projectId, ROOM_MEM_MAX) : { seq: 0, messages: [] };
    const byId = new Map();
    const order = [];
    for (const m of saved.messages || []) {
      if (m && typeof m.id === 'string') {
        byId.set(m.id, m);
        order.push(m.id);
      }
    }
    r = { seq: saved.seq || 0, byId, order, typing: null, deltaTimers: new Map() };
    rooms.set(projectId, r);
    return r;
  }

  function noteExternalRoomSave(projectId, body) {
    const r = rooms.get(projectId);
    if (!r) return;
    if (Number.isInteger(body?.seq) && body.seq > r.seq) r.seq = body.seq;
    for (const m of Array.isArray(body?.upserts) ? body.upserts : []) {
      if (!m || typeof m.id !== 'string' || !/^rm\d+$/.test(m.id)) continue;
      const n = Number(m.id.slice(2)) || 0;
      if (n > r.seq) r.seq = n;
      if (!r.byId.has(m.id)) r.order.push(m.id);
      r.byId.set(m.id, m);
    }
    for (const id of Array.isArray(body?.removes) ? body.removes : []) {
      if (r.byId.delete(id)) {
        const idx = r.order.indexOf(id);
        if (idx >= 0) r.order.splice(idx, 1);
      }
    }
  }

  function persistAndEmitRoom(projectId, { upserts = [], removes = [], persist = true } = {}) {
    const r = getRoom(projectId);
    const store = getStore();
    if (persist && store && (upserts.length || removes.length)) {
      try { store.saveRoom(projectId, { seq: r.seq, upserts, removes }); }
      catch (e) { console.warn(`Runner room save (${projectId}) failed: ${e.message}`); }
    }
    broadcast({ type: 'room', projectId, seq: r.seq, upserts, removes, typing: r.typing });
  }

  function roomPush(projectId, msg) {
    const r = getRoom(projectId);
    const m = { id: 'rm' + (++r.seq), at: nowISO(), ...msg };
    r.byId.set(m.id, m);
    r.order.push(m.id);
    while (r.order.length > ROOM_MEM_MAX) {
      const drop = r.order.shift();
      r.byId.delete(drop);
    }
    persistAndEmitRoom(projectId, { upserts: [m] });
    return m;
  }

  function roomUpdate(projectId, m, { throttleMs = 0 } = {}) {
    if (!m) return;
    const r = getRoom(projectId);
    r.byId.set(m.id, m);
    if (throttleMs > 0) {
      broadcast({ type: 'room', projectId, seq: r.seq, upserts: [m], removes: [], typing: r.typing });
      if (!r.deltaTimers.has(m.id)) {
        const t = setTimeout(() => {
          r.deltaTimers.delete(m.id);
          const store = getStore();
          const cur = r.byId.get(m.id);
          if (store && cur) {
            try { store.saveRoom(projectId, { seq: r.seq, upserts: [cur], removes: [] }); } catch {}
          }
        }, throttleMs);
        t.unref?.();
        r.deltaTimers.set(m.id, t);
      }
      return;
    }
    const pending = r.deltaTimers.get(m.id);
    if (pending) { clearTimeout(pending); r.deltaTimers.delete(m.id); }
    persistAndEmitRoom(projectId, { upserts: [m] });
  }

  function roomRemove(projectId, m) {
    if (!m?.id) return;
    const r = getRoom(projectId);
    const pending = r.deltaTimers.get(m.id);
    if (pending) { clearTimeout(pending); r.deltaTimers.delete(m.id); }
    r.byId.delete(m.id);
    const idx = r.order.indexOf(m.id);
    if (idx >= 0) r.order.splice(idx, 1);
    persistAndEmitRoom(projectId, { removes: [m.id] });
  }

  function roomTyping(projectId, agentId, label = '') {
    const r = getRoom(projectId);
    r.typing = agentId ? { agentId, label } : null;
    persistAndEmitRoom(projectId, { persist: false });
  }

  function syncActiveTyping(op, lang) {
    const first = [...op.active.values()][0];
    if (first && !op.paused) {
      roomTyping(op.projectId, first.agentId, tr(lang, 'room.typingWorking'));
    } else {
      roomTyping(op.projectId, null);
    }
  }

  /* ---------- workspace helpers ---------- */
  function readWs() {
    const store = needStore();
    const info = store.readWorkspace(true);
    if (!info.exists || !info.workspace) throw bad('Workspace not initialized.', 503);
    return { ...info, ws: info.workspace };
  }

  function pushLog(p, message, type = 'system', agentId = null, simulated = false) {
    p.logs ??= [];
    const entry = { id: uid('event'), at: nowISO(), agentId, type, message, simulated };
    p.logs.push(entry);
    if (p.logs.length > 500) p.logs.splice(0, p.logs.length - 500);
    return entry;
  }

  function pushHandoff(p, agents, lang, from, to, feature, context, manual = false, simulated = false) {
    const byId = new Map((agents || []).map(a => [a.id, a]));
    p.handoffs ??= [];
    p.handoffs.push({ id: uid('handoff'), at: nowISO(), from, to, featureId: feature.id, context, manual, simulated });
    if (p.handoffs.length > 500) p.handoffs.shift();
    pushLog(
      p,
      tr(lang, manual ? 'log.handoffManual' : simulated ? 'log.handoffDemo' : 'log.handoffLive', {
        from: byId.get(from)?.name || tr(lang, 'log.sourceFallback'),
        to: byId.get(to)?.name || tr(lang, 'log.targetFallback'),
        key: feature.key,
      }),
      'handoff',
      from,
      simulated
    );
  }

  function mutateProject(projectId, mutator) {
    const store = needStore();
    const info = store.readWorkspace(true);
    if (!info.exists || !info.workspace) throw bad('Workspace not initialized.', 503);
    const prevRev = info.rev;
    const ws = info.workspace;
    const p = (ws.projects || []).find(x => x.id === projectId);
    if (!p) throw bad('Project not found.', 404);
    const lang = normalizeLang(ws.settings?.lang);
    const result = mutator({ ws, p, lang, agents: ws.agents || [], squads: ws.squads || [] });
    const saved = store.syncWorkspace(ws, prevRev, { force: true, snapshot: false });
    broadcast({
      type: 'workspace',
      projectId,
      prevRev,
      rev: saved.rev,
      savedAt: saved.savedAt,
      project: p,
    });
    return { ws, p, lang, prevRev, saved, result };
  }

  /** Protects server-managed active projects from being overwritten by stale browser workspace PUTs. */
  function mergeIncomingWorkspace(incomingWs) {
    if (!runners.size || !incomingWs || !Array.isArray(incomingWs.projects)) return incomingWs;
    const store = getStore();
    if (!store) return incomingWs;
    const current = store.readWorkspace(true).workspace;
    if (!current || !Array.isArray(current.projects)) return incomingWs;
    const curById = new Map(current.projects.map(p => [p.id, p]));
    const projects = incomingWs.projects.map(p => {
      if (!runners.has(p.id)) return p;
      const liveProj = curById.get(p.id);
      if (!liveProj) return p;
      return {
        ...p,
        features: liveProj.features,
        logs: liveProj.logs,
        handoffs: liveProj.handoffs,
      };
    });
    return { ...incomingWs, projects };
  }

  /* ---------- summaries & SSE ---------- */
  function setLastRun(projectId, rec) {
    if (rec) lastRuns.set(projectId, { ...rec });
    else lastRuns.delete(projectId);
  }

  function summarize(op) {
    if (!op) return null;
    const activeList = [...op.active.values()].map(s => ({
      featureId: s.featureId,
      featureKey: s.featureKey,
      agentId: s.agentId,
      step: s.step,
      totalSteps: s.totalSteps,
      runId: s.runId,
      cwd: s.cwd,
      branch: s.branch || '',
      worktree: !!s.worktree,
      startedAt: s.startedAt,
      lastActivityAt: s.lastActivityAt,
      calling: [...s.calling],
    }));
    const first = activeList[0] || null;
    const activityTimes = activeList.map(s => s.lastActivityAt).filter(n => Number.isFinite(n) && n > 0);
    const oldestActiveAt = activityTimes.length ? Math.min(...activityTimes) : op.lastActivityAt || Date.now();
    return {
      id: op.id,
      server: true,
      projectId: op.projectId,
      kind: op.kind,
      single: !!op.single,
      sprintId: op.sprintId || '',
      onlyId: op.onlyId || null,
      label: op.label || '',
      phase: op.phase,
      paused: !!op.paused,
      roomSeq: op.roomSeq,
      planRunId: op.planRunId || null,
      planMsgId: op.planMsgId || null,
      plan: op.plan || null,
      featureId: first?.featureId || null,
      runId: first?.runId || null,
      inFlight: activeList.length > 0 || !!op.planRunId,
      lastActivityAt: oldestActiveAt,
      active: activeList,
      errors: op.errors.slice(-10),
    };
  }

  function emitRunner(projectId) {
    const op = runners.get(projectId) || null;
    broadcast({
      type: 'runner',
      projectId,
      runner: summarize(op),
      lastRun: lastRuns.get(projectId) || null,
    });
  }

  function snapshot() {
    return {
      runners: [...runners.values()].map(summarize),
      lastRuns: Object.fromEntries(lastRuns.entries()),
    };
  }

  function managedRunIds() {
    const ids = new Set();
    for (const op of runners.values()) {
      if (op.planRunId) ids.add(op.planRunId);
      for (const s of op.active.values()) if (s.runId) ids.add(s.runId);
    }
    return ids;
  }

  /* ---------- live stream -> room event mapping ---------- */
  function createRoomCtx(projectId, agentId, featureKey, keys) {
    return {
      projectId,
      agentId,
      key: featureKey,
      keys: keys || {},
      calls: new Map(),
      cards: new Map(),
      last: {},
      lastMain: null,
    };
  }

  function handleStepStreamEvent(op, activeStep, ctx, evt, lang) {
    activeStep.lastActivityAt = Date.now();
    op.lastActivityAt = activeStep.lastActivityAt;
    if (evt.type === 'assistant') {
      const parent = evt.parent_tool_use_id || null;
      const who = parent ? ctx.calls.get(parent) : ctx.agentId;
      const thread = parent ? ctx.cards.get(parent)?.id : undefined;
      if (!who) return;
      for (const b of evt.message?.content || []) {
        if (b.type === 'text' && b.text?.trim()) {
          const raw = b.text.trim();
          const m = roomPush(op.projectId, {
            kind: 'say',
            agentId: who,
            featureKey: ctx.key,
            thread,
            text: roomClip(raw, 1600),
            raw: raw.slice(0, 400),
          });
          ctx.last[who] = m;
          if (!parent) ctx.lastMain = m;
        } else if (b.type === 'tool_use' && b.name === 'Agent' && !parent) {
          const type = String(b.input?.subagent_type || tr(lang, 'room.subagentLower'));
          const target = ctx.keys[type] || null;
          const id = target || 'sub:' + type;
          ctx.calls.set(b.id, id);
          if (target) {
            activeStep.calling.add(target);
            emitRunner(op.projectId);
          }
          const card = roomPush(op.projectId, {
            kind: 'call',
            from: ctx.agentId,
            to: target,
            toLabel: target ? '' : type,
            featureKey: ctx.key,
            text: String(b.input?.prompt || b.input?.description || ''),
            status: 'open',
          });
          ctx.cards.set(b.id, card);
          ctx.lastMain = null;
        } else if (b.type === 'tool_use') {
          let m = ctx.last[who];
          if (!m) {
            m = roomPush(op.projectId, { kind: 'say', agentId: who, featureKey: ctx.key, thread, text: '', activity: [] });
            ctx.last[who] = m;
          }
          (m.activity ??= []).push({ ...toolActivity(b, lang), toolId: b.id });
          roomUpdate(op.projectId, m);
          if (!parent) ctx.lastMain = null;
        }
      }
    } else if (evt.type === 'user') {
      for (const b of evt.message?.content || []) {
        if (b.type !== 'tool_result') continue;
        const card = ctx.cards.get(b.tool_use_id);
        if (card) {
          const answer = subagentReport(toolResultText(b.content));
          const isAsync = /^Async agent launched/i.test(answer);
          const who = ctx.calls.get(b.tool_use_id);
          const last = ctx.last[who];
          card.status = b.is_error ? 'error' : isAsync ? 'async' : 'answered';
          card.answer = isAsync ? '' : answer;
          if (last?.thread === card.id && last.raw && !last.activity?.length && answer.startsWith(last.raw.slice(0, 300))) {
            roomRemove(op.projectId, last);
          }
          if (who && activeStep.calling.delete(who)) emitRunner(op.projectId);
          ctx.last[who] = null;
          roomUpdate(op.projectId, card);
        } else if (b.is_error) {
          const m = Object.values(ctx.last).find(x => x?.activity?.some(y => y.toolId === b.tool_use_id));
          const act = m?.activity?.find(y => y.toolId === b.tool_use_id);
          if (act) {
            act.error = true;
            roomUpdate(op.projectId, m);
          }
        }
      }
    }
  }

  /* ---------- commander planning ---------- */
  function assignPlannedRoute(f, route, briefs, p) {
    const sameRoute = route.length === (f.route || []).length && route.every((id, i) => id === f.route[i]);
    f.route = [...route];
    f.briefs = [...briefs];
    f.step = 0;
    f.currentAgentId = null;
    if (!sameRoute) {
      f.resumeStep = 0;
      f.resumeSessionId = null;
    }
    f.status = depsReady(f, p) ? 'ready' : 'blocked';
  }

  async function runCommanderPlan(op, pendingIds) {
    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const p = (ws.projects || []).find(x => x.id === op.projectId);
    if (!p) return;
    const byId = new Map((ws.agents || []).map(a => [a.id, a]));
    const cmd = byId.get(p.commanderId);
    const pending = pendingIds.map(id => p.features.find(f => f.id === id)).filter(Boolean);
    const suggest = pending.map(f => ({ f, ...routeFor(f, p, ws.agents, lang) }));

    roomTyping(op.projectId, cmd?.id || null, tr(lang, 'room.typingPlanning'));

    let plan = null;
    let message = '';
    let source = 'commander';
    let note = '';
    let bubble = null;
    let rawText = '';

    if (cmd) {
      const runtime = ws.settings?.runtime || {};
      const prompt = commanderPlanPrompt(p, op, suggest, ws.agents, lang);
      const systemPrompt =
        agentSystemPrompt(cmd, lang) + '\n\n' + [soulBlock(cmd, lang), tr(lang, 'prompt.plan.system')].filter(Boolean).join('\n\n');
      try {
        const res = await new Promise((resolve, reject) => {
          startChildRun(
            {
              prompt,
              systemPrompt,
              label: tr(lang, 'run.label.plan', { name: cmd.name, label: op.label }),
              meta: { projectId: p.id, agentId: cmd.id, featureId: null, kind: 'plan' },
              options: { ...runOptionsFor(cmd, runtime, p), ...CHAT_RUN, timeoutSec: 300 },
            },
            {
              onSpawn(run) {
                op.planRunId = run.id;
                op.lastActivityAt = Date.now();
                emitRunner(op.projectId);
              },
              onEvent(evt) {
                op.lastActivityAt = Date.now();
                if (runners.get(op.projectId) !== op) return;
                const d = evt.type === 'stream_event' && evt.event?.delta?.type === 'text_delta' ? evt.event.delta.text : '';
                if (!d) return;
                rawText += d;
                const shown = chatClean(rawText.split('```')[0]);
                if (!shown) return;
                if (!bubble) {
                  roomTyping(op.projectId, null);
                  bubble = roomPush(op.projectId, { kind: 'say', agentId: cmd.id, text: shown, live: true });
                  roomTyping(op.projectId, cmd.id, tr(lang, 'room.typingPlanning'));
                } else {
                  bubble.text = shown;
                  roomUpdate(op.projectId, bubble, { throttleMs: 100 });
                }
              },
              onClose(exit) {
                resolve(exit);
              },
            }
          ).catch(reject);
        });

        op.planRunId = null;
        if (runners.get(op.projectId) !== op || shuttingDown || res.status === 'cancelled' || res.status === 'interrupted') {
          if (bubble) { bubble.live = false; roomUpdate(op.projectId, bubble); }
          return;
        }
        if (res.isError || res.error) {
          note = tr(lang, 'room.planFallbackErr', { error: String(res.error || '').slice(0, 220) });
        } else {
          const raw = String(res.result || rawText || '');
          const parsed = parseCoWrite(raw);
          const bare = raw.lastIndexOf('{"plan"');
          let data = parsed.data;
          let reply = parsed.reply;
          if (!Array.isArray(data?.plan) && bare >= 0) {
            data = lenientJSON(raw.slice(bare).replace(/```[\s\S]*$/, ''));
            reply = raw.slice(0, bare);
          }
          message = chatClean(reply);
          plan = validatePlan(data, suggest, p, ws.agents, lang);
          if (!plan) note = tr(lang, 'room.planFallbackInvalid');
        }
      } catch (err) {
        op.planRunId = null;
        if (runners.get(op.projectId) !== op || shuttingDown) return;
        note = tr(lang, 'room.planFallbackErr', { error: String(err.message || err).slice(0, 220) });
      }
    }

    if (runners.get(op.projectId) !== op || shuttingDown) return;

    if (!plan) {
      plan = suggest.map(({ f, route, missing }) => ({
        featureId: f.id,
        route: missing.length ? [] : route,
        briefs: missing.length ? [] : route.map(id => defaultBrief(byId.get(id), f, lang)),
        missing,
      }));
      source = 'default';
    }
    const routed = plan.filter(x => x.route.length);
    roomTyping(op.projectId, null);
    if (bubble) {
      if (message) bubble.text = message;
      bubble.live = false;
      roomUpdate(op.projectId, bubble);
    } else if (message && cmd) {
      roomPush(op.projectId, { kind: 'say', agentId: cmd.id, text: message });
    }
    if (note) roomPush(op.projectId, { kind: 'system', text: note, tone: 'warn' });

    if (!routed.length) {
      roomPush(op.projectId, { kind: 'system', text: tr(lang, 'room.planNoSpecialists'), tone: 'error' });
      runners.delete(op.projectId);
      emitRunner(op.projectId);
      return;
    }

    op.plan = plan;
    op.phase = 'awaiting';
    const card = roomPush(op.projectId, { kind: 'plan', items: plan, status: 'awaiting', source, label: op.label });
    op.planMsgId = card.id;

    mutateProject(op.projectId, ({ p: proj, lang: lg }) => {
      pushLog(
        proj,
        tr(lg, 'log.commanderPlanned', {
          cmd: cmd?.name || tr(lg, 'slot.commander'),
          label: op.label,
          routed: routed.length,
          total: plan.length,
        }),
        'plan',
        cmd?.id || null,
        source !== 'commander'
      );
    });
    emitRunner(op.projectId);
    broadcast({ type: 'toast', projectId: op.projectId, key: 'room.planReadyToast', tone: 'ok' });
  }

  /* ---------- parallel pipeline scheduler (Decisions 1A + 2A + 3A) ---------- */
  function busyAgentsAcrossRunners() {
    const busy = new Set();
    for (const r of runners.values()) {
      for (const s of r.active.values()) {
        if (s.agentId) busy.add(s.agentId);
      }
    }
    return busy;
  }

  function roomStepStart(projectId, f, prevAgent, agent, lang) {
    const brief = f.briefs?.length === f.route.length ? f.briefs[f.step] : '';
    const part = brief || defaultBrief(agent, f, lang);
    const partStr = part.charAt(0).toLowerCase() + part.slice(1);
    roomPush(projectId, {
      kind: 'say',
      agentId: agent.id,
      featureKey: f.key,
      text: prevAgent
        ? tr(lang, 'room.stepStartPrev', { key: f.key, prev: prevAgent.name, part: partStr })
        : tr(lang, 'room.stepStartFirst', { key: f.key, part: partStr }),
    });
  }

  function recordFeatureStepFailure(op, info, rawError) {
    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const message = String(rawError || tr(lang, 'chat.claudeFail'));
    const errRec = {
      state: 'error',
      projectId: op.projectId,
      featureId: info.featureId,
      featureKey: info.featureKey,
      agentId: info.agentId,
      runId: info.runId || null,
      at: nowISO(),
      message,
      simulated: false,
    };
    op.failedIds.add(info.featureId);
    op.errors.push(errRec);
    setLastRun(op.projectId, errRec);

    mutateProject(op.projectId, ({ p: proj, lang: lg }) => {
      const feat = proj.features.find(x => x.id === info.featureId);
      if (!feat) return;
      feat.outputs ??= [];
      feat.outputs.push({
        agentId: info.agentId,
        at: nowISO(),
        text: `${tr(lg, 'room.failPrefix')} ${message}`,
        simulated: false,
        error: true,
        costUsd: info.costUsd ?? null,
        durationMs: null,
        sessionId: info.sessionId ?? null,
      });
      feat.status = 'ready';
      feat.currentAgentId = null;
      feat.step = 0;
      feat.resumeStep = info.stepIndex ?? 0;
      pushLog(
        proj,
        tr(lg, 'log.stepFailed', {
          agent: info.agentName || 'AGENT',
          key: feat.key,
          error: message.slice(0, 400),
        }),
        'agent',
        info.agentId,
        false
      );
    });

    syncActiveTyping(op, lang);
    roomPush(op.projectId, {
      kind: 'say',
      agentId: info.agentId,
      featureKey: info.featureKey,
      text: tr(lang, 'room.stepFailedSay', { key: info.featureKey, error: message.slice(0, 600) }),
      error: true,
    });
    roomPush(op.projectId, {
      kind: 'system',
      text: tr(lang, 'room.stepFailedSys', { key: info.featureKey }),
      tone: 'error',
    });
    broadcast({
      type: 'toast',
      projectId: op.projectId,
      message: tr(lang, 'room.stepFailedToast', { name: info.agentName || 'AGENT', error: message.slice(0, 160) }),
      tone: 'error',
    });
    emitRunner(op.projectId);
  }

  async function launchFeatureStep(op, featureId, stepIndex, isFeatureStart, prevAgentId = null, preWt = null) {
    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const runtime = ws.settings?.runtime || {};
    const p = (ws.projects || []).find(x => x.id === op.projectId);
    if (!p) return false;
    const byId = new Map((ws.agents || []).map(a => [a.id, a]));
    const f = p.features.find(x => x.id === featureId);
    if (!f) return false;
    const a = byId.get(f.route[stepIndex]);
    if (!a) return false;

    // Prepare isolated git worktree for this feature (reused across all steps of the feature and across rework).
    let wt = preWt;
    if (!wt) {
      try {
        wt = await ensureFeatureWorktree({ projectsDir, folder: p.folder, feature: f, syncBase: isFeatureStart });
      } catch (err) {
        if (runners.get(op.projectId) === op && !shuttingDown) {
          recordFeatureStepFailure(
            op,
            { featureId: f.id, featureKey: f.key, agentId: a.id, agentName: a.name, stepIndex },
            err?.message || 'Could not create git worktree.'
          );
        }
        return false;
      }
    }
    if (runners.get(op.projectId) !== op || op.paused || op.phase !== 'running' || shuttingDown) return false;

    // Update feature state in SQLite before spawning so prompt and connected tabs see the exact active step & branch.
    let prompt = '';
    let systemPrompt = '';
    let options = null;
    let subKeys = {};
    mutateProject(op.projectId, ({ p: proj, agents, lang: lg, ws: curWs }) => {
      const feat = proj.features.find(x => x.id === featureId);
      const agent = (agents || []).find(x => x.id === a.id);
      const cmd = (agents || []).find(x => x.id === proj.commanderId);
      if (!feat || !agent) return;
      feat.status = 'running';
      feat.step = stepIndex;
      feat.currentAgentId = agent.id;
      if (wt.branch) feat.branch = wt.branch;
      feat.mergeConflict = null;
      if (isFeatureStart) {
        if (!feat.reworkNotes && stepIndex === 0) feat.runStart = (feat.outputs || []).length;
        feat.resumeStep = 0;
        pushLog(
          proj,
          tr(lg, 'log.assignedFeature', {
            cmd: cmd?.name || tr(lg, 'slot.commander'),
            key: feat.key,
            agent: agent.name,
          }),
          'plan',
          proj.commanderId || null,
          false
        );
        pushLog(
          proj,
          tr(lg, 'log.stepBriefReceived', { key: feat.key, step: stepIndex + 1, total: feat.route.length }),
          'agent',
          agent.id,
          false
        );
      } else {
        feat.runStart ??= (feat.outputs || []).length;
      }

      const curRt = curWs.settings?.runtime || runtime;
      prompt = buildStepPrompt(feat, agent, proj, agents, curRt, lg, null, wt);
      systemPrompt = agentSystemPrompt(agent, lg);
      const built = stepRunOptions(agent, proj, agents, curRt, lg);
      options = built.options;
      subKeys = built.keys;
      if (feat.resumeSessionId) {
        if ((feat.outputs || []).some(o => o.agentId === agent.id && !o.simulated && !o.error && o.sessionId === feat.resumeSessionId)) {
          options.resume = feat.resumeSessionId;
        }
        feat.resumeSessionId = null;
      }
      pushLog(
        proj,
        tr(lg, 'log.claudeStepStarted', {
          name: agent.name,
          key: feat.key,
          model: options.model || tr(lg, 'bridge.preview.defaultModel'),
          perm: options.permissionMode,
        }),
        'agent',
        agent.id,
        false
      );
    });

    if (Array.isArray(wt.conflicts) && wt.conflicts.length > 0) {
      roomPush(op.projectId, {
        kind: 'system',
        tone: 'warn',
        text: tr(lang, 'room.worktreeConflictMerged', {
          key: f.key,
          base: wt.baseBranch || 'main',
          branch: wt.branch || f.key,
          files: wt.conflicts.join(', '),
        }),
      });
    }
    if (isFeatureStart && op.kind !== 'spawn') {
      const cmd = byId.get(p.commanderId);
      roomPush(op.projectId, {
        kind: 'say',
        agentId: p.commanderId,
        featureKey: f.key,
        ops: 'brief',
        to: a.id,
        text: tr(lang, 'room.cmdBriefStart', {
          agent: a.name,
          key: f.key,
          title: f.title,
          when: stepIndex ? tr(lang, 'room.cmdBriefResume', { step: stepIndex + 1 }) : tr(lang, 'room.cmdBriefFirst'),
          route: f.route.map(id => byId.get(id)?.name).join(' > '),
        }),
      });
      void cmd;
    }
    const prevAgent = prevAgentId ? byId.get(prevAgentId) : null;
    roomStepStart(op.projectId, { ...f, step: stepIndex }, prevAgent, a, lang);

    const activeStep = {
      featureId: f.id,
      featureKey: f.key,
      agentId: a.id,
      step: stepIndex,
      totalSteps: f.route.length,
      runId: null,
      cwd: wt.cwd,
      branch: wt.branch || '',
      worktree: wt.worktree,
      startedAt: nowISO(),
      lastActivityAt: Date.now(),
      calling: new Set(),
      prevAgentId,
    };
    const ctx = createRoomCtx(op.projectId, a.id, f.key, subKeys);
    op.active.set(f.id, activeStep);
    syncActiveTyping(op, lang);
    emitRunner(op.projectId);

    try {
      await startChildRun(
        {
          prompt,
          systemPrompt,
          label: `${a.name} / ${f.key}`,
          meta: { projectId: p.id, agentId: a.id, featureId: f.id, kind: op.kind === 'spawn' ? 'spawn' : 'step' },
          options,
        },
        {
          cwdOverride: wt.cwd,
          projectRunOverride: true,
          onSpawn(run) {
            activeStep.runId = run.id;
            activeStep.lastActivityAt = Date.now();
            op.lastActivityAt = activeStep.lastActivityAt;
            emitRunner(op.projectId);
          },
          onEvent(evt) {
            if (runners.get(op.projectId) !== op) return;
            handleStepStreamEvent(op, activeStep, ctx, evt, lang);
          },
          onClose(exit) {
            onStepClosed(op, activeStep, ctx, exit).catch(err => {
              console.warn(`Runner step close error (${f.key}): ${err.message}`);
            });
          },
        }
      );
      return true;
    } catch (err) {
      await onStepClosed(op, activeStep, ctx, {
        status: 'error',
        isError: true,
        error: err.message || 'Failed to spawn step.',
        result: '',
      });
      return false;
    }
  }

  async function onStepClosed(op, activeStep, ctx, exit) {
    const releaseActive = () => {
      if (op.active.get(activeStep.featureId) === activeStep) {
        op.active.delete(activeStep.featureId);
      }
    };
    try {
      // Cancel any open call cards left by a crashed/cancelled step.
      for (const card of ctx.cards.values()) {
        if (card.status === 'open') {
          card.status = exit.status === 'cancelled' ? 'cancelled' : 'error';
          roomUpdate(op.projectId, card);
        }
      }

      // Keep `activeStep` in `op.active` while checkpointing the worktree so a concurrent sibling `pump()`
      // never re-launches this step (still `'running'` in SQLite) or concludes the round prematurely.
      let cp = null;
      if (activeStep.worktree && activeStep.cwd) {
        cp = await commitWorktreeStep({
          cwd: activeStep.cwd,
          projectsDir,
          message: `${activeStep.featureKey}: step ${activeStep.step + 1}/${activeStep.totalSteps} (${exit.status})`,
        });
        if (!cp.ok && !cp.unresolvedConflicts?.length && !shuttingDown && runners.get(op.projectId) === op) {
          roomPush(op.projectId, {
            kind: 'system',
            tone: 'warn',
            text: `${activeStep.featureKey}: worktree checkpoint commit failed (${cp.error || 'uncommitted changes remain'}).`,
          });
        }
      }

      if (shuttingDown || runners.get(op.projectId) !== op || exit.status === 'cancelled' || exit.status === 'interrupted') {
        releaseActive();
        return;
      }

      const { ws } = readWs();
      const lang = normalizeLang(ws.settings?.lang);
      const byId = new Map((ws.agents || []).map(x => [x.id, x]));
      const a = byId.get(activeStep.agentId);

      const unresolvedMsg =
        cp?.nonMarkerConflicts?.length > 0
          ? tr(lang, 'room.unresolvedNonMarkerConflicts', { files: cp.nonMarkerConflicts.join(', ') })
          : cp?.unresolvedConflicts?.length > 0
          ? tr(lang, 'room.unresolvedConflictMarkers', { files: cp.unresolvedConflicts.join(', ') })
          : '';

      if (exit.isError || exit.error || unresolvedMsg) {
        releaseActive();
        // Decision 3A: isolate failure to this feature, let parallel healthy features continue.
        recordFeatureStepFailure(
          op,
          {
            featureId: activeStep.featureId,
            featureKey: activeStep.featureKey,
            agentId: activeStep.agentId,
            agentName: a?.name,
            stepIndex: activeStep.step,
            runId: activeStep.runId,
            costUsd: exit.costUsd ?? null,
            sessionId: exit.sessionId ?? null,
          },
          exit.error || unresolvedMsg || tr(lang, 'chat.claudeFail')
        );
        await pumpAll();
        return;
      }

      const text = exit.result || tr(lang, 'room.emptyAgentOutput');
      const last = ctx.lastMain;
      if (last?.raw && text.trim().startsWith(last.raw.slice(0, 300))) {
        roomRemove(op.projectId, last);
      }

      let moreSteps = false;
      let nextAgentId = null;
      let featureKey = activeStep.featureKey;
      let commanderId = null;

      mutateProject(op.projectId, ({ p: proj, agents, lang: lg }) => {
        commanderId = proj.commanderId;
        const feat = proj.features.find(x => x.id === activeStep.featureId);
        if (!feat) return;
        featureKey = feat.key;
        feat.outputs ??= [];
        feat.outputs.push({
          agentId: activeStep.agentId,
          at: nowISO(),
          text,
          simulated: false,
          error: false,
          costUsd: exit.costUsd ?? null,
          durationMs: exit.durationMs ?? null,
          sessionId: exit.sessionId ?? null,
        });
        if (feat.outputs.length > 300) feat.outputs.shift();
        pushLog(
          proj,
          tr(lg, 'log.stepCompleted', {
            agent: a?.name || 'AGENT',
            key: feat.key,
            cost: exit.costUsd != null ? ` / US$ ${Number(exit.costUsd).toFixed(4)}` : '',
          }),
          'agent',
          activeStep.agentId,
          false
        );

        if (activeStep.step + 1 < feat.route.length) {
          moreSteps = true;
          nextAgentId = feat.route[activeStep.step + 1];
          pushHandoff(proj, agents, lg, activeStep.agentId, nextAgentId, feat, text, false, false);
          feat.step = activeStep.step + 1;
          feat.currentAgentId = nextAgentId;
          feat.status = 'running';
          op.prevByFeature.set(feat.id, activeStep.agentId);
          pushLog(
            proj,
            tr(lg, 'log.stepStartedLive', { key: feat.key, step: feat.step + 1, total: feat.route.length }),
            'agent',
            nextAgentId,
            false
          );
        } else {
          feat.status = 'review';
          feat.currentAgentId = null;
          feat.step = 0;
          feat.reworkNotes = '';
          feat.resumeSessionId = null;
          op.prevByFeature.delete(feat.id);
          pushLog(proj, tr(lg, 'log.sentForReview', { key: feat.key }), 'review', activeStep.agentId, false);
        }
      });
      releaseActive();

      if (moreSteps) {
        roomPush(op.projectId, {
          kind: 'baton',
          from: activeStep.agentId,
          to: nextAgentId,
          featureKey,
          text,
          simulated: false,
        });
      } else {
        roomPush(op.projectId, {
          kind: 'baton',
          from: activeStep.agentId,
          to: null,
          featureKey,
          text,
          simulated: false,
          spawn: op.kind === 'spawn',
        });
        if (op.kind !== 'spawn') {
          roomPush(op.projectId, {
            kind: 'say',
            agentId: commanderId,
            featureKey,
            text: tr(lang, 'room.cmdFinishedFeature', { key: featureKey }),
          });
        }
        roomPush(op.projectId, { kind: 'review', featureId: activeStep.featureId, featureKey });
      }

      syncActiveTyping(op, lang);
      emitRunner(op.projectId);
      await pumpAll();
    } finally {
      releaseActive();
    }
  }

  async function pump(projectId) {
    const op = runners.get(projectId);
    if (!op || op.phase !== 'running' || shuttingDown) return;
    if (op.pumping) {
      op.pumpAgain = true;
      return;
    }
    op.pumping = true;
    try {
      do {
        op.pumpAgain = false;
        if (runners.get(projectId) !== op || op.phase !== 'running' || shuttingDown) break;
        if (op.paused) {
          const { ws } = readWs();
          syncActiveTyping(op, normalizeLang(ws.settings?.lang));
          emitRunner(projectId);
          break;
        }

        const { ws } = readWs();
        const lang = normalizeLang(ws.settings?.lang);
        const p = (ws.projects || []).find(x => x.id === projectId);
        if (!p) {
          runners.delete(projectId);
          emitRunner(projectId);
          break;
        }
        const byId = new Map((ws.agents || []).map(a => [a.id, a]));

        // Refresh blocked -> ready transitions before picking candidates.
        let statusChanged = false;
        for (const f of p.features || []) {
          if (['ready', 'blocked'].includes(f.status)) {
            const next = depsReady(f, p) ? 'ready' : 'blocked';
            if (f.status !== next) statusChanged = true;
          }
        }
        if (statusChanged) {
          mutateProject(projectId, ({ p: proj }) => refreshBlocked(proj));
        }

        const latest = readWs().ws;
        const proj = latest.projects.find(x => x.id === projectId);
        const rtConc = Number(latest.settings?.runtime?.concurrency);
        const maxConc = Math.min(
          getMaxConcurrent(),
          Number.isInteger(rtConc) && rtConc >= 1 && rtConc <= 8 ? rtConc : getMaxConcurrent()
        );
        const projectCap = isGitMissing() ? 1 : maxConc;

        // 1) Features already in 'running' state waiting between steps (e.g. after a baton pass or unpause).
        const continuing = (proj.features || []).filter(
          f =>
            f.status === 'running' &&
            !op.active.has(f.id) &&
            (!op.single || f.id === op.onlyId) &&
            (!op.sprintId || op.single || sprintOf(f, proj)?.id === op.sprintId)
        );

        // 2) Ready features in scope not yet running and not failed in this round.
        const freshReady = (proj.features || [])
          .filter(
            f =>
              f.status === 'ready' &&
              f.route?.length > 0 &&
              depsReady(f, proj) &&
              !op.active.has(f.id) &&
              !op.failedIds.has(f.id) &&
              (op.single ? f.id === op.onlyId : !op.sprintId || sprintOf(f, proj)?.id === op.sprintId)
          )
          .sort((a, b) => b.setup - a.setup || a.priority.localeCompare(b.priority));

        const busyAgents = busyAgentsAcrossRunners();
        let waitingOnCapacityOrAgent = false;
        let plannedCount = 0;
        const batch = [];

        for (const item of [
          ...continuing.map(f => ({ f, isStart: false })),
          ...freshReady.map(f => ({ f, isStart: true })),
        ]) {
          if (runners.get(projectId) !== op || op.paused || op.phase !== 'running' || shuttingDown) break;
          const f = item.f;

          // Validate route members still belong to the project squad.
          if (!f.route.every(id => proj.agentIds.includes(id) && byId.get(id))) {
            mutateProject(projectId, ({ p: mp }) => {
              const mf = mp.features.find(x => x.id === f.id);
              if (mf) { mf.route = []; mf.briefs = []; mf.status = 'backlog'; mf.currentAgentId = null; mf.step = 0; }
            });
            op.failedIds.add(f.id);
            roomPush(projectId, { kind: 'system', text: tr(lang, 'room.missingRouteAgent', { key: f.key }), tone: 'error' });
            continue;
          }

          if (activeProcessCount() + plannedCount >= maxConc || op.active.size + plannedCount >= projectCap) {
            waitingOnCapacityOrAgent = true;
            break;
          }

          const stepIndex = item.isStart
            ? Number.isInteger(f.resumeStep) && f.resumeStep >= 0 && f.resumeStep < f.route.length
              ? f.resumeStep
              : 0
            : Number.isInteger(f.step) && f.step >= 0 && f.step < f.route.length
            ? f.step
            : 0;
          const targetAgentId = f.route[stepIndex];

          // Decision 2A: one active feature baton per agent at a time; other agents run in parallel.
          if (busyAgents.has(targetAgentId)) {
            waitingOnCapacityOrAgent = true;
            continue;
          }

          // Prepare worktrees sequentially per project repo (no .git/config.lock contention) before spawning child processes
          // so parallel steps start executing back-to-back without worktree creation eating into sibling run windows on Windows.
          let wt;
          try {
            wt = await ensureFeatureWorktree({ projectsDir, folder: proj.folder, feature: f, syncBase: item.isStart });
          } catch (err) {
            if (runners.get(projectId) === op && !shuttingDown) {
              recordFeatureStepFailure(
                op,
                {
                  featureId: f.id,
                  featureKey: f.key,
                  agentId: targetAgentId,
                  agentName: byId.get(targetAgentId)?.name,
                  stepIndex,
                },
                err?.message || 'Could not create git worktree.'
              );
            }
            continue;
          }
          if (runners.get(projectId) !== op || op.paused || op.phase !== 'running' || shuttingDown) break;

          busyAgents.add(targetAgentId);
          plannedCount++;
          const prevAgentId = item.isStart ? null : op.prevByFeature.get(f.id) || f.route[stepIndex - 1] || null;
          batch.push({ featureId: f.id, stepIndex, isStart: item.isStart, prevAgentId, wt });
        }

        for (const b of batch) {
          if (runners.get(projectId) !== op || op.paused || op.phase !== 'running' || shuttingDown) break;
          await launchFeatureStep(op, b.featureId, b.stepIndex, b.isStart, b.prevAgentId, b.wt);
        }

        // Check if the round has concluded.
        if (
          runners.get(projectId) === op &&
          !op.paused &&
          op.active.size === 0 &&
          !waitingOnCapacityOrAgent &&
          !op.pumpAgain
        ) {
          finishRound(op);
          break;
        }
      } while (op.pumpAgain);
    } finally {
      op.pumping = false;
    }
  }

  async function pumpAll() {
    for (const pid of [...runners.keys()]) {
      try {
        await pump(pid);
      } catch (err) {
        console.warn(`Runner pump error (${pid}): ${err?.message || err}`);
      }
    }
  }

  function onPlanCrash(op, err) {
    console.warn(`Runner plan error (${op.projectId}): ${err?.message || err}`);
    if (runners.get(op.projectId) !== op || shuttingDown) return;
    roomTyping(op.projectId, null);
    roomPush(op.projectId, {
      kind: 'system',
      tone: 'error',
      text: String(err?.message || err || 'Commander planning failed.').slice(0, 400),
    });
    runners.delete(op.projectId);
    emitRunner(op.projectId);
  }

  function finishRound(op) {
    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const p = (ws.projects || []).find(x => x.id === op.projectId);
    runners.delete(op.projectId);
    roomTyping(op.projectId, null);

    if (!p) {
      emitRunner(op.projectId);
      return;
    }

    if (op.single) {
      const f = p.features.find(x => x.id === op.onlyId);
      if (!op.errors.length && f) {
        const lastAgentId = f.outputs?.at(-1)?.agentId || p.commanderId;
        setLastRun(op.projectId, {
          state: 'done',
          projectId: p.id,
          featureId: f.id,
          featureKey: f.key,
          agentId: lastAgentId,
          at: nowISO(),
          simulated: false,
        });
        broadcast({
          type: 'toast',
          projectId: p.id,
          message:
            op.kind === 'feature'
              ? tr(lang, 'room.singleFeatureDoneToast', { key: f.key, how: tr(lang, 'room.doneReal') })
              : tr(lang, 'room.spawnDoneReal'),
          tone: 'ok',
        });
      }
      emitRunner(op.projectId);
      return;
    }

    const s = op.kind === 'sprint' ? sprintById(op.sprintId, p) : null;
    const tag = s ? `${s.name}: ` : '';
    const scopeFs = s ? sprintFeatures(s, p) : [];
    const inReview = scopeFs.filter(x => x.status === 'review');
    const left = scopeFs.filter(x => ['backlog', 'ready', 'blocked'].includes(x.status));
    const review = inReview.length;

    if (!op.errors.length) {
      setLastRun(
        op.projectId,
        review
          ? null
          : {
              state: 'done',
              projectId: p.id,
              featureId: null,
              featureKey: s?.name || '',
              agentId: p.commanderId,
              at: nowISO(),
              simulated: false,
            }
      );
    }

    roomPush(op.projectId, {
      kind: 'say',
      agentId: p.commanderId,
      text:
        `${s ? tr(lang, 'room.roundEndSprint', { name: s.name }) : tr(lang, 'room.roundEndSingle')}` +
        `${review ? tr(lang, 'room.roundEndReview', { keys: inReview.map(x => x.key).join(', ') }) : ''}` +
        `${left.length ? tr(lang, 'room.roundEndLeft', { items: left.map(x => `${x.key} (${statusLabel(lang, x.status).toLowerCase()})`).join(', ') }) : ''}` +
        `${!review && !left.length ? tr(lang, 'room.roundEndClean') : ''}`,
    });

    mutateProject(op.projectId, ({ p: proj, lang: lg }) => {
      pushLog(
        proj,
        s
          ? tr(lg, review ? 'log.sprintAwaitingReview' : 'log.sprintNoneReady', { tag })
          : tr(lg, review ? 'log.simAwaitingReview' : 'log.simNoneReady'),
        'system',
        null,
        false
      );
    });

    broadcast({
      type: 'toast',
      projectId: p.id,
      message: s
        ? tag + (review ? tr(lang, 'room.roundEndReviewToast') : tr(lang, 'room.roundEndDoneToast'))
        : review
        ? tr(lang, 'room.roundEndReviewToast')
        : tr(lang, 'room.roundEndSimDoneToast'),
      tone: 'ok',
    });
    emitRunner(op.projectId);
  }

  /* ---------- public runner control API ---------- */
  async function start({ projectId, kind = 'sprint', sprintId = '', featureId = '', agentId = '' } = {}) {
    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const p = (ws.projects || []).find(x => x.id === projectId);
    if (!p) throw bad('Project not found.', 404);
    if (runners.has(p.id)) throw bad('An operation is already running on this project.', 409);

    const gaps = projectGaps(p, ws.squads, lang);
    if (gaps.length) {
      throw bad(
        tr(lang, 'ops.runGateToast', {
          name: p.name || tr(lang, 'ops.runGateDefaultName'),
          list: gaps.join(', '),
        }),
        400
      );
    }

    const version = getClaudeVersion ? await getClaudeVersion(ws.settings?.runtime?.claudePath) : '';
    const r = getRoom(p.id);
    setLastRun(p.id, null);

    if (kind === 'spawn') {
      const f = p.features.find(x => x.id === featureId);
      const a = (ws.agents || []).find(x => x.id === agentId);
      if (!f || !a || !p.agentIds.includes(a.id) || !depsReady(f, p) || ['done', 'review', 'running'].includes(f.status)) {
        throw bad(tr(lang, 'spawn.unavailable'), 400);
      }
      const op = {
        id: crypto.randomUUID(),
        projectId: p.id,
        kind: 'spawn',
        single: true,
        sprintId: '',
        onlyId: f.id,
        label: f.key,
        phase: 'running',
        paused: false,
        roomSeq: r.seq,
        planRunId: null,
        planMsgId: null,
        plan: null,
        active: new Map(),
        failedIds: new Set(),
        errors: [],
        prevByFeature: new Map(),
        lastActivityAt: Date.now(),
        pumping: false,
        pumpAgain: false,
      };
      runners.set(p.id, op);
      mutateProject(p.id, ({ p: proj, lang: lg }) => {
        refreshBlocked(proj);
        const mf = proj.features.find(x => x.id === f.id);
        mf.route = [a.id];
        mf.briefs = [];
        mf.resumeStep = 0;
        mf.resumeSessionId = null;
        mf.status = 'ready';
        pushLog(proj, tr(lg, 'log.spawnRequested', { agent: a.name, key: mf.key }), 'agent', a.id, false);
      });
      roomPush(p.id, { kind: 'system', text: tr(lang, 'spawn.sysNote', { name: a.name, key: f.key }) });
      emitRunner(p.id);
      pump(p.id).catch(err => console.warn(`Runner spawn pump error (${p.id}): ${err?.message || err}`));
      return summarize(op);
    }

    if (kind === 'feature' || featureId) {
      const f = p.features.find(x => x.id === featureId);
      if (!f) throw bad('Feature not found.', 404);
      if (f.status === 'done') throw bad(tr(lang, 'room.featureDoneToast', { key: f.key }), 400);
      if (f.status === 'review') throw bad(tr(lang, 'review.onlyInReview'), 400);
      if (!depsReady(f, p)) throw bad(tr(lang, 'room.blockedGeneric', { key: f.key }), 400);

      const what = tr(lang, 'room.featureStarted', { key: f.key });
      const op = {
        id: crypto.randomUUID(),
        projectId: p.id,
        kind: 'feature',
        single: true,
        sprintId: sprintOf(f, p)?.id || '',
        onlyId: f.id,
        label: f.key,
        phase: 'planning',
        paused: false,
        roomSeq: r.seq,
        planRunId: null,
        planMsgId: null,
        plan: null,
        active: new Map(),
        failedIds: new Set(),
        errors: [],
        prevByFeature: new Map(),
        lastActivityAt: Date.now(),
        pumping: false,
        pumpAgain: false,
      };
      runners.set(p.id, op);
      mutateProject(p.id, ({ p: proj, lang: lg }) => {
        refreshBlocked(proj);
        pushLog(proj, tr(lg, 'log.runStartedLive', { what, version: version || 'claude' }), 'system', null, false);
      });
      roomPush(p.id, {
        kind: 'system',
        text: tr(lang, 'room.beginPlanNote', { what, count: 1, keys: f.key }),
      });
      emitRunner(p.id);
      runCommanderPlan(op, [f.id]).catch(err => onPlanCrash(op, err));
      return summarize(op);
    }

    // Sprint run
    const s = sprintById(sprintId, p) || currentSprint(p);
    if (!s) throw bad(tr(lang, 'room.needSprintToast'), 400);
    const fs = sprintFeatures(s, p);
    if (!fs.length) throw bad(tr(lang, 'room.sprintEmptyToast', { name: s.name }), 400);
    if (fs.every(f => f.status === 'done')) throw bad(tr(lang, 'room.sprintDoneToast', { name: s.name }), 400);
    const pending = fs.filter(f => ['backlog', 'ready', 'blocked'].includes(f.status));
    const review = fs.filter(f => f.status === 'review');
    if (!pending.some(f => depsReady(f, p))) {
      throw bad(
        review.length
          ? tr(lang, 'room.sprintReviewToast', { name: s.name, keys: review.map(f => f.key).join(', ') })
          : tr(lang, 'room.sprintNoPendingToast', { name: s.name }),
        400
      );
    }

    const what = tr(lang, 'room.sprintStarted', { name: s.name });
    const op = {
      id: crypto.randomUUID(),
      projectId: p.id,
      kind: 'sprint',
      single: false,
      sprintId: s.id,
      onlyId: null,
      label: s.name,
      phase: 'planning',
      paused: false,
      roomSeq: r.seq,
      planRunId: null,
      planMsgId: null,
      plan: null,
      active: new Map(),
      failedIds: new Set(),
      errors: [],
      prevByFeature: new Map(),
      lastActivityAt: Date.now(),
      pumping: false,
      pumpAgain: false,
    };
    runners.set(p.id, op);
    mutateProject(p.id, ({ p: proj, lang: lg }) => {
      refreshBlocked(proj);
      pushLog(proj, tr(lg, 'log.runStartedLive', { what, version: version || 'claude' }), 'system', null, false);
    });
    roomPush(p.id, {
      kind: 'system',
      text: tr(lang, 'room.beginPlanNote', { what, count: pending.length, keys: pending.map(f => f.key).join(', ') }),
    });
    emitRunner(p.id);
    runCommanderPlan(op, pending.map(f => f.id)).catch(err => onPlanCrash(op, err));
    return summarize(op);
  }

  async function approvePlan(projectId) {
    const op = runners.get(projectId);
    if (!op || op.phase !== 'awaiting' || !op.plan) throw bad('No pending execution plan to approve.', 409);

    roomPush(projectId, { kind: 'say', human: true, text: tr(normalizeLang(readWs().ws.settings?.lang), 'room.approvedSay') });
    const r = getRoom(projectId);
    const card = op.planMsgId ? r.byId.get(op.planMsgId) : null;
    if (card) {
      card.status = 'approved';
      roomUpdate(projectId, card);
    }

    mutateProject(projectId, ({ p: proj, lang: lg }) => {
      let count = 0;
      for (const it of op.plan) {
        const f = proj.features.find(x => x.id === it.featureId);
        if (!f || !it.route.length || ['done', 'review', 'running'].includes(f.status)) continue;
        assignPlannedRoute(f, it.route, it.briefs, proj);
        count++;
      }
      pushLog(proj, tr(lg, 'log.planApproved', { count }), 'plan', proj.commanderId || null, false);
    });

    op.phase = 'running';
    op.lastActivityAt = Date.now();
    emitRunner(projectId);
    await pump(projectId);
    return summarize(runners.get(projectId));
  }

  async function setPaused(projectId, nextPaused = null) {
    const op = runners.get(projectId);
    if (!op) throw bad('No active run for this project.', 404);
    if (op.phase !== 'running') throw bad('Run can only be paused during execution.', 409);

    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    op.paused = typeof nextPaused === 'boolean' ? nextPaused : !op.paused;

    mutateProject(projectId, ({ p: proj, lang: lg }) => {
      pushLog(proj, tr(lg, op.paused ? 'log.runPaused' : 'log.runResumed'), 'system', null, false);
    });
    roomPush(projectId, {
      kind: 'system',
      text: op.paused
        ? op.active.size > 0
          ? tr(lang, 'room.pauseInFlightNote')
          : tr(lang, 'room.pausedNote')
        : tr(lang, 'room.resumedNote'),
    });
    syncActiveTyping(op, lang);
    emitRunner(projectId);
    if (!op.paused) await pump(projectId);
    return summarize(runners.get(projectId));
  }

  function stop(projectId) {
    const op = runners.get(projectId);
    if (!op) return { ok: true, stopped: false };
    runners.delete(projectId);
    setLastRun(projectId, null);

    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const planning = ['planning', 'awaiting'].includes(op.phase);
    const activeSteps = [...op.active.values()];
    op.active.clear();

    if (op.planRunId) cancelChildRun(op.planRunId);
    for (const s of activeSteps) if (s.runId) cancelChildRun(s.runId);

    const r = getRoom(projectId);
    if (planning && op.planMsgId && r.byId.has(op.planMsgId)) {
      const card = r.byId.get(op.planMsgId);
      card.status = 'cancelled';
      roomUpdate(projectId, card);
    }
    for (const m of r.byId.values()) {
      if (m.kind === 'call' && m.status === 'open') {
        m.status = 'cancelled';
        roomUpdate(projectId, m);
      }
    }
    roomTyping(projectId, null);

    const stoppedKeys = activeSteps.map(s => s.featureKey);
    mutateProject(projectId, ({ p: proj, lang: lg }) => {
      const stepByFid = new Map(activeSteps.map(s => [s.featureId, s]));
      for (const f of proj.features || []) {
        if (f.status === 'running') {
          const s = stepByFid.get(f.id);
          f.resumeStep = s ? s.step : f.step || 0;
          f.status = 'ready';
          f.currentAgentId = null;
          f.step = 0;
        }
      }
      pushLog(proj, tr(lg, planning ? 'log.planCancelled' : 'log.runStopped'), 'system', null, false);
    });

    roomPush(projectId, {
      kind: 'system',
      ops: 'stop',
      text: planning
        ? tr(lang, 'room.planCancelledSys')
        : tr(lang, 'room.stoppedSys', {
            extra: stoppedKeys.length ? tr(lang, 'room.stoppedFeature', { key: stoppedKeys.join(', ') }) : '',
          }),
      tone: 'warn',
    });
    emitRunner(projectId);
    pumpAll().catch(err => console.warn(`Runner stop pumpAll error: ${err?.message || err}`));
    return { ok: true, stopped: true };
  }

  /* ---------- human review: approve (merge worktree — Decision 1A) & rework ---------- */
  function hasRealDeliverable(f) {
    const outputs = f?.outputs || [];
    if (!outputs.length) return false;
    const pass = outputs.slice(-Math.max(1, (f.route || []).length));
    return pass.some(o => o.simulated === false && !o.error);
  }

  function latestSessionFor(f, agentId) {
    return (
      [...(f?.outputs || [])]
        .reverse()
        .find(o => o.agentId === agentId && !o.simulated && !o.error && o.sessionId)?.sessionId || null
    );
  }

  async function reviewFeature(projectId, featureId, { approve, notes = '', step = 0, keepContext = true, useResume = true } = {}) {
    const { ws } = readWs();
    const lang = normalizeLang(ws.settings?.lang);
    const p = (ws.projects || []).find(x => x.id === projectId);
    if (!p) throw bad('Project not found.', 404);
    const f = p.features.find(x => x.id === featureId);
    if (!f) throw bad('Feature not found.', 404);
    if (f.status !== 'review') throw bad(tr(lang, 'review.onlyInReview'), 409);

    if (approve) {
      const merge = await mergeFeatureWorktree({ projectsDir, folder: p.folder, feature: f });
      if (!merge.ok && merge.conflict) {
        const filesText = merge.files?.length ? merge.files.join(', ') : merge.branch;
        const { p: updatedP, prevRev, saved } = mutateProject(projectId, ({ p: proj }) => {
          const mf = proj.features.find(x => x.id === featureId);
          if (mf) {
            mf.mergeConflict = {
              branch: merge.branch,
              baseBranch: merge.baseBranch || 'main',
              files: merge.files || [],
              error: merge.error || 'Merge conflict.',
            };
          }
        });
        roomPush(projectId, {
          kind: 'system',
          tone: 'error',
          text: tr(lang, 'room.mergeConflictSys', {
            key: f.key,
            files: filesText,
            branch: merge.branch,
          }),
        });
        const conflictObj = {
          branch: merge.branch,
          baseBranch: merge.baseBranch || 'main',
          files: merge.files || [],
          error: merge.error || 'Merge conflict.',
        };
        return {
          ok: false,
          conflict: true,
          ...conflictObj,
          mergeConflict: conflictObj,
          prevRev,
          rev: saved.rev,
          savedAt: saved.savedAt,
          project: updatedP,
          feature: updatedP.features.find(x => x.id === featureId) || null,
        };
      }
      if (!merge.ok) {
        const errMsg = merge.error || 'Could not merge feature worktree.';
        roomPush(projectId, {
          kind: 'system',
          tone: 'error',
          text: `${f.key}: ${errMsg}`,
        });
        throw bad(errMsg, 409);
      }

      const real = hasRealDeliverable(f);
      const { p: updatedP, prevRev, saved } = mutateProject(projectId, ({ p: proj, lang: lg }) => {
        const mf = proj.features.find(x => x.id === featureId);
        if (!mf) return;
        mf.status = 'done';
        mf.step = 0;
        mf.currentAgentId = null;
        mf.reworkNotes = '';
        mf.resumeStep = 0;
        mf.resumeSessionId = null;
        mf.branch = '';
        mf.mergeConflict = null;
        refreshBlocked(proj);
        pushLog(
          proj,
          merge.merged && merge.commit
            ? tr(lg, 'log.featureApprovedMerged', { key: mf.key, commit: merge.commit })
            : tr(lg, 'log.featureApproved', { key: mf.key }),
          'review',
          null,
          !real
        );
      });

      const lastAgentId = f.outputs?.at(-1)?.agentId || p.commanderId;
      if (!runners.has(projectId)) {
        setLastRun(projectId, {
          state: 'done',
          projectId,
          featureId: f.id,
          featureKey: f.key,
          agentId: lastAgentId,
          at: nowISO(),
          simulated: !real,
        });
        emitRunner(projectId);
      } else {
        // Unblocked dependent features can join an active sprint run immediately.
        await pump(projectId);
      }
      return {
        ok: true,
        merged: !!merge.merged,
        commit: merge.commit || null,
        prevRev,
        rev: saved.rev,
        savedAt: saved.savedAt,
        project: updatedP,
        feature: updatedP.features.find(x => x.id === featureId) || null,
      };
    }

    // Rework (keeps `f.branch` so the agent resumes directly in the feature's worktree).
    const real = hasRealDeliverable(f);
    const { p: updatedP, prevRev, saved } = mutateProject(projectId, ({ p: proj, lang: lg }) => {
      const mf = proj.features.find(x => x.id === featureId);
      if (!mf) return;
      const maxStep = Math.max(0, (mf.route || []).length - 1);
      const targetStep = Number.isInteger(step) && step >= 0 && step <= maxStep ? step : 0;
      const cleanNotes = String(notes || '').trim().slice(0, 4000);
      mf.status = 'ready';
      mf.step = targetStep;
      mf.resumeStep = targetStep;
      mf.currentAgentId = null;
      mf.reworkNotes = cleanNotes;
      mf.mergeConflict = null;
      if (keepContext === false) {
        mf.context = '';
        mf.runStart = (mf.outputs || []).length;
      }
      const stepAgentId = mf.route?.[targetStep];
      mf.resumeSessionId = useResume && stepAgentId ? latestSessionFor(mf, stepAgentId) : null;
      refreshBlocked(proj);
      const noteSuffix = cleanNotes ? ` — ${cleanNotes.slice(0, 140)}` : '';
      pushLog(proj, tr(lg, 'log.featureRework', { key: mf.key, notes: noteSuffix }), 'review', null, !real);
    });

    const op = runners.get(projectId);
    if (op) {
      op.failedIds.delete(featureId);
      await pump(projectId);
    } else {
      setLastRun(projectId, null);
      emitRunner(projectId);
    }
    return {
      ok: true,
      prevRev,
      rev: saved.rev,
      savedAt: saved.savedAt,
      project: updatedP,
      feature: updatedP.features.find(x => x.id === featureId) || null,
    };
  }

  /* ---------- SSE endpoint & shutdown ---------- */
  function attachClient(req, res) {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    res.write(`data: ${JSON.stringify({ type: 'snapshot', ...snapshot() })}\n\n`);
    subscribers.add(res);
    const ping = setInterval(() => {
      try { res.write(': ping\n\n'); } catch {}
    }, 20000);
    ping.unref?.();
    req.on('close', () => {
      clearInterval(ping);
      subscribers.delete(res);
    });
  }

  function shutdown() {
    shuttingDown = true;
    const store = getStore();
    if (store && runners.size) {
      try {
        const info = store.readWorkspace(true);
        if (info.exists && info.workspace) {
          let dirty = false;
          for (const op of runners.values()) {
            const p = (info.workspace.projects || []).find(x => x.id === op.projectId);
            if (!p) continue;
            for (const f of p.features || []) {
              if (f.status === 'running') {
                const s = op.active.get(f.id);
                f.resumeStep = s ? s.step : f.step || 0;
                f.status = 'ready';
                f.currentAgentId = null;
                f.step = 0;
                dirty = true;
              }
            }
          }
          if (dirty) store.syncWorkspace(info.workspace, info.rev, { force: true, snapshot: false });
        }
      } catch {}
    }
    runners.clear();
    for (const r of rooms.values()) {
      for (const t of r.deltaTimers.values()) clearTimeout(t);
      r.deltaTimers.clear();
    }
    for (const res of subscribers) {
      try { res.end(); } catch {}
    }
    subscribers.clear();
  }

  return {
    start,
    approvePlan,
    setPaused,
    stop,
    reviewFeature,
    removeFeatureWorktree: ({ folder, feature }) => removeFeatureWorktree({ projectsDir, folder, feature }),
    pumpAll,
    snapshot,
    get: projectId => summarize(runners.get(projectId)),
    hasActive: () => runners.size > 0,
    managedRunIds,
    mergeIncomingWorkspace,
    noteExternalRoomSave,
    clearLastRun: projectId => { setLastRun(projectId, null); emitRunner(projectId); },
    attachClient,
    shutdown,
  };
}

module.exports = { createRunnerManager };
