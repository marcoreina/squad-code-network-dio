'use strict';
// Process helpers shared by the bridge (server.js) and the provider adapters: find, spawn and stop a CLI on Windows and POSIX.
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');

const IS_WIN = process.platform === 'win32';

/** Resolve an executable name to a full path (Windows needs to know .exe vs .cmd). */
function resolveBin(bin) {
  return new Promise(resolve => {
    if (path.isAbsolute(bin) || bin.includes('/') || bin.includes('\\')) return resolve(fs.existsSync(bin) ? path.resolve(bin) : null);
    execFile(IS_WIN ? 'where' : 'which', [bin], { windowsHide: true }, (err, stdout) => {
      if (err) return resolve(null);
      const lines = String(stdout).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const pick = IS_WIN ? (lines.find(l => /\.(exe|cmd|bat)$/i.test(l)) || lines[0]) : lines[0];
      resolve(pick || null);
    });
  });
}

/** Expand Windows 8.3 short names (C:\USER~1) that Claude Code's path safety checks reject. */
const longPath = p => { try { return fs.realpathSync.native(p); } catch { return p; } };

// Escape " as "" and % as "^%" (closing quotes around ^% so cmd.exe /c does not expand %VAR% while keeping metacharacters quoted).
const cmdQuote = s => /^[A-Za-z0-9_\-.:\\/=@,+]+$/.test(s) ? s : `"${String(s).replace(/"/g, '""').replace(/%/g, '"^%"')}"`;

/** Spawn an executable; .cmd/.bat on Windows must go through cmd.exe. Args are simple tokens only. */
function spawnBin(resolved, args, opts) {
  if (IS_WIN && /\.(cmd|bat)$/i.test(resolved)) {
    const line = [resolved, ...args].map(cmdQuote).join(' ');
    return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { ...opts, windowsVerbatimArguments: true });
  }
  if (/\.(mjs|cjs|js)$/i.test(resolved)) return spawn(process.execPath, [resolved, ...args], opts);
  return spawn(resolved, args, opts);
}

function killTree(child, { win = IS_WIN, execFileFn = execFile, killGroup = process.kill, graceMs = 2000 } = {}) {
  if (!child || child.exitCode !== null || child.killed) return;
  if (win) {
    execFileFn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, timeout: 5000 }, err => {
      if (err && child.exitCode === null && !child.killed) {
        try { child.kill(); } catch {}
      }
    });
    return;
  }
  const pid = child.pid;
  const send = sig => {
    try { killGroup(-pid, sig); }
    catch { if (child.exitCode === null) { try { child.kill(sig); } catch {} } }
  };
  send('SIGTERM');
  const escalate = setTimeout(() => send('SIGKILL'), graceMs);
  escalate.unref?.();
}

/** Removes a run's temp files; a file that is missing or busy is left for the temp folder cleanup at shutdown. */
const removeFiles = files => Promise.all(files.map(f => fsp.rm(f, { force: true }).catch(() => {})));

module.exports = { IS_WIN, longPath, resolveBin, cmdQuote, spawnBin, killTree, removeFiles };
