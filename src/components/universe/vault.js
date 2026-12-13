// The Vault, as drawn: a pocket of space sealed shut (deep.js's wonder of
// that kind). A skin, all but clear face-on and amber at its edge, so what
// hangs inside reads from any side; and three hoops of dark iron bound
// round it like a gyroscope's, each with a run of small lamps going round
// it, so the binding is seen to turn. phone.js hangs the handset at its
// middle and puts the two on the map as one thing.
//
// The plan is pure and tested (vault.test.js): HOOPS, hoopAxis(i) and
// lampAt(i, j, t, r). The hoops' planes stand still, so two never close on
// each other; only the lamps go round, and the whole cage comes about very
// slowly. With motion reduced phone.js holds its clock at nought, and it
// stands as it was laid.
//
// And a beacon: a column of the same light straight up and down from its
// two poles, so the place is found by eye from the home system (the owner,
// 2026-12-13: easy to find, hard to get in). It is drawn from much further
// off than the hoops are: update's `near` says whether the eye is close
// enough for those.
//
// createVault({ r, small }) → { group, hit, update(t, near, off), dispose }
//   `off`: how far the eye is, for the beacon's light
//   `r` the skin's radius (the solid's); `hit` what a click is cast against

import * as THREE from 'three';

// Each hoop: the way its axis leans from straight up (`lean`, radians) and
// which way round (`turn`), how fast its lamps go round it (radians a
// second: a lap in five to eight minutes) and where the first one starts.
// One lies near level, an equator; the other two stand steep, a third of a
// turn apart, so from any side at least two cross the face.
export const HOOPS = Object.freeze([
  { lean: 0.3, turn: 0.4, rate: 0.02, phase: 0 },
  { lean: 1.25, turn: 2.5, rate: -0.014, phase: 0.9 },
  { lean: 1.4, turn: 4.6, rate: 0.017, phase: 2.1 },
]);
// the band: how thick, how far its middle stands off the skin (it hugs it),
// and how many lamps go round each
export const BAND = Object.freeze({ tube: 2.4, off: 0.8, lamps: 12, lamp: 1.5 });
// the beacon: how far it reaches up and down from the Vault's middle (to
// deep space's ceiling and as far below), how thick (six pixels of a 720 px
// view from the home sun), how far off it has all of its light (`full`),
// and how much of it is left right beside the Vault (`dim`), where it
// would stand in front of what it marks
export const BEACON = Object.freeze({ half: 1300, r: 9, full: 2600, dim: 0.12 });
const COME_ABOUT = 0.006; // radians a second the whole cage turns (a turn in seventeen minutes)

// the unit axis hoop i turns about: straight up, leant over
export function hoopAxis(i) {
  const { lean, turn } = HOOPS[i];
  return [Math.sin(lean) * Math.cos(turn), Math.cos(lean), Math.sin(lean) * Math.sin(turn)];
}
// two unit vectors across hoop i's plane, square to its axis and to each other
function hoopPlane(i) {
  const n = hoopAxis(i);
  // (no hoop's axis is straight up, so up crossed with it is never nothing)
  const l = Math.hypot(n[2], n[0]);
  const u = [n[2] / l, 0, -n[0] / l];
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  return { u, v };
}
const PLANES = HOOPS.map((_, i) => hoopPlane(i));
// where lamp j of hoop i is at t, round a skin of radius r, about the
// Vault's middle (before the cage's own slow turn): on the band's middle
export function lampAt(i, j, t, r, out = [0, 0, 0]) {
  const { rate, phase } = HOOPS[i];
  const a = phase + rate * t + (j / BAND.lamps) * Math.PI * 2;
  const R = r + BAND.off;
  const { u, v } = PLANES[i];
  const c = Math.cos(a) * R;
  const s = Math.sin(a) * R;
  out[0] = u[0] * c + v[0] * s;
  out[1] = u[1] * c + v[1] * s;
  out[2] = u[2] * c + v[2] * s;
  return out;
}

const SKIN_VS = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vAt;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  vAt = normalize(position);
  gl_Position = projectionMatrix * mv;
}`;
// The skin: how edge-on the eye meets it is its light (nothing face-on but
// a breath of colour, all of it at the rim), in the lock screen's own fire,
// drifting. The drift is three slow octaves at most, coarse enough to be
// whole pixels from as far off as the Vault is drawn.
const SKIN_FS = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vAt;
uniform float time;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), u.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), u.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), u.x), u.y),
    u.z);
}
void main() {
  float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
  float rim = edge * edge * edge;
  vec3 p = vAt * 2.6 + vec3(0.0, time * 0.03, time * 0.017);
  float n = noise(p) * 0.6 + noise(p * 2.1) * 0.28 + noise(p * 4.3) * 0.12;
  vec3 fire = mix(vec3(0.42, 0.08, 0.02), vec3(1.0, 0.56, 0.14), n);
  vec3 col = fire * (0.05 + 0.75 * rim) + vec3(1.0, 0.82, 0.55) * rim * rim * 0.35;
  gl_FragColor = vec4(col, 1.0);
}`;

