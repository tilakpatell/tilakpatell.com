import { describe, expect, it } from 'vitest';
import { DRIVES, SHIPS } from './exhaustSpec';
import { ENGINE_KINDS, KIND_OF, LEVELS, blackbody, brightness, cooled, kindOf, plumeAt, shimmerAt, temperatureAt } from './engineKinds';

describe('the engine kinds: what each does, before how it looks', () => {
  it('has four kinds, and every drive of the spec is one of them', () => {
    expect(Object.keys(ENGINE_KINDS)).toEqual(['ion', 'rocket', 'jet', 'plasma']);
    for (const drive of Object.keys(DRIVES)) expect(Object.keys(ENGINE_KINDS), drive).toContain(KIND_OF[drive]);
  });

  it('gives an ion drive and a jet no plume, and no kind a trail', () => {
    expect(ENGINE_KINDS.ion.plume).toBe(false);
    expect(ENGINE_KINDS.jet.plume).toBe(false);
    expect(ENGINE_KINDS.rocket.plume).toBe(true);
    expect(ENGINE_KINDS.plasma.plume).toBe(true);
    for (const [name, k] of Object.entries(ENGINE_KINDS)) {
      expect(k.trail, name).toBe(false);
      expect(plumeAt(name, 1, 1) === null, name).toBe(!k.plume);
      expect(k.plumeIn === null, name).toBe(!k.plume);
    }
  });

  it('puts every capital ship and every fighter of the films on an ion drive: no flame', () => {
    for (const ship of ['destroyer', 'corvette', 'xwing', 'falcon', 'tie', 'interceptor', 'awing', 'ywing', 'slave1']) expect(kindOf(ship), ship).toBe('ion');
    expect(kindOf('rv')).toBe('rocket');
    expect(kindOf('cruiser')).toBe('plasma');
    expect(kindOf('saucer')).toBe('plasma');
    // (a ship the spec does not list is a sublight drive; a traveller with no engine has none)
    expect(kindOf('never-heard-of-it')).toBe('ion');
    expect(kindOf('balloon')).toBeNull();
    expect(kindOf('meeseeks')).toBeNull();
    for (const ship of Object.keys(SHIPS)) expect(Object.keys(ENGINE_KINDS), ship).toContain(kindOf(ship));
  });

  it('peaks at the throat, falls to the rim and keeps a darker lip, in every kind', () => {
    for (const [name, { glow }] of Object.entries(ENGINE_KINDS)) {
      expect(glow.throat, name).toBeGreaterThan(glow.rim * 4);
      expect(glow.rim, name).toBeGreaterThan(glow.lip * 4);
      // (HDR: the throat is over the film's white, the lip well under it)
      expect(glow.throat, name).toBeGreaterThan(1);
      expect(glow.lip, name).toBeLessThan(0.1);
      expect(glow.depth, name).toBeGreaterThan(0.5);
    }
  });

  it('follows thrust: idle dull, cruise steady, boost brightest, and never a step', () => {
    expect(LEVELS.idle).toBeLessThan(LEVELS.cruise);
    expect(LEVELS.cruise).toBeLessThan(LEVELS.boost);
    expect(LEVELS.boost).toBe(1);
    for (const name of Object.keys(ENGINE_KINDS)) {
      const [idle, cruise, boost] = [LEVELS.idle, LEVELS.cruise, LEVELS.boost].map((k) => brightness(name, k));
      expect(idle, name).toBeGreaterThan(0);
      expect(idle, name).toBeLessThan(cruise * 0.25);
      expect(cruise, name).toBeLessThan(boost * 0.6);
      expect(boost, name).toBe(1);
      let last = -1;
      for (let k = 0; k <= 1.0001; k += 0.01) {
        const b = brightness(name, k);
        expect(b - last, `${name} at ${k.toFixed(2)}`).toBeGreaterThanOrEqual(0);
        expect(b - Math.max(last, 0), `${name} at ${k.toFixed(2)}`).toBeLessThan(0.03);
        last = b;
      }
    }
  });

  it('draws a rocket’s plume by the air round it: wide and faint in vacuum, tight with diamonds in air', () => {
    const vacuum = plumeAt('rocket', 0, 1);
    const air = plumeAt('rocket', 1, 1);
    expect(vacuum.spread).toBeGreaterThan(air.spread * 2);
    expect(vacuum.opacity).toBeLessThan(0.2);
    expect(vacuum.length).toBeLessThan(air.length / 2);
    expect(vacuum.diamonds).toBe(0);
    expect(air.diamonds).toBe(1);
    // (no diamonds at low thrust, even in air; the first thin air already pulls the plume in)
    expect(plumeAt('rocket', 1, 0.5).diamonds).toBe(0);
    expect(plumeAt('rocket', 0.04, 1).spread).toBeLessThan(vacuum.spread - 0.3);
    expect(plumeAt('rocket', 1, 0).length).toBe(0);
  });

  it('takes a rocket’s and a jet’s colour from its gas’s temperature, hotter with thrust', () => {
    for (const name of ['rocket', 'jet']) {
      const t = [LEVELS.idle, LEVELS.cruise, LEVELS.boost].map((k) => temperatureAt(name, k));
      expect(t).toEqual([ENGINE_KINDS[name].temperature.idle, ENGINE_KINDS[name].temperature.cruise, ENGINE_KINDS[name].temperature.boost]);
      expect(t[0]).toBeLessThan(t[1]);
      expect(t[1]).toBeLessThan(t[2]);
    }
    expect(temperatureAt('ion', 1)).toBeNull();
    expect(temperatureAt('plasma', 1)).toBeNull();
  });

  it('gives a blackbody its colour: red, then orange, white near 6,500 K, blue past it', () => {
    const [r1, g1, b1] = blackbody(1500);
    expect(r1).toBe(1);
    expect(g1).toBeGreaterThan(0.1);
    expect(g1).toBeLessThan(0.45);
    expect(b1).toBeLessThan(0.02);
    const [r3, g3, b3] = blackbody(3300);
    expect(r3).toBe(1);
    expect(g3).toBeGreaterThan(g1);
    expect(b3).toBeGreaterThan(b1);
    expect(b3).toBeLessThan(g3);
    // (D65 is 6,504 K's daylight, not a blackbody's, but within a few hundredths of it)
    for (const c of blackbody(6500)) expect(c).toBeGreaterThan(0.9);
    const [r9, , b9] = blackbody(12000);
    expect(b9).toBe(1);
    expect(r9).toBeLessThan(0.8);
    // (green rises steadily with heat up to white: no kink in the ramp)
    let last = 0;
    for (let k = 1000; k <= 6000; k += 250) {
      const g = blackbody(k)[1];
      expect(g, `${k} K`).toBeGreaterThan(last);
      last = g;
    }
  });

  it('cools after shutdown, a rocket’s bell the slowest, and flickers tiny and fast', () => {
    for (const [name, k] of Object.entries(ENGINE_KINDS)) {
      expect(cooled(name, 0), name).toBe(1);
      expect(cooled(name, k.cool), name).toBeCloseTo(Math.exp(-3), 6);
      expect(cooled(name, k.cool / 2), name).toBeGreaterThan(cooled(name, k.cool));
      expect(k.flicker.depth, name).toBeLessThanOrEqual(0.08);
      expect(k.flicker.hz, name).toBeGreaterThanOrEqual(15);
      expect(k.heatTint, name).toBeGreaterThan(0);
      expect(k.light.reach, name).toBeGreaterThan(1);
    }
    expect(ENGINE_KINDS.rocket.cool).toBeGreaterThan(ENGINE_KINDS.ion.cool);
  });

  it('shimmers only in air, and stirs the ground from the kind’s own height', () => {
    for (const [name, k] of Object.entries(ENGINE_KINDS)) {
      expect(k.shimmer.vacuum, name).toBe(0);
      expect(k.shimmer.air, name).toBeGreaterThan(0);
      expect(k.ground.reach, name).toBeGreaterThan(0);
    }
    expect(ENGINE_KINDS.rocket.ground.dust).toBeGreaterThan(ENGINE_KINDS.ion.ground.dust);
  });
});

describe('the heat shimmer behind a nozzle', () => {
  it('is none in vacuum for every kind, and its kind’s at sea level', () => {
    for (const name of Object.keys(ENGINE_KINDS)) {
      expect(shimmerAt(name, 0)).toBe(0);
      expect(shimmerAt(name, 1)).toBeCloseTo(ENGINE_KINDS[name].shimmer.air);
    }
    expect(shimmerAt('rocket', 0.25)).toBeCloseTo(0.5);
  });
});
