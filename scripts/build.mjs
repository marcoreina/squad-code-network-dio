#!/usr/bin/env node
// Build the standalone SQUAD/CODE interface (index.html) using esbuild for src/app/.
//   node scripts/build.mjs          writes index.html
//   node scripts/build.mjs --copy   also writes ../squad-code-network.html
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { buildSoulsScript, catalogPlugin, checkAgentSouls, loadCatalog, loadSouls } from './catalog.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = path.join(ROOT, 'src');

const PRELUDE_SCRIPTS = [
  'portraits.js',
  'avatars.js',
  'conventions.js',
  'souls.js',
  'vendor/three.min.js',
  'city.js',
];

/** Bundles src/app/main.js into a single classic IIFE script for inline embedding. */
export async function bundleApp() {
  const result = await esbuild.build({
    entryPoints: [path.join(SRC, 'app', 'main.js')],
    bundle: true,
    format: 'iife',
    target: 'es2020',
    write: false,
    charset: 'utf8',
    logLevel: 'silent',
    plugins: [catalogPlugin(ROOT)],
  });
  return result.outputFiles[0].text.replace(/^\(\(\)\s*=>\s*\{/, "(() => {\n  'use strict';");
}

/** Builds index.html (and optionally ../squad-code-network.html). */
export async function build({ copy = false, quiet = false } = {}) {
  const read = file => readFileSync(path.join(SRC, file), 'utf8');
  const soulsData = loadSouls(ROOT);
  checkAgentSouls(soulsData.souls, loadCatalog(ROOT));
  const appBundle = await bundleApp();
  const scripts = [...PRELUDE_SCRIPTS.map(f => (f === 'souls.js' ? buildSoulsScript(ROOT, soulsData) : read(f))), appBundle]
    .join('\n')
    .replace(/<\/script/gi, '<\\/script');
  const css = read('styles.css');
  const html = read('shell.html')
    .replace('<!--STYLE-->', () => '<style>\n' + css + '\n</style>')
    .replace('<!--SCRIPTS-->', () => '<script>\n' + scripts + '\n</script>')
    .replace(/\r\n/g, '\n');

  const outFile = path.join(ROOT, 'index.html');
  writeFileSync(outFile, html, 'utf8');
  const kb = Math.round(Buffer.byteLength(html, 'utf8') / 1024);

  if (copy) {
    const copyFile = path.join(path.dirname(ROOT), 'squad-code-network.html');
    writeFileSync(copyFile, html, 'utf8');
    if (!quiet) console.log(`Copied to ${copyFile}`);
  }
  if (!quiet) console.log(`Built ${kb} KB self-contained HTML`);
  return { html, kb };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  build({ copy: process.argv.includes('--copy') }).catch(err => {
    console.error(err.message || err);
    process.exit(1);
  });
}
