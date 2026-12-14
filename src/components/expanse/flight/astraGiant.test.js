import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cloudWorld } from './astraGiant';
import { planetSpecOf } from './planets';
import { createFlightScene } from './scene';
import { createGround } from './ground';
import { createWonders } from './wonderScene';
import { STRIP } from './look';

const spec = planetSpecOf('e:1,0:3:2');
const ship = { x: 121, y: 320, z: -72, yaw: 0, pitch: 0, roll: 0, speed: 140 };

describe('an Astra giant’s pressure deck', () => {
  it('shares its advancing weather with the reflection bake and tracks the moving origin', () => {
    expect(cloudWorld(spec)).toBe(true);
    expect(cloudWorld(planetSpecOf('hoth'))).toBe(false);
    const view = createFlightScene({ spec, palette: STRIP, tier: 'high' });
    const m = view.sky.material;
    expect(m.defines.AS_STEPS).toBe(21);
    expect(m.defines.AS_GIANT).toBe(1);
    expect(view.envSky.uniforms.asEye).toBe(m.uniforms.asEye);
    expect(m.fragmentShader).toContain('asStormLight(dir');
    const at = [110,0,-53];
    view.place(ship,at,.5);
    const u = m.uniforms;
    expect(u.asEye.value.toArray()).toEqual([view.camera.position.x+at[0],view.camera.position.z+at[2],view.camera.position.y,0]);
    expect(u.uNight.value.w).toBe(.5);
    expect(u.asWind.value.x).toBe(spec.astra.jet);
    view.dispose();
  });

  it('retains the streamed height model without covering a soft planet in dirt', () => {
    const rt = { workers: { define() {} } };
    const ground = createGround(new THREE.Scene(), { rt, spec, tier: 'mid', palette: STRIP });
    expect(ground.materials[0].visible).toBe(false);
    expect(typeof ground.heightUnder).toBe('function');
    ground.dispose();
  });

  it('keeps the cloud heaps traversable with animated translucent vapour', () => {
    const root = new THREE.Group();
    const w = createWonders(root, { spec, heightAt: () => 0, tier: 'mid', load: null });
    w.update(ship,.5);
    const m = root.getObjectByName('wonder-isle-cloud').material;
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    m.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('texture2D(asVapour');
    expect(shader.uniforms.asGust.value).toBe(.5);
    w.update(ship,.25);
    expect(shader.uniforms.asGust.value).toBe(.75);
    const light = root.getObjectByName('wonder-orb-glow').material;
    const halo = root.getObjectByName('wonder-orb-steam').material;
    expect(light.depthWrite).toBe(false);
    const fog = { ...THREE.ShaderLib.basic, uniforms: {} };
    halo.onBeforeCompile(fog);
    expect(fog.vertexShader).toContain('asBeacon = vec2');
    expect(fog.fragmentShader).toContain('1240.,asBeacon.y');
    w.dispose();
  });
});
