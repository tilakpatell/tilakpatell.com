import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { deploymentScope } from './bf2web-deploy-scope.mjs';

const directories = [];
afterEach(() => { for (const dir of directories.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function repository() {
  const cwd = mkdtempSync(join(tmpdir(), 'bf2-deploy-scope-')); directories.push(cwd);
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid');
  const commit = (files) => {
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(dirname(join(cwd, file)), { recursive: true });
      writeFileSync(join(cwd, file), content);
    }
    git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD');
  };
  return { cwd, commit, git };
}

describe('deploying a Battlefront pointer without repeating unrelated tests', () => {
  it('checks all changes since the deployed tree, not just the last commit', () => {
    const { commit, git } = repository();
    const path = 'src/data/bf2web/play.json';
    const base = commit({ [path]: 'old', 'app.js': 'old' });
    const pointer = commit({ [path]: 'new' });
    const changes = (since) => git('diff', '--no-renames', '--name-only', '-z', since, 'HEAD').split('\0').filter(Boolean);
    expect(deploymentScope({ since: base, changes }).pointerOnly).toBe(true);
    commit({ 'app.js': 'changed' }); commit({ [path]: 'newer' });
    expect(deploymentScope({ since: pointer, changes }).pointerOnly).toBe(false);
  // This fixture starts Git repeatedly; Windows process startup under a full
  // suite is not the deployment decision's runtime. Keep a bounded IO budget.
  }, 30_000);

  it('runs the full checks for unknown state, no change, a forced run or a failed diff', () => {
    for (const since of ['', 'null', 'not-a-sha']) {
      expect(deploymentScope({ since, changes: () => ['src/data/bf2web/play.json'] }).pointerOnly).toBe(false);
    }
    const since = 'a'.repeat(40);
    expect(deploymentScope({ since, full: true, changes: () => { throw new Error('must not run'); } }).pointerOnly).toBe(false);
    expect(deploymentScope({ since, changes: () => [] }).pointerOnly).toBe(false);
    expect(deploymentScope({ since, changes: () => { throw new Error('unavailable'); } }).pointerOnly).toBe(false);
    expect(deploymentScope({ since, changes: () => ['src/data/bf2web/play.json', 'package-lock.json'] }).pointerOnly).toBe(false);
  });
});
