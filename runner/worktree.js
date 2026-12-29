'use strict';
/*
 * Git repository & per-feature worktree isolation for project runs.
 *
 * Layout under PROJECTS_DIR:
 *   PROJECTS_DIR/<folder>                      main project repository (approved deliverables only)
 *   PROJECTS_DIR/.worktrees/<folder>/<slug>    isolated git worktree on branch `squad/<slug>` for feature `f`
 *
 * Putting worktrees under `PROJECTS_DIR/.worktrees/...` keeps them:
 *   1. Inside GIT_CEILING_DIRECTORIES (PROJECTS_DIR), so git never escapes into an enclosing repo.
 *   2. Outside PROJECTS_DIR/<folder>, so agents in one worktree cannot read/clobber another worktree
 *      (`permissions.blockReadsOutsideWorkingDirectories` restricts file tools to the step's own cwd).
 *   3. Free of folder-name collisions (`FOLDER_RE` forbids leading dots on project folders).
 */
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { longPath } = require('../providers/process.js');

const FOLDER_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const RESERVED_RE = /^(con|prn|aux|nul|com\d|lpt\d)$/;
const BRANCH_RE = /^squad\/([a-z0-9][a-z0-9-]{0,63})$/;
const FALLBACK_IDENTITY = ['-c', 'user.name=SQUAD/CODE', '-c', 'user.email=squad@localhost'];

let gitMissing = false;

function gitCeiling(projectsDir) {
  return [longPath(projectsDir), process.env.GIT_CEILING_DIRECTORIES].filter(Boolean).join(path.delimiter);
}

function projectDir(projectsDir, name) {
  const folder = String(name || '').trim();
  if (!FOLDER_RE.test(folder) || RESERVED_RE.test(folder)) throw new Error(`Invalid project folder: ${folder.slice(0, 80)}`);
  return path.join(longPath(projectsDir), folder);
}

function slugPart(str, max = 32) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

function featureWorktreeSpec(projectsDir, folder, feature) {
  const existing = typeof feature?.branch === 'string' ? feature.branch.trim() : '';
  const match = BRANCH_RE.exec(existing);
  let slug = match ? match[1] : '';
  if (!slug || RESERVED_RE.test(slug)) {
    const keyPart = slugPart(feature?.key || 'feat', 16) || 'feat';
    const idTail = slugPart(feature?.id || '', 24).slice(-10) || 'work';
    slug = `${keyPart}-${idTail}`.replace(/-+/g, '-').slice(0, 56).replace(/-+$/g, '');
    if (RESERVED_RE.test(slug)) slug = `feat-${slug}`;
  }
  const branch = `squad/${slug}`;
  const root = longPath(projectsDir);
  const dir = path.join(root, '.worktrees', String(folder).trim(), slug);
  return { slug, branch, dir };
}

function execGit(args, { cwd, projectsDir, timeout = 25000 } = {}) {
  return new Promise(resolve => {
    execFile(
      'git',
      args,
      {
        cwd,
        windowsHide: true,
        timeout,
        maxBuffer: 4 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          ...(projectsDir ? { GIT_CEILING_DIRECTORIES: gitCeiling(projectsDir) } : {}),
        },
      },
      (err, stdout = '', stderr = '') => {
        if (err?.code === 'ENOENT') {
          if (!gitMissing) {
            gitMissing = true;
            console.warn('git not found: project folders will not have their own git repository. Install Git to isolate them.');
          }
          return resolve({ ok: false, code: -1, stdout: '', stderr: 'git not found', enoent: true });
        }
        resolve({
          ok: !err,
          code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
          stdout: String(stdout),
          stderr: String(stderr || err?.message || ''),
        });
      }
    );
  });
}

async function gitCommitArgs(cwd, projectsDir) {
  const email = await execGit(['config', '--get', 'user.email'], { cwd, projectsDir, timeout: 5000 });
  return email.ok && email.stdout.trim() ? [] : FALLBACK_IDENTITY;
}

