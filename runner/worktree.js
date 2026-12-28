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

/** Creates or reuses an isolated git worktree + branch for `feature`. Falls back to `repoDir` if git is unavailable. */
async function ensureFeatureWorktree({ projectsDir, folder, feature }) {
  const repoDir = projectDir(projectsDir, folder);
  fs.mkdirSync(repoDir, { recursive: true });
  const init = await ensureInitialCommit(repoDir, projectsDir);
  if (!init.ok) return { cwd: longPath(repoDir), repoDir: longPath(repoDir), branch: '', baseBranch: '', worktree: false };

  const { branch, dir } = featureWorktreeSpec(projectsDir, folder, feature);
  if (fs.existsSync(path.join(dir, '.git'))) {
    return { cwd: longPath(dir), repoDir: longPath(repoDir), branch, baseBranch: init.baseBranch, worktree: true };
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
  return { cwd: longPath(dir), repoDir: longPath(repoDir), branch, baseBranch: init.baseBranch, worktree: true };
}

/** Auto-commits uncommitted changes in a worktree at the end of a step so work survives across steps, rework, and restarts. */
async function commitWorktreeStep({ cwd, projectsDir, message }) {
  if (gitMissing || !cwd) return { ok: true, committed: false, dirty: false, head: null, error: null };
  if (!fs.existsSync(path.join(cwd, '.git'))) {
    return { ok: false, committed: false, dirty: true, head: null, error: 'Worktree .git metadata is missing.' };
  }
  const st = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!st.ok) {
    return { ok: false, committed: false, dirty: true, head: null, error: (st.stderr || st.stdout || 'git status failed.').trim() };
  }
  if (!st.stdout.trim()) {
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
    if (!rev.ok) {
      return { ok: false, committed: false, dirty: true, head: null, error: (rev.stderr || 'git rev-parse failed.').trim() };
    }
    return { ok: true, committed: false, dirty: false, head: rev.stdout.trim(), error: null };
  }
  const idArgs = await gitCommitArgs(cwd, projectsDir);
  const addRes = await execGit(['add', '-A'], { cwd, projectsDir });
  if (!addRes.ok) {
    return { ok: false, committed: false, dirty: true, head: null, error: (addRes.stderr || addRes.stdout || 'git add failed.').trim() };
  }
  const staged = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!staged.ok) {
    return { ok: false, committed: false, dirty: true, head: null, error: (staged.stderr || staged.stdout || 'git status failed.').trim() };
  }
  if (!staged.stdout.trim()) {
    const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
    return { ok: true, committed: false, dirty: false, head: rev.ok ? rev.stdout.trim() : null, error: null };
  }
  const c = await execGit([...idArgs, 'commit', '-q', '-m', String(message || 'Squad step checkpoint').slice(0, 200)], { cwd, projectsDir });
  if (!c.ok) {
    return { ok: false, committed: false, dirty: true, head: null, error: (c.stderr || c.stdout || 'git commit failed.').trim() };
  }
  const afterSt = await execGit(['status', '--porcelain'], { cwd, projectsDir });
  if (!afterSt.ok || afterSt.stdout.trim()) {
    return {
      ok: false,
      committed: false,
      dirty: true,
      head: null,
      error: !afterSt.ok ? (afterSt.stderr || 'git status failed.').trim() : 'Worktree still has uncommitted changes after commit.',
    };
  }
  const rev = await execGit(['rev-parse', '--short', 'HEAD'], { cwd, projectsDir });
  return { ok: true, committed: true, dirty: false, head: rev.ok ? rev.stdout.trim() : null, error: null };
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
        files: [],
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

  const hasMergeHead = fs.existsSync(path.join(repoDir, '.git', 'MERGE_HEAD'));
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
  execGit,
  ensureProjectRepo,
  ensureInitialCommit,
  ensureFeatureWorktree,
  commitWorktreeStep,
  mergeFeatureWorktree,
  removeFeatureWorktree,
  isGitMissing,
};
