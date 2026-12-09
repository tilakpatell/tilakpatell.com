// The cabin rig's lights (rig.js says what they are each frame): a key and a
// fill, directional, a sky-and-floor hemisphere, and the practicals, point
// lights at the lamps that are really there, as many as the tier lights.
//
//   createRigLights({ kind, tier, lamps, over, shadows }) → { group, look,
//     apply(input), lamps (the lit ones), dispose() }
//   lamps: [{ at: [x, y, z], range, share }] (where each lamp is, how far it
//   reaches and its share of the look's strength), most important first;
//   over: the station's own look (its glass), laid on the ship's (rig.js's lookOf)
//   apply(input): rig.js's stepRig input; the state set is returned

import * as THREE from 'three';
import { lookOf, practicalsFor, stepRig } from './rig';

export function createRigLights({ kind, tier = 'mid', lamps = [], over = null, shadows = false } = {}) {
  const look = lookOf(kind, over);
  const group = new THREE.Group();
  group.name = 'cabin-rig';
  const key = new THREE.DirectionalLight(0xffffff, 0);
  const fill = new THREE.DirectionalLight(0xffffff, 0);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0);
  key.castShadow = Boolean(shadows);
  if (key.castShadow) {
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.05;
    key.shadow.camera.far = 6;
    for (const side of ['left', 'bottom']) key.shadow.camera[side] = -1.4;
    for (const side of ['right', 'top']) key.shadow.camera[side] = 1.4;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
  }
  group.add(key, key.target, fill, fill.target, hemi);
  const lit = lamps.slice(0, practicalsFor(tier, lamps.length)).map((lamp) => {
    const light = new THREE.PointLight(0xffffff, 0, lamp.range ?? 2.2, 2);
    light.position.set(...lamp.at);
    group.add(light);
    return { light, share: lamp.share ?? 1, accent: Boolean(lamp.accent) };
  });
  let was = null;
  const colour = new THREE.Color();
  return {
    group,
    look,
    lamps: lit,
    apply(input) {
      const s = stepRig(was, input, look);
      was = s;
      key.position.set(...s.key.dir).multiplyScalar(4);
      key.color.setRGB(...s.key.colour);
      key.intensity = s.key.intensity;
      fill.position.set(...s.fill.dir).multiplyScalar(4);
      fill.color.setRGB(...s.fill.colour);
      fill.intensity = s.fill.intensity;
      hemi.color.setRGB(...s.hemi.sky);
      hemi.groundColor.setRGB(...s.hemi.ground);
      hemi.intensity = s.hemi.intensity;
      for (const lamp of lit) {
        // (an instrument's lamp keeps the look's accent, unless the alarm's pulsing)
        const c = lamp.accent && s.practical.accent && s.alarm < 0.05 ? s.practical.accent : s.practical.colour;
        lamp.light.color.copy(colour.setRGB(...c));
        lamp.light.intensity = s.practical.intensity * lamp.share;
      }
      return s;
    },
    dispose() {
      key.shadow?.map?.dispose();
      group.removeFromParent();
    },
  };
}
