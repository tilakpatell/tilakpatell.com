import { describe, expect, it } from 'vitest';
import { CELLS, CELL_KEYS, TUNING, cellOfKey, drawn, heightOf, moveCursor, multOf, newCronenberg, paceOf, stepCronenberg } from './cronenberg';

const DT = 1 / 60;
const run = (seed, brain, max = 60 * 240) => {
  let g = newCronenberg({ seed });
  const events = [];
  for (let i = 0; i < max && g.phase === 'play'; i++) {
    g = stepCronenberg(g, brain(g, i), DT);
    events.push(...g.events);
  }
  return { g, events };
};
// a player who zaps the oldest Cronenberg or Meeseeks out, a moment after it shows, and never a Smith
const careful = (g) => {
  const t = g.out.filter((o) => o.kind !== 'smith' && o.age > 0.25).sort((a, b) => b.age - a.age)[0];
  return t ? { zap: t.cell } : {};
};
const sleeper = () => ({});
const masher = (g, i) => ({ zap: i % CELLS });

describe('Cronenberg Crush', () => {
  it('starts with nine empty portals, three lives and nothing scored', () => {
    expect(newCronenberg({ seed: 4 })).toMatchObject({ game: 'cabinet3', score: 0, lives: TUNING.lives, phase: 'play', out: [], target: TUNING.target });
  });

  it('sends the same arrivals from the same seed, one to a portal', () => {
    const arrivals = (seed) => run(seed, careful, 60 * 40).events.filter((e) => e.type === 'arrive').slice(0, 25).map((e) => `${e.cell}${e.kind}`);
    expect(arrivals(7)).toEqual(arrivals(7));
    expect(arrivals(7)).not.toEqual(arrivals(8));
    let g = newCronenberg({ seed: 2 });
    for (let i = 0; i < 60 * 30; i++) {
      g = stepCronenberg(g, {}, DT);
      if (g.phase !== 'play') break;
      expect(new Set(g.out.map((o) => o.cell)).size).toBe(g.out.length);
      for (const o of g.out) expect(o.cell >= 0 && o.cell < CELLS, String(o.cell)).toBe(true);
    }
  });

  it('scores a zapped Cronenberg, takes a life for a zapped Smith, and fizzles at nothing', () => {
    const g = { ...newCronenberg(), next: 99, out: [{ id: 1, cell: 0, kind: 'cronen', age: 0.3, up: 2 }, { id: 2, cell: 4, kind: 'smith', who: 'jerry', age: 0.3, up: 2 }] };
    const zapped = stepCronenberg(g, { zap: 0 }, 0);
    expect(zapped.score).toBe(TUNING.points.cronen);
    expect(zapped.out.map((o) => o.id)).toEqual([2]);
    expect(zapped.events).toEqual([{ type: 'zap', cell: 0, kind: 'cronen', mult: 1 }]);
    const oops = stepCronenberg(zapped, { zap: 4 }, 0);
    expect(oops.lives).toBe(TUNING.lives - 1);
    expect(oops.streak).toBe(0);
    expect(oops.events).toEqual([{ type: 'oops', cell: 4, who: 'jerry' }]);
    const fizz = stepCronenberg(oops, { zap: 8 }, 0);
    expect(fizz.fizzle).toBe(TUNING.fizzle);
    expect(fizz.events).toEqual([{ type: 'fizzle', cell: 8 }]);
    // (while the gun’s down, a zap does nothing)
    const down = stepCronenberg({ ...fizz, out: [{ id: 3, cell: 1, kind: 'cronen', age: 0.3, up: 2 }] }, { zap: 1 }, 0);
    expect(down.out).toHaveLength(1);
    expect(down.score).toBe(fizz.score);
  });

  it('takes a life for a Cronenberg that gets back through, not for a Smith or a Meeseeks', () => {
    const g = { ...newCronenberg(), next: 99, out: [{ id: 1, cell: 0, kind: 'cronen', age: 1.99, up: 2 }, { id: 2, cell: 1, kind: 'smith', who: 'beth', age: 1.99, up: 2 }, { id: 3, cell: 2, kind: 'meeseeks', age: 1.99, up: 2 }] };
    const after = stepCronenberg(g, {}, 0.02);
    expect(after.out).toEqual([]);
    expect(after.lives).toBe(TUNING.lives - 1);
    expect(after.events.map((e) => e.type)).toEqual(['escape', 'gone', 'gone']);
  });

  it('builds a streak that multiplies, capped, and breaks it on a miss', () => {
    expect([0, 4, 5, 9, 10, 15, 40].map(multOf)).toEqual([1, 1, 2, 2, 3, 4, TUNING.maxMult]);
    let g = { ...newCronenberg(), next: 99, streak: 4 };
    g = stepCronenberg({ ...g, out: [{ id: 1, cell: 3, kind: 'meeseeks', age: 0.3, up: 2 }] }, { zap: 3 }, 0);
    expect(g.score).toBe(TUNING.points.meeseeks * 2);
    expect(g.streak).toBe(5);
    expect(stepCronenberg(g, { zap: 6 }, 0).streak).toBe(0);
  });

  it('quickens as the zaps add up, from the start’s pace to full and no further', () => {
    expect(paceOf(0)).toBe(0);
    expect(paceOf(TUNING.ramp)).toBe(1);
    expect(paceOf(TUNING.ramp * 3)).toBe(1);
    const late = { ...newCronenberg(), zaps: TUNING.ramp, next: 0 };
    const g = stepCronenberg(late, {}, DT);
    expect(g.out[0].up).toBeCloseTo(TUNING.up[1], 10);
    expect(g.next).toBeCloseTo(TUNING.spawn[1], 10);
  });

  it('rises out of a portal and sinks back, between 0 and 1', () => {
    const o = { age: 0, up: 1 };
    expect(heightOf(o)).toBe(0);
    expect(heightOf({ ...o, age: TUNING.rise / 2 })).toBeCloseTo(0.5, 10);
    expect(heightOf({ ...o, age: 0.5 })).toBe(1);
    expect(heightOf({ ...o, age: 1 })).toBe(0);
    for (let a = 0; a <= 1.2; a += 0.01) {
      const h = heightOf({ age: a, up: 1 });
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(1);
    }
  });

  it('is won by a careful player, and lost by one who sleeps or mashes', () => {
    const play = run(3, careful);
    expect(play.g.phase).toBe('won');
    expect(play.g.score).toBeGreaterThanOrEqual(TUNING.target);
    expect(play.events.filter((e) => e.type === 'won')).toHaveLength(1);
    expect(play.events.some((e) => e.type === 'oops')).toBe(false);
    expect(run(3, sleeper).g.phase).toBe('lost');
    expect(run(3, masher).g.phase).toBe('lost');
    expect(stepCronenberg(run(3, sleeper).g, { zap: 0 }, DT).events).toEqual([]);
  });

  it('puts the nine portals under the number pad and Q W E, A S D, Z X C', () => {
    expect(CELL_KEYS).toHaveLength(CELLS);
    expect(['7', '8', '9', '4', '5', '6', '1', '2', '3'].map(cellOfKey)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(['q', 'W', 'e', 'A', 's', 'D', 'z', 'X', 'c'].map(cellOfKey)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(cellOfKey('p')).toBeNull();
    expect(moveCursor(4, 'up')).toBe(1);
    expect(moveCursor(4, 'left')).toBe(3);
    expect(moveCursor(0, 'up')).toBe(0);
    expect(moveCursor(8, 'right')).toBe(8);
    expect(moveCursor(7, 'down')).toBe(7);
    expect(moveCursor(4, 'nowhere')).toBe(4);
  });

  it('redraws React only when the score, the lives, the multiplier or the phase change', () => {
    const g = newCronenberg();
    expect(drawn({ ...g, t: 3 })).toBe(drawn(g));
    expect(drawn({ ...g, streak: 5 })).not.toBe(drawn(g));
  });
});
