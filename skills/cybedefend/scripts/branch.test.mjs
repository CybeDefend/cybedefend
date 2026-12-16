import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { currentBranch } from './cybedefend.mjs';

// A real repository in a temporary folder: the branch is read the way a run
// reads it, through git. No CI variable unless the test sets one.
const NO_CI = {};

function repository(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cybedefend-branch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  git('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), 'a\n');
  git('add', 'a.txt');
  git('commit', '-q', '-m', 'first');
  return { dir, git };
}

test('the branch checked out', (t) => {
  const { dir } = repository(t);
  assert.equal(currentBranch(dir, undefined, NO_CI), 'main');
});

test('the branch given wins over everything', (t) => {
  const { dir, git } = repository(t);
  git('checkout', '-q', '--detach');
  assert.equal(currentBranch(dir, 'release', { GITHUB_HEAD_REF: 'feature' }), 'release');
});

test('a detached HEAD at the tip of one local branch is that branch', (t) => {
  const { dir, git } = repository(t);
  git('checkout', '-q', '--detach');
  assert.equal(currentBranch(dir, undefined, NO_CI), 'main');
});

test('a worktree detached at a remote-tracking branch is that branch, without its remote', (t) => {
  const { dir, git } = repository(t);
  // What `git worktree add --detach <dir> origin/main` leaves: no local branch at HEAD.
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
  git('checkout', '-q', '--detach', 'origin/main');
  git('branch', '-q', '-D', 'main');
  assert.equal(currentBranch(dir, undefined, NO_CI), 'main');
});

test('a detached CI checkout takes the branch the CI names', (t) => {
  const { dir, git } = repository(t);
  git('checkout', '-q', '--detach');
  assert.equal(currentBranch(dir, undefined, { GITHUB_HEAD_REF: 'feature/login' }), 'feature/login');
  assert.equal(currentBranch(dir, undefined, { GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'develop' }), 'develop');
  assert.equal(currentBranch(dir, undefined, { CI_COMMIT_BRANCH: 'gitlab-branch' }), 'gitlab-branch');
});

test('a tag is no branch: a detached tag build falls back on the branches at HEAD', (t) => {
  const { dir, git } = repository(t);
  git('checkout', '-q', '--detach');
  assert.equal(currentBranch(dir, undefined, { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.0.0' }), 'main');
});

test('several branches at HEAD are named, and the run asks for --branch', (t) => {
  const { dir, git } = repository(t);
  git('branch', 'other');
  git('checkout', '-q', '--detach');
  assert.throws(() => currentBranch(dir, undefined, NO_CI), (e) => e.code === 64 && /main/.test(e.message) && /other/.test(e.message) && /--branch/.test(e.message));
});

test('no branch at HEAD asks for --branch', (t) => {
  const { dir, git } = repository(t);
  git('commit', '-q', '--allow-empty', '-m', 'second');
  git('checkout', '-q', '--detach', 'HEAD~1');
  assert.throws(() => currentBranch(dir, undefined, NO_CI), (e) => e.code === 64 && /detached HEAD/.test(e.message));
});
