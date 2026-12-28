// Unit tests for src/app/ (bundled via scripts/build.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { bundleApp } from '../scripts/build.mjs';
import { buildSoulsScript, checkAgentSouls, checkAvatars, checkOpCategories, checkRequiredRoles, loadCatalog, loadPortraitKeys, loadSouls, parseAgentFile, parseRoleFile, parseSoulFile } from '../scripts/catalog.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_BUNDLE = await bundleApp();
const EMBEDDED_PORTRAITS = (() => {
  const ctx = { PORTRAITS: {}, AVATARS: [] };
  vm.runInNewContext(readFileSync(path.join(ROOT, 'src/avatars.js'), 'utf8'), ctx, { filename: 'src/avatars.js' });
  return ctx.PORTRAITS;
})();

function makeElement(tag = 'div', id = '') {
  const classes = new Set();
  const attrs = new Map();
  const children = [];
  let html = '';
  let text = '';
  return {
    tagName: tag.toUpperCase(),
    id,
    hidden: false,
    inert: false,
    disabled: false,
    value: '',
    scrollTop: 0,
    offsetWidth: 100,
    offsetParent: {},
    dataset: {},
    style: { setProperty() {} },
    children,
    get lastElementChild() { return children.at(-1) || null; },
    get innerHTML() { return html; },
    set innerHTML(v) { html = String(v ?? ''); text = html.replace(/<[^>]*>/g, ''); children.length = 0; },
    get textContent() { return text; },
    set textContent(v) { text = String(v ?? ''); html = text; children.length = 0; },
    classList: {
      add: (...cs) => cs.forEach(c => c && classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle(c, force) {
        const on = force === undefined ? !classes.has(c) : !!force;
        if (on) classes.add(c); else classes.delete(c);
        return on;
      },
      contains: c => classes.has(c),
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    append(...nodes) { children.push(...nodes); },
    insertAdjacentHTML() {},
    remove() {},
    click() {},
    focus() {},
    scrollIntoView() {},
    matches: () => false,
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    dispatchEvent: () => true,
  };
}

function loadApp({ immediateTimers = false, bridgeToken = '', fetchImpl = null } = {}) {
  const byId = new Map();
  for (const id of [
    'workspace', 'mapViewport', 'cityCanvas', 'mapNodes', 'homeView', 'projectsView', 'squadsView',
    'modeIndicator', 'demoBanner', 'leftHud', 'opsChat', 'rightHud', 'zoomValue', 'storageState',
    'transmissionStrip', 'operationProgress', 'restoreHud', 'sqPopRoot', 'modalRoot', 'toastRoot', 'importInput',
  ]) {
    byId.set(id, makeElement('div', id));
  }
  const demoBannerText = makeElement('span');
  byId.get('demoBanner').querySelector = sel => (sel === '.demo-banner-text' ? demoBannerText : null);

  const downloads = [];
  const storage = new Map();
  const body = makeElement('body');
  const origAppend = body.append.bind(body);
  body.append = (...nodes) => {
    for (const n of nodes) {
      if (n?.tagName === 'A' && n.download) downloads.push({ name: n.download, href: n.href });
    }
    origAppend(...nodes);
  };

  let blobSeq = 0;
  const document = {
    hidden: false,
    body,
    documentElement: makeElement('html'),
    activeElement: body,
    createElement: tag => makeElement(tag),
    getElementById: id => byId.get(id) || null,
    querySelector: sel => {
      if (sel === 'meta[name="squad-bridge-token"]' && bridgeToken) return { content: bridgeToken };
      return sel.startsWith('#') && !/[\s.[\]:]/.test(sel.slice(1)) ? byId.get(sel.slice(1)) || null : null;
    },
    querySelectorAll: () => [],
    addEventListener() {},
  };

  const SQ3 = Math.sqrt(3);
  const GRID = 10;
  const hexDistance = (q1, r1, q2 = 0, r2 = 0) => (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;
  const MapNetwork = {
    GRID,
    hexDistance,
    inGrid: h => h && Number.isInteger(h.q) && Number.isInteger(h.r) && hexDistance(h.q, h.r) <= GRID,
    hexKey: h => h.q + ',' + h.r,
    hexToWorld: (q, r) => ({ x: SQ3 * (q + r / 2), z: 1.5 * r }),
    officeSlots: () => [
      { id: 'CMD-1', room: 'CMD' }, { id: 'CMD-2', room: 'CMD' },
      { id: 'REC-1', room: 'REC' }, { id: 'REC-2', room: 'REC' },
      { id: 'A-01', room: 'A' }, { id: 'A-02', room: 'A' }, { id: 'A-03', room: 'A' }, { id: 'A-04', room: 'A' },
      { id: 'B-01', room: 'B' }, { id: 'B-02', room: 'B' },
    ],
    officeRooms: () => [
      { code: 'CMD', name: 'Sala de Comando' },
      { code: 'REC', name: 'Reconhecimento' },
      { code: 'A', name: 'Open Space A' },
      { code: 'B', name: 'Open Space B' },
    ],
    officeOps: { live: () => '', settled: () => true },
    set(d) { this.lastSet = d; }, setMode() {}, setInset() {}, ops() {}, home() {}, zoom() {}, rotate() {}, focus() {}, panBy(dx, dy) { (this.pans ||= []).push([dx, dy]); }, onFollowEnd(fn) { this.followEnd = fn; },
    isMoving: () => null, cancelMove() {}, onPosition() {}, onCreateAt() {}, onEmptyClick() {}, onRoomClick() {},
  };

  const sandbox = {
    console, Date, Math, JSON, Number, String, Boolean, Array, Object, Set, Map, RegExp, Error, Promise,
    DataView, ArrayBuffer, Uint8Array, TextEncoder, TextDecoder, Blob, FormData, ReadableStream, URLSearchParams,
    crypto: globalThis.crypto,
    CSS: { escape: s => String(s) },
    URL: { createObjectURL: () => `blob:test/${++blobSeq}`, revokeObjectURL() {} },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k),
      clear: () => storage.clear(),
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout: immediateTimers ? fn => { fn(); return 1; } : () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    addEventListener() {},
    innerWidth: 1600,
    innerHeight: 900,
    fetch: fetchImpl || (async () => ({ ok: false, status: 503, json: async () => ({}) })),
    PORTRAITS: { commander: 'data:image/jpeg;base64,AA==', ...EMBEDDED_PORTRAITS },
    AVATARS: [],
    MapNetwork,
    document,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  for (const rel of ['src/conventions.js', 'src/souls.js']) {
    const code = rel === 'src/souls.js' ? buildSoulsScript(ROOT) : readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  vm.runInContext(APP_BUNDLE, ctx, { filename: 'src/app/main.js (bundled)' });
  vm.runInContext(
    `globalThis.__exports = {
      RELOAD_REPLAY_TAIL,
      attentionItems,
      cameraKey,
      attentionCount,
      homeAttentionHTML,
      ROLES,
      ROLES_PT,
      AGENT_PRESETS,
      OP_CATEGORIES,
      PRESETS_PT,
      SETUP_FEATURE,
      SETUP_FEATURE_PT,
      CONVENTIONS_BY_LANG,
      SOULS_BY_LANG,
      genericHellos,
      CLAUDE_MODELS,
      TEMPLATE_AVATARS,
      RUN_STATES,
      STREAM_SILENCE_MS,
      PORTRAITS,
      roleText,
      roleDescription,
      rolePrompt,
      presetByName,
      presetText,
      presetPrompt,
      presetDefaults,
      createPresetAgent,
      defaultSoul,
      defaultConventions,
      setupFeature,
      seedWorkspace,
      createOperation,
      createFeature,
      openAgentEditor,
      claudeModelGroups: typeof claudeModelGroups === 'function' ? claudeModelGroups : null,
      setClaudeModels: typeof setClaudeModels === 'function' ? setClaudeModels : null,
      modelInfo,
      modelLabel,
      modelHint,
      modelEffortSupport,
      modelFieldHTML,
      normalizeWorkspace,
      normalizeRuntime,
      projectExportFiles,
      exportProject,
      approveFeature,
      openReworkModal,
      launchNext,
      advanceRoute,
      applyPlan,
      buildStepPrompt,
      renderIndicator,
      t,
      lang,
      setLang,
      applyShellI18n,
      docOwner,
      chatFamily,
      docWriteChanges,
      applyDocWrite,
      silenceThresholdMs,
      silentDurationMs,
      isStreamSilent,
      setLastRun,
      orphanOf,
      setOrphanRun,
      checkStreamSilence,
      stopSilenceWatch,
      consoleState,
      consoleHTML,
      handleRunEvent,
      hydrateOrphanRuns,
      newConsole,
      streamRun,
      runStateOf,
      agentRunState,
      crewStatus,
      officeOps,
      roomStatus,
      liveStep,
      startRun,
      stopRun,
      reattachRun,
      cancelOrphanedRun,
      probeOrphanBeforeStart,
      homeRunHTML,
      activeFeature,
      activeFeatures,
      activeAgents,
      runnerOf,
      lastRunOf,
      serverRunnerMode,
      applyRunnerEvent,
      applyServerRoomEvent,
      stopRunnerStream,
      adoptServerProject,
      diskSync,
      diskFlush,
      save,
      render,
      getState: () => state,
      getUi: () => ui,
      getRunner: () => runner,
      setRunnerState: r => { runner = r; },
    };`,
    ctx,
  );

  return {
    ...sandbox.__exports,
    map: MapNetwork,
    downloads,
    getElement: id => byId.get(id) || null,
    registerElement: id => {
      if (!byId.has(id)) byId.set(id, makeElement('textarea', id));
      return byId.get(id);
    },
    toasts: () => byId.get('toastRoot').children.map(el => el.innerHTML.replace(/<[^>]*>/g, '')),
  };
}

test('exportProject toast reports the exact number of exported slash commands in en and pt-BR', () => {
  const app = loadApp();
  const project = app.getState().projects[0];
  const cmdFilesEn = app.projectExportFiles(project).filter(f => f.name.startsWith('.claude/commands/'));
  assert.equal(cmdFilesEn.length, 3);
  assert.deepEqual(
    Array.from(cmdFilesEn, f => f.name).sort(),
    ['.claude/commands/plan-operation.md', '.claude/commands/run-feature.md', '.claude/commands/run-sprint.md'],
  );

  app.exportProject(project.id);
  assert.equal(app.downloads.length, 1);
  let messages = app.toasts();
  assert.equal(messages.length, 1);
  assert.match(messages[0], /\b3 commands\b/);
  assert.doesNotMatch(messages[0], /\b2 commands\b/);

  app.setLang('pt-BR');
  const cmdFilesPt = app.projectExportFiles(project).filter(f => f.name.startsWith('.claude/commands/'));
  assert.equal(cmdFilesPt.length, 3);
  assert.deepEqual(
    Array.from(cmdFilesPt, f => f.name).sort(),
    ['.claude/commands/plan-operation.md', '.claude/commands/run-feature.md', '.claude/commands/run-sprint.md'],
  );
  assert.match(cmdFilesPt.find(f => f.name.endsWith('plan-operation.md')).data, /plano de distribuição/);
  app.exportProject(project.id);
  messages = app.toasts();
  assert.match(messages.at(-1), /\b3 comandos\b/);
  assert.doesNotMatch(messages.at(-1), /\b2 comandos\b/);
});

test('offline CLAUDE_MODELS fallback uses timeless aliases without hardcoded version pins', () => {
  const app = loadApp();
  const ids = app.CLAUDE_MODELS.flatMap(([, items]) => items.map(([id]) => id));
  for (const alias of ['inherit', 'fable', 'opus', 'sonnet', 'haiku', 'best', 'opusplan', 'opus[1m]', 'sonnet[1m]']) {
    assert.ok(ids.includes(alias), `fallback CLAUDE_MODELS should include alias "${alias}"`);
  }
  const pinned = ids.filter(id => id.startsWith('claude-'));
  assert.equal(pinned.length, 0, `offline fallback should not hardcode pinned versions, found: ${pinned.join(', ')}`);
});

test('normalizeWorkspace and normalizeRuntime preserve fable and v5 model IDs verbatim', () => {
  const app = loadApp();
  const snap = JSON.parse(JSON.stringify(app.getState()));
  snap.agents[0].model = 'fable';
  snap.agents[1].model = 'claude-opus-5-5';
  snap.agents[2].model = 'claude-fable-5-2';
  snap.agents[3].model = 'claude-sonnet-5-5';
  snap.agents[4].model = 'claude-haiku-5-5';
  snap.settings.runtime.model = 'claude-fable-5-1';

  const normalized = app.normalizeWorkspace(snap);
  assert.equal(normalized.agents[0].model, 'fable');
  assert.equal(normalized.agents[1].model, 'claude-opus-5-5');
  assert.equal(normalized.agents[2].model, 'claude-fable-5-2');
  assert.equal(normalized.agents[3].model, 'claude-sonnet-5-5');
  assert.equal(normalized.agents[4].model, 'claude-haiku-5-5');
  assert.equal(normalized.settings.runtime.model, 'claude-fable-5-1');
});

test('setClaudeModels updates model catalog, labels, hints, and effort support from live account models', () => {
  const app = loadApp();
  assert.equal(typeof app.setClaudeModels, 'function', 'setClaudeModels helper should exist');
  assert.equal(typeof app.claudeModelGroups, 'function', 'claudeModelGroups helper should exist');

  app.setClaudeModels([
    { value: 'default', resolvedModel: 'claude-opus-5-5', displayName: 'Default (recommended)', description: 'Opus 5.5', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
    { value: 'opus', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'For complex work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
    { value: 'fable', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', description: 'For your toughest challenges', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
    { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5', description: 'Fastest for quick answers', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
    { value: 'claude-haiku-4-5-20251001', resolvedModel: 'claude-haiku-4-5-20251001', displayName: 'Haiku 4.5', description: 'Fastest for quick answers' },
  ], { email: 'dev@example.com', subscriptionType: 'Claude Pro' });

  const fable = app.modelInfo('fable');
  assert.ok(fable, 'fable should be in live catalog');
  assert.match(fable.label, /Fable 5\.2/i);
  assert.equal(app.modelEffortSupport('haiku'), true, 'Haiku 5.5 from live account supports effort');
  assert.equal(app.modelEffortSupport('claude-haiku-4-5-20251001'), false, 'Haiku 4.5 without supportsEffort does not support effort');

  const html = app.modelFieldHTML({ model: 'fable' });
  assert.match(html, /Fable 5\.2/);
  assert.match(html, /claude-fable-5-2/);
});

test('approveFeature omits "demonstracao" and marks review log simulated:false for real deliverables', () => {
  const app = loadApp();
  const project = app.getState().projects[0];
  const f = project.features[0];
  f.status = 'review';
  f.outputs = [{ agentId: project.agentIds[0], at: new Date().toISOString(), text: 'Implemented.', simulated: false, error: false }];

  app.approveFeature(f.id, true);
  assert.equal(f.status, 'done');
  const lastLog = project.logs.at(-1);
  assert.equal(lastLog.type, 'review');
  assert.equal(lastLog.simulated, false);
  const msg = app.toasts().at(-1);
  assert.equal(msg, 'Delivery approved. Dependencies unlocked.');
  assert.doesNotMatch(msg, /demo|demonstracao/i);
});

test('approveFeature keeps demo toast and simulated:true log when outputs are only simulated or failed', () => {
  const app = loadApp();
  const project = app.getState().projects[0];
  const f = project.features[0];
  f.status = 'review';
  f.outputs = [
    { agentId: project.agentIds[0], at: new Date().toISOString(), text: 'Demo', simulated: true, error: false },
    { agentId: project.agentIds[0], at: new Date().toISOString(), text: '[FAILED]', simulated: false, error: true },
  ];

  app.approveFeature(f.id, true);
  assert.equal(f.status, 'done');
  assert.equal(project.logs.at(-1).simulated, true);
  assert.equal(app.toasts().at(-1), 'Demo delivery approved. Dependencies unlocked.');
});

test('approveFeature rework on real deliverable logs simulated:false', () => {
  const app = loadApp();
  const project = app.getState().projects[0];
  const f = project.features[0];
  f.status = 'review';
  f.outputs = [{ agentId: project.agentIds[0], at: new Date().toISOString(), text: 'Implemented.', simulated: false, error: false }];

  app.approveFeature(f.id, false, { notes: 'Fix error handling', step: 1, useResume: true });
  assert.equal(f.status, 'ready');
  assert.equal(project.logs.at(-1).simulated, false);
  assert.equal(app.toasts().at(-1), 'Feature returned for adjustments.');
});

test('approveFeature treats an earlier live run followed by a demo pass as simulated', () => {
  const app = loadApp();
  const project = app.getState().projects[0];
  const f = project.features[0];
  f.status = 'review';
  f.route = [project.agentIds[0], project.agentIds[1]];
  f.outputs = [
    { agentId: project.agentIds[0], at: new Date().toISOString(), text: 'Earlier live', simulated: false, error: false },
    { agentId: project.agentIds[1], at: new Date().toISOString(), text: 'Earlier live 2', simulated: false, error: false },
    { agentId: project.agentIds[0], at: new Date().toISOString(), text: 'Later demo 1', simulated: true, error: false },
    { agentId: project.agentIds[1], at: new Date().toISOString(), text: 'Later demo 2', simulated: true, error: false },
  ];

  app.approveFeature(f.id, true);
  assert.equal(f.status, 'done');
  assert.equal(project.logs.at(-1).simulated, true);
  assert.equal(app.toasts().at(-1), 'Demo delivery approved. Dependencies unlocked.');
});

test('docWriteChanges enforces docOwner(f, c) === chatFamily(meta.agent) in group meetups', () => {
  const app = loadApp();
  const state = app.getState();
  const cmd = state.agents.find(a => a.role === 'commander');
  const po = state.agents.find(a => a.role === 'po');
  const arch = state.agents.find(a => a.role === 'architect');
  assert.ok(cmd && po && arch);

  // Register the doc field DOM inputs expected by docWriteChanges.
  const fieldIds = {
    briefing: 'docBriefing',
    vision: 'docVision',
    scopeIn: 'docScopeIn',
    scopeOut: 'docScopeOut',
    glossary: 'docGlossary',
    architecture: 'docArchitecture',
  };
  for (const id of Object.values(fieldIds)) app.registerElement(id);

  const def = {
    adrs: true,
    fields: [
      { field: 'briefing', id: fieldIds.briefing, owner: 'commander' },
      { field: 'vision', id: fieldIds.vision, owner: 'prd' },
      { field: 'scopeIn', id: fieldIds.scopeIn, owner: 'prd', list: true },
      { field: 'architecture', id: fieldIds.architecture, owner: 'adr' },
    ],
  };
  const payload = {
    briefing: 'Updated briefing',
    vision: 'Updated vision',
    scopeIn: ['Item A'],
    architecture: 'Updated arch',
    adrs: [{ title: 'ADR-1', content: 'Context' }],
  };

  // Full meetup: PO can write only prd fields (vision, scopeIn), not commander or adr fields/ADRs.
  const fullGroup = { group: [cmd.id, po.id, arch.id], agentId: cmd.id, guests: new Set() };
  const poChanges = [...app.docWriteChanges(fullGroup, def, payload, { agent: po }).map(x => x.field)];
  assert.deepEqual(poChanges, ['vision', 'scopeIn']);

  // Architect can write only adr fields and ADRs.
  const archChanges = [...app.docWriteChanges(fullGroup, def, payload, { agent: arch }).map(x => x.field)];
  assert.deepEqual(archChanges, ['architecture', 'adrs']);

  // Meetup without architect: commander inherits adr ownership in addition to briefing.
  const noArchGroup = { group: [cmd.id, po.id], agentId: cmd.id, guests: new Set() };
  const cmdChanges = [...app.docWriteChanges(noArchGroup, def, payload, { agent: cmd }).map(x => x.field)];
  assert.deepEqual(cmdChanges, ['briefing', 'architecture', 'adrs']);

  // Single-agent co-writing (no group): agent can write any field in the doc.
  const singleChat = { group: null, agentId: po.id, guests: new Set() };
  const singleChanges = [...app.docWriteChanges(singleChat, def, payload, { agent: po }).map(x => x.field)];
  assert.deepEqual(singleChanges, ['briefing', 'vision', 'scopeIn', 'architecture', 'adrs']);
});

test('applyDocWrite drops non-owner writes, notifies chat, and blocks meetup guests', async () => {
  const app = loadApp({ immediateTimers: true });
  const state = app.getState();
  const ui = app.getUi();
  const cmd = state.agents.find(a => a.role === 'commander');
  const po = state.agents.find(a => a.role === 'po');
  const arch = state.agents.find(a => a.role === 'architect');
  const dev = state.agents.find(a => a.role === 'backend');
  assert.ok(cmd && po && arch && dev);

  const docBriefing = app.registerElement('docBriefing');
  const docVision = app.registerElement('docVision');
  docBriefing.value = 'Original briefing';
  docVision.value = '';

  const c = {
    kind: 'doc',
    doc: 'kickoff',
    group: [cmd.id, po.id, arch.id],
    agentId: cmd.id,
    guests: new Set([dev.id]),
    seq: 0,
    messages: [],
  };
  ui.modal = 'teams';
  ui.docChat = c;

  // PO attempts to overwrite commander's briefing alongside PO's own vision field.
  await app.applyDocWrite(
    'Updated.\n```json\n{"briefing":"Hijacked briefing","vision":"Validated vision"}\n```',
    0.01,
    { agent: po },
  );
  assert.equal(docBriefing.value, 'Original briefing');
  assert.equal(docVision.value, 'Validated vision');
  const notice = c.messages.find(m => m.role === 'system');
  assert.ok(notice, 'should post system feedback for rejected non-owner write');
  assert.match(notice.text, /Briefing \(Commander\)/);

  // Switching to pt-BR localizes the non-owner rejection feedback as well.
  app.setLang('pt-BR');
  const msgCountBeforePt = c.messages.length;
  await app.applyDocWrite(
    'Updated.\n```json\n{"briefing":"Another briefing"}\n```',
    0.01,
    { agent: po },
  );
  const ptNotice = c.messages.slice(msgCountBeforePt).find(m => m.role === 'system');
  assert.ok(ptNotice, 'should post pt-BR system feedback for rejected non-owner write');
  assert.match(ptNotice.text, /Briefing \(Comandante\)/);
  app.setLang('en');

  // Guest in the same meetup cannot write any field.
  const msgCountBeforeGuest = c.messages.length;
  await app.applyDocWrite(
    'Opinion.\n```json\n{"vision":"Guest overwrite"}\n```',
    0,
    { agent: dev },
  );
  assert.equal(docVision.value, 'Validated vision');
  assert.equal(c.messages.slice(msgCountBeforeGuest).some(m => m.role === 'system'), false);
});

test('built index.html uses LF line endings and escapes </script inside inline script', () => {
  const html = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(html.includes('\r\n'), false, 'index.html should use LF line endings');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.equal(scriptMatches.length, 1, 'built index.html should contain one inline <script> block');
  assert.equal(/<\/script/i.test(scriptMatches[0][1]), false, 'inline script body must not contain raw </script');
});

test('approveFeature rework preserves context, stores notes/step/--resume session, and survives normalization', () => {
  const app = loadApp();
  const state = app.getState();
  const project = state.projects[0];
  const f = project.features[0];
  f.route = [project.agentIds[0], project.agentIds[1]];
  f.context = 'Initial handoff context';
  f.status = 'review';
  f.outputs = [
    { agentId: project.agentIds[0], at: new Date().toISOString(), text: 'Step 1', simulated: false, error: false, sessionId: 'sess-step-1' },
    { agentId: project.agentIds[1], at: new Date().toISOString(), text: 'Step 2', simulated: false, error: false, sessionId: 'sess-step-2' },
  ];

  app.approveFeature(f.id, false, { notes: 'Adjust validation', step: 1, keepContext: true, useResume: true });
  assert.equal(f.status, 'ready');
  assert.equal(f.context, 'Initial handoff context');
  assert.equal(f.reworkNotes, 'Adjust validation');
  assert.equal(f.resumeStep, 1);
  assert.equal(f.resumeSessionId, 'sess-step-2');

  const normalized = app.normalizeWorkspace(JSON.parse(JSON.stringify(state)));
  const nf = normalized.projects[0].features[0];
  assert.equal(nf.reworkNotes, 'Adjust validation');
  assert.equal(nf.resumeStep, 1);
  assert.equal(nf.resumeSessionId, 'sess-step-2');
});

test('rework launches from resumeStep with prompt context, clears notes on review, and resets stale resume on replan', () => {
  const app = loadApp();
  const state = app.getState();
  const ui = app.getUi();
  const project = state.projects[0];
  const f = project.features[0];
  const a0 = state.agents.find(a => a.id === project.agentIds[0]);
  const a1 = state.agents.find(a => a.id === project.agentIds[1]);
  const a2 = state.agents.find(a => a.id === project.agentIds[2]);
  f.route = [a0.id, a1.id];
  f.context = 'Initial handoff context';
  f.runStart = 0;
  f.status = 'review';
  f.outputs = [
    { agentId: a0.id, at: new Date().toISOString(), text: 'Step 1 output', simulated: false, error: false, sessionId: 'sess-1' },
    { agentId: a1.id, at: new Date().toISOString(), text: 'Step 2 output', simulated: false, error: false, sessionId: 'sess-2' },
  ];

  // Replan with the exact same route preserves resumeStep and resumeSessionId; a changed route clears them.
  app.approveFeature(f.id, false, { notes: 'Fix edge case', step: 1, keepContext: true, useResume: true });
  ui.opsPlan = { plan: [{ featureId: f.id, route: [a0.id, a1.id], missing: [] }], scope: null };
  app.applyPlan(false);
  assert.equal(f.resumeStep, 1);
  assert.equal(f.resumeSessionId, 'sess-2');

  ui.opsPlan = { plan: [{ featureId: f.id, route: [a0.id, a2.id], missing: [] }], scope: null };
  app.applyPlan(false);
  assert.equal(f.resumeStep, 0);
  assert.equal(f.resumeSessionId, null);

  // Rework again at step 1 and launchNext: resumes at step 1 with context, previous outputs, and notes.
  f.route = [a0.id, a1.id];
  f.status = 'review';
  app.approveFeature(f.id, false, { notes: 'Fix edge case', step: 1, keepContext: true, useResume: true });
  app.setRunnerState({ featureId: null, paused: false, single: true, phase: 'running', kind: 'feature', label: f.key, sprintId: '', roomSeq: 0 });
  app.launchNext(f.id);
  assert.equal(f.status, 'running');
  assert.equal(f.step, 1);
  assert.equal(f.currentAgentId, a1.id);
  assert.equal(f.runStart, 0);

  const prompt = app.buildStepPrompt(f, a1, project);
  assert.match(prompt, /Operator-requested adjustments[\s\S]*Fix edge case/);
  assert.match(prompt, /Initial handoff context/);
  assert.match(prompt, /Step 1 output/);

  // Completing the route clears reworkNotes and resumeSessionId when returning to review.
  app.advanceRoute(f, a1, 'Final reworked delivery', true);
  assert.equal(f.status, 'review');
  assert.equal(f.reworkNotes, '');
  assert.equal(f.resumeSessionId, null);
});

test('renderIndicator shows explicit demo banner offline or in simulation and hides it in live mode', () => {
  const app = loadApp();
  const state = app.getState();
  const ui = app.getUi();
  const banner = app.getElement('demoBanner');
  const ws = app.getElement('workspace');

  // Booted offline (no BRIDGE_TOKEN): banner and demo-mode class are active.
  assert.equal(banner.hidden, false);
  assert.equal(ws.classList.contains('demo-mode'), true);
  assert.match(banner.querySelector('.demo-banner-text').textContent, /DEMO MODE/);

  // Bridge online but runtime mode is still demo: banner stays visible.
  ui.bridge.online = true;
  state.settings.runtime.mode = 'demo';
  app.renderIndicator();
  assert.equal(banner.hidden, false);
  assert.match(banner.querySelector('.demo-banner-text').textContent, /LIVE EXECUTION DISABLED/);

  // Live Claude Code mode active: banner hides.
  state.settings.runtime.mode = 'claude';
  app.renderIndicator();
  assert.equal(banner.hidden, true);
  assert.equal(ws.classList.contains('demo-mode'), false);
});

test('i18n switches settings.lang, t() strings, and demo banner between en and pt-BR', () => {
  const app = loadApp();
  const state = app.getState();
  const banner = app.getElement('demoBanner');

  assert.equal(state.settings.lang, 'en');
  assert.equal(app.lang(), 'en');
  assert.equal(app.t('nav.home'), 'DASHBOARD');
  assert.equal(app.t('city.move.title', { name: 'ECHO' }), 'MOVING ECHO');

  app.setLang('pt-BR');
  assert.equal(app.lang(), 'pt-BR');
  assert.equal(app.t('nav.home'), 'PAINEL');
  assert.equal(app.t('city.move.title', { name: 'ECHO' }), 'DESLOCANDO ECHO');
  app.renderIndicator();
  assert.match(banner.querySelector('.demo-banner-text').textContent, /MODO DEMONSTRAÇÃO/);

  // All 8 office rooms and representative UI surfaces have translations in both en and pt-BR.
  for (const code of ['CMD', 'REC', 'R', 'B', 'A', 'LAB', 'C', 'WAR']) {
    const key = `city.room.${code}`;
    app.setLang('en');
    assert.notEqual(app.t(key), key, `missing en translation for ${key}`);
    app.setLang('pt-BR');
    assert.notEqual(app.t(key), key, `missing pt-BR translation for ${key}`);
  }
  for (const key of [
    'shell.mapViewportAria', 'shell.projectsViewAria', 'shell.opsChatAria',
    'settings.speed.fast', 'settings.motion.aria', 'settings.versions.title', 'settings.storage.browser',
    'review.heading', 'run.planning', 'bridge.err.unavailable', 'bridge.err.streamClosed',
    'bridge.preview.noteDemo', 'bridge.preview.noAgent',
    'home.title', 'ops.pageTitle', 'squad.eyebrow', 'agent.titleNew', 'fe.newTitle', 'teams.nonOwnerNotice', 'handoff.title',
  ]) {
    app.setLang('en');
    assert.notEqual(app.t(key), key, `missing en translation for ${key}`);
    app.setLang('pt-BR');
    assert.notEqual(app.t(key), key, `missing pt-BR translation for ${key}`);
  }

  // normalizeWorkspace keeps explicit 'en'/'pt-BR' and falls back to 'en' for a missing, empty, or unsupported value.
  const snap = JSON.parse(JSON.stringify(state));
  delete snap.settings.lang;
  assert.equal(app.normalizeWorkspace(snap).settings.lang, 'en');
  snap.settings.lang = '';
  assert.equal(app.normalizeWorkspace(snap).settings.lang, 'en');
  snap.settings.lang = 'en';
  assert.equal(app.normalizeWorkspace(snap).settings.lang, 'en');
  snap.settings.lang = 'pt-BR';
  assert.equal(app.normalizeWorkspace(snap).settings.lang, 'pt-BR');
  snap.settings.lang = 'fr';
  assert.equal(app.normalizeWorkspace(snap).settings.lang, 'en');
});

test('i18n dictionaries have identical keys, matching placeholders, and cover every t(), tr(), and data-i18n* usage in src/', async () => {
  const i18n = await import(new URL('../src/app/i18n.js', import.meta.url));
  const { STRINGS } = i18n;
  const enKeys = Object.keys(STRINGS.en).sort();
  const ptKeys = Object.keys(STRINGS['pt-BR']).sort();
  assert.deepEqual(enKeys, ptKeys, 'en and pt-BR dictionaries must define the exact same keys');

  // Verify interpolation placeholders match identically between en and pt-BR for every key.
  const placeholderMismatch = [];
  const varsOf = str => [...new Set([...String(str).matchAll(/\{([A-Za-z0-9_]+)\}/g)].map(m => m[1]))].sort();
  for (const key of enKeys) {
    const enVars = varsOf(STRINGS.en[key]);
    const ptVars = varsOf(STRINGS['pt-BR'][key]);
    if (enVars.join(',') !== ptVars.join(',')) {
      placeholderMismatch.push(`${key} (en:[${enVars.join(',')}] vs pt-BR:[${ptVars.join(',')}])`);
    }
  }
  assert.deepEqual(placeholderMismatch, [], `placeholder mismatch: ${placeholderMismatch.join('; ')}`);

  // Verify dynamic domain helpers switch cleanly between en and pt-BR while keeping stored keys unchanged.
  i18n.setLang('en');
  assert.equal(i18n.statusLabel('review'), 'In review');
  assert.equal(i18n.scopeLabel('setup'), 'Project setup');
  assert.equal(i18n.priorityLabel('P0'), 'P0 / Essential');
  assert.equal(i18n.roleName('commander'), 'Commander');
  assert.equal(i18n.adrStatusLabel('Proposed'), 'Proposed');
  assert.equal(i18n.adrStatusLabel('Proposto'), 'Proposed');
  assert.equal(i18n.slotLabel('prd'), 'PRD SCOUT');
  assert.equal(i18n.opCatLabel('dba'), 'Databases');
  assert.equal(i18n.effortLabel('default'), 'DEFAULT');
  assert.match(i18n.effortDesc('high'), /Balanced/);
  assert.equal(i18n.joinList(['A', 'B', 'C']), 'A, B and C');

  i18n.setLang('pt-BR');
  assert.equal(i18n.statusLabel('review'), 'Em revisão');
  assert.equal(i18n.scopeLabel('setup'), 'Setup do projeto');
  assert.equal(i18n.priorityLabel('P0'), 'P0 / Essencial');
  assert.equal(i18n.roleName('commander'), 'Comandante');
  assert.equal(i18n.adrStatusLabel('Proposed'), 'Proposto');
  assert.equal(i18n.adrStatusLabel('Proposto'), 'Proposto');
  assert.equal(i18n.slotLabel('prd'), 'RECONHECEDOR PRD');
  assert.equal(i18n.opCatLabel('dba'), 'Banco de Dados');
  assert.equal(i18n.effortLabel('default'), 'PADRÃO');
  assert.match(i18n.effortDesc('high'), /Equilíbrio/);
  assert.equal(i18n.joinList(['A', 'B', 'C']), 'A, B e C');
  i18n.setLang('en');

  const keySet = new Set(enKeys);
  const srcFiles = [
    'src/shell.html',
    'src/city.js',
    ...fs.readdirSync(path.join(ROOT, 'src/app')).filter(f => f.endsWith('.js')).map(f => path.join('src/app', f)),
  ];
  const missing = [];
  for (const rel of srcFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    for (const m of content.matchAll(/\b(?:t|tr)\(\s*['"]([a-z][a-zA-Z0-9._-]+)['"]/g)) {
      if (!keySet.has(m[1])) missing.push(`${rel}: ${m[1]}`);
    }
    for (const m of content.matchAll(/data-i18n(?:-[a-z]+)?="([a-z][a-zA-Z0-9._-]+)"/g)) {
      if (!keySet.has(m[1])) missing.push(`${rel}: ${m[1]}`);
    }
  }
  assert.deepEqual(missing, [], `undefined i18n keys: ${missing.join(', ')}`);
});

test('prompts, project exports, and ADR status normalization follow active language (en and pt-BR)', () => {
  const app = loadApp();
  const state = app.getState();
  const project = state.projects[0];
  const feature = project.features.find(f => !f.setup) || project.features[0];
  const agent = state.agents.find(a => a.role === 'backend') || state.agents[0];
  feature.route = [agent.id];
  feature.step = 0;

  // English default
  const promptEn = app.buildStepPrompt(feature, agent, project);
  assert.match(promptEn, /## Project briefing/);
  assert.match(promptEn, /## Expected delivery/);
  assert.match(promptEn, /Respond in English\./);

  const filesEn = app.projectExportFiles(project);
  const claudeEn = filesEn.find(f => f.name === 'CLAUDE.md').data;
  const agentEn = filesEn.find(f => f.name.startsWith('.claude/agents/')).data;
  assert.match(claudeEn, /## Chain of command/);
  assert.match(claudeEn, /`\/plan-operation`, `\/run-sprint`, and `\/run-feature`/);
  assert.match(claudeEn, /Respond in English\./);
  assert.match(agentEn, /## Handoff[\s\S]*Respond in English\./);

  // Switch to pt-BR
  app.setLang('pt-BR');
  const promptPt = app.buildStepPrompt(feature, agent, project);
  assert.match(promptPt, /## Briefing do projeto/);
  assert.match(promptPt, /## Entrega esperada/);
  assert.match(promptPt, /Responda em português do Brasil\./);

  const filesPt = app.projectExportFiles(project);
  const claudePt = filesPt.find(f => f.name === 'CLAUDE.md').data;
  const agentPt = filesPt.find(f => f.name.startsWith('.claude/agents/')).data;
  assert.match(claudePt, /## Cadeia de comando/);
  assert.match(claudePt, /`\/plan-operation`, `\/run-sprint` e `\/run-feature`/);
  assert.match(claudePt, /Responda em português do Brasil\./);
  assert.match(agentPt, /## Handoff[\s\S]*Responda em português do Brasil\./);

  // docWriteChanges normalizes both English and legacy Portuguese ADR status names to canonical ADR_STATUS keys
  const adrAgent = state.agents.find(a => a.role === 'architect');
  const changes = app.docWriteChanges(
    { group: [adrAgent.id] },
    { fields: [], adrs: true },
    {
      adrs: [
        { title: 'Use Postgres', status: 'Accepted', content: '## Context\nRel' },
        { title: 'Drop Mongo', status: 'Deprecated', content: '## Context\nOld' },
        { title: 'New Queue', status: 'Proposed', content: '## Context\nAsync' },
        { title: 'Old Cache', status: 'Superseded', content: '## Context\nLegacy' },
        { title: 'Legacy PT', status: 'Aceito', content: '## Context\nPT' },
        { title: 'Legacy Rej', status: 'Rejeitado', content: '## Context\nNo' },
      ],
    },
    { agent: adrAgent },
  );
  assert.equal(changes.length, 1);
  assert.deepEqual(
    Array.from(changes[0].value, x => x.status),
    ['Accepted', 'Deprecated', 'Proposed', 'Superseded', 'Accepted', 'Rejected'],
  );
  app.setLang('en');
});

test('normalizeWorkspace throws localized import validation errors in en and pt-BR', () => {
  const app = loadApp();
  const base = () => JSON.parse(JSON.stringify(app.getState()));

  const cases = [
    {
      make: () => ({ version: 1 }),
      en: /Invalid format\. Use a SQUAD CODE Network v2 backup\./,
      pt: /Formato inválido\. Use um backup SQUAD CODE Network v2\./,
    },
    {
      make: () => {
        const w = base();
        w.agents[1].id = w.agents[0].id;
        return w;
      },
      en: /Invalid or duplicate identifier\./,
      pt: /Identificador inválido ou duplicado\./,
    },
    {
      make: () => {
        const w = base();
        w.agents[0].role = 'nonexistent-role';
        return w;
      },
      en: /Invalid agent specialty\./,
      pt: /Especialidade de agente inválida\./,
    },
    {
      make: () => {
        const w = base();
        w.projects[0].features = null;
        return w;
      },
      en: /Invalid project or feature count\./,
      pt: /Projeto ou quantidade de features inválidos\./,
    },
    {
      make: () => {
        const w = base();
        w.projects[0].features[0] = null;
        return w;
      },
      en: /Invalid feature\./,
      pt: /Feature inválida\./,
    },
    {
      make: () => {
        const w = base();
        const [f0, f1] = w.projects[0].features;
        f0.dependencies = [f1.id];
        f1.dependencies = [f0.id];
        return w;
      },
      en: /Backup dependencies form a cycle\./,
      pt: /As dependências do backup formam um ciclo\./,
    },
  ];

  app.setLang('en');
  for (const c of cases) {
    assert.throws(() => app.normalizeWorkspace(c.make()), c.en);
  }

  app.setLang('pt-BR');
  for (const c of cases) {
    assert.throws(() => app.normalizeWorkspace(c.make()), c.pt);
  }
  app.setLang('en');
});

test('English catalogs, seed workspace, renamed avatars, localized fallbacks, and legacy workspace migrations work cleanly', () => {
  const app = loadApp();
  const state = app.getState();
  const project = state.projects[0];

  // Seed workspace is English with canonical English ADR status
  assert.equal(project.features[0].title, 'Project setup');
  assert.equal(project.adrs[0].status, 'Accepted');
  assert.match(project.briefing, /e-commerce platform/);
  assert.match(project.logs[0].message, /Sample workspace loaded/);

  // Every TEMPLATE_AVATARS entry resolves to an embedded PORTRAITS data URL (including renamed assets)
  for (const [codename, key] of Object.entries(app.TEMPLATE_AVATARS)) {
    assert.ok(app.PORTRAITS[key], `TEMPLATE_AVATARS[${codename}] -> "${key}" missing from PORTRAITS`);
  }
  assert.equal(app.TEMPLATE_AVATARS.BLUEPRINT, 'avatar-reviewer');
  assert.equal(app.TEMPLATE_AVATARS.AEGIS, 'avatar-haven');
  assert.equal(app.TEMPLATE_AVATARS.JACK, 'avatar-jack');
  assert.equal(app.TEMPLATE_AVATARS.GUIDE, 'avatar-wayfarer');

  // normalizeWorkspace localizes missing title/project name fallbacks and normalizes ADR statuses
  const sample = JSON.parse(JSON.stringify(state));
  sample.projects[0].name = '';
  sample.projects[0].features[1].title = '';
  sample.projects[0].adrs = [
    { id: 'adr-pt-1', title: 'PT ADR', status: 'Aceito', content: '## Context' },
    { id: 'adr-pt-2', title: 'PT ADR 2', status: 'Substituído', content: '## Context' },
  ];
  sample.agents[1].prompt = 'Custom user prompt that must never be overwritten.';

  app.setLang('en');
  const normEn = app.normalizeWorkspace(sample);
  assert.equal(normEn.projects[0].name, 'New project');
  assert.equal(normEn.projects[0].features[1].title, 'Untitled');
  assert.deepEqual(Array.from(normEn.projects[0].adrs, a => a.status), ['Accepted', 'Superseded']);
  assert.equal(normEn.agents[1].prompt, 'Custom user prompt that must never be overwritten.');

  app.setLang('pt-BR');
  const normPt = app.normalizeWorkspace(sample);
  assert.equal(normPt.projects[0].name, 'Novo projeto');
  assert.equal(normPt.projects[0].features[1].title, 'Sem título');
  app.setLang('en');
});

test('every catalog entry exists in both en and pt-BR, creating in pt-BR yields Portuguese text, and existing agents are not rewritten', () => {
  const app = loadApp();

  // 1. ROLES parity
  const roleKeys = Object.keys(app.ROLES);
  assert.deepEqual(Object.keys(app.ROLES_PT).sort(), [...roleKeys].sort());
  for (const rk of roleKeys) {
    const enR = app.roleText(rk, 'en');
    const ptR = app.roleText(rk, 'pt-BR');
    assert.ok(enR.description && ptR.description && enR.description !== ptR.description, `role ${rk} description parity`);
    assert.ok(enR.prompt && ptR.prompt && enR.prompt !== ptR.prompt, `role ${rk} prompt parity`);
  }

  // 2. AGENT_PRESETS & SETUP_FEATURE parity
  const allPresets = [
    ...app.AGENT_PRESETS.commander,
    ...app.AGENT_PRESETS.adr,
    ...app.AGENT_PRESETS.prd,
    ...app.AGENT_PRESETS.op,
  ];
  assert.equal(allPresets.length, 69);
  for (const p of allPresets) {
    assert.ok(Object.hasOwn(app.PRESETS_PT, p.name), `PRESETS_PT missing ${p.name}`);
    const ptP = app.presetText(p, 'pt-BR');
    if (p.description) assert.ok(ptP.description && ptP.description !== p.description, `preset ${p.name} description parity`);
    if (p.style) assert.ok(ptP.style && ptP.style !== p.style, `preset ${p.name} style parity`);
    if (p.specialty) assert.ok(ptP.specialty, `preset ${p.name} specialty parity`);
    const enPrompt = app.presetPrompt(p, 'en');
    const ptPrompt = app.presetPrompt(p, 'pt-BR');
    assert.ok(enPrompt && ptPrompt && enPrompt !== ptPrompt, `presetPrompt parity for ${p.name}`);
  }
  assert.equal(app.setupFeature('en').title, 'Project setup');
  assert.equal(app.setupFeature('pt-BR').title, 'Setup do projeto');
  assert.notEqual(app.setupFeature('en').criteria, app.setupFeature('pt-BR').criteria);

  // 3. SOULS_BY_LANG parity (generic, roleArea, and all 71 agent souls)
  const soulsEn = app.SOULS_BY_LANG.en;
  const soulsPt = app.SOULS_BY_LANG['pt-BR'];
  assert.ok(soulsEn.generic.soul !== soulsPt.generic.soul);
  assert.deepEqual(Object.keys(soulsPt.roleArea).sort(), Object.keys(soulsEn.roleArea).sort());
  assert.deepEqual(Object.keys(soulsPt.agents).sort(), Object.keys(soulsEn.agents).sort());
  assert.equal(Object.keys(soulsEn.agents).length, 71);
  for (const k of Object.keys(soulsEn.agents)) {
    assert.ok(soulsEn.agents[k].soul && soulsPt.agents[k].soul && soulsEn.agents[k].soul !== soulsPt.agents[k].soul, `soul parity for ${k}`);
    assert.equal(soulsEn.agents[k].hellos.length, 3);
    assert.equal(soulsPt.agents[k].hellos.length, 3);
    assert.notEqual(soulsEn.agents[k].hellos[0], soulsPt.agents[k].hellos[0], `hellos parity for ${k}`);
  }
  assert.match(app.genericHellos('backend', '', 'pt-BR')[0], /Estou por aqui/);
  assert.match(app.genericHellos('backend', '', 'en')[0], /ready to help/);

  // 4. CONVENTIONS_BY_LANG parity (28 families, 125 templates, 11 groups, 59 subsets)
  const convEn = app.CONVENTIONS_BY_LANG.en;
  const convPt = app.CONVENTIONS_BY_LANG['pt-BR'];
  const famKeys = Object.keys(convEn.families);
  assert.equal(famKeys.length, 28);
  assert.deepEqual(Object.keys(convPt.families), famKeys);
  for (const fk of famKeys) {
    const ef = convEn.families[fk];
    const pf = convPt.families[fk];
    assert.ok(ef.label && pf.label, `family ${fk} label`);
    assert.deepEqual(Array.from(pf.templates, t => t.key), Array.from(ef.templates, t => t.key), `family ${fk} template keys`);
    for (let i = 0; i < ef.templates.length; i++) {
      assert.ok(ef.templates[i].content && pf.templates[i].content, `template ${ef.templates[i].key} content`);
      assert.notEqual(ef.templates[i].content, pf.templates[i].content, `template ${ef.templates[i].key} must differ between en and pt-BR`);
    }
  }
  assert.deepEqual(Array.from(convPt.groups, g => g.key), Array.from(convEn.groups, g => g.key));
  assert.equal(convEn.subsets.length, 59);
  assert.deepEqual(Array.from(convPt.subsets, s => s.key), Array.from(convEn.subsets, s => s.key));
  for (let i = 0; i < convEn.subsets.length; i++) {
    assert.ok(convEn.subsets[i].content && convPt.subsets[i].content);
    assert.notEqual(convEn.subsets[i].content, convPt.subsets[i].content, `subset ${convEn.subsets[i].key} must differ between en and pt-BR`);
  }

  // 5. Creating agents and operations in pt-BR yields Portuguese text while keeping stored keys identical and existing English agents untouched
  const state = app.getState();
  const vanguardPromptEn = state.agents[0].prompt;
  const vanguardBaseEn = state.agents[0].conventions.base;

  state.settings.lang = app.setLang('pt-BR');
  // Existing English agents are untouched on language switch
  assert.equal(state.agents[0].prompt, vanguardPromptEn);
  assert.equal(state.agents[0].conventions.base, vanguardBaseEn);

  // Recruiting a preset agent in pt-BR yields Portuguese prompt, description, specialty, soul, hellos, and conventions with canonical keys
  const ledger = app.createPresetAgent(app.presetByName('LEDGER'));
  assert.equal(ledger.name, 'LEDGER');
  assert.equal(ledger.template, 'LEDGER');
  assert.equal(ledger.specialty, 'Arquitetura de dados');
  assert.match(ledger.description, /Arquiteto de dados/);
  assert.match(ledger.prompt, /Você é o arquiteto de software\..*Especialização: Arquitetura de dados\./);
  assert.equal(ledger.soul, soulsPt.agents.LEDGER.soul);
  assert.deepEqual(Array.from(ledger.hellos), Array.from(soulsPt.agents.LEDGER.hellos));
  assert.equal(ledger.conventions.family, 'adr');
  assert.equal(ledger.conventions.template, 'adr-tyree');
  assert.equal(ledger.conventions.base, convPt.families.adr.templates.find(t => t.key === 'adr-tyree').content);
  assert.deepEqual(Array.from(ledger.conventions.subsets, s => s.source), ['builtin:data-quality', 'builtin:lgpd']);
  assert.equal(ledger.conventions.subsets[0].content, convPt.subsets.find(s => s.key === 'data-quality').content);

  // Opening Agent Studio for brand-new agents in pt-BR populates Portuguese role defaults, template/generic soul & hellos, and conventions
  app.openAgentEditor(null, { role: 'devops' });
  const draftAgent = app.getUi().draft.agent;
  assert.equal(draftAgent.prompt, app.ROLES_PT.devops.prompt);
  assert.equal(draftAgent.description, app.ROLES_PT.devops.description);
  assert.equal(draftAgent.soul, soulsPt.agents.DEPLOYER.soul);
  assert.match(draftAgent.hellos[0], /colocar em produção/);
  assert.equal(draftAgent.conventions.base, convPt.families.devops.templates[0].content);

  app.openAgentEditor(null, { role: 'custom' });
  const customDraft = app.getUi().draft.agent;
  assert.equal(customDraft.soul, soulsPt.generic.soul);
  assert.match(customDraft.hellos[0], /Estou por aqui/);

  // Creating a new operation in pt-BR creates Portuguese F00 setup feature without rewriting OP-001's English F00
  app.createOperation('Operação Brasil', state.squads[0]);
  assert.equal(state.projects[0].features[0].title, 'Project setup');
  const opPt = state.projects.find(p => p.name === 'Operação Brasil');
  assert.ok(opPt);
  assert.equal(opPt.features[0].title, 'Setup do projeto');
  assert.match(opPt.features[0].criteria, /README/);
  assert.equal(app.createFeature('Checkout Pix', 1).criteria, 'Critérios de aceitação definidos no briefing.');

  // Switching back to en and running normalizeWorkspace (reload simulation) does NOT rewrite the pt-BR agent
  state.settings.lang = app.setLang('en');
  const reloaded = app.normalizeWorkspace(JSON.parse(JSON.stringify(state)));
  const reloadedLedger = reloaded.agents.find(a => a.name === 'LEDGER');
  assert.equal(reloadedLedger.prompt, ledger.prompt);
  assert.equal(reloadedLedger.soul, ledger.soul);
  assert.deepEqual(Array.from(reloadedLedger.hellos), Array.from(ledger.hellos));
  assert.equal(reloadedLedger.conventions.base, ledger.conventions.base);
  const reloadedVanguard = reloaded.agents.find(a => a.name === 'VANGUARD');
  assert.equal(reloadedVanguard.prompt, vanguardPromptEn);
});

test('honest run states distinguish working, waiting, unknown, disconnected, done, and error across HUD, room, office, console, and dashboard', () => {
  const app = loadApp();
  const state = app.getState();
  const ui = app.getUi();
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0' };
  ui.silenceThresholdMs = 5000;
  assert.deepEqual(Array.from(app.RUN_STATES), ['working', 'waiting', 'done', 'error', 'disconnected', 'unknown']);

  const p = state.projects[0];
  const cmd = state.agents.find(a => a.id === p.commanderId);
  const po = state.agents.find(a => a.role === 'po');
  const arch = state.agents.find(a => a.role === 'architect');
  const f = p.features.find(x => !x.setup && x.status !== 'done');
  f.route = [po.id, arch.id];
  f.status = 'running';
  f.step = 1;
  f.currentAgentId = arch.id;
  ui.selectedId = arch.id;

  const t0 = Date.now();

  // 1. working: active live step with recent stream activity
  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, runId: 'run-1', lastActivityAt: t0, streamState: 'working', sprintId: f.sprintId, roomSeq: -1 });
  const c = app.newConsole({ runId: 'run-1', agentId: arch.id, featureId: f.id, lastActivityAt: t0, streamState: 'working' });
  assert.equal(app.runStateOf(p, t0 + 1000), 'working');
  assert.equal(app.agentRunState(arch, p, f, t0 + 1000), 'working');
  assert.equal(app.agentRunState(po, p, f, t0 + 1000), 'done'); // po already delivered step 0
  assert.equal(app.consoleState(c, t0 + 1000), 'working');
  assert.match(app.consoleHTML(c, t0 + 1000), /data-state="working"[^>]*>WORKING</);
  assert.equal(app.officeOps(t0 + 1000).crew[0].tone, 'work');

  // 2. waiting: plan awaiting approval & paused run
  app.setRunnerState({ featureId: null, phase: 'awaiting', paused: false, sprintId: f.sprintId, roomSeq: -1 });
  ui.selectedId = cmd.id;
  app.render();
  assert.equal(app.runStateOf(p, t0 + 1000), 'waiting');
  assert.equal(app.agentRunState(cmd, p, null, t0 + 1000), 'waiting');
  assert.equal(app.crewStatus(cmd, p, null, t0 + 1000)[0], 'waiting');
  assert.equal(app.officeOps(t0 + 1000).crew[0].tone, 'wait');
  assert.match(app.getElement('rightHud').innerHTML, /WAITING FOR APPROVAL/);

  ui.selectedId = arch.id;
  app.setRunnerState({ featureId: f.id, phase: 'running', paused: true, runId: 'run-1', lastActivityAt: t0, streamState: 'working', sprintId: f.sprintId, roomSeq: -1 });
  app.render();
  assert.equal(app.runStateOf(p, t0 + 1000), 'waiting');
  assert.equal(app.agentRunState(arch, p, f, t0 + 1000), 'waiting');
  assert.equal(app.officeOps(t0 + 1000).crew[0].tone, 'wait');

  // 3. unknown: stream silent past threshold (NEVER becomes error)
  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, runId: 'run-1', lastActivityAt: t0, streamState: 'working', sprintId: f.sprintId, roomSeq: -1 });
  assert.equal(app.checkStreamSilence(t0 + 7000), true);
  assert.equal(app.runStateOf(p, t0 + 7000), 'unknown');
  assert.equal(app.agentRunState(arch, p, f, t0 + 7000), 'unknown');
  assert.equal(app.consoleState(c, t0 + 7000), 'unknown');
  assert.equal(c.status, 'running');
  assert.notEqual(app.runStateOf(p, t0 + 7000), 'error');
  assert.equal(app.crewStatus(arch, p, f, t0 + 7000)[0], 'unknown');
  assert.equal(app.officeOps(t0 + 7000).crew[0].tone, 'unknown');
  assert.match(app.roomStatus(p, t0 + 7000), /STATE UNKNOWN/);
  assert.match(app.homeRunHTML(), /data-state="unknown"/);

  // 4. disconnected: mid-run SSE loss and post-run disconnected state
  app.getRunner().streamState = 'disconnected';
  c.streamState = 'disconnected';
  app.render();
  assert.equal(app.runStateOf(p, t0 + 8000), 'disconnected');
  assert.equal(app.agentRunState(arch, p, f, t0 + 8000), 'disconnected');
  assert.equal(app.consoleState(c, t0 + 8000), 'disconnected');
  assert.equal(app.officeOps(t0 + 8000).crew[0].tone, 'disconnected');
  assert.match(app.getElement('rightHud').innerHTML, /BRIDGE DISCONNECTED/);
  assert.match(app.getElement('transmissionStrip').innerHTML, /BRIDGE DISCONNECTED/);

  // 5. done: clean completion
  app.setRunnerState(null);
  f.status = 'done';
  f.currentAgentId = null;
  c.status = 'done';
  c.streamState = '';
  app.setLastRun({ state: 'done', projectId: p.id, featureId: f.id, featureKey: f.key, agentId: arch.id, at: new Date().toISOString(), simulated: false });
  app.render();
  assert.equal(app.runStateOf(p), 'done');
  assert.equal(app.agentRunState(arch, p, null), 'done');
  assert.equal(app.consoleState(c), 'done');
  assert.match(app.consoleHTML(c), /data-state="done"[^>]*>DONE</);
  assert.match(app.homeRunHTML(), /data-state="done"/);

  // 6. error: confirmed execution failure (and pt-BR localization)
  c.status = 'error';
  app.setLastRun({ state: 'error', projectId: p.id, featureId: f.id, featureKey: f.key, agentId: arch.id, at: new Date().toISOString(), message: 'claude exited with code 1' });
  app.render();
  assert.equal(app.runStateOf(p), 'error');
  assert.equal(app.agentRunState(arch, p, null), 'error');
  assert.equal(app.consoleState(c), 'error');
  assert.equal(app.officeOps().crew[0].tone, 'error');
  assert.match(app.homeRunHTML(), /EXECUTION ERROR/);

  state.settings.lang = app.setLang('pt-BR');
  app.render();
  assert.match(app.homeRunHTML(), /ERRO DE EXECUÇÃO/);
  assert.match(app.getElement('rightHud').innerHTML, /ERRO DE EXECUÇÃO/);
});

test('liveStep stream silence transitions working -> unknown -> working -> done and never records an error', async () => {
  let controllerRef = null;
  const enc = new TextEncoder();
  const sseFrame = (seq, obj) => enc.encode(`id: ${seq}\ndata: ${JSON.stringify(obj)}\n\n`);

  const fetchImpl = async (url) => {
    if (url === '/api/runs') {
      return { ok: true, status: 201, json: async () => ({ ok: true, runId: 'run-silent-1' }) };
    }
    if (url.startsWith('/api/runs/run-silent-1/events')) {
      const body = new ReadableStream({
        start(controller) {
          controllerRef = controller;
          controller.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 42, cwd: '/tmp/op', args: ['-p'] }));
          controller.enqueue(sseFrame(2, { type: 'system', subtype: 'init', session_id: 'sess-silent', model: 'sonnet', permissionMode: 'acceptEdits', tools: ['Read'] }));
        },
      });
      return { ok: true, status: 200, body };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  const app = loadApp({ bridgeToken: 'tok-123', fetchImpl });
  const state = app.getState();
  const ui = app.getUi();
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0' };
  ui.silenceThresholdMs = 200;
  ui.reconnectRetries = 0;
  ui.reconnectDelayMs = 0;

  const p = state.projects[0];
  const backend = state.agents.find(a => a.role === 'backend');
  const f = p.features.find(x => !x.setup && x.status !== 'done');
  f.route = [backend.id];
  f.status = 'running';
  f.step = 0;
  f.currentAgentId = backend.id;
  const outputsBefore = f.outputs.length;

  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, single: true, kind: 'feature', label: f.key, sprintId: f.sprintId, roomSeq: 0 });
  const stepPromise = app.liveStep(f, backend);

  // Flush microtasks until the stream opens and initial events are processed
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.ok(controllerRef, 'SSE stream should be open');
  assert.equal(app.runStateOf(p), 'working');
  const liveConsole = ui.consoles.at(-1);
  assert.equal(app.consoleState(liveConsole), 'working');

  // Simulate prolonged stream silence (10x threshold): transitions to unknown, NEVER error, run stays alive
  const futureNow = liveConsole.lastActivityAt + 2500;
  app.checkStreamSilence(futureNow);
  assert.equal(app.runStateOf(p, futureNow), 'unknown');
  assert.equal(app.agentRunState(backend, p, f, futureNow), 'unknown');
  assert.equal(app.consoleState(liveConsole, futureNow), 'unknown');
  assert.equal(liveConsole.status, 'running');
  assert.equal(f.status, 'running');
  assert.equal(f.outputs.length, outputsBefore);
  assert.match(app.consoleHTML(liveConsole), /UNKNOWN/);

  // New stream event arrives -> immediately recovers from unknown back to working
  controllerRef.enqueue(sseFrame(3, { type: 'assistant', message: { content: [{ type: 'text', text: 'Finished deep analysis.' }] } }));
  for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.equal(app.runStateOf(p), 'working');
  assert.equal(app.agentRunState(backend, p, f), 'working');
  assert.equal(app.consoleState(liveConsole), 'working');

  // Stream finishes cleanly -> state becomes done, deliverable recorded without error
  controllerRef.enqueue(sseFrame(4, { type: 'exit', status: 'done', code: 0, isError: false, result: 'Implemented cleanly.', costUsd: 0.012, durationMs: 3200, numTurns: 2, sessionId: 'sess-silent' }));
  controllerRef.close();
  await stepPromise;

  assert.equal(app.runStateOf(p), 'done');
  assert.equal(app.consoleState(liveConsole), 'done');
  assert.equal(f.status, 'review');
  assert.equal(f.outputs.length, outputsBefore + 1);
  assert.equal(f.outputs.at(-1).error, false);
  assert.equal(f.outputs.at(-1).text, 'Implemented cleanly.');
});

test('streamRun reconnects with ?after= without duplicating events, and liveStep separates disconnected from execution error', async () => {
  const enc = new TextEncoder();
  const sseFrame = (seq, obj) => enc.encode(`id: ${seq}\ndata: ${JSON.stringify(obj)}\n\n`);
  const requestedUrls = [];
  let dropAttempts = 0;

  const fetchImpl = async (url) => {
    requestedUrls.push(url);
    if (url === '/api/runs') {
      const id = requestedUrls.filter(u => u === '/api/runs').length === 1 ? 'run-disc-1' : 'run-err-1';
      return { ok: true, status: 201, json: async () => ({ ok: true, runId: id }) };
    }
    // Case 1: transient drop on streamRun('run-resume') -> reconnects with ?after=2 and finishes done
    if (url.startsWith('/api/runs/run-resume/events')) {
      dropAttempts++;
      if (dropAttempts === 1) {
        const body = new ReadableStream({
          start(c) {
            c.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 10, cwd: '/tmp', args: ['-p'] }));
            c.enqueue(sseFrame(2, { type: 'assistant', message: { content: [{ type: 'text', text: 'first chunk' }] } }));
            c.close(); // Premature close without exit!
          },
        });
        return { ok: true, status: 200, body };
      }
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(3, { type: 'assistant', message: { content: [{ type: 'text', text: 'second chunk' }] } }));
          c.enqueue(sseFrame(4, { type: 'exit', status: 'done', code: 0, isError: false, result: 'resumed ok' }));
          c.close();
        },
      });
      return { ok: true, status: 200, body };
    }
    // Case 2: permanent bridge loss during liveStep ('run-disc-1')
    if (url.startsWith('/api/runs/run-disc-1/events')) {
      if (url.includes('after=')) return { ok: false, status: 503 };
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 11, cwd: '/tmp', args: ['-p'] }));
          c.close(); // Premature close, and subsequent retries fail
        },
      });
      return { ok: true, status: 200, body };
    }
    // Case 3: genuine non-zero exit ('run-err-1')
    if (url.startsWith('/api/runs/run-err-1/events')) {
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 12, cwd: '/tmp', args: ['-p'] }));
          c.enqueue(sseFrame(2, { type: 'exit', status: 'error', code: 1, isError: true, error: 'claude exited with code 1' }));
          c.close();
        },
      });
      return { ok: true, status: 200, body };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  const app = loadApp({ bridgeToken: 'tok-456', fetchImpl });
  const state = app.getState();
  const ui = app.getUi();
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0' };
  ui.reconnectRetries = 2;
  ui.reconnectDelayMs = 0;

  // 1) Verify transient drop reconnects via ?after=2 with zero duplicate events
  const seenTexts = [], stateTransitions = [];
  const resumedExit = await app.streamRun(
    'run-resume',
    evt => { if (evt.type === 'assistant') seenTexts.push(evt.message.content[0].text); },
    { onState: st => stateTransitions.push(st) },
  );
  assert.equal(resumedExit.status, 'done');
  assert.equal(resumedExit.result, 'resumed ok');
  assert.deepEqual(seenTexts, ['first chunk', 'second chunk']);
  assert.deepEqual(stateTransitions, ['disconnected', 'reconnected']);
  assert.ok(requestedUrls.includes('/api/runs/run-resume/events?after=2'));

  // 2) Verify permanent bridge disconnect during liveStep sets state 'disconnected' without fake failed deliverable
  const p = state.projects[0];
  const po = state.agents.find(a => a.role === 'po');
  const backend = state.agents.find(a => a.role === 'backend');
  const f = p.features.find(x => !x.setup && x.status !== 'done');
  f.route = [po.id, backend.id];
  f.status = 'running';
  f.step = 1;
  f.currentAgentId = backend.id;
  const initialOutputs = f.outputs.length;

  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, single: true, kind: 'feature', label: f.key, sprintId: f.sprintId, roomSeq: 0 });
  await app.liveStep(f, backend);

  assert.equal(app.runStateOf(p), 'disconnected');
  assert.equal(app.agentRunState(backend, p, null), 'disconnected');
  assert.equal(app.consoleState(ui.consoles.at(-1)), 'disconnected');
  assert.equal(f.status, 'ready');
  assert.equal(f.resumeStep, 1, 'disconnected step preserves resumeStep for seamless continuation');
  assert.equal(f.outputs.length, initialOutputs, 'bridge disconnect must not fabricate an error deliverable');

  // 3) Verify genuine process failure sets state 'error' and records an error output
  f.status = 'running';
  f.step = 1;
  f.currentAgentId = backend.id;
  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, single: true, kind: 'feature', label: f.key, sprintId: f.sprintId, roomSeq: 0 });
  await app.liveStep(f, backend);

  assert.equal(app.runStateOf(p), 'error');
  assert.equal(app.agentRunState(backend, p, null), 'error');
  assert.equal(app.consoleState(ui.consoles.at(-1)), 'error');
  assert.equal(f.outputs.length, initialOutputs + 1);
  assert.equal(f.outputs.at(-1).error, true);
  assert.match(f.outputs.at(-1).text, /claude exited with code 1/);
});

