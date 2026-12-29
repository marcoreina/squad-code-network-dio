// Bridge integration tests: `node --test tests/`. Uses tests/fake-claude.mjs, so no API calls are made.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync, realpathSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let PORT = 0;
let BASE = '';
const tmp = prefix => mkdtempSync(path.join(tmpdir(), prefix));
const home = tmp('squad-home-');
const workdir = tmp('squad-work-');
// The server's own temp folder (squad-code-*) goes inside this one, so tests can reach it and nothing leaks into %TEMP%.
const tempRoot = tmp('squad-tmp-');
// Per-project folders go here instead of ./projects in the repo.
const projectsRoot = tmp('squad-projects-');
// The SQLite database (squad.db) goes here instead of ./data in the repo.
const dataRoot = tmp('squad-data-');
const extraDirs = [], bridges = [];
let server, token;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Starts a bridge on its own port with `dataDir` as the database folder; several starts on one folder test restarts. */
async function startBridge(dataDir, port, extraEnv = {}) {
  const autoPort = port === undefined;
  if (autoPort) port = await freePort();
  const proc = spawn(process.execPath, [path.join(ROOT, 'server.js'), '--port', String(port)], {
    cwd: workdir,
    env: { ...process.env, TEMP: tempRoot, TMP: tempRoot, TMPDIR: tempRoot, SQUAD_HOME: home, SQUAD_PROJECTS_DIR: projectsRoot, SQUAD_DATA_DIR: dataDir, SQUAD_CLAUDE_BIN: path.join(ROOT, 'tests', 'fake-claude.mjs'), SQUAD_PRINT_TOKEN: '1', ...extraEnv },
  });
  let out = '';
  const tok = await new Promise((resolve, reject) => {
    proc.stdout.on('data', d => { out += d; const m = out.match(/TOKEN=(\w+)/); if (m) resolve(m[1]); });
    proc.stderr.on('data', d => { out += d; });
    proc.on('exit', code => reject(new Error(`server exited ${code}\n${out}`)));
    setTimeout(() => reject(new Error(`server start timeout\n${out}`)), 10000);
  });
  const base = `http://127.0.0.1:${port}`;
  const b = {
    proc, port, token: tok, base, out: () => out,
    api: (p, init = {}) => fetch(base + p, { ...init, headers: { 'content-type': 'application/json', 'x-squad-token': tok, ...(init.headers || {}) } }),
    // Windows: a hard kill (no shutdown), like closing the terminal.
    stop: async () => { if (proc.exitCode === null) { const exited = new Promise(r => proc.once('exit', r)); proc.kill(); await exited; } },
  };
  bridges.push(b);
  return b;
}

before(async () => {
  PORT = await freePort();
  BASE = `http://127.0.0.1:${PORT}`;
  const b = await startBridge(dataRoot, PORT);
  server = b.proc; token = b.token;
});
after(async () => {
  for (const b of bridges) await b.stop();
  // Windows may keep the dirs busy for a moment after the process exits.
  for (const dir of [home, workdir, tempRoot, projectsRoot, dataRoot, ...extraDirs]) { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
});

const api = (p, init = {}) => fetch(BASE + p, { ...init, headers: { 'content-type': 'application/json', 'x-squad-token': token, ...(init.headers || {}) } });

async function collect(runId, base = BASE, tok = token) {
  const res = await fetch(`${base}/api/runs/${runId}/events?token=${tok}`);
  const text = await res.text();
  return text.split('\n').filter(l => l.startsWith('data: ')).map(l => JSON.parse(l.slice(6)));
}
const pageTag = (html, id) => JSON.parse(html.match(new RegExp(`<script type="application/json" id="${id}">(.*?)</script>`, 's'))[1]);
const page = async (base = BASE) => (await fetch(base + '/')).text();

test('serves index with injected token', async () => {
  const html = await (await fetch(BASE + '/')).text();
  assert.match(html, new RegExp(`name="squad-bridge-token" content="${token}"`));
});

test('rejects missing token and foreign origin', async () => {
  assert.equal((await fetch(BASE + '/api/health')).status, 401);
  assert.equal((await api('/api/health', { headers: { origin: 'http://evil.example' } })).status, 403);
});

test('health reports fake claude version', async () => {
  const body = await (await api('/api/health')).json();
  assert.equal(body.ok, true);
  assert.match(body.claudeVersion, /9\.9\.9/);
  assert.equal(body.projectsDir, realpathSync.native(projectsRoot));
});

test('project runs get their own folder under the projects root, without the app CLAUDE.md or an enclosing git repo', async () => {
  const folder = 'op-001-atlas-commerce', dir = path.join(projectsRoot, folder);
  assert.equal(existsSync(dir), false);
  // The projects root inside a git repository, like projects/ inside a clone of this app.
  let git = true;
  try { execFileSync('git', ['init', '-q', projectsRoot], { stdio: 'ignore' }); } catch { git = false; }
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'build it GITCHECK', options: { project: folder, cwd: workdir } }) });
  assert.equal(res.status, 201, await res.clone().text());
  const { runId, args, cwd } = await res.json();
  assert.ok(existsSync(dir));
  assert.equal(cwd, realpathSync.native(dir));
  assert.equal(args[args.indexOf('--settings') + 1], '<settings-file>');
  const events = await collect(runId);
  const init = events.find(e => e.type === 'system' && e.subtype === 'init');
  assert.equal(init.cwd, realpathSync.native(dir));
  assert.ok(init.settings.claudeMdExcludes.includes(realpathSync.native(path.join(ROOT, 'CLAUDE.md')).replace(/\\/g, '/')));
  assert.equal(init.settings.permissions.blockReadsOutsideWorkingDirectories, true);
  // The folder is its own repository and git stops at the projects root: the agents' git commands never reach the enclosing one.
  assert.ok(init.gitCeiling.split(path.delimiter).includes(realpathSync.native(projectsRoot)));
  if (git) {
    assert.ok(existsSync(path.join(dir, '.git')));
    assert.equal(path.resolve(init.gitTop).toLowerCase(), realpathSync.native(dir).toLowerCase());
  }
  rmSync(path.join(projectsRoot, '.git'), { recursive: true, force: true });
  assert.equal(events.at(-1).status, 'done');
  // Runs without a project keep the plain cwd, no extra settings and no git ceiling.
  const plain = await (await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { cwd: workdir } }) })).json();
  assert.ok(!plain.args.includes('--settings'));
  const plainInit = (await collect(plain.runId)).find(e => e.type === 'system' && e.subtype === 'init');
  assert.equal(plainInit.gitCeiling, process.env.GIT_CEILING_DIRECTORIES || null);
  // Neither a project nor a folder: refused, never run in the bridge's own folder.
  const none = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: {} }) });
  assert.equal(none.status, 400);
  assert.match((await none.json()).error, /project folder/i);
});

test('squad colleagues go to claude as an --agents file, with forwarded subagent text on request', async () => {
  const agents = { argus: { description: 'ARGUS, architect. Call for architecture decisions ✓', prompt: 'You are ARGUS ✓', tools: ['Read', 'Grep'], model: 'haiku', effort: 'low', color: 'ignored' }, echo: { description: 'ECHO, QA.' } };
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'implement', options: { cwd: workdir, agents, forwardSubagents: true, tools: ['Read', 'Agent'] } }) });
  assert.equal(res.status, 201, await res.clone().text());
  const { runId, args } = await res.json();
  assert.equal(args[args.indexOf('--agents') + 1], '<agents-file>');
  assert.ok(args.includes('--forward-subagent-text'));
  const events = await collect(runId);
  const init = events.find(e => e.type === 'system' && e.subtype === 'init');
  assert.equal(init.foregroundAgents, true, 'colleague calls must run in the foreground');
  assert.deepEqual(init.agents, { argus: { description: agents.argus.description, prompt: 'You are ARGUS ✓', tools: ['Read', 'Grep'], model: 'haiku', effort: 'low' }, echo: { description: 'ECHO, QA.', prompt: '' } });
  const call = events.find(e => e.type === 'assistant' && e.message.content.some(b => b.type === 'tool_use' && b.name === 'Agent'));
  assert.equal(call.message.content.find(b => b.name === 'Agent').input.subagent_type, 'argus');
  assert.ok(events.some(e => e.type === 'assistant' && e.parent_tool_use_id === 'call-1'));
  assert.ok(events.some(e => e.type === 'user' && e.message.content.some(b => b.type === 'tool_result' && b.tool_use_id === 'call-1')));
  assert.equal(events.at(-1).status, 'done');
  // The temp file is removed when the run ends (asynchronously, right after the stream closes).
  const tmp = path.join(tempRoot, readdirSync(tempRoot).find(d => d.startsWith('squad-code-')));
  const left = () => readdirSync(tmp).filter(f => f.endsWith('.agents.json'));
  for (let i = 0; i < 20 && left().length; i++) await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(left(), []);
  // forwardSubagents only with true.
  const plain = await (await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { cwd: workdir, agents: { argus: agents.argus }, forwardSubagents: 'yes' } }) })).json();
  assert.ok(plain.args.includes('--agents') && !plain.args.includes('--forward-subagent-text'));
  const plainEvents = await collect(plain.runId);
  assert.ok(!plainEvents.some(e => e.parent_tool_use_id));
});

test('rejects invalid squad agent definitions', async () => {
  const many = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`a${i}`, { description: 'x' }]));
  for (const agents of [[], 'argus', { 'Bad Key': { description: 'x' } }, { argus: 'x' }, { argus: {} }, { argus: { description: 'x', tools: ['Bash; rm'] } }, { argus: { description: 'x', model: 'a b' } }, { argus: { description: 'x', effort: 'turbo' } }, many]) {
    const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { cwd: workdir, agents } }) });
    assert.equal(res.status, 400, JSON.stringify(agents).slice(0, 80));
  }
});

test('rejects project folder names that are not plain slugs', async () => {
  for (const project of ['../escape', 'a/b', 'a\\b', 'CON', 'con', 'Op-001', '-x', 'a.b', 'x'.repeat(81)]) {
    const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { project } }) });
    assert.equal(res.status, 400, project);
  }
  assert.ok(!existsSync(path.join(path.dirname(projectsRoot), 'escape')));
  assert.deepEqual(readdirSync(projectsRoot).filter(d => d !== 'op-001-atlas-commerce'), []);
});

test('run streams events and final result with system prompt and flags', async () => {
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'hello agent', systemPrompt: 'be brief', options: { cwd: workdir, model: 'haiku', permissionMode: 'acceptEdits', allowedTools: ['Read', 'Bash(git *)'] } }) });
  assert.equal(res.status, 201);
  const { runId, args } = await res.json();
  assert.ok(args.includes('--permission-mode') && args.includes('acceptEdits'));
  const events = await collect(runId);
  const init = events.find(e => e.type === 'system' && e.subtype === 'init');
  assert.equal(init.model, 'haiku');
  assert.equal(init.foregroundAgents, false);
  assert.ok(events.some(e => e.type === 'assistant'));
  const exit = events.at(-1);
  assert.equal(exit.type, 'exit');
  assert.equal(exit.status, 'done');
  assert.equal(exit.result, 'ECHO:hello agent|SYS:be brief');
  assert.equal(exit.costUsd, 0.001);
});

test('partial streams text deltas only when asked (chat runs)', async () => {
  const run = async options => { const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'chat', options: { cwd: workdir, ...options } }) }); assert.equal(res.status, 201); const { runId, args } = await res.json(); return { args, events: await collect(runId) }; };
  const live = await run({ partial: true, tools: [], permissionMode: 'dontAsk' });
  assert.ok(live.args.includes('--include-partial-messages'));
  const deltas = live.events.filter(e => e.type === 'stream_event' && e.event?.delta?.type === 'text_delta').map(e => e.event.delta.text);
  assert.equal(deltas.join(''), 'working');
  assert.equal(live.events.at(-1).status, 'done');
  const plain = await run({ partial: 'yes' });
  assert.ok(!plain.args.includes('--include-partial-messages'));
  assert.ok(!plain.events.some(e => e.type === 'stream_event'));
});

test('recreates its temp folder when it disappears', async () => {
  // OS temp cleanup can remove the (usually empty) folder while the bridge keeps running.
  const dirs = readdirSync(tempRoot).filter(d => d.startsWith('squad-code-'));
  assert.equal(dirs.length, 1);
  rmSync(path.join(tempRoot, dirs[0]), { recursive: true, force: true });
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'still there?', systemPrompt: 'soul of the agent', options: { cwd: workdir } }) });
  assert.equal(res.status, 201, await res.clone().text());
  const exit = (await collect((await res.json()).runId)).at(-1);
  assert.equal(exit.status, 'done');
  assert.equal(exit.result, 'ECHO:still there?|SYS:soul of the agent');
});

test('failed run reports error', async () => {
  const { runId } = await (await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'FAIL please', options: { cwd: workdir } }) })).json();
  const exit = (await collect(runId)).at(-1);
  assert.equal(exit.status, 'error');
  assert.equal(exit.isError, true);
});

test('cancel kills a running process without waiting 60s', async () => {
  const { runId } = await (await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'SLEEP', options: { cwd: workdir } }) })).json();
  const pending = collect(runId);
  await new Promise(r => setTimeout(r, 400));
  const t0 = Date.now();
  await api(`/api/runs/${runId}/cancel`, { method: 'POST' });
  const exit = (await pending).at(-1);
  assert.equal(exit.status, 'cancelled');
  assert.ok(Date.now() - t0 < 10000, `cancel took too long: ${Date.now() - t0}ms`);
});

