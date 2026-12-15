// The Vault, as drawn: a pocket of space sealed shut (deep.js's wonder of
// that kind), built and lit as a thing that is there.
//
// Its skin is a film: a clear shell that mirrors the sky and the star that
// lights the map by Fresnel's law, hardest at its edge, in the colours a
// film that thin interferes in (three's physical material: nothing face-on,
// so what hangs inside reads from any side), over the seal's own charge, a
// thin amber light at its rim. Bound round it like a gyroscope's are three
// hoops of forged iron: plates with seams, collars and rivets, pitted and
// scuffed (vaultIron.js makes their colour, relief and roughness maps), lit
// by the map's star, by the sky, and by the lamps that go round them. A lamp
// is a light: it is drawn as bright as one, and the iron beside it takes its
// light by the inverse square of how far it is, so a pool of amber travels
// round each hoop with each lamp and the binding is seen to turn. phone.js
// hangs the handset at its middle and puts the two on the map as one thing.
//
// The plan is pure and tested (vault.test.js): HOOPS, hoopAxis(i) and
// lampAt(i, j, t, r). The hoops' planes stand still, so two never close on
// each other; only the lamps go round, and the whole cage comes about very
// slowly. With motion reduced phone.js holds its clock at nought, and it
// stands as it was laid.
//
// It has no beacon: till 2026-12-14 a shaft of the same light stood straight
// up and down from its two poles, to find the place by; the owner had it
// taken out (docs/decisions/2026-12-14-the-vault-has-no-beacon.md). The
// place is found by its mark on the chart and by the skin itself, which is
// drawn from all of the home system: update's `near` says whether the eye
// is close enough for the hoops.
//
// createVault({ r, small }) → { group, hit, update(t, near), dispose }
//   `r` the skin's radius (the solid's); `hit` what a click is cast against

import * as THREE from 'three';
import { ironMaps } from './vaultIron';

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
const COME_ABOUT = 0.006; // radians a second the whole cage turns (a turn in seventeen minutes)
// a lamp's light: its colour and how bright its face is (against a white wall in the map's key, about 0.75),
// and how many times round a hoop the iron's maps repeat
export const LAMP = Object.freeze({ colour: [1.0, 0.56, 0.16], heat: 9, plates: 16 });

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
// The seal's own charge: an amber light only where the eye meets the skin all but edge-on, drifting, a third
// of what a white wall sends back in the map's light. The shell over it (below) is what mirrors.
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
  float rim = pow(edge, 5.0);
  vec3 p = vAt * 2.6 + vec3(0.0, time * 0.03, time * 0.017);
  float n = noise(p) * 0.6 + noise(p * 2.1) * 0.28 + noise(p * 4.3) * 0.12;
  vec3 fire = mix(vec3(0.42, 0.08, 0.02), vec3(1.0, 0.56, 0.14), n);
  gl_FragColor = vec4(fire * rim * 0.28, 1.0);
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

  // the shell that mirrors, over the charge: a clear film, so it gives back the sky and the map's star by its
  // angle and nothing of its own (black, additive: only what it reflects is added to what is behind it). A film
  // is never still, so it is no perfect mirror: rough enough that the star and the fill the map's metal reflects
  // (universe/spaceEnvironment.js) spread to a sheen and do not stand in it as discs
  const shellMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.2, metalness: 0, ior: 1.33, envMapIntensity: 0.7, specularColor: new THREE.Color(1.0, 0.82, 0.6), iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [220, 520], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const shell = new THREE.Mesh(skin.geometry, shellMat);
  shell.renderOrder = 3;
  cage.add(shell); // (with the hoops: under a pixel of detail from far off, where the charge alone is seen)

  // the three bands, one draw: a torus about +y, turned onto each hoop's axis. Forged iron, its plates laid
  // LAMP.plates times round (vaultIron.js); no light of its own
  const band = keep(new THREE.TorusGeometry(r + BAND.off, BAND.tube, small ? 10 : 16, small ? 96 : 192).rotateX(Math.PI / 2));
  const maps = ironMaps(small ? 256 : 512);
  for (const t of Object.values(maps)) {
    keep(t);
    t.repeat.set(LAMP.plates, 1);
  }
  const iron = keep(new THREE.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, roughnessMap: maps.rough, metalness: 1, roughness: 1, normalScale: new THREE.Vector2(1.4, 1.4) }));
  // the lamps' light on the iron: each lamp of a hoop, where it is this frame (the cage's own axes), lights the
  // iron of its own hoop by the inverse square of how far it is, on the side that faces it
  const lampsAt = { value: Array.from({ length: HOOPS.length * BAND.lamps }, () => new THREE.Vector3()) };
  const lampLight = { value: new THREE.Vector3(...LAMP.colour).multiplyScalar(LAMP.heat * BAND.lamp * BAND.lamp) };
  iron.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = lampsAt;
    shader.uniforms.uLampLight = lampLight;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCage;\nvarying vec3 vCageN;\nvarying float vHoop;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  vCage = (instanceMatrix * vec4(transformed, 1.0)).xyz;\n  vCageN = normalize(mat3(instanceMatrix) * objectNormal);\n  vHoop = float(gl_InstanceID);\n#else\n  vCage = transformed;\n  vCageN = objectNormal;\n  vHoop = 0.0;\n#endif');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uLamps[${HOOPS.length * BAND.lamps}];\nuniform vec3 uLampLight;\nvarying vec3 vCage;\nvarying vec3 vCageN;\nvarying float vHoop;`)
      .replace(
        '#include <opaque_fragment>',
        `{
    // (the light of a small round lamp of radiance L and radius a, at d: L a² / d² on a face square to it; the
    // iron sends back its own colour of it, a metal's, less as it is rougher)
    vec3 lamps = vec3(0.0);
    int first = int(vHoop + 0.5) * ${BAND.lamps};
    for (int j = 0; j < ${BAND.lamps}; j++) {
      vec3 to = uLamps[first + j] - vCage;
      float d2 = dot(to, to);
      lamps += max(dot(normalize(vCageN), to * inversesqrt(d2)), 0.0) / max(d2, 0.25);
    }
    outgoingLight += uLampLight * lamps * diffuseColor.rgb * (1.0 - 0.45 * roughnessFactor);
  }
  #include <opaque_fragment>`,
      );
  };
  iron.customProgramCacheKey = () => 'vault-iron';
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
  // (a lamp's face, as bright as a lamp is: the lens rounds it off and throws its glare)
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(...LAMP.colour).multiplyScalar(LAMP.heat), toneMapped: false }));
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
        lampsAt.value[i * BAND.lamps + j].copy(at);
      }
    }
    lamps.instanceMatrix.needsUpdate = true;
  };
  place(0);

  return {
    group,
    hit: [skin],
    update(t, near = true) {
      skinMat.uniforms.time.value = t;
      // (from far off the hoops are under a pixel: the skin is what is seen)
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
