// Agent template catalog: catalog/agents/<group>/NN-slug.md -> { commander, adr, prd, op: { <category>: [...] }, pt }.
// One Markdown file per template. Front matter (between `---` lines) holds the language-neutral fields; each `## <lang>` section
// holds the translatable ones (`specialty`, `description`, `style`). `en` is the base and `pt-BR` pairs with it by template name.
// Roles: catalog/roles/NN-<key>.md (front matter `key` + role fields; translatable `description`, `prompt`) -> `roles` / `rolesPt`.
// Souls: catalog/souls/NN-<slug>.md (front matter `name`; translatable `soul`, `hellos` JSON array) -> `souls` / `soulsPt`.
// Files in a folder are ordered by file name; the first template of an op category is its generalist.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

export const LANGS = ['en', 'pt-BR'];
export const TEXT_FIELDS = ['specialty', 'description', 'style'];
export const SOUL_TEXT_FIELDS = ['soul', 'hellos'];
export const GROUPS = ['commander', 'adr', 'prd'];

function value(raw) {
  const v = raw.trim();
  if (/^[{["]/.test(v) || /^(true|false|-?\d+(\.\d+)?)$/.test(v)) return JSON.parse(v);
  return v;
}

/** Parses one template file into { fields, text: { en: {...}, 'pt-BR': {...} } }; throws with the file name on any problem. */
export function parseAgentFile(source, file = 'template') {
  return parseTemplateFile(source, file, { required: ['name', 'role'], textFields: TEXT_FIELDS });
}

/** Same format for roles (`required: key, name, label, short, icon, model`, integer `hex.{q,r}`, non-empty `description` and `prompt`). */
export const ROLE_TEXT_FIELDS = ['description', 'prompt'];
export const ROLE_REQUIRED_FIELDS = ['key', 'name', 'label', 'short', 'icon', 'model'];
export const REQUIRED_ROLES = ['commander', 'architect', 'po', 'custom'];

export function parseRoleFile(source, file = 'role') {
  const parsed = parseTemplateFile(source, file, {
    required: ROLE_REQUIRED_FIELDS,
    textFields: ROLE_TEXT_FIELDS,
    requiredText: ROLE_TEXT_FIELDS,
  });
  const h = parsed.fields.hex;
  if (!h || typeof h !== 'object' || Array.isArray(h) || !Number.isInteger(h.q) || !Number.isInteger(h.r)) {
    throw new Error(`${file}: front matter "hex" must have integer q and r`);
  }
  return parsed;
}

/** Ensures the roles the app depends on (fallback `custom` and squad seats) are present. */
export function checkRequiredRoles(roles) {
  for (const key of REQUIRED_ROLES) {
    if (!roles?.[key]) throw new Error(`catalog/roles: missing required role "${key}"`);
  }
}

function parseTemplateFile(source, file, { required, textFields, requiredText = [] }) {
  const fail = msg => { throw new Error(`${file}: ${msg}`); };
  const m = source.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) fail('missing front matter (--- ... ---)');
  const fields = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 1) fail(`bad front matter line "${line}"`);
    const key = line.slice(0, i).trim();
    if (textFields.includes(key)) fail(`"${key}" is translatable: put it under a "## <lang>" section`);
    try { fields[key] = value(line.slice(i + 1)); } catch { fail(`front matter "${key}" is not valid JSON`); }
  }
  for (const r of required) if (typeof fields[r] !== 'string' || !fields[r]) fail(`front matter needs a ${r}`);
  const text = {};
  let lang = null;
  for (const line of m[2].split('\n')) {
    const h = line.match(/^## (\S+)\s*$/);
    if (h) { lang = h[1]; if (!LANGS.includes(lang)) fail(`unknown language section "${lang}"`); if (text[lang]) fail(`duplicate "## ${lang}" section`); text[lang] = {}; continue; }
    if (!line.trim()) continue;
    if (!lang) fail(`text outside a language section: "${line}"`);
    const i = line.indexOf(':'), key = i > 0 ? line.slice(0, i).trim() : '';
    if (!textFields.includes(key)) fail(`unknown ${lang} field in "${line.slice(0, 40)}"`);
    if (text[lang][key] !== undefined) fail(`duplicate ${lang} "${key}"`);
    text[lang][key] = line.slice(i + 1).trim();
  }
  for (const l of LANGS) if (!text[l]) fail(`missing "## ${l}" section`);
  const en = Object.keys(text.en).sort().join(), pt = Object.keys(text['pt-BR']).sort().join();
  if (en !== pt) fail(`en and pt-BR define different fields (en: ${en || 'none'}; pt-BR: ${pt || 'none'})`);
  for (const l of LANGS) {
    for (const k of requiredText) {
      if (typeof text[l][k] !== 'string' || !text[l][k].trim()) fail(`missing non-empty ${l} "${k}"`);
    }
  }
  return { fields, text };
}

const sorted = dir => readdirSync(dir).sort();
const mdFiles = dir => sorted(dir).filter(f => f.endsWith('.md'));

/** Reads every template under `<root>/catalog/agents` in the shapes catalog.js uses (AGENT_PRESETS groups, op categories, PRESETS_PT). */
export function loadCatalog(root) {
  const base = path.join(root, 'catalog', 'agents');
  const out = { commander: [], adr: [], prd: [], op: {}, pt: {}, avatars: {} };
  const seen = new Map();
  const add = (list, file) => {
    const rel = path.relative(root, file);
    const { fields, text } = parseAgentFile(readFileSync(file, 'utf8'), rel);
    const key = fields.name.toUpperCase();
    if (seen.has(key)) throw new Error(`${rel}: duplicate template name "${fields.name}" (also in ${seen.get(key)})`);
    seen.set(key, rel);
    const { avatar, ...preset } = fields;
    if (avatar !== undefined) {
      if (typeof avatar !== 'string' || !avatar.trim()) throw new Error(`${rel}: front matter "avatar" must be a non-empty string`);
      out.avatars[fields.name] = avatar.trim();
    }
    list.push({ ...preset, ...text.en });
    out.pt[fields.name] = { ...text['pt-BR'] };
  };
  for (const g of GROUPS) for (const f of mdFiles(path.join(base, g))) add(out[g], path.join(base, g, f));
  const opDir = path.join(base, 'op');
  for (const cat of sorted(opDir)) {
    if (!statSync(path.join(opDir, cat)).isDirectory()) continue;
    out.op[cat] = [];
    for (const f of mdFiles(path.join(opDir, cat))) add(out.op[cat], path.join(opDir, cat, f));
  }
  out.roles = {}; out.rolesPt = {};
  const roleDir = path.join(root, 'catalog', 'roles');
  for (const f of mdFiles(roleDir)) {
    const file = path.join(roleDir, f), rel = path.relative(root, file);
    const { fields, text } = parseRoleFile(readFileSync(file, 'utf8'), rel);
    const { key, avatar, ...rest } = fields;
    const m = f.match(/^\d+-([a-z0-9-]+)\.md$/);
    if (!m || m[1] !== key) throw new Error(`${rel}: role key "${key}" does not match filename "${f}" (expected NN-${key}.md)`);
    if (out.roles[key]) throw new Error(`${rel}: duplicate role "${key}"`);
    if (avatar !== undefined) {
      if (typeof avatar !== 'string' || !avatar.trim()) throw new Error(`${rel}: front matter "avatar" must be a non-empty string`);
      if (out.avatars[rest.name] && out.avatars[rest.name] !== avatar.trim()) {
        throw new Error(`${rel}: avatar "${avatar.trim()}" conflicts with existing avatar "${out.avatars[rest.name]}" for "${rest.name}"`);
      }
      out.avatars[rest.name] = avatar.trim();
    }
    out.roles[key] = { ...rest, ...text.en };
    out.rolesPt[key] = { ...text['pt-BR'] };
  }
  checkRequiredRoles(out.roles);
  return out;
}

/** Reads the set of embedded portrait keys from `src/portraits.js` and `src/avatars.js`. */
export function loadPortraitKeys(root) {
  const keys = new Set();
  for (const file of ['portraits.js', 'avatars.js']) {
    const src = readFileSync(path.join(root, 'src', file), 'utf8');
    for (const m of src.matchAll(/"([^"]+)"\s*:\s*"data:/g)) keys.add(m[1]);
  }
  return keys;
}