test('rejects invalid options', async () => {
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { cwd: workdir, permissionMode: 'yolo' } }) });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /permission/i);
  const res2 = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { cwd: workdir, allowedTools: ['Bash; rm -rf /'] } }) });
  assert.equal(res2.status, 400);
  assert.match((await res2.json()).error, /tool/i);

  const resBadResume = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'x', options: { cwd: workdir, resume: 'bad;session' } }) });
  assert.equal(resBadResume.status, 400);
  assert.match((await resBadResume.json()).error, /--resume/);

  const resResume = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'continue', options: { cwd: workdir, resume: 'fake-session-123' } }) });
  assert.equal(resResume.status, 201);
  const events = await collect((await resResume.json()).runId);
  const init = events.find(e => e.type === 'system' && e.subtype === 'init');
  const idx = init.args.indexOf('--resume');
  assert.ok(idx > -1 && init.args[idx + 1] === 'fake-session-123');
});

test('settings.json read/write with backup (user and project scope)', async () => {
  const empty = await (await api('/api/claude/settings?scope=user')).json();
  assert.equal(empty.exists, false);
  let res = await api('/api/claude/settings?scope=user', { method: 'PUT', body: JSON.stringify({ text: '{"model":"sonnet"}' }) });
  assert.equal((await res.json()).backup, null);
  res = await api('/api/claude/settings?scope=user', { method: 'PUT', body: JSON.stringify({ text: '{"model":"opus"}' }) });
  const saved = await res.json();
  assert.ok(saved.backup && existsSync(saved.backup));
  assert.deepEqual(JSON.parse(readFileSync(path.join(home, '.claude', 'settings.json'), 'utf8')), { model: 'opus' });
  assert.deepEqual(JSON.parse(readFileSync(saved.backup, 'utf8')), { model: 'sonnet' });

  res = await api(`/api/claude/settings?scope=project&cwd=${encodeURIComponent(workdir)}`, { method: 'PUT', body: JSON.stringify({ text: '{"permissions":{"allow":["Read"]}}' }) });
  assert.equal(res.status, 200);
  assert.ok(existsSync(path.join(workdir, '.claude', 'settings.json')));

  // A project folder that has no run yet: reading does not create it, saving does.
  const fresh = await (await api('/api/claude/settings?scope=local&project=op-002-store')).json();
  assert.equal(fresh.exists, false);
  assert.equal(existsSync(path.join(projectsRoot, 'op-002-store')), false);
  res = await api('/api/claude/settings?scope=project&project=op-002-store', { method: 'PUT', body: JSON.stringify({ text: '{"model":"haiku"}' }) });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(readFileSync(path.join(projectsRoot, 'op-002-store', '.claude', 'settings.json'), 'utf8')), { model: 'haiku' });
  assert.equal((await api('/api/claude/settings?scope=project&project=..%2Fx')).status, 400);

  res = await api('/api/claude/settings?scope=user', { method: 'PUT', body: JSON.stringify({ text: '[1,2]' }) });
  assert.equal(res.status, 400);
  res = await api('/api/claude/settings?scope=user', { method: 'PUT', body: JSON.stringify({ text: '{bad' }) });
  assert.equal(res.status, 400);

  // project/local scopes must require an explicit project or absolute cwd (never fall back to process.cwd()).
  for (const scope of ['project', 'local']) {
    const getMissing = await api(`/api/claude/settings?scope=${scope}`);
    assert.equal(getMissing.status, 400);
    assert.match((await getMissing.json()).error, /project or cwd/i);
    assert.equal((await api(`/api/claude/settings?scope=${scope}&cwd=%20%20`)).status, 400);
    assert.equal((await api(`/api/claude/settings?scope=${scope}&cwd=.`)).status, 400);
    assert.equal((await api(`/api/claude/settings?scope=${scope}&cwd=..`)).status, 400);
    const putRelative = await api(`/api/claude/settings?scope=${scope}&cwd=.`, { method: 'PUT', body: JSON.stringify({ text: '{"model":"sonnet"}' }) });
    assert.equal(putRelative.status, 400);
    const putMissing = await api(`/api/claude/settings?scope=${scope}`, { method: 'PUT', body: JSON.stringify({ text: '{"model":"sonnet"}' }) });
    assert.equal(putMissing.status, 400);
    const blankProjectValidCwd = await api(`/api/claude/settings?scope=${scope}&project=%20%20&cwd=${encodeURIComponent(workdir)}`);
    assert.equal(blankProjectValidCwd.status, 200);
  }
});

test('workspace is saved in SQLite, injected into the page and guarded against stale writes', async () => {
  // No database yet: the page is told to ask how to start, and nothing reaches the disk before that.
  let tag = pageTag(await page(), 'squad-disk');
  assert.equal(tag.workspace, null);
  assert.equal(tag.rev, '');
  assert.equal(tag.setup, true);
  assert.equal(path.basename(tag.path), 'squad.db');
  assert.equal((await (await api('/api/workspace')).json()).exists, false);
  assert.equal((await (await api('/api/health')).json()).dbReady, false);
  const ws = { version: 2, agents: [], projects: [{ id: 'p1', name: 'Atlas </script><b>x</b> $& $1' }], squads: [] };
  assert.equal((await api('/api/workspace?base=', { method: 'PUT', body: JSON.stringify(ws) })).status, 503);
  assert.equal((await api('/api/workspace/snapshots')).status, 503);
  assert.equal((await api('/api/setup', { method: 'POST', body: JSON.stringify({ version: 2, agents: [], projects: [] }) })).status, 400);
  assert.equal(existsSync(path.join(dataRoot, 'squad.db')), false);

  // The page creates it with the workspace the person chose; a second setup is refused.
  let res = await api('/api/setup', { method: 'POST', body: JSON.stringify(ws) });
  assert.equal(res.status, 201, await res.clone().text());
  const first = await res.json();
  assert.match(first.rev, /^[0-9a-f]{16}$/);
  assert.equal(path.basename(first.path), 'squad.db');
  assert.ok(existsSync(path.join(dataRoot, 'squad.db')));
  assert.deepEqual((await (await api('/api/workspace')).json()).workspace, ws);
  assert.equal((await api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 409);
  assert.equal((await (await api('/api/health')).json()).dbReady, true);

  // The page boots from the saved copy; `<` is escaped and replacement patterns are kept verbatim.
  const html = await page();
  assert.ok(!html.includes('</script><b>'));
  tag = pageTag(html, 'squad-disk');
  assert.deepEqual(tag.workspace, ws);
  assert.equal(tag.rev, first.rev);
  assert.equal(tag.setup, false);
  const meta = await (await api('/api/workspace?meta=1')).json();
  assert.equal(meta.rev, first.rev);
  assert.equal('workspace' in meta, false);

  // A write built on an older rev (a stale tab) is refused; the current rev is accepted and only the new row is written.
  const next = { ...ws, projects: [...ws.projects, { id: 'p2', name: 'New operation ✓' }] };
  res = await api('/api/workspace?base=0000000000000000', { method: 'PUT', body: JSON.stringify(next) });
  assert.equal(res.status, 409);
  assert.equal((await res.json()).rev, first.rev);
  assert.deepEqual((await (await api('/api/workspace')).json()).workspace, ws);
  res = await api(`/api/workspace?base=${first.rev}`, { method: 'PUT', body: JSON.stringify(next) });
  assert.equal(res.status, 200);
  const second = await res.json();
  assert.notEqual(second.rev, first.rev);
  assert.equal(second.changes, 1);
  assert.deepEqual((await (await api('/api/workspace')).json()).workspace, next);
  // The first overwrite of this bridge start keeps the previous workspace as a version.
  const versions = async () => (await (await api('/api/workspace/snapshots')).json()).snapshots;
  let list = await versions();
  assert.equal(list.length, 1);
  assert.equal(list[0].origin, 'disk');
  assert.deepEqual((await (await api(`/api/workspace/snapshots/${list[0].id}`)).json()).workspace, ws);

  // Same content again: nothing is rewritten and the rev stays.
  res = await (await api(`/api/workspace?base=${second.rev}`, { method: 'PUT', body: JSON.stringify(next) })).json();
  assert.equal(res.unchanged, true);
  assert.equal(res.rev, second.rev);

  // force skips the rev check and keeps the overwritten version.
  res = await api('/api/workspace?force=1', { method: 'PUT', body: JSON.stringify(ws) });
  assert.equal(res.status, 200);
  list = await versions();
  assert.equal(list.length, 2);
  assert.deepEqual((await (await api(`/api/workspace/snapshots/${list[0].id}`)).json()).workspace, next);

  // A browser copy becomes a version without touching the workspace.
  res = await api('/api/workspace/backups', { method: 'POST', body: JSON.stringify(next) });
  assert.equal(res.status, 201);
  const kept = (await res.json()).id;
  list = await versions();
  assert.equal(list.find(s => s.id === kept).origin, 'browser');
  assert.deepEqual((await (await api(`/api/workspace/snapshots/${kept}`)).json()).workspace, next);
  assert.deepEqual((await (await api('/api/workspace')).json()).workspace, ws);
  assert.equal((await api('/api/workspace/snapshots/99999')).status, 404);

  // Anything that is not a v2 workspace is refused.
  for (const bad of [{}, { version: 1, agents: [], projects: [{}] }, { version: 2, agents: [], projects: [] }, [1]]) {
    res = await api('/api/workspace?force=1', { method: 'PUT', body: JSON.stringify(bad) });
    assert.equal(res.status, 400);
  }
  assert.equal((await fetch(BASE + '/api/workspace')).status, 401);
});

test('workspace rows round-trip byte for byte and diffs touch only what changed', async () => {
  const at = i => new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
  const ws = {
    version: 2, extraTop: { kept: true },
    agents: [{ id: 'a1', name: 'VANGUARD', role: 'commander', tools: ['Read'], hex: { q: 0, r: 0 }, futureField: [1, { x: 2 }] }, { id: 'a1', name: 'DUP', role: 'qa' }, { name: 'NO ID', role: 'po' }],
    conventionLibrary: { templates: [{ id: 't1', name: 'Base', content: 'x' }], subsets: [] },
    squads: [{ id: 's1', name: 'ALPHA', commanderId: 'a1', operatorIds: ['a1'], agentIds: ['a1'] }],
    projects: [
      { id: 'p1', code: 'OP-001', name: 'One', adrs: [{ title: 'No id', content: '## Context' }], sprints: [{ id: 'sp1', name: 'Sprint 01' }],
        features: [{ id: 'f1', key: 'F01', title: 'Login', status: 'done', route: ['a1'], outputs: [{ agentId: 'a1', at: at(1), text: 'ok' }, { agentId: 'a1', at: at(1), text: 'same instant' }] }],
        logs: Array.from({ length: 500 }, (_, i) => ({ id: 'event-' + i, at: at(i), agentId: null, type: 'system', message: 'log ' + i, simulated: true })),
        handoffs: [{ id: 'h1', at: at(2), from: 'a1', to: 'a1', featureId: 'f1', context: 'ctx' }], settingsLike: null },
      { id: 'p2', name: 'No children' },
    ],
    projectId: 'p1', settings: { motion: true, runtime: { mode: 'claude' } },
  };
  const put = async (body, q = 'force=1') => (await api(`/api/workspace?${q}`, { method: 'PUT', body: JSON.stringify(body) })).json();
  const get = async () => (await (await api('/api/workspace')).json()).workspace;
  let res = await put(ws);
  assert.equal(res.ok, true);
  assert.equal(JSON.stringify(await get()), JSON.stringify(ws));

  // A capped log: one entry in, the first one out. Two row changes, not 500.
  const capped = structuredClone(ws);
  capped.projects[0].logs.push({ id: 'event-500', at: at(500), agentId: null, type: 'system', message: 'log 500', simulated: true });
  capped.projects[0].logs.shift();
  res = await put(capped, `base=${res.rev}`);
  assert.equal(res.changes, 2);
  assert.equal(JSON.stringify(await get()), JSON.stringify(capped));

  // Reordering features and editing one field.
  const moved = structuredClone(capped);
  moved.projects.reverse();
  moved.agents[0].name = 'VANGUARD II';
  res = await put(moved, `base=${res.rev}`);
  assert.ok(res.changes >= 3 && res.changes <= 4, `changes=${res.changes}`);
  assert.equal(JSON.stringify(await get()), JSON.stringify(moved));

  // Generated columns make the entities queryable with plain SQL.
  const db = new Database(path.join(dataRoot, 'squad.db'), { readonly: true });
  try {
    assert.deepEqual(db.prepare('SELECT name, role FROM agents ORDER BY pos').all().map(r => `${r.name}/${r.role}`), ['VANGUARD II/commander', 'DUP/qa', 'NO ID/po']);
    assert.equal(db.prepare("SELECT title FROM features WHERE status = 'done'").pluck().get(), 'Login');
    assert.equal(db.prepare('SELECT count(*) FROM logs').pluck().get(), 500);
    assert.equal(db.prepare('SELECT count(*) FROM feature_outputs').pluck().get(), 2);
  } finally { db.close(); }
});

test('a second bridge on a port in use explains it and leaves the database alone', async () => {
  const dir = tmp('squad-busy-'); extraDirs.push(dir);
  // Opening this empty squad.db would write the schema into it.
  const file = path.join(dir, 'squad.db');
  writeFileSync(file, '');
  await assert.rejects(startBridge(dir, PORT), err => /server exited 1/.test(err.message) && /port \d+ is already in use/.test(err.message));
  assert.deepEqual(readdirSync(dir), ['squad.db']);
  assert.equal(readFileSync(file).length, 0);
  assert.equal((await api('/api/health')).status, 200);
});

test('a leftover workspace.json does not create a database at start', async () => {
  const dir = tmp('squad-leftover-'); extraDirs.push(dir);
  writeFileSync(path.join(dir, 'workspace.json'), JSON.stringify({ version: 2, agents: [], projects: [{ id: 'p1', name: 'Old' }], squads: [] }));
  const b = await startBridge(dir);
  assert.equal((await (await b.api('/api/health')).json()).dbReady, false);
  assert.deepEqual(readdirSync(dir), ['workspace.json']);
  await b.stop();
});

test('run history survives a restart; a run cut by a closed bridge comes back interrupted, not cancelled', async () => {
  const dir = tmp('squad-runs-'); extraDirs.push(dir);
  let b = await startBridge(dir);
  let res = await b.api('/api/setup', { method: 'POST', body: JSON.stringify({ version: 2, agents: [], projects: [{ id: 'p1', name: 'History ✓' }], squads: [] }) });
  assert.equal(res.status, 201);
  res = await b.api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'hello', label: 'step', options: { cwd: workdir, partial: true }, meta: { projectId: 'p1', agentId: 'agent-x', featureId: 'f1', kind: 'step', other: 'x' } }) });
  assert.equal(res.status, 201);
  const done = (await res.json()).runId;
  const live = await collect(done, b.base, b.token);
  assert.equal(live.at(-1).type, 'exit');
  res = await b.api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'SLEEP', options: { cwd: workdir }, meta: { projectId: 'p1', kind: 'chat' } }) });
  const cut = (await res.json()).runId;
  await new Promise(r => setTimeout(r, 700)); // the first events reach the database
  await b.stop();

  b = await startBridge(dir);
  const list = (await (await b.api('/api/runs?projectId=p1')).json()).runs;
  assert.deepEqual(list.map(r => r.id).sort(), [done, cut].sort());
  const first = list.find(r => r.id === done);
  assert.equal(first.status, 'done');
  assert.equal(first.agentId, 'agent-x');
  assert.equal(first.kind, 'step');
  assert.equal(first.costUsd, 0.001);
  assert.equal(list.find(r => r.id === cut).status, 'interrupted');
  // Replay from the database: the same events, without the partial text deltas.
  const replay = await collect(done, b.base, b.token);
  assert.deepEqual(replay.map(e => e.type), live.filter(e => e.type !== 'stream_event').map(e => e.type));
  assert.ok(live.some(e => e.type === 'stream_event'));
  const cutEvents = await collect(cut, b.base, b.token);
  assert.equal(cutEvents.at(-1).type, 'exit');
  assert.equal(cutEvents.at(-1).status, 'interrupted');
  assert.equal(cutEvents.at(-1).error, 'The bridge was closed during execution.');
  assert.equal(cutEvents.some(e => e.subtype === 'cancel'), false);
  try { process.kill(cutEvents.find(e => e.subtype === 'spawned').pid); } catch {}
  const detail = await (await b.api(`/api/runs/${done}`)).json();
  assert.equal(detail.run.status, 'done');
  assert.equal(detail.result.costUsd, 0.001);
  assert.equal((await b.api('/api/runs/nope')).status, 404);
  await b.stop();
});

