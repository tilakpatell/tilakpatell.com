import { describe, expect, it } from 'vitest';
import { seeded } from '../../../lib/seeded';
import { SKID, createSkidSparks, skidCount } from './skidSparks';

const SIZE = 0.15;
const skid = { at: [10, -2, 4], dir: [1, 0, 0], speed: 8, size: SIZE };

describe('the sparks off a skid', () => {
  it('throws more the faster the ship goes, none standing still in no time', () => {
    expect(skidCount(12, 1 / 60)).toBeGreaterThan(skidCount(2, 1 / 60));
    expect(skidCount(2, 1 / 60)).toBeGreaterThanOrEqual(1);
    expect(skidCount(12, 0)).toBe(0);
    expect(skidCount(12, 1 / 60, 0)).toBe(0);
    expect(skidCount(100, 1)).toBe(skidCount(50, 1)); // (no more than a crash's)
  });

  it('throws them from the point of contact, the way the ship goes and up, no faster than it', () => {
    const s = createSkidSparks(32, { rand: seeded(3) });
    s.emit({ ...skid, count: 32 });
    s.step(1 / 240);
    for (let i = 0; i < 32; i++) {
      const head = [...s.positions.subarray(i * 6, i * 6 + 3)];
      expect(Math.hypot(head[0] - 10, head[1] + 2, head[2] - 4)).toBeLessThan(0.1); // (still at the contact)
      expect(head[0]).toBeGreaterThan(10); // (thrown forward)
      expect(head[1]).toBeGreaterThan(-2); // (and up, off the deck)
      expect((head[0] - 10) * 240).toBeLessThanOrEqual(skid.speed * SKID.carry[1] + 1e-3);
    }
    expect(s.live()).toBe(32);
  });

  it('are sized by the ship: none strays more than a few of its lengths, and each is gone inside its life', () => {
    const s = createSkidSparks(64, { rand: seeded(5) });
    s.emit({ ...skid, count: 64 });
    let far = 0;
    for (let t = 0; t < SKID.life[1] + 0.05; t += 1 / 60) {
      const live = s.step(1 / 60);
      for (let i = 0; i < 64; i++) {
        if (s.colours[i * 6] <= 0) continue;
        far = Math.max(far, Math.hypot(s.positions[i * 6] - 10, s.positions[i * 6 + 2] - 4));
        expect(s.positions[i * 6 + 1]).toBeGreaterThanOrEqual(-2 - 1e-6); // (never under the deck)
      }
      if (t > SKID.life[1]) expect(live).toBe(0);
    }
    expect(far).toBeGreaterThan(SIZE * 2);
    expect(far).toBeLessThan(skid.speed * SKID.carry[1] * SKID.life[1] + SIZE * SKID.fan[1]);
    expect([...s.colours].every((c) => c === 0)).toBe(true); // (dark once spent)
  });

  it('cools from white hot to a red ember, its tail dimmer than its head', () => {
    const s = createSkidSparks(1, { rand: () => 0.5 });
    s.emit({ ...skid, count: 1 });
    s.step(1 / 120);
    const hot = [...s.colours.subarray(0, 6)];
    expect(hot[0]).toBeGreaterThan(1); // (bright enough to bloom)
    expect(hot[3]).toBeCloseTo(hot[0] * SKID.tail, 6);
    for (let i = 0; i < 20; i++) s.step(1 / 120);
    const cool = [...s.colours.subarray(0, 3)];
    expect(cool[0]).toBeLessThan(hot[0]);
    expect(cool[2] / cool[0]).toBeLessThan(hot[2] / hot[0]); // (redder)
  });

  it('goes on with the bay as it moves, and reuses the oldest once the pool is full', () => {
    const s = createSkidSparks(4, { rand: seeded(1) });
    s.emit({ ...skid, count: 4 });
    s.step(1 / 240);
    const was = s.positions[0];
    s.shift([3, 0, 0]);
    s.step(0);
    expect(s.positions[0]).toBeCloseTo(was + 3, 6);
    s.emit({ ...skid, at: [50, -2, 4], count: 6 }); // (six into four: all of them the new ones)
    s.step(1 / 240);
    for (let i = 0; i < 4; i++) expect(s.positions[i * 6]).toBeGreaterThan(49);
    s.clear();
    expect(s.step(1 / 60)).toBe(0);
  });
});
