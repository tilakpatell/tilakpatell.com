// The day’s light on the grounds: rules/clock.js’s light for the hour (and
// the weather’s cloud) put on the scene, the Road’s relight() (its
// module.js) for a clock instead of a ride. The sky takes it, the one light
// that casts is the sun by day and the moon by night (keyLight), the sky
// light’s colour is the haze’s and its ground the grounds’ green, the fog
// is the haze, the house look’s shade follows the light there is (and its
// edge widens under the moon: rules/clock.js’s edgeOf), and the eye opens a
// little at dusk as the Road’s does. set() is cheap enough for every frame,
// and the grounds call it every frame: the sun turns a quarter of a degree
// a second here, and stepped ten times a second every shadow’s edge on the
// grounds was drawn again in a new place ten times a second, a flicker.
//
//   createDaylight({ scene, renderer, house, sky, sun, hemi }) → {
//     set(light, { cold }),     the scene in that light (cold: the dementors’, 0…1, its shade drained toward grey)
//     follow(camera),           the key light kept over the camera (its shadow’s cascades fit there)
//     key,                      the last keyLight (dir, colour, intensity, moon)
//     eye,                      the eye’s exposure as last set (the hour’s times a ride’s grade)
//     dim(k),                   the key light and the sky light at k of the day's from the next set() (1: as they are)
//     grade({ tint, exposure }), from the next set(): the house shade times tint ([r, g, b]) and the eye at exposure of
//                               the hour's (grade() with nothing: as the hour has them)
//     dispose() }               the renderer’s exposure put back

import * as THREE from 'three';
import { edgeOf, keyLight, shadeOf, skyColour, skyLight } from '../rules/clock';

const GREEN = new THREE.Color(0x3d4a2c); // (the light up off the lawns and the forest, dimmed)
const COLD = new THREE.Color(0.42, 0.44, 0.47); // (the shade the dementors drain it toward)
const TINT = new THREE.Color();

// The day's sun held low and to the east-south-east, a golden-hour three-quarter key (hours of the day move it
// and warm it as before, but it never climbs into a flat overhead light): the castle's east and south fronts
// and every turret take it raking, their shadow sides fall to the cool haze. The sun's bearing is the clock's
// at the dawn and the dusk and this one by day; its height the clock's, squeezed toward a low gold.
//   goldenKey(l) → l with its sun (and the haze the sky is drawn with) moved; l itself if the sun is down
export const GOLDEN = { az: 1.2, tip: 0.07, squeeze: 0.4, warm: [1, 0.78, 0.52], haze: [0.9, 0.76, 0.64] };
const smooth01 = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
export function goldenKey(l) {
  if (l.base) return l; // (already moved: `base` is the clock's own light, which the shade and the sky light keep)
  const { az, el, colour } = l.sun;
  const d = smooth01((el - 0.03) / 0.2) * (1 - 0.55 * (l.cloud ?? 0));
  if (d <= 0) return l;
  const lower = el < GOLDEN.tip ? el : GOLDEN.tip + (el - GOLDEN.tip) * GOLDEN.squeeze;
  const mixTo = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  return {
    ...l,
    base: l,
    sun: { az: az + (GOLDEN.az - az) * d, el: el + (lower - el) * d, colour: mixTo(colour, GOLDEN.warm, d * 0.7) },
    // (the horizon's warm Mie glow: the haze the sky is drawn to is pale gold toward the sun by day)
    fog: { ...l.fog, colour: mixTo(l.fog.colour, GOLDEN.haze, d * 0.32) },
  };
}

export function createDaylight({ scene, renderer = null, house = null, sky = null, sun, hemi }) {
  const exposureWas = renderer?.toneMappingExposure ?? null;
  const base = exposureWas ?? 1;
  const dir = new THREE.Vector3(0, 1, 0);
  const shade = new THREE.Color();
  let key = null;
  let dimK = 1;
  let tint = [1, 1, 1];
  let gradeExposure = 1;
  let eye = 1;
  const fogColour = new THREE.Color();
  return {
    get key() {
      return key;
    },
    get eye() {
      return eye;
    },
    dir,
    // (`cold`: the dementors’ (Lane F’s), 0…1, the shade drained toward grey with it)
    set(light, { cold = 0 } = {}) {
      const l = goldenKey(light);
      const l0 = l.base ?? l;
      sky?.set(l);
      key = keyLight(l);
      dir.set(...key.dir).normalize();
      sun.color.setRGB(...key.colour);
      sun.intensity = key.intensity;
      hemi.intensity = skyLight(l0);
      // (the haze’s colour by day, a dim blue of its own by night: rules/clock.js’s skyColour)
      hemi.color.setRGB(...skyColour(l0));
      hemi.groundColor.copy(GREEN).multiplyScalar(0.45 + 0.55 * Math.min(1, Math.max(0, (l.sun.el + 0.1) / 0.4)));
      eye = l0.exposure * gradeExposure;
      if (renderer) renderer.toneMappingExposure = base * eye;
      if (scene.fog) {
        scene.fog.color.setRGB(...l.fog.colour);
        scene.fog.density = l.fog.density;
      }
      if (house) {
        const haze = scene.fog?.color ?? fogColour.setRGB(...l.fog.colour);
        house.sky({ low: haze, high: haze, sunDir: dir });
        house.light({ sun, hemi });
        house.set({ shadow: shade.setRGB(...shadeOf(l0, key)).multiply(TINT.setRGB(...tint)).lerp(COLD, cold * 0.85), edge: edgeOf(key) });
      }
      // (dimmed after the house has taken its measure of the full light, so what is lit by its own lamps,
      // the arrival's harbour and stair far under the grounds, is judged by the day's and not lifted)
      sun.intensity *= dimK;
      hemi.intensity *= dimK;
    },
    // (the arrival's sets under the rock: the moon and the sky reached into the cave on a tier without shadows)
    dim(k) {
      dimK = Math.min(1, Math.max(0, Number(k) || 0));
    },
    // (a mood over the hour's light, a ride's own: the arrival's night grade, world/arrival/grade.js)
    grade({ tint: t = [1, 1, 1], exposure = 1 } = {}) {
      tint = [...t];
      gradeExposure = exposure;
    },
    follow(camera) {
      sun.position.copy(camera.position).addScaledVector(dir, 120);
      sun.target.position.copy(camera.position);
      sun.target.updateMatrixWorld();
    },
    dispose() {
      if (renderer && exposureWas != null) renderer.toneMappingExposure = exposureWas;
    },
  };
}