test('disconnected liveStep tracks orphaned run, guards startRun while alive, supports re-attach via ?after= and cancel-and-start, and logs dropped events', async () => {
  const enc = new TextEncoder();
  const sseFrame = (seq, obj) => enc.encode(`id: ${seq}\ndata: ${JSON.stringify(obj)}\n\n`);
  const calls = [];
  let runSeq = 0;
  let orphan1Phase = 'drop'; // 'drop' -> 'finish'
  const runStates = {
    'run-orphan-1': { id: 'run-orphan-1', status: 'running', alive: true, pid: 701, lastActivityAt: new Date().toISOString() },
    'run-orphan-2': { id: 'run-orphan-2', status: 'running', alive: true, pid: 702, lastActivityAt: new Date().toISOString() },
  };

  const fetchImpl = async (url, init = {}) => {
    calls.push(`${init.method || 'GET'} ${url}`);
    if (url.startsWith('/api/health')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, claudeVersion: '2.1.0' }) };
    }
    if (url === '/api/runs' && init.method === 'POST') {
      runSeq++;
      const runId = runSeq === 1 ? 'run-orphan-1' : runSeq === 2 ? 'run-orphan-2' : `run-fresh-${runSeq}`;
      return { ok: true, status: 201, json: async () => ({ ok: true, runId }) };
    }
    if (url === '/api/runs/run-orphan-1' && (!init.method || init.method === 'GET')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, run: runStates['run-orphan-1'] }) };
    }
    if (url === '/api/runs/run-orphan-2' && (!init.method || init.method === 'GET')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, run: runStates['run-orphan-2'] }) };
    }
    if (url === '/api/runs/run-orphan-2/cancel' && init.method === 'POST') {
      runStates['run-orphan-2'].status = 'cancelled';
      runStates['run-orphan-2'].alive = false;
      return { ok: true, status: 200, json: async () => ({ ok: true, status: 'cancelled' }) };
    }
    if (url.startsWith('/api/runs/run-orphan-1/events')) {
      if (orphan1Phase === 'drop') {
        if (url.includes('after=')) throw new Error('network down');
        const body = new ReadableStream({
          start(c) {
            c.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 701, cwd: '/tmp/op', args: ['-p'] }));
            c.enqueue(sseFrame(2, { type: 'assistant', message: { content: [{ type: 'text', text: 'partial work before drop' }] } }));
            c.close();
          },
        });
        return { ok: true, status: 200, body };
      }
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(4, { type: 'bridge', subtype: 'dropped', dropped: 2, fromSeq: 3, toSeq: 4 }));
          c.enqueue(sseFrame(5, { type: 'assistant', message: { content: [{ type: 'text', text: 'resumed work after reattach' }] } }));
          c.enqueue(sseFrame(6, { type: 'exit', status: 'done', code: 0, isError: false, result: 'complete deliverable from reattached run', costUsd: 0.008, durationMs: 1500, numTurns: 2 }));
          c.close();
        },
      });
      return { ok: true, status: 200, body };
    }
    if (url.startsWith('/api/runs/run-orphan-2/events')) {
      if (url.includes('after=')) throw new Error('network down');
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 702, cwd: '/tmp/op', args: ['-p'] }));
          c.close();
        },
      });
      return { ok: true, status: 200, body };
    }
    if (url.startsWith('/api/runs/run-fresh-3/events')) {
      const planJson = 'Plan ready.\n```json\n{"plan":[{"feature":"F03","route":["FORGE"],"briefs":{"FORGE":"Implement endpoint"}}]}\n```';
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(1, { type: 'exit', status: 'done', code: 0, isError: false, result: planJson, costUsd: 0.001, durationMs: 100, numTurns: 1 }));
          c.close();
        },
      });
      return { ok: true, status: 200, body };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  const app = loadApp({ bridgeToken: 'tok-orphan', fetchImpl });
  const state = app.getState();
  const ui = app.getUi();
  state.settings.runtime.mode = 'claude';
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0' };
  ui.reconnectRetries = 1;
  ui.reconnectDelayMs = 0;

  const p = state.projects[0];
  const po = state.agents.find(a => a.role === 'po');
  const backend = state.agents.find(a => a.role === 'backend');
  const pendingFeatures = p.features.filter(x => !x.setup && x.status !== 'done');
  const f = pendingFeatures[0];
  f.route = [po.id, backend.id];
  f.status = 'running';
  f.step = 1;
  f.currentAgentId = backend.id;

  // 1) Disconnect mid-step: orphan is recorded with runId + lastSeq=2, UI offers Re-attach and Cancel orphaned run
  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, single: true, kind: 'feature', label: f.key, sprintId: f.sprintId, roomSeq: 0 });
  await app.liveStep(f, backend);

  const orphan = app.orphanOf(p);
  assert.ok(orphan);
  assert.equal(orphan.runId, 'run-orphan-1');
  assert.equal(orphan.lastSeq, 2);
  assert.equal(orphan.step, 1);
  assert.equal(app.runStateOf(p), 'disconnected');
  assert.match(app.homeRunHTML(), /data-action="run-reattach"/);
  assert.match(app.homeRunHTML(), /data-action="run-cancel-orphan"/);

  // 2) Attempting to start a new run while orphan is alive on the bridge blocks and opens the orphan modal
  app.startRun({ featureId: f.id });
  await new Promise(r => setImmediate(r));
  assert.equal(app.getRunner(), null, 'must not spawn a duplicate run while orphaned process is still alive');
  assert.equal(ui.modal, 'orphan');
  assert.match(app.getElement('modalRoot').innerHTML, /PID 701/);
  assert.match(app.getElement('modalRoot').innerHTML, /data-action="orphan-reattach"/);
  assert.match(app.getElement('modalRoot').innerHTML, /data-action="orphan-cancel-start"/);

  // 3) Re-attach resumes from ?after=2, records dropped-events warning, finishes the step, and advances f to review
  orphan1Phase = 'finish';
  await app.reattachRun();
  assert.ok(calls.includes('GET /api/runs/run-orphan-1/events?after=2'));
  assert.equal(app.orphanOf(p), null);
  assert.equal(f.status, 'review');
  assert.equal(f.outputs.at(-1).text, 'complete deliverable from reattached run');
  const c1 = ui.consoles.find(c => c.id === 'run-orphan-1');
  assert.ok(c1.lines.some(l => /trimmed 2 older event/.test(l.text)), 'console surfaces MAX_EVENTS dropped notice');

  // 4) Cancel-and-start path: disconnect a second run, guard startRun, then cancel orphan and start fresh
  const f2 = pendingFeatures[1] || f;
  f2.key = 'F03';
  f2.dependencies = p.features.filter(x => x.setup).map(x => x.id);
  f2.route = [backend.id];
  f2.status = 'running';
  f2.step = 0;
  f2.currentAgentId = backend.id;
  app.setRunnerState({ featureId: f2.id, phase: 'running', paused: false, single: true, kind: 'feature', label: f2.key, sprintId: f2.sprintId, roomSeq: 0 });
  await app.liveStep(f2, backend);
  assert.equal(app.orphanOf(p)?.runId, 'run-orphan-2');

  app.startRun({ featureId: f2.id });
  await new Promise(r => setImmediate(r));
  assert.equal(ui.modal, 'orphan');

  await app.cancelOrphanedRun(true);
  for (let i = 0; i < 10 && app.getRunner()?.phase === 'planning'; i++) {
    await new Promise(r => setImmediate(r));
  }
  assert.ok(calls.includes('POST /api/runs/run-orphan-2/cancel'));
  assert.equal(app.orphanOf(p), null);
  assert.equal(ui.consoles.find(c => c.id === 'run-orphan-2').status, 'cancelled');
  assert.equal(app.getRunner()?.phase, 'awaiting', 'fresh commander plan started after cancelling orphaned run');
});

