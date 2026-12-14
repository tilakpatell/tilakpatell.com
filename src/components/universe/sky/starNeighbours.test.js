import { expect, it, vi } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { createStarField } from './starField';
import { BAND_DRIFT, HEART, vantageAt } from './place';
import { PC_PER_DRIFT } from './catalogFrame';

const field = (level = 'ultra', universe = 12n) => createStarField({ level, universe });
const layer = sky => sky.points.getObjectByName('Astra stellar neighbours');

it('spends one draw beyond the survey on every tier, Astra’s 384 a cell, and none on a small screen', () => {
  for (const sky of [createStarField({ level: 'high', small: true }), createStarField({ level: 'low', small: true, compact: true }), createStarField({})]) {
    expect(layer(sky)).toBeUndefined();
    sky.dispose();
  }
  // (the scene calls every tier under High small; only a small screen, compact, goes without)
  const tiered = createStarField({ level: 'mid', small: true, compact: false, universe: 12n });
  expect(layer(tiered)).toBeDefined();
  tiered.dispose();
  for (const level of ['low', 'mid', 'high', 'ultra']) {
    const sky = field(level);
    const stars = layer(sky);
    expect(stars.visible).toBe(false);
    const home = vantageAt([0, 0, 0]);
    sky.setVantage(home);
    expect(stars.visible).toBe(true);
    sky.setVantage(home, .25);
    expect(stars.material.uniforms.uResidents.value.x).toBeCloseTo(home.band * .75);
    sky.setVantage(home, 1);
    expect(stars.visible).toBe(false);
    sky.setVantage(vantageAt(HEART));
    expect(stars.visible).toBe(true);
    expect(stars.geometry.attributes.position.count).toBe(125 * 384);
    expect(reservedIn(stars.material.vertexShader + stars.material.fragmentShader)).toEqual([]);
    expect(stars.material.depthWrite).toBe(false);
    expect(stars.material.uniforms.uResidents.value.y).toBeCloseTo(2);
    sky.setRatio(.5);
    expect(stars.material.uniforms.uDpr.value).toBe(.5);
    sky.setVantage(vantageAt([0, BAND_DRIFT * 3, 0]));
    expect(stars.visible).toBe(false);
    const drop = vi.spyOn(stars.geometry, 'dispose');
    const free = vi.spyOn(stars.material, 'dispose');
    sky.dispose();
    expect(drop).toHaveBeenCalledOnce();
    expect(free).toHaveBeenCalledOnce();
  }
});

it('crosses negative 40 parsec cells without changing the resident slot or losing the camera remainder', () => {
  const sky = field();
  const { uSector, uPc, uResidents } = layer(sky).material.uniforms;
  const code = [];
  for (const pc of [-40.00001, -40, -39.99999, 0, 40.01]) {
    const p = [...HEART];
    p[0] += pc / PC_PER_DRIFT * BAND_DRIFT;
    sky.setVantage(vantageAt(p));
    expect(uSector.value.x * 40 + uPc.value.x).toBeCloseTo(pc, 8);
    expect(uPc.value.x).toBeGreaterThanOrEqual(0);
    expect(uPc.value.x).toBeLessThan(40);
    code.push(uResidents.value.z);
  }
  expect(new Set(code).size).toBe(1);
  const pocket = field('ultra', 13n);
  pocket.setVantage(vantageAt(HEART));
  expect(layer(pocket).material.uniforms.uResidents.value.z).not.toBe(code[0]);
  expect(sky.targets(HEART)).toEqual([]);
  sky.dispose();
  pocket.dispose();
});
