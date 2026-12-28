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

/** Linear scan for ordered Git conflict marker blocks (`<<<<<<<` ... `=======` ... `>>>>>>>`), supporting LF/CRLF and diff3. */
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

async function listUnmergedFiles(cwd, projectsDir) {
  const unmerged = await execGit(['diff', '--name-only', '-z', '--diff-filter=U'], { cwd, projectsDir });
  if (!unmerged.ok) return [];
  return unmerged.stdout.split('\0').map(s => s.trim()).filter(Boolean);
}

/** Scans dirty and unmerged files in `cwd` for leftover Git merge conflict markers before staging/committing. */
async function findConflictMarkerFiles(cwd, projectsDir) {
  const st = await execGit(['status', '--porcelain', '-z'], { cwd, projectsDir });
  const unmerged = await listUnmergedFiles(cwd, projectsDir);
  const candidates = new Set([...(st.ok ? parsePorcelainZ(st.stdout) : []), ...unmerged]);
  const found = [];
  for (const rel of candidates) {
    const fp = path.join(cwd, rel);
    let stat;
    try { stat = fs.statSync(fp); } catch { continue; }
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024) continue;
    let buf;
    try { buf = fs.readFileSync(fp); } catch { continue; }
    if (buf.subarray(0, 8192).includes(0)) continue;
    if (hasConflictMarkers(buf.toString('utf8'))) found.push(rel);
  }
  return found;
}

/**
 * Merges `baseBranch` into an existing feature worktree before a rework step so agents without `Bash`
 * receive standard conflict markers directly in the working tree and can resolve them using file tools alone.
 */
async function syncWorktreeWithBase({ wtDir, branch, baseBranch, feature, projectsDir }) {
  if (!baseBranch || baseBranch === 'HEAD') return { mergedBase: false, conflicts: [] };

  if (hasMergeHeadIn(wtDir)) {
    const unmerged = await listUnmergedFiles(wtDir, projectsDir);
    const markers = await findConflictMarkerFiles(wtDir, projectsDir);
    const conflicts = [...new Set([...unmerged, ...markers])];
    if (conflicts.length > 0) return { mergedBase: false, conflicts };
    const finishPrev = await commitWorktreeStep({
      cwd: wtDir,
      projectsDir,
      message: `${feature?.key || 'Feature'}: finalize resolved merge`,
    });
    if (!finishPrev.ok) {
      if (finishPrev.unresolvedConflicts?.length) return { mergedBase: false, conflicts: finishPrev.unresolvedConflicts };
      throw new Error(`Could not finalize pending merge in ${branch}: ${finishPrev.error || 'commit failed.'}`);
    }
  } else {
    const pre = await commitWorktreeStep({
      cwd: wtDir,
      projectsDir,
      message: `${feature?.key || 'Feature'}: pre-rework checkpoint`,
    });
    if (!pre.ok || pre.dirty) {
      if (pre.unresolvedConflicts?.length) return { mergedBase: false, conflicts: pre.unresolvedConflicts };
      throw new Error(`Could not checkpoint worktree before merging ${baseBranch}: ${pre.error || 'worktree is dirty.'}`);
    }
  }

  const anc = await execGit(['merge-base', '--is-ancestor', baseBranch, 'HEAD'], { cwd: wtDir, projectsDir });
  if (anc.ok) return { mergedBase: false, conflicts: [] };

  const idArgs = await gitCommitArgs(wtDir, projectsDir);
  const mergeRes = await execGit(
    [...idArgs, 'merge', '--no-edit', '-m', `Merge ${baseBranch} into ${branch}`.slice(0, 200), baseBranch],
    { cwd: wtDir, projectsDir }
  );
  if (mergeRes.ok) return { mergedBase: true, conflicts: [] };

  const inMerge = hasMergeHeadIn(wtDir);
  const unmerged = await listUnmergedFiles(wtDir, projectsDir);
  const markers = await findConflictMarkerFiles(wtDir, projectsDir);
  const conflicts = [...new Set([...unmerged, ...markers])];
  if (inMerge || conflicts.length > 0) {
    return { mergedBase: false, conflicts };
  }
  throw new Error(`Could not merge ${baseBranch} into ${branch}: ${(mergeRes.stderr || mergeRes.stdout || 'git merge failed').trim()}`);
}