test('operation room messages are saved incrementally, trimmed and handed to the page', async () => {
  const ws = { version: 2, agents: [{ id: 'a1', name: 'VANGUARD', role: 'commander' }], projects: [{ id: 'p1', name: 'One', features: [{ id: 'f1', title: 'Login' }] }], squads: [] };
  assert.equal((await api('/api/workspace?force=1', { method: 'PUT', body: JSON.stringify(ws) })).status, 200);
  const msgs = Array.from({ length: 820 }, (_, i) => ({ id: 'rm' + (i + 1), at: new Date().toISOString(), kind: 'say', agentId: 'a1', text: 'm' + (i + 1) }));
  const room = body => api('/api/rooms/p1', { method: 'POST', body: JSON.stringify(body) });
  assert.equal((await room({ seq: 410, upserts: msgs.slice(0, 410) })).status, 200);
  assert.equal((await room({ seq: 820, upserts: msgs.slice(410) })).status, 200);
  // Invalid ids and kinds are ignored; one update, one removal and a long baton (cut to what the room shows).
  assert.equal((await (await room({ upserts: [{ id: 'x1', kind: 'say' }, { id: 'rm9999', kind: 'evil' }] })).json()).saved, 0);
  await room({ seq: 821, upserts: [{ ...msgs[819], text: 'edited' }, { id: 'rm821', at: new Date().toISOString(), kind: 'baton', from: 'a1', to: null, text: 'x'.repeat(20000) }], removes: ['rm819'] });
  assert.equal((await api('/api/rooms/..%2Fx', { method: 'POST', body: '{}' })).status, 400);

  const db = new Database(path.join(dataRoot, 'squad.db'), { readonly: true });
  try { assert.equal(db.prepare("SELECT count(*) FROM room_messages WHERE project_id = 'p1'").pluck().get(), 800); } finally { db.close(); }
  const r = pageTag(await page(), 'squad-memory').rooms.p1;
  assert.equal(r.seq, 821);
  assert.equal(r.messages.length, 200);
  assert.equal(r.messages.at(-1).id, 'rm821');
  assert.equal(r.messages.at(-1).text.length, 8001);
  assert.equal(r.messages.find(m => m.id === 'rm820').text, 'edited');
  assert.equal(r.messages.some(m => m.id === 'rm819'), false);
});

test('chats are saved per kind, capped and swept when their feature is gone', async () => {
  const msgs = n => Array.from({ length: n }, (_, i) => ({ id: 'm' + (i + 1), at: Date.now(), role: i % 2 ? 'agent' : 'user', text: 'msg ' + (i + 1) }));
  const put = (kind, key, data, projectId = 'p1') => api(`/api/chats/${kind}/${encodeURIComponent(key)}`, { method: 'PUT', body: JSON.stringify({ projectId, data }) });
  assert.equal((await put('agent', 'a1', { seq: 310, greeting: 'hi', focus: null, messages: msgs(310) })).status, 200);
  assert.equal((await put('feature', 'f1', { seq: 2, greeting: 'hello ✓', messages: msgs(2) })).status, 200);
  assert.equal((await put('doc', 'p1:kickoff:a1+a2', { seq: 1, greeting: 'good morning', greetings: { a1: 'hi' }, since: 0, messages: msgs(1) })).status, 200);
  assert.equal((await put('feature', 'gone', { seq: 1, messages: msgs(1) })).status, 200);
  assert.equal((await put('evil', 'a1', { messages: [] })).status, 400);
  assert.equal((await put('agent', '../a1', { messages: [] })).status, 400);
  assert.equal((await put('agent', 'a1', { greeting: 'no messages' })).status, 400);

  let chats = pageTag(await page(), 'squad-memory').chats;
  assert.equal(chats.agent.a1.messages.length, 300);
  assert.equal(chats.agent.a1.messages[0].id, 'm11');
  assert.equal(chats.agent.a1.greeting, 'hi');
  assert.equal(chats.feature.f1.messages.length, 2);
  assert.deepEqual(chats.doc['p1:kickoff:a1+a2'].greetings, { a1: 'hi' });
  assert.equal(chats.feature.gone, undefined); // no feature 'gone' in the workspace
  assert.equal((await api('/api/chats/agent/a1', { method: 'DELETE' })).status, 200);
  chats = pageTag(await page(), 'squad-memory').chats;
  assert.equal(chats.agent.a1, undefined);
});

test('claude models endpoint reads live account models, caches them, and refreshes on account change or ?refresh=1', async () => {
  const first = await (await api('/api/claude/models')).json();
  assert.equal(first.ok, true);
  assert.ok(Array.isArray(first.models) && first.models.length >= 2);
  assert.equal(first.models.some(m => m.value === 'fable' && m.displayName === 'Fable 5.2'), true);
  assert.equal(first.account?.email, 'test@example.com');
  assert.equal(first.cached, false);

  // Subsequent call uses cache
  const second = await (await api('/api/claude/models')).json();
  assert.equal(second.cached, true);

  // Changing ~/.claude/settings.json invalidates the cache automatically (account/provider change)
  await api('/api/claude/settings?scope=user', { method: 'PUT', body: JSON.stringify({ text: '{"model":"fable"}' }) });
  const afterSettings = await (await api('/api/claude/models')).json();
  assert.equal(afterSettings.cached, false);

  // Explicit refresh bypasses cache
  const forced = await (await api('/api/claude/models?refresh=1')).json();
  assert.equal(forced.cached, false);
});

test('memoryExcludesFor omits broad tail globs near drive root and includes them for deep paths', () => {
  const before = readdirSync(tmpdir()).filter(n => n.startsWith('squad-code-')).length;
  const { memoryExcludesFor } = createRequire(import.meta.url)('../server.js');
  const after = readdirSync(tmpdir()).filter(n => n.startsWith('squad-code-')).length;
  assert.equal(after, before, 'importing server.js must not create a temp folder');
  for (const shallow of ['C:/', 'C:/app', '/', '/app']) {
    const out = memoryExcludesFor(shallow);
    assert.equal(out.some(p => p.startsWith('**/')), false, `shallow root "${shallow}" must not emit **/ tail globs`);
  }
  assert.ok(memoryExcludesFor('C:/').includes('C:/CLAUDE.md'));
  if (process.platform !== 'win32') assert.ok(memoryExcludesFor('/').includes('/CLAUDE.md'));

  const winDeep = memoryExcludesFor('C:/Users/marco/app');
  assert.ok(winDeep.includes('C:/Users/marco/app/CLAUDE.md'));
  assert.ok(winDeep.includes('**/marco/app/CLAUDE.md'));

  const posixDeep = memoryExcludesFor('/home/u/app');
  assert.ok(posixDeep.includes('**/u/app/CLAUDE.md'));
});

