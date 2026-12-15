// The planet flight's sky dome as the fifty roster planets have always had
// it: the horizon's colour below and a gradient to the zenith above, and over
// it a galaxy world's own suns (Tatooine's two). Lifted out of ./scene.js
// string for string (fixtures/skyDome.json holds the shader); a generated
// planet has a sky of its own (./sky.js), so its clouds, rings and moons are
// no longer spliced in here.
//
//   SKY_R → m: the dome's radius, inside the camera's far plane
//   sunDirOf({ az, el }) → Vector3: a sun's way, as its ground has it
//   skyDome(low, high, look, shown) → Mesh, round the camera: with a `look`, its
//     suns (SKY_SUNS) over the gradient; with none, the dome as it always was;
//     with `shown` ({ value }: the exposure of a frame of scene light the dome
//     is drawn into, mapped by a later pass), the light that maps to its
//     colours (lib/three/light/develop.js), so a sun's white is bright enough
//     to glow

import * as THREE from 'three';
import { LIGHT_GLSL } from '../../../lib/three/light/develop';

export const SKY_R = 40000; // m: inside the camera's far plane, round the camera

// the sky: the horizon colour below, a gradient to the zenith above
const SKY_VERT = /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`;
const SKY_FRAG = /* glsl */ `
      uniform vec3 uLow;
      uniform vec3 uHigh;
      varying vec3 vDir;
      void main() {
        float t = smoothstep(-0.02, 0.45, vDir.y);
        gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);
        #include <colorspace_fragment>
      }`;
// what a world's own suns add, spliced in only when it has them, so the rest
// of the fifty's dome is the string it always was
const LOOK_PARS = /* glsl */ `
      #ifdef SKY_SUNS
      uniform vec4 uSuns[3];
      uniform vec3 uSunColours[3];
      uniform int uSunCount;
      #endif`;
const LOOK_MAIN = /* glsl */ `vec3 dir = normalize(vDir);
        vec3 c = mix(uLow, uHigh, t);
        #ifdef SKY_SUNS
        // the world's own suns (Tatooine's two): a disc each, white-hot in the
        // middle, and a glow round it that fades into the sky
        for (int i = 0; i < 3; i++) {
          if (i >= uSunCount) break;
          float d = acos(clamp(dot(dir, uSuns[i].xyz), -1.0, 1.0)) / uSuns[i].w;
          c += uSunColours[i] * (smoothstep(1.05, 0.9, d) * 1.6 + exp(-d * 0.55) * 0.22) * smoothstep(-0.05, 0.02, dir.y);
        }
        #endif
        gl_FragColor = vec4(c, 1.0);`;

// with a `look`, its suns (SKY_SUNS) over the gradient; with none, the dome as it always was
// (a sun's { az, el } in radians, its ground's: skyDome.js's dirOf, x east of north by az, y up)
export const sunDirOf = ({ az, el }) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
export function skyDome(low, high, look = null, shown = null) {
  const uniforms = { uLow: { value: new THREE.Color(low) }, uHigh: { value: new THREE.Color(high) }, ...(shown ? { uShown: shown } : {}) };
  const defines = {};
  if (look?.suns?.length) {
    defines.SKY_SUNS = '';
    const suns = [0, 1, 2].map((i) => look.suns[i]);
    uniforms.uSuns = { value: suns.map((u) => (u ? new THREE.Vector4(...sunDirOf(u).toArray(), Math.max(0.006, u.size)) : new THREE.Vector4(0, 1, 0, 1))) };
    uniforms.uSunColours = { value: suns.map((u) => new THREE.Color(u?.color ?? '#000000')) };
    uniforms.uSunCount = { value: Math.min(3, look.suns.length) };
  }
  const painted = look ? SKY_FRAG.replace('varying vec3 vDir;', `varying vec3 vDir;${LOOK_PARS}`).replace('gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);', LOOK_MAIN) : SKY_FRAG;
  // (the dome's colours are linear: three's encode after them is none in a frame of scene light)
  const fragmentShader = shown ? painted.replace('void main()', `uniform float uShown;${LIGHT_GLSL}\n      void main()`).replace('#include <colorspace_fragment>', 'gl_FragColor.rgb = displayLight(gl_FragColor.rgb, uShown);') : painted;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    ...(look ? { defines } : {}),
    vertexShader: SKY_VERT,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