test('boot checkBridge hydrates alive orphaned runs from GET /api/runs after a page reload, blocking startRun and allowing re-attach', async () => {
  const enc = new TextEncoder();
  const sseFrame = (seq, obj) => enc.encode(`id: ${seq}\ndata: ${JSON.stringify(obj)}\n\n`);
  const nowIso = new Date().toISOString();
  const calls = [];

  const liveRunRow = {
    id: 'run-reloaded-1',
    status: 'running',
    alive: true,
    pid: 910,
    eventSeq: 3,
    kind: 'step',
    label: '',
    projectId: '',
    agentId: '',
    featureId: '',
    startedAt: nowIso,
    lastActivityAt: nowIso,
  };

  const fetchImpl = async (url, init = {}) => {
    calls.push(`${init.method || 'GET'} ${url}`);
    if (url.startsWith('/api/health')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, claudeVersion: '2.1.0' }) };
    }
    if (url.startsWith('/api/runs?')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, runs: [liveRunRow] }) };
    }
    if (url === '/api/runs/run-reloaded-1') {
      return { ok: true, status: 200, json: async () => ({ ok: true, run: liveRunRow }) };
    }
    if (url.startsWith('/api/runs/run-reloaded-1/events')) {
      const body = new ReadableStream({
        start(c) {
          c.enqueue(sseFrame(1, { type: 'bridge', subtype: 'spawned', pid: 910, cwd: '/tmp/op', args: ['-p'] }));
          c.enqueue(sseFrame(2, { type: 'assistant', message: { content: [{ type: 'text', text: 'buffered output from before reload' }] } }));
          c.enqueue(sseFrame(3, { type: 'exit', status: 'done', code: 0, isError: false, result: 'finished after page reload reattach', costUsd: 0.004, durationMs: 900, numTurns: 1 }));
          c.close();
        },
      });
      return { ok: true, status: 200, body };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  // Boot a fresh page session (simulating browser reload while run-reloaded-1 is still alive on the bridge)
  const app = loadApp({ bridgeToken: 'tok-reload', fetchImpl });
  const state = app.getState();
  const ui = app.getUi();
  state.settings.runtime.mode = 'claude';
  const p = state.projects[0];
  const po = state.agents.find(a => a.role === 'po');
  const arch = state.agents.find(a => a.role === 'architect');
  const f = p.features.find(x => !x.setup && x.status !== 'done');
  f.route = [po.id, arch.id];
  f.status = 'ready';
  Object.assign(liveRunRow, { projectId: p.id, agentId: arch.id, featureId: f.id, label: `${arch.name} / ${f.key}` });

  // Let boot checkBridge() + hydrateOrphanRuns() finish
  for (let i = 0; i < 6 && !app.orphanOf(p); i++) {
    await new Promise(r => setImmediate(r));
  }
  assert.equal(app.orphanOf(p)?.runId, 'run-reloaded-1', 'boot checkBridge automatically restored alive orphan on page load');

  // Re-run hydration once route is configured to verify step index derivation too
  delete ui.orphanedRuns[p.id];
  await app.hydrateOrphanRuns();

  const orphan = app.orphanOf(p);
  assert.ok(orphan, 'boot hydration restored alive run into ui.orphanedRuns');
  assert.equal(orphan.runId, 'run-reloaded-1');
  assert.equal(orphan.lastSeq, 0);
  assert.equal(orphan.otherWindow, false);
  assert.equal(orphan.step, 1, 'derived active route step from agentId on reload');
  assert.equal(app.runStateOf(p), 'disconnected');
  assert.match(app.homeRunHTML(), /data-action="run-reattach"/);
  assert.match(app.homeRunHTML(), /started from this or another window/);

  // Starting a new run after reload is blocked by the orphan guard
  app.startRun({ featureId: f.id });
  await new Promise(r => setImmediate(r));
  assert.equal(app.getRunner(), null);
  assert.equal(ui.modal, 'orphan');
  assert.match(app.getElement('modalRoot').innerHTML, /PID 910/);

  // Re-attaching replays buffered stream from after=0 into a fresh console and completes the feature
  await app.reattachRun();
  assert.ok(calls.includes('GET /api/runs/run-reloaded-1/events'));
  assert.equal(app.orphanOf(p), null);
  assert.equal(f.status, 'review');
  assert.equal(f.outputs.at(-1).text, 'finished after page reload reattach');
  const c = ui.consoles.find(x => x.id === 'run-reloaded-1');
  assert.ok(c.lines.some(l => /buffered output from before reload/.test(l.text)));
});