test('killTree terminates a sleeping child process promptly', async () => {
  const { killTree } = createRequire(import.meta.url)('../server.js');
  // No-op on null or already-exited child.
  killTree(null);
  killTree({ exitCode: 0, killed: false, kill() { throw new Error('should not be called'); } });

  // Windows taskkill failure falls back to child.kill().
  let fallbackKilled = false;
  killTree(
    { pid: 99999, exitCode: null, killed: false, kill() { fallbackKilled = true; } },
    { win: true, execFileFn: (_cmd, _args, _opts, cb) => cb(new Error('taskkill failed')) },
  );
  assert.equal(fallbackKilled, true, 'Windows taskkill error should trigger child.kill() fallback');

  // POSIX path sends SIGTERM then escalates SIGKILL to the process group even if leader exits.
  const signals = [];
  const fakePosixChild = { pid: 4242, exitCode: null, killed: false, kill() {} };
  killTree(fakePosixChild, {
    win: false,
    graceMs: 30,
    killGroup: (pgid, sig) => {
      signals.push([pgid, sig]);
      if (sig === 'SIGTERM') fakePosixChild.exitCode = 0; // simulate leader exiting while group may remain
    },
  });
  await new Promise(r => setTimeout(r, 80));
  assert.deepEqual(signals, [[-4242, 'SIGTERM'], [-4242, 'SIGKILL']]);

  const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {
    windowsHide: true,
    detached: process.platform !== 'win32',
    stdio: 'ignore',
  });
  const exited = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
  const t0 = Date.now();
  killTree(child);
  await exited;
  assert.ok(Date.now() - t0 < 10000, `killTree took too long: ${Date.now() - t0}ms`);

  if (process.platform !== 'win32') {
    const stubborn = spawn(
      process.execPath,
      ['-e', 'process.on("SIGTERM", () => {}); process.stdout.write("READY\\n"); setTimeout(() => {}, 60000)'],
      { detached: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    await new Promise(resolve => {
      let out = '';
      stubborn.stdout.on('data', chunk => { out += chunk; if (out.includes('READY')) resolve(); });
    });
    const stubbornExited = new Promise(resolve => stubborn.once('exit', (_c, sig) => resolve(sig)));
    killTree(stubborn, { graceMs: 100 });
    assert.equal(await stubbornExited, 'SIGKILL');
  }
});

test('cmdQuote escapes % for Windows .cmd/.bat without expanding environment variables', async () => {
  const { cmdQuote, spawnBin } = createRequire(import.meta.url)('../server.js');
  assert.equal(cmdQuote('--verbose'), '--verbose');
  assert.notEqual(cmdQuote('%OS%'), '%OS%');
  assert.ok(!cmdQuote('%OS%').includes('%OS%'));
  assert.ok(cmdQuote('a "b" %OS%').startsWith('"'));

  if (process.platform === 'win32') {
    const cmdDir = tmp('squad-cmd-');
    const bat = path.join(cmdDir, 'echoargs.cmd');
    writeFileSync(bat, '@echo off\r\nnode -e "console.log(JSON.stringify(process.argv.slice(1)))" %*\r\n', 'utf8');
    const expected = ['%OS%', '100% ok', 'a %OS% & %PATH%', 'say "hi" %OS%', 'a^b & c!d', 'C:\\dir\\'];
    try {
      const child = spawnBin(bat, expected, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = '';
      child.stdout.on('data', d => { out += d; });
      child.stderr.on('data', d => { err += d; });
      const code = await new Promise((resolve, reject) => {
        child.on('error', reject);
        child.on('close', resolve);
      });
      assert.equal(code, 0, err);
      assert.deepEqual(JSON.parse(out.trim()), expected);
    } finally {
      rmSync(cmdDir, { recursive: true, force: true });
    }
  }
});

test('silent child process keeps status running with alive=true and stable lastActivityAt, never erroring, and SSE resumes via ?after=', async () => {
  const releaseName = `release-silent-${Date.now()}.flag`;
  const releaseFile = path.join(workdir, releaseName);
  rmSync(releaseFile, { force: true });
  try {
    const res = await api('/api/runs', {
      method: 'POST',
      body: JSON.stringify({ prompt: `deep thought SILENT_FILE:${releaseName}`, label: 'FORGE / F02', meta: { projectId: 'project-atlas', agentId: 'agent-backend', featureId: 'f2', kind: 'step' }, options: { cwd: workdir } }),
    });
    assert.equal(res.status, 201);
    const { runId } = await res.json();

    // Poll until initial spawned + system:init events arrive (spawning Node can take >100ms on Windows)
    let mid1;
    for (let i = 0; i < 250; i++) {
      mid1 = await (await api(`/api/runs/${runId}`)).json();
      if (mid1.run?.eventSeq >= 2) break;
      await new Promise(r => setTimeout(r, 20));
    }
    assert.equal(mid1.ok, true);
    assert.equal(mid1.run.status, 'running');
    assert.equal(mid1.run.alive, true);
    assert.equal(mid1.run.clients, 0);
    assert.ok(Number.isInteger(mid1.run.pid) && mid1.run.pid > 0);
    assert.ok(mid1.run.eventSeq >= 2);
    const silentActivityAt = mid1.run.lastActivityAt;
    assert.ok(Number.isFinite(Date.parse(silentActivityAt)));

    // Still silent 120ms later: lastActivityAt has NOT moved, status is STILL running (never error), alive is STILL true
    await new Promise(r => setTimeout(r, 120));
    const mid2 = await (await api(`/api/runs/${runId}`)).json();
    assert.equal(mid2.run.status, 'running');
    assert.equal(mid2.run.alive, true);
    assert.equal(mid2.run.lastActivityAt, silentActivityAt);
    const listMid = await (await api('/api/runs?projectId=project-atlas&limit=5')).json();
    const listed = listMid.runs.find(r => r.id === runId);
    assert.ok(listed);
    assert.equal(listed.status, 'running');
    assert.equal(listed.alive, true);
    assert.equal(listed.clients, 0);
    assert.equal(listed.pid, mid1.run.pid);
    assert.ok(listed.eventSeq >= 2);
    assert.equal(listed.lastActivityAt, silentActivityAt);

    // Resume SSE stream from after the initial events (?after=mid1.run.eventSeq) and release the child: receives only subsequent events without duplicates
    const resumedPromise = fetch(`${BASE}/api/runs/${runId}/events?token=${token}&after=${mid1.run.eventSeq}`).then(r => r.text());
    writeFileSync(releaseFile, 'ok\n', 'utf8');
    const resumedText = await resumedPromise;
    const resumedEvents = resumedText.split('\n').filter(l => l.startsWith('data: ')).map(l => JSON.parse(l.slice(6)));
    assert.ok(!resumedEvents.some(e => e.type === 'bridge' && e.subtype === 'spawned'), 'already-seen spawned event must not replay');
    assert.ok(!resumedEvents.some(e => e.type === 'system' && e.subtype === 'init'), 'already-seen init event must not replay');
    assert.ok(resumedEvents.some(e => e.type === 'assistant'));
    assert.equal(resumedEvents.at(-1).type, 'exit');
    assert.equal(resumedEvents.at(-1).status, 'done');
    assert.equal(resumedEvents.at(-1).isError, false);

    const after = await (await api(`/api/runs/${runId}`)).json();
    assert.equal(after.run.status, 'done');
    assert.equal(after.run.alive, false);
    assert.ok(Date.parse(after.run.lastActivityAt) > Date.parse(silentActivityAt), 'lastActivityAt advances when child resumes output');
  } finally {
    rmSync(releaseFile, { force: true });
  }
});

function parseSseFrames(raw) {
  return raw.split('\n\n').map(chunk => {
    const lines = chunk.split('\n');
    const idLine = lines.find(l => l.startsWith('id: '));
    const dataLine = lines.find(l => l.startsWith('data: '));
    if (!dataLine) return null;
    return { seq: idLine ? Number(idLine.slice(4)) : null, event: JSON.parse(dataLine.slice(6)) };
  }).filter(Boolean);
}

test('history SSE replay matches live seq across unpersisted stream_event gaps, delivers exit when after exceeds stored seq, and reports MAX_EVENTS drops', async () => {
  const dir = tmp('squad-seq-'); extraDirs.push(dir);
  let b = await startBridge(dir, undefined, { SQUAD_MAX_EVENTS: '5' });
  let res = await b.api('/api/setup', { method: 'POST', body: JSON.stringify({ version: 2, agents: [], projects: [{ id: 'p1', name: 'SeqTest' }], squads: [] }) });
  assert.equal(res.status, 201);

  // 1) Run with partial:true emits 8 live events (including 2 unpersisted stream_event frames at seq 4 & 5); MAX_EVENTS=5 trims seq 1..3 in memory
  res = await b.api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'hello', label: 'partial-seq', options: { cwd: workdir, partial: true }, meta: { projectId: 'p1', kind: 'step' } }) });
  assert.equal(res.status, 201);
  const doneId = (await res.json()).runId;
  const liveRaw = await (await fetch(`${b.base}/api/runs/${doneId}/events?token=${b.token}`)).text();
  const liveFrames = parseSseFrames(liveRaw);
  const streamDeltaSeqs = liveFrames.filter(f => f.event.type === 'stream_event').map(f => f.seq);
  assert.equal(streamDeltaSeqs.length, 2, 'live run emitted 2 unpersisted stream_event deltas');
  const exitLiveSeq = liveFrames.at(-1).seq;
  assert.equal(liveFrames.at(-1).event.type, 'exit');
  assert.ok(exitLiveSeq >= 8);

  // 2) Live in-memory reconnect with ?after=1 surfaces a synthetic bridge:dropped notice for trimmed events (seq 2..firstKept-1)
  const trimmedRaw = await (await fetch(`${b.base}/api/runs/${doneId}/events?token=${b.token}&after=1`)).text();
  const trimmedFrames = parseSseFrames(trimmedRaw);
  assert.equal(trimmedFrames[0].event.type, 'bridge');
  assert.equal(trimmedFrames[0].event.subtype, 'dropped');
  assert.ok(trimmedFrames[0].event.dropped >= 1);
  assert.equal(trimmedFrames.at(-1).event.type, 'exit');

  // 3) Spawn a SLEEP run, wait for initial events to flush to SQLite, then SIGKILL the bridge to simulate an abrupt crash
  res = await b.api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'SLEEP', options: { cwd: workdir, partial: true }, meta: { projectId: 'p1', kind: 'step' } }) });
  const cutId = (await res.json()).runId;
  await new Promise(r => setTimeout(r, 450));
  const exited = new Promise(r => b.proc.once('exit', r));
  b.proc.kill('SIGKILL');
  await exited;

  // 4) Restart bridge on the same database: runs are no longer in memory, so /events replays from SQLite history
  b = await startBridge(dir);

  // Reconnecting to doneId with ?after=<last stream_event seq> must still receive assistant, result, and exit with matching live seqs!
  const midStreamSeq = streamDeltaSeqs.at(-1);
  const histRaw = await (await fetch(`${b.base}/api/runs/${doneId}/events?token=${b.token}&after=${midStreamSeq}`)).text();
  const histFrames = parseSseFrames(histRaw);
  assert.ok(histFrames.some(f => f.event.type === 'assistant' && f.seq > midStreamSeq));
  assert.equal(histFrames.at(-1).event.type, 'exit');
  assert.equal(histFrames.at(-1).event.status, 'done');
  assert.equal(histFrames.at(-1).seq, exitLiveSeq, 'persisted exit event preserves its exact live sequence number');

  // Reconnecting to cutId with ?after=50 (past the stored interrupted seq, e.g. after unpersisted stream_event deltas) still delivers the interrupted exit!
  const cutRaw = await (await fetch(`${b.base}/api/runs/${cutId}/events?token=${b.token}&after=50`)).text();
  const cutFrames = parseSseFrames(cutRaw);
  assert.equal(cutFrames.length, 1);
  assert.equal(cutFrames[0].event.type, 'exit');
  assert.equal(cutFrames[0].event.status, 'interrupted');
  assert.ok(cutFrames[0].seq > 50);

  // Clean up orphaned sleeping fake-claude child if still alive
  const allCut = parseSseFrames(await (await fetch(`${b.base}/api/runs/${cutId}/events?token=${b.token}`)).text());
  const cutPid = allCut.find(f => f.event.subtype === 'spawned')?.event.pid;
  if (cutPid) { try { process.kill(cutPid, 'SIGKILL'); } catch {} }
  await b.stop();
});

test('provider registry defaults to the Claude adapter and rejects unknown providers', () => {
  const { createProviders } = createRequire(import.meta.url)('../providers/index.js');
  const getProvider = createProviders({ root: ROOT, home, getTmpDir: () => tempRoot });
  assert.equal(getProvider(), getProvider('claude'));
  assert.equal(getProvider().id, 'claude');
  assert.throws(() => getProvider('nope'), /Unknown provider: nope/);
});

test('Claude adapter: command line, temp files, env and result fields', async () => {
  const { createProviders } = createRequire(import.meta.url)('../providers/index.js');
  const dir = tmp('squad-adapter-'); extraDirs.push(dir);
  const claude = createProviders({ root: ROOT, home, getTmpDir: () => dir })();
  const opts = { ...claude.validateOptions({
    model: 'opus', resume: 'session-1', permissionMode: 'acceptEdits', effort: 'high', maxBudgetUsd: 2, tools: ['Read', 'Agent'], allowedTools: ['Read'],
    disallowedTools: ['Bash(rm:*)'], addDirs: [dir], partial: true, agents: { helper: { description: 'Helps', prompt: 'Help.' } }, forwardSubagents: true,
  }), projectRun: true };
  const plan = await claude.prepareRun({ id: 'run-1', prompt: 'Do it', systemPrompt: 'Be brief', opts });
  assert.deepEqual(plan.displayArgs, ['-p', '--output-format', 'stream-json', '--verbose', '--permission-prompts', 'none',
    '--append-system-prompt-file', '<system-prompt-file>', '--settings', '<settings-file>', '--agents', '<agents-file>', '--forward-subagent-text',
    '--resume', 'session-1', '--model', 'opus', '--permission-mode', 'acceptEdits', '--effort', 'high', '--max-budget-usd', '2',
    '--tools', 'Read,Agent', '--allowedTools', 'Read', '--disallowedTools', 'Bash(rm:*)', '--add-dir', realpathSync.native(dir), '--include-partial-messages']);
  assert.equal(plan.stdin, 'Do it');
  assert.equal(plan.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS, '1');
  assert.deepEqual(plan.files.map(f => path.basename(f)), ['run-1.system.md', 'run-1.settings.json', 'run-1.agents.json']);
  assert.equal(readFileSync(plan.files[0], 'utf8'), 'Be brief');
  for (const file of plan.files) assert.ok(plan.args.includes(file));

  const bare = await claude.prepareRun({ id: 'run-2', prompt: 'Hi', systemPrompt: '', opts: claude.validateOptions({}) });
  assert.deepEqual(bare.args, ['-p', '--output-format', 'stream-json', '--verbose', '--permission-prompts', 'none']);
  assert.deepEqual(bare.files, []);
  assert.ok(!('CLAUDE_CODE_DISABLE_BACKGROUND_TASKS' in bare.env));

  assert.deepEqual(claude.parseEvent('not json'), { type: 'raw', text: 'not json' });
  const event = claude.parseEvent('{"type":"result","is_error":true,"result":"boom","total_cost_usd":0.5,"duration_ms":7,"num_turns":2,"session_id":"s"}');
  assert.ok(claude.isResult(event));
  assert.deepEqual(claude.readResult(event), { isError: true, error: 'boom', text: 'boom', costUsd: 0.5, durationMs: 7, numTurns: 2, sessionId: 's' });
  assert.deepEqual(claude.readResult(null), { isError: false, error: '', text: '', costUsd: null, durationMs: null, numTurns: null, sessionId: null });
});

test('a run that fails to start leaves no temp files behind', async () => {
  const { createProviders } = createRequire(import.meta.url)('../providers/index.js');
  const dir = tmp('squad-adapter-'); extraDirs.push(dir);
  const claude = createProviders({ root: ROOT, home, getTmpDir: () => dir })();
  mkdirSync(path.join(dir, 'run-1.settings.json')); // writing the second file fails
  await assert.rejects(claude.prepareRun({ id: 'run-1', prompt: 'Hi', systemPrompt: 'Be brief', opts: { ...claude.validateOptions({}), projectRun: true } }));
  assert.ok(!existsSync(path.join(dir, 'run-1.system.md')));

  // The command line is over the system's limit, so the spawn itself throws.
  const tempFiles = () => readdirSync(tempRoot, { recursive: true }).filter(f => /\.(system\.md|settings\.json|agents\.json)$/.test(f)).sort();
  const before = tempFiles();
  const res = await api('/api/runs', { method: 'POST', body: JSON.stringify({ prompt: 'Hi', systemPrompt: 'Be brief', options: { project: 'spawn-fails', allowedTools: [`mcp__${'x'.repeat(300000)}`] } }) });
  assert.equal(res.status, 400);
  assert.deepEqual(tempFiles().filter(f => !before.includes(f)), []);
});

function buildRunnerWorkspace({ projectId = 'p1', code = 'OP-001', name = 'Parallel Ops', folder = 'op-001-parallel', briefing = 'Ship parallel features.', concurrency = 2, features = [] } = {}) {
  const opTools = ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'];
  const agents = [
    { id: 'cmd-1', name: 'COMMANDER', role: 'commander', model: 'sonnet', tools: ['Read', 'Glob', 'Grep'], prompt: 'Lead the squad.' },
    { id: 'arch-1', name: 'ARCHITECT', role: 'architect', model: 'sonnet', tools: opTools, prompt: 'Guard architecture.' },
    { id: 'po-1', name: 'PRODUCT', role: 'po', model: 'sonnet', tools: ['Read', 'Glob', 'Grep'], prompt: 'Define scope.' },
    { id: 'fe-1', name: 'FRONTEND', role: 'frontend', model: 'sonnet', tools: opTools, prompt: 'Build UI.' },
    { id: 'be-1', name: 'BACKEND', role: 'backend', model: 'sonnet', tools: opTools, prompt: 'Build API.' },
    { id: 'qa-1', name: 'QA', role: 'qa', model: 'sonnet', tools: opTools, prompt: 'Verify quality.' },
  ];
  const squad = { id: 'sq-1', name: 'Alpha Squad', commanderId: 'cmd-1', adrId: 'arch-1', prdId: 'po-1', operatorIds: ['fe-1', 'be-1', 'qa-1'] };
  const project = {
    id: projectId,
    code,
    name,
    folder,
    squadId: 'sq-1',
    commanderId: 'cmd-1',
    agentIds: agents.map(a => a.id),
    briefing,
    vision: 'Unified commerce platform.',
    scopeIn: 'Frontend UI and Backend API.',
    scopeOut: 'Mobile native app.',
    glossary: 'Worktree: isolated feature checkout.',
    architecture: 'Modular Node + ES modules.',
    adrs: [{ id: 'adr-1', title: 'Isolated worktrees', status: 'Accepted', date: '2026-12-28', content: 'Run each parallel feature in its own git worktree.' }],
    sprints: [{ id: 'sp-1', name: 'Sprint 01', goal: 'Parallel delivery' }],
    features: [
      { id: 'f-setup', key: 'F00', title: 'Initial setup', setup: true, scope: 'setup', priority: 'P0', sprintId: 'sp-1', status: 'done', step: 0, route: ['arch-1'], dependencies: [], outputs: [] },
      ...features,
    ],
    logs: [],
    handoffs: [],
  };
  return {
    version: 2,
    activeProjectId: projectId,
    settings: { lang: 'en', runtime: { concurrency, permissionMode: 'acceptEdits', maxBudgetUsd: 5, timeoutSec: 60 } },
    agents,
    squads: [squad],
    projects: [project],
  };
}