async function ensureProjectRepo(dir, projectsDir) {
  if (gitMissing || fs.existsSync(path.join(dir, '.git'))) return !gitMissing;
  const res = await execGit(['init', '-q'], { cwd: dir, projectsDir, timeout: 15000 });
  if (!res.ok && !res.enoent) console.warn(`git init in ${dir} failed: ${res.stderr.trim()}`);
  return res.ok;
}

async function currentBranch(cwd, projectsDir) {
  const sym = await execGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], { cwd, projectsDir, timeout: 5000 });
  if (sym.ok && sym.stdout.trim()) return sym.stdout.trim();
  return 'HEAD';
}

/** Ensures the main project repo exists and has at least one commit so `git worktree add` has a valid HEAD. */
async function ensureInitialCommit(repoDir, projectsDir) {
  const ready = await ensureProjectRepo(repoDir, projectsDir);
  if (!ready) return { ok: false, gitMissing };
  const head = await execGit(['rev-parse', '--verify', '--quiet', 'HEAD'], { cwd: repoDir, projectsDir, timeout: 5000 });
  if (!head.ok) {
    const idArgs = await gitCommitArgs(repoDir, projectsDir);
    await execGit(['add', '-A'], { cwd: repoDir, projectsDir });
    const init = await execGit([...idArgs, 'commit', '--allow-empty', '-q', '-m', 'Initialize project repository'], { cwd: repoDir, projectsDir });
    if (!init.ok) return { ok: false, error: init.stderr.trim() || 'Could not create initial commit.' };
  }
  const baseBranch = await currentBranch(repoDir, projectsDir);
  return { ok: true, baseBranch };
}

/** Resolves the real gitdir for either a main repository (`.git` folder) or a linked worktree (`.git` pointer file). */
function resolveGitDir(cwd) {
  if (!cwd) return null;
  const dotGit = path.join(cwd, '.git');
  let st;
  try { st = fs.statSync(dotGit); } catch { return null; }
  if (st.isDirectory()) return dotGit;
  if (st.isFile()) {
    try {
      const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'));
      if (m) return path.resolve(cwd, m[1].trim());
    } catch {}
  }
  return null;
}

function hasMergeHeadIn(cwd) {
  const gd = resolveGitDir(cwd);
  return !!gd && fs.existsSync(path.join(gd, 'MERGE_HEAD'));
}

const MERGE_CONFLICTS_FILE = 'SQUAD_MERGE_CONFLICTS';

