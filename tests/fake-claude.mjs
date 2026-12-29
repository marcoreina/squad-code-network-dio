#!/usr/bin/env node
// Stand-in for `claude` used by bridge tests: mimics `claude -p --output-format stream-json`.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--version')) { console.log('9.9.9 (Fake Claude)'); process.exit(0); }

const opt = name => { const i = args.indexOf(name); return i > -1 ? args[i + 1] : null; };
if (opt('--input-format') === 'stream-json') {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if (msg.type === 'control_request' && msg.request?.subtype === 'initialize') {
        process.stdout.write(JSON.stringify({
          type: 'control_response',
          response: {
            subtype: 'success',
            request_id: msg.request_id,
            response: {
              account: { email: 'test@example.com', subscriptionType: 'Claude Pro', apiProvider: 'firstParty' },
              models: [
                { value: 'default', resolvedModel: 'claude-opus-5-5', displayName: 'Default (recommended)', description: 'Opus 5.5', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
                { value: 'opus', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'For complex work', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
                { value: 'sonnet', resolvedModel: 'claude-sonnet-5-5', displayName: 'Sonnet 5.5', description: 'Most efficient for simpler tasks', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
                { value: 'fable', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', description: 'For your toughest challenges', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
                { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5', description: 'Fastest for quick answers', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
                { value: 'claude-haiku-4-5-20251001', resolvedModel: 'claude-haiku-4-5-20251001', displayName: 'Haiku 4.5', description: 'Fastest for quick answers' },
              ],
            },
          },
        }) + '\n');
        process.exit(0);
      }
    }
  });
} else {
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => { input += d; });
process.stdin.on('end', () => {
  const emit = obj => process.stdout.write(JSON.stringify(obj) + '\n');
  const sysFile = opt('--append-system-prompt-file');
  const system = sysFile ? readFileSync(sysFile, 'utf8') : '';
  const settingsFile = opt('--settings');
  const settings = settingsFile ? JSON.parse(readFileSync(settingsFile, 'utf8')) : null;
  const agentsFile = opt('--agents');
  const agents = agentsFile ? JSON.parse(readFileSync(agentsFile, 'utf8')) : null;
  const noTools = opt('--tools') === '';
  // GITCHECK in the prompt: report the repository git finds from the cwd, as the agents' git commands would (null = none).
  let gitTop;
  if (input.includes('GITCHECK')) { try { gitTop = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { gitTop = null; } }
  emit({ type: 'system', subtype: 'init', cwd: process.cwd(), gitCeiling: process.env.GIT_CEILING_DIRECTORIES || null, gitTop, session_id: 'fake-session', model: opt('--model') || 'default', permissionMode: opt('--permission-mode') || 'default', args, settings, agents, foregroundAgents: process.env.CLAUDE_CODE_DISABLE_BACKGROUND_TASKS === '1' });
  if (noTools) {
    const planMatch = input.match(/FAKE_PLAN:(\{[^\n\r]+\})/);
    if (planMatch) {
      const reply = `Routes prepared for the sprint.\n\`\`\`json\n${planMatch[1]}\n\`\`\``;
      emit({ type: 'assistant', message: { content: [{ type: 'text', text: reply }] } });
      emit({ type: 'result', subtype: 'success', is_error: false, result: reply, total_cost_usd: 0.001, duration_ms: 10, num_turns: 1, session_id: 'fake-plan-session' });
      return;
    }
  }
  // With squad colleagues, call the first one through the Agent tool (as Claude Code streams it).
  const colleague = agents && Object.keys(agents)[0];
  if (colleague && !input.includes('SLEEP') && !input.includes('FAIL') && (noTools || !input.includes('WORKTREE_ERROR'))) {
    emit({ type: 'assistant', message: { content: [{ type: 'text', text: 'I will ask a colleague.' }, { type: 'tool_use', id: 'call-1', name: 'Agent', input: { subagent_type: colleague, description: 'question', prompt: 'Can you confirm the contract?' } }] } });
    if (args.includes('--forward-subagent-text')) emit({ type: 'assistant', parent_tool_use_id: 'call-1', message: { content: [{ type: 'text', text: `This is ${colleague}, analyzing.` }, { type: 'tool_use', id: 'sub-1', name: 'Read', input: { file_path: 'docs/api.md' } }] } });
    // Same framing as Claude Code 2.1.x for a foreground subagent's hand-back.
    emit({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'call-1', content: [{ type: 'text', text: '[Subagent hand-back] The text below is the final report of a subagent. The report follows:\n  Contract confirmed.\nagentId: fake-agent (use SendMessage to continue this agent)\n<usage>subagent_tokens: 10</usage>' }] }] } });
  }
  if (input.includes('SLEEP')) { setTimeout(() => {}, 60_000); return; }
  if (input.includes('FAIL') || (!noTools && input.includes('WORKTREE_ERROR'))) { process.stderr.write('fake failure\n'); emit({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'fake failure', session_id: 'fake-session' }); process.exit(1); }
  const finish = () => {
    const written = [];
    if (!noTools && !input.includes('WORKTREE_NOOP')) {
      const resolved = new Set();
      for (const m of input.matchAll(/WORKTREE_STRIP_START:([^\s|]+)/g)) {
        const fp = path.join(process.cwd(), m[1]);
        const cur = readFileSync(fp, 'utf8');
        const stripped = cur.split('\n').filter(l => !l.replace(/\r$/, '').startsWith('<<<<<<<')).join('\n');
        writeFileSync(fp, stripped, 'utf8');
        resolved.add(m[1]);
        written.push(m[1]);
      }
      for (const m of input.matchAll(/WORKTREE_STRIP_END:([^\s|]+)/g)) {
        const fp = path.join(process.cwd(), m[1]);
        const cur = readFileSync(fp, 'utf8');
        const stripped = cur.split('\n').filter(l => !l.replace(/\r$/, '').startsWith('>>>>>>>')).join('\n');
        writeFileSync(fp, stripped, 'utf8');
        resolved.add(m[1]);
        written.push(m[1]);
      }
      for (const m of input.matchAll(/WORKTREE_STRIP_BOTH:([^\s|]+)/g)) {
        const fp = path.join(process.cwd(), m[1]);
        const cur = readFileSync(fp, 'utf8');
        const stripped = cur
          .split('\n')
          .filter(l => {
            const clean = l.replace(/\r$/, '');
            return !clean.startsWith('<<<<<<<') && !clean.startsWith('>>>>>>>');
          })
          .join('\n');
        writeFileSync(fp, stripped, 'utf8');
        resolved.add(m[1]);
        written.push(m[1]);
      }
      for (const m of input.matchAll(/WORKTREE_RESOLVE:([^\s=|]+)=([^\n\r|]+)/g)) {
        const fp = path.join(process.cwd(), m[1]);
        const cur = readFileSync(fp, 'utf8');
        if (!cur.includes('<<<<<<<') && !cur.includes('>>>>>>>') && !cur.includes('=======')) {
          process.stderr.write(`expected conflict markers in ${m[1]}\n`);
          emit({ type: 'result', subtype: 'error_during_execution', is_error: true, result: `expected conflict markers in ${m[1]}`, session_id: 'fake-session' });
          process.exit(1);
        }
        writeFileSync(fp, m[2].replace(/\\n/g, '\n') + '\n', 'utf8');
        resolved.add(m[1]);
        written.push(m[1]);
      }
      for (const m of input.matchAll(/WORKTREE_BIN:([^\s=|]+)=([0-9a-fA-F]+)/g)) {
        if (resolved.has(m[1])) continue;
        const fp = path.join(process.cwd(), m[1]);
        mkdirSync(path.dirname(fp), { recursive: true });
        writeFileSync(fp, Buffer.from(m[2], 'hex'));
        written.push(m[1]);
      }
      for (const m of input.matchAll(/WORKTREE_DELETE:([^\s|]+)/g)) {
        if (resolved.has(m[1])) continue;
        rmSync(path.join(process.cwd(), m[1]), { force: true });
        written.push(m[1]);
      }
      for (const m of input.matchAll(/WORKTREE_WRITE:([^\s=|]+)=([^\n\r|]+)/g)) {
        if (resolved.has(m[1])) continue;
        const fp = path.join(process.cwd(), m[1]);
        if (existsSync(fp) && readFileSync(fp, 'utf8').includes('<<<<<<<')) continue;
        mkdirSync(path.dirname(fp), { recursive: true });
        writeFileSync(fp, m[2].replace(/\\n/g, '\n') + '\n', 'utf8');
        written.push(m[1]);
      }
    }
    emit({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: written[0] || 'README.md' } }] } });
    if (args.includes('--include-partial-messages')) for (const text of ['wor', 'king']) emit({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } });
    emit({ type: 'assistant', message: { content: [{ type: 'text', text: 'working' }] } });
    emit({ type: 'result', subtype: 'success', is_error: false, result: `ECHO:${input.trim()}|SYS:${system.trim()}`, total_cost_usd: 0.001, duration_ms: 12, num_turns: 1, session_id: 'fake-session' });
  };
  const silentFileMatch = input.match(/SILENT_FILE:([^\s|]+)/);
  if (silentFileMatch) {
    const flagPath = path.join(process.cwd(), silentFileMatch[1]);
    const deadline = Date.now() + 15_000;
    const poll = () => {
      if (existsSync(flagPath) || Date.now() >= deadline) finish();
      else setTimeout(poll, 15);
    };
    setTimeout(poll, 15);
    return;
  }
  const silentMatch = input.match(/SILENT:(\d+)/) || (!noTools ? input.match(/WORKTREE_DELAY:(\d+)/) : null);
  if (silentMatch) { setTimeout(finish, Number(silentMatch[1])); return; }
  finish();
});
}