async function waitFor(predicate, timeoutMs = 15000, intervalMs = 35) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await predicate();
    if (last) return last;
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error('Timed out waiting for condition');
}

test('server runner plans via Commander, runs parallel features in isolated git worktrees (1 baton per agent), and merges on human approval', async () => {
  const dir = tmp('squad-runner-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const health = await (await b.api('/api/health')).json();
    assert.equal(health.runner, true);

    const planJson = JSON.stringify({
      plan: [
        { feature: 'F01', route: ['FRONTEND', 'QA'], briefs: ['Implement UI', 'Verify UI'] },
        { feature: 'F02', route: ['BACKEND', 'QA'], briefs: ['Implement API', 'Verify API'] },
      ],
    });
    const ws = buildRunnerWorkspace({
      folder: 'op-101-parallel-merge',
      briefing: `Deliver UI and API in parallel.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'f1', key: 'F01', title: 'Checkout UI', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'backlog', step: 0, route: [], dependencies: ['f-setup'], description: 'Build checkout view.\nWORKTREE_WRITE:src/ui.txt=checkout-ui-v1\nWORKTREE_DELAY:400', criteria: 'Renders checkout.', outputs: [] },
        { id: 'f2', key: 'F02', title: 'Orders API', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'backlog', step: 0, route: [], dependencies: ['f-setup'], description: 'Build orders endpoint.\nWORKTREE_WRITE:src/api.txt=orders-api-v1\nWORKTREE_DELAY:400', criteria: 'Handles POST /orders.', outputs: [] },
        { id: 'f3', key: 'F03', title: 'End-to-end integration', scope: 'qa', priority: 'P2', sprintId: 'sp-1', status: 'blocked', step: 0, route: ['qa-1'], dependencies: ['f1', 'f2'], description: 'Verify integrated checkout.', criteria: 'All green.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);

    // Subscribe to live /api/runner/events SSE stream
    const sseAbort = new AbortController();
    const sseEvents = [];
    const sseDone = (async () => {
      try {
        const res = await fetch(`${b.base}/api/runner/events?token=${b.token}`, { signal: sseAbort.signal });
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const dataLine = frame.split('\n').find(l => l.startsWith('data: '));
            if (dataLine) sseEvents.push(JSON.parse(dataLine.slice(6)));
          }
        }
      } catch {}
    })();
    await waitFor(() => sseEvents.some(e => e.type === 'snapshot'));

    // 1) Start sprint runner -> Commander plans routes and pauses in 'awaiting'
    const startRes = await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p1', kind: 'sprint', sprintId: 'sp-1' }) });
    assert.equal(startRes.status, 201, await startRes.clone().text());

    const findRunner = (snap, pid) => (Array.isArray(snap?.runners) ? snap.runners.find(r => r.projectId === pid) : null);

    const awaitingSnap = await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      const r = findRunner(snap, 'p1');
      return r?.phase === 'awaiting' ? r : null;
    });
    assert.equal(awaitingSnap.plan.length, 3, 'Commander plans all pending sprint features (backlog/ready/blocked)');
    assert.deepEqual(awaitingSnap.plan.find(x => x.featureId === 'f1').route, ['fe-1', 'qa-1']);
    assert.deepEqual(awaitingSnap.plan.find(x => x.featureId === 'f2').route, ['be-1', 'qa-1']);

    // Verify #squad-runner boot tag carries live awaiting runner on page reload
    const bootRunner = pageTag(await page(b.base), 'squad-runner');
    assert.equal(findRunner(bootRunner, 'p1')?.phase, 'awaiting');

    // 2) Approve Commander plan -> FRONTEND (F01) and BACKEND (F02) execute concurrently in separate git worktrees,
    // while QA never holds two feature batons simultaneously
    const appRes = await b.api('/api/runner/p1/approve', { method: 'POST', body: '{}' });
    assert.equal(appRes.status, 200);

    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !findRunner(snap, 'p1') ? snap : null;
    });
    await waitFor(() => sseEvents.some(e => e.type === 'runner' && e.projectId === 'p1' && e.runner === null));

    // Deterministically verify concurrency from exact SSE transitions + persisted run history (immune to HTTP polling jitter on Windows)
    const runnerFrames = sseEvents.filter(e => e.type === 'runner' && e.projectId === 'p1' && Array.isArray(e.runner?.active));
    const sawParallelSse = runnerFrames.some(e => e.runner.active.filter(s => s.runId).length >= 2);
    const sawDuplicateAgentBaton = runnerFrames.some(e => {
      const agents = e.runner.active.map(s => s.agentId);
      return new Set(agents).size !== agents.length;
    });
    const runHistory = (await (await b.api('/api/runs?projectId=p1')).json()).runs;
    const feRuns = runHistory.filter(r => r.agentId === 'fe-1' && r.featureId === 'f1');
    const beRuns = runHistory.filter(r => r.agentId === 'be-1' && r.featureId === 'f2');
    assert.equal(feRuns.length, 1, 'FRONTEND step on F01 must execute exactly once');
    assert.equal(beRuns.length, 1, 'BACKEND step on F02 must execute exactly once');
    const [feRun] = feRuns;
    const [beRun] = beRuns;
    assert.notEqual(feRun.cwd, beRun.cwd, 'parallel features run in distinct git worktree directories');
    const timeOverlapped = Date.parse(feRun.startedAt) < Date.parse(beRun.endedAt) && Date.parse(beRun.startedAt) < Date.parse(feRun.endedAt);
    assert.equal(sawParallelSse, true, 'SSE stream should observe FRONTEND and BACKEND active simultaneously');
    assert.equal(timeOverlapped, true, `FRONTEND (${feRun.startedAt}..${feRun.endedAt}) and BACKEND (${beRun.startedAt}..${beRun.endedAt}) should overlap in time`);
    assert.equal(sawDuplicateAgentBaton, false, 'a single agent (QA) must never hold two active feature batons simultaneously');

    // 3) Inspect workspace & filesystem before human approval (Decision 1A):
    // main project folder has neither file yet; each feature's worktree has its own committed changes on squad/*
    const mainDir = path.join(projectsRoot, 'op-101-parallel-merge');
    const wtRoot = path.join(projectsRoot, '.worktrees', 'op-101-parallel-merge');
    const afterRunWs = (await (await b.api('/api/workspace')).json()).workspace;
    const pAfter = afterRunWs.projects[0];
    const f1Review = pAfter.features.find(f => f.id === 'f1');
    const f2Review = pAfter.features.find(f => f.id === 'f2');
    const f3Blocked = pAfter.features.find(f => f.id === 'f3');

    assert.equal(f1Review.status, 'review');
    assert.equal(f2Review.status, 'review');
    assert.equal(f3Blocked.status, 'blocked');
    assert.match(f1Review.branch, /^squad\/f01-/);
    assert.match(f2Review.branch, /^squad\/f02-/);
    assert.equal(existsSync(path.join(mainDir, 'src', 'ui.txt')), false, 'unapproved F01 files stay isolated from main project repo');
    assert.equal(existsSync(path.join(mainDir, 'src', 'api.txt')), false, 'unapproved F02 files stay isolated from main project repo');

    const wt1Dir = path.join(wtRoot, f1Review.branch.replace(/^squad\//, ''));
    const wt2Dir = path.join(wtRoot, f2Review.branch.replace(/^squad\//, ''));
    assert.equal(readFileSync(path.join(wt1Dir, 'src', 'ui.txt'), 'utf8').trim(), 'checkout-ui-v1');
    assert.equal(readFileSync(path.join(wt2Dir, 'src', 'api.txt'), 'utf8').trim(), 'orders-api-v1');
    assert.equal(existsSync(path.join(wt1Dir, 'src', 'api.txt')), false, 'F01 worktree is isolated from F02 worktree');

    // 4) Approve F01 -> merges F01 into main repo and cleans up F01 worktree + branch; F02 remains isolated
    const m1 = await b.api('/api/projects/p1/features/f1/approve', { method: 'POST', body: '{}' });
    assert.equal(m1.status, 200);
    const m1Body = await m1.json();
    assert.equal(m1Body.feature.status, 'done');
    assert.equal(m1Body.feature.branch, '');
    assert.equal(readFileSync(path.join(mainDir, 'src', 'ui.txt'), 'utf8').trim(), 'checkout-ui-v1');
    assert.equal(existsSync(path.join(mainDir, 'src', 'api.txt')), false);
    assert.equal(existsSync(wt1Dir), false, 'merged worktree directory is removed');

    // 5) Approve F02 -> merges F02 cleanly alongside F01, removes F02 worktree, and unlocks dependent F03 -> ready!
    const m2 = await b.api('/api/projects/p1/features/f2/approve', { method: 'POST', body: '{}' });
    assert.equal(m2.status, 200);
    assert.equal(readFileSync(path.join(mainDir, 'src', 'ui.txt'), 'utf8').trim(), 'checkout-ui-v1');
    assert.equal(readFileSync(path.join(mainDir, 'src', 'api.txt'), 'utf8').trim(), 'orders-api-v1');
    assert.equal(existsSync(wt2Dir), false);

    const branches = execFileSync('git', ['branch', '--list', 'squad/*'], { cwd: mainDir, encoding: 'utf8' }).trim();
    assert.equal(branches, '', 'merged squad/* branches are deleted');

    const finalWs = (await (await b.api('/api/workspace')).json()).workspace;
    assert.equal(finalWs.projects[0].features.find(f => f.id === 'f3').status, 'ready', 'dependent F03 unlocks once both dependencies merge');

    // Verify SSE broadcasts (including prevRev on workspace events) and persisted SQLite operation room history
    sseAbort.abort();
    await sseDone;
    assert.ok(sseEvents.some(e => e.type === 'runner'));
    assert.ok(sseEvents.some(e => e.type === 'room' && e.projectId === 'p1'));
    assert.ok(sseEvents.some(e => e.type === 'workspace' && e.prevRev && e.rev));
    const mem = pageTag(await page(b.base), 'squad-memory');
    assert.ok((mem.rooms?.p1?.messages || []).length >= 4, 'server runner persists operation room messages to SQLite');
  } finally {
    await b.stop();
  }
});

test('merge conflict on human approval aborts git merge cleanly, leaves main branch untouched, and preserves worktree for rework', async () => {
  const dir = tmp('squad-conflict-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }, { feature: 'F02', route: ['BACKEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p2',
      code: 'OP-002',
      folder: 'op-102-conflict',
      briefing: `Conflicting parallel edits.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'c1', key: 'F01', title: 'Config A', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: 'Write config A.\nWORKTREE_WRITE:shared/config.txt=from-feature-A\nWORKTREE_DELAY:100', criteria: 'Writes config.', outputs: [] },
        { id: 'c2', key: 'F02', title: 'Config B', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Write config B.\nWORKTREE_WRITE:shared/config.txt=from-feature-B\nWORKTREE_DELAY:100', criteria: 'Writes config.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);
    const s2 = await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p2', kind: 'sprint', sprintId: 'sp-1' }) });
    assert.equal(s2.status, 201, await s2.clone().text());

    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return (snap.runners || []).find(r => r.projectId === 'p2')?.phase === 'awaiting';
    });
    assert.equal((await b.api('/api/runner/p2/approve', { method: 'POST', body: '{}' })).status, 200);

    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p2');
    });

    const mainDir = path.join(projectsRoot, 'op-102-conflict');
    // Approve first feature -> merges cleanly into main branch
    const okRes = await b.api('/api/projects/p2/features/c1/approve', { method: 'POST', body: '{}' });
    assert.equal(okRes.status, 200);
    assert.equal(readFileSync(path.join(mainDir, 'shared', 'config.txt'), 'utf8').trim(), 'from-feature-A');

    // Approve second feature -> detects conflict, aborts merge, returns 409 with conflicting file list
    const cfRes = await b.api('/api/projects/p2/features/c2/approve', { method: 'POST', body: '{}' });
    assert.equal(cfRes.status, 409);
    const cfBody = await cfRes.json();
    assert.equal(cfBody.conflict, true);
    assert.ok(cfBody.mergeConflict.files.includes('shared/config.txt'));

    // Main repo must remain 100% clean with zero conflict markers or MERGE_HEAD
    assert.equal(readFileSync(path.join(mainDir, 'shared', 'config.txt'), 'utf8').trim(), 'from-feature-A');
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: mainDir, encoding: 'utf8' }).trim(), '');
    assert.equal(existsSync(path.join(mainDir, '.git', 'MERGE_HEAD')), false);

    // Feature stays in review with mergeConflict persisted, and its worktree remains intact for rework
    const wsAfter = (await (await b.api('/api/workspace')).json()).workspace;
    const c2 = wsAfter.projects[0].features.find(f => f.id === 'c2');
    assert.equal(c2.status, 'review');
    assert.ok(c2.mergeConflict?.files.includes('shared/config.txt'));
    const wt2Dir = path.join(projectsRoot, '.worktrees', 'op-102-conflict', c2.branch.replace(/^squad\//, ''));
    assert.equal(readFileSync(path.join(wt2Dir, 'shared', 'config.txt'), 'utf8').trim(), 'from-feature-B');

    // Request changes (rework) clears mergeConflict, records reworkNotes, and keeps the worktree ready for resolution
    const rwRes = await b.api('/api/projects/p2/features/c2/rework', {
      method: 'POST',
      body: JSON.stringify({ notes: 'Rebase onto main and merge both config entries.', step: 0, keepContext: true }),
    });
    assert.equal(rwRes.status, 200);
    const rwFeature = (await rwRes.json()).feature;
    assert.equal(rwFeature.status, 'ready');
    assert.equal(rwFeature.mergeConflict, null);
    assert.match(rwFeature.reworkNotes, /Rebase onto main/);
    assert.equal(existsSync(wt2Dir), true);
  } finally {
    await b.stop();
  }
});