const BEACON_VS = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying float vUp;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  vUp = position.y;
  gl_Position = projectionMatrix * mv;
}`;
// The beacon: brightest down its middle and gone at its edges (so it is a
// shaft of light, not a pipe), fading out to its two ends, with a slow
// swell going out along it from the Vault.
const BEACON_FS = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying float vUp;
uniform float time;
uniform float half_;
uniform float skin;
uniform float gain;
void main() {
  float face = abs(dot(normalize(vNormal), normalize(vView)));
  float along = clamp(1.0 - abs(vUp) / half_, 0.0, 1.0);
  // (it leaves the Vault at its two poles: none of it crosses the skin, where the handset is read)
  float clear = smoothstep(skin, skin * 1.6, abs(vUp));
  float swell = 0.8 + 0.2 * sin(abs(vUp) * 0.012 - time * 0.9);
  float k = face * face * face * pow(along, 1.4) * clear * swell * gain;
  gl_FragColor = vec4(vec3(1.0, 0.6, 0.2) * k, 1.0);
}`;

export function createVault({ r, small = false } = {}) {
  const group = new THREE.Group();
  const cage = new THREE.Group(); // the hoops and their lamps: it comes about as one
  group.add(cage);
  const kept = [];
  const keep = (x) => (kept.push(x), x);

  const skinMat = keep(new THREE.ShaderMaterial({ vertexShader: SKIN_VS, fragmentShader: SKIN_FS, uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const skin = new THREE.Mesh(keep(new THREE.SphereGeometry(r, small ? 32 : 48, small ? 20 : 32)), skinMat);
  skin.renderOrder = 3; // (after the handset inside it, and its case)
  group.add(skin);

  // the beacon, one draw: it stands straight, outside the cage's turn
  const beamMat = keep(new THREE.ShaderMaterial({ vertexShader: BEACON_VS, fragmentShader: BEACON_FS, uniforms: { time: { value: 0 }, half_: { value: BEACON.half }, skin: { value: r }, gain: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(BEACON.r, BEACON.r, BEACON.half * 2, small ? 10 : 16, 1, true)), beamMat);
  beam.renderOrder = 3;
  group.add(beam);

  // the three bands, one draw: a torus about +y, turned onto each hoop's axis
  const band = keep(new THREE.TorusGeometry(r + BAND.off, BAND.tube, small ? 6 : 8, small ? 64 : 96).rotateX(Math.PI / 2));
  // (dark iron, far from any sun: a little of its own ember, so it is a shape and not a hole in the stars)
  const iron = keep(new THREE.MeshStandardMaterial({ color: 0x2b2622, metalness: 0.85, roughness: 0.45, emissive: 0x4a2408, emissiveIntensity: 0.55 }));
  const bands = new THREE.InstancedMesh(band, iron, HOOPS.length);
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  HOOPS.forEach((_, i) => bands.setMatrixAt(i, m4.makeRotationFromQuaternion(q.setFromUnitVectors(up, at.fromArray(hoopAxis(i))))));
  bands.instanceMatrix.needsUpdate = true;
  cage.add(bands);

  // the lamps, one draw: they go round, so their matrices are written a frame
  const lampGeo = keep(new THREE.IcosahedronGeometry(BAND.lamp, 1));
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.56, 0.16), toneMapped: false }));
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, HOOPS.length * BAND.lamps);
  lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lamps.frustumCulled = false; // (they move: the cage's own sphere is what's in view or not)
  cage.add(lamps);
  const p = [0, 0, 0];
  q.identity();
  const place = (t) => {
    for (let i = 0; i < HOOPS.length; i++) {
      for (let j = 0; j < BAND.lamps; j++) {
        lampAt(i, j, t, r + BAND.tube, p); // (on the band's outer face)
        lamps.setMatrixAt(i * BAND.lamps + j, m4.compose(at.fromArray(p), q, one));
      }
    }
    lamps.instanceMatrix.needsUpdate = true;
  };
  place(0);

  return {
    group,
    hit: [skin],
    update(t, near = true, off = Infinity) {
      skinMat.uniforms.time.value = t;
      beamMat.uniforms.time.value = t;
      // (the beacon is for finding the place: all of its light from BEACON.full off and further, a faint shaft from beside it)
      beamMat.uniforms.gain.value = Math.min(1, Math.max(BEACON.dim, off / BEACON.full));
      // (from far off the hoops are under a pixel: the skin and the beacon are what is seen)
      cage.visible = near;
      if (!near) return;
      cage.rotation.y = t * COME_ABOUT;
      place(t);
    },
    dispose() {
      for (const d of kept) d.dispose?.();
      bands.dispose();
      lamps.dispose();
    },
  };
}
