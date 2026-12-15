import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SKY, createStageSky } from './stageSky';

describe('the ship stage’s sky', () => {
  it('is held to the one picture’s photographed clear sky (the hand-off’s step 5)', () => {
    expect(SKY.high).toEqual([0.045, 0.12, 0.38]);
    expect(SKY.low).toEqual([0.42, 0.52, 0.68]);
    // (under the horizon darker than the sky low down, so a belly takes less than a back)
    for (let c = 0; c < 3; c++) expect(SKY.under[c]).toBeLessThan(SKY.low[c]);
  });

  it('is a dome the picture bakes, drawn as display colour, its warm side turned to the key', () => {
    const sky = createStageSky(new THREE.Vector3(1, 1, 0));
    expect(sky.material.side).toBe(THREE.BackSide);
    expect(sky.material.toneMapped).toBe(false);
    expect(sky.material.fragmentShader).toContain('#include <colorspace_fragment>');
    sky.aim(new THREE.Vector3(0, 2, -2));
    expect(sky.material.uniforms.uSun.value.toArray().map((v) => +v.toFixed(6))).toEqual([0, 0.707107, -0.707107]);
    sky.dispose();
  });
});
