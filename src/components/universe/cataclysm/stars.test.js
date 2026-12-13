import { describe, expect, it } from 'vitest';
import { NOVA, SUPERNOVA, blastKick, blastOf, doomOf, frontAt, isSuper, starBoil } from './stars';
import { UNIVERSE, companionsOf, fullSector } from '../../expanse/shared/gen';

const G = { class: 'G', size: 160, color: '#fff4ea' };
const O = { class: 'O', size: 380, color: '#9bb0ff' };

describe('a star’s death', () => {
  it('takes the blue giants (O and B) as supernovas, every other star as a nova', () => {
    expect(isSuper(O)).toBe(true);
    expect(isSuper({ class: 'B', size: 300 })).toBe(true);
    for (const c of ['A', 'F', 'G', 'K', 'M', 'white dwarf', 'neutron']) expect(isSuper({ class: c, size: 150 })).toBe(false);
    expect(isSuper(null)).toBe(false);
  });

  it('gives a supernova a bigger, faster blast than a nova, in its star’s radii', () => {
    const n = blastOf(G, 3000);
    const s = blastOf(O, 3000);
    expect(n).toMatchObject({ super: false, vapour: 160 * NOVA.vapour, shatter: 160 * NOVA.shatter, speed: NOVA.speed, kick: NOVA.kick });
    expect(s).toMatchObject({ super: true, vapour: 380 * SUPERNOVA.vapour, shatter: 380 * SUPERNOVA.shatter, speed: SUPERNOVA.speed });
    expect(SUPERNOVA.vapour).toBeGreaterThan(NOVA.vapour);
    expect(SUPERNOVA.shatter).toBeGreaterThan(NOVA.shatter);
    expect(SUPERNOVA.kick).toBeGreaterThan(NOVA.kick);
    expect(SUPERNOVA.speed).toBeGreaterThan(NOVA.speed);
    // (the front runs past the system's reach, and past where it breaks worlds)
    expect(n.reach).toBeGreaterThanOrEqual(3000 * NOVA.reach);
    expect(s.reach).toBeGreaterThan(s.shatter);
  });

  it('runs the front out at its speed, from nothing, and stops it at its reach', () => {
    const b = blastOf(G, 2000);
    expect(frontAt(b, -1)).toBe(0);
    expect(frontAt(b, 0)).toBe(0);
    expect(frontAt(b, 1)).toBeCloseTo(NOVA.speed);
    expect(frontAt(b, 1e6)).toBe(b.reach);
    let was = 0;
    for (let a = 0; a < 20; a += 0.25) {
      const f = frontAt(b, a);
      expect(f).toBeGreaterThanOrEqual(was);
      was = f;
    }
  });

  it('boils a world inside the vapour line away, breaks one inside the shatter line and throws the rest', () => {
    const b = blastOf(G, 3000);
    expect(doomOf(b, 10)).toBe('vapour');
    expect(doomOf(b, b.vapour)).toBe('vapour');
    expect(doomOf(b, b.vapour + 1)).toBe('shatter');
    expect(doomOf(b, b.shatter)).toBe('shatter');
    expect(doomOf(b, b.shatter + 1)).toBe('fling');
    // (no nearer world fares better than a further one)
    const rank = { vapour: 2, shatter: 1, fling: 0 };
    for (let d = 0; d < 6000; d += 37) expect(rank[doomOf(b, d)]).toBeGreaterThanOrEqual(rank[doomOf(b, d + 37)]);
  });

  it('throws a world outward harder the nearer it is, and a small one harder than a big one', () => {
    const b = blastOf(G, 3000);
    const at = (d, r = 20) => blastKick(b, d, r);
    expect(at(b.shatter)).toBeCloseTo(NOVA.kick);
    expect(at(0)).toBeCloseTo(NOVA.kick); // (never more than at the shatter line)
    expect(at(b.shatter * 2)).toBeCloseTo(NOVA.kick / 2);
    expect(at(3000, 10)).toBeGreaterThan(at(3000, 40));
    for (let d = 0; d < 8000; d += 50) {
      expect(at(d)).toBeGreaterThan(0);
      expect(at(d)).toBeGreaterThanOrEqual(at(d + 50));
    }
  });

  it('takes the beam longer on a bigger star, within its bounds', () => {
    expect(starBoil({ size: 60 }, 8)).toBeCloseTo(8 * 1.2);
    expect(starBoil(G, 8)).toBeCloseTo((8 * 160) / 110);
    expect(starBoil(O, 8)).toBeCloseTo(8 * 2.5);
    expect(starBoil(O, 8)).toBeGreaterThan(starBoil(G, 8));
  });

  it('boils a binary’s companions away with its star: each goes round inside the vapour line', () => {
    // (so a gone star’s companions go with it, expanse/scene/near.js and discs.js, and swallow nothing, cosmos.js)
    let seen = 0;
    for (let sx = -2; sx <= 2; sx++)
      for (let sz = -2; sz <= 2; sz++)
        for (const s of fullSector(UNIVERSE, sx, 0, sz).systems) {
          const { vapour } = blastOf(s.star, s.reach);
          for (const c of companionsOf(s)) {
            seen++;
            expect(c.orbit + c.size).toBeLessThan(vapour);
          }
        }
    expect(seen).toBeGreaterThan(20);
  });
});
