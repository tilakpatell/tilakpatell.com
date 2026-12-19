// The grounds' own sky as the light the lit models take from it, on High
// and Ultra: the dome (sky.js's `plainAt`, the sky without the sun's and the
// moon's discs, whose light the key light already gives) drawn into a small
// cube, the grounds' green under the horizon, set as the scene's
// environment. Where there was none, the models that answer an environment
// (the placed buildings, the cast, the station's train: three's standard
// material) took only the hemisphere's two colours; now the sky's own blue
// overhead, its haze round the horizon and a low sun's warmth on one side,
// and a reflection of it in what is smooth. The house look's Lambert and
// Phong (the castle, the ground) take no environment and are as they were.
//
// lib/three/skyEnv.js's createSkyEnv bakes on the classic renderer (its
// WebGLCubeRenderTarget and PMREMGenerator); the grounds draw on the node
// renderer, which filters a cube render target for every roughness itself
// (PMREMNode, as lib/three/light/sky.js's envTexture has it), so the bake is
// that, throttled by skyEnv.js's own rule (skyEnvDue: a step of the day and
// a wait between, at once for a jump), and at once when the weather's cover
// or murk moves. Never every frame. A room going in turns the environment's
// strength to nothing (a room is lit by its own lamps; the strength is a
// uniform, so no material links again, where taking the texture away would
// have re-made every standard material's program under the room's veil);
// coming out turns it back up. Another's environment is left alone.
//
//   SKY_LIGHT: { size, intensity, step, minMs, big, weather }
//   skyLightFor(tier) → whether the tier takes it (High and Ultra)
//   weatherMoved(last, light) → whether the cover or the murk moved enough for a bake (pure)
//   createSkyLight({ renderer, scene, sky, tier }) → null on Mid and Low, else {
//     bake(light, { day, ground, now, force }) → whether it baked (`day`: the hour as a share of the day, 0…1;
//       `ground`: [r, g, b], the colour under the horizon), indoors(on), texture, info() → { bakes }, dispose() }

import * as THREE from 'three';
import { CubeRenderTarget, MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, mix, normalize, positionLocal, smoothstep, uniform } from 'three/tsl';
import { skyEnvDue } from '../../../lib/three/skyEnv';

export const SKY_LIGHT = {
  size: 64, // texels a face: a sky's light is soft; the reflection of it, rough
  // (the scene's environmentIntensity: the hemisphere's light stays, so this is what the sky adds over it:
  // the blue overhead against the haze round the horizon, and a reflection. Kept to a small share, 0.12 to 0.26
  // outdoors by day, and 0.08 to 0.16 at night and under a roof: at 0.45 it washed the stone flat)
  intensity: 0.24,
  night: 0.12,
  inside: 0.08,
  step: 1 / 288, // of a day between bakes (five minutes of the world's clock, five seconds of a visit)
  minMs: 2000,
  big: 1 / 48, // of a day: a jump (half an hour asked for) bakes at once
  weather: 0.05, // the cover's or the murk's move that bakes at once
};

export const skyLightFor = (tier) => tier === 'high' || tier === 'ultra';

export function weatherMoved(last, light) {
  if (!last) return true;
  return Math.abs((light.cloud ?? 0) - last.cloud) >= SKY_LIGHT.weather || Math.abs((light.murk ?? 0) - last.murk) >= SKY_LIGHT.weather;
}

export function createSkyLight({ renderer, scene, sky, tier = 'high' } = {}) {
  if (!skyLightFor(tier) || !renderer || !scene || !sky?.plainAt) return null;
  const target = new CubeRenderTarget(SKY_LIGHT.size, { type: THREE.HalfFloatType });
  const camera = new THREE.CubeCamera(0.1, 10, target);
  const domeScene = new THREE.Scene();
  const uGround = uniform(new THREE.Color(0.1, 0.12, 0.07));
  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = Fn(() => {
    const d = normalize(positionLocal);
    // (the ground under the horizon, the sky's haze easing into it over a few degrees)
    return mix(uGround, sky.plainAt(d), smoothstep(-0.06, 0.02, d.y));
  })();
  const geometry = new THREE.SphereGeometry(5, 32, 16);
  domeScene.add(new THREE.Mesh(geometry, material), camera);
  const texture = target.texture;
  const was = { environment: scene.environment, intensity: scene.environmentIntensity };
  let last = null;
  let lastWeather = null;
  let bakes = 0;
  let inside = false;
  let dark = false; // (the sun well under the horizon as last baked)
  const level = () => (inside ? SKY_LIGHT.inside : dark ? SKY_LIGHT.night : SKY_LIGHT.intensity);
  return {
    texture,
    bake(light, { day = 0, ground = null, now = 0, force = false } = {}) {
      const due = force || weatherMoved(lastWeather, light) || skyEnvDue(last, day, now, { step: SKY_LIGHT.step, period: 1, minMs: SKY_LIGHT.minMs, big: SKY_LIGHT.big });
      if (!due) return false;
      if (ground) uGround.value.setRGB(ground[0], ground[1], ground[2]);
      camera.update(renderer, domeScene);
      texture.needsPMREMUpdate = true;
      last = { value: day, at: now };
      lastWeather = { cloud: light.cloud ?? 0, murk: light.murk ?? 0 };
      bakes += 1;
      dark = (light.sun?.el ?? 1) < -0.05;
      if (scene.environment == null) scene.environment = texture;
      if (scene.environment === texture) scene.environmentIntensity = level();
      return true;
    },
    indoors(on) {
      inside = Boolean(on);
      if (scene.environment === texture) scene.environmentIntensity = level();
    },
    info: () => ({ bakes }),
    dispose() {
      if (scene.environment === texture) {
        scene.environment = was.environment;
        scene.environmentIntensity = was.intensity ?? 1;
      }
      target.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
