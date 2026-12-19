// The portal gun’s shot, drawn (gunPortal.js has the numbers, scene.js flies
// it): a flash at the ship’s nose and a green bolt out of it, a hot head
// with a tail that thins behind it, then a flash where it lands and the
// portal splatting open there, upright across the way the ship’s flying (not
// turned to the camera: it’s a door, flown through). The door is the one
// portal every scene draws (lib/three/portal/face.js: Houdini’s fluid heaved
// on its funnel, the throat going down away from the ship, drops thrown off
// round its lip), as light, since the map is photographed: it grows from a
// point and winds up as it splats open, a touch past round and back, and a
// ring of light runs out of it as it does. Both its faces are drawn.
//
// The goo is a door you can’t see through: a shell just behind the funnel
// writes the depth (drawn before anything solid), so a ship that flies in
// goes into it nose first and is gone, rather than showing whole through the swirl.
//
// createGunPortal(parent) → { fire(ship), stand(at, normal), update(dt), shut(), spot, age, open, dispose() }
//   stand(at, normal): one stood open at `at` with no shot (`normal` the way into it), as a way out of somewhere

import * as THREE from 'three';
import { GUN, gunOpen, gunSpot } from './gunPortal';
import { PORTAL_HALF } from '../../lib/three/portal/core';
import { createPortalFace } from '../../lib/three/portal/face';
import { funnelDepth } from '../../lib/three/portal/geometry';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FUNNEL = 0.28; // the face’s throat, as deep as a share of its funnel’s radius (face.js’s own)
// The RV’s Blue Sky uses the same opening in the door’s blue; its shot’s light, the greens shifted to ice blue.
const PALETTE = `uniform float uBlue;
vec3 palette(vec3 c) { return mix(c, c.brg, uBlue); }`;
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

  const uBlue = { value: 0 };
  const boltMat = glow(BOLT_FRAG, { uBlue });
  // the door: its lip GUN.r across, its drops before it
  const face = createPortalFace({ lip: GUN.r, funnel: FUNNEL, light: true, droplets: 12 });
  face.mesh.name = 'gun-portal-face';
  face.mesh.renderOrder = 4;
  face.droplets.mesh.renderOrder = 5;
  // the door’s depth: a shell inside the goo’s lumpy lip, the funnel’s own
  // shape an eighth of the lip behind it (past the deepest its relief heaves
  // it), drawn first and only into the depth, so what’s past it is hidden
  // (from the ship’s side alone: from behind, the funnel’s back is all there
  // is). Its profile runs from the rim in, so its front faces back at the ship.
  const R = GUN.r * PORTAL_HALF;
  const shell = Array.from({ length: 13 }, (_, i) => {
    const x = GUN.r * 0.86 * (1 - i / 12);
    return new THREE.Vector2(Math.max(x, 1e-4), funnelDepth(x / R) * FUNNEL * R - GUN.r * 0.125);
  });
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
  const mask = new THREE.Mesh(new THREE.LatheGeometry(shell, 40).rotateX(Math.PI / 2), maskMat);
  mask.name = 'gun-portal-depth';
  mask.renderOrder = -10;
  // the flash where the bolt lands
  const spotGeo = new THREE.PlaneGeometry(1, 1);
  const hitMat = glow(SPOT_FRAG, { uBlue, uK: { value: 0 } }, { vertexShader: SPOT_VERT });
  const hit = new THREE.Mesh(spotGeo, hitMat);
  hit.renderOrder = 7;
  hit.frustumCulled = false;
  const door = new THREE.Group(); // the portal's own frame: +z back at the ship
  door.add(mask, face.mesh, hit);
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
      face.update(null, null, { seed, blue });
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
      face.update(null, null, { seed, blue: false });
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
      // the door: grown from a point and wound up to round by the face itself,
      // a touch past it by its scale, and the ring run out of it in the first
      // half second it’s open (its burp, from the eye out)
      face.mesh.scale.setScalar(Math.max(1, o));
      face.update(age, Math.min(1, o), { burp: Math.max(0, Math.min(1, (age - GUN.bolt) / 0.5)) });
      face.mesh.visible = o > 0.002;
      // the door's depth, once the goo's solid enough to hide what's past it
      mask.visible = o > 0.5;
      mask.scale.setScalar(Math.max(0.001, o));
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
      face.dispose();
      for (const m of [boltMat, maskMat, hitMat, headMat, muzzleMat]) m.dispose();
      for (const g of [boltGeo, mask.geometry, spotGeo]) g.dispose();
    },
  };
}
