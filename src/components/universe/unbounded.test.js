import { describe, expect, it } from 'vitest';
import { OPEN_SPACE, SOLIDS, spawn, step } from './ship';
import { sectorById } from './layout';
import { parseSectorKey, sectorAt, sectorCentre, sectorKey } from '../../lib/space/address.js';
import { UNIVERSE, fullSector } from '../expanse/shared/gen';
import { U } from '../../lib/space/milkyway';
import { galaxyIn } from '../../lib/space/galaxies';
import { CELL, galaxiesNear } from '../../lib/space/galaxyLattice';

// The owner, 2026-12-15: "The main universe, make sure it's vaster and infinite obviously." The home system stands
// in the real Milky Way (layout.js, milkyway.js), and the map past it is unbounded: a ship flies on past the galaxy's
// edge, to where other galaxies are, and the generated sectors go on in every direction with no wall, no wrap and no
// repeat. (Astra's own generator, which is to replace the site's, draws its field stars inside each catalogued
// galaxy only: what lies between and past them is the hand-off's question, docs/superpowers/left/real-galaxy/.)
const ANDROMEDA = 765_000 * U; // 765 kpc, M31's distance, in map units (1.5e13)
const FAR = [ANDROMEDA, 1e15, -1e15]; // and further, every way

describe('the main universe is unbounded', () => {
  it('flies on past the Milky Way’s edge, any way, with nothing turning the ship back and nothing above or below', () => {
    expect(OPEN_SPACE.expanse).toBe(true);
    expect(OPEN_SPACE.roof).toBeNull();
    for (const x of FAR) {
      for (const [dx, dz, dy] of [[x, 0, 0], [0, x, 0], [x * 0.6, -x * 0.8, x * 0.3]]) {
        const heading = Math.atan2(-dx, -dz); // (the nose's way: ship.js's forward is -sin, -cos)
        let s = { ...spawn(null), x: dx, y: dy, z: dz, heading, speed: 300 };
        const r0 = Math.hypot(s.x, s.z);
        const events = [];
        for (let t = 0; t < 3; t += 1 / 60) {
          const r = step(s, { throttle: 1 }, 1 / 60, SOLIDS, OPEN_SPACE);
          s = r.ship;
          events.push(...r.events);
        }
        expect(events.filter((e) => e.type === 'edge'), `${dx},${dz}`).toHaveLength(0);
        expect(Math.hypot(s.x, s.z), `${dx},${dz}`).toBeGreaterThan(r0); // still going out
        expect(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z)).toBe(true);
      }
    }
  });

  it('keys a sector wherever the ship is, as an Expanse sector with no edge', () => {
    for (const x of FAR) {
      const at = sectorAt(x, 0, -x);
      expect(at.every(Number.isSafeInteger)).toBe(true);
      const key = sectorKey(...at);
      expect(parseSectorKey(key)).toEqual(at);
      expect(sectorById(key)).toMatchObject({ id: key, edge: Infinity, expanse: true });
    }
  });

  it('makes a different sector at every key, near and far, with no wrap at 2³² and no mirror', () => {
    const digest = (sx, sz) => {
      const s = fullSector(UNIVERSE, sx, 0, sz, { things: false, lattice: false });
      const c = sectorCentre(sx, 0, sz);
      // (each system's name and where it lies in its own sector: the same layout twice would be a repeat)
      return JSON.stringify(s.systems.slice(0, 6).map((y) => [y.name, ...y.at.map((v, i) => Math.round(v - c[i]))]));
    };
    const keys = [[3, 4], [3 + 2 ** 32, 4], [3, 4 + 2 ** 32], [-3, -4], [4, 3], [2 ** 31, 0], [-(2 ** 31), 0], [sectorAt(ANDROMEDA, 0, 0)[0], 0], [1e9, -1e9]];
    const seen = new Map();
    for (const [sx, sz] of keys) {
      const d = digest(sx, sz);
      expect(seen.has(d), `${sx},${sz} repeats ${seen.get(d)}`).toBe(false);
      seen.set(d, `${sx},${sz}`);
      expect(JSON.parse(d).length, `${sx},${sz}`).toBeGreaterThan(0); // and there is something there
    }
  });

  it('finds galaxies at the real spacing far past Astra’s catalogue, any way (lib/space/galaxyLattice.js)', () => {
    for (const far of [1e11, 1e12, -1e12]) {
      for (const at of [[far, 0, 0], [0, 0, far], [far * 0.6, -far * 0.8, far * 0.3]]) {
        const near = galaxiesNear(at, 1.5 * CELL);
        expect(near.length, String(at)).toBeGreaterThan(0);
        expect(near.every((g) => g.generated && g.id.startsWith('g1.'))).toBe(true);
      }
    }
  });

  it('draws a different galaxy in the sky’s cells 2³² apart (lib/space/galaxies.js: its hash wrapped at 32 bits)', () => {
    let held = 0;
    for (let c = 0; c < 400 && held < 12; c++) {
      const a = galaxyIn(c, 1, 2);
      const b = galaxyIn(c + 2 ** 32, 1, 2);
      const m = galaxyIn(c - 2 ** 32, 1, 2);
      if (!a) continue;
      held++;
      for (const o of [b, m]) if (o) expect(o.seed).not.toBe(a.seed); // (its own numbers: names are few, and repeat)
    }
    expect(held).toBe(12);
  });
});
