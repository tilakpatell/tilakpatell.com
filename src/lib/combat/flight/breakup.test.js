import { describe, expect, it } from 'vitest';
import { BREAKUP, apart, blowEnergy, breakOf, breakables, shed, breakEnergy, breaks, createWreck, death, flownWithout, halves, hullMass, lose, pieceOf, pushOf, recoil, seeded } from './breakup.js';
import { MAP_METRE, mapLength } from '../../../data/hulls';
import { partsOf } from '../shipParts';

const wing = (id, s) => ({
  id, kind: 'wing',
  box: s > 0 ? [0.1, -0.02, -0.2, 0.5, 0.02, 0.1] : [-0.5, -0.02, -0.2, -0.1, 0.02, 0.1],
  break: { root: [0.1 * s, 0, -0.05], seam: [s, 0, 0], mass: 0.08, collider: { shape: 'cuboid', at: [0.3 * s, 0, -0.05], size: [0.4, 0.04, 0.3] } },
});
const engine = (id, s) => ({
  id, kind: 'engine',
  box: [0.08 * s - 0.03, -0.03, -0.5, 0.08 * s + 0.03, 0.03, -0.3],
  break: { root: [0.08 * s, 0, -0.4], seam: [0, 0, -1], mass: 0.05, collider: { shape: 'cuboid', at: [0.08 * s, 0, -0.4], size: [0.06, 0.06, 0.2] } },
});
const ROW = {
  parts: [
    { id: 'body', kind: 'body', box: [-0.1, -0.1, -0.5, 0.1, 0.1, 0.5] },
    wing('wing-port', 1), wing('wing-starboard', -1),
    engine('engine-port', 1), engine('engine-starboard', -1),
    { id: 'cockpit', kind: 'cockpit', box: [-0.05, 0.1, 0.1, 0.05, 0.15, 0.3] },
  ],
};
const part = (id) => ROW.parts.find((p) => p.id === id);
const ship = (over = {}) => ({ at: (l) => [l[0] * 10 + 100, l[1] * 10, l[2] * 10], way: (d) => d, vel: [0, 0, -5], spin: [0, 0, 0], metres: 10, mass: 50, ...over });
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));

describe('breakables and breakEnergy', () => {
  it('lists the four breakable parts in order, and none for no row', () => {
    expect(breakables(ROW).map((p) => p.id)).toEqual(['wing-port', 'wing-starboard', 'engine-port', 'engine-starboard']);
    expect(breakables(undefined)).toEqual([]);
  });
  it('rises with the mass share, never for a part that cannot break, and counts the least share', () => {
    expect(breakEnergy(part('wing-port'))).toBeGreaterThan(breakEnergy(part('engine-port')));
    expect(breakEnergy(part('cockpit'))).toBe(Infinity);
    expect(breakEnergy({ break: { mass: 0 } })).toBeCloseTo(BREAKUP.energy * Math.sqrt(BREAKUP.least), 9);
  });
});

describe('breaks and lose', () => {
  it('breaks at its energy or when out, once', () => {
    const w = createWreck();
    const p = part('wing-port');
    const e = breakEnergy(p);
    expect(breaks(w, p, { energy: e - 1 })).toBe(false);
    expect(breaks(w, p, { energy: e })).toBe(true);
    expect(breaks(w, p, { out: true })).toBe(true);
    expect(breaks(w, part('cockpit'), { out: true, energy: 1e9 })).toBe(false);
    expect(w.gone).toEqual([]);
    lose(w, p);
    lose(w, p);
    expect(w.gone).toEqual(['wing-port']);
    expect(breaks(w, p, { out: true, energy: 1e9 })).toBe(false);
  });
});

