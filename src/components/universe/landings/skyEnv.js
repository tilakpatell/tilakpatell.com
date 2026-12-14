// The sky as a light on a landing, made: the environment everything on the
// ground reflects and is lit by while you are on foot by day (./skyLight.js
// has the rules and the why). A dome in the landing's own zenith and horizon
// colours with its sun's glow where the sun stands, and under the horizon
// the ground's colour in the light that falls on it, drawn into a PMREM at
// the size the space's is made at (../spaceEnvironment.js's, fromScene's own
// 256), so wearing one for the other compiles no material again. It is made
// in the map's axes, as the space's is, and turns with the map as that does
// (scene.js's environmentRotation).
//
// It is made as you step out and again only as the sky moves far enough to
// show (skyChanged: a walk round the planet, the sun going down), never
// more than once a second; every quality level gets it, the same size.
//
//   createSkyEnv(renderer) → { make(state) → a PMREM render target (yours to dispose), dispose() }
//     state: skyLight.js's skyState
//   createSkyLight({ renderer, scene, space, make? }) → { step(sky, { key, ground, dt }) → on, state(), dispose() }
//     sky: the foot scene's `sky` ({ day, sun, up, colours }) or null; key: the key light's whole
//     strength; ground: the ground's colour (linear [r, g, b]); space(): the space's environment
//     texture as it is now, put back (at strength 1) when the day sky is gone;
//     state(): { on, level, made } for a check; make: a test's maker

import * as THREE from 'three';
import { SKY_LIGHT, bounceOf, skyChanged, skyLevel, skyState } from './skyLight';

const VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// (the dome as ./sky.js draws it, less the sun's disc: a disc of a few
// texels would only ring in the blur; its glow is what lights)
const FRAG = `
uniform vec3 uUp;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uGround;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float e = dot(d, uUp);
  vec3 sky = mix(uZenith, uHorizon, pow(1.0 - clamp(e, 0.0, 1.0), 5.0));
  float s = max(dot(d, uSunDir), 0.0);
  sky += uSun * (pow(s, 48.0) * 2.0 + pow(s, 12.0) * 0.35 + pow(s, 3.0) * 0.08);
  // (the ground from a little under the horizon, the horizon's own colour between)
  vec3 col = mix(uGround, sky, smoothstep(-0.08, 0.0, e));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSkyEnv(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const uniforms = {
    uUp: { value: new THREE.Vector3(0, 1, 0) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false });
  const geometry = new THREE.SphereGeometry(10, 32, 16);
  const dome = new THREE.Mesh(geometry, material);
  dome.frustumCulled = false;
  const room = new THREE.Scene();
  room.add(dome);
  return {
    make(state) {
      const { colours, up, sun } = state;
      uniforms.uUp.value.set(...up).normalize();
      uniforms.uSunDir.value.set(...sun).normalize();
      uniforms.uZenith.value.setRGB(...colours.zenith);
      uniforms.uHorizon.value.setRGB(...colours.horizon);
      uniforms.uSun.value.setRGB(...colours.sun);
      uniforms.uGround.value.setRGB(...bounceOf(state.ground, colours, uniforms.uUp.value.dot(uniforms.uSunDir.value)));
      return pmrem.fromScene(room, 0.02, 0.1, 100);
    },
    dispose() {
      pmrem.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createSkyLight({ renderer, scene, space, make = null }) {
  let maker = make;
  let target = null;
  let last = null;
  let wait = 0;
  let on = false;
  let level = 1;
  let made = 0;
  const off = () => {
    if (!on) return false;
    scene.environment = space();
    scene.environmentIntensity = level = 1;
    on = false;
    return false;
  };
  return {
    step(sky, { key = 1, ground = [0.3, 0.3, 0.3], dt = 0 } = {}) {
      wait -= dt;
      if (!sky?.colours || !sky.up || !sky.sun || !(sky.day > SKY_LIGHT.from)) return off();
      if (!target || wait <= 0) {
        const next = skyState(sky, ground);
        if (skyChanged(last, next)) {
          maker ??= createSkyEnv(renderer);
          const fresh = maker.make(next);
          target?.dispose();
          target = fresh;
          last = next;
          made++;
          wait = SKY_LIGHT.every;
        }
      }
      scene.environment = target.texture;
      scene.environmentIntensity = level = skyLevel(last.colours, key, sky.day);
      on = true;
      return true;
    },
    state: () => ({ on, level, made }),
    dispose() {
      off();
      target?.dispose();
      target = null;
      if (maker !== make) maker?.dispose();
      maker = null;
    },
  };
}
