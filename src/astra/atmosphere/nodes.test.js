import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import * as tsl from 'three/tsl';
import { EARTH } from './medium.js';
import { multiScatterLUT, sunTransmittance, transmittanceLUT } from './sky.js';
import { skyLightSH } from './skylight.js';
import { AIR_LEVELS, TATOO, createAirNodes, secondSun } from './nodes.js';

describe('the air as nodes', () => {
  const air = createAirNodes({ THREE, tsl }, EARTH, { level: 'ultra' });
  const sun = new THREE.Vector3(Math.cos(0.5), Math.sin(0.5), 0);

  it('gives the engine applyAir, sky and skyLight as nodes, and the sun’s colour as a uniform', () => {
    const ray = tsl.vec3(1, 0, 0);
    for (const n of [air.applyAir(tsl.vec3(0.1), ray, tsl.float(5)), air.sky(ray), air.skyLight(tsl.vec3(0, 1, 0))]) expect(n?.isNode).toBe(true);
    expect(air.sunColour.isNode).toBe(true);
  });

  it('update sets the sun’s colour and the nine numbers as the CPU twin makes them', () => {
    air.update({ up: new THREE.Vector3(0, 1, 0), altKm: 0.002, sun });
    const lut = transmittanceLUT(EARTH), ms = multiScatterLUT(EARTH, lut);
    const want = sunTransmittance(EARTH, lut, EARTH.bottom + 0.002, sun.y);
    const c = air.sunColour.value;
    expect([c.r, c.g, c.b].map((v, k) => Math.abs(v - want[k]) < 1e-6)).toEqual([true, true, true]);
    const sh = skyLightSH(EARTH, { eye: [0, EARTH.bottom + 0.002, 0], sun: sun.toArray(), lut, ms });
    expect(air.uniforms.sh.array[0].z).toBeCloseTo(sh[2], 6);
    expect(air.uniforms.sh.array[2].x).toBeCloseTo(sh[6], 6);
  });

  it('every level is the same air: fewer steps, never another sky', () => {
    const order = ['ultra', 'high', 'mid', 'low'];
    for (let i = 1; i < order.length; i++) expect(AIR_LEVELS[order[i]].steps).toBeLessThanOrEqual(AIR_LEVELS[order[i - 1]].steps);
    expect(AIR_LEVELS.low.steps).toBeGreaterThanOrEqual(16);
  });
});

describe('a binary sun', () => {
  const up = new THREE.Vector3(0, 1, 0);
  const sun = new THREE.Vector3(1, 0.4, 0).normalize(), sun2 = new THREE.Vector3(1, 0.3, 0.2).normalize();

  it('Tatoo II beside Tatoo I: warmer, and by default 44 parts to its 56', () => {
    expect(TATOO.I.kelvin).toBe(5860);
    expect(TATOO.II.kelvin).toBe(3850);
    const { tint } = secondSun({ sun2 });
    expect(tint[0]).toBeGreaterThan(tint[1]);
    expect(tint[1]).toBeGreaterThan(tint[2]);
    expect(0.2126 * tint[0] + 0.7152 * tint[1] + 0.0722 * tint[2]).toBeCloseTo(44 / 56, 5);
    expect(secondSun({ sun: sun2 })).toBe(null);
    expect(secondSun({ sun2, sun2Colour: [1, 0.5, 0.25], sun2Weight: 2 }).tint).toEqual([2, 1, 0.5]);
    expect(secondSun({ suns: [sun, { dir: sun2, colour: new THREE.Color(1, 1, 1), weight: 0.5 }] }).tint).toEqual([0.5, 0.5, 0.5]);
  });

  it('update takes it, adds its sky light, and lets it go again', () => {
    const air = createAirNodes({ THREE, tsl }, EARTH);
    air.update({ up, altKm: 0.002, sun });
    const one = air.uniforms.sh.array[0].clone();
    expect(air.uniforms.on2.value).toBe(0);
    expect(air.sun2Colour.value.getHex()).toBe(0);
    const two = createAirNodes({ THREE, tsl }, EARTH);
    two.update({ up, altKm: 0.002, suns: [sun, sun2] });
    expect(two.uniforms.on2.value).toBe(1);
    expect(two.sun2Colour.value.r).toBeGreaterThan(two.sun2Colour.value.b);
    expect(two.uniforms.sh.array[0].x).toBeGreaterThan(one.x);
    expect(two.uniforms.sh.array[0].z).toBeGreaterThan(one.z);
    two.update({ up, altKm: 0.002, sun });
    expect(two.uniforms.on2.value).toBe(0);
    air.dispose();
    two.dispose();
  });
});

describe('the tables’ wiring', () => {
  const up = new THREE.Vector3(0, 1, 0), sun = new THREE.Vector3(1, 0.4, 0).normalize();
  it('T2 unless asked otherwise; redrawn when a sun’s height or the eye’s moves, not for the azimuth', () => {
    const air = createAirNodes({ THREE, tsl }, EARTH);
    expect(air.tables.passes.sky.w).toBe(192);
    expect(air.tables.passes.sky.h).toBe(216);
    expect(air.tables.passes.aerial.w).toBe(1024);
    air.update({ up, altKm: 0.002, sun });
    let n = 0;
    const invalidate = air.tables.passes.sky.invalidate.bind(air.tables.passes.sky);
    air.tables.passes.sky.invalidate = () => { n++; invalidate(); };
    air.update({ up, altKm: 0.002, sun });
    air.update({ up, altKm: 0.002, sun: sun.clone().applyAxisAngle(up, 0.4) });
    expect(n).toBe(0);
    air.update({ up, altKm: 0.002, sun: new THREE.Vector3(1, 0.2, 0).normalize() });
    air.update({ up, altKm: 2, sun: new THREE.Vector3(1, 0.2, 0).normalize() });
    expect(n).toBe(2);
    air.dispose();
    expect(createAirNodes({ THREE, tsl }, EARTH, { useT2: false }).tables).toBe(null);
  });
  it('transmittanceNode is a node', () => {
    const air = createAirNodes({ THREE, tsl }, EARTH);
    expect(air.transmittanceNode(tsl.float(0.002), tsl.float(0.5)).isNode).toBe(true);
    air.dispose();
  });
});
