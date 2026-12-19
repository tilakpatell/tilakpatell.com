import { describe, expect, it } from 'vitest';
import {
  ATMO_UNIFORM_CONTRACT,
  COLOR_TEMPS_K,
  CYCLES_SPACE_PRESETS,
  INTERIOR_LIGHTING,
  NABOO_CHROME_PBR,
  PLANET_ARCHETYPES,
  SHADOW_BIAS_TABLE,
  SPACE_LIGHTING,
  SPECTRAL_CLASSES,
  SURFACE_LIGHTING,
  TATOOINE_ALBEDO,
  applyPhysicalDecay,
  barreBriseboisSss,
  computeDiskPlanetShine,
  computePlanetShine,
  kelvinToLinearRgb,
  linearLuminance,
  luxToEv100,
  resolvePlanetArchetype,
  shadowBiasFor,
  spectralColor,
  velvetMilkyWayGrade,
} from './lightingStandard.js';

describe('lightingStandard color temperatures & spectral classes', () => {
  it('converts warm-to-cool Kelvin temperatures with unit luminance and monotonic R/B ratio', () => {
    const k1800 = kelvinToLinearRgb(1800);
    const k2700 = kelvinToLinearRgb(2700);
    const k3850 = kelvinToLinearRgb(3850);
    const k5860 = kelvinToLinearRgb(5860);
    const k6800 = kelvinToLinearRgb(6800);
    const k15000 = kelvinToLinearRgb(15000);
    for (const c of [k1800, k2700, k3850, k5860, k6800, k15000]) {
      expect(linearLuminance(c)).toBeCloseTo(1, 4);
      expect(c.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
    }
    expect(k1800[0] / Math.max(k1800[2], 1e-6)).toBeGreaterThan(k2700[0] / k2700[2]);
    expect(k2700[0] / k2700[2]).toBeGreaterThan(k3850[0] / k3850[2]);
    expect(k3850[0] / k3850[2]).toBeGreaterThan(k5860[0] / k5860[2]);
    expect(k5860[0] / k5860[2]).toBeGreaterThan(k6800[0] / k6800[2]);
    expect(k15000[2]).toBeGreaterThan(k15000[0]);
  });

  it('covers all 7 O-M spectral classes and matches canonical filmic temps', () => {
    expect(Object.keys(SPECTRAL_CLASSES)).toEqual(['O', 'B', 'A', 'F', 'G', 'K', 'M']);
    expect(spectralColor('O')[2]).toBeGreaterThan(spectralColor('M')[2]);
    expect(spectralColor('unknown')).toEqual([...SPECTRAL_CLASSES.G.rgb]);
    expect(COLOR_TEMPS_K.tatooI).toBe(5860);
    expect(COLOR_TEMPS_K.tatooII).toBe(3850);
    expect(COLOR_TEMPS_K.imperialDeck).toBe(6800);
    expect(COLOR_TEMPS_K.cantinaSconce).toBe(2700);
    expect(COLOR_TEMPS_K.forgeTorch).toBe(1800);
  });
});

describe('lightingStandard deep-space vacuum & 8-archetype planet-shine', () => {
  it('enforces 0.000 vacuum ambient floor and 0.004-0.008 starlight fill ratio', () => {
    expect(SPACE_LIGHTING.vacuumAmbientFloor).toBe(0);
    expect(SPACE_LIGHTING.starlightFillRatio).toBeGreaterThanOrEqual(0.004);
    expect(SPACE_LIGHTING.starlightFillRatio).toBeLessThanOrEqual(0.008);
    expect(CYCLES_SPACE_PRESETS.isdTatooine.planetShineRatio).toBe(0.09);
    expect(NABOO_CHROME_PBR.roughness).toBe(0.035);
  });

  it('matches all 8 canonical planet archetypes and Bond albedos', () => {
    expect(Object.keys(PLANET_ARCHETYPES)).toEqual([
      'terrestrial',
      'desert',
      'gas_giant',
      'ice',
      'volcanic',
      'ecumenopolis',
      'ocean_storm',
      'barren',
    ]);
    expect(PLANET_ARCHETYPES.volcanic.bondAlbedo).toBe(0.06);
    expect(PLANET_ARCHETYPES.barren.bondAlbedo).toBe(0.12);
    expect(PLANET_ARCHETYPES.ecumenopolis.bondAlbedo).toBe(0.14);
    expect(PLANET_ARCHETYPES.terrestrial.bondAlbedo).toBe(0.30);
    expect(PLANET_ARCHETYPES.desert.bondAlbedo).toBe(0.34);
    expect(PLANET_ARCHETYPES.ocean_storm.bondAlbedo).toBe(0.38);
    expect(PLANET_ARCHETYPES.gas_giant.bondAlbedo).toBe(0.42);
    expect(PLANET_ARCHETYPES.ice.bondAlbedo).toBe(0.62);
    expect(resolvePlanetArchetype({ id: 'tatooine' }).archetype).toBe('desert');
    expect(resolvePlanetArchetype({ body: { look: 'mustafar' } }).archetype).toBe('volcanic');
    expect(resolvePlanetArchetype('kamino').archetype).toBe('ocean_storm');
    expect(resolvePlanetArchetype('hoth').archetype).toBe('ice');
    expect(resolvePlanetArchetype('coruscant').archetype).toBe('ecumenopolis');
    expect(resolvePlanetArchetype('bespin').archetype).toBe('gas_giant');
  });

  it('computes analytic disk-integral planet-shine matching phase, distance, and archetype tint', () => {
    expect(computeDiskPlanetShine).toBe(computePlanetShine);
    const tatDay = computePlanetShine({
      archetype: 'desert',
      toPlanet: [0, -1, 0],
      sunDir: [0, 1, 0],
      distance: 1.4,
      radius: 1.0,
      keyIntensity: 2.35,
    });
    expect(tatDay.ratio).toBeGreaterThanOrEqual(0.04);
    expect(tatDay.ratio).toBeLessThanOrEqual(0.14);
    expect(tatDay.color[0]).toBeGreaterThan(tatDay.color[2]); // warm ochre
    expect(tatDay.formFactor).toBeCloseTo(1 / (1.4 * 1.4), 5);

    const tatFar = computePlanetShine({
      archetype: 'desert',
      toPlanet: [0, -1, 0],
      sunDir: [0, 1, 0],
      distance: 12,
      radius: 1.0,
    });
    expect(tatFar.ratio).toBeLessThan(tatDay.ratio * 0.05);

    const tatNight = computePlanetShine({
      archetype: 'desert',
      toPlanet: [0, -1, 0],
      sunDir: [0, -1, 0],
      distance: 1.4,
      radius: 1.0,
    });
    expect(tatNight.ratio).toBeCloseTo(0, 6);

    const mustafarNight = computePlanetShine({
      archetype: 'volcanic',
      toPlanet: [0, -1, 0],
      sunDir: [0, -1, 0],
      distance: 1.4,
      radius: 1.0,
    });
    expect(mustafarNight.ratio).toBeGreaterThan(0.01);
    expect(mustafarNight.color[0]).toBeGreaterThan(mustafarNight.color[2]);

    const hothDay = computePlanetShine({
      archetype: 'ice',
      toPlanet: [0, -1, 0],
      sunDir: [0, 1, 0],
      distance: 1.4,
      radius: 1.0,
    });
    expect(hothDay.ratio).toBeGreaterThan(tatDay.ratio);
    expect(hothDay.color[2]).toBeGreaterThan(hothDay.color[0]);
  });
});

describe('lightingStandard Karma v009 surface, interior, shading helpers & shadow bias', () => {
  it('matches Houdini 22 Karma Tatooine Dusk/Morning/Noon ratios & EV100', () => {
    expect(SURFACE_LIGHTING.dusk.suns[0].kelvin).toBe(5860);
    expect(SURFACE_LIGHTING.dusk.suns[1].kelvin).toBe(3850);
    expect(SURFACE_LIGHTING.dusk.sunsToSkyRatio).toBeCloseTo(4.1, 2);
    expect(SURFACE_LIGHTING.noon.levelLux).toBe(101383);
    expect(luxToEv100(SURFACE_LIGHTING.noon.levelLux)).toBeCloseTo(15.31, 1);
    expect(TATOOINE_ALBEDO.sandRipples[0]).toBeCloseTo(0.542, 3);
    expect(SURFACE_LIGHTING.morning.evComp).toBeCloseTo(0.02, 2);
    expect(SURFACE_LIGHTING.dusk.evComp).toBeCloseTo(-1.75, 2);
    expect(ATMO_UNIFORM_CONTRACT.planet.sunDir).toBe('uSunDir');
    expect(ATMO_UNIFORM_CONTRACT.atmosphere.params).toBe('uAtmoP');
  });

  it('enforces inverse-square decay = 2 for interior lights', () => {
    expect(INTERIOR_LIGHTING.imperialDeck.decay).toBe(2);
    expect(INTERIOR_LIGHTING.cantinaSconce.decay).toBe(2);
    expect(INTERIOR_LIGHTING.mustafarForge.decay).toBe(2);
    expect(INTERIOR_LIGHTING.rancorPit.lux).toBe(15);
    const fake = { decay: 1, intensity: 0, distance: 0, color: { r: 0, g: 0, b: 0, setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; } } };
    applyPhysicalDecay(fake, { intensity: 12, distance: 25, kelvin: 2700 });
    expect(fake.decay).toBe(2);
    expect(fake.intensity).toBe(12);
    expect(fake.color.r).toBeGreaterThan(fake.color.b);
  });

  it('evaluates Barré-Brisebois backlit SSS and velvet-black Milky Way toe cleanly', () => {
    const backlit = barreBriseboisSss([0, 0, 1], [0, 0, 1], [0, 1, 0], 1.0);
    const frontlit = barreBriseboisSss([0, 0, 1], [0, 0, -1], [0, 1, 0], 1.0);
    expect(frontlit).toBeGreaterThan(0.5);
    expect(backlit).toBe(0);
    expect(barreBriseboisSss([0, 0, 1], [0, 0, -1], [0, 1, 0], 0)).toBe(0);

    const dark = velvetMilkyWayGrade([0.002, 0.002, 0.002], 1.0);
    const bright = velvetMilkyWayGrade([0.25, 0.18, 0.12], 1.0);
    expect(linearLuminance(dark)).toBeLessThan(2e-6);
    expect(bright[0]).toBeGreaterThan(bright[2]);
  });

  it('scales shadow bias and normalBias with texel size and keeps its sign under reversed-Z', () => {
    expect(Object.keys(SHADOW_BIAS_TABLE)).toEqual(['orbital', 'surface', 'interior']);
    const near = shadowBiasFor({ domain: 'surface', span: 18, mapSize: 2048, reversedZ: false });
    const far = shadowBiasFor({ domain: 'surface', span: 200, mapSize: 2048, reversedZ: false });
    expect(near.bias).toBeLessThan(0);
    expect(far.normalBias).toBeGreaterThan(near.normalBias);
    const rev = shadowBiasFor({ domain: 'surface', span: 18, mapSize: 2048, reversedZ: true });
    expect(rev.bias).toBeLessThan(0);
    expect(rev.bias).toBeCloseTo(near.bias, 8);
  });
});
