import { describe, expect, it } from 'vitest';
import { inputsOf, landing, parse, repoOf } from './proof.mjs';
import { planOf } from './proof-plan.mjs';

describe('asking for a desktop proof', () => {
  it('turns the command line into the workflow’s inputs, strings only', () => {
    const o = parse(['frames', '--ref', 'claude/x', '--routes', '/universe', '--levels', 'ultra,high', '--seconds', '15', '--budget-ms', '8.3', '--evidence', 'fleet', '--pr', '--dry-run']);
    expect(o.dry).toBe(true);
    expect(inputsOf(o)).toEqual({ ref: 'claude/x', proof: 'frames', routes: '/universe', levels: 'ultra,high', seconds: '15', budget_ms: '8.3', evidence: 'fleet', pr: 'true' });
  });
  it('finds the repository from its remote', () => {
    expect(repoOf('https://github.com/tilakpatell/tilakpatell.com')).toBe('tilakpatell/tilakpatell.com');
    expect(repoOf('git@github.com:o/r.git')).toBe('o/r');
  });
  it('says where the result will land', () => {
    const plan = planOf({ ref: 'claude/x', proof: 'sheet', routes: '/universe', evidence: 'fleet', pr: true });
    const text = landing('o/r', plan);
    expect(text).toMatch(/actions\/workflows\/desktop-proof\.yml/);
    expect(text).toMatch(/artifact desktop-proof-<run id>/);
    expect(text).toMatch(/pull request to claude\/x adding docs\/superpowers\/evidence\/fleet\/proof\//);
  });
});
