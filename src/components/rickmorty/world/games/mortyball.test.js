import { describe, expect, it } from 'vitest';
import { FIELD, TUNING, WAVES, bounceOff, drawn, hitBrick, layWave, newMortyball, speedAt, stepMortyball } from './mortyball';

const DT = 1 / 60;
const run = (seed, brain, max = 60 * 240) => {
  let g = newMortyball({ seed });
  const events = [];
  for (let i = 0; i < max && g.phase === 'play'; i++) {
    g = stepMortyball(g, brain(g, i), DT);
    events.push(...g.events);
  }
  return { g, events };
};
// a player who keeps the cruiser under the head, a little off-centre so it angles out
// (an aim dead under it can send the head straight up an empty column for ever, as a person wouldn’t)
const tracker = (g) => ({ aim: (g.ball.x + (g.ball.x < FIELD.w / 2 ? 0.06 : -0.06)) / FIELD.w, launch: g.ball.held });
const sleeper = () => ({});

describe('Space Mortyball', () => {
  it('starts with the head on the cruiser, three lives and the first wave up', () => {
    const g = newMortyball({ seed: 3 });
    expect(g).toMatchObject({ game: 'cabinet1', score: 0, lives: TUNING.lives, wave: 1, phase: 'play', target: TUNING.target });
    expect(g.ball.held).toBe(true);
    expect(g.ball.x).toBe(g.paddle.x);
    expect(g.bricks.length).toBe(WAVES[0].join('').replace(/\./g, '').length);
  });

  it('lays the same wave from the same seed, inside the field and clear of each other', () => {
    const a = layWave(2, 9).bricks;
    expect(layWave(2, 9).bricks).toEqual(a);
    for (const b of a) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(FIELD.w + 1e-9);
      expect(b.y + b.h).toBeLessThan(TUNING.paddle.y - 0.5);
      for (const o of a) if (o !== b) expect(b.x + b.w <= o.x + 1e-9 || o.x + o.w <= b.x + 1e-9 || b.y + b.h <= o.y + 1e-9 || o.y + o.h <= b.y + 1e-9, `${b.id} ${o.id}`).toBe(true);
    }
    // officers take two hits; a seed is a Gromflomite’s place
    expect(a.filter((b) => b.kind === 'officer').every((b) => b.hp === 2)).toBe(true);
    const seeds = Array.from({ length: 40 }, (_, s) => layWave(1, s + 1).bricks.filter((b) => b.kind === 'seed').length);
    expect(seeds.some((n) => n > 0)).toBe(true);
  });

  it('keeps the head’s speed off the cruiser and sends it up, never flatter than the edge’s angle', () => {
    for (const u of [-3, -1, -0.5, 0, 0.3, 1, 2]) {
      const v = bounceOff(u, 0.9);
      expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(0.9, 10);
      expect(v.vy).toBeLessThan(0);
      expect(-v.vy).toBeGreaterThanOrEqual(0.9 * Math.cos(TUNING.maxAngle) - 1e-12);
    }
    expect(bounceOff(-1, 1).vx).toBeLessThan(0);
    expect(bounceOff(1, 1).vx).toBeGreaterThan(0);
    expect(bounceOff(0, 1).vx).toBeCloseTo(0, 12);
  });

  it('speeds up as Gromflomites go, from the slow end to the fast, and no further', () => {
    const [lo, hi] = TUNING.ball.speed;
    expect(speedAt(0)).toBe(lo);
    expect(speedAt(TUNING.ball.ramp)).toBeCloseTo(hi, 12);
    expect(speedAt(TUNING.ball.ramp * 5)).toBeCloseTo(hi, 12);
    let last = 0;
    for (let n = 0; n <= TUNING.ball.ramp + 5; n++) {
      expect(speedAt(n)).toBeGreaterThanOrEqual(last);
      last = speedAt(n);
    }
  });

  it('serves on a press, or by itself after a wait', () => {
    const pressed = stepMortyball(newMortyball(), { launch: true }, DT);
    expect(pressed.ball.held).toBe(false);
    expect(pressed.events).toEqual([{ type: 'launch' }]);
    let g = newMortyball();
    for (let i = 0; i < 60 * TUNING.serve - 2; i++) g = stepMortyball(g, {}, DT);
    expect(g.ball.held).toBe(true);
    for (let i = 0; i < 4; i++) g = stepMortyball(g, {}, DT);
    expect(g.ball.held).toBe(false);
  });

  it('moves the cruiser by keys and by a finger, kept inside the field', () => {
    let g = newMortyball();
    for (let i = 0; i < 60; i++) g = stepMortyball(g, { move: -1 }, DT);
    expect(g.paddle.x).toBeCloseTo(g.paddle.w / 2, 10);
    // (the held head rides along, till it’s served)
    expect(g.ball.x).toBe(g.paddle.x);
    for (let i = 0; i < 30; i++) g = stepMortyball(g, { aim: 0.8 }, DT);
    expect(g.paddle.x).toBeCloseTo(0.8, 6);
    for (let i = 0; i < 30; i++) g = stepMortyball(g, { aim: 1.4 }, DT);
    expect(g.paddle.x).toBeCloseTo(FIELD.w - g.paddle.w / 2, 10);
  });

  it('bounces off a Gromflomite the shallow way and knocks it out', () => {
    const b = { id: 'x', kind: 'grom', hp: 1, x: 0.4, y: 0.4, w: 0.12, h: 0.05 };
    expect(hitBrick([b], 0.46, 0.47, 0.024)).toMatchObject({ axis: 'y' });
    expect(hitBrick([b], 0.39, 0.425, 0.024)).toMatchObject({ axis: 'x' });
    expect(hitBrick([b], 0.2, 0.2, 0.024)).toBeNull();
    const g = { ...newMortyball(), bricks: [b, { ...b, id: 'y', x: 0.8 }], ball: { x: 0.46, y: 0.476, vx: 0, vy: -0.72, held: false, heldT: 0 } };
    const after = stepMortyball(g, {}, DT);
    expect(after.bricks.map((o) => o.id)).toEqual(['y']);
    expect(after.score).toBe(TUNING.points.grom);
    expect(after.ball.vy).toBeGreaterThan(0);
    expect(after.events.map((e) => e.type)).toContain('break');
  });

  it('takes two hits for an officer, and a Mega Seed widens the cruiser', () => {
    const officer = { id: 'o', kind: 'officer', hp: 2, x: 0.4, y: 0.4, w: 0.12, h: 0.05 };
    const keep = { id: 'k', kind: 'grom', hp: 1, x: 0.05, y: 0.2, w: 0.12, h: 0.05 };
    const g = { ...newMortyball(), bricks: [officer, keep], ball: { x: 0.46, y: 0.476, vx: 0, vy: -0.72, held: false, heldT: 0 } };
    const once = stepMortyball(g, {}, DT);
    expect(once.bricks.find((b) => b.id === 'o').hp).toBe(1);
    expect(once.events.map((e) => e.type)).toContain('hit');
    const seed = { ...officer, id: 's', kind: 'seed', hp: 1 };
    const wide = stepMortyball({ ...g, bricks: [seed, keep] }, {}, DT);
    expect(wide.wideT).toBe(TUNING.wideFor);
    expect(wide.events.map((e) => e.type)).toEqual(expect.arrayContaining(['break', 'wide']));
    expect(stepMortyball(wide, {}, DT).paddle.w).toBe(TUNING.paddle.wide);
  });

  it('loses a life past the cruiser, and the game on the last', () => {
    let g = { ...newMortyball(), ball: { x: 0.1, y: FIELD.h + 0.02, vx: 0, vy: 0.8, held: false, heldT: 0 }, paddle: { x: 0.8, w: TUNING.paddle.w, dir: 1 } };
    g = stepMortyball(g, {}, DT);
    expect(g.lives).toBe(TUNING.lives - 1);
    expect(g.ball.held).toBe(true);
    expect(g.events).toEqual([{ type: 'lose' }]);
    const last = stepMortyball({ ...g, lives: 1, ball: { x: 0.1, y: FIELD.h + 0.02, vx: 0, vy: 0.8, held: false, heldT: 0 } }, {}, DT);
    expect(last.phase).toBe('lost');
    expect(stepMortyball(last, { launch: true }, DT)).toMatchObject({ phase: 'lost', events: [] });
  });

  it('brings the next wave when one is cleared, with its bonus', () => {
    const b = { id: 'z', kind: 'grom', hp: 1, x: 0.4, y: 0.4, w: 0.12, h: 0.05 };
    const g = stepMortyball({ ...newMortyball(), bricks: [b], ball: { x: 0.46, y: 0.476, vx: 0, vy: -0.72, held: false, heldT: 0 } }, {}, DT);
    expect(g.wave).toBe(2);
    expect(g.score).toBe(TUNING.points.grom + TUNING.wave);
    expect(g.bricks.length).toBe(WAVES[1].join('').replace(/\./g, '').length);
    expect(g.ball.held).toBe(true);
  });

  it('is won by a player who keeps under the head, and lost by one who doesn’t', () => {
    const play = run(5, tracker);
    expect(play.g.phase).toBe('won');
    expect(play.g.score).toBeGreaterThanOrEqual(TUNING.target);
    expect(play.events.filter((e) => e.type === 'won')).toHaveLength(1);
    const idle = run(5, sleeper);
    expect(idle.g.phase).toBe('lost');
    expect(idle.g.score).toBeLessThan(TUNING.target);
  });

  it('never lets the head out through a wall or the top, and never flat', () => {
    let g = newMortyball({ seed: 11 });
    for (let i = 0; i < 60 * 60 && g.phase === 'play'; i++) {
      g = stepMortyball(g, tracker(g, i), DT);
      const { x, y, vx, vy, held } = g.ball;
      expect(x).toBeGreaterThanOrEqual(TUNING.ball.r - 1e-9);
      expect(x).toBeLessThanOrEqual(FIELD.w - TUNING.ball.r + 1e-9);
      expect(y).toBeGreaterThanOrEqual(TUNING.ball.r - 1e-9);
      if (!held) expect(Math.abs(vy) / Math.hypot(vx, vy)).toBeGreaterThanOrEqual(Math.cos(TUNING.maxAngle) - 1e-9);
    }
  });

  it('redraws React only when the score, the lives, the wave or the phase change', () => {
    const g = newMortyball();
    expect(drawn(stepMortyball(g, { move: 1 }, DT))).toBe(drawn(g));
    expect(drawn({ ...g, score: 100 })).not.toBe(drawn(g));
  });
});