test('hydrateOrphanRuns bounds the reload replay tail and flags runs streamed by another window', async () => {
  const nowIso = new Date().toISOString();
  const row = { id: 'run-tail-1', status: 'running', alive: true, pid: 911, eventSeq: 250, clients: 1, kind: 'step', label: '', projectId: '', agentId: '', featureId: '', startedAt: nowIso, lastActivityAt: nowIso };
  const fetchImpl = async (url) => {
    if (url.startsWith('/api/health')) return { ok: true, status: 200, json: async () => ({ ok: true, claudeVersion: '2.1.0' }) };
    if (url.startsWith('/api/runs?')) return { ok: true, status: 200, json: async () => ({ ok: true, runs: [row] }) };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };
  const app = loadApp({ bridgeToken: 'tok-tail', fetchImpl });
  const state = app.getState();
  state.settings.runtime.mode = 'claude';
  const p = state.projects[0];
  Object.assign(row, { projectId: p.id });
  for (let i = 0; i < 6 && !app.orphanOf(p); i++) await new Promise(r => setImmediate(r));
  const orphan = app.orphanOf(p);
  assert.ok(orphan);
  assert.equal(orphan.otherWindow, true);
  assert.equal(orphan.lastSeq, 250 - app.RELOAD_REPLAY_TAIL);
  assert.equal(orphan.reloadedTail, app.RELOAD_REPLAY_TAIL);
});

