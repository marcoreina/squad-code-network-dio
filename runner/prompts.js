'use strict';
/*
 * Server-side prompt, localization, route, and room-event helpers for the autonomous runner.
 * Reuses the app's symmetric `en` / `pt-BR` locale dictionaries (`src/app/locales/`) directly so prompts,
 * subagent definitions, logs, and room messages generated on the server match the browser 1:1.
 */
const crypto = require('node:crypto');

const TOOLS = ['Read', 'Glob', 'Grep', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Bash', 'WebFetch', 'WebSearch', 'TodoWrite'];
const CHAT_RUN = { tools: [], allowedTools: [], permissionMode: 'dontAsk', partial: true };
const ROLE_FAMILY = {
  backend: ['backend', 'node', 'java', 'dotnet', 'dba'],
  frontend: ['frontend', 'react', 'angular'],
};
const SETUP_BRIEF_ROLES = new Set(['architect', 'backend', 'frontend', 'mobile', 'qa']);
const ROLE_BRIEF_ROLES = new Set(['po', 'architect', 'backend', 'frontend', 'mobile', 'qa']);

let cachedLocales = null;
function getLocales() {
  if (cachedLocales) return cachedLocales;
  const enMod = require('../src/app/locales/en.js');
  const ptMod = require('../src/app/locales/pt-BR.js');
  cachedLocales = {
    en: enMod.default || enMod,
    'pt-BR': ptMod.default || ptMod,
  };
  return cachedLocales;
}

const normalizeLang = v => (v === 'pt-BR' ? 'pt-BR' : 'en');

function tr(lang, key, vars = null) {
  const STRINGS = getLocales();
  const l = normalizeLang(lang);
  const dict = STRINGS[l] || STRINGS.en;
  let out = dict[key] ?? STRINGS.en[key] ?? STRINGS['pt-BR'][key] ?? key;
  if (vars && typeof vars === 'object') {
    out = out.replace(/\{([A-Za-z0-9_]+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  }
  return out;
}

const statusLabel = (lang, k) => (k && Object.hasOwn(getLocales().en, `status.${k}`) ? tr(lang, `status.${k}`) : String(k || ''));
const scopeLabel = (lang, k) => (k && Object.hasOwn(getLocales().en, `scope.${k}`) ? tr(lang, `scope.${k}`) : String(k || ''));
const roleName = (lang, k) => (k && Object.hasOwn(getLocales().en, `role.${k}`) ? tr(lang, `role.${k}`) : String(k || ''));
const roleLabel = (lang, a) => (a?.specialty && String(a.specialty).trim()) || roleName(lang, a?.role);

const uid = prefix => `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
const nowISO = () => new Date().toISOString();
const splitList = str => String(str || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
const slugOf = str =>
  String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
const agentSlug = a => slugOf(a?.name) || 'agent';
const roomClip = (str, n) => {
  const s = String(str || '');
  return s.length > n ? s.slice(0, n) + '…' : s;
};

function scopeRoles(scope) {
  return (
    {
      setup: ['architect', 'backend', 'frontend', 'qa'],
      fullstack: ['po', 'architect', 'backend', 'frontend', 'qa'],
      backend: ['po', 'architect', 'backend', 'qa'],
      frontend: ['po', 'architect', 'frontend', 'qa'],
      mobile: ['po', 'architect', 'mobile', 'qa'],
    }[scope] || [scope]
  );
}

function roleFamilyOf(a) {
  const r = a?.role;
  return Object.entries(ROLE_FAMILY).find(([, list]) => list.includes(r))?.[0] || r;
}

function squadMembers(p, agents) {
  const byId = new Map((agents || []).map(a => [a.id, a]));
  return (p?.agentIds || []).map(id => byId.get(id)).filter(Boolean);
}

function routeFor(f, p, agents, lang = 'en') {
  const byId = new Map((agents || []).map(a => [a.id, a]));
  const members = squadMembers(p, agents);
  const route = [];
  const missing = [];
  for (const role of scopeRoles(f.scope)) {
    const fam = ROLE_FAMILY[role] || [role];
    const a = fam.map(r => members.find(m => m.role === r)).find(Boolean);
    if (a) route.push(a.id);
    else missing.push(roleName(lang, role));
  }
  for (const agentId of [...route]) {
    const a = byId.get(agentId);
    const next = byId.get(a?.nextId);
    if (next && members.some(x => x.id === next.id) && !route.includes(next.id)) {
      const qa = route.findIndex(id => byId.get(id)?.role === 'qa');
      route.splice(qa >= 0 ? qa : route.length, 0, next.id);
    }
  }
  return { featureId: f.id, route, missing };
}

function defaultBrief(a, f, lang = 'en') {
  const fam = roleFamilyOf(a);
  const tag = `${f.key} (${f.title})`;
  if (f.setup && SETUP_BRIEF_ROLES.has(fam)) return tr(lang, `brief.setup.${fam}`, { f: tag });
  if (!f.setup && ROLE_BRIEF_ROLES.has(fam)) return tr(lang, `brief.role.${fam}`, { f: tag });
  return tr(lang, 'brief.fallback', { role: roleLabel(lang, a), f: tag });
}

function depsReady(f, p) {
  return (f.dependencies || []).every(id => p.features.find(x => x.id === id)?.status === 'done');
}

function refreshBlocked(p) {
  for (const f of p.features || []) {
    if (['ready', 'blocked'].includes(f.status)) f.status = depsReady(f, p) ? 'ready' : 'blocked';
  }
}

function sprintById(sid, p) {
  return (p?.sprints || []).find(s => s.id === sid) || null;
}

function sprintOf(f, p) {
  return sprintById(f?.sprintId, p) || p?.sprints?.[0] || null;
}

function sprintFeatures(s, p) {
  const first = p.sprints?.[0];
  return (p.features || []).filter(f => f.sprintId === s.id || (s === first && !sprintById(f.sprintId, p)));
}

function currentSprint(p) {
  const list = p?.sprints || [];
  return list.find(s => sprintFeatures(s, p).some(f => f.status !== 'done')) || list.at(-1) || null;
}

function projectGaps(p, squads, lang = 'en') {
  const trim = v => String(v || '').trim();
  const adrs = p?.adrs || [];
  const miss = [
    ['name', 'ops.gap.name'],
    ['briefing', 'ops.gap.briefing'],
    ['vision', 'ops.gap.vision'],
    ['scopeIn', 'ops.gap.scopeIn'],
    ['scopeOut', 'ops.gap.scopeOut'],
    ['glossary', 'ops.gap.glossary'],
    ['architecture', 'ops.gap.architecture'],
  ]
    .filter(([k]) => !trim(p?.[k]))
    .map(([, key]) => tr(lang, key));
  if (!(squads || []).some(q => q.id === p?.squadId)) miss.push(tr(lang, 'ops.gap.squad'));
  if (!adrs.length) miss.push(tr(lang, 'ops.gap.minAdr'));
  else {
    adrs.forEach((x, i) => {
      if (!trim(x.title) || !trim(x.content)) {
        miss.push(tr(lang, 'ops.gap.completeAdr', { num: String(i + 1).padStart(3, '0') }));
      }
    });
  }
  return miss;
}

function conventionsMarkdown(c) {
  if (!c) return '';
  const parts = [];
  if (c.base?.trim()) parts.push(c.base.trim());
  for (const s of c.subsets || []) {
    if (s.content?.trim()) parts.push(`## ${s.name || 'Subset'}\n${s.content.trim()}`);
  }
  return parts.join('\n\n');
}

function agentSystemPrompt(a, lang = 'en') {
  const g = conventionsMarkdown(a?.conventions);
  const base = String(a?.prompt || '').trim();
  return (g ? `${base}\n\n${tr(lang, 'prompt.convHeader')}\n\n${g}` : base).slice(0, 99000);
}

function soulBlock(a, lang = 'en') {
  const soul = String(a?.soul || '').trim();
  if (!soul) return '';
  return [tr(lang, 'prompt.soul.head'), soul, tr(lang, 'prompt.soul.rules')].filter(Boolean).join('\n');
}

function modelEffortSupport(m, liveModels = null) {
  if (Array.isArray(liveModels) && m) {
    const entry = liveModels.find(x => x.value === m) || liveModels.find(x => x.resolvedModel === m);
    if (entry) return entry.supportsEffort === true;
  }
  return !/^(claude-)?haiku-4/.test(String(m || ''));
}

function agentEffort(a, r = {}, liveModels = null) {
  const model = r.model || (a?.model && a.model !== 'inherit' ? a.model : '');
  if (!modelEffortSupport(model || a?.model, liveModels)) return { model, effort: '', source: 'none' };
  if (r.effort) return { model, effort: r.effort, source: 'global' };
  return { model, effort: a?.effort || '', source: a?.effort ? 'agent' : 'default' };
}

function runOptionsFor(a, r = {}, p = null, liveModels = null) {
  const model = r.model || (a?.model && a.model !== 'inherit' ? a.model : '');
  const allowed = [...(a?.tools || []), ...splitList(r.extraAllowedTools)];
  return {
    claudePath: r.claudePath || '',
    project: p?.folder || '',
    model,
    permissionMode: r.permissionMode || 'acceptEdits',
    effort: agentEffort(a, r, liveModels).effort,
    maxBudgetUsd: r.maxBudgetUsd || '',
    timeoutSec: r.timeoutSec || 900,
    addDirs: splitList(r.addDirs),
    allowedTools: [...new Set(allowed)],
    tools: r.restrictTools ? (a?.tools || []).filter(t => TOOLS.includes(t)) : undefined,
  };
}

function squadSubagents(a, p, agents, r = {}, lang = 'en', liveModels = null) {
  const defs = {};
  const keys = {};
  const byId = new Map((agents || []).map(x => [x.id, x]));
  for (const m of (p.agentIds || []).map(id => byId.get(id)).filter(Boolean)) {
    if (m.id === a.id) continue;
    const base = agentSlug(m).slice(0, 40).replace(/-+$/, '') || 'agent';
    let key = base;
    let n = 2;
    while (keys[key]) key = `${base}-${n++}`;
    const o = runOptionsFor(m, r, p, liveModels);
    const def = {
      description:
        tr(lang, 'prompt.called.desc', {
          name: m.name,
          role: roleLabel(lang, m),
          desc: String(m.description || '').replace(/\s+/g, ' ').trim(),
        }).slice(0, 760) + tr(lang, 'prompt.called.descCall', { name: m.name }),
      prompt: (agentSystemPrompt(m, lang) + '\n\n' + tr(lang, 'prompt.called.system')).slice(0, 58000),
    };
    if (o.tools) def.tools = o.tools;
    if (o.model) def.model = o.model;
    if (o.effort) def.effort = o.effort;
    defs[key] = def;
    keys[key] = m.id;
  }
  return { defs, keys };
}

function stepRunOptions(a, p, agents, r = {}, lang = 'en', liveModels = null) {
  const o = runOptionsFor(a, r, p, liveModels);
  const { defs, keys } = squadSubagents(a, p, agents, r, lang, liveModels);
  if (!Object.keys(defs).length) return { options: o, keys };
  return {
    options: {
      ...o,
      agents: defs,
      forwardSubagents: true,
      tools: o.tools ? [...o.tools, 'Agent'] : undefined,
      allowedTools: [...new Set([...o.allowedTools, 'Agent'])],
    },
    keys,
  };
}

function buildStepPrompt(f, a, p, agents, r = {}, lang = 'en', liveModels = null, wtInfo = null) {
  const byId = new Map((agents || []).map(x => [x.id, x]));
  const route = (f.route || []).map(id => byId.get(id));
  const next = route[f.step + 1];
  const clip = (txt, n) => (txt.length > n ? txt.slice(0, n) + '\n[...]' : txt);
  const sp = sprintOf(f, p);
  const brief = f.briefs?.length === f.route.length ? f.briefs[f.step] : '';
  const mates = Object.entries(squadSubagents(a, p, agents, r, lang, liveModels).keys).map(([key, id]) => {
    const m = byId.get(id);
    return `- ${key}: ${m.name}, ${roleLabel(lang, m)}`;
  });
  const deps = (f.dependencies || [])
    .map(id => p.features.find(x => x.id === id))
    .filter(Boolean)
    .map(d => {
      const last = [...(d.outputs || [])].reverse().find(o => !o.error);
      const da = last ? byId.get(last.agentId) : null;
      return `- ${d.key} / ${d.title}${
        last
          ? tr(lang, 'prompt.step.depDelivery', {
              agent: da?.name || tr(lang, 'prompt.step.agentLower'),
              text: clip(last.text || '', 2000).replace(/\n/g, '\n  '),
            })
          : ''
      }`;
    })
    .join('\n');
  const outputs = f.outputs || [];
  const previous = outputs
    .slice(f.runStart ?? outputs.length)
    .filter(o => !o.error)
    .slice(-4)
    .map(o => {
      const oa = byId.get(o.agentId);
      return `### ${oa?.name || tr(lang, 'prompt.step.agentCap')} (${oa ? roleLabel(lang, oa) : ''})\n${clip(o.text || '', 6000)}`;
    })
    .join('\n\n');
  const sprintMeta = sp
    ? tr(lang, 'prompt.step.sprintMeta', {
        name: sp.name,
        goal: sp.goal ? tr(lang, 'prompt.step.sprintGoal', { goal: sp.goal }) : '',
      })
    : '';
  const nonMarkerSet = new Set(Array.isArray(wtInfo?.nonMarkerConflicts) ? wtInfo.nonMarkerConflicts : []);
  const markerConflicts = Array.isArray(wtInfo?.conflicts) ? wtInfo.conflicts.filter(x => !nonMarkerSet.has(x)) : [];
  const conflictLines = [];
  if (markerConflicts.length > 0) {
    conflictLines.push(
      tr(lang, 'prompt.step.conflictBody', {
        base: wtInfo.baseBranch || 'main',
        branch: wtInfo.branch || f.branch || 'worktree',
        files: markerConflicts.join(', '),
      })
    );
  }
  if (nonMarkerSet.size > 0) {
    conflictLines.push(tr(lang, 'room.unresolvedNonMarkerConflicts', { files: [...nonMarkerSet].join(', ') }));
  }
  const conflictBlock = conflictLines.length > 0 ? `${tr(lang, 'prompt.step.conflictHead')}\n${conflictLines.join('\n\n')}` : '';
  return [
    tr(lang, 'prompt.step.opTitle', { code: p.code, name: p.name }),
    `${tr(lang, 'prompt.step.briefingHead')}\n${p.briefing || tr(lang, 'prompt.step.noBriefing')}`,
    `${tr(lang, 'prompt.step.assignmentHead')}\n${tr(lang, 'prompt.step.assignmentBody', {
      name: a.name,
      role: roleLabel(lang, a),
      step: f.step + 1,
      total: f.route.length,
      route: route.map(x => x?.name || '?').join(' > '),
    })}`,
    `${tr(lang, 'prompt.step.featureHead', { key: f.key, title: f.title })}\n${tr(lang, 'prompt.step.featureMeta', {
      priority: f.priority,
      scope: scopeLabel(lang, f.scope),
      sprint: sprintMeta,
    })}\n\n${tr(lang, 'prompt.step.scopeLabel')}\n${f.description || tr(lang, 'prompt.step.notDetailed')}\n\n${tr(lang, 'prompt.step.criteriaLabel')}\n${f.criteria}`,
    deps ? `${tr(lang, 'prompt.step.depsHead')}\n${deps}` : '',
    f.context ? `${tr(lang, 'prompt.step.handoffHead')}\n${clip(f.context, 6000)}` : '',
    f.reworkNotes ? `${tr(lang, 'prompt.step.reworkHead')}\n${clip(f.reworkNotes, 4000)}` : '',
    conflictBlock,
    previous ? `${tr(lang, 'prompt.step.previousHead')}\n${previous}` : '',
    brief ? `${tr(lang, 'prompt.step.cmdBriefHead')}\n${brief}` : '',
    mates.length ? `${tr(lang, 'prompt.step.matesHead')}\n${tr(lang, 'prompt.step.matesIntro')}\n${mates.join('\n')}` : '',
    `${tr(lang, 'prompt.step.expectedHead')}\n${tr(lang, 'prompt.step.expectedRules', { folder: p.folder })}\n${
      next
        ? tr(lang, 'prompt.step.expectedHandoff', { name: next.name, role: roleLabel(lang, next) })
        : tr(lang, 'prompt.step.expectedFinal')
    }\n${tr(lang, 'prompt.step.replyLang')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function commanderPlanPrompt(p, owner, suggest, agents, lang = 'en') {
  const byId = new Map((agents || []).map(x => [x.id, x]));
  const clip = (txt, n) => {
    const s = String(txt || '').trim();
    return s.length > n ? s.slice(0, n) + ' [...]' : s;
  };
  const sp = sprintById(owner.sprintId, p);
  const members = squadMembers(p, agents).filter(a => a.role !== 'commander');
  return [
    tr(lang, 'prompt.plan.opTitle', { code: p.code, name: p.name }),
    `${tr(lang, 'prompt.plan.briefingHead')}\n${clip(p.briefing, 4000)}`,
    `${tr(lang, 'prompt.plan.scopeHead')}\n${
      owner.kind === 'feature'
        ? tr(lang, 'prompt.plan.onlyFeature', { key: suggest[0].f.key })
        : `${sp?.name || 'Sprint'}${sp?.goal ? `: ${sp.goal}` : ''}`
    }`,
    `${tr(lang, 'prompt.plan.squadHead')}\n${members.map(a => `- ${a.name} / ${roleLabel(lang, a)} / ${clip(a.description, 220)}`).join('\n')}`,
    `${tr(lang, 'prompt.plan.featuresHead')}\n${suggest
      .map(({ f, route, missing }) =>
        [
          `### ${f.key}: ${f.title}`,
          tr(lang, 'prompt.plan.featureMeta', {
            priority: f.priority,
            scope: scopeLabel(lang, f.scope),
            status: statusLabel(lang, f.status),
            deps: f.dependencies?.length
              ? tr(lang, 'prompt.plan.depsPrefix', {
                  deps: f.dependencies
                    .map(id => p.features.find(x => x.id === id))
                    .filter(Boolean)
                    .map(d => `${d.key} (${statusLabel(lang, d.status)})`)
                    .join(', '),
                })
              : '',
          }),
          f.description ? tr(lang, 'prompt.plan.scopePrefix', { text: clip(f.description, 900) }) : '',
          tr(lang, 'prompt.plan.criteriaPrefix', { text: clip(f.criteria, 700) }),
          f.context ? tr(lang, 'prompt.plan.handoffPrefix', { text: clip(f.context, 600) }) : '',
          tr(lang, 'prompt.plan.suggestedRoute', {
            route: route.length ? route.map(id => byId.get(id)?.name).join(' > ') : tr(lang, 'prompt.plan.routeNone'),
            missing: missing.length ? tr(lang, 'prompt.plan.routeMissing', { list: missing.join(', ') }) : '',
          }),
        ]
          .filter(Boolean)
          .join('\n')
      )
      .join('\n\n')}`,
    tr(lang, 'prompt.plan.cta'),
  ].join('\n\n');
}

function chatClean(str) {
  return String(str || '')
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/^([ \t]*)[—–][ \t]*/gm, '$1')
            .replace(/[ \t]*[—–][ \t]*$/gm, '')
            .replace(/(\S)([ \t]*)[—–]([ \t]*)(?=(\S))/g, (m, a, s1, s2, b) => (!s1 && !s2 && /\d/.test(a) && /\d/.test(b) ? m : a + ', '))
            .replace(/(\S)[ \t]+-[ \t]+(?=\S)/g, '$1, ')
            .replace(/,[ \t]*([,.;:!?])/g, '$1')
            .replace(/(\S)[ \t]{2,}/g, '$1 ')
    )
    .join('')
    .trim();
}

function lenientJSON(src) {
  try { return JSON.parse(src); } catch {}
  let out = '', str = false, esc = false;
  for (const ch of String(src)) {
    if (str) {
      if (esc) { esc = false; out += ch; continue; }
      if (ch === '\\') { esc = true; out += ch; continue; }
      if (ch === '"') str = false;
      out += ch === '\n' ? '\\n' : ch === '\r' ? '' : ch === '\t' ? '\\t' : ch;
    } else {
      if (ch === '"') str = true;
      out += ch;
    }
  }
  try { return JSON.parse(out); } catch { return null; }
}

function parseCoWrite(text) {
  const s = String(text || '');
  const blocks = [...s.matchAll(/```json\s*([\s\S]*?)```/gi)];
  const last = blocks.at(-1);
  let data = null;
  if (last) data = lenientJSON(last[1]);
  return {
    reply: (last ? s.slice(0, last.index) + s.slice(last.index + last[0].length) : s).trim(),
    data,
  };
}

function validatePlan(data, suggest, p, agents, lang = 'en') {
  const items = Array.isArray(data?.plan) ? data.plan : null;
  if (!items) return null;
  const byId = new Map((agents || []).map(x => [x.id, x]));
  const team = squadMembers(p, agents).filter(a => a.role !== 'commander');
  const who = n => {
    const v = String(n || '').trim();
    return team.find(a => a.name.toUpperCase() === v.toUpperCase() || agentSlug(a) === v.toLowerCase());
  };
  let used = 0;
  const plan = suggest.map(({ f, route, missing }) => {
    const it = items.find(x => String(x?.feature || '').trim().toUpperCase() === f.key.toUpperCase());
    const ids = [...new Set((Array.isArray(it?.route) ? it.route : []).map(who).filter(Boolean).map(a => a.id))].slice(0, 12);
    if (!ids.length) {
      return {
        featureId: f.id,
        route: missing.length ? [] : route,
        briefs: missing.length ? [] : route.map(id => defaultBrief(byId.get(id), f, lang)),
        missing: missing.length ? missing : [],
      };
    }
    used++;
    const b = it.briefs;
    const briefs = ids.map((id, i) => {
      const a = byId.get(id);
      const v = Array.isArray(b)
        ? b[i]
        : b && typeof b === 'object'
        ? b[a.name] ?? b[a.name.toLowerCase()] ?? b[agentSlug(a)]
        : '';
      return String(v || '').trim().slice(0, 2000) || defaultBrief(a, f, lang);
    });
    return { featureId: f.id, route: ids, briefs, missing: [] };
  });
  return used ? plan : null;
}

function toolActivity(b, lang = 'en') {
  const i = b.input || {};
  const hint = String(i.file_path || i.notebook_path || i.path || i.command || i.pattern || i.url || i.query || i.description || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const file = ['Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit'].includes(b.name);
  const map = {
    Read: ['file', tr(lang, 'toolAct.Read')],
    Edit: ['edit', tr(lang, 'toolAct.Edit')],
    MultiEdit: ['edit', tr(lang, 'toolAct.Edit')],
    Write: ['edit', tr(lang, 'toolAct.Write')],
    NotebookEdit: ['edit', tr(lang, 'toolAct.Edit')],
    Bash: ['terminal', tr(lang, 'toolAct.Bash')],
    Glob: ['search', tr(lang, 'toolAct.Glob')],
    Grep: ['search', tr(lang, 'toolAct.Grep')],
    WebFetch: ['globe', tr(lang, 'toolAct.WebFetch')],
    WebSearch: ['globe', tr(lang, 'toolAct.WebSearch')],
    TodoWrite: ['check', tr(lang, 'toolAct.TodoWrite')],
  };
  const [ic, verb] = map[b.name] || ['cog', b.name];
  return {
    icon: ic,
    text: `${verb}${hint && b.name !== 'TodoWrite' ? ' ' + (file ? hint.replace(/^.*[\\/](?=[^\\/]+$)/, '') : hint) : ''}`,
  };
}

function toolResultText(c) {
  return typeof c === 'string'
    ? c
    : Array.isArray(c)
    ? c.map(x => (typeof x === 'string' ? x : x?.text || '')).join('\n').trim()
    : '';
}

function subagentReport(str) {
  const s = String(str || '');
  if (!/^\[Subagent hand-back\]/.test(s)) return s.trim();
  const out = [];
  for (const l of s.slice(s.indexOf('\n') + 1).split('\n')) {
    if (l && !l.startsWith('  ')) break;
    out.push(l.slice(2));
  }
  return out.join('\n').trim();
}

module.exports = {
  CHAT_RUN,
  ROLE_FAMILY,
  normalizeLang,
  tr,
  statusLabel,
  scopeLabel,
  roleName,
  roleLabel,
  uid,
  nowISO,
  slugOf,
  agentSlug,
  roomClip,
  scopeRoles,
  roleFamilyOf,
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
};
