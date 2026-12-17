import { describe, expect, it } from 'vitest';
import {
  BLAST, STAGES, SHOWN_SECONDS, realAt, shownAt, stageAt, lightAt, frontKm, lightKm, frontOnMap, reaches,
} from './blast';
import { U, orbitOf, starRadius } from './milkyway';

const DAY = 86_400;
const YEAR = 365.25 * DAY;
const KM_AU = 1.495978707e8;
const KM_RSUN = 695_700;

describe('the log clock', () => {
  it('runs the stages in order, each from where the last ended, about 80 s in all', () => {
    for (let i = 1; i < STAGES.length; i++) expect(STAGES[i].from).toBe(STAGES[i - 1].to);
    expect(STAGES[0].from).toBe(0);
    expect(SHOWN_SECONDS).toBeGreaterThan(70);
    expect(SHOWN_SECONDS).toBeLessThan(90);
  });

  it('maps shown time to real time and back, only forward', () => {
    let last = -1;
    for (let s = 0; s <= SHOWN_SECONDS; s += 0.25) {
      const t = realAt(s);
      expect(t).toBeGreaterThan(last);
      expect(shownAt(t)).toBeCloseTo(s, 6);
      last = t;
    }
    expect(realAt(0)).toBe(0);
    expect(realAt(SHOWN_SECONDS)).toBeCloseTo(STAGES.at(-1).to, -3);
    expect(realAt(SHOWN_SECONDS + 10)).toBe(STAGES.at(-1).to);
  });

  it('gives each tenfold of real time about the same screen time once the fireball is out', () => {
    const per = (a, b) => (shownAt(b) - shownAt(a)) / Math.log10(b / a);
    const fireball = per(2 * DAY, 7 * DAY);
    const remnant = per(10 * YEAR, 100 * YEAR);
    expect(remnant / fireball).toBeGreaterThan(0.5);
    expect(remnant / fireball).toBeLessThan(2.5);
  });

  it('names the stage a real time falls in', () => {
    expect(stageAt(0.5 * DAY).name).toBe('before');
    expect(stageAt(BLAST.breakout + 600).name).toBe('breakout');
    expect(stageAt(50 * DAY).name).toBe('plateau');
    expect(stageAt(1 * YEAR).name).toBe('tail');
    expect(stageAt(340 * YEAR).name).toBe('old');
  });
});

describe('the light', () => {
  const radiusAu = (t) => lightAt(t).photosphereKm / KM_AU;

  it('is the star unchanged until the shock breaks out, about a day after the collapse', () => {
    const before = lightAt(0.5 * DAY);
    expect(before.lsun).toBeCloseTo(BLAST.star.lsun, -3);
    expect(before.kelvin).toBe(BLAST.star.kelvin);
    expect(before.photosphereKm / KM_RSUN).toBeCloseTo(BLAST.star.rsun, 0);
    expect(BLAST.breakout / DAY).toBeGreaterThan(0.5);
    expect(BLAST.breakout / DAY).toBeLessThan(2);
  });

  it('flashes at about 10^5 K at breakout, from about the star’s own radius, the brightest it gets', () => {
    const peak = lightAt(BLAST.breakout + 0.04 * DAY);
    expect(peak.kelvin).toBeGreaterThan(7e4);
    expect(peak.photosphereKm / (BLAST.star.rsun * KM_RSUN)).toBeGreaterThan(0.6);
    expect(peak.photosphereKm / (BLAST.star.rsun * KM_RSUN)).toBeLessThan(1.6);
    for (const d of [3, 20, 60, 200]) expect(lightAt(d * DAY).lsun).toBeLessThan(peak.lsun);
  });

  it('holds a plateau near 10^8.5 Suns at about 6,000 K, its photosphere about 100 AU out', () => {
    for (const d of [30, 50, 90]) {
      const l = lightAt(d * DAY);
      expect(Math.log10(l.lsun)).toBeGreaterThan(8.2);
      expect(Math.log10(l.lsun)).toBeLessThan(8.9);
      expect(l.kelvin).toBeGreaterThan(5000);
      expect(l.kelvin).toBeLessThan(7000);
    }
    expect(radiusAu(50 * DAY)).toBeGreaterThan(60);
    expect(radiusAu(50 * DAY)).toBeLessThan(150);
  });

  it('cools from blue-white to yellow over the first week', () => {
    expect(lightAt(2 * DAY).kelvin).toBeGreaterThan(lightAt(4 * DAY).kelvin);
    expect(lightAt(4 * DAY).kelvin).toBeGreaterThan(lightAt(7 * DAY).kelvin);
    expect(lightAt(2 * DAY).kelvin).toBeGreaterThan(2e4);
  });

  it('drops 1.5 to 3 magnitudes off the plateau, then fades on cobalt-56 (half-life 77 days)', () => {
    const drop = 2.5 * Math.log10(lightAt(100 * DAY).lsun / lightAt(140 * DAY).lsun);
    expect(drop).toBeGreaterThan(1.5);
    expect(drop).toBeLessThan(3.2);
    const half = lightAt(300 * DAY).lsun / lightAt((300 + 77.2) * DAY).lsun;
    expect(half).toBeCloseTo(2, 1);
  });

  it('has no photosphere once the ejecta go see-through', () => {
    expect(lightAt(200 * DAY).photosphereKm).toBeNull();
    expect(lightAt(200 * DAY).kelvin).toBeNull();
  });

  it('reaches everything before the gas does', () => {
    for (const t of [BLAST.breakout + 60, 2 * DAY, 50 * DAY, 10 * YEAR, 5000 * YEAR]) {
      expect(lightKm(t)).toBeGreaterThan(frontKm(t));
    }
    expect(lightKm(BLAST.breakout - 1)).toBe(0);
  });
});