test('parallel feature step failure isolates the failing feature without interrupting healthy parallel features', async () => {
  const dir = tmp('squad-fail-iso-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }, { feature: 'F02', route: ['BACKEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p3',
      code: 'OP-003',
      folder: 'op-103-isolation',
      briefing: `Failure isolation.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'e1', key: 'F01', title: 'Failing UI', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: 'Trigger failure.\nWORKTREE_ERROR', criteria: 'Fails.', outputs: [] },
        { id: 'e2', key: 'F02', title: 'Healthy API', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Continue cleanly.\nWORKTREE_DELAY:180\nWORKTREE_WRITE:api/health.txt=healthy-ok', criteria: 'Succeeds.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);
    const s3 = await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p3', kind: 'sprint', sprintId: 'sp-1' }) });
    assert.equal(s3.status, 201, await s3.clone().text());

    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return (snap.runners || []).find(r => r.projectId === 'p3')?.phase === 'awaiting';
    });
    assert.equal((await b.api('/api/runner/p3/approve', { method: 'POST', body: '{}' })).status, 200);

    const endSnap = await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p3') ? snap : null;
    });

    // Failing feature surfaces in lastRuns error attention without stopping healthy parallel feature
    assert.equal(endSnap.lastRuns?.p3?.state, 'error');
    assert.equal(endSnap.lastRuns?.p3?.featureId, 'e1');

    const wsAfter = (await (await b.api('/api/workspace')).json()).workspace;
    const e1 = wsAfter.projects[0].features.find(f => f.id === 'e1');
    const e2 = wsAfter.projects[0].features.find(f => f.id === 'e2');
    assert.equal(e1.status, 'ready', 'failing feature returns to ready without endless auto-retry');
    assert.equal(e1.outputs.at(-1)?.error, true);
    assert.equal(e2.status, 'review', 'healthy parallel feature completes uninterrupted to review');
    const wt2Dir = path.join(projectsRoot, '.worktrees', 'op-103-isolation', e2.branch.replace(/^squad\//, ''));
    assert.equal(readFileSync(path.join(wt2Dir, 'api', 'health.txt'), 'utf8').trim(), 'healthy-ok');

    // Dismiss clears lastRuns[p3]
    assert.equal((await b.api('/api/runner/p3/dismiss', { method: 'POST', body: '{}' })).status, 200);
    const cleared = await (await b.api('/api/runner')).json();
    assert.equal(cleared.lastRuns?.p3, undefined);
  } finally {
    await b.stop();
  }
});

test('regression: pre-approval worktree commit failure (index.lock) aborts approval and preserves dirty worktree and branch', async () => {
  const { commitWorktreeStep } = createRequire(import.meta.url)('../runner/worktree.js');
  const dir = tmp('squad-lock-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const ws = buildRunnerWorkspace({
      projectId: 'p4',
      code: 'OP-004',
      folder: 'op-104-lock',
      concurrency: 1,
      features: [
        { id: 'l1', key: 'F01', title: 'Locked Worktree', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Initial deliverable.\nWORKTREE_WRITE:committed.txt=step-output', criteria: 'Preserves uncommitted edits.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p4', kind: 'spawn', featureId: 'l1', agentId: 'be-1' }) })).status, 201);

    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p4');
    });

    const wsReview = (await (await b.api('/api/workspace')).json()).workspace;
    const fReview = wsReview.projects[0].features.find(f => f.id === 'l1');
    assert.equal(fReview.status, 'review');

    const mainDir = path.join(projectsRoot, 'op-104-lock');
    const wtDir = path.join(projectsRoot, '.worktrees', 'op-104-lock', fReview.branch.replace(/^squad\//, ''));
    // Add an uncommitted deliverable file in the worktree and simulate a locked index (`index.lock`)
    writeFileSync(path.join(wtDir, 'uncommitted-deliverable.txt'), 'precious-work\n', 'utf8');
    const dotGit = readFileSync(path.join(wtDir, '.git'), 'utf8').trim();
    const wtGitDir = path.resolve(wtDir, dotGit.replace(/^gitdir:\s*/i, ''));
    const lockFile = path.join(wtGitDir, 'index.lock');
    writeFileSync(lockFile, 'locked', 'utf8');

    // Direct unit check on commitWorktreeStep: reports add/commit failure and dirty:true
    const cp = await commitWorktreeStep({ cwd: wtDir, projectsDir: projectsRoot, message: 'blocked snapshot' });
    assert.equal(cp.ok, false);
    assert.equal(cp.dirty, true);
    assert.ok(cp.error);

    // Approving while commit fails must abort (409, conflict !== true) and keep worktree, branch, and uncommitted file intact!
    const failApprove = await b.api('/api/projects/p4/features/l1/approve', { method: 'POST', body: '{}' });
    assert.equal(failApprove.status, 409);
    const failBody = await failApprove.json();
    assert.equal(failBody.ok, false);
    assert.notEqual(failBody.conflict, true);

    assert.equal(existsSync(wtDir), true, 'dirty worktree must not be deleted when pre-approval commit fails');
    assert.equal(readFileSync(path.join(wtDir, 'uncommitted-deliverable.txt'), 'utf8').trim(), 'precious-work');
    const branchCheck = execFileSync('git', ['branch', '--list', fReview.branch], { cwd: mainDir, encoding: 'utf8' }).trim();
    assert.match(branchCheck, new RegExp(fReview.branch.replace(/\//g, '\\/')));

    const wsStillReview = (await (await b.api('/api/workspace')).json()).workspace;
    const fStill = wsStillReview.projects[0].features.find(f => f.id === 'l1');
    assert.equal(fStill.status, 'review');
    assert.equal(fStill.mergeConflict, null);

    // Remove index.lock -> approving now commits the uncommitted file, merges into mainDir, and cleans up worktree
    rmSync(lockFile, { force: true });
    const okApprove = await b.api('/api/projects/p4/features/l1/approve', { method: 'POST', body: '{}' });
    assert.equal(okApprove.status, 200);
    assert.equal(readFileSync(path.join(mainDir, 'uncommitted-deliverable.txt'), 'utf8').trim(), 'precious-work');
    assert.equal(readFileSync(path.join(mainDir, 'committed.txt'), 'utf8').trim(), 'step-output');
    assert.equal(existsSync(wtDir), false);
  } finally {
    await b.stop();
  }
});

test('regression: refused merge in main project folder preserves staged files and does not report a fake merge conflict', async () => {
  const dir = tmp('squad-staged-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const ws = buildRunnerWorkspace({
      projectId: 'p5',
      code: 'OP-005',
      folder: 'op-105-staged',
      concurrency: 1,
      features: [
        { id: 's1', key: 'F01', title: 'Notes Feature', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Write notes.\nWORKTREE_WRITE:notes.txt=feature-notes', criteria: 'Writes notes.txt.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p5', kind: 'spawn', featureId: 's1', agentId: 'be-1' }) })).status, 201);

    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p5');
    });

    // Stage a local `notes.txt` in the main project folder (no commit), so `git merge` refuses to start without MERGE_HEAD
    const mainDir = path.join(projectsRoot, 'op-105-staged');
    writeFileSync(path.join(mainDir, 'notes.txt'), 'operator-staged-notes\n', 'utf8');
    execFileSync('git', ['add', 'notes.txt'], { cwd: mainDir });

    const res = await b.api('/api/projects/p5/features/s1/approve', { method: 'POST', body: '{}' });
    assert.equal(res.status, 409);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.notEqual(body.conflict, true, 'refused merge without MERGE_HEAD must not be reported as a merge conflict');

    // Staged `notes.txt` in main folder must NOT be deleted!
    assert.equal(existsSync(path.join(mainDir, 'notes.txt')), true, 'staged notes.txt in main folder must not be deleted');
    assert.equal(readFileSync(path.join(mainDir, 'notes.txt'), 'utf8').trim(), 'operator-staged-notes');
    const porcelain = execFileSync('git', ['status', '--porcelain'], { cwd: mainDir, encoding: 'utf8' });
    assert.match(porcelain, /^A\s+notes\.txt/m, 'notes.txt remains staged in the main repo index');

    // Feature stays in review with mergeConflict === null
    const wsAfter = (await (await b.api('/api/workspace')).json()).workspace;
    const fAfter = wsAfter.projects[0].features.find(f => f.id === 's1');
    assert.equal(fAfter.status, 'review');
    assert.equal(fAfter.mergeConflict, null);
  } finally {
    await b.stop();
  }
});

test('regression: worktree creation failure marks feature failed without crashing the bridge or hanging the runner', async () => {
  const dir = tmp('squad-wt-err-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p6',
      code: 'OP-006',
      folder: 'op-106-wtfail',
      briefing: `Worktree failure resilience.\nFAKE_PLAN:${planJson}`,
      concurrency: 1,
      features: [
        { id: 'w1', key: 'F01', title: 'Blocked Worktree', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: 'Run step.', criteria: 'Handled safely.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);

    // Place a regular file at `.worktrees/op-106-wtfail` so `mkdir` inside `ensureFeatureWorktree` throws ENOTDIR/EEXIST
    const wtBlocker = path.join(projectsRoot, '.worktrees', 'op-106-wtfail');
    mkdirSync(path.dirname(wtBlocker), { recursive: true });
    writeFileSync(wtBlocker, 'blocker-file', 'utf8');

    // 1) Test fire-and-forget spawn path (`pump(p.id)`): must not crash bridge and must settle runner cleanly
    const spRes = await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p6', kind: 'spawn', featureId: 'w1', agentId: 'fe-1' }) });
    assert.equal(spRes.status, 201);
    const afterSpawn = await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p6') ? snap : null;
    });
    assert.equal(afterSpawn.lastRuns?.p6?.state, 'error');
    assert.equal((await b.api('/api/health')).status, 200);

    // 2) Test sprint plan-approval path: must not leave runner stuck in `running`
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p6', kind: 'sprint', sprintId: 'sp-1' }) })).status, 201);
    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return (snap.runners || []).find(r => r.projectId === 'p6')?.phase === 'awaiting';
    });
    assert.equal((await b.api('/api/runner/p6/approve', { method: 'POST', body: '{}' })).status, 200);
    const afterSprint = await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p6') ? snap : null;
    });
    assert.equal(afterSprint.lastRuns?.p6?.state, 'error');
    const fAfter = (await (await b.api('/api/workspace')).json()).workspace.projects[0].features.find(f => f.id === 'w1');
    assert.equal(fAfter.status, 'ready');
    assert.equal(fAfter.outputs.at(-1)?.error, true);
  } finally {
    await b.stop();
  }
});

test('regression: over 30 server runner workspace writes preserve earlier saved disk and browser versions', async () => {
  const dir = tmp('squad-snaps-'); extraDirs.push(dir);
  let b = await startBridge(dir);
  try {
    // Build 6 three-step features so one sprint + approvals executes >40 server `mutateProject` writes (3 + 6 * 7 = 45 writes) with only 6 worktrees.
    const count = 6;
    const roles = ['FRONTEND', 'BACKEND', 'QA'];
    const planItems = [];
    const features = [];
    for (let i = 1; i <= count; i++) {
      const key = `F${String(i).padStart(2, '0')}`;
      const route = [roles[(i - 1) % 3], roles[i % 3], roles[(i + 1) % 3]];
      planItems.push({ feature: key, route });
      features.push({
        id: `sv-${i}`,
        key,
        title: `Snapshot survival ${i}`,
        scope: 'frontend',
        priority: 'P1',
        sprintId: 'sp-1',
        status: 'backlog',
        step: 0,
        route: [],
        dependencies: ['f-setup'],
        description: `Deliver ${key}.\nWORKTREE_WRITE:src/f${i}.txt=ok-${i}`,
        criteria: 'Done.',
        outputs: [],
      });
    }
    const wsV1 = buildRunnerWorkspace({
      projectId: 'p7',
      code: 'OP-007',
      name: 'Original Pre-Edit Operation',
      folder: 'op-107-snapshots',
      briefing: `Preserve versions across 40+ server writes.\nFAKE_PLAN:${JSON.stringify({ plan: planItems })}`,
      concurrency: 3,
      features,
    });

    // 1) Create DB with v1 (`Original Pre-Edit Operation`)
    const setupRes = await (await b.api('/api/setup', { method: 'POST', body: JSON.stringify(wsV1) })).json();
    assert.equal(setupRes.ok, true);

    // 2) Normal browser edit -> creates an earlier `disk` snapshot of `Original Pre-Edit Operation`
    const wsV2 = structuredClone(wsV1);
    wsV2.projects[0].name = 'Ready Before Server Run';
    const putRes = await (await b.api(`/api/workspace?base=${encodeURIComponent(setupRes.rev)}`, { method: 'PUT', body: JSON.stringify(wsV2) })).json();
    assert.equal(putRes.ok, true);

    // 3) Browser conflict backup -> creates an earlier `browser` snapshot
    const wsBrowserCopy = structuredClone(wsV1);
    wsBrowserCopy.projects[0].name = 'Browser Conflict Backup Copy';
    const bkpRes = await (await b.api('/api/workspace/backups', { method: 'POST', body: JSON.stringify(wsBrowserCopy) })).json();
    assert.equal(bkpRes.ok, true);

    const beforeSnaps = (await (await b.api('/api/workspace/snapshots')).json()).snapshots;
    assert.equal(beforeSnaps.length, 2);
    const earlyDiskId = beforeSnaps.find(s => s.origin === 'disk')?.id;
    const earlyBrowserId = beforeSnaps.find(s => s.origin === 'browser')?.id;
    assert.ok(earlyDiskId && earlyBrowserId);

    // 4) Restart bridge so `snapshotTaken` resets: the 1st server write of this start must take the usual once-per-start snapshot,
    //    while the remaining 40+ server writes must NOT flood the 30-snapshot cap or evict the earlier versions.
    await b.stop();
    b = await startBridge(dir);

    const sseAbort = new AbortController();
    let sawSnapshot = false;
    let serverWriteEvents = 0;
    const sseDone = (async () => {
      try {
        const res = await fetch(`${b.base}/api/runner/events?token=${b.token}`, { signal: sseAbort.signal });
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const dataLine = frame.split('\n').find(l => l.startsWith('data: '));
            if (dataLine) {
              const evt = JSON.parse(dataLine.slice(6));
              if (evt.type === 'snapshot') sawSnapshot = true;
              if (evt.type === 'workspace') serverWriteEvents++;
            }
          }
        }
      } catch {}
    })();
    await waitFor(() => sawSnapshot);

    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 3 }) })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p7', kind: 'sprint', sprintId: 'sp-1' }) })).status, 201);
    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return (snap.runners || []).find(r => r.projectId === 'p7')?.phase === 'awaiting';
    });
    assert.equal((await b.api('/api/runner/p7/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => {
      const snap = await (await b.api('/api/runner')).json();
      return !(snap.runners || []).some(r => r.projectId === 'p7');
    }, 90000);

    for (let i = 1; i <= count; i++) {
      const app = await b.api(`/api/projects/p7/features/sv-${i}/approve`, { method: 'POST', body: '{}' });
      assert.equal(app.status, 200);
    }

    await waitFor(() => serverWriteEvents >= 40, 5000);
    sseAbort.abort();
    await sseDone;
    assert.ok(serverWriteEvents >= 40, `expected >30 server workspace writes, observed ${serverWriteEvents}`);

    // Verify all earlier versions survived (2 pre-existing + 1 once-per-bridge-start snapshot = 3, never 30)
    const afterSnaps = (await (await b.api('/api/workspace/snapshots')).json()).snapshots;
    assert.equal(afterSnaps.length, 3, '40+ server writes should add only the single once-per-bridge-start snapshot');
    assert.equal(afterSnaps.some(s => s.id === earlyDiskId && s.origin === 'disk'), true, 'earlier disk version survives');
    assert.equal(afterSnaps.some(s => s.id === earlyBrowserId && s.origin === 'browser'), true, 'earlier browser version survives');

    const restoredDisk = (await (await b.api(`/api/workspace/snapshots/${earlyDiskId}`)).json()).workspace;
    const restoredBrowser = (await (await b.api(`/api/workspace/snapshots/${earlyBrowserId}`)).json()).workspace;
    assert.equal(restoredDisk.projects[0].name, 'Original Pre-Edit Operation');
    assert.equal(restoredBrowser.projects[0].name, 'Browser Conflict Backup Copy');
  } finally {
    await b.stop();
  }
});

test('regression: conflict rework without Bash merges base branch into worktree, rejects unresolved conflict markers, and succeeds on second approval', async () => {
  const dir = tmp('squad-conflict-rework-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }, { feature: 'F02', route: ['BACKEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p8',
      code: 'OP-008',
      folder: 'op-108-conflict-rework',
      briefing: `Resolve conflicts with file tools only.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'r1', key: 'F01', title: 'Alpha Config', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: 'Write alpha.\nWORKTREE_WRITE:shared/a.txt=alpha-from-f01', criteria: 'Writes a.txt.', outputs: [] },
        { id: 'r2', key: 'F02', title: 'Beta Config', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Write beta.\nWORKTREE_WRITE:shared/a.txt=beta-from-f02', criteria: 'Writes a.txt.', outputs: [] },
      ],
    });
    // Enforce default preset toolset: file tools only (no `Bash`) with hard `--tools` restriction enabled.
    const fileOnlyTools = ['Read', 'Write', 'Edit', 'Glob', 'Grep'];
    for (const a of ws.agents) a.tools = fileOnlyTools;
    ws.settings.runtime.restrictTools = true;

    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);

    // 1) Run F01 and F02 in parallel worktrees
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p8', kind: 'sprint', sprintId: 'sp-1' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p8')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p8/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p8'));

    const mainDir = path.join(projectsRoot, 'op-108-conflict-rework');

    // 2) Approve F01 (200), then approve F02 -> 409 merge conflict on shared/a.txt
    assert.equal((await b.api('/api/projects/p8/features/r1/approve', { method: 'POST', body: '{}' })).status, 200);
    assert.equal(readFileSync(path.join(mainDir, 'shared', 'a.txt'), 'utf8').trim(), 'alpha-from-f01');

    const firstApprove = await b.api('/api/projects/p8/features/r2/approve', { method: 'POST', body: '{}' });
    assert.equal(firstApprove.status, 409);
    const firstBody = await firstApprove.json();
    assert.equal(firstBody.conflict, true);
    assert.ok(firstBody.mergeConflict.files.includes('shared/a.txt'));

    const r2BeforeRework = (await (await b.api('/api/workspace')).json()).workspace.projects[0].features.find(f => f.id === 'r2');
    const wt2Dir = path.join(projectsRoot, '.worktrees', 'op-108-conflict-rework', r2BeforeRework.branch.replace(/^squad\//, ''));
    const headBeforeRework = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: wt2Dir, encoding: 'utf8' }).trim();

    // 3) Rework attempt #1 leaves conflict markers untouched (`WORKTREE_NOOP`):
    //    runner merges base branch into worktree (writing conflict markers), refuses to auto-commit unresolved markers, and marks step failed.
    const rw1 = await b.api('/api/projects/p8/features/r2/rework', {
      method: 'POST',
      body: JSON.stringify({ notes: 'Attempt without resolving markers.\nWORKTREE_NOOP', step: 0, keepContext: true }),
    });
    assert.equal(rw1.status, 200);

    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p8', kind: 'feature', featureId: 'r2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p8')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p8/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p8'));

    const conflictedDiskText = readFileSync(path.join(wt2Dir, 'shared', 'a.txt'), 'utf8');
    assert.match(conflictedDiskText, /^<{7} /m, 'runner merged base branch into worktree leaving conflict markers');
    assert.match(conflictedDiskText, /^={7}$/m);
    assert.match(conflictedDiskText, /^>{7} /m);
    assert.equal(
      execFileSync('git', ['rev-parse', 'HEAD'], { cwd: wt2Dir, encoding: 'utf8' }).trim(),
      headBeforeRework,
      'step auto-commit must never commit unresolved conflict markers'
    );

    const afterAttempt1Info = await (await b.api('/api/workspace')).json();
    const r2After1 = afterAttempt1Info.workspace.projects[0].features.find(f => f.id === 'r2');
    assert.equal(r2After1.status, 'ready', 'unresolved conflict markers fail the step and return feature to ready');
    assert.equal(r2After1.outputs.at(-1)?.error, true);
    assert.match(r2After1.outputs.at(-1)?.text || '', /Unresolved merge conflict markers.*shared\/a\.txt/);

    // Also verify pre-approval guard: if a feature in review has unresolved conflict markers in its worktree, approval aborts (409) without committing or deleting it
    const forceReviewWs = structuredClone(afterAttempt1Info.workspace);
    forceReviewWs.projects[0].features.find(f => f.id === 'r2').status = 'review';
    const putReview = await (await b.api(`/api/workspace?base=${encodeURIComponent(afterAttempt1Info.rev)}`, { method: 'PUT', body: JSON.stringify(forceReviewWs) })).json();
    assert.equal(putReview.ok, true);

    const blockedApprove = await b.api('/api/projects/p8/features/r2/approve', { method: 'POST', body: '{}' });
    assert.equal(blockedApprove.status, 409);
    const blockedBody = await blockedApprove.json();
    assert.match(blockedBody.error || '', /Unresolved merge conflict markers in shared\/a\.txt/);
    assert.equal(existsSync(wt2Dir), true, 'worktree with unresolved markers is preserved');

    // 4) Rework attempt #2 resolves conflict markers using file tools ONLY (`WORKTREE_RESOLVE` checks markers existed first, then edits shared/a.txt)
    const rw2 = await b.api('/api/projects/p8/features/r2/rework', {
      method: 'POST',
      body: JSON.stringify({ notes: 'Integrate both configs cleanly.\nWORKTREE_RESOLVE:shared/a.txt=alpha-from-f01+beta-from-f02', step: 0, keepContext: true }),
    });
    assert.equal(rw2.status, 200);

    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p8', kind: 'feature', featureId: 'r2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p8')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p8/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p8'));

    // Verify spawned rework run had `--tools` without `Bash` and received the active merge-conflicts prompt section
    const runsList = (await (await b.api('/api/runs?projectId=p8')).json()).runs;
    const reworkStepRun = runsList.find(r => r.agentId === 'be-1' && r.featureId === 'r2' && r.status === 'done');
    assert.ok(reworkStepRun);
    const reworkEvents = await collect(reworkStepRun.id, b.base, b.token);
    const reworkInit = reworkEvents.find(e => e.type === 'system' && e.subtype === 'init');
    const reworkExit = reworkEvents.find(e => e.type === 'exit');
    const toolsIdx = reworkInit.args.indexOf('--tools');
    assert.ok(toolsIdx >= 0, 'restrictTools passed --tools');
    assert.equal(reworkInit.args[toolsIdx + 1].split(',').includes('Bash'), false, 'rework agent ran without Bash');
    assert.match(reworkExit?.result || '', /Active merge conflicts in working directory[\s\S]*shared\/a\.txt/);

    // Verify worktree finalized a 2-parent merge commit and feature reached human review
    const parentsLine = execFileSync('git', ['rev-list', '--parents', '-n', '1', 'HEAD'], { cwd: wt2Dir, encoding: 'utf8' }).trim();
    assert.equal(parentsLine.split(/\s+/).length, 3, 'worktree HEAD is a 2-parent merge commit incorporating base branch');

    const r2ReadyForSecondApprove = (await (await b.api('/api/workspace')).json()).workspace.projects[0].features.find(f => f.id === 'r2');
    assert.equal(r2ReadyForSecondApprove.status, 'review');

    // 5) Second human approval now merges cleanly (200), updates main repo, and cleans up worktree + branch
    const secondApprove = await b.api('/api/projects/p8/features/r2/approve', { method: 'POST', body: '{}' });
    assert.equal(secondApprove.status, 200, await secondApprove.clone().text());
    const secondBody = await secondApprove.json();
    assert.equal(secondBody.ok, true);
    assert.equal(secondBody.merged, true);
    assert.equal(secondBody.feature.status, 'done');
    assert.equal(secondBody.feature.branch, '');
    assert.equal(secondBody.feature.mergeConflict, null);

    assert.equal(readFileSync(path.join(mainDir, 'shared', 'a.txt'), 'utf8').trim(), 'alpha-from-f01+beta-from-f02');
    assert.equal(existsSync(wt2Dir), false, 'merged worktree directory is cleaned up');
    assert.equal(execFileSync('git', ['branch', '--list', 'squad/*'], { cwd: mainDir, encoding: 'utf8' }).trim(), '');
  } finally {
    await b.stop();
  }
});

