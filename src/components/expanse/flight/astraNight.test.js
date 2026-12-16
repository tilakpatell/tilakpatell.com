import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { nightChart, nightLayers } from './astraNight';
import { skyLookOf, sunOver } from './skyLook';
import { createSky } from './sky';
import { starPlace, starOf } from './star';
import { planetSpecOf } from './planets';
import { orbitAt } from '../gen/orbits';
import { surveyGain } from '../../universe/shared/sky';
import { modAir } from './astraAir';

const world = planetSpecOf('e:1,0:0:3');
const source = starPlace(world);

describe('sky above a generated flight', () => {
  it('projects the local sun into the host system using the same view as the planet', () => {
    const { row, system } = source;
    const observer = row.centre ? orbitAt(row,0) : row.at;
    for (const at of [[1,0,0],[0,1,0],[0,0,-1]]) {
      const spec = { ...world, round: { ...world.round, at } };
      const chart = nightChart(spec,source);
      const axis = new Vector3(...chart.site.axis);
      const rotation = new Quaternion().setFromUnitVectors(axis, new Vector3(0,1,0));
      const actual = new Vector3(...system.at).sub(new Vector3(...observer)).normalize().applyQuaternion(rotation);
      expect(new Vector3(...sunOver(spec).dir).applyMatrix3(chart.eye).distanceTo(actual)).toBeLessThan(1e-8);
      expect(chart.eye.determinant()).toBeCloseTo(1,10);
    }
  });

  it('moves the star field smoothly with the observer and returns to the same view', () => {
    const chart = nightChart(world,source);
    const initial = chart.eye.clone();
    const r = world.round.radius;
    chart.update(Math.PI*r/2,0);
    const newUp = new Vector3(0,1,0).applyMatrix3(chart.eye);
    expect(newUp.distanceTo(new Vector3(1,0,0).applyMatrix3(initial))).toBeLessThan(1e-8);
    chart.update(50000,0);
    const first = chart.eye.clone();
    chart.update(50000.1,0);
    expect(chart.eye.elements.every((v,i) => Math.abs(v-first.elements[i])<1e-5)).toBe(true);
    chart.update(0,0);
    expect(chart.eye.equals(initial)).toBe(true);
  });

  it('omits the survey away from the home neighbourhood and on unsupported devices', () => {
    const chart = nightChart(world,source);
    const remote = planetSpecOf('e:-14,-20:2:1');
    const away = nightChart(remote,starPlace(remote));
    expect(surveyGain(chart.site)).toBeGreaterThan(0);
    expect(surveyGain(away.site)).toBe(0);
    expect(away.core.toArray()).not.toEqual(chart.core.toArray());
    expect(nightLayers(chart,{},'mid',true).defines.SKY_SURVEY).toBeUndefined();
    expect(nightLayers(away,{},'ultra',true).defines.SKY_SURVEY).toBeUndefined();
    expect(nightChart(planetSpecOf('hoth'),null)).toBeNull();
  });

  it('projects the orbit band in planet radii and uses the same twenty seed bits', () => {
    const row = { ...source.row, seed: 0x100001n, radius: 20, ringBand: { inner: 30, outer: 42 } };
    const chart = nightChart(world, { ...source, row });
    expect(chart.ring.toArray()).toEqual([1.5, 2.1, 1 / 1048576, 0]);
    const layer = nightLayers(chart, {}, 'mid', false, true);
    expect(layer.uniforms.asRing.value).toBe(chart.ring);
    expect(layer.uniforms.asRingAtlas).toBeUndefined();
    layer.dispose();
  });

  it('anchors weather relative to the true camera position through an origin shift', () => {
    const chart = nightChart(world,source);
    const look = skyLookOf(world,{ star:starOf(world,source) });
    const sky = createSky(look,{ tier:'high',chart });
    const { asEye, asDisc, asRay } = sky.mesh.material.uniforms;
    sky.tick(5,new Vector3(50017,720,247),[0,0,0]);
    const before = asEye.value.clone(), disc = asDisc.value.clone();
    sky.tick(5,new Vector3(17,720,247),[50000,0,0]);
    expect(before.equals(asEye.value)).toBe(true);
    expect(asEye.value.x).toBe(modAir(50017));
    expect(asDisc.value.equals(disc)).toBe(true);
    expect(asRay.value.toArray().slice(0,3)).toEqual(world.astra.ray);
    expect(sky.envMaterial.uniforms.asEye).toBe(asEye);
    sky.dispose();
    sky.mesh.geometry.dispose();
    sky.mesh.material.dispose();
    sky.envMaterial.dispose();
  });
});