describe('the front, in real kilometres', () => {
  it('is the star’s own surface until breakout, then coasts at about 10,000 km/s', () => {
    expect(frontKm(0.5 * DAY)).toBeCloseTo(BLAST.star.rsun * KM_RSUN, -3);
    const v = (frontKm(BLAST.breakout + 3 * DAY) - frontKm(BLAST.breakout + 2 * DAY)) / DAY;
    expect(v).toBeGreaterThan(8000);
    expect(v).toBeLessThan(12_000);
  });

  it('is 4 to 10 light-years out after three centuries, as Cassiopeia A (radius 5 to 8), and slows', () => {
    const ly = (t) => frontKm(t) / 9.4607e12;
    expect(ly(340 * YEAR)).toBeGreaterThan(4);
    expect(ly(340 * YEAR)).toBeLessThan(10);
    const early = (frontKm(20 * YEAR) - frontKm(10 * YEAR)) / (10 * YEAR);
    const late = (frontKm(10_000 * YEAR) - frontKm(9_990 * YEAR)) / (10 * YEAR);
    expect(late).toBeLessThan(early / 5);
  });

  it('is tens of light-years out after 15,000 years, as the Veil', () => {
    const ly = frontKm(15_000 * YEAR) / 9.4607e12;
    expect(ly).toBeGreaterThan(25);
    expect(ly).toBeLessThan(80);
  });
});

describe('the front on the map: the join', () => {
  // A system's own drawn orbits (the star's surface, then its worlds: real AU to map units), the law between
  // systems, and its nearest neighbour 4.2 ly away.
  const knots = [[0.004, 300], [1, 1_500], [5, 1_680], [30, 1_860]];
  const beyond = (ly) => ly * 2_180;
  const neighbourLy = 4.2;
  const KM_LY = 9.4607e12;
  const at = (km) => frontOnMap(km, knots, beyond, neighbourLy);

  it('meets each world at its drawn orbit when the real gas is at its real orbit', () => {
    for (const [au, u] of knots) expect(at(au * KM_AU)).toBeCloseTo(u, 6);
  });

  it('reaches the neighbour star at its distance on the law between systems, and keeps to that law past it', () => {
    expect(at(neighbourLy * KM_LY)).toBeCloseTo(beyond(neighbourLy), 3);
    for (const ly of [5, 20, 60]) expect(at(ly * KM_LY)).toBeCloseTo(beyond(ly), 3);
  });

  it('always grows, with no step and no pause, from the star to the neighbour and past it', () => {
    let last = 0;
    let lastSlope = Infinity;
    for (let lg = -3.5; lg <= 7; lg += 0.01) {
      const u = at(10 ** lg * KM_AU);
      expect(u).toBeGreaterThan(last);
      const slope = Math.log(u / last) / 0.01;
      if (last > 0 && lg > -2.3) expect(slope / Math.max(lastSlope, 1e-9)).toBeLessThan(1e3);
      lastSlope = slope;
      last = u;
    }
  });

  it('joins the home system, whose neighbours stand on U, from the Sun’s drawn surface to Alpha Centauri', () => {
    // (at home the worlds are on orbitOf and the stars on U, 20,000,000 units a parsec: milkyway.js)
    const home = [[695_700 / KM_AU, starRadius(1)], ...[0.387, 0.723, 1, 1.524, 5.2, 9.58, 19.2, 30.07].map((au) => [au, orbitOf(au)])];
    const onU = (ly) => (ly / 3.261_56) * U;
    const alphaCen = 4.37;
    const atHome = (au) => frontOnMap(au * KM_AU, home, onU, alphaCen);
    for (const [au, u] of home) expect(atHome(au) / u).toBeCloseTo(1, 9);
    expect(atHome((alphaCen * KM_LY) / KM_AU) / onU(alphaCen)).toBeCloseTo(1, 6);
    let last = 0;
    for (let lg = -3; lg <= 6; lg += 0.01) {
      const u = atHome(10 ** lg);
      expect(u).toBeGreaterThan(last);
      last = u;
    }
  });

  it('refuses a neighbour drawn inside the system’s own edge', () => {
    expect(() => frontOnMap(KM_AU, knots, beyond, 0.5)).toThrow();
  });

  it('says when the light and when the gas reach a world: the flash first, the gas days later', () => {
    const at30 = reaches(30);
    const surface = BLAST.star.rsun * KM_RSUN;
    expect(at30.light - BLAST.breakout).toBeCloseTo((30 * KM_AU - surface) / 299_792.458, 3);
    expect((at30.gas - BLAST.breakout) / DAY).toBeGreaterThan(3.5);
    expect((at30.gas - BLAST.breakout) / DAY).toBeLessThan(5.5);
    expect(reaches(1).gas).toBe(0);
  });
});