test('attention queue ranks plans, then failed/disconnected runs, then silent runs and reviews, and filters by kind', () => {
  const app = loadApp();
  const state = app.getState();
  const ui = app.getUi();
  const p = state.projects[0];
  const f = p.features.find(x => !x.setup);
  f.status = 'review';
  assert.equal(app.attentionItems().map(i => i.kind).join(), 'review');
  assert.equal(app.attentionCount(), 1);

  ui.lastRun = { state: 'error', projectId: p.id, featureId: f.id, featureKey: f.key, agentId: '', message: 'boom' };
  const items = app.attentionItems();
  assert.equal(items.map(i => i.kind).join(), 'run,review');
  assert.equal(items[0].state, 'error');

  assert.match(app.homeAttentionHTML(), /RUN FAILED/);
  ui.attnFilter = 'review';
  const html = app.homeAttentionHTML();
  assert.doesNotMatch(html, /RUN FAILED/);
  assert.match(html, /IN REVIEW/);
  ui.attnFilter = 'plan';
  assert.match(app.homeAttentionHTML(), /Nothing needs your attention/);

  ui.lastRun = null;
  f.status = 'done';
  ui.attnFilter = 'all';
  assert.equal(app.attentionCount(), 0);
});

test('attention queue covers silent runs, disconnected orphans, plans awaiting approval, two projects, and dismissal', () => {
  const app = loadApp();
  const state = app.getState();
  const ui = app.getUi();
  const p = state.projects[0];
  const p2 = state.projects[1] || null;
  const f = p.features.find(x => !x.setup);
  f.status = 'review';

  ui.orphanedRuns[p.id] = { runId: 'r1', state: 'disconnected', kind: 'step', featureId: f.id, projectId: p.id, lastSeq: 0 };
  let items = app.attentionItems();
  assert.equal(items[0].kind, 'run');
  assert.equal(items[0].state, 'disconnected');
  assert.ok(!/attn-dismiss/.test(app.homeAttentionHTML()), 'orphans cannot be dismissed');
  delete ui.orphanedRuns[p.id];

  ui.lastRun = { state: 'error', projectId: p.id, featureId: f.id, featureKey: f.key, agentId: '', message: 'boom' };
  assert.match(app.homeAttentionHTML(), /attn-dismiss/);
  ui.lastRun = null;
  assert.equal(app.attentionItems().map(i => i.kind).join(), 'review');

  if (p2) {
    const f2 = p2.features.find(x => !x.setup);
    f2.status = 'review';
    assert.equal(app.attentionItems().filter(i => i.kind === 'review').length, 2);
  }
});