/** Creates or reuses an isolated git worktree + branch for `feature`. Falls back to `repoDir` if git is unavailable. */
async function ensureFeatureWorktree({ projectsDir, folder, feature, syncBase = false }) {
  const repoDir = projectDir(projectsDir, folder);
  fs.mkdirSync(repoDir, { recursive: true });
  const init = await ensureInitialCommit(repoDir, projectsDir);
  if (!init.ok) return { cwd: longPath(repoDir), repoDir: longPath(repoDir), branch: '', baseBranch: '', worktree: false, mergedBase: false, conflicts: [] };

  const { branch, dir } = featureWorktreeSpec(projectsDir, folder, feature);
  if (fs.existsSync(path.join(dir, '.git'))) {
    const wtDir = longPath(dir);
    const sync = syncBase
      ? await syncWorktreeWithBase({ wtDir, branch, baseBranch: init.baseBranch, feature, projectsDir })
      : { mergedBase: false, conflicts: [] };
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
    : { mergedBase: false, conflicts: [] };
  return { cwd: wtDir, repoDir: longPath(repoDir), branch, baseBranch: init.baseBranch, worktree: true, ...sync };
}

/** Auto-commits uncommitted changes in a worktree at the end of a step so work survives across steps, rework, and restarts. */
async function commitWorktreeStep({ cwd, projectsDir, message }) {
  if (gitMissing || !cwd) return { ok: true, committed: false, dirty: false, unresolvedConflicts: [], head: null, error: null };
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], head: null, error: 'Worktree .git metadata is missing.' };
  }
  const st = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!st.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], head: null, error: (st.stderr || st.stdout || 'git status failed.').trim() };
  }
  const inMerge = hasMergeHeadIn(cwd);
  if (!st.stdout.trim() && !inMerge) {
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
    if (!rev.ok) {
      return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], head: null, error: (rev.stderr || 'git rev-parse failed.').trim() };
    }
    return { ok: true, committed: false, dirty: false, unresolvedConflicts: [], head: rev.stdout.trim(), error: null };
  }

  // Never stage or auto-commit files that still contain unresolved Git conflict markers (`<<<<<<<` / `=======` / `>>>>>>>`).
  const markerFiles = await findConflictMarkerFiles(cwd, projectsDir);
  if (markerFiles.length > 0) {
    return {
      ok: false,
      committed: false,
      dirty: true,
      unresolvedConflicts: markerFiles,
      head: null,
      error: `Unresolved merge conflict markers in ${markerFiles.join(', ')}`,
    };
  }

  const idArgs = await gitCommitArgs(cwd, projectsDir);
  const addRes = await execGit(['add', '-A'], { cwd, projectsDir });
  if (!addRes.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], head: null, error: (addRes.stderr || addRes.stdout || 'git add failed.').trim() };
  }
  const staged = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!staged.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], head: null, error: (staged.stderr || staged.stdout || 'git status failed.').trim() };
  }
  if (!staged.stdout.trim() && !hasMergeHeadIn(cwd)) {
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
    return { ok: true, committed: false, dirty: false, unresolvedConflicts: [], head: rev.ok ? rev.stdout.trim() : null, error: null };
  }
  const c = await execGit([...idArgs, 'commit', '-q', '-m', String(message || 'Squad step checkpoint').slice(0, 200)], { cwd, projectsDir });
  if (!c.ok) {
    return { ok: false, committed: false, dirty: true, unresolvedConflicts: [], head: null, error: (c.stderr || c.stdout || 'git commit failed.').trim() };
  }
  const afterSt = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!afterSt.ok || afterSt.stdout.trim() || hasMergeHeadIn(cwd)) {
    return {
      ok: false,
      committed: false,
      dirty: true,
      unresolvedConflicts: [],
      head: null,
      error: !afterSt.ok
        ? (afterSt.stderr || 'git status failed.').trim()
        : hasMergeHeadIn(cwd)
        ? 'Worktree still has an unfinished merge after commit.'
        : 'Worktree still has uncommitted changes after commit.',
    };
  }
  const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
  return { ok: true, committed: true, dirty: false, unresolvedConflicts: [], head: rev.ok ? rev.stdout.trim() : null, error: null };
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

