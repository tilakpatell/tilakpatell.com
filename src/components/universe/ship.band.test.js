import { describe, expect, it } from 'vitest';
import { OPEN_SPACE, SHIP, SPACE, ECLIPTIC_BAND, SOLAR_REACH, bandAt, ceilingAt, outOf, roomIn, step } from './ship';
import { DEEP } from './deep';
import { ECLIPTIC_TILT, eclipticToMap, mapToEcliptic, orbitOf } from '../../lib/space/milkyway';

// The band a point flies in (ship.js's bandAt): the roof as a band with a middle, so a system laid off the map's
// plane can have one of its own (the three-dimensional ceiling, step 1). Today there is one band, the map's plane.
describe('the band a ship flies in', () => {
  it('is the map’s plane, as far up and down as the ceiling, without the ecliptic', () => {
    for (const [x, z] of [[0, 0], [400, -300], [20000, 9000], [-150000, 0]]) {
      expect(bandAt(x, 0, z, { ecliptic: false })).toEqual({ mid: 0, half: ceilingAt(x, z), up: [0, 1, 0] });
    }
  });

  it('says how far inside it a height is, and which way is out', () => {
    const band = { mid: 40, half: 100 };
    expect(roomIn(band, 40)).toBe(100);
    expect(roomIn(band, 120)).toBe(20);
    expect(roomIn(band, -70)).toBe(-10);
    expect(outOf(band, 41)).toBe(1);
    expect(outOf(band, 39)).toBe(-1);
  });

  it('turns a climbing ship back at the band’s edge, and none in the Expanse, which has no roof', () => {
    const climb = (space) => {
      let s = { x: 0, y: SHIP.ceiling - 5, z: 200, heading: 0, pitch: 0.6, bank: 0, speed: SHIP.cruise };
      for (let i = 0; i < 600; i++) s = step(s, { throttle: 1, pitch: 1 }, 1 / 30, [], space).ship;
      return s.y;
    };
    expect(climb(SPACE)).toBeLessThan(SHIP.ceiling + 15);
    expect(climb(OPEN_SPACE)).toBeGreaterThan(SHIP.ceiling + 15);
  });

  // Step 2: the Solar System's own band, along the ecliptic tilted onto the map, switched on with the tilt (step 3)
  const SUN_TILTED = eclipticToMap([-orbitOf(1), 0, 0]); // (where the Sun stands once the tilt lands)
  const tilted = (x, y, z) => bandAt(x, y, z, { ecliptic: true, sun: SUN_TILTED });

  it('is on: the Solar System lies at its tilt, and its band with it', () => {
    expect(ECLIPTIC_BAND).toBe(true);
    const atSun = bandAt(...SUN_TILTED);
    expect(atSun.mid).toBeCloseTo(SUN_TILTED[1], 6);
  });

  it('keeps the home system level, under its own ceiling', () => {
    for (const p of [[0, 0, 0], [300, 50, -200], [-500, 100, 100]]) expect(bandAt(...p).up, String(p)).toEqual([0, 1, 0]);
  });

  it('switched on, flies the ecliptic from home to the Sun, as thick as deep space, and the map’s plane elsewhere', () => {
    // (at the Sun: its band's middle goes through it, tilted by the ecliptic's 60.2°, deep space's thickness either side)
    const atSun = tilted(SUN_TILTED[0], SUN_TILTED[1], SUN_TILTED[2]);
    expect(atSun.mid).toBeCloseTo(SUN_TILTED[1], 6);
    expect(Math.acos(atSun.up[1])).toBeCloseTo(ECLIPTIC_TILT, 9);
    expect(roomIn(atSun, SUN_TILTED[1])).toBeCloseTo(DEEP.ceiling, 6);
    // (half way from home to the Sun, on the ecliptic: inside its band, far over the map's ceiling)
    const half = SUN_TILTED.map((v) => v / 2);
    expect(roomIn(tilted(...half), half[1])).toBeGreaterThan(0);
    expect(half[1]).toBeGreaterThan(ceilingAt(half[0], half[2]) * 10);
    // (out among the hand-made worlds, on the map's plane: the map's own band still)
    expect(tilted(-272800, -250, 119200).up).toEqual([0, 1, 0]);
    // (past the Solar System's reach: the map's band alone)
    const far = [SUN_TILTED[0] - SOLAR_REACH - 1000, SUN_TILTED[1], SUN_TILTED[2]];
    expect(tilted(...far).up).toEqual([0, 1, 0]);
  });

  it('switched on, keeps a ship flying level in the tilted band inside it, rounding out along the band’s own plane', () => {
    const space = { ...SPACE, band: tilted };
    // (a ship on the ecliptic a quarter of the way to the Sun, flying toward it: map-level its nose would leave the band)
    const at = SUN_TILTED.map((v) => v / 4);
    let s = { x: at[0], y: at[1], z: at[2], heading: Math.PI / 2, pitch: 0, bank: 0, speed: SHIP.cruise };
    let least = Infinity;
    for (let i = 0; i < 1800; i++) {
      s = step(s, { throttle: 1 }, 1 / 30, [], space).ship;
      least = Math.min(least, roomIn(tilted(s.x, s.y, s.z), s.y));
    }
    expect(least).toBeGreaterThan(-5);
    // (and it went somewhere: along the band, not held still)
    expect(Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2])).toBeGreaterThan(100);
  });
});

describe('the ecliptic onto the map', () => {
  it('turns its north 60.2° off the map’s, and back', () => {
    const up = eclipticToMap([0, 1, 0]);
    expect(Math.acos(up[1])).toBeCloseTo(ECLIPTIC_TILT, 12);
    expect(ECLIPTIC_TILT * 180 / Math.PI).toBeCloseTo(60.2, 12);
    const v = [3, -2, 5];
    const back = mapToEcliptic(eclipticToMap(v));
    back.forEach((x, i) => expect(x).toBeCloseTo(v[i], 12));
  });
});
