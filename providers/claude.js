'use strict';
// Claude Code adapter (`claude -p`): everything the bridge needs to know about this CLI. The interface is described in index.js.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { IS_WIN, longPath, resolveBin, spawnBin, killTree } = require('./process.js');

const PERMISSION_MODES = ['acceptEdits', 'auto', 'bypassPermissions', 'manual', 'dontAsk', 'plan'];
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const TOOL_RE = /^[A-Za-z][A-Za-z0-9_]*(\([^()\r\n"]{0,200}\))?$|^mcp__[A-Za-z0-9_-]+(__[A-Za-z0-9_*-]+)?$/;
const MODEL_RE = /^[A-Za-z0-9._\-\[\]]{1,80}$/;
const MODELS_TTL_MS = 15 * 60 * 1000;
const MODELS_ERR_TTL_MS = 15 * 1000;

/* Claude Code loads CLAUDE.md from every folder above the cwd: project runs skip this app's own instructions.
 * Absolute patterns plus a `**`-anchored variant (last two non-drive segments of ROOT) when deep enough. */
function memoryExcludesFor(rootDir) {
  const root = longPath(rootDir).replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = root.split('/').filter(Boolean);
  const withoutDrive = /^[A-Za-z]:$/.test(parts[0] || '') ? parts.slice(1) : parts;
  const tail = withoutDrive.length >= 2 ? withoutDrive.slice(-2).join('/') : '';
  const files = ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', '.claude/CLAUDE.md', '.claude/rules/**'];
  const absPrefix = root ? `${root}/` : '/';
  return [...files.map(f => `${absPrefix}${f}`), ...(tail ? files.map(f => `**/${tail}/${f}`) : [])];
}

/** Claude Code's part of the run options (the bridge validates the folder and the timeout). Throws on anything outside the whitelist. */
function validateOptions(o) {
  const out = {};
  if (o.model) { if (!MODEL_RE.test(o.model)) throw new Error('Invalid model.'); out.model = o.model; }
  if (o.resume !== undefined && o.resume !== null && o.resume !== '') {
    const r = String(o.resume).trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(r)) throw new Error('Invalid session ID for --resume.');
    out.resume = r;
  }
  if (o.permissionMode) { if (!PERMISSION_MODES.includes(o.permissionMode)) throw new Error('Invalid permission mode.'); out.permissionMode = o.permissionMode; }
  if (o.effort) { if (!EFFORTS.includes(o.effort)) throw new Error('Invalid effort level.'); out.effort = o.effort; }
  if (o.maxBudgetUsd !== undefined && o.maxBudgetUsd !== '' && o.maxBudgetUsd !== null) {
    const n = Number(o.maxBudgetUsd); if (!Number.isFinite(n) || n <= 0 || n > 1000) throw new Error('Invalid maximum budget.'); out.maxBudgetUsd = String(n);
  }
  const tools = list => (Array.isArray(list) ? list : []).map(String).map(s => s.trim()).filter(Boolean).slice(0, 60);
  out.allowedTools = tools(o.allowedTools); out.disallowedTools = tools(o.disallowedTools);
  for (const t of [...out.allowedTools, ...out.disallowedTools]) if (!TOOL_RE.test(t)) throw new Error(`Invalid tool: ${t}`);
  // Optional hard restriction of the built-in tool set (maps to --tools). null = Claude Code defaults.
  out.tools = Array.isArray(o.tools) ? tools(o.tools) : null;
  if (out.tools) for (const t of out.tools) if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(t)) throw new Error(`Invalid tool: ${t}`);
  out.addDirs = (Array.isArray(o.addDirs) ? o.addDirs : []).map(String).map(s => s.trim()).filter(Boolean).slice(0, 10).map(d => path.resolve(d));
  out.addDirs = out.addDirs.map(d => fs.existsSync(d) ? longPath(d) : d);
  for (const d of out.addDirs) if (!fs.existsSync(d)) throw new Error(`Additional directory does not exist: ${d}`);
  // Streams text deltas as `stream_event` lines (chat bubbles grow while the model writes).
  out.partial = o.partial === true;
  // Squad colleagues the agent may call with the Agent tool (--agents file) and their text in the stream (--forward-subagent-text).
  out.agents = validateAgents(o.agents);
  out.forwardSubagents = o.forwardSubagents === true;
  return out;
}

/** CLI-defined subagents: whitelisted fields only, bounded sizes. null = none. */
function validateAgents(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid agents.');
  const entries = Object.entries(value);
  if (entries.length > 20) throw new Error('Up to 20 agents per run.');
  const out = {};
  for (const [key, def] of entries) {
    if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(key)) throw new Error(`Invalid agent identifier: ${key.slice(0, 60)}`);
    if (!def || typeof def !== 'object' || Array.isArray(def)) throw new Error(`Invalid definition for agent ${key}.`);
    const description = typeof def.description === 'string' ? def.description.trim() : '';
    if (!description || description.length > 1000) throw new Error(`Invalid description for agent ${key}.`);
    const agent = { description, prompt: typeof def.prompt === 'string' ? def.prompt.slice(0, 60000) : '' };
    if (def.tools !== undefined) {
      if (!Array.isArray(def.tools) || def.tools.length > 30 || !def.tools.every(t => typeof t === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(t))) throw new Error(`Invalid tools for agent ${key}.`);
      agent.tools = def.tools;
    }
    if (def.model) { if (!MODEL_RE.test(def.model)) throw new Error(`Invalid model for agent ${key}.`); agent.model = def.model; }
    if (def.effort) { if (!EFFORTS.includes(def.effort)) throw new Error(`Invalid effort for agent ${key}.`); agent.effort = def.effort; }
    out[key] = agent;
  }
  if (JSON.stringify(out).length > 400000) throw new Error('Agents definition is too large.');
  return entries.length ? out : null;
}

/** One stdout line (stream-json) as an event. The app's event format is Claude Code's own, so nothing is translated here. */
function parseEvent(line) {
  try { const evt = JSON.parse(line); if (evt) return evt; } catch {}
  return { type: 'raw', text: line.slice(0, 4000) };
}
const isResult = evt => evt.type === 'result';

/** The closing `result` event (null when the CLI never sent one) in the bridge's terms. */
function readResult(event) {
  const r = event || {};
  return {
    isError: !!r.is_error, error: (r.is_error && r.result) || '', text: typeof r.result === 'string' ? r.result : '',
    costUsd: r.total_cost_usd ?? r.cost_usd ?? null, durationMs: r.duration_ms ?? null,
    numTurns: r.num_turns ?? null, sessionId: r.session_id ?? null,
  };
}

/** settings.json of a scope; `base` is the home folder (user) or the project folder (project, local). */
const settingsFile = (scope, base) => path.join(base, '.claude', scope === 'local' ? 'settings.local.json' : 'settings.json');

function createClaudeAdapter({ root, home, getTmpDir }) {
  const defaultBin = process.env.SQUAD_CLAUDE_BIN || 'claude';
  const memoryExcludes = memoryExcludesFor(root);
  const versionCache = new Map();
  const modelsCache = new Map();
  const modelsInflight = new Map();
  const entrypoint = () => ({ CLAUDE_CODE_ENTRYPOINT: process.env.CLAUDE_CODE_ENTRYPOINT || 'squad-code-bridge' });

  async function version(bin) {
    const resolved = await resolveBin(bin);
    if (!resolved) return { resolved: null, version: null, error: `Executable "${bin}" not found in PATH.` };
    if (versionCache.has(resolved)) return versionCache.get(resolved);
    const info = await new Promise(resolve => {
      const child = spawnBin(resolved, ['--version'], { windowsHide: true });
      let out = ''; let err = '';
      const timer = setTimeout(() => child.kill(), 15000);
      child.stdout.on('data', d => { out += d; });
      child.stderr.on('data', d => { err += d; });
      child.on('error', e => { clearTimeout(timer); resolve({ resolved, version: null, error: e.message }); });
      child.on('close', code => {
        clearTimeout(timer);
        if (code === 0) resolve({ resolved, version: out.trim().split(/\r?\n/)[0] || 'unknown', error: null });
        else resolve({ resolved, version: null, error: (err || out).trim().slice(0, 500) || `exit ${code}` });
      });
    });
    if (info.version) versionCache.set(resolved, info);
    return info;
  }

  function authFingerprint() {
    const files = [path.join(home, '.claude.json'), path.join(home, '.claude', '.credentials.json'), path.join(home, '.claude', 'settings.json')];
    const parts = files.map(f => {
      try { const st = fs.statSync(f); return `${st.mtimeMs}:${st.size}`; } catch { return '0'; }
    });
    for (const k of ['ANTHROPIC_BASE_URL', 'ANTHROPIC_API_KEY', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX']) {
      if (process.env[k]) parts.push(`${k}=${process.env[k].slice(-12)}`);
    }
    return parts.join('|');
  }

  /** Query Claude Code's `initialize` control handshake for the account's live models (on demand, no prompt, zero token cost). */
  async function models(bin, { refresh = false } = {}) {
    const cleanBin = typeof bin === 'string' && bin.trim() && !/[\0\r\n]/.test(bin) ? bin.trim().slice(0, 400) : defaultBin;
    const resolved = await resolveBin(cleanBin);
    if (!resolved) return { ok: false, models: [], account: null, cached: false, error: `Executable "${cleanBin}" not found in PATH.` };
    const fp = authFingerprint();
    const cached = modelsCache.get(resolved);
    const ttl = cached?.data?.ok ? MODELS_TTL_MS : MODELS_ERR_TTL_MS;
    if (!refresh && cached && cached.fp === fp && Date.now() - cached.at < ttl) {
      return { ...cached.data, cached: true, resolved };
    }
    const key = `${resolved}|${fp}`;
    if (modelsInflight.has(key)) return modelsInflight.get(key);

    const probe = new Promise(resolve => {
      const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--setting-sources', 'user'];
      const child = spawnBin(resolved, args, {
        cwd: getTmpDir(), windowsHide: true, detached: !IS_WIN,
        env: { ...process.env, ...entrypoint() },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let out = '', err = '', done = false;
      const finish = res => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        killTree(child);
        modelsCache.set(resolved, { at: Date.now(), fp, data: { ok: res.ok, models: res.models, account: res.account, ...(res.error ? { error: res.error } : {}) } });
        resolve(res);
      };
      const timer = setTimeout(() => finish({ ok: false, models: [], account: null, cached: false, resolved, error: 'Timed out while querying Claude Code models.' }), 12000);
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        out += chunk;
        let nl;
        while ((nl = out.indexOf('\n')) >= 0) {
          const line = out.slice(0, nl).trim(); out = out.slice(nl + 1);
          if (!line) continue;
          let msg; try { msg = JSON.parse(line); } catch { continue; }
          if (msg.type === 'control_response' && msg.response?.request_id === 'models') {
            if (msg.response.subtype !== 'success') {
              return finish({ ok: false, models: [], account: null, cached: false, resolved, error: msg.response.error || 'Failed to query models.' });
            }
            const resp = msg.response.response || {};
            const models = Array.isArray(resp.models) ? resp.models : [];
            return finish({ ok: true, models, account: resp.account || null, cached: false, resolved });
          }
        }
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', d => { err = (err + d).slice(-1500); });
      child.on('error', e => finish({ ok: false, models: [], account: null, cached: false, resolved, error: e.message }));
      child.on('close', code => finish({ ok: false, models: [], account: null, cached: false, resolved, error: err.trim() || `claude exited with code ${code}` }));
      child.stdin.on('error', () => {});
      child.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } }) + '\n');
    }).finally(() => { modelsInflight.delete(key); });

    modelsInflight.set(key, probe);
    return probe;
  }

  /** Writes the run's temp files and builds its command line. */
  async function prepareRun({ id, prompt, systemPrompt, opts }) {
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-prompts', 'none'];
    let sysFile = null, settingsFile = null, agentsFile = null;
    // OS temp cleanup can remove the (usually empty) folder while the bridge keeps running.
    const tmpDir = (systemPrompt.trim() || opts.projectRun || opts.agents) ? getTmpDir() : '';
    if (systemPrompt.trim()) {
      sysFile = path.join(tmpDir, `${id}.system.md`);
      await fsp.writeFile(sysFile, systemPrompt, 'utf8');
      args.push('--append-system-prompt-file', sysFile);
    }
    if (opts.projectRun) {
      settingsFile = path.join(tmpDir, `${id}.settings.json`);
      // The file tools also refuse reads outside the project folder (and --add-dir), so agents never take this app or the
      // person's other folders for the project.
      await fsp.writeFile(settingsFile, JSON.stringify({ claudeMdExcludes: memoryExcludes, permissions: { blockReadsOutsideWorkingDirectories: true } }), 'utf8');
      args.push('--settings', settingsFile);
    }
    if (opts.agents) {
      agentsFile = path.join(tmpDir, `${id}.agents.json`);
      await fsp.writeFile(agentsFile, JSON.stringify(opts.agents), 'utf8');
      args.push('--agents', agentsFile);
    }
    if (opts.forwardSubagents) args.push('--forward-subagent-text');
    if (opts.resume) args.push('--resume', opts.resume);
    if (opts.model) args.push('--model', opts.model);
    if (opts.permissionMode) args.push('--permission-mode', opts.permissionMode);
    if (opts.effort) args.push('--effort', opts.effort);
    if (opts.maxBudgetUsd) args.push('--max-budget-usd', opts.maxBudgetUsd);
    if (opts.tools) args.push('--tools', opts.tools.length ? opts.tools.join(',') : '');
    if (opts.allowedTools.length) args.push('--allowedTools', opts.allowedTools.join(','));
    if (opts.disallowedTools.length) args.push('--disallowedTools', opts.disallowedTools.join(','));
    for (const d of opts.addDirs) args.push('--add-dir', d);
    if (opts.partial) args.push('--include-partial-messages');
    const placeholders = new Map([[sysFile, '<system-prompt-file>'], [settingsFile, '<settings-file>'], [agentsFile, '<agents-file>']]);
    return {
      args, displayArgs: args.map(a => placeholders.get(a) ?? a),
      // With squad colleagues, calls run in the foreground: the Agent tool result is the colleague's answer, not a launch notice.
      env: { ...entrypoint(), ...(opts.agents ? { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' } : {}) },
      stdin: prompt,
      files: [sysFile, settingsFile, agentsFile].filter(Boolean),
    };
  }

  return {
    id: 'claude', label: 'Claude Code', command: 'claude', defaultBin,
    version, models, validateOptions, prepareRun, parseEvent, isResult, readResult,
    // Only Claude Code: behind the /api/claude/* routes.
    settingsFile, clearModels: () => modelsCache.clear(),
  };
}

module.exports = { createAdapter: createClaudeAdapter, memoryExcludesFor };
