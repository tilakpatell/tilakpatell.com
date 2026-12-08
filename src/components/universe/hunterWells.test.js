// The hunters near a black hole (wellFall.js through hunterRules.js's `wells`):
// a pack fought at the edge of the Maw's point of no return loses ships to it.
import { describe, expect, it } from 'vitest';
import { createHunt } from './hunterRules';
import { MAW } from './maw';
import { pullFrom } from './wellFall';

const seeded = (seed = 7) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const DT = 1 / 60;
const [cx, cy, cz] = MAW.at;

describe('hunters by a black hole', () => {
  it('are carried in, and past its point of no return fall and are gone, said so, no longer targets', () => {
    const hunt = createHunt({ rand: seeded(3), wells: pullFrom() });
    // (you, held just outside its point of no return; the pack about you)
    const ship = { x: cx + MAW.capture + 25, y: cy, z: cz, heading: Math.PI / 2, pitch: 0, speed: 0, vy: 0 };
    hunt.pack('empire', ship, { size: 4, ace: false });
    const n0 = hunt.live.length;
    const said = [];
    let fell = 0;
    for (let t = 0; t < 40; t += DT) {
      for (const e of hunt.update(DT, ship)) if (e.type === 'swallowed') said.push(e);
      for (const h of hunt.live) if (h.falling) {
        fell = Math.max(fell, 1);
        expect(hunt.targets.some((x) => x === h.target)).toBe(false);
      }
    }
    expect(fell).toBe(1);
    expect(said.length).toBeGreaterThan(0);
    expect(said[0]).toMatchObject({ faction: 'empire' });
    expect(hunt.live.length).toBe(n0 - said.length);
  });

  it('flies as ever where no black hole is near', () => {
    const a = createHunt({ rand: seeded(5), wells: pullFrom() });
    const b = createHunt({ rand: seeded(5) });
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 0, vy: 0 };
    a.pack('empire', ship, { size: 3, ace: false });
    b.pack('empire', ship, { size: 3, ace: false });
    for (let t = 0; t < 5; t += DT) {
      a.update(DT, ship);
      b.update(DT, ship);
    }
    expect(a.live.map((h) => [h.pos.x, h.pos.y, h.pos.z])).toEqual(b.live.map((h) => [h.pos.x, h.pos.y, h.pos.z]));
  });
});