function readRecordedMergeConflicts(cwd) {
  const gd = resolveGitDir(cwd);
  if (!gd) return [];
  const fp = path.join(gd, MERGE_CONFLICTS_FILE);
  if (!fs.existsSync(fp)) return [];
  try {
    return fs.readFileSync(fp, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

function writeRecordedMergeConflicts(cwd, files) {
  const gd = resolveGitDir(cwd);
  if (!gd) return;
  const fp = path.join(gd, MERGE_CONFLICTS_FILE);
  try {
    if (files && files.length > 0) fs.writeFileSync(fp, [...new Set(files)].join('\n') + '\n', 'utf8');
    else if (fs.existsSync(fp)) fs.unlinkSync(fp);
  } catch {}
}

/** Linear scan for complete ordered Git conflict blocks (`<<<<<<<` ... `=======` ... `>>>>>>>`), supporting LF/CRLF and diff3. */
function hasConflictMarkers(text) {
  const lines = String(text || '').split('\n');
  let state = 0;
  for (let raw of lines) {
    if (raw.endsWith('\r')) raw = raw.slice(0, -1);
    if (raw.startsWith('<<<<<<< ') || raw === '<<<<<<<') {
      state = 1;
    } else if (state === 1 && (raw === '=======' || raw.startsWith('======= '))) {
      state = 2;
    } else if (state === 2 && (raw.startsWith('>>>>>>> ') || raw === '>>>>>>>')) {
      return true;
    }
  }
  return false;
}

function countSeparatorLines(text) {
  let count = 0;
  for (let raw of String(text || '').split('\n')) {
    if (raw.endsWith('\r')) raw = raw.slice(0, -1);
    if (raw === '=======') count++;
  }
  return count;
}

/**
 * Stricter check for files that were unmerged: rejects any remaining `<<<<<<<`, `|||||||`, or `>>>>>>>` line,
 * plus any `=======` separator line beyond the combined 3-way parent count (`allowedSeparators`).
 */
function hasUnmergedMarkerLine(text, allowedSeparators = 0) {
  let separators = 0;
  const lines = String(text || '').split('\n');
  for (let raw of lines) {
    if (raw.endsWith('\r')) raw = raw.slice(0, -1);
    if (
      raw === '<<<<<<<' ||
      raw.startsWith('<<<<<<< ') ||
      raw === '|||||||' ||
      raw.startsWith('||||||| ') ||
      raw === '>>>>>>>' ||
      raw.startsWith('>>>>>>> ')
    ) {
      return true;
    }
    if (raw === '=======') separators++;
  }
  return separators > allowedSeparators;
}

function execGitBuffer(args, { cwd, projectsDir, timeout = 15000 } = {}) {
  return new Promise(resolve => {
    execFile(
      'git',
      args,
      {
        cwd,
        windowsHide: true,
        timeout,
        encoding: 'buffer',
        maxBuffer: 16 * 1024 * 1024,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          ...(projectsDir ? { GIT_CEILING_DIRECTORIES: gitCeiling(projectsDir) } : {}),
        },
      },
      (err, stdout) => {
        resolve({ ok: !err, buf: Buffer.isBuffer(stdout) ? stdout : Buffer.alloc(0) });
      }
    );
  });
}

function parsePorcelainZ(stdout) {
  const paths = new Set();
  const parts = String(stdout || '').split('\0');
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    const xy = entry.slice(0, 2);
    const p = entry.slice(3);
    if (p) paths.add(p);
    if (xy[0] === 'R' || xy[0] === 'C') i++;
  }
  return [...paths];
}

async function getUnmergedIndexMap(cwd, projectsDir) {
  const res = await execGit(['ls-files', '-u', '-z'], { cwd, projectsDir });
  const map = new Map();
  if (!res.ok || !res.stdout) return map;
  for (const entry of res.stdout.split('\0')) {
    if (!entry) continue;
    const tab = entry.indexOf('\t');
    if (tab < 0) continue;
    const meta = entry.slice(0, tab).trim().split(/\s+/);
    const rel = entry.slice(tab + 1);
    if (meta.length < 3 || !rel) continue;
    const [mode, hash, stage] = meta;
    if (!map.has(rel)) map.set(rel, {});
    map.get(rel)[stage] = { mode, hash };
  }
  return map;
}

async function isNonTextMergePath(rel, stages, cwd, projectsDir) {
  // 1. Modify/delete, add/delete, or delete/delete: stage 2 (ours) or stage 3 (theirs) is absent, so Git wrote no text markers.
  if (!stages['2'] || !stages['3']) return true;
  // 2. Non-regular file modes (symlinks 120000, submodules/gitlinks 160000).
  const regular = m => m === '100644' || m === '100755';
  if (!regular(stages['2'].mode) || !regular(stages['3'].mode)) return true;
  // 3. Working-tree path missing, not a regular file, or binary on disk (NUL byte in first 8000 bytes, matching Git's buffer_is_binary).
  const fp = path.join(cwd, rel);
  let stat;
  try { stat = fs.statSync(fp); } catch { return true; }
  if (!stat.isFile()) return true;
  try {
    const fd = fs.openSync(fp, 'r');
    try {
      const sample = Buffer.alloc(Math.min(8000, stat.size));
      const bytesRead = fs.readSync(fd, sample, 0, sample.length, 0);
      if (sample.subarray(0, bytesRead).includes(0)) return true;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return true;
  }
  // 4. `.gitattributes` disables text merge (`-merge` or `merge=binary`).
  const attr = await execGit(['check-attr', 'merge', '--', rel], { cwd, projectsDir, timeout: 5000 });
  if (attr.ok && /:\s*merge:\s*(unset|binary)\s*$/m.test(attr.stdout)) return true;
  // 5. Either stage 2 (ours) or stage 3 (theirs) blob is binary (even if the working tree file was overwritten with text).
  for (const h of new Set([stages['2'].hash, stages['3'].hash])) {
    const blob = await execGitBuffer(['cat-file', 'blob', h], { cwd, projectsDir });
    if (!blob.ok || blob.buf.subarray(0, 8000).includes(0)) return true;
  }
  return false;
}

async function allowedParentSeparators(rel, stages, inMerge, cwd, projectsDir) {
  const countSpec = async args => {
    if (!args) return 0;
    const res = await execGit(args, { cwd, projectsDir, timeout: 5000 });
    return res.ok ? countSeparatorLines(res.stdout) : 0;
  };
  let base = 0;
  let ours = 0;
  let theirs = 0;
  if (stages?.['2'] || stages?.['3']) {
    base = await countSpec(stages['1']?.hash ? ['cat-file', 'blob', stages['1'].hash] : null);
    ours = await countSpec(stages['2']?.hash ? ['cat-file', 'blob', stages['2'].hash] : null);
    theirs = await countSpec(stages['3']?.hash ? ['cat-file', 'blob', stages['3'].hash] : null);
  } else if (inMerge) {
    const mb = await execGit(['merge-base', 'HEAD', 'MERGE_HEAD'], { cwd, projectsDir, timeout: 5000 });
    const baseCommit = mb.ok ? mb.stdout.trim().split(/\s+/)[0] : '';
    base = await countSpec(baseCommit ? ['show', `${baseCommit}:${rel}`] : null);
    ours = await countSpec(['show', `HEAD:${rel}`]);
    theirs = await countSpec(['show', `MERGE_HEAD:${rel}`]);
  }
  return Math.max(ours, theirs, ours + theirs - base);
}

/**
 * Inspects `cwd` for unresolved merge issues before `git add -A`:
 *  - `nonMarkerConflicts`: unmerged index entries without text markers (binary conflicts, modify/delete conflicts, symlinks/submodules).
 *  - `markerFiles`: unmerged/recorded-conflict files with any remaining `<<<<<<<`, `|||||||`, `=======`, or `>>>>>>>` line, plus any dirty file with a full conflict block.
 */
async function inspectWorktreeConflicts(cwd, projectsDir) {
  const st = await execGit(['status', '--porcelain', '-z'], { cwd, projectsDir });
  const unmergedMap = await getUnmergedIndexMap(cwd, projectsDir);
  const inMerge = hasMergeHeadIn(cwd);
  const recorded = inMerge ? readRecordedMergeConflicts(cwd) : [];
  const wasUnmerged = new Set([...unmergedMap.keys(), ...recorded]);

  const nonMarkerConflicts = [];
  for (const [rel, stages] of unmergedMap.entries()) {
    if (await isNonTextMergePath(rel, stages, cwd, projectsDir)) {
      nonMarkerConflicts.push(rel);
    }
  }
  const nonMarkerSet = new Set(nonMarkerConflicts);

  const candidates = new Set([...(st.ok ? parsePorcelainZ(st.stdout) : []), ...wasUnmerged]);
  const markerFiles = [];
  for (const rel of candidates) {
    if (nonMarkerSet.has(rel)) continue;
    const fp = path.join(cwd, rel);
    let stat;
    try { stat = fs.statSync(fp); } catch { continue; }
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024) continue;
    let buf;
    try { buf = fs.readFileSync(fp); } catch { continue; }
    if (buf.subarray(0, 8192).includes(0)) continue;
    const text = buf.toString('utf8');
    let hasMarker = false;
    if (wasUnmerged.has(rel)) {
      const allowedSep = countSeparatorLines(text) > 0
        ? await allowedParentSeparators(rel, unmergedMap.get(rel), inMerge, cwd, projectsDir)
        : 0;
      hasMarker = hasUnmergedMarkerLine(text, allowedSep) || hasConflictMarkers(text);
    } else {
      hasMarker = hasConflictMarkers(text);
    }
    if (hasMarker) markerFiles.push(rel);
  }

  const unresolvedConflicts = [...new Set([...nonMarkerConflicts, ...markerFiles])];
  return { markerFiles, nonMarkerConflicts, unresolvedConflicts, unmergedFiles: [...unmergedMap.keys()] };
}

/** Scans dirty and unmerged files in `cwd` for leftover Git merge conflict markers before staging/committing. */
async function findConflictMarkerFiles(cwd, projectsDir) {
  const { markerFiles } = await inspectWorktreeConflicts(cwd, projectsDir);
  return markerFiles;
}

/**
 * Merges `baseBranch` into an existing feature worktree before a rework step so agents without `Bash`
 * receive standard conflict markers directly in the working tree and can resolve them using file tools alone.
 */
async function syncWorktreeWithBase({ wtDir, branch, baseBranch, feature, projectsDir }) {
  if (!baseBranch || baseBranch === 'HEAD') return { mergedBase: false, conflicts: [], nonMarkerConflicts: [] };

  if (hasMergeHeadIn(wtDir)) {
    const issues = await inspectWorktreeConflicts(wtDir, projectsDir);
    const conflicts = [...new Set([...issues.unmergedFiles, ...issues.unresolvedConflicts])];
    if (conflicts.length > 0) {
      writeRecordedMergeConflicts(wtDir, conflicts);
      return { mergedBase: false, conflicts, nonMarkerConflicts: issues.nonMarkerConflicts };
    }
    const finishPrev = await commitWorktreeStep({
      cwd: wtDir,
      projectsDir,
      message: `${feature?.key || 'Feature'}: finalize resolved merge`,
    });
    if (!finishPrev.ok) {
      if (finishPrev.unresolvedConflicts?.length) {
        return { mergedBase: false, conflicts: finishPrev.unresolvedConflicts, nonMarkerConflicts: finishPrev.nonMarkerConflicts || [] };
      }
      throw new Error(`Could not finalize pending merge in ${branch}: ${finishPrev.error || 'commit failed.'}`);
    }
  } else {
    const pre = await commitWorktreeStep({
      cwd: wtDir,
      projectsDir,
      message: `${feature?.key || 'Feature'}: pre-rework checkpoint`,
    });
    if (!pre.ok || pre.dirty) {
      if (pre.unresolvedConflicts?.length) {
        return { mergedBase: false, conflicts: pre.unresolvedConflicts, nonMarkerConflicts: pre.nonMarkerConflicts || [] };
      }
      throw new Error(`Could not checkpoint worktree before merging ${baseBranch}: ${pre.error || 'worktree is dirty.'}`);
    }
  }

  const anc = await execGit(['merge-base', '--is-ancestor', baseBranch, 'HEAD'], { cwd: wtDir, projectsDir });
  if (anc.ok) return { mergedBase: false, conflicts: [], nonMarkerConflicts: [] };

  const idArgs = await gitCommitArgs(wtDir, projectsDir);
  const mergeRes = await execGit(
    [...idArgs, 'merge', '--no-edit', '-m', `Merge ${baseBranch} into ${branch}`.slice(0, 200), baseBranch],
    { cwd: wtDir, projectsDir }
  );
  if (mergeRes.ok) {
    writeRecordedMergeConflicts(wtDir, []);
    return { mergedBase: true, conflicts: [], nonMarkerConflicts: [] };
  }

  const inMerge = hasMergeHeadIn(wtDir);
  const issues = await inspectWorktreeConflicts(wtDir, projectsDir);
  const conflicts = [...new Set([...issues.unmergedFiles, ...issues.unresolvedConflicts])];
  if (inMerge || conflicts.length > 0) {
    writeRecordedMergeConflicts(wtDir, conflicts);
    return { mergedBase: false, conflicts, nonMarkerConflicts: issues.nonMarkerConflicts };
  }
  throw new Error(`Could not merge ${baseBranch} into ${branch}: ${(mergeRes.stderr || mergeRes.stdout || 'git merge failed').trim()}`);
}

/** Creates or reuses an isolated git worktree + branch for `feature`. Falls back to `repoDir` if git is unavailable. */
async function ensureFeatureWorktree({ projectsDir, folder, feature, syncBase = false }) {
  const repoDir = projectDir(projectsDir, folder);
  fs.mkdirSync(repoDir, { recursive: true });
  const init = await ensureInitialCommit(repoDir, projectsDir);
  if (!init.ok) {
    return { cwd: longPath(repoDir), repoDir: longPath(repoDir), branch: '', baseBranch: '', worktree: false, mergedBase: false, conflicts: [], nonMarkerConflicts: [] };
  }

  const { branch, dir } = featureWorktreeSpec(projectsDir, folder, feature);
  if (fs.existsSync(path.join(dir, '.git'))) {
    const wtDir = longPath(dir);
    const sync = syncBase
      ? await syncWorktreeWithBase({ wtDir, branch, baseBranch: init.baseBranch, feature, projectsDir })
      : { mergedBase: false, conflicts: [], nonMarkerConflicts: [] };
    return { cwd: wtDir, repoDir: longPath(repoDir), branch, baseBranch: init.baseBranch, worktree: true, ...sync };
  }

  await execGit(['worktree', 'prune'], { cwd: repoDir, projectsDir });
  await fsp.mkdir(path.dirname(dir), { recursive: true });
  // Remove any leftover empty/broken directory before `git worktree add`.
  if (fs.existsSync(dir)) {
    try { await fsp.rm(dir, { recursive: true, force: true }); } catch {}
  }

  const branchExists = (await execGit(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: repoDir, projectsDir })).ok;
  const addArgs = branchExists
    ? ['worktree', 'add', '-q', dir, branch]
    : ['worktree', 'add', '-q', '-b', branch, dir, 'HEAD'];
  const added = await execGit(addArgs, { cwd: repoDir, projectsDir });
  if (!added.ok) {
    throw new Error(`Could not create git worktree for ${feature?.key || branch}: ${added.stderr.trim()}`);
  }
  const wtDir = longPath(dir);
  const sync = syncBase && branchExists
    ? await syncWorktreeWithBase({ wtDir, branch, baseBranch: init.baseBranch, feature, projectsDir })
    : { mergedBase: false, conflicts: [], nonMarkerConflicts: [] };
  return { cwd: wtDir, repoDir: longPath(repoDir), branch, baseBranch: init.baseBranch, worktree: true, ...sync };
}

