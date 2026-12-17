import { describe, expect, it } from 'vitest';
import { judgeArgs } from './air-film-survey.mjs';

describe('the survey\u2019s judge', () => {
  it('runs with the parent\u2019s node flags first, so the desktop\u2019s GPU hook (--import) reaches it', () => {
    const args = judgeArgs(['--import', 'file:///C:/hook.mjs'], { root: '/r', out: '/r/lab/air-film', worlds: ['a', 'b'], shots: ['ultra-low-noon'], switches: ['air'], size: '640x360' });
    expect(args.slice(0, 2)).toEqual(['--import', 'file:///C:/hook.mjs']);
    expect(args[2]).toMatch(/scripts[\\/]astra-judge\.mjs$/);
  });

  it('hands the judge its output relative to the root (it joins --out onto the root)', () => {
    const args = judgeArgs([], { root: '/r', out: '/r/lab/air-film', worlds: ['a'], shots: ['s'], switches: [], size: '1x1' });
    expect(args[args.indexOf('--out') + 1]).toBe('lab/air-film');
  });
});
