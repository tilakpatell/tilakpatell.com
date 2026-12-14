import { describe, expect, it } from 'vitest';
import {
  AU_PC,
  EARTH_ORBIT,
  EARTH_R,
  IN_SYSTEM_JUMP,
  JUMP,
  PC_LY,
  SECTOR_PC,
  SUNS,
  U,
  auOf,
  bodyRadius,
  earthRadiiOf,
  holeShadow,
  isDisc,
  jumpSeconds,
  mapOf,
  moonOrbitOf,
  orbitOf,
  pcOf,
  plateOf,
  spanOf,
  starRadius,
} from './milkyway';
import { SECTOR } from './address';

const len = (v) => Math.hypot(...v);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe('the frame', () => {
  it('puts the Galactic centre along +X, the south Galactic pole along +Y and longitude 90° along +Z', () => {
    // (the IAU's J2000 directions of the centre and the north pole, and Cygnus's way at l = 90°, b = 0°)
    const centre = plateOf(266.40499, -28.93617, 1);
    const north = plateOf(192.85948, 27.12825, 1);
    const l90 = plateOf(318.00438, 48.32964, 1);
    expect(centre[0]).toBeCloseTo(1, 6);
    expect(north[1]).toBeCloseTo(-1, 6);
    expect(l90[2]).toBeCloseTo(1, 6);
  });

  it('turns without stretching: a distance is kept, and so is the angle between two stars', () => {
    const a = plateOf(26.0093029, -15.9337987, 3.60304); // Tau Ceti
    const b = plateOf(53.2284306, -9.4581715, 3.2026); // Epsilon Eridani
    expect(len(a)).toBeCloseTo(3.60304, 6);
    expect(len(b)).toBeCloseTo(3.2026, 6);
    // 27.7° apart on the sky, by the spherical law of cosines on their coordinates
    const rad = Math.PI / 180;
    const cos = Math.sin(-15.9337987 * rad) * Math.sin(-9.4581715 * rad) + Math.cos(-15.9337987 * rad) * Math.cos(-9.4581715 * rad) * Math.cos((53.2284306 - 26.0093029) * rad);
    expect(dot(a, b) / (len(a) * len(b))).toBeCloseTo(cos, 6);
  });

  it('keeps Sagittarius A* within a tenth of a degree of +X, 8,178 parsecs out', () => {
    const at = plateOf(266.4168, -29.0078, 8178);
    expect(at[0] / 8178).toBeGreaterThan(Math.cos(0.1 * (Math.PI / 180)));
  });
});

describe('the map', () => {
  it('is parsecs times one number, about the Sun, and back', () => {
    const sun = [-150000, 12, 40];
    const pc = plateOf(217.3934657, -62.6761821, 1.30119); // Proxima
    const at = mapOf(pc, sun);
    // (the matrix is the catalogue's own eight figures, so a length is kept to a part in a thousand million)
    expect(len([at[0] - sun[0], at[1] - sun[1], at[2] - sun[2]]) / (1.30119 * U)).toBeCloseTo(1, 8);
    pcOf(at, sun).forEach((v, i) => expect(v).toBeCloseTo(pc[i], 9));
  });

  it('holds the Galactic centre in a double to better than a thousandth of a unit', () => {
    const at = mapOf([8178, 0, 0]);
    expect(at[0]).toBe(8178 * U);
    expect(at[0] + 0.001).not.toBe(at[0]);
    expect(Number.isSafeInteger(at[0])).toBe(true);
  });

  it('makes a sector of the address six parsecs a side once the address is restated on it', () => {
    // (address.js's SECTOR is still the old 120,000 until the generated systems move: this holds the
    // number it becomes, a thousand times that)
    expect(SECTOR_PC * U).toBe(SECTOR * 1000);
  });
});

