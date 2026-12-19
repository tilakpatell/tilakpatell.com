import { describe, expect, it } from 'vitest';
import { COST, RIG, bill, creditOf, namesOf } from './meshy-rm-rig.mjs';

describe('meshy-rm-rig', () => {
  it('rigs the three nearest a person first, and every kind at a height a person could be', () => {
    expect(Object.keys(RIG).slice(0, 3)).toEqual(['heister-a', 'gearperson-b', 'shmlo']);
    for (const [n, h] of Object.entries(RIG)) expect(h, n).toBeGreaterThan(0.5), expect(h, n).toBeLessThan(2.6);
  });
  it('takes names in its own order and refuses one it does not know', () => {
    expect(namesOf(['shmlo', 'heister-a'])).toEqual(['heister-a', 'shmlo']);
    expect(namesOf()).toHaveLength(Object.keys(RIG).length);
    expect(() => namesOf(['rick'])).toThrow(/rick/);
  });
  it('never pays twice, nor for one refused, and stops short of the balance', () => {
    const tasks = { 'heister-a': { rig: 'x', done: true }, shmlo: { refused: 'no' } };
    expect(bill(['heister-a', 'gearperson-b', 'shmlo'], tasks, 100)).toEqual({ todo: ['gearperson-b'], cost: COST, ok: true });
    expect(bill(['gearperson-b', 'zigerion'], {}, COST).ok).toBe(false);
  });
  it('credits a rigged body as its unrigged file is credited', () => {
    const credits = { 'meshy/rm/shmlo': { source: 's', id: 'i', name: 'shmlo, generated', license: 'l' } };
    expect(creditOf(credits, 'shmlo')).toMatchObject({ source: 's', id: 'i', license: 'l', name: expect.stringMatching(/rigged by Meshy/) });
    expect(creditOf(credits, 'zigerion')).toBeNull();
  });
});
