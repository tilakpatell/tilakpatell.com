import { describe, expect, it } from 'vitest';
import { HULLS } from '../../data/hulls';
import { partsOf } from '../combat/shipParts';
import { createBattery, layoutFor } from './batteries';
import { BOW_CONE, GAP_MIN, SCREEN_LENGTH, SCREEN_OUT, bearingOf, beamOf, boxesOf, gapOf, heightOf, layLine, roleOf } from './line';

// the capitals and escorts with a parts row (what a side can be made of)
const KINDS = Object.keys(HULLS).filter((k) => HULLS[k].metres >= 100 && partsOf(k)?.parts?.some((p) => p.kind === 'body'));
const TOWARDS = [
  [0, 0, -1],
  [1, 0, 0],
  [0.6, 0, 0.8],
  [-0.48, 0.6, -0.64],
  [0, 1, 0],
];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// two laid hulls clear by GAP at least, side to side or end to end in the line's own plane
function clear(laid) {
  const boxes = boxesOf(laid);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const gap = gapOf(laid[i].metres, laid[j].metres);
      const apart = [0, 1].some((k) => Math.abs(a.mid[k] - b.mid[k]) - a.half[k] - b.half[k] >= gap - 1e-6) || Math.abs(a.mid[2] - b.mid[2]) - a.half[2] - b.half[2] >= -1e-6;
      if (!apart) return `${laid[i].id} and ${laid[j].id} foul`;
    }
  }
  return null;
}

describe('a ship’s size in a line, from its own parts row and its metres', () => {
  it('beam and height are its body’s box times its length', () => {
    const body = partsOf('destroyer').parts.find((p) => p.kind === 'body').box;
    expect(beamOf('destroyer')).toBeCloseTo((body[3] - body[0]) * 1600, 6);
    expect(heightOf('destroyer')).toBeCloseTo((body[4] - body[1]) * 1600, 6);
  });

  it('a kind with no row is refused, never guessed', () => {
    expect(() => beamOf('fedcruiser')).toThrow(/parts row/);
    expect(() => heightOf('nonsense')).toThrow();
  });

  it('every capital kind with a row has a beam and a height under its length', () => {
    for (const k of KINDS) {
      expect(beamOf(k), k).toBeGreaterThan(0);
      expect(beamOf(k), k).toBeLessThan(HULLS[k].metres);
      expect(heightOf(k), k).toBeGreaterThan(0);
    }
  });
});

describe('a ship’s use in a line comes from its guns', () => {
  it('guns along its sides bear on the beam: broadside', () => {
    const b = bearingOf('venator', layoutFor(1137));
    expect(b.bearing).toBe('beam');
    expect(Math.abs(b.angle - Math.PI / 2)).toBeLessThanOrEqual(BOW_CONE);
    expect(b.weight).toBeGreaterThan(0);
    expect(b.weight).toBeLessThanOrEqual(1);
  });

  it('heavy guns crossing ahead bear on the bow', () => {
    const guns = [-1, 1].flatMap((s) => [0, 1, 2].map((i) => createBattery({ id: `h${s}${i}`, kind: 'heavy', at: [s * 50, 20, i * 40], facing: s * 0.3, arc: { yaw: 0.6, up: 1, down: 0.2 } })));
    const b = bearingOf('destroyer', guns);
    expect(b.bearing).toBe('bow');
    expect(b.angle).toBeLessThanOrEqual(BOW_CONE);
    expect(b.weight).toBe(1);
  });

  it('bare mounts (gunsOf’s, one long, bow −z) bear to their own side', () => {
    const mounts = [[0.2, 0.05, 0.1], [0.2, 0.05, -0.1], [-0.2, 0.05, 0.1], [-0.2, 0.05, -0.1]];
    expect(bearingOf('venator', mounts).bearing).toBe('beam');
  });

  it('no guns handed in: the length’s own layout', () => {
    expect(bearingOf('venator', null)).toEqual(bearingOf('venator', layoutFor(HULLS.venator.metres)));
  });

  it('a hull under SCREEN_LENGTH is a screen; a hull with a hangar is a carrier as well', () => {
    const small = KINDS.find((k) => HULLS[k].metres < SCREEN_LENGTH);
    expect(roleOf(small, null).role).toBe('screen');
    expect(roleOf('destroyer', null).carrier).toBe(true);
    expect(['bow', 'beam']).toContain(roleOf('destroyer', null).role);
  });
});