test('attention queue lists plans awaiting approval and silent live runs ahead of reviews', () => {
  const app = loadApp();
  const state = app.getState();
  const p = state.projects[0];
  const f = p.features.find(x => !x.setup);
  f.status = 'review';

  app.setRunnerState({ featureId: null, phase: 'awaiting', paused: false, sprintId: f.sprintId, roomSeq: -1, label: 'SPRINT 1' });
  assert.equal(app.attentionItems().map(i => i.kind).join(), 'plan,review');
  assert.match(app.homeAttentionHTML(), /APPROVE PLAN/);

  const now = Date.now();
  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, runId: 'run-s', lastActivityAt: now - 120000, streamState: 'working', sprintId: f.sprintId, roomSeq: -1 });
  const items = app.attentionItems(now);
  assert.equal(items.map(i => i.kind).join(), 'run,review');
  assert.equal(items[0].state, 'unknown');
  assert.match(app.homeAttentionHTML(), /SILENT/);
  assert.ok(!/attn-dismiss/.test(app.homeAttentionHTML()), 'silent runs come from the live runner and cannot be dismissed');

  app.setRunnerState({ featureId: f.id, phase: 'running', paused: false, runId: 'run-s', lastActivityAt: Date.now(), streamState: 'working', sprintId: f.sprintId, roomSeq: -1 });
  assert.equal(app.attentionItems().map(i => i.kind).join(), 'review', 'a fresh stream is not an attention item');
  app.setRunnerState(null);
});

