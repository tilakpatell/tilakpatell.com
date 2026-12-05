import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HOOKS, install } from './install.mjs';

const repo = () => {
  const dir = mkdtempSync(join(tmpdir(), 'hooks-'));
  execFileSync('git', ['init', '-q', dir]);
  return dir;
};
const hooksPath = (dir) => execFileSync('git', ['config', '--get', 'core.hooksPath'], { cwd: dir }).toString().trim();

describe('the git hooks’ installer', () => {
  it('sets the hooks path once, and knows it the second time', () => {
    const dir = repo();
    expect(install(dir)).toBe('installed');
    expect(hooksPath(dir)).toBe(HOOKS);
    expect(install(dir)).toBe('already');
  });

  it('leaves a hooks path the owner set, and an install outside git', () => {
    const dir = repo();
    execFileSync('git', ['config', 'core.hooksPath', '.husky'], { cwd: dir });
    expect(install(dir)).toBe('other:.husky');
    expect(hooksPath(dir)).toBe('.husky');
    expect(install(mkdtempSync(join(tmpdir(), 'no-git-')))).toBe('no-git');
  });
});