describe('pieceOf', () => {
  it('leaves where its collider is, with its share of the mass and the ship way', () => {
    const p = part('wing-port');
    const before = JSON.stringify(p);
    const s = ship();
    const piece = pieceOf(p, s, { rand: () => 0.5 });
    expect(piece.pos).toEqual(s.at(p.break.collider.at));
    expect(piece.mass).toBeCloseTo(50 * 0.08, 9);
    expect(piece.vel).toEqual([0, 0, -5]);
    expect(piece.collider).toEqual({ shape: 'cuboid', size: [4, 0.4, 3] });
    expect(JSON.stringify(p)).toBe(before);
    expect(s.vel).toEqual([0, 0, -5]);
    expect(pieceOf(part('cockpit'), s)).toBeNull();
  });
  it('is pushed out along its seam with no point struck, ½ m v² of its share of the blow, never past the most (m/s)', () => {
    const p = part('wing-port');
    const piece = pieceOf(p, ship(), { energy: 400 });
    expect(piece.vel[0]).toBeCloseTo(Math.sqrt((2 * BREAKUP.kinetic * 400) / (50 * 0.08)), 9);
    expect(pieceOf(p, ship(), { energy: 1e12 }).vel[0]).toBeCloseTo(BREAKUP.pushMost, 9);
    // in the map's units: m/s times the map's metre
    expect(pieceOf(p, ship({ perMetre: MAP_METRE }), { energy: 400 }).vel[0]).toBeCloseTo(piece.vel[0] * MAP_METRE, 9);
  });
  it('is pushed away from where the ship was hit, and less the further it was', () => {
    const p = part('wing-port');
    const near = pieceOf(p, ship(), { energy: 1e4, from: [0.3, 0, 0.2] });
    expect(near.vel[2] - -5).toBeLessThan(0); // struck ahead of it: thrown aft
    const far = pieceOf(p, ship(), { energy: 1e4, from: [-0.5, 0, -0.05] });
    expect(far.vel[0]).toBeGreaterThan(0); // struck to starboard: thrown to port
    expect(pushOf(1e4, 4, 0.8)).toBeLessThan(pushOf(1e4, 4, 0.1));
    expect(pushOf(0, 4)).toBe(0);
    expect(pushOf(1e4, 0)).toBe(0);
  });
  it('turns about an axis square to its seam, no faster than the tumble', () => {
    for (const r of [0, 0.25, 0.999]) {
      const piece = pieceOf(part('wing-port'), ship(), { rand: () => r });
      expect(len(piece.spin)).toBeLessThanOrEqual(BREAKUP.tumble + 1e-9);
      expect(dot(piece.spin, [1, 0, 0])).toBeCloseTo(0, 9);
    }
    const bell = pieceOf(part('engine-port'), ship(), { rand: () => 1 });
    expect(dot(bell.spin, [0, 0, -1])).toBeCloseTo(0, 9);
  });
  it('keeps the way of a spinning ship at that point', () => {
    const s = ship({ spin: [0, 1, 0] });
    const piece = pieceOf(part('wing-port'), s, { rand: () => 0.5 });
    const arm = [piece.pos[0] - 100, 0, 0];
    const crossZ = 0 * arm[1] - 1 * arm[0];
    expect(Math.sign(piece.vel[2] - s.vel[2])).toBe(Math.sign(crossZ));
  });
});

describe('momentum is kept', () => {
  it('the ship and the piece carry what the ship carried', () => {
    const s = ship();
    const piece = pieceOf(part('wing-port'), s, { energy: 400, rand: () => 0.3 });
    const r = recoil(piece, s);
    for (let k = 0; k < 3; k += 1) {
      const before = s.mass * s.vel[k];
      const after = piece.mass * piece.vel[k] + (s.mass - piece.mass) * (s.vel[k] + r[k]);
      expect(after).toBeCloseTo(before, 9);
    }
    expect(recoil({ ...piece, mass: 50 }, s)).toEqual([0, 0, 0]);
  });
  it('a TIE’s second wing still recoils: the body keeps its share, and momentum is kept through both', () => {
    const tie = partsOf('tie');
    const M = hullMass(7.24);
    let s = ship({ mass: M, vel: [0, 0, -40], spin: [0, 0.8, 0] });
    const p0 = s.mass * s.vel[2];
    const thrown = [];
    for (const id of ['wing-port', 'wing-starboard']) {
      const piece = pieceOf(tie.parts.find((p) => p.id === id), { ...s, mass: M }, { energy: blowEnergy(3), rand: () => 0.5 });
      expect(recoil(piece, s).some((v) => v !== 0), id).toBe(true);
      thrown.push(piece);
      s = apart(s, piece);
    }
    expect(s.mass / M).toBeGreaterThan(0.4);
    for (let k = 0; k < 3; k += 1) expect(s.mass * s.vel[k] + thrown.reduce((t, q) => t + q.mass * q.vel[k], 0)).toBeCloseTo(k === 2 ? p0 : 0, 6);
  });
});

describe('the numbers are true', () => {
  it('a hull weighs its length: an X-wing about the 10 t published, a TIE about a third of it', () => {
    expect(hullMass(13.4) / 1000).toBeCloseTo(10.8, 1);
    expect(hullMass(7.24)).toBeLessThan(hullMass(13.4) / 3);
    expect(blowEnergy(2)).toBe(2 * BREAKUP.joules);
  });
  it('a TIE’s wing leaves a dying TIE at a few of its lengths a second at most, not 23', () => {
    const tie = partsOf('tie');
    const wingPart = tie.parts.find((p) => p.id === 'wing-port');
    const v = pushOf(blowEnergy(10), hullMass(7.24) * wingPart.break.mass, 0.4);
    expect(v / 7.24).toBeLessThan(5);
    expect(v).toBeGreaterThan(1);
  });
  it('the same seed breaks the same way', () => {
    const a = seeded(42), b = seeded(42), c = seeded(43);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    expect(c()).not.toBe(xs[0]);
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
  });
});

