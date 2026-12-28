#!/usr/bin/env node
// Dev runner: builds index.html, starts the bridge, rebuilds on src/ and catalog/ changes and restarts on server.js / db.js / providers/ changes.
//   npm run dev [-- --port 4317]
import { spawn } from 'node:child_process';
import { watch } from 'node:fs';
import path from 'node:path';
import { build, ROOT, SRC } from './build.mjs';

const serverArgs = process.argv.slice(2);
const stamp = () => new Date().toLocaleTimeString('en-US', { hour12: false });
const say = msg => console.log(`\x1b[36m[dev ${stamp()}]\x1b[0m ${msg}`);

let server = null, restarting = false;
function start() {
  server = spawn(process.execPath, [path.join(ROOT, 'server.js'), ...serverArgs], { cwd: ROOT, stdio: 'inherit' });
  server.on('exit', code => {
    server = null;
    if (restarting) { restarting = false; start(); }
    else if (code !== null && code !== 0) say(`bridge exited with code ${code}. Waiting for changes to restart...`);
  });
}
function restart() {
  say('bridge changed, restarting (reload the page to refresh the token)');
  if (server) { restarting = true; server.kill(); } else start();
}

const debounce = (fn, ms = 150) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
let building = false, again = false;
async function runBuild(initial = false) {
  if (building) { again = true; return; }
  building = true;
  try {
    const { kb } = await build({ quiet: true });
    say(`index.html built (${kb} KB)${initial ? '' : ' — reload the page to see changes'}`);
  } catch (err) {
    say(`${initial ? 'initial ' : ''}build failed: ${err.message}`);
    if (initial) process.exit(1);
  } finally {
    building = false;
    if (again) { again = false; runBuild(false); }
  }
}

await runBuild(true);
start();
const rebuild = debounce(() => runBuild(false), 150);
watch(SRC, { recursive: true }, (_event, file) => { if (file && /\.(js|mjs|css|html)$/.test(file)) rebuild(); });
watch(path.join(ROOT, 'catalog'), { recursive: true }, (_event, file) => { if (file && /\.md$/.test(file)) rebuild(); });
const restartSoon = debounce(restart, 200);
for (const file of ['server.js', 'db.js']) watch(path.join(ROOT, file), restartSoon);
for (const dir of ['providers', 'runner']) watch(path.join(ROOT, dir), (_event, file) => { if (file && /\.js$/.test(file)) restartSoon(); });
say('watching src/, catalog/, server.js, db.js, providers/, and runner/. Press Ctrl+C to exit.');

const stop = () => { if (server) server.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
