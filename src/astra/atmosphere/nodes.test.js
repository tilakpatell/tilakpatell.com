import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import * as tsl from 'three/tsl';
import { EARTH } from './medium.js';
import { multiScatterLUT, sunTransmittance, transmittanceLUT } from './sky.js';
import { skyLightSH } from './skylight.js';
import { AIR_LEVELS, createAirNodes } from './nodes.js';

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
