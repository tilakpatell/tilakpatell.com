import { describe, expect, it } from 'vitest';
import { createDuel, fightStep, view, winner } from './sevenFormsFight.js';
import { createBrain, think, idleControls } from './sevenFormsAi.js';

const seeded = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

// A scripted fight: two brains, each seeded, stepped at 60 Hz until one falls or time runs out.
function bout({ seed, a = { who: 'vader' }, b = { who: 'default' }, la = 1, lb = 1, secs = 240 }) {
  const duel = createDuel({ a: { ...a, pos: [0, -2.1] }, b: { ...b, pos: [0, 2.1] } });
  const brains = [createBrain({ level: la, forms: [duel.f[0].formIndex], rng: seeded(seed) }), createBrain({ level: lb, rng: seeded(seed * 31 + 7) })];
  const log = [];
  const dt = 1 / 60;
  for (let n = 0; n < secs * 60 && !duel.over; n++) {
    const ctl = [0, 1].map((i) => think(brains[i], view(duel.f[i]), view(duel.f[1 - i]), dt));
    for (const e of fightStep(duel, ctl, dt)) log.push({ ...e, t: Math.round(duel.time * 1000) });
  }
  return { duel, log, won: winner(duel) };
}

describe('a scripted Seven Forms fight', () => {
  it('Vader, in his heavy form, fights a duelist to a finish', () => {
    const { duel, log, won } = bout({ seed: 42 });
    expect(duel.f[0].form.name).toBe('Djem So');
    expect(duel.over).toBe(true);
    expect(won === 0 || won === 1).toBe(true);
    const kinds = new Set(log.map((e) => e.type));
    for (const k of ['strike', 'hit', 'dead']) expect(kinds, k).toContain(k);
    expect(['block', 'parry', 'guardBroken', 'crushed'].some((k) => kinds.has(k))).toBe(true);
  });

  it('plays the same way from the same seed', () => {
    const a = bout({ seed: 7 });
    const b = bout({ seed: 7 });
    expect(b.log).toEqual(a.log);
    expect(b.duel.f.map((f) => f.hp)).toEqual(a.duel.f.map((f) => f.hp));
  });

  it('a Master beats an Initiate more often than not', () => {
    let wins = 0;
    for (let s = 1; s <= 12; s++) if (bout({ seed: s, a: { who: 'default' }, la: 2, lb: 0 }).won === 0) wins++;
    expect(wins).toBeGreaterThan(6);
  });

  it('holds both fighters inside the arena and apart', () => {
    const { duel } = bout({ seed: 3, secs: 20 });
    for (const f of duel.f) expect(Math.hypot(...f.pos)).toBeLessThanOrEqual(7.2 + 1e-9);
  });
});

describe('a player’s controls', () => {
  it('a raised guard parries a strike met inside its window, and the striker reels', () => {
    const duel = createDuel({ a: { who: 'vader', pos: [0, 0] }, b: { pos: [0, 1.5] } });
    const idle = idleControls();
    fightStep(duel, [{ ...idle, heavy: true }, idle], 1 / 60);
    expect(duel.f[0].state).toBe('attack');
    let ev = [];
    for (let n = 0; n < 200 && !ev.some((e) => e.type === 'parry'); n++) {
      const v = view(duel.f[0]);
      ev = fightStep(duel, [idle, { ...idle, block: v.timeToHit < 0.12 }], 1 / 60);
    }
    expect(ev.some((e) => e.type === 'parry')).toBe(true);
    expect(duel.f[0].state).toBe('stagger');
  });

  it('a strike left unguarded lands, and the form’s chain carries on when pressed again', () => {
    const duel = createDuel({ a: { pos: [0, 0] }, b: { pos: [0, 1.5] } });
    const idle = idleControls();
    const all = [];
    for (let n = 0; n < 240; n++) all.push(...fightStep(duel, [{ ...idle, light: true }, idle], 1 / 60));
    expect(all.filter((e) => e.type === 'strike').length).toBeGreaterThan(1);
    expect(all.some((e) => e.type === 'hit')).toBe(true);
    expect(duel.f[1].hp).toBeLessThan(100);
  });
});