test('follow mode is passed to the map from ui.follow and a manual pan hands the camera back', () => {
  const app = loadApp();
  const ui = app.getUi();
  ui.view = 'network';
  app.render();
  assert.equal(app.map.lastSet.follow, false);
  ui.follow = true;
  app.render();
  assert.equal(app.map.lastSet.follow, true);
  assert.equal(typeof app.map.followEnd, 'function', 'the app listens for the map ending follow mode');
  app.map.followEnd();
  assert.equal(ui.follow, false);
});

test('camera keys pan and toggle follow only on map views without a modal, and follow clears without a target', () => {
  const app = loadApp();
  const ui = app.getUi();
  const key = (k, shiftKey = false) => ({ key: k, shiftKey, preventDefault() {} });
  ui.view = 'home';
  assert.equal(app.cameraKey(key('ArrowRight')), false, 'no pan on Home');
  ui.view = 'network';
  ui.modal = 'help';
  assert.equal(app.cameraKey(key('ArrowRight')), false, 'no pan behind a modal');
  ui.modal = null;
  assert.equal(app.cameraKey(key('ArrowRight')), true);
  assert.equal(app.cameraKey(key('ArrowUp', true)), true);
  assert.equal(JSON.stringify(app.map.pans), JSON.stringify([[90, 0], [0, -260]]));
  assert.equal(app.cameraKey(key('x')), false);

  ui.selectedId = '';
  assert.equal(app.cameraKey(key('t')), true);
  assert.equal(ui.follow, false, 'follow needs a selected agent');
  ui.selectedId = app.getState().agents[0].id;
  ui.dismissedId = null;
  app.cameraKey(key('t'));
  assert.equal(ui.follow, true);
  ui.dismissedId = ui.selectedId;
  app.render();
  assert.equal(ui.follow, false, 'follow clears when the profile is dismissed');
  ui.dismissedId = null;
  ui.follow = true;
  ui.view = 'home';
  app.render();
  assert.equal(ui.follow, false, 'follow clears when leaving the map views');
});

test('catalog/agents/*.md compile to exactly the presets the app shipped before (golden snapshot) and reach the app', () => {
  const golden = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'catalog-presets.json'), 'utf8'));
  const cat = loadCatalog(ROOT);
  for (const g of ['commander', 'adr', 'prd']) assert.deepEqual(cat[g], golden[g], g);
  for (const [key, list] of Object.entries(golden.op)) assert.deepEqual(cat.op[key] || [], list, `op/${key}`);
  assert.deepEqual(cat.pt, golden.pt);

  const app = loadApp();
  const plain = v => JSON.parse(JSON.stringify(v));
  for (const g of ['commander', 'adr', 'prd']) assert.deepEqual(plain(app.AGENT_PRESETS[g]), golden[g], `app ${g}`);
  assert.deepEqual(plain(app.AGENT_PRESETS.op), Object.values(golden.op).flat());
  assert.deepEqual(plain(app.PRESETS_PT), golden.pt);
  for (const p of Object.values(app.AGENT_PRESETS).flat()) assert.ok(app.ROLES[p.role], `${p.name}: unknown role ${p.role}`);
});

test('agent template parser validates front matter, language sections, and field parity', () => {
  const ok = '---\nname: TEST\nrole: backend\nicon: code\nconv: {"template":"adr-madr","subsets":["a"]}\n---\n\n## en\ndescription: Hello: world\n\n## pt-BR\ndescription: Olá: mundo\n';
  const parsed = parseAgentFile(ok, 'ok.md');
  assert.equal(parsed.fields.name, 'TEST');
  assert.equal(JSON.stringify(parsed.fields.conv), '{"template":"adr-madr","subsets":["a"]}');
  assert.equal(parsed.text.en.description, 'Hello: world');
  assert.equal(parsed.text['pt-BR'].description, 'Olá: mundo');

  assert.throws(() => parseAgentFile('name: X\n', 'a.md'), /a\.md: missing front matter/);
  assert.throws(() => parseAgentFile('---\nname: X\n---\n## en\n## pt-BR\n', 'b.md'), /needs a role/);
  assert.throws(() => parseAgentFile('---\nname: X\nrole: qa\ndescription: no\n---\n## en\n## pt-BR\n', 'c.md'), /translatable/);
  assert.throws(() => parseAgentFile('---\nname: X\nrole: qa\n---\n## en\ndescription: only english\n', 'd.md'), /missing "## pt-BR"/);
  assert.throws(() => parseAgentFile('---\nname: X\nrole: qa\n---\n## en\ndescription: a\n## pt-BR\n', 'e.md'), /different fields/);
  assert.throws(() => parseAgentFile('---\nname: X\nrole: qa\n---\n## fr\n', 'f.md'), /unknown language/);
});

test('catalog build check fails on empty or unknown op categories and the real catalog passes it', () => {
  const src = readFileSync(path.join(ROOT, 'src', 'app', 'catalog.js'), 'utf8');
  const cat = loadCatalog(ROOT);
  assert.doesNotThrow(() => checkOpCategories(cat, src));
  assert.ok(cat.op.data?.length >= 1, 'the Data category ships templates');
  assert.ok(Object.values(cat.op).flat().length + cat.commander.length + cat.adr.length + cat.prd.length === 69, 'all 69 templates are present');
  const { data, ...withoutData } = cat.op;
  assert.throws(() => checkOpCategories({ ...cat, op: withoutData }, src), /op\/data: category has no templates/);
  assert.throws(() => checkOpCategories({ ...cat, op: { ...cat.op, ghost: [{}] } }, src), /op\/ghost: no such category/);
});

test('catalog/roles/*.md compile to exactly the ROLES and ROLES_PT the app shipped before and reach the app', () => {
  const golden = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'catalog-roles.json'), 'utf8'));
  const cat = loadCatalog(ROOT);
  assert.deepEqual(cat.roles, golden.roles);
  assert.deepEqual(cat.rolesPt, golden.pt);
  assert.equal(Object.keys(cat.roles).join(), Object.keys(golden.roles).join(), 'role order is preserved');

  const app = loadApp();
  const plain = v => JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(app.ROLES), golden.roles);
  assert.deepEqual(plain(app.ROLES_PT), golden.pt);

  const makeRole = (overrides = {}) => {
    const fm = {
      key: 'qa',
      name: 'TESTER',
      label: 'QA / Reviewer',
      short: 'QA',
      icon: 'shield',
      model: 'sonnet',
      hex: '{"q":2,"r":0}',
      ...overrides.fm,
    };
    const fmLines = Object.entries(fm)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    const en = { description: 'Checks quality.', prompt: 'Test it.', ...overrides.en };
    const pt = { description: 'Verifica qualidade.', prompt: 'Teste.', ...overrides.pt };
    const sect = o => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join('\n');
    return `---\n${fmLines}\n---\n\n## en\n${sect(en)}\n\n## pt-BR\n${sect(pt)}\n`;
  };

  assert.equal(parseRoleFile(makeRole(), 'r.md').fields.key, 'qa');
  for (const field of ['key', 'name', 'label', 'short', 'icon', 'model']) {
    assert.throws(() => parseRoleFile(makeRole({ fm: { [field]: undefined } }), 'r.md'), new RegExp(`needs a ${field}`), `missing ${field}`);
  }
  assert.throws(() => parseRoleFile(makeRole({ fm: { hex: undefined } }), 'r.md'), /"hex" must have integer q and r/);
  assert.throws(() => parseRoleFile(makeRole({ fm: { hex: '{"q":1.5,"r":0}' } }), 'r.md'), /"hex" must have integer q and r/);
  assert.throws(() => parseRoleFile(makeRole({ fm: { hex: '{"q":1}' } }), 'r.md'), /"hex" must have integer q and r/);
  assert.throws(() => parseRoleFile(makeRole({ fm: { prompt: 'p' } }), 'r.md'), /translatable/);
  assert.throws(() => parseRoleFile(makeRole({ en: { style: 'nope' } }), 'r.md'), /unknown en field/);
  assert.throws(() => parseRoleFile(makeRole({ en: { prompt: undefined }, pt: { prompt: undefined } }), 'r.md'), /missing non-empty en "prompt"/);
  assert.throws(() => parseRoleFile(makeRole({ en: { description: undefined }, pt: { description: undefined } }), 'r.md'), /missing non-empty en "description"/);
  assert.throws(() => parseRoleFile(makeRole({ pt: { prompt: '   ' } }), 'r.md'), /missing non-empty pt-BR "prompt"/);
  assert.throws(() => parseRoleFile(makeRole({ en: { description: '' } }), 'r.md'), /missing non-empty en "description"/);

  for (const req of ['commander', 'architect', 'po', 'custom']) {
    const copy = { ...cat.roles };
    delete copy[req];
    assert.throws(() => checkRequiredRoles(copy), new RegExp(`missing required role "${req}"`));
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'squad-catalog-'));
  try {
    fs.cpSync(path.join(ROOT, 'catalog'), path.join(tmp, 'catalog'), { recursive: true });
    const badPath = path.join(tmp, 'catalog', 'roles', '06-qa.md');
    fs.writeFileSync(badPath, makeRole({ fm: { key: 'qaa' } }));
    assert.throws(() => loadCatalog(tmp), /06-qa\.md: role key "qaa" does not match filename "06-qa\.md"/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('catalog/souls/*.md compile to exactly the AGENT_SOULS and AGENT_SOULS_PT the app shipped before and pass validation', () => {
  const golden = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'catalog-souls.json'), 'utf8'));
  const { souls, soulsPt } = loadSouls(ROOT);
  assert.deepEqual(souls, golden.en);
  assert.deepEqual(soulsPt, golden.pt);
  assert.equal(Object.keys(souls).join(), Object.keys(golden.en).join(), 'soul order is preserved');

  const cat = loadCatalog(ROOT);
  assert.doesNotThrow(() => checkAgentSouls(souls, cat));
  const missing = { ...souls };
  delete missing.VANGUARD;
  assert.throws(() => checkAgentSouls(missing, cat), /missing soul for "VANGUARD"/);
  assert.throws(() => checkAgentSouls({ ...souls, GHOST: souls.VANGUARD }, cat), /unknown soul "GHOST"/);

  const app = loadApp();
  const plain = v => JSON.parse(JSON.stringify(v));
  assert.deepEqual(plain(app.SOULS_BY_LANG.en.agents), golden.en);
  assert.deepEqual(plain(app.SOULS_BY_LANG['pt-BR'].agents), golden.pt);

  const makeSoul = (overrides = {}) => {
    const fm = { name: 'TEST', ...overrides.fm };
    const fmLines = Object.entries(fm).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join('\n');
    const en = { soul: 'Calm engineer.', hellos: '["Hi!","Hello!"]', ...overrides.en };
    const pt = { soul: 'Engenheiro calmo.', hellos: '["Oi!","Olá!"]', ...overrides.pt };
    const sect = o => Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join('\n');
    return `---\n${fmLines}\n---\n\n## en\n${sect(en)}\n\n## pt-BR\n${sect(pt)}\n`;
  };

  assert.equal(parseSoulFile(makeSoul(), 's.md').fields.name, 'TEST');
  assert.throws(() => parseSoulFile(makeSoul({ fm: { name: undefined, other: 'x' } }), 's.md'), /needs a name/);
  assert.throws(() => parseSoulFile(makeSoul({ en: { soul: '  ' } }), 's.md'), /missing non-empty en "soul"/);
  assert.throws(() => parseSoulFile(makeSoul({ pt: { hellos: 'not json' } }), 's.md'), /JSON array/);
  assert.throws(() => parseSoulFile(makeSoul({ en: { hellos: '[]' } }), 's.md'), /non-empty array/);
  assert.throws(() => parseSoulFile(makeSoul({ pt: { hellos: '["ok",""]' } }), 's.md'), /non-empty array/);
  assert.throws(() => parseSoulFile(makeSoul({ en: { description: 'nope' } }), 's.md'), /unknown en field/);
});

test('avatar front matter compiles to exactly TEMPLATE_AVATARS (golden snapshot) and validates portrait keys', () => {
  const golden = JSON.parse(readFileSync(path.join(ROOT, 'tests', 'fixtures', 'catalog-avatars.json'), 'utf8'));
  const cat = loadCatalog(ROOT);
  const portraitKeys = loadPortraitKeys(ROOT);
  assert.deepEqual(cat.avatars, golden);
  assert.equal(Object.keys(cat.avatars).length, 71);
  assert.doesNotThrow(() => checkAvatars(cat, portraitKeys));

  const app = loadApp();
  assert.deepEqual(JSON.parse(JSON.stringify(app.TEMPLATE_AVATARS)), golden);

  const withoutVanguard = { ...cat.avatars };
  delete withoutVanguard.VANGUARD;
  assert.throws(() => checkAvatars({ ...cat, avatars: withoutVanguard }, portraitKeys), /missing "avatar" front matter for "VANGUARD"/);
  assert.throws(() => checkAvatars({ ...cat, avatars: { ...cat.avatars, VANGUARD: 'nonexistent-avatar' } }, portraitKeys), /not found in PORTRAITS/);
  assert.throws(() => checkAvatars({ ...cat, avatars: { ...cat.avatars, GHOST: 'avatar-motherwolf' } }, portraitKeys), /unknown avatar entry "GHOST"/);
});

