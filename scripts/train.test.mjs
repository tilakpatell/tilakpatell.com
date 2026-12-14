import { describe, expect, it } from 'vitest';
import { CHECKS, bodyOf, branchOf, plan, titleOf } from './train.mjs';
import { COMMANDS } from './docs-tree.mjs';

describe('a train’s plan', () => {
  it('is a name and the pull requests in the order given', () => {
    expect(plan(['6', '2496', '#2538', '2532'])).toEqual({ name: '6', prs: [2496, 2538, 2532], continue: false, open: true, checks: true });
    expect(plan(['6b', '--continue'])).toMatchObject({ name: '6b', prs: [], continue: true });
    expect(plan(['6', '1', '--no-open', '--no-checks'])).toMatchObject({ open: false, checks: false });
  });
  it('refuses no name, no list, a number twice, a word for a number, a flag it does not know', () => {
    for (const argv of [[], ['6'], ['Six!', '1'], ['6', '1', '1'], ['6', 'abc'], ['6', '0'], ['6', '1', '--force']]) expect(() => plan(argv), argv.join(' ')).toThrow();
  });
  it('names its branch and its pull request as the trains before it were', () => {
    expect(branchOf('6')).toBe('claude/merge-train-6');
    expect(titleOf('6', [2496, 2538])).toBe('Merge train 6: 2496, 2538');
  });
});

describe('a train’s pull request', () => {
  it('names each one it carries and what the checks said, under the template’s headings', () => {
    const body = bodyOf({ prs: [{ number: 1, title: 'One' }, { number: 2, title: 'Two' }], checks: [{ cmd: 'npm test', ok: true, seconds: 700 }] });
    expect(body.match(/^## .+$/gm)).toEqual(['## What changed', '## Why', '## Checks', '## Docs']);
    expect(body).toContain('- #1 One\n- #2 Two');
    expect(body).toContain('`npm test`: passed (700 s)');
    expect(body).toMatch(/^Docs: none, .{10,}$/m);
    expect(bodyOf({ prs: [], checks: [] })).toContain('--no-checks');
  });
  it('runs the five checks every session runs', () => {
    expect(CHECKS.map((c) => c.join(' '))).toEqual(COMMANDS);
  });
});