test('regression: binary file conflict without markers fails rework step and blocks approval without replacing main branch', async () => {
  const dir = tmp('squad-bin-conflict-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const mainHex = '89504e470d0a1a0a00010203';
    const featHex = '89504e470d0a1a0a00ffeedd';
    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }, { feature: 'F02', route: ['BACKEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p9',
      code: 'OP-009',
      folder: 'op-109-bin-conflict',
      briefing: `Binary conflict protection.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'b1', key: 'F01', title: 'Logo v1', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: `Write binary A.\nWORKTREE_BIN:assets/logo.bin=${mainHex}`, criteria: 'Writes logo.', outputs: [] },
        { id: 'b2', key: 'F02', title: 'Logo v2', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: `Write binary B.\nWORKTREE_BIN:assets/logo.bin=${featHex}`, criteria: 'Writes logo.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);

    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p9', kind: 'sprint', sprintId: 'sp-1' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p9')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p9/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p9'));

    const mainDir = path.join(projectsRoot, 'op-109-bin-conflict');
    assert.equal((await b.api('/api/projects/p9/features/b1/approve', { method: 'POST', body: '{}' })).status, 200);
    assert.deepEqual(readFileSync(path.join(mainDir, 'assets', 'logo.bin')), Buffer.from(mainHex, 'hex'));

    // First approval of F02 fails with 409 binary conflict
    const cf = await b.api('/api/projects/p9/features/b2/approve', { method: 'POST', body: '{}' });
    assert.equal(cf.status, 409);
    assert.equal((await cf.json()).conflict, true);

    // Rework where agent does nothing (`WORKTREE_NOOP`): binary conflict has no text markers, must fail step and never auto-commit!
    assert.equal((await b.api('/api/projects/p9/features/b2/rework', { method: 'POST', body: JSON.stringify({ notes: 'No-op rework.\nWORKTREE_NOOP', step: 0 }) })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p9', kind: 'feature', featureId: 'b2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p9')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p9/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p9'));

    const wsInfo = await (await b.api('/api/workspace')).json();
    const b2 = wsInfo.workspace.projects[0].features.find(f => f.id === 'b2');
    assert.equal(b2.status, 'ready', 'marker-less binary conflict must fail the rework step');
    assert.equal(b2.outputs.at(-1)?.error, true);
    assert.match(b2.outputs.at(-1)?.text || '', /binary or modify\/delete.*assets\/logo\.bin/i);

    // Direct approval guard: even if forced to review, approval must return 409 and leave main's binary intact
    const forced = structuredClone(wsInfo.workspace);
    forced.projects[0].features.find(f => f.id === 'b2').status = 'review';
    assert.equal((await (await b.api(`/api/workspace?base=${encodeURIComponent(wsInfo.rev)}`, { method: 'PUT', body: JSON.stringify(forced) })).json()).ok, true);
    const secondApprove = await b.api('/api/projects/p9/features/b2/approve', { method: 'POST', body: '{}' });
    assert.equal(secondApprove.status, 409);
    assert.deepEqual(readFileSync(path.join(mainDir, 'assets', 'logo.bin')), Buffer.from(mainHex, 'hex'), 'approved binary on main must not be replaced');
  } finally {
    await b.stop();
  }
});

test('regression: modify/delete conflict without markers fails rework step and blocks approval without resurrecting deleted file on main', async () => {
  const dir = tmp('squad-moddel-conflict-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    // Seed initial main repo with `legacy.txt` before branching F01 and F02 worktrees
    const mainDir = path.join(projectsRoot, 'op-110-moddel');
    mkdirSync(mainDir, { recursive: true });
    execFileSync('git', ['init', '-q'], { cwd: mainDir });
    writeFileSync(path.join(mainDir, 'legacy.txt'), 'original-v0\n', 'utf8');
    execFileSync('git', ['add', 'legacy.txt'], { cwd: mainDir });
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@localhost', 'commit', '-q', '-m', 'seed legacy.txt'], { cwd: mainDir });

    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }, { feature: 'F02', route: ['BACKEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p10',
      code: 'OP-010',
      folder: 'op-110-moddel',
      briefing: `Modify/delete conflict protection.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'd1', key: 'F01', title: 'Remove Legacy', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: 'Delete legacy.\nWORKTREE_DELETE:legacy.txt\nWORKTREE_WRITE:modern.txt=active', criteria: 'Deletes legacy.txt.', outputs: [] },
        { id: 'd2', key: 'F02', title: 'Edit Legacy', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Edit legacy.\nWORKTREE_WRITE:legacy.txt=edited-by-f02', criteria: 'Edits legacy.txt.', outputs: [] },
      ],
    });
    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);

    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p10', kind: 'sprint', sprintId: 'sp-1' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p10')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p10/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p10'));

    // Approve F01 -> legacy.txt is deleted on main
    assert.equal((await b.api('/api/projects/p10/features/d1/approve', { method: 'POST', body: '{}' })).status, 200);
    assert.equal(existsSync(path.join(mainDir, 'legacy.txt')), false, 'F01 deleted legacy.txt on main');

    // Approve F02 -> 409 modify/delete conflict
    const cf = await b.api('/api/projects/p10/features/d2/approve', { method: 'POST', body: '{}' });
    assert.equal(cf.status, 409);
    assert.equal(existsSync(path.join(mainDir, 'legacy.txt')), false);

    // Rework F02 where agent does nothing (`WORKTREE_NOOP`): must fail step and never commit/resurrect legacy.txt
    assert.equal((await b.api('/api/projects/p10/features/d2/rework', { method: 'POST', body: JSON.stringify({ notes: 'No-op rework.\nWORKTREE_NOOP', step: 0 }) })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p10', kind: 'feature', featureId: 'd2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p10')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p10/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p10'));

    const wsInfo = await (await b.api('/api/workspace')).json();
    const d2 = wsInfo.workspace.projects[0].features.find(f => f.id === 'd2');
    assert.equal(d2.status, 'ready', 'modify/delete conflict without git resolution must fail the rework step');
    assert.equal(d2.outputs.at(-1)?.error, true);
    assert.match(d2.outputs.at(-1)?.text || '', /binary or modify\/delete.*legacy\.txt/i);

    const forced = structuredClone(wsInfo.workspace);
    forced.projects[0].features.find(f => f.id === 'd2').status = 'review';
    assert.equal((await (await b.api(`/api/workspace?base=${encodeURIComponent(wsInfo.rev)}`, { method: 'PUT', body: JSON.stringify(forced) })).json()).ok, true);
    const secondApprove = await b.api('/api/projects/p10/features/d2/approve', { method: 'POST', body: '{}' });
    assert.equal(secondApprove.status, 409);
    assert.equal(existsSync(path.join(mainDir, 'legacy.txt')), false, 'deleted file on main must never be resurrected silently');
  } finally {
    await b.stop();
  }
});