test('parallel active features render multi-agent HUD, room, office crew, dashboard summary, and independent per-agent stream silence', () => {
  const app = loadApp({ bridgeToken: 'tok-par' });
  const state = app.getState();
  const ui = app.getUi();
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0', runner: true };
  ui.silenceThresholdMs = 1000;

  const p = state.projects[0];
  const frontend = state.agents.find(a => a.role === 'frontend');
  const backend = state.agents.find(a => a.role === 'backend');
  const qa = state.agents.find(a => a.role === 'qa');
  const candidates = p.features.filter(x => !x.setup);
  const f1 = candidates[0];
  const f2 = candidates[1];

  f1.status = 'running';
  f1.route = [frontend.id, qa.id];
  f1.step = 0;
  f1.currentAgentId = frontend.id;
  f1.branch = 'squad/f01-ui';

  f2.status = 'running';
  f2.route = [backend.id, qa.id];
  f2.step = 0;
  f2.currentAgentId = backend.id;
  f2.branch = 'squad/f02-api';

  const now = Date.now();
  const c1 = app.newConsole({ id: 'run-par-1', label: `${f1.key} · ${frontend.name}`, agentId: frontend.id, featureId: f1.id });
  const c2 = app.newConsole({ id: 'run-par-2', label: `${f2.key} · ${backend.name}`, agentId: backend.id, featureId: f2.id });
  c1.lastActivityAt = now;
  c2.lastActivityAt = now;

  const plain = v => JSON.parse(JSON.stringify(v));
  app.applyRunnerEvent({
    type: 'runner',
    projectId: p.id,
    runner: {
      projectId: p.id,
      phase: 'running',
      paused: false,
      kind: 'sprint',
      sprintId: f1.sprintId,
      label: 'SP-01',
      active: [
        { featureId: f1.id, featureKey: f1.key, runId: 'run-par-1', agentId: frontend.id, step: 0, lastActivityAt: now },
        { featureId: f2.id, featureKey: f2.key, runId: 'run-par-2', agentId: backend.id, step: 0, lastActivityAt: now },
      ],
      lastActivityAt: now,
    },
  });

  assert.equal(app.serverRunnerMode(), true);
  assert.deepEqual(plain(app.activeFeatures(p).map(f => f.id)), [f1.id, f2.id]);
  assert.deepEqual(plain(app.activeAgents(p)), [frontend.id, backend.id]);
  assert.equal(app.agentRunState(frontend, p, undefined, now), 'working');
  assert.equal(app.agentRunState(backend, p, undefined, now), 'working');
  assert.equal(app.agentRunState(qa, p, undefined, now), 'waiting');

  const crew = [frontend, backend, qa].map(a => app.crewStatus(a, p, undefined, now));
  assert.equal(crew.filter(([st]) => st === 'baton').length, 2);
  assert.match(crew[0][1], new RegExp(f1.key));
  assert.match(crew[1][1], new RegExp(f2.key));
  assert.equal(crew[2][0], 'queue');

  const ops = app.officeOps();
  assert.equal(ops.crew.length, 2);
  assert.deepEqual(plain(ops.crew.map(c => c.id)), [frontend.id, backend.id]);

  assert.deepEqual(plain(app.map.lastSet.running.ids), [frontend.id, backend.id]);
  assert.equal(app.map.lastSet.running.states[frontend.id], 'working');
  assert.equal(app.map.lastSet.running.states[backend.id], 'working');
  assert.match(app.roomStatus(), /2 features in parallel/);
  assert.match(app.homeRunHTML(p), /2 features running in parallel worktrees/);

  // Make frontend's stream go silent while backend's stream keeps streaming: only frontend turns 'unknown'
  c1.lastActivityAt = now - 5000;
  ui.serverRunners[p.id].active[0].lastActivityAt = now - 5000;
  c2.lastActivityAt = now - 100;
  ui.serverRunners[p.id].active[1].lastActivityAt = now - 100;

  assert.equal(app.agentRunState(frontend, p, undefined, now), 'unknown');
  assert.equal(app.agentRunState(backend, p, undefined, now), 'working');
  assert.equal(app.runStateOf(p, now), 'unknown', 'overall operation surfaces unknown attention when any parallel stream goes silent');
});

test('worktree branch badge, merge conflict banner, rework conflict prefill, keepRunning normalization, and server room SSE sync', async () => {
  const plain = v => JSON.parse(JSON.stringify(v));
  const calls = [];
  let approveShouldConflict = true;
  const fetchImpl = async (url, init = {}) => {
    calls.push(`${init.method || 'GET'} ${url}`);
    if (url.endsWith('/approve')) {
      if (approveShouldConflict) {
        const errPayload = {
          ok: false,
          conflict: true,
          error: 'Automatic merge failed; fix conflicts and then commit the result.',
          mergeConflict: {
            branch: 'squad/f04-checkout',
            baseBranch: 'main',
            files: ['src/checkout.js', 'src/cart.js'],
            error: 'Automatic merge failed',
          },
        };
        return { ok: false, status: 409, text: async () => JSON.stringify(errPayload), json: async () => errPayload };
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, merged: true }),
        json: async () => ({ ok: true, merged: true }),
      };
    }
    return { ok: true, status: 200, text: async () => '{"ok":true}', json: async () => ({ ok: true }) };
  };

  const app = loadApp({ bridgeToken: 'tok-wt', fetchImpl });
  const state = app.getState();
  const ui = app.getUi();
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0', runner: true };

  // 1) normalizeWorkspace resets running -> ready offline (when routed), but preserves running + branch + mergeConflict with { keepRunning: true }
  const raw = JSON.parse(JSON.stringify(state));
  const rf = raw.projects[0].features.find(x => !x.setup);
  rf.route = [raw.agents.find(a => a.role === 'backend').id];
  rf.status = 'running';
  rf.branch = 'squad/f04-checkout';
  rf.mergeConflict = { branch: 'squad/f04-checkout', baseBranch: 'main', files: ['src/checkout.js'], error: 'Conflict' };
  assert.equal(app.normalizeWorkspace(raw).projects[0].features.find(x => x.id === rf.id).status, 'ready');
  const kept = app.normalizeWorkspace(raw, { keepRunning: true }).projects[0].features.find(x => x.id === rf.id);
  assert.equal(kept.status, 'running');
  assert.equal(kept.branch, 'squad/f04-checkout');
  assert.deepEqual(plain(kept.mergeConflict.files), ['src/checkout.js']);

  // 2) Approving a worktree feature on 409 conflict keeps it in review, populates mergeConflict, and renders banner + rework prefill
  const p = state.projects[0];
  const backend = state.agents.find(a => a.role === 'backend');
  const f = p.features.find(x => !x.setup);
  f.status = 'review';
  f.route = [backend.id];
  f.branch = 'squad/f04-checkout';
  f.mergeConflict = null;
  f.outputs = [{ at: new Date().toISOString(), agentId: backend.id, agentName: backend.name, role: 'Backend', text: 'Implemented checkout.', live: true }];

  app.registerElement('opsFeatures');
  app.registerElement('opsFeatureDetail');
  ui.view = 'projects';
  ui.opsFeature = f.id;

  await app.approveFeature(f.id, true);
  assert.equal(f.status, 'review', '409 merge conflict must keep feature in review');
  assert.deepEqual(plain(f.mergeConflict?.files), ['src/checkout.js', 'src/cart.js']);

  app.render();
  const detailEn = app.getElement('opsFeatureDetail').innerHTML;
  assert.match(detailEn, /squad\/f04-checkout/);
  assert.match(detailEn, /Merge conflict/);
  assert.match(detailEn, /src\/checkout\.js/);
  assert.match(detailEn, /src\/cart\.js/);

  app.setLang('pt-BR');
  app.render();
  assert.match(app.getElement('opsFeatureDetail').innerHTML, /Conflito de merge/);
  app.setLang('en');

  // Rework modal pre-fills conflict resolution notes with the conflicting file list
  app.openReworkModal(f.id);
  assert.match(app.getElement('modalRoot').innerHTML, /src\/checkout\.js, src\/cart\.js/);

  // 3) Once resolved, approving succeeds (200), marks feature done, and clears branch + mergeConflict
  approveShouldConflict = false;
  await app.approveFeature(f.id, true);
  assert.equal(f.status, 'done');
  assert.equal(f.branch, '');
  assert.equal(f.mergeConflict, null);

  // 4) applyServerRoomEvent updates the operation room without echoing back a POST /api/rooms/:id
  const callsBeforeRoom = calls.length;
  app.applyServerRoomEvent({
    type: 'room',
    projectId: p.id,
    seq: 9,
    upserts: [{ id: 'rm1', kind: 'agent', agentId: backend.id, text: 'Worktree merged cleanly.', time: '12:00' }],
    removes: [],
  });
  assert.equal(calls.filter(c => c.includes('/api/rooms/')).length, 0);
  assert.equal(calls.length, callsBeforeRoom);
});

test('regression: adoptServerProject preserves pending debounced and in-flight browser edits and refuses unseen server revs', async () => {
  const puts = [];
  let serverWs = null;
  let serverRev = 'rev-1';
  let releaseInFlightPut = null;

  const fetchImpl = async (url, init = {}) => {
    if (url.startsWith('/api/workspace') && init.method === 'PUT') {
      const base = new URL('http://127.0.0.1' + url).searchParams.get('base');
      const bodyObj = JSON.parse(init.body);
      puts.push({ base, body: bodyObj });
      if (releaseInFlightPut) {
        const wait = releaseInFlightPut;
        releaseInFlightPut = null;
        await wait;
      }
      if (base !== serverRev) {
        return { ok: false, status: 409, json: async () => ({ ok: false, error: 'Conflict', rev: serverRev }) };
      }
      serverRev = 'rev-' + (Number(serverRev.split('-')[1]) + 1);
      serverWs = bodyObj;
      return { ok: true, status: 200, json: async () => ({ ok: true, rev: serverRev, savedAt: '2026-12-28T02:00:00Z' }) };
    }
    if (url === '/api/workspace') {
      return { ok: true, status: 200, json: async () => ({ ok: true, rev: serverRev, savedAt: '2026-12-28T02:00:00Z', workspace: serverWs }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };

  const app = loadApp({ bridgeToken: 'tok-sync', fetchImpl });
  const state = app.getState();
  const ui = app.getUi();
  const ds = app.diskSync;
  ui.bridge = { ...ui.bridge, online: true, checked: true, version: '2.1.0', runner: true };

  const p = state.projects[0];
  serverWs = JSON.parse(JSON.stringify(state));
  Object.assign(ds, { on: true, rev: 'rev-1', last: JSON.stringify(state), json: null, timer: null, busy: false });
  ui.serverRunners[p.id] = { projectId: p.id, phase: 'running', server: true, active: [] };

  // 1) Unflushed browser edit on 250ms debounce timer: server workspace SSE arrives before timer fires
  const initialLast = ds.last;
  state.settings.cityShape = 'planet';
  state.agents[0].description = 'Edited locally in browser';
  app.save();
  assert.notEqual(ds.timer, null, '250ms debounce timer is armed');

  const serverProjV2 = JSON.parse(JSON.stringify(p));
  serverProjV2.features[1].status = 'review';
  serverWs.projects[0] = serverProjV2;
  serverRev = 'rev-2';

  app.adoptServerProject(p.id, serverProjV2, 'rev-2', '2026-12-28T02:00:01Z', 'rev-1');

  assert.notEqual(ds.timer, null, 'pending debounce timer must not be cancelled');
  assert.equal(ds.rev, 'rev-1', 'must not advance rev while local edit is unsaved');
  assert.equal(ds.last, initialLast, 'must not mark unsaved browser edits as diskSync.last');
  assert.equal(app.getState().settings.cityShape, 'planet');
  assert.equal(app.getState().agents[0].description, 'Edited locally in browser');
  assert.equal(app.getState().projects[0].features[1].status, 'review', 'server project update is merged into state');

  // Flushing hits 409 (base=rev-1 vs server rev-2), 3-way merges local edits onto rev-2, and re-queues PUT on base=rev-2
  await app.diskFlush();
  assert.equal(puts.length, 1);
  assert.equal(puts[0].base, 'rev-1');
  assert.notEqual(ds.timer, null, 'conflict resolution re-queued merged local edits onto rev-2');

  await app.diskFlush();
  assert.equal(puts.length, 2);
  assert.equal(puts[1].base, 'rev-2');
  assert.equal(serverRev, 'rev-3');
  assert.equal(serverWs.settings.cityShape, 'planet', 'local setting edit reached the database');
  assert.equal(serverWs.agents[0].description, 'Edited locally in browser', 'local agent edit reached the database');
  assert.equal(serverWs.projects[0].features[1].status, 'review', 'server project progress was preserved');

  // 2) In-flight PUT (`diskSync.busy === true`): server event arrives mid-PUT -> sets `again` without losing edit
  let unblockPut;
  releaseInFlightPut = new Promise(r => { unblockPut = r; });
  app.getState().settings.mapQuality = 'low';
  app.save();
  const flushInFlight = app.diskFlush();
  assert.equal(ds.busy, true);

  const serverProjV4 = JSON.parse(JSON.stringify(app.getState().projects[0]));
  serverProjV4.features[1].branch = 'squad/f01-test';
  app.adoptServerProject(p.id, serverProjV4, 'rev-99', '2026-12-28T02:00:05Z', 'rev-3');
  assert.equal(ds.again, true, 'mid-flight server update keeps follow-up flush scheduled');
  assert.notEqual(ds.rev, 'rev-99', 'must not take server rev while a PUT is in flight');
  unblockPut();
  await flushInFlight;
  assert.equal(ds.busy, false);
  assert.equal(serverWs.settings.mapQuality, 'low');
  assert.equal(serverWs.projects[0].features[1].branch, 'squad/f01-test');

  // 3) Clean tab with unseen rev from another tab (`prevRev !== diskSync.rev`): adopts project in UI without taking unseen `rev`
  ds.timer = null;
  ds.json = null;
  const knownRev = ds.rev;
  const serverProjUnseen = JSON.parse(JSON.stringify(app.getState().projects[0]));
  serverProjUnseen.features[2].status = 'review';
  app.adoptServerProject(p.id, serverProjUnseen, 'rev-50', '2026-12-28T02:00:10Z', 'rev-49');
  assert.equal(app.getState().projects[0].features[2].status, 'review');
  assert.equal(ds.rev, knownRev, 'must not jump over rev-49 from another tab that this tab never saw');
  assert.equal(ds.timer, null, 'idle tab does not emit spurious PUTs');

  // 4) Clean tab with direct `prevRev === diskSync.rev`: advances `rev` and `last` cleanly
  const serverProjDirect = JSON.parse(JSON.stringify(app.getState().projects[0]));
  serverProjDirect.features[2].branch = 'squad/f02-direct';
  app.adoptServerProject(p.id, serverProjDirect, 'rev-next', '2026-12-28T02:00:12Z', knownRev);
  assert.equal(ds.rev, 'rev-next');
  assert.equal(ds.last, JSON.stringify(app.getState()));
});
