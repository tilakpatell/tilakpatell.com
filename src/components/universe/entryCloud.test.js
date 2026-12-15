import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CLOUD_LIGHT, DECK, MARCH, NEAR, THICK, TWILIGHT, cloudGrainTexture, createEntryCloud, extinctionFor } from './entryCloud';
import { SUN, skyLight } from '../../lib/three/pictureRules';

const camera = (near) => {
  const c = new THREE.PerspectiveCamera(56, 16 / 9, near, 4000);
  c.position.set(1, 10.4, 1.2);
  c.lookAt(0, 10, 0);
  c.updateMatrixWorld();
  return c;
};
const ship = new THREE.Vector3(0, 10, 0);
const view = { pos: new THREE.Vector3(1, 10.4, 1.2), look: new THREE.Vector3(0, 10, 0), up: new THREE.Vector3(0, 1, 0) };

describe('the cloud’s medium', () => {
  it('turns a share of the light into the extinction that takes exactly that share over a span', () => {
    for (const [share, span] of [
      [0.5, 1],
      [0.95, 0.78],
      [0.36, 0.156],
    ]) {
      const s = extinctionFor(share, span);
      expect(Math.exp(-s * span)).toBeCloseTo(1 - share, 9);
    }
    expect(extinctionFor(0, 1)).toBe(0);
    // (a whole white-out is held short of infinite: the march stays finite, a ten-thousandth let through)
    expect(Math.exp(-extinctionFor(1, 1))).toBeCloseTo(1e-4, 9);
  });

  it('marches every level, fewer steps on the cheaper ones, never none', () => {
    const levels = ['low', 'mid', 'high', 'ultra'];
    for (const pass of ['far', 'near']) {
      const n = levels.map((l) => MARCH[pass][l]);
      expect(n.every((v) => v > 0)).toBe(true);
      expect([...n].sort((a, b) => a - b)).toEqual(n);
    }
    expect(createEntryCloud({ level: 'ultra' }).steps).toEqual({ far: 56, near: 12 });
    // (a touch screen at a level over mid marches as mid; Low stays Low's)
    expect(createEntryCloud({ level: 'high', small: true }).steps.far).toBe(MARCH.far.mid);
    expect(createEntryCloud({ level: 'low', small: true }).steps.far).toBe(MARCH.far.low);
  });

  it('holds its passes round the eye in the planet’s own frame: the near one inside the ship, the far one past it', () => {
    const cloud = createEntryCloud({ level: 'high', grain: cloudGrainTexture() });
    // (the planet's frame turned and scaled in the world, as the map turns it: the eye and the radii are its)
    const frame = new THREE.Group();
    frame.position.set(40, -12, 7);
    frame.rotation.set(0.2, 0.9, -0.1);
    frame.scale.setScalar(2);
    frame.add(cloud.far, cloud.near);
    frame.updateMatrixWorld(true);
    cloud.start({ colour: '#e9eef4' });
    cloud.update({ ship, size: 0.26, cam: view, fx: { cloud: 1, white: 0, murk: 0 } });
    const u = (m) => m.material.uniforms;
    for (const near of [0.004, 0.06, 0.3]) {
      const c = camera(near);
      c.position.copy(frame.localToWorld(view.pos.clone()));
      c.updateMatrixWorld();
      cloud.near.onBeforeRender(null, null, c);
      cloud.far.onBeforeRender(null, null, c);
      const gap = view.pos.distanceTo(ship);
      expect(u(cloud.far).uEye.value.distanceTo(view.pos)).toBeLessThan(1e-9);
      expect(u(cloud.near).uR.value).toBeCloseTo((near * 4) / 2, 9);
      expect(u(cloud.near).uR.value).toBeLessThan(gap);
      expect(u(cloud.far).uR.value).toBeGreaterThan(gap);
    }
    // (and the two spans meet where the far one starts: nothing marched twice, nothing missed)
    expect(u(cloud.near).uTo.value).toBe(u(cloud.far).uFrom.value);
    cloud.dispose();
  });

  it('keeps a dive held in its cloud inside the deck as the ship comes down', () => {
    const cloud = createEntryCloud({ level: 'mid' });
    const u = cloud.far.material.uniforms;
    cloud.update({ ship: new THREE.Vector3(0, 10, 0), size: 0.26, cam: view, fx: { cloud: 0.2 } });
    expect(u.uLo.value).toBeCloseTo(10 + DECK.low, 9);
    expect(u.uHi.value).toBeCloseTo(10 + DECK.high, 9);
    cloud.update({ ship: new THREE.Vector3(0, 9, 0), size: 0.26, cam: view, fx: { cloud: 1, murk: 0.95 } });
    expect(u.uLo.value).toBeLessThan(9);
    expect(u.uHi.value).toBeCloseTo(10 + DECK.high, 9);
    // (the murk sees its ship's few lengths into the cloud: by THICK.murkLengths past it, all but the
    // murk's share is gone; between the eye and the ship, only NEAR.murk of it, so the ship is seen)
    expect(Math.exp(-u.uMurk.value * 0.26 * THICK.murkLengths)).toBeCloseTo(0.05, 6);
    const n = cloud.near.material.uniforms;
    expect(Math.exp(-n.uMurk.value * n.uTo.value)).toBeCloseTo(1 - 0.95 * NEAR.murk, 6);
    expect(n.uDeckK.value).toBe(NEAR.deck);
    cloud.dispose();
  });

  it('lets through 1 − white between the eye and the ship, as the sheet over the lens did, and none at the whole', () => {
    const cloud = createEntryCloud({ level: 'mid' });
    const n = cloud.near.material.uniforms;
    for (const white of [0.36, 0.8, 1]) {
      cloud.update({ ship, size: 0.26, cam: view, fx: { cloud: 1, white } });
      expect(Math.exp(-n.uWhite.value * n.uTo.value)).toBeCloseTo(Math.max(1e-4, 1 - white), 6);
    }
    cloud.dispose();
  });

  it('goes dark past the terminator: the sun first, the sky’s light a little after, both soft', () => {
    for (const [a, b] of [TWILIGHT.sun, TWILIGHT.sky]) {
      expect(a).toBeLessThan(0);
      expect(b).toBeGreaterThan(0);
    }
    expect(TWILIGHT.sky[0]).toBeLessThan(TWILIGHT.sun[0]);
    // (and the shader is made with them: the shadow is drawn, not only stated)
    const frag = createEntryCloud({ level: 'mid' }).far.material.fragmentShader;
    expect(frag).toContain(`smoothstep(${TWILIGHT.sun[0].toFixed(2)}, ${TWILIGHT.sun[1].toFixed(2)}, day)`);
    expect(frag).toMatch(/sun \*= uSunCol \* lit;/);
  });

  it('is lit by the key the hull is, in the picture’s unit, and by the sky undone through the film', () => {
    const cloud = createEntryCloud({ level: 'mid' });
    const u = cloud.far.material.uniforms;
    // (with no key given, the full sun's white: SUN in the picture's unit)
    expect(u.uSunCol.value.r).toBeCloseTo(SUN * CLOUD_LIGHT.key, 9);
    // (a dim orange star's key: the cloud takes its colour and its strength, as the hull does)
    const key = new THREE.Color(1, 0.62, 0.35).multiplyScalar(0.9);
    cloud.update({ ship, size: 0.26, cam: view, fx: { cloud: 1 }, light: key });
    expect(u.uSunCol.value.toArray()).toEqual(key.clone().multiplyScalar(CLOUD_LIGHT.key).toArray());
    // (a thick deck lit square-on shows as a white face would, times a cloud's reflectance: three octaves at most)
    expect(SUN * CLOUD_LIGHT.key * 1.75).toBeCloseTo((0.75 * SUN) / Math.PI, 9);
    cloud.start({ colour: '#e9eef4' });
    const c = new THREE.Color('#e9eef4');
    expect(u.uSky.value.g).toBeCloseTo(skyLight(c.g) * CLOUD_LIGHT.sky, 9);
    cloud.dispose();
  });

  it('scatters more than once only where the medium is thick, and lets the sky down through the cloud above', () => {
    const frag = createEntryCloud({ level: 'mid' }).far.material.fragmentShader;
    expect(frag).toMatch(/\(k == 0 \? 1\.0 : thick\)/);
    expect(frag).toMatch(/vec3 sky = uSky \* exp\(-over\) \* dusk;/);
  });

  it('shows nothing with no cloud, murk or white, and the deck begins again', () => {
    const cloud = createEntryCloud({ level: 'mid' });
    cloud.update({ ship, size: 0.26, cam: view, fx: { cloud: 0, white: 0 } });
    expect(cloud.far.visible || cloud.near.visible).toBe(false);
    cloud.update({ ship, size: 0.26, cam: view, fx: { cloud: 0, white: 0.2 } });
    expect(cloud.far.visible && cloud.near.visible).toBe(true);
    cloud.dispose();
  });
});