/** Ensures every preset and non-custom role default codename has an avatar key that exists in `PORTRAITS` (`src/portraits.js` + `src/avatars.js`), with no orphans. */
export function checkAvatars(catalog, portraitKeys) {
  const names = new Set();
  for (const g of GROUPS) for (const p of catalog[g] || []) names.add(p.name);
  for (const list of Object.values(catalog.op || {})) for (const p of list) names.add(p.name);
  for (const [key, r] of Object.entries(catalog.roles || {})) if (key !== 'custom' && r.name) names.add(r.name);
  for (const name of names) {
    const av = catalog.avatars?.[name];
    if (!av) throw new Error(`catalog: missing "avatar" front matter for "${name}"`);
    if (portraitKeys && !portraitKeys.has(av)) throw new Error(`catalog: avatar "${av}" for "${name}" not found in PORTRAITS`);
  }
  for (const [name, av] of Object.entries(catalog.avatars || {})) {
    if (!names.has(name)) throw new Error(`catalog: unknown avatar entry "${name}" (matches no preset or role codename)`);
    if (portraitKeys && !portraitKeys.has(av)) throw new Error(`catalog: avatar "${av}" for "${name}" not found in PORTRAITS`);
  }
}

/** Every op category that catalog.js reads with `catalogOp('<key>')` (not `, true`) must have at least one template; unknown folders fail too. */
export function checkOpCategories(catalog, catalogSource) {
  const used = [...catalogSource.matchAll(/catalogOp\('([a-z]+)'(,true)?\)/g)].map(m => ({ key: m[1], optional: !!m[2] }));
  if (!used.length) throw new Error('catalog.js: no catalogOp(...) categories found (checkOpCategories is out of date)');
  for (const { key, optional } of used) if (!optional && !(catalog.op[key]?.length)) throw new Error(`catalog/agents/op/${key}: category has no templates`);
  for (const key of Object.keys(catalog.op)) if (!used.some(u => u.key === key)) throw new Error(`catalog/agents/op/${key}: no such category in OP_CATEGORIES`);
}