describe('the law inside a system', () => {
  it('is anchored on Earth: its radius and its orbit', () => {
    expect(bodyRadius(1)).toBe(EARTH_R);
    expect(orbitOf(1)).toBe(EARTH_ORBIT);
  });

  it('draws the Solar System as the design’s table has it', () => {
    const round = (v, to) => Math.round(v / to) * to;
    expect(Math.round(starRadius(1))).toBe(1437);
    expect(Math.round(bodyRadius(0.3829))).toBe(48); // Mercury
    expect(Math.round(bodyRadius(0.9499))).toBe(83); // Venus
    expect(Math.round(bodyRadius(0.532))).toBe(59); // Mars
    expect(Math.round(bodyRadius(10.973))).toBe(362); // Jupiter
    expect(Math.round(bodyRadius(9.14))).toBe(324); // Saturn
    expect(Math.round(bodyRadius(3.981))).toBe(197); // Uranus
    expect(Math.round(bodyRadius(3.865))).toBe(194); // Neptune
    expect(Math.round(bodyRadius(0.2727))).toBe(39); // the Moon
    expect(round(orbitOf(0.387), 100)).toBe(84900);
    expect(round(orbitOf(1.524), 100)).toBe(193100);
    expect(round(orbitOf(5.203), 100)).toBe(403500);
    expect(round(orbitOf(30.07), 1000)).toBe(1156000);
    expect(Math.round(moonOrbitOf(EARTH_R, 60.34))).toBe(1007);
  });

  it('keeps order: a bigger body is drawn bigger and a further orbit further, with no ties', () => {
    for (let r = 0.01; r < 3000; r *= 1.37) expect(bodyRadius(r * 1.37)).toBeGreaterThan(bodyRadius(r));
    for (let a = 0.001; a < 1000; a *= 1.37) expect(orbitOf(a * 1.37)).toBeGreaterThan(orbitOf(a));
  });

  it('is undone by its inverse', () => {
    for (const r of [0.05, 0.2727, 1, 10.973, 109.2, 5183]) expect(earthRadiiOf(bodyRadius(r))).toBeCloseTo(r, 9);
    for (const a of [0.006, 0.387, 1, 30.07, 120]) expect(auOf(orbitOf(a))).toBeCloseTo(a, 9);
  });

  it('keeps a planet outside its star: any orbit past the star’s surface in truth is past it as drawn', () => {
    const EARTH_RADII_TO_AU = 23454.8;
    // the closest of the hosts’ planets (GJ 367 b, LHS 3844 b) and a star skimmed at 1.01 of its radius
    for (const [suns, au] of [
      [0.457, 0.0071],
      [0.189, 0.00624],
      [1, (1.01 * SUNS) / EARTH_RADII_TO_AU],
      [1800, (1.01 * 1800 * SUNS) / EARTH_RADII_TO_AU],
    ]) {
      expect(au * EARTH_RADII_TO_AU).toBeGreaterThan(suns * SUNS);
      expect(orbitOf(au)).toBeGreaterThan(starRadius(suns));
    }
  });

  it('shows the Sun from the stations as a small disc, and a planet as a point until it is flown at', () => {
    const deg = (rad) => (rad * 180) / Math.PI;
    expect(deg(spanOf(starRadius(1), EARTH_ORBIT))).toBeCloseTo(0.549, 2);
    // Jupiter at its nearest, and Mars
    expect(deg(spanOf(bodyRadius(10.973), orbitOf(5.203) - EARTH_ORBIT))).toBeLessThan(0.1);
    expect(deg(spanOf(bodyRadius(0.532), orbitOf(1.524) - EARTH_ORBIT))).toBeLessThan(0.1);
  });

  it('keeps every system clear of its neighbours: the home system out to its gate is a tenth of the way to Proxima', () => {
    const gate = orbitOf(120);
    expect(gate).toBeLessThan(2_700_000);
    expect(gate / (1.30119 * U)).toBeLessThan(0.11);
    // and the widest orbit among the hosts (Beta Pictoris b, 10 AU) is nothing against a parsec
    expect(orbitOf(10.07) / U).toBeLessThan(0.05);
  });
});

describe('what is a disc', () => {
  // a 1080-pixel-high view of 60°: about 1,031 pixels to the radian
  const px = 1080 / ((60 * Math.PI) / 180);

  it('is a planet only inside its own system: Tau Ceti’s world from Earth is no disc, nor is its star', () => {
    const away = 3.60304 * U;
    expect(isDisc(bodyRadius(1.81), away, px)).toBe(false);
    expect(isDisc(starRadius(0.83), away, px)).toBe(false);
    expect(isDisc(bodyRadius(1.81), 20000, px)).toBe(true);
  });

  it('is the Maw only from its own neighbourhood', () => {
    const r = holeShadow(4.3e6);
    expect(Math.round(r / 100) * 100).toBe(14600);
    expect(isDisc(r, 8178 * U, px)).toBe(false);
    expect(isDisc(r, 0.5 * U, px)).toBe(true);
    // a star's hole on the same law is smaller than a station
    expect(holeShadow(21)).toBeLessThan(16);
  });
});

describe('the jump between stars', () => {
  it('is the design’s lengths', () => {
    expect(jumpSeconds(1.30119 * PC_LY)).toBeCloseTo(5.08, 1);
    expect(jumpSeconds(3.60304 * PC_LY)).toBeCloseTo(5.66, 1);
    expect(jumpSeconds(551.727 * PC_LY)).toBeCloseTo(8.88, 1);
    expect(jumpSeconds(8178 * PC_LY)).toBeCloseTo(10.64, 1);
  });

  it('never shortens with distance, and stays between its least and its most, longer than a jump inside a system', () => {
    let last = jumpSeconds(0);
    expect(last).toBe(JUMP.least);
    for (let ly = 0.001; ly < 1e12; ly *= 1.9) {
      const s = jumpSeconds(ly);
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s).toBeLessThanOrEqual(JUMP.most);
      last = s;
    }
    expect(jumpSeconds(1e12)).toBe(JUMP.most);
    expect(jumpSeconds(-5)).toBe(JUMP.least);
    expect(JUMP.least).toBeGreaterThan(IN_SYSTEM_JUMP);
  });

  it('counts an astronomical unit as the parsec’s 206,265th', () => {
    expect(1 / AU_PC).toBeCloseTo(206264.806, 3);
  });
});