test('regression: partially removed conflict markers (deleting only <<<<<<< or >>>>>>>) fail rework step and never reach main branch', async () => {
  const dir = tmp('squad-partial-marker-'); extraDirs.push(dir);
  const b = await startBridge(dir);
  try {
    const planJson = JSON.stringify({ plan: [{ feature: 'F01', route: ['FRONTEND'] }, { feature: 'F02', route: ['BACKEND'] }] });
    const ws = buildRunnerWorkspace({
      projectId: 'p11',
      code: 'OP-011',
      folder: 'op-111-partial-marker',
      briefing: `Partial marker protection.\nFAKE_PLAN:${planJson}`,
      concurrency: 2,
      features: [
        { id: 'm1', key: 'F01', title: 'Doc Main', scope: 'frontend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['fe-1'], dependencies: ['f-setup'], description: 'Write doc.\nWORKTREE_WRITE:shared/doc.txt=from-main\nWORKTREE_WRITE:shared/headings.md=Main Heading\\n=======\\nmain-body', criteria: 'Writes doc.', outputs: [] },
        { id: 'm2', key: 'F02', title: 'Doc Feat', scope: 'backend', priority: 'P1', sprintId: 'sp-1', status: 'ready', step: 0, route: ['be-1'], dependencies: ['f-setup'], description: 'Write doc.\nWORKTREE_WRITE:shared/doc.txt=from-feature\nWORKTREE_WRITE:shared/headings.md=Feature Heading\\n=======\\nfeature-body', criteria: 'Writes doc.', outputs: [] },
      ],
    });
    const fileOnlyTools = ['Read', 'Write', 'Edit', 'Glob', 'Grep'];
    for (const a of ws.agents) a.tools = fileOnlyTools;
    ws.settings.runtime.restrictTools = true;

    assert.equal((await b.api('/api/setup', { method: 'POST', body: JSON.stringify(ws) })).status, 201);
    assert.equal((await b.api('/api/config', { method: 'POST', body: JSON.stringify({ concurrency: 2 }) })).status, 200);

    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p11', kind: 'sprint', sprintId: 'sp-1' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p11')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p11/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p11'));

    const mainDir = path.join(projectsRoot, 'op-111-partial-marker');
    assert.equal((await b.api('/api/projects/p11/features/m1/approve', { method: 'POST', body: '{}' })).status, 200);
    assert.equal((await b.api('/api/projects/p11/features/m2/approve', { method: 'POST', body: '{}' })).status, 409);

    // 1) Delete only `<<<<<<<` line (leaving `=======` and `>>>>>>>`): must fail step and block approval!
    assert.equal((await b.api('/api/projects/p11/features/m2/rework', { method: 'POST', body: JSON.stringify({ notes: 'Strip start marker only.\nWORKTREE_STRIP_START:shared/doc.txt', step: 0 }) })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p11', kind: 'feature', featureId: 'm2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p11')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p11/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p11'));

    const wsInfo1 = await (await b.api('/api/workspace')).json();
    const m2After1 = wsInfo1.workspace.projects[0].features.find(f => f.id === 'm2');
    assert.equal(m2After1.status, 'ready', 'leftover >>>>>>> marker must fail the rework step');
    assert.equal(m2After1.outputs.at(-1)?.error, true);
    assert.match(m2After1.outputs.at(-1)?.text || '', /Unresolved merge conflict markers.*shared\/doc\.txt/);

    const wt2Dir = path.join(projectsRoot, '.worktrees', 'op-111-partial-marker', m2After1.branch.replace(/^squad\//, ''));
    const partialOnDisk = readFileSync(path.join(wt2Dir, 'shared', 'doc.txt'), 'utf8');
    assert.equal(partialOnDisk.includes('<<<<<<<'), false);
    assert.equal(partialOnDisk.includes('>>>>>>>'), true);

    // Pre-approval guard also rejects the partial marker
    const forced = structuredClone(wsInfo1.workspace);
    forced.projects[0].features.find(f => f.id === 'm2').status = 'review';
    assert.equal((await (await b.api(`/api/workspace?base=${encodeURIComponent(wsInfo1.rev)}`, { method: 'PUT', body: JSON.stringify(forced) })).json()).ok, true);
    assert.equal((await b.api('/api/projects/p11/features/m2/approve', { method: 'POST', body: '{}' })).status, 409);
    assert.equal(readFileSync(path.join(mainDir, 'shared', 'doc.txt'), 'utf8').trim(), 'from-main');

    // 2) Restore full conflict block then delete only `>>>>>>>` line (leaving `<<<<<<<` and `=======`): must also fail!
    writeFileSync(path.join(wt2Dir, 'shared', 'doc.txt'), '<<<<<<< HEAD\nfrom-feature\n=======\nfrom-main\n>>>>>>> main\n', 'utf8');
    assert.equal((await b.api('/api/projects/p11/features/m2/rework', { method: 'POST', body: JSON.stringify({ notes: 'Strip end marker only.\nWORKTREE_STRIP_END:shared/doc.txt', step: 0 }) })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p11', kind: 'feature', featureId: 'm2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p11')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p11/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p11'));

    const wsInfo2 = await (await b.api('/api/workspace')).json();
    const m2After2 = wsInfo2.workspace.projects[0].features.find(f => f.id === 'm2');
    assert.equal(m2After2.status, 'ready', 'leftover <<<<<<< marker must fail the rework step');
    assert.equal(m2After2.outputs.at(-1)?.error, true);

    // 3) Restore full conflict block then delete BOTH `<<<<<<<` and `>>>>>>>` (leaving lone conflict `=======` in both doc.txt and headings.md): must fail and block approval!
    writeFileSync(path.join(wt2Dir, 'shared', 'doc.txt'), '<<<<<<< HEAD\nfrom-feature\n=======\nfrom-main\n>>>>>>> main\n', 'utf8');
    const forcedMid = structuredClone(wsInfo2.workspace);
    forcedMid.projects[0].features.find(f => f.id === 'm2').status = 'review';
    assert.equal((await (await b.api(`/api/workspace?base=${encodeURIComponent(wsInfo2.rev)}`, { method: 'PUT', body: JSON.stringify(forcedMid) })).json()).ok, true);
    assert.equal((await b.api('/api/projects/p11/features/m2/rework', { method: 'POST', body: JSON.stringify({ notes: 'Strip outer markers leaving separator.\nWORKTREE_STRIP_BOTH:shared/doc.txt\nWORKTREE_STRIP_BOTH:shared/headings.md', step: 0 }) })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p11', kind: 'feature', featureId: 'm2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p11')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p11/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p11'));

    const wsInfo3 = await (await b.api('/api/workspace')).json();
    const m2After3 = wsInfo3.workspace.projects[0].features.find(f => f.id === 'm2');
    assert.equal(m2After3.status, 'ready', 'lone ======= separator must fail the rework step');
    assert.equal(m2After3.outputs.at(-1)?.error, true);
    assert.match(m2After3.outputs.at(-1)?.text || '', /shared\/doc\.txt/);
    assert.match(m2After3.outputs.at(-1)?.text || '', /shared\/headings\.md/);
    const loneSepDisk = readFileSync(path.join(wt2Dir, 'shared', 'doc.txt'), 'utf8');
    assert.equal(loneSepDisk.includes('<<<<<<<') || loneSepDisk.includes('>>>>>>>'), false);
    assert.equal(loneSepDisk.includes('======='), true);

    const forced3 = structuredClone(wsInfo3.workspace);
    forced3.projects[0].features.find(f => f.id === 'm2').status = 'review';
    assert.equal((await (await b.api(`/api/workspace?base=${encodeURIComponent(wsInfo3.rev)}`, { method: 'PUT', body: JSON.stringify(forced3) })).json()).ok, true);
    assert.equal((await b.api('/api/projects/p11/features/m2/approve', { method: 'POST', body: '{}' })).status, 409);

    // 4) Cleanly remove conflict markers while keeping BOTH sides' Markdown setext `=======` headings -> commits merge and approves (200)
    assert.equal((await b.api('/api/projects/p11/features/m2/rework', {
      method: 'POST',
      body: JSON.stringify({
        notes: 'Clean resolution keeping both setext headings.\nWORKTREE_RESOLVE:shared/doc.txt=from-main+from-feature\nWORKTREE_RESOLVE:shared/headings.md=Main Heading\\n=======\\nmain-body\\n\\nFeature Heading\\n=======\\nfeature-body',
        step: 0,
      }),
    })).status, 200);
    assert.equal((await b.api('/api/runner/start', { method: 'POST', body: JSON.stringify({ projectId: 'p11', kind: 'feature', featureId: 'm2' }) })).status, 201);
    await waitFor(async () => (await (await b.api('/api/runner')).json()).runners?.find(r => r.projectId === 'p11')?.phase === 'awaiting');
    assert.equal((await b.api('/api/runner/p11/approve', { method: 'POST', body: '{}' })).status, 200);
    await waitFor(async () => !(await (await b.api('/api/runner')).json()).runners?.some(r => r.projectId === 'p11'));

    const finalApprove = await b.api('/api/projects/p11/features/m2/approve', { method: 'POST', body: '{}' });
    assert.equal(finalApprove.status, 200, await finalApprove.clone().text());
    assert.equal(readFileSync(path.join(mainDir, 'shared', 'doc.txt'), 'utf8').trim(), 'from-main+from-feature');
    assert.equal(
      readFileSync(path.join(mainDir, 'shared', 'headings.md'), 'utf8').replace(/\r\n/g, '\n').trim(),
      'Main Heading\n=======\nmain-body\n\nFeature Heading\n=======\nfeature-body'
    );
  } finally {
    await b.stop();
  }
});



