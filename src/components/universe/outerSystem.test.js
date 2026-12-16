import { describe, expect, it } from 'vitest';
import { HELIOSPHERE, KUIPER, NEPTUNE_A, OORT, heliosphereShape, oortPoints, sampleComets, sampleKuiper, sampleScattered, shellOnMap } from './outerSystem';
import { eclipticAt } from './mainBelt';
import { auOf, orbitOf } from '../../lib/space/milkyway';

const DEG = Math.PI / 180;
const period = (a) => a ** 1.5;

describe('the Solar System past Neptune, as volumes', () => {
  it('puts the plutinos in Neptune’s 3:2 and the classical belt between the 3:2 and the 2:1', () => {
    expect(period(KUIPER.plutino) / period(NEPTUNE_A)).toBeCloseTo(1.5, 1);
    expect(period(48) / period(NEPTUNE_A)).toBeLessThan(2.05);
    const s = sampleKuiper(10000);
    for (const o of s) {
      expect(o.a).toBeGreaterThan(39);
      expect(o.a).toBeLessThan(48.1);
    }
    // (a thick ring: the hot bodies stand well out of the plane, the cold ones near it)
    const steep = s.filter((o) => o.i > 10 * DEG).length / s.length;
    expect(steep).toBeGreaterThan(0.2);
    expect(steep).toBeLessThan(0.7);
  });

  it('flings the scattered disc out on eccentric orbits whose perihelia stay near Neptune', () => {
    for (const o of sampleScattered(2000)) {
      const q = o.a * (1 - o.e);
      expect(q).toBeGreaterThanOrEqual(30 - 1e-9);
      expect(q).toBeLessThanOrEqual(40 + 1e-9);
      expect(o.a).toBeGreaterThanOrEqual(50);
    }
  });

  it('brings the long-period comets in on steep orbits, half of them backwards', () => {
    const c = sampleComets(4000);
    const back = c.filter((o) => o.i > 90 * DEG).length / c.length;
    expect(back).toBeGreaterThan(0.45);
    expect(back).toBeLessThan(0.55);
    for (const o of c.slice(0, 50)) expect(Math.hypot(...eclipticAt(o, 0))).toBeLessThan(5.01);
  });

  it('lays the Oort cloud as a round shell, on the one law', () => {
    const pts = oortPoints(3000, 1, [0, 0, 0]);
    let north = 0;
    for (const p of pts) {
      const au = auOf(Math.hypot(...p));
      expect(au).toBeGreaterThan(OORT.inner * 0.999);
      expect(au).toBeLessThan(OORT.outer * 1.001);
      if (p[1] > 0) north++;
    }
    expect(north / pts.length).toBeGreaterThan(0.45);
    expect(north / pts.length).toBeLessThan(0.55);
    expect(shellOnMap(OORT.outer)).toBe(orbitOf(OORT.outer));
  });

  it('blows the heliosphere out to 120 AU at its nose and longer downwind', () => {
    const nose = [Math.cos(HELIOSPHERE.noseLat) * Math.cos(HELIOSPHERE.noseLon), Math.cos(HELIOSPHERE.noseLat) * Math.sin(HELIOSPHERE.noseLon), Math.sin(HELIOSPHERE.noseLat)];
    expect(heliosphereShape(nose)).toBeCloseTo(HELIOSPHERE.nose, 6);
    expect(heliosphereShape(nose.map((v) => -v))).toBeCloseTo(HELIOSPHERE.tail, 6);
    expect(heliosphereShape([0, 0, 1])).toBeGreaterThan(HELIOSPHERE.nose);
    expect(HELIOSPHERE.shock).toBeLessThan(HELIOSPHERE.nose);
  });
});
