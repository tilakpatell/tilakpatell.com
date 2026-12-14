// The sky at the End of Time (the design, §4.4): violet and indigo, nebula
// cloud lit from within, and to the north the glow of the tree of every
// timeline, green and gold, which is the key light; below the shelf the
// storm of the Void, seen from above. The dome is the one sphere a scene may
// make (§4.6, rule 2: "the sky's dome").
//
//   createSky({ tier }) → { group, lights: { key, fill, hall }, uniforms: { time }, follow(camera) }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, color, float, max, mix, mx_fractal_noise_float, normalize, positionLocal, pow, smoothstep, uniform, vec3 } from 'three/tsl';
import { PLAN, RISE } from '../rules/plan';

const DEEP = new THREE.Color('#0b0618');
const VIOLET = new THREE.Color('#3a1d6e');
const INDIGO = new THREE.Color('#1b1f5c');
const TREE = new THREE.Color('#b8e08a');
const GOLD = new THREE.Color('#ffd37a');
const STORM = new THREE.Color('#2a0f3c');

export function createSky({ tier = 'high' } = {}) {
  const time = uniform(0);
  const group = new THREE.Group();
  group.name = 'sky';

  const d = normalize(positionLocal);
  const up = d.y;
  // the nebula: slow folds of cloud, brighter where they are thick
  const p = d.mul(2.2).add(vec3(time.mul(0.004), 0, 0));
  const cloud = mx_fractal_noise_float(p, 5, 2.0, 0.5).mul(0.5).add(0.5);
  const thick = smoothstep(0.45, 0.85, cloud);
  const base = mix(color(DEEP), mix(color(INDIGO), color(VIOLET), cloud), smoothstep(-0.2, 0.6, up));
  // the tree to the north (−z): a column of green-gold light rising out of the cloud below
  const north = max(float(0), d.z.negate());
  const column = pow(max(float(0), float(1).sub(abs(d.x).mul(2.4))), float(3)).mul(pow(north, float(1.5)));
  const tree = mix(color(TREE), color(GOLD), smoothstep(0.1, 0.7, up)).mul(column.mul(1.6).add(thick.mul(north).mul(0.25)));
  // the Void's storm below the horizon: dark, its cloud lit violet now and then
  const below = smoothstep(0.05, -0.35, up);
  const storm = mix(base, color(STORM).mul(cloud.mul(1.4)), below);
  // a few far stars in the thin parts
  const stars = smoothstep(0.985, 1.0, mx_fractal_noise_float(d.mul(180), 1, 2, 0.5).mul(0.5).add(0.5)).mul(float(1).sub(thick)).mul(smoothstep(0.0, 0.3, up));
  const material = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = storm.add(thick.mul(color(VIOLET)).mul(0.35)).add(tree).add(vec3(stars));
  // effect: the sky's dome (§4.6, rule 2)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), material);
  dome.scale.setScalar(1800);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  group.add(dome);

  // the light: from the tree in the north and high, a pale gold barely touched with its green (a
  // green key turned the black rock olive), the storm's violet as fill
  const key = new THREE.DirectionalLight(new THREE.Color('#ece6cf'), 2.4);
  key.position.set(-30, 160, -260);
  key.target.position.set(0, RISE, PLAN.doors.z / 2);
  const shadows = tier !== 'low';
  key.castShadow = shadows;
  if (shadows) {
    const size = tier === 'mid' ? 1024 : 2048;
    key.shadow.mapSize.set(size, size);
    const cam = key.shadow.camera;
    cam.left = -70;
    cam.right = 70;
    cam.top = 70;
    cam.bottom = -70;
    cam.near = 10;
    cam.far = 600;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.6;
  }
  const fill = new THREE.HemisphereLight(new THREE.Color('#6b4fb0'), new THREE.Color('#1a0d2a'), 0.9);
  // the storm's glow from the south, low and without a shadow: the key is behind
  // the carved front (the tree is north of it), and with the hemisphere alone
  // its face toward the causeway read as a black wall
  const south = new THREE.DirectionalLight(new THREE.Color('#a48fd8'), 1.1);
  south.position.set(50, 70, 140);
  // the hall's own: the vein's warmth low, and shafts from the clerestory
  const hall = new THREE.Group();
  const glow = new THREE.PointLight(GOLD, 120, 40, 1.6);
  glow.position.set(PLAN.dial.x, RISE + 3, PLAN.dial.z);
  hall.add(glow);
  for (const z of [PLAN.doors.z - 14, PLAN.doors.z - 44]) {
    const shaft = new THREE.SpotLight(new THREE.Color('#cfe6b8'), 900, 60, 0.32, 0.6, 1.5);
    shaft.position.set(-6, RISE + PLAN.hall.height - 1, z);
    shaft.target.position.set(2, RISE, z - 4);
    hall.add(shaft, shaft.target);
  }
  group.add(key, key.target, fill, south, hall);

  return {
    group,
    lights: { key, fill, hall },
    uniforms: { time },
    // the dome round the eye; the sun's shadow box round the player
    follow(camera, at) {
      dome.position.copy(camera.position);
      if (at && shadows) {
        key.target.position.set(at.x, at.y, at.z);
        key.position.set(at.x - 30, at.y + 160, at.z - 260);
        key.target.updateMatrixWorld();
      }
    },
  };
}

// the fog: violet, thin, so the far rocks sink into the cloud
export const fogOf = () => new THREE.FogExp2(new THREE.Color('#24123f'), 0.0032);