/** Auto-commits uncommitted changes in a worktree at the end of a step so work survives across steps, rework, and restarts. */
async function commitWorktreeStep({ cwd, projectsDir, message }) {
  if (gitMissing || !cwd) return { ok: true, committed: false, dirty: false, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: null };
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: 'Worktree .git metadata is missing.' };
  }
  const st = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!st.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: (st.stderr || st.stdout || 'git status failed.').trim() };
  }
  const inMerge = hasMergeHeadIn(cwd);
  if (!st.stdout.trim() && !inMerge) {
    writeRecordedMergeConflicts(cwd, []);
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
    if (!rev.ok) {
      return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: (rev.stderr || 'git rev-parse failed.').trim() };
    }
    return { ok: true, committed: false, dirty: false, unresolvedConflicts: [], nonMarkerConflicts: [], head: rev.stdout.trim(), error: null };
  }

  // Never stage or auto-commit unmerged non-text/modify-delete conflicts or files with full/partial Git conflict markers.
  const issues = await inspectWorktreeConflicts(cwd, projectsDir);
  if (issues.unresolvedConflicts.length > 0) {
    const error =
      issues.nonMarkerConflicts.length > 0
        ? `Unresolved binary or modify/delete merge conflicts (manual git resolution required) in ${issues.nonMarkerConflicts.join(', ')}`
        : `Unresolved merge conflict markers in ${issues.markerFiles.join(', ')}`;
    return {
      ok: false,
      committed: false,
      dirty: true,
      unresolvedConflicts: issues.unresolvedConflicts,
      nonMarkerConflicts: issues.nonMarkerConflicts,
      head: null,
      error,
    };
  }

  const idArgs = await gitCommitArgs(cwd, projectsDir);
  const addRes = await execGit(['add', '-A'], { cwd, projectsDir });
  if (!addRes.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: (addRes.stderr || addRes.stdout || 'git add failed.').trim() };
  }
  const staged = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!staged.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: (staged.stderr || staged.stdout || 'git status failed.').trim() };
  }
  if (!staged.stdout.trim() && !hasMergeHeadIn(cwd)) {
    writeRecordedMergeConflicts(cwd, []);
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
    return { ok: true, committed: false, dirty: false, unresolvedConflicts: [], nonMarkerConflicts: [], head: rev.ok ? rev.stdout.trim() : null, error: null };
  }
  const c = await execGit([...idArgs, 'commit', '-q', '-m', String(message || 'Squad step checkpoint').slice(0, 200)], { cwd, projectsDir });
  if (!c.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], nonMarkerConflicts: [], head: null, error: (c.stderr || c.stdout || 'git commit failed.').trim() };
  }
  const afterSt = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!afterSt.ok || afterSt.stdout.trim() || hasMergeHeadIn(cwd)) {
    return {
      ok: false,
      committed: false,
      dirty: true,
      unresolvedConflicts: [],
      nonMarkerConflicts: [],
      head: null,
      error: !afterSt.ok
        ? (afterSt.stderr || 'git status failed.').trim()
        : hasMergeHeadIn(cwd)
        ? 'Worktree still has an unfinished merge after commit.'
        : 'Worktree still has uncommitted changes after commit.',
    };
  }
  writeRecordedMergeConflicts(cwd, []);
  const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
  return { ok: true, committed: true, dirty: false, unresolvedConflicts: [], nonMarkerConflicts: [], head: rev.ok ? rev.stdout.trim() : null, error: null };
}

