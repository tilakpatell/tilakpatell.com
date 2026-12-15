import { describe, expect, it } from 'vitest';
import { LEVELS, RANGES, createBrain, think } from './sevenFormsAi.js';

const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const body = (o = {}) => ({ pos: [0, 0], time: 0, state: 'idle', hp: 100, stamina: 100, posture: 100, formIndex: 0, ...o });

describe('the duel game’s opponent', () => {
  it('has the game’s three levels, each sharper than the last', () => {
    expect(LEVELS.map((l) => l.name)).toEqual(['Initiate', 'Knight', 'Master']);
    for (let i = 1; i < 3; i++) {
      expect(LEVELS[i].react).toBeLessThan(LEVELS[i - 1].react);
      expect(LEVELS[i].parry).toBeGreaterThan(LEVELS[i - 1].parry);
    }
  });

  it('closes on a far foe, running past its run range', () => {
    const b = createBrain({ rng: seeded() });
    const c = think(b, body(), body({ pos: [0, 8] }), 1 / 60);
    expect(c.wz).toBeGreaterThan(0.5);
    expect(c.run).toBe(true);
  });

  it('does nothing against the dead', () => {
    const c = think(createBrain({ rng: seeded() }), body(), body({ pos: [0, 2], hp: 0 }), 0.1);
    expect([c.light, c.heavy, c.block, c.wx, c.wz]).toEqual([false, false, false, 0, 0]);
  });

  it('a Master meets a seen strike with its guard after its reaction time', () => {
    const b = createBrain({ level: 2, rng: () => 0.8 }); // past parry (0.46) and dodge (0.2): a block
    const me = body();
    const foe = body({ pos: [0, 2], attacking: true, lastAttackT: 1, state: 'attack', edgeT: 0.2, liveEnd: 1, timeToHit: 0.3 });
    expect(think(b, me, foe, 0.01).block).toBe(false);
    me.time = 0.2;
    expect(think(b, me, foe, 0.01).block).toBe(true);
  });

  it('stands off to get its breath when its stamina is spent', () => {
    const b = createBrain({ rng: seeded() });
    think(b, body({ stamina: 10 }), body({ pos: [0, 2.5] }), 0.01);
    expect(b.rest).toBe(true);
    const c = think(b, body({ stamina: 10 }), body({ pos: [0, 2.5] }), 0.01);
    expect(c.wz).toBeLessThan(0); // backs off to RANGES.rest
    expect(RANGES.rest).toBeGreaterThan(RANGES.base);
  });

  it('strikes when close and its cooldown runs out, the same way for the same seed', () => {
    const run = () => {
      const b = createBrain({ rng: seeded(11) });
      const out = [];
      for (let i = 0; i < 300; i++) {
        const c = think(b, body({ time: i / 60 }), body({ pos: [0, 2], time: i / 60 }), 1 / 60);
        if (c.light || c.heavy || c.special || c.push) out.push(i);
      }
      return out;
    };
    const a = run();
    expect(a.length).toBeGreaterThan(0);
    expect(run()).toEqual(a);
  });
});