describe('layLine: a side laid by true lengths and widths', () => {
  const side = (kinds) => ({ ships: kinds.map((kind) => ({ kind, metres: HULLS[kind].metres })), fighters: [] });
  const at = [1000, 200, -500];

  it('the guide is the largest capital, at `at`', () => {
    const laid = layLine(side(['acclamator', 'lucrehulk', 'munificent']), { at, toward: [0, 0, -1], range: 6000, seed: 'a' });
    const guide = laid.find((s) => s.guide);
    expect(guide.kind).toBe('lucrehulk');
    expect(guide.station).toEqual(at);
  });

  it('our side’s guide is the flown ship, first in the list, and she is never moved', () => {
    const laid = layLine(side(['acclamator', 'lucrehulk']), { at, toward: [1, 0, 0], range: 6000, seed: 'b', guide: 'flown' });
    expect(laid[0].guide).toBe(true);
    expect(laid[0].kind).toBe('acclamator');
    expect(laid[0].station).toEqual(at);
  });

  it('a bow-bearing ship points at the enemy; a beam-bearing one lies across its bearing', () => {
    const fore = [-1, 1].flatMap((s) => [0, 1].map((i) => createBattery({ id: `f${s}${i}`, at: [s * 50, 0, i * 40], facing: s * 0.2, arc: { yaw: 0.5, up: 1, down: 0.2 } })));
    const laid = layLine({ ships: [{ kind: 'venator', metres: 1137 }, { kind: 'destroyer', metres: 1600, guns: fore }] }, { at, toward: [1, 0, 0], range: 6000, seed: 'c' });
    const bow = laid.find((s) => s.kind === 'destroyer');
    const beam = laid.find((s) => s.kind === 'venator');
    expect(bow.role).toBe('bow');
    expect(dot(bow.heading, [1, 0, 0])).toBeCloseTo(1, 9);
    expect(beam.role).toBe('beam');
    expect(Math.abs(dot(beam.heading, [1, 0, 0]))).toBeLessThan(1e-9);
  });

  it('screens stand out toward the enemy', () => {
    const laid = layLine(side(['destroyer', 'corvette', 'lightcruiser', 'nebulon']), { at, toward: [0, 0, -1], range: 6000, seed: 'd' });
    const guide = laid.find((s) => s.guide);
    const screens = laid.filter((s) => s.role === 'screen');
    expect(screens.length).toBe(3);
    const ahead = screens.filter((s) => dot(sub(s.station, guide.station), [0, 0, -1]) >= SCREEN_OUT * 6000 * 0.99);
    expect(ahead.length).toBeGreaterThanOrEqual(1);
  });

  it('the same seed lays the same line; the line holds no map unit, only metres', () => {
    const a = layLine(side(['destroyer', 'interdictor', 'acclamator', 'corvette']), { at, toward: [0.6, 0, 0.8], range: 6000, seed: 'hoth' });
    const b = layLine(side(['destroyer', 'interdictor', 'acclamator', 'corvette']), { at, toward: [0.6, 0, 0.8], range: 6000, seed: 'hoth' });
    expect(a).toEqual(b);
    for (const s of a) expect(s.metres).toBe(HULLS[s.kind].metres);
  });

  it('GAP is the larger of 300 m and a quarter of the larger hull', () => {
    expect(gapOf(100, 200)).toBe(GAP_MIN);
    expect(gapOf(3170, 600)).toBe(3170 / 4);
  });

  it('no two laid hulls foul, for every pair of kinds, at every heading', () => {
    for (const a of KINDS) {
      for (const b of KINDS) {
        for (const toward of TOWARDS) {
          const laid = layLine(side([a, b, b]), { at, toward, range: 6000, seed: `${a}-${b}` });
          expect(clear(laid), `${a}, ${b}, ${b} toward ${toward}`).toBeNull();
        }
      }
    }
  });

  it('a whole side of mixed kinds lays clear too', () => {
    for (const toward of TOWARDS) {
      const laid = layLine(side(['lucrehulk', 'providence', 'munificent', 'munificent', 'venator', 'acclamator', 'corvette', 'hammerhead', 'nebulon']), { at, toward, range: 8000, seed: 'mixed' });
      expect(clear(laid)).toBeNull();
      expect(laid.length).toBe(9);
    }
  });
});
