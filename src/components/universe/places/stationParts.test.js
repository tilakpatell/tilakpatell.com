import { describe, expect, it } from 'vitest';
import { createHull } from '../../../lib/three/hull/build';
import { PART } from './stationKitSizes';
import { approach, cargoRack, flood, habBlock, mast, navLight, truss } from './stationParts';

// (a part built in a frame of `s` metres a unit: its box in metres)
const sized = (s, fn) => {
  const h = createHull({ dry: true, seed: 'part' });
  h.metric = true;
  h.at([0, 0, 0], null, fn, s);
  return [0, 1, 2].map((i) => h.bounds.max[i] - h.bounds.min[i]);
};
const SCALES = [9.27, 18, 33.04]; // (a plan unit's metres from the least to the most a station was drawn at)

describe('a station’s parts are true: the same metres whatever the frame they are built in', () => {
  it('is the old part, in a hull laid in units of its own (the lattice’s things, the wrecks)', () => {
    const h = createHull({ dry: true, seed: 'part' });
    navLight(h);
    expect(h.bounds.max[0] - h.bounds.min[0]).toBeCloseTo(0.35 * 1.6, 9);
  });

  it('a running light is its part’s box', () => {
    for (const s of SCALES) {
      const [x, y, z] = sized(s, (h) => navLight(h));
      expect(x).toBeCloseTo(PART.navLight.box[0], 6);
      expect(z).toBeCloseTo(PART.navLight.box[2], 6);
      expect(y).toBeLessThan(0.8);
    }
  });

  it('a floodlight’s head and a mast’s strobe are true, whatever the post’s or the mast’s height', () => {
    for (const s of SCALES) {
      const [x] = sized(s, (h) => flood(h, 1, [0, 1, 0]));
      expect(x).toBeLessThanOrEqual(PART.flood.box[0] + 1e-6);
      const [mx, my] = sized(s, (h) => mast(h, 1, { r: 0.0001 }));
      expect(mx).toBeLessThanOrEqual(PART.strobe.box[0] + 1e-6);
      expect(my - s).toBeLessThan(PART.strobe.box[1] * 2);
    }
  });

  it('an approach boom’s lamps are true and come every 10 m, however long the boom', () => {
    for (const s of SCALES) {
      const h = createHull({ seed: 'boom' });
      h.metric = true;
      h.at([0, 0, 0], null, (q) => approach(q, 2, 10), s);
      const blink = h.done().slots.blink;
      const lamps = blink.position.length / 9 / 12; // (a box without chamfers at this size is 12 triangles)
      expect(Math.round(lamps / 2)).toBe(Math.round((10 * s) / 10));
      const ys = [];
      for (let i = 1; i < blink.position.length; i += 3) ys.push(blink.position[i]);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(PART.navLight.box[1] + 1e-6);
    }
  });

  it('a rack holds true containers, more of them in more room, never bigger ones', () => {
    const one = sized(3, (h) => cargoRack(h, [1, 1, 1]));
    const big = sized(6, (h) => cargoRack(h, [1, 1, 1]));
    expect(one[2]).toBeGreaterThanOrEqual(PART.container.box[2]);
    expect(big[2]).toBeGreaterThan(one[2]); // (more containers in the room the plan gave it)
    const h = createHull({ seed: 'rack' });
    h.metric = true;
    h.at([0, 0, 0], null, (q) => cargoRack(q, [1, 1, 1]), 18);
    const worn = h.done().slots.worn.position.length / 9;
    expect(worn).toBeGreaterThan(12 * 12); // (twelve containers at the least, a box each)
  });

  it('a truss’s chords are its part’s section, whatever the truss’s depth', () => {
    for (const s of SCALES) {
      const [, y] = sized(s, (h) => truss(h, 10, 1));
      expect(y - 2 * s).toBeCloseTo(PART.truss.box[1], 6);
    }
  });

  it('a hab’s plates are hull sections lifted under a quarter metre, its chamfer no wider than the widest', () => {
    for (const s of SCALES) {
      const [x] = sized(s, (h) => habBlock(h, [20, 10, 16]));
      expect(x - 20 * s).toBeLessThan(2 * (PART.section.lift[1] + PART.section.thick) + 1e-6);
    }
  });
});
