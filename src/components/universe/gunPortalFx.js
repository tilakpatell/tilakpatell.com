// The portal gun's shot, drawn (gunPortal.js has the numbers, scene.js flies
// it): a flash at the ship's nose and a green bolt out of it, a hot head
// with a tail that thins behind it, then a flash where it lands and the
// portal opening there, upright across the way the ship's flying (not
// turned to the camera: it's a door, flown through).
//
// The door is a sheet of glowing goo going down a plughole, solved in
// Houdini (lib/three/portalSwirl.js): relief the light runs along, its own
// glow, and a rim thin enough to bend what is behind it. It lights what is
// near it in its own colour (one light for every door on a map, there from
// the start and dark while none is open, so opening one recompiles nothing).
// Till the bake has come, the face is the map's own light face
// (lib/three/rickPortal.js's RICK_PORTAL_LIGHT), and a close glow sits round it.
//
// The goo is a door you can't see through: a disc just behind it writes the
// depth (drawn before anything solid), so a ship that flies in goes into it
// nose first and is gone, rather than showing whole through the swirl.
//
// createGunPortal(parent) → { fire(ship, target?, blue?, kind?), stand(at, normal, r?), update(dt), shut(), spot, age, open, dispose() }
//   (the door the size of the ship going through it, kind's: gunPortal.js's doorRadius; built at FACE and scaled)
//   stand(at, normal): one stood open at `at` with no shot (`normal` the way into it), as a way out of somewhere

