// The portal gun's shot, drawn (gunPortal.js has the numbers, scene.js flies
// it): a flash at the ship's nose and a green bolt out of it, a hot head
// with a tail that thins behind it, then a flash where it lands and the
// portal splatting open there, upright across the way the ship's flying (not
// turned to the camera: it's a door, flown through), the show's swirl
// (lib/three/rickPortal.js) on both faces, a green haze round it, a
// ring of goo thrown off as it opens, and flecks spiralling in. All shaders.
//
// The goo is a door you can't see through: a disc just behind it writes the
// depth (drawn before anything solid), so a ship that flies in goes into it
// nose first and is gone, rather than showing whole through the swirl.
//
// createGunPortal(parent) → { fire(ship), stand(at, normal), update(dt), shut(), spot, age, open, dispose() }
//   stand(at, normal): one stood open at `at` with no shot (`normal` the way into it), as a way out of somewhere

import * as THREE from 'three';
import { GUN, gunOpen, gunSpot } from './gunPortal';
import { RICK_PORTAL_GLSL, RICK_PORTAL_OUTPUT, RICK_PORTAL_REACH } from '../../lib/three/rickPortal';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const PAD = 1.35; // the swirl's square, past its rim (the haze and the lumps)
// The RV's Blue Sky uses the same opening, with the greens shifted to ice blue.
const PALETTE = `uniform float uBlue;
vec3 palette(vec3 c) { return mix(c, c.brg, uBlue); }`;
const SWIRL_FRAG = `
${PALETTE}
uniform float uTime;
uniform float uOpen;
uniform float uSeed;
varying vec2 vUv;
${RICK_PORTAL_GLSL}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * ${RICK_PORTAL_REACH};
  vec4 c = portalLinear(p, uTime, uOpen, uSeed);
  if (c.a < 0.004) discard;
  gl_FragColor = vec4(palette(c.rgb), c.a);
  ${RICK_PORTAL_OUTPUT}
}`;
const HAZE_FRAG = `
${PALETTE}
uniform float uOpen;
uniform float uTime;
varying vec2 vUv;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float a = (exp(-r * r * 6.0) * 0.5 + exp(-r * r * 22.0) * 0.35) * uOpen * (0.85 + 0.15 * sin(uTime * 2.3));
  gl_FragColor = vec4(palette(vec3(0.4, 1.0, 0.45)) * a, a);
}`;
// the goo thrown off as it splats: a ring going out and thinning
const SPLAT_FRAG = `
${PALETTE}
uniform float uK;
varying vec2 vUv;
float h(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  vec2 o = vUv * 2.0 - 1.0;
  float r = length(o);
  float a = atan(o.y, o.x);
  float lump = 0.06 * sin(a * 7.0 + 1.3) + 0.04 * sin(a * 13.0);
  float at = mix(0.35, 0.95, uK) + lump * uK;
  float w = mix(0.1, 0.02, uK);
  float c = smoothstep(w, 0.0, abs(r - at)) * (1.0 - uK);
  // and drops flung off it
  for (int i = 0; i < 10; i++) {
    float f = float(i);
    float aa = h(f * 4.7) * 6.2832;
    vec2 p = vec2(cos(aa), sin(aa)) * (at + 0.05 + h(f) * 0.12 * uK);
    c += exp(-dot(o - p, o - p) * 900.0) * (1.0 - uK);
  }
  gl_FragColor = vec4(palette(vec3(0.6, 1.0, 0.35)) * c, c);
}`;
// the bolt's tail: hot at the head, thinning and fading behind it, soft at
// both ends (vUv.y 0 is the head, 1 the end of the tail)
const BOLT_FRAG = `
${PALETTE}
varying vec2 vUv;
void main() {
  float along = vUv.y;
  float across = (vUv.x * 2.0 - 1.0) / mix(1.0, 0.25, along);
  float c = exp(-across * across * 4.0) * pow(1.0 - along, 1.6) * smoothstep(0.0, 0.06, along);
  vec3 col = mix(vec3(0.3, 1.0, 0.35), vec3(0.95, 1.0, 0.85), exp(-across * across * 18.0) * (1.0 - along));
  gl_FragColor = vec4(palette(col) * c, c);
}`;
// a round glow, white-hot in the middle (the bolt's head, the flash at the
// nose, the flash where it lands): drawn facing the camera
const SPOT_FRAG = `
${PALETTE}
uniform float uK;
varying vec2 vUv;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float c = (exp(-r * r * 9.0) + exp(-r * r * 40.0) * 1.5) * smoothstep(1.0, 0.7, r) * uK;
  vec3 col = mix(vec3(0.35, 1.0, 0.4), vec3(1.0), exp(-r * r * 30.0));
  gl_FragColor = vec4(palette(col) * c, c);
}`;
const SPOT_VERT = `varying vec2 vUv;
void main() {
  vUv = uv;
  // a quad that faces the camera, its size the object's scale
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float s = length(modelMatrix[0].xyz);
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;

const shader = (frag, uniforms, extra = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra });
const glow = (frag, uniforms, extra = {}) => shader(frag, uniforms, { blending: THREE.AdditiveBlending, toneMapped: false, ...extra });
const BOLT_LONG = 1.4; // the tail's length at most (the cruiser's 0.26 long)
const BOLT_WIDE = 0.07;

export function createGunPortal(parent) {
  const group = new THREE.Group();
  group.name = 'gun-portal';
  group.visible = false;
  parent.add(group);

  const S = GUN.r * 2 * PAD;
  const uBlue = { value: 0 };
  const swirlMat = shader(SWIRL_FRAG, { uBlue, uTime: { value: 0 }, uOpen: { value: 0 }, uSeed: { value: 0 } }, { premultipliedAlpha: true });
  const hazeMat = glow(HAZE_FRAG, { uBlue, uOpen: { value: 0 }, uTime: { value: 0 } });
  const splatMat = glow(SPLAT_FRAG, { uBlue, uK: { value: 1 } });
  const boltMat = glow(BOLT_FRAG, { uBlue });
  const faceSize = GUN.r * 2 * RICK_PORTAL_REACH;
  const swirl = new THREE.Mesh(new THREE.PlaneGeometry(faceSize, faceSize), swirlMat);
  swirl.renderOrder = 4;
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(S * 2.6, S * 2.6), hazeMat);
  haze.renderOrder = 3;
  const splat = new THREE.Mesh(new THREE.PlaneGeometry(S * 1.6, S * 1.6), splatMat);
  splat.renderOrder = 5;
  // the door's depth: a disc inside the goo's lumpy lip, a hair behind it,
  // drawn first and only into the depth, so what's past it is hidden (from
  // the ship's side alone: from behind, the swirl's back is all there is)
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
  const mask = new THREE.Mesh(new THREE.CircleGeometry(GUN.r * 0.86, 40), maskMat);
  mask.name = 'gun-portal-depth';
  mask.renderOrder = -10;
  mask.position.z = -0.01;
  // the flash where the bolt lands
  const spotGeo = new THREE.PlaneGeometry(1, 1);
  const hitMat = glow(SPOT_FRAG, { uBlue, uK: { value: 0 } }, { vertexShader: SPOT_VERT });
  const hit = new THREE.Mesh(spotGeo, hitMat);
  hit.renderOrder = 7;
  hit.frustumCulled = false;
  const door = new THREE.Group(); // the portal's own frame: +z back at the ship
  door.add(haze, swirl, splat, mask, hit);
  group.add(door);
  // the bolt: a quad along its way (turned about it to face the eye isn't
  // worth it: two crossed quads read from anywhere)
  const boltGeo = new THREE.PlaneGeometry(1, 1);
  boltGeo.rotateX(-Math.PI / 2); // (lying along z)
  const bolt = new THREE.Group();
  const b1 = new THREE.Mesh(boltGeo, boltMat);
  const b2 = new THREE.Mesh(boltGeo, boltMat);
  b2.rotation.z = Math.PI / 2;
  bolt.add(b1, b2);
  bolt.renderOrder = 6;
  group.add(bolt);
  // the bolt's head, and the flash at the nose as it goes
  const headMat = glow(SPOT_FRAG, { uBlue, uK: { value: 1 } }, { vertexShader: SPOT_VERT });
  const head = new THREE.Mesh(spotGeo, headMat);
  head.renderOrder = 7;
  head.frustumCulled = false;
  const muzzleMat = glow(SPOT_FRAG, { uBlue, uK: { value: 0 } }, { vertexShader: SPOT_VERT });
  const muzzle = new THREE.Mesh(spotGeo, muzzleMat);
  muzzle.renderOrder = 7;
  muzzle.frustumCulled = false;
  group.add(head, muzzle);

  let spot = null;
  let from = null;
  let age = 0;
  let shutAt = null;
  let seed = 0;
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const v = new THREE.Vector3();

  return {
    // a shot from the ship as it is now: false while one's still open
    fire(ship, target = null, blue = false) {
      if (spot) return false;
      spot = target ?? gunSpot(ship);
      const centre = [ship.x, ship.y, ship.z];
      const lip = Math.min(0.14, Math.hypot(...spot.at.map((v, i) => v - centre[i])));
      from = centre.map((v, i) => v + spot.normal[i] * lip);
      uBlue.value = blue ? 1 : 0;
      age = 0;
      shutAt = null;
      seed = (seed + 1.618) % 7;
      swirlMat.uniforms.uSeed.value = seed;
      muzzle.position.set(...from);
      door.position.set(...spot.at);
      // facing back down the way it was fired (both faces are drawn)
      door.quaternion.copy(q.setFromUnitVectors(zAxis, v.set(-spot.normal[0], -spot.normal[1], -spot.normal[2])));
      group.visible = true;
      return true;
    },
    // one stood open already, with no shot to it: a way out of somewhere
    // (emergeOutScene.js, out of the Curve), till it's shut. Its clock is
    // the shot's past its splat, so its life and its shutting are the gun's
    stand(at, normal) {
      spot = { at: [...at], normal: [...normal] };
      from = spot.at;
      uBlue.value = 0;
      age = GUN.bolt + 0.5;
      shutAt = null;
      seed = (seed + 1.618) % 7;
      swirlMat.uniforms.uSeed.value = seed;
      door.position.set(...spot.at);
      door.quaternion.copy(q.setFromUnitVectors(zAxis, v.set(-normal[0], -normal[1], -normal[2])));
      group.visible = true;
      this.update(0);
      return true;
    },
    clear() {
      spot = null;
      group.visible = false;
    },
    // the ship's through: it shuts now
    shut() {
      if (spot && shutAt == null) shutAt = age;
    },
    get spot() {
      return spot;
    },
    get age() {
      return age;
    },
    get open() {
      return spot ? gunOpen(age, shutAt) : 0;
    },
    // a step on; true while there's anything to draw
    update(dt) {
      if (!spot) return false;
      age += dt;
      const o = gunOpen(age, shutAt);
      if (age >= GUN.life || (shutAt != null && age >= shutAt + GUN.close)) {
        spot = null;
        group.visible = false;
        return false;
      }
      swirlMat.uniforms.uTime.value = age;
      swirlMat.uniforms.uOpen.value = Math.min(1, o);
      hazeMat.uniforms.uOpen.value = Math.min(1, o);
      hazeMat.uniforms.uTime.value = age;
      haze.scale.setScalar(Math.max(0.001, o));
      swirl.visible = o > 0.002;
      haze.visible = swirl.visible;
      // the door's depth, once the goo's solid enough to hide what's past it
      mask.visible = o > 0.5;
      mask.scale.setScalar(Math.max(0.001, Math.min(1, o)));
      // the splat's ring, in the first half second it's open
      const ks = (age - GUN.bolt) / 0.5;
      splat.visible = ks > 0 && ks < 1;
      splatMat.uniforms.uK.value = Math.max(0, Math.min(1, ks));
      // the flash where it lands: up at once, gone in a fifth of a second
      const kh = (age - GUN.bolt) / 0.2;
      hit.visible = kh > 0 && kh < 1;
      hitMat.uniforms.uK.value = hit.visible ? (1 - kh) ** 2 : 0;
      hit.scale.setScalar(GUN.r * (1.2 + kh * 1.6));
      // the flash at the nose, as the bolt leaves
      const km = age / 0.14;
      muzzle.visible = km < 1;
      muzzleMat.uniforms.uK.value = muzzle.visible ? (1 - km) ** 2 : 0;
      muzzle.scale.setScalar(0.18 + km * 0.25);
      // the bolt: its head out from the nose to where it lands, its tail behind
      const kb = age / GUN.bolt;
      bolt.visible = head.visible = kb < 1;
      if (bolt.visible) {
        const total = Math.hypot(spot.at[0] - from[0], spot.at[1] - from[1], spot.at[2] - from[2]);
        const pos = (k) => from.map((f, i) => f + (spot.at[i] - f) * k);
        const kHead = Math.min(1, kb * 1.05);
        const tail = Math.min(BOLT_LONG, total * 0.3, total * kHead);
        const h = pos(kHead);
        const t = total > 1e-6 ? pos(Math.max(0, kHead - tail / total)) : h;
        const len = Math.max(0.02, Math.hypot(h[0] - t[0], h[1] - t[1], h[2] - t[2]));
        // (the quad's +z end is its head: vUv.y 0)
        bolt.position.set((h[0] + t[0]) / 2, (h[1] + t[1]) / 2, (h[2] + t[2]) / 2);
        bolt.quaternion.copy(q.setFromUnitVectors(zAxis, v.set(...spot.normal)));
        bolt.scale.set(BOLT_WIDE, BOLT_WIDE, len);
        head.position.set(...h);
        head.scale.setScalar(0.16 + 0.04 * Math.sin(age * 90));
      }
      return true;
    },
    dispose() {
      parent.remove(group);
      for (const m of [swirlMat, hazeMat, splatMat, boltMat, maskMat, hitMat, headMat, muzzleMat]) m.dispose();
      for (const g of [swirl.geometry, haze.geometry, splat.geometry, boltGeo, mask.geometry, spotGeo]) g.dispose();
    },
  };
}