/** Same format for agent souls (`required: name`; translatable `soul` string and `hellos` JSON array of strings). */
export function parseSoulFile(source, file = 'soul') {
  const parsed = parseTemplateFile(source, file, {
    required: ['name'],
    textFields: SOUL_TEXT_FIELDS,
    requiredText: SOUL_TEXT_FIELDS,
  });
  for (const l of LANGS) {
    let list;
    try { list = JSON.parse(parsed.text[l].hellos); } catch { throw new Error(`${file}: ${l} "hellos" must be a JSON array of strings`); }
    if (!Array.isArray(list) || !list.length || list.some(h => typeof h !== 'string' || !h.trim())) {
      throw new Error(`${file}: ${l} "hellos" must be a non-empty array of non-empty strings`);
    }
    parsed.text[l].hellos = list;
  }
  return parsed;
}

/** Reads every soul file under `<root>/catalog/souls` into `{ souls, soulsPt }` preserving filename order. */
export function loadSouls(root) {
  const dir = path.join(root, 'catalog', 'souls');
  const souls = {}, soulsPt = {};
  const seen = new Map();
  for (const f of mdFiles(dir)) {
    const file = path.join(dir, f), rel = path.relative(root, file);
    const { fields, text } = parseSoulFile(readFileSync(file, 'utf8'), rel);
    const key = fields.name.toUpperCase();
    if (seen.has(key)) throw new Error(`${rel}: duplicate soul name "${fields.name}" (also in ${seen.get(key)})`);
    seen.set(key, rel);
    souls[fields.name] = { ...text.en };
    soulsPt[fields.name] = { ...text['pt-BR'] };
  }
  return { souls, soulsPt };
}

/** Ensures every agent preset and every non-custom role's default codename has a soul entry (`custom` uses GENERIC_SOUL), and rejects orphan souls. */
export function checkAgentSouls(souls, catalog) {
  const names = new Set();
  for (const g of GROUPS) for (const p of catalog[g] || []) names.add(p.name);
  for (const list of Object.values(catalog.op || {})) for (const p of list) names.add(p.name);
  for (const [key, r] of Object.entries(catalog.roles || {})) if (key !== 'custom' && r.name) names.add(r.name);
  for (const name of names) {
    if (!souls?.[name]) throw new Error(`catalog/souls: missing soul for "${name}"`);
  }
  for (const name of Object.keys(souls || {})) {
    if (!names.has(name)) throw new Error(`catalog/souls: unknown soul "${name}" (matches no preset or role codename)`);
  }
}

/** Reads `src/souls.js` and injects the compiled `AGENT_SOULS` and `AGENT_SOULS_PT` at the `/*CATALOG_SOULS*\/` marker. */
export function buildSoulsScript(root, { souls, soulsPt } = loadSouls(root)) {
  const src = readFileSync(path.join(root, 'src', 'souls.js'), 'utf8');
  const marker = '/*CATALOG_SOULS*/';
  if (!src.includes(marker)) throw new Error('src/souls.js: missing /*CATALOG_SOULS*/ marker');
  const injected = `const AGENT_SOULS = ${JSON.stringify(souls)};\nconst AGENT_SOULS_PT = ${JSON.stringify(soulsPt)};`;
  return src.replace(marker, () => injected);
}

/** esbuild plugin: `import { CATALOG } from 'catalog:agents'` resolves to the parsed catalog (a template error fails the build). */
export function catalogPlugin(root) {
  return {
    name: 'agent-catalog',
    setup(build) {
      build.onResolve({ filter: /^catalog:agents$/ }, () => ({ path: 'catalog:agents', namespace: 'agent-catalog' }));
      build.onLoad({ filter: /.*/, namespace: 'agent-catalog' }, () => {
        const catalog = loadCatalog(root);
        checkOpCategories(catalog, readFileSync(path.join(root, 'src', 'app', 'catalog.js'), 'utf8'));
        checkAvatars(catalog, loadPortraitKeys(root));
        const files = [];
        const walk = d => { for (const f of sorted(d)) { const p = path.join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
        walk(path.join(root, 'catalog', 'agents'));
        walk(path.join(root, 'catalog', 'roles'));
        walk(path.join(root, 'catalog', 'souls'));
        return { contents: `export const CATALOG = ${JSON.stringify(catalog)};`, loader: 'js', resolveDir: root, watchFiles: files };
      });
    },
  };
}