import * as THREE from 'three';
import { DROPS, GUN, doorMood, doorRadius, gunOpen, gunSpot, lipDrops, surgeAt } from './gunPortal';
import { MAP_METRE } from '../../data/hulls';
import { RICK_PORTAL_LIGHT_GLSL, RICK_PORTAL_NOISE, RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import { SWIRL_HALF, createSwirlMaterial, loadSwirl } from '../../lib/three/portalSwirl';
import { device } from '../../lib/device';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// The RV's Blue Sky uses the same opening, with the greens shifted to ice blue.
const PALETTE = `uniform float uBlue;
vec3 palette(vec3 c) { return mix(c, c.brg, uBlue); }`;
// the light face, till the goo's bake has come: linear and premultiplied, opaque inside the lip
const SWIRL_FRAG = `
${PALETTE}
uniform float uTime;
uniform float uOpen;
uniform float uSeed;
varying vec2 vUv;
${RICK_PORTAL_LIGHT_GLSL}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * ${RICK_PORTAL_REACH.toFixed(3)} / max(uOpen, 1e-3);
  vec4 c = rickPortalLightFace(p, uTime, uSeed, ${RICK_PORTAL_REACH.toFixed(3)}, 1.0, uTime * 0.5, 0.0, 0.0, 0.0);
  gl_FragColor = vec4(palette(c.rgb), c.a);
}`;
// its light close round it, and nothing wide (docs/health/RULES.md: a glow is the light's own, never a field)
const HAZE_FRAG = `
${PALETTE}
uniform float uOpen;
uniform float uTime;
varying vec2 vUv;
${RICK_PORTAL_NOISE}
void main() {
  vec2 o = vUv * 2.0 - 1.0;
  float r = length(o);
  // (the lip at 0.6 of the quad: the glow falls off within a third of a lip radius past it)
  float k = exp(-max(r - 0.58, 0.0) * 14.0) * 0.12 * (0.9 + 0.1 * sin(uTime * 1.3)) * smoothstep(1.0, 0.75, r) * uOpen;
  gl_FragColor = vec4(palette(rf_paint(vec3(0.3, 0.9, 0.34))) * k, 1.0);
}`;
const GLOW_COLOUR = new THREE.Color(0.3, 1, 0.24);
const GLOW_BLUE = new THREE.Color(0.24, 0.3, 1);
// (the door is built at radius FACE in its own frame and scaled to the ship's door, gunPortal.js's doorRadius)
const FACE = 1;
const GLOW_PEAK = 28; // the door's light on what is near it, open: its hull rim, glass and pods green from the doorstep (9 lit one edge)

// One light for the doors on a map, in it from the start (a light added or taken away
// recompiles every lit thing), counted so the last door to go takes it. A door in a
// group of its own (emergeOutScene.js's, carried with a planet) finds the map's above it.
function sharedLight(parent) {
  let home = parent;
  for (let o = parent; o; o = o.parent) {
    home = o;
    if (o.userData.portalLight) break;
  }
  let s = home.userData.portalLight;
  if (!s) {
    const light = new THREE.PointLight(GLOW_COLOUR, 0, 1, 2);
    light.name = 'portal-light';
    home.add(light);
    s = home.userData.portalLight = { light, home, users: 0, owner: null };
  }
  s.users++;
  return s;
}
function letGo(s) {
  if (--s.users > 0) return;
  s.home.remove(s.light);
  s.light.dispose();
  delete s.home.userData.portalLight;
}

// (the bake, once for the page, at the level in force when it is first asked for)
let baked = null;
function bake() {
  if (import.meta.env?.MODE === 'test') return Promise.reject(new Error('no bakes in a test'));
  baked ??= loadSwirl(device().detail).catch((e) => {
    baked = null;
    throw e;
  });
  return baked;
}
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
  const premultiplied = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, toneMapped: false };
  const swirlMat = shader(SWIRL_FRAG, { uBlue, uTime: { value: 0 }, uOpen: { value: 0 }, uSeed: { value: 0 } }, { ...premultiplied, defines: { OCTAVES: 5, EMBERS: 7 } });
  const hazeMat = glow(HAZE_FRAG, { uBlue, uOpen: { value: 0 }, uTime: { value: 0 } }, { defines: { OCTAVES: 3 } });
  const boltMat = glow(BOLT_FRAG, { uBlue });
  const faceSize = FACE * 2 * RICK_PORTAL_REACH;
  const swirl = new THREE.Mesh(new THREE.PlaneGeometry(faceSize, faceSize), swirlMat);
  swirl.renderOrder = 4;
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(FACE * 3.4, FACE * 3.4), hazeMat);
  haze.renderOrder = 3;
  // the goo, once its bake has come (in place of the light face)
  const goo = createSwirlMaterial();
  goo.uniforms.uBlue = uBlue;
  const gooMesh = new THREE.Mesh(new THREE.PlaneGeometry(FACE * 2 * SWIRL_HALF, FACE * 2 * SWIRL_HALF), goo.material);
  gooMesh.name = 'gun-portal-goo';
  gooMesh.renderOrder = 4;
  gooMesh.visible = false;
  bake().then(
    (b) => goo.use(b),
    () => {}, // (the light face stays)
  );
  const glowLight = sharedLight(parent);
  // the door's depth: a disc inside the goo's lumpy lip, a hair behind it,
  // drawn first and only into the depth, so what's past it is hidden (from
  // the ship's side alone: from behind, the swirl's back is all there is)
  const maskMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.FrontSide });
  const mask = new THREE.Mesh(new THREE.CircleGeometry(FACE * 0.86, 40), maskMat);
  mask.name = 'gun-portal-depth';
  mask.renderOrder = -10;
  mask.position.z = -0.01;
  // the flash where the bolt lands
  const spotGeo = new THREE.PlaneGeometry(1, 1);
  const hitMat = glow(SPOT_FRAG, { uBlue, uK: { value: 0 } }, { vertexShader: SPOT_VERT });
  const hit = new THREE.Mesh(spotGeo, hitMat);
  hit.renderOrder = 7;
  hit.frustumCulled = false;
  // the drops the lip throws, real drops a few centimetres across whatever the door (gunPortal.js's lipDrops):
  // wet, dark goo lit from inside, drawn out along the way they fly
  const dropGeo = new THREE.IcosahedronGeometry(1, 2);
  const dropMat = new THREE.MeshStandardMaterial({ color: 0x062a08, roughness: 0.06, metalness: 0, emissive: 0x2cff1c, emissiveIntensity: 1.6 });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, DROPS.count);
  drops.name = 'gun-portal-drops';
  drops.count = 0;
  drops.frustumCulled = false;
  drops.renderOrder = 5;
  const door = new THREE.Group(); // the portal's own frame: +z back at the ship
  door.add(haze, swirl, gooMesh, mask, hit, drops);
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
  // this door's own character, a new one each shot (gunPortal.js's doorMood), from a count begun anywhere
  let shots = Math.floor(Math.random() * 100000);
  let mood = doorMood(shots);
  const moodOn = () => {
    mood = doorMood(++shots);
    gooMesh.scale.x = mood.spin; // (mirrored, its goo turns the other way)
    goo.uniforms.uSwirlRagged.value = mood.ragged;
  };
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const v = new THREE.Vector3();
  const dropM = new THREE.Matrix4();
  const dropQ = new THREE.Quaternion();
  const dropS = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);
  // (the shared light let go, dark, for the next door that opens)
  const glowOff = () => {
    if (glowLight.owner !== door) return;
    glowLight.owner = null;
    glowLight.light.intensity = 0;
  };

  return {
    // a shot from the ship as it is now: false while one's still open
    fire(ship, target = null, blue = false, kind = 'cruiser') {
      if (spot) return false;
      spot = target ?? gunSpot(ship, kind);
      door.scale.setScalar(spot.r ?? doorRadius(kind));
      const centre = [ship.x, ship.y, ship.z];
      const lip = Math.min(0.14, Math.hypot(...spot.at.map((v, i) => v - centre[i])));
      from = centre.map((v, i) => v + spot.normal[i] * lip);
      uBlue.value = blue ? 1 : 0;
      age = 0;
      shutAt = null;
      seed = (seed + 1.618) % 7;
      swirlMat.uniforms.uSeed.value = seed;
      moodOn();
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
    stand(at, normal, r = doorRadius('cruiser')) {
      spot = { at: [...at], normal: [...normal], r, through: true };
      door.scale.setScalar(r);
      from = spot.at;
      uBlue.value = 0;
      age = GUN.bolt + 0.5;
      shutAt = null;
      seed = (seed + 1.618) % 7;
      swirlMat.uniforms.uSeed.value = seed;
      moodOn();
      door.position.set(...spot.at);
      door.quaternion.copy(q.setFromUnitVectors(zAxis, v.set(-normal[0], -normal[1], -normal[2])));
      group.visible = true;
      this.update(0);
      return true;
    },
    clear() {
      spot = null;
      group.visible = false;
      glowOff();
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
        glowOff();
        return false;
      }
      const open = Math.min(1, o);
      swirlMat.uniforms.uTime.value = age;
      swirlMat.uniforms.uOpen.value = open;
      hazeMat.uniforms.uOpen.value = open;
      hazeMat.uniforms.uTime.value = age;
      haze.scale.setScalar(Math.max(0.001, o));
      goo.update(age * mood.pace, o);
      // a surge: the lip swells, a wave of light runs out from the eye, a burst of drops
      const surge = surgeAt(mood, age);
      const last = mood.surges.reduce((at, x) => (x.at <= age ? x.at : at), -1);
      goo.uniforms.uSwirlSurge.value = surge;
      goo.uniforms.uSwirlWave.value = last < 0 ? 0 : (age - last) / 0.55;
      const face = o > 0.002;
      gooMesh.visible = face && goo.ready;
      swirl.visible = face && !goo.ready;
      haze.visible = face;
      // the lip's drops, from when it has nearly opened (their clock the splat's)
      const thrown = face ? lipDrops(age, { r: FACE, metre: MAP_METRE / door.scale.x, open: o, seed, mood }) : [];
      thrown.forEach((d, i) => {
        dropQ.setFromUnitVectors(xAxis, v.set(d.dir[0], d.dir[1], 0));
        dropM.compose(v.set(d.x, d.y, d.z), dropQ, dropS.set(d.size * d.stretch, d.size, d.size));
        drops.setMatrixAt(i, dropM);
      });
      drops.count = thrown.length;
      drops.visible = thrown.length > 0;
      if (thrown.length) drops.instanceMatrix.needsUpdate = true;
      dropMat.emissive.copy(uBlue.value ? GLOW_BLUE : GLOW_COLOUR);
      // its light on what is near it: in front of it, on the ship's side, as bright as it is open
      if (glowLight.owner === null || glowLight.owner === door) {
        glowLight.owner = door;
        glowLight.light.color.copy(uBlue.value ? GLOW_BLUE : GLOW_COLOUR);
        glowLight.light.distance = door.scale.x * 20;
        glowLight.light.intensity = GLOW_PEAK * (door.scale.x / 1.1) ** 2 * open * (0.92 + 0.08 * Math.sin(age * 5.3)) * (1 + 0.6 * surge);
        // (the door's +z is its ship side; the light lives in the map's frame, which may be above the door's)
        door.updateWorldMatrix(true, false);
        glowLight.light.position.copy(glowLight.home.worldToLocal(door.localToWorld(v.set(0, 0, FACE * 0.6))));
      }
      // the door's depth, once the goo's solid enough to hide what's past it
      mask.visible = o > 0.5;
      mask.scale.setScalar(Math.max(0.001, Math.min(1, o)));
      // the flash where it lands: up at once, gone in a fifth of a second
      const kh = (age - GUN.bolt) / 0.2;
      hit.visible = kh > 0 && kh < 1;
      hitMat.uniforms.uK.value = hit.visible ? (1 - kh) ** 2 * 0.7 : 0;
      hit.scale.setScalar(FACE * (0.9 + kh * 1.1));
      // the flash at the nose, as the bolt leaves: the gun's own size, not the ship's
      const km = age / 0.1;
      muzzle.visible = km < 1;
      muzzleMat.uniforms.uK.value = muzzle.visible ? (1 - km) ** 2 * 0.6 : 0;
      muzzle.scale.setScalar(0.07 + km * 0.1);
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
      glowOff();
      parent.remove(group);
      letGo(glowLight);
      for (const m of [swirlMat, hazeMat, boltMat, maskMat, hitMat, headMat, muzzleMat, dropMat]) m.dispose();
      goo.dispose();
      for (const g of [swirl.geometry, haze.geometry, gooMesh.geometry, boltGeo, mask.geometry, spotGeo, dropGeo]) g.dispose();
      drops.dispose();
    },
  };
}