describe('breakOf', () => {
  const tie = partsOf('tie');
  const tieShip = () => ({ at: (l) => l.map((v) => v * mapLength('tie')), way: (d) => d, vel: [0, 0, -1], spin: [0, 0.5, 0], metres: mapLength('tie'), perMetre: MAP_METRE, mass: hullMass(7.24) });
  it('a blow that just kills burns; one with energy to spare splits the hull into its halves', () => {
    expect(breakOf(tie, tieShip(), { hull: 10, blow: 10, seed: 1 }).how).toBe('burn');
    const split = breakOf(tie, tieShip(), { hull: 10, blow: 30, seed: 1 });
    expect(split.how).toBe('split');
    expect(split.pieces.map((p) => p.kind)).toEqual(['fore', 'aft']);
  });
  it('never more than 8 bodies, the same pieces from the same seed, momentum kept', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = tieShip();
      const a = breakOf(tie, s, { hull: 10, blow: 12, seed, from: [0.4, 0, 0] });
      expect(a.pieces.length).toBeGreaterThan(0);
      expect(a.pieces.length).toBeLessThanOrEqual(8);
      expect(JSON.stringify(breakOf(tie, tieShip(), { hull: 10, blow: 12, seed, from: [0.4, 0, 0] }))).toBe(JSON.stringify(a));
      for (let k = 0; k < 3; k += 1) expect(a.ship.mass * a.ship.vel[k] + a.pieces.reduce((t, q) => t + q.mass * q.vel[k], 0)).toBeCloseTo(s.mass * s.vel[k], 3);
    }
  });
});

describe('flownWithout', () => {
  const gone = (...ids) => ({ gone: ids });
  it('flies whole, and with less for each part gone', () => {
    expect(flownWithout(ROW, createWreck())).toEqual({ thrust: 1, turn: 1, roll: 1, pull: 0 });
    expect(flownWithout(ROW, gone('engine-port')).thrust).toBe(0.5);
    expect(flownWithout(ROW, gone('engine-port', 'engine-starboard')).thrust).toBe(0);
    expect(flownWithout({ parts: [ROW.parts[0]] }, createWreck()).thrust).toBe(1);
  });
  it('pulls toward the side that still has its wing', () => {
    const port = flownWithout(ROW, gone('wing-port'));
    expect(port.turn).toBe(BREAKUP.wingTurn);
    expect(port.roll).toBe(BREAKUP.wingRoll);
    expect(port.pull).toBeLessThan(0);
    expect(flownWithout(ROW, gone('wing-starboard')).pull).toBeCloseTo(-port.pull, 9);
    const both = flownWithout(ROW, gone('wing-port', 'wing-starboard'));
    expect(both.pull).toBe(0);
    expect(both.turn).toBe(BREAKUP.wingTurn);
  });
});

describe('death', () => {
  it('burns from a blow that just kills, splits with energy to spare', () => {
    expect(death(100, 100)).toBe('burn');
    expect(death(100, 100 * (1 + BREAKUP.split))).toBe('split');
    expect(death(NaN, 500)).toBe('burn');
  });
});

describe('halves', () => {
  it('cuts the body at its middle, and the masses add up', () => {
    const [fore, aft] = halves(ROW);
    expect(fore.box[2]).toBe(0);
    expect(aft.box[5]).toBe(0);
    expect([...aft.box.slice(0, 3), ...fore.box.slice(3)]).toEqual(ROW.parts[0].box);
    expect(fore.mass + aft.mass).toBeCloseTo(1, 9);
    const [f2, a2] = halves(ROW, { gone: ['wing-port'] });
    expect(f2.mass + a2.mass).toBeCloseTo(1 - 0.08, 9);
    expect(aft.mass - fore.mass).toBeCloseTo(0.08 * 2 + 0.05 * 2, 9);
  });
});

describe('shed', () => {
  it('throws every breakable part on a split, at least one on a burn, never more than the most', () => {
    expect(shed(ROW, { death: 'split' }).map((p) => p.id)).toEqual(['wing-port', 'wing-starboard', 'engine-port', 'engine-starboard']);
    expect(shed(ROW, { death: 'split', most: 2 })).toHaveLength(2);
    expect(shed(ROW, { death: 'burn', rand: () => 0.9 })).toHaveLength(1);
    expect(shed(ROW, { death: 'burn', rand: () => 0.1 })).toHaveLength(4);
    expect(shed({ parts: [ROW.parts[0]] }, { death: 'split' })).toEqual([]);
    expect(shed(undefined)).toEqual([]);
  });
});