async function cleanupWorktreeAndBranch({ repoDir, wtDir, branch, projectsDir }) {
  if (wtDir && fs.existsSync(wtDir)) {
    await execGit(['worktree', 'remove', '--force', wtDir], { cwd: repoDir, projectsDir });
    if (fs.existsSync(wtDir)) {
      try { await fsp.rm(wtDir, { recursive: true, force: true }); } catch {}
    }
  }
  await execGit(['worktree', 'prune'], { cwd: repoDir, projectsDir });
  if (branch) await execGit(['branch', '-D', branch], { cwd: repoDir, projectsDir });
}

/**
 * Merges a feature's worktree branch into the main project repository when the operator approves the feature.
 * Aborts approval if the worktree commit fails or remains dirty (preserving worktree + branch).
 * On a merge conflict, aborts the merge (`MERGE_HEAD` only — never `reset --merge`) so staged files in the main repo stay intact.
 */
async function mergeFeatureWorktree({ projectsDir, folder, feature }) {
  const repoDir = projectDir(projectsDir, folder);
  if (gitMissing || !fs.existsSync(path.join(repoDir, '.git'))) return { ok: true, merged: false };

  const { branch, dir: wtDir } = featureWorktreeSpec(projectsDir, folder, feature);
  const baseBranch = await currentBranch(repoDir, projectsDir);
  const hasBranch = (await execGit(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], { cwd: repoDir, projectsDir })).ok;
  if (!hasBranch) {
    if (fs.existsSync(wtDir)) {
      return {
        ok: false,
        conflict: false,
        branch,
        baseBranch,
        files: [],
        error: `Worktree directory exists without branch ${branch}; refusing to remove unmerged worktree.`,
      };
    }
    return { ok: true, merged: false };
  }

  if (fs.existsSync(wtDir)) {
    const snap = await commitWorktreeStep({
      cwd: wtDir,
      projectsDir,
      message: `${feature?.key || 'Feature'}: pre-approval snapshot`,
    });
    if (!snap.ok || snap.dirty) {
      return {
        ok: false,
        conflict: false,
        branch,
        baseBranch,
        files: snap.unresolvedConflicts || [],
        error: `Could not commit feature worktree before approval: ${snap.error || 'worktree still has uncommitted changes.'}`,
      };
    }
  }

  const idArgs = await gitCommitArgs(repoDir, projectsDir);
  const title = [feature?.key, feature?.title].filter(Boolean).join(': ') || branch;
  const mergeRes = await execGit(
    [...idArgs, 'merge', '--no-ff', '-m', `Approve ${title}`.slice(0, 200), branch],
    { cwd: repoDir, projectsDir }
  );

  if (mergeRes.ok) {
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd: repoDir, projectsDir });
    await cleanupWorktreeAndBranch({ repoDir, wtDir, branch, projectsDir });
    return { ok: true, merged: true, commit: rev.ok ? rev.stdout.trim() : null, branch, baseBranch };
  }

  const hasMergeHead = hasMergeHeadIn(repoDir);
  const unmerged = await execGit(['diff', '--name-only', '--diff-filter=U'], { cwd: repoDir, projectsDir });
  const files = unmerged.ok
    ? unmerged.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
    : [];
  // Only run `merge --abort` when git actually entered a merge (`MERGE_HEAD` exists). Never run `git reset --merge`
  // when `git merge` refused to start, as that deletes staged files in the main project folder.
  if (hasMergeHead) {
    await execGit(['merge', '--abort'], { cwd: repoDir, projectsDir });
  }
  const rawErr = (mergeRes.stderr || mergeRes.stdout || 'Git merge failed.').trim().slice(0, 800);
  const isConflict = hasMergeHead || files.length > 0;
  return {
    ok: false,
    conflict: isConflict,
    branch,
    baseBranch,
    files: isConflict ? files : [],
    error: isConflict && files.length ? `Merge conflict in ${files.join(', ')}` : rawErr,
  };
}

async function removeFeatureWorktree({ projectsDir, folder, feature }) {
  if (gitMissing) return;
  let repoDir;
  try { repoDir = projectDir(projectsDir, folder); } catch { return; }
  if (!fs.existsSync(path.join(repoDir, '.git'))) return;
  const { branch, dir: wtDir } = featureWorktreeSpec(projectsDir, folder, feature);
  await cleanupWorktreeAndBranch({ repoDir, wtDir, branch, projectsDir });
}

const isGitMissing = () => gitMissing;

module.exports = {
  FOLDER_RE,
  RESERVED_RE,
  BRANCH_RE,
  gitCeiling,
  projectDir,
  featureWorktreeSpec,
  resolveGitDir,
  hasMergeHeadIn,
  hasConflictMarkers,
  hasUnmergedMarkerLine,
  inspectWorktreeConflicts,
  findConflictMarkerFiles,
  execGit,
  ensureProjectRepo,
  ensureInitialCommit,
  ensureFeatureWorktree,
  commitWorktreeStep,
  mergeFeatureWorktree,
  removeFeatureWorktree,
  isGitMissing,
};

