// The Star Wars gate's pull, drawn (pull.js's catch, then its gravity well;
// pullScene.js steps it). The owner, 2026-12-10: “make the gravitational
// pull for Star Wars portal and make it even better”; then, of the beam
// that drew the catch: “Get rid of the beam I don't like it”, “Make it suck
// you in invisible or something if you get too close”.
//
// So the catch is drawn by nothing at all: come too close and the ship is
// simply taken, felt as a faint shake of the camera and seen in the ship
// turning for the gate against your hands, and in the HUD's words.
//
// The well, once gravity has the ship: streaks of light falling into the
// gate's eye on tightening spirals round the well's axis (the line out from
// the gate through the ship), the way round the ship goes, dipping into the
// mouth as they near it; and rings shrinking into it, faint. Under reduced
// motion the streaks hold where they are.
//
// createGateWell(parent, { reduced }) → { draw({ st, ship, pull, dt, cut }), shake, dispose() }
//   st: pull.js's state; ship: where it is ({ x, y, z }); pull: the gate's (PULLS'); cut: put it all
//   out at once (the ship taken off elsewhere: a jump, a crossing), else it fades
//   shake, 0 … 1: how hard it shakes the camera: faintly while it's caught, growing as the ship nears
//   the eye in the well

import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const STREAKS = 800;
const OUTER = [2.5, 4]; // where a streak starts falling in, gate radii
const EYE = 0.1; // and where it's gone into the eye, gate radii
const DIP = 0.9; // how far into the mouth a streak has dipped by the eye, gate radii
const TAIL = 0.09; // seconds of its way behind it a streak's tail is

const RIPPLE_FRAG = /* glsl */ `
uniform float uT;
uniform float uK;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  // Restrained swirling ionization shear tight round the gate mouth (no flat bullseye rings)
  float spiral = 0.5 + 0.5 * sin(a * 3.0 - log(r + 0.08) * 6.5 - uT * 2.6);
  float fine = 0.5 + 0.5 * sin(a * 7.0 - log(r + 0.12) * 11.0 - uT * 4.1);
  float wisp = pow(spiral, 2.2) * (0.6 + 0.4 * fine);
  float radial = smoothstep(0.92, 0.28, r) * smoothstep(0.14, 0.34, r);
  vec3 col = mix(vec3(0.16, 0.42, 0.96), vec3(0.62, 0.84, 1.0), fine * 0.45);
  gl_FragColor = vec4(col, wisp * radial * uK);
}`;

const PLAIN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// a streak's turn round the axis and its fall in, a second, `r` gate radii out: round faster
// and in faster the nearer the eye, as the ship goes in the well
const turnOf = (r) => Math.min(5.5, 3.2 / r);
const fallOf = (r) => 0.45 + 1.2 / r;

export function createGateWell(parent, { reduced = false, rand = Math.random } = {}) {
  const made = [];
  const own = (x) => (made.push(x), x);

  // the well: its own frame at the gate, +z out along its axis
  const well = new THREE.Group();
  well.name = 'gravity-well';
  well.visible = false;
  parent.add(well);
  const r = new Float32Array(STREAKS);
  const a = new Float32Array(STREAKS);
  const warm = new Uint8Array(STREAKS);
  const outer = () => OUTER[0] + (OUTER[1] - OUTER[0]) * rand();
  for (let i = 0; i < STREAKS; i++) {
    r[i] = EYE * (OUTER[1] / EYE) ** rand(); // (spread over the whole fall at the start, not all at the rim)
    a[i] = rand() * Math.PI * 2;
    warm[i] = rand() < 0.2 ? 1 : 0;
  }
  const pos = new Float32Array(STREAKS * 6);
  const col = new Float32Array(STREAKS * 6);
  const streakGeo = own(new THREE.BufferGeometry());
  streakGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  streakGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const streakMat = own(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const streaks = new THREE.LineSegments(streakGeo, streakMat);
  streaks.name = 'gravity-streaks';
  streaks.frustumCulled = false;
  const rippleMat = own(new THREE.ShaderMaterial({ vertexShader: PLAIN_VERT, fragmentShader: RIPPLE_FRAG, uniforms: { uT: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const ripple = new THREE.Mesh(own(new THREE.PlaneGeometry(2, 2)), rippleMat);
  ripple.name = 'gravity-ripple';
  ripple.frustumCulled = false;
  well.add(streaks, ripple);

  let t = 0;
  let wellK = 0;
  let shake = 0;
  const axis = new THREE.Vector3();

  // a streak's place, `back` seconds behind where it is, in the well's frame (gate radii, scaled by the group)
  const place = (i, back, out, o) => {
    const rr = r[i] * (1 + fallOf(r[i]) * back);
    const aa = a[i] - turnOf(r[i]) * back;
    const dip = -DIP * (1 - Math.min(1, rr / OUTER[1])) ** 2;
    out[o] = rr * Math.cos(aa);
    out[o + 1] = rr * Math.sin(aa);
    out[o + 2] = dip;
  };

  function streak(i, shine) {
    place(i, 0, pos, i * 6);
    place(i, TAIL, pos, i * 6 + 3);
    // (brighter nearer the eye; the tail dark, so additive it fades to nothing)
    const b = shine * Math.min(1, 0.35 + 0.9 / r[i]);
    const [cr, cg, cb] = warm[i] ? [1, 0.8, 0.5] : [0.75, 0.86, 1];
    col.set([cr * b, cg * b, cb * b, 0, 0, 0], i * 6);
  }

  function draw({ st, ship, pull, dt = 1 / 60, cut = false }) {
    if (!reduced) t += dt;
    const ours = Boolean(pull && st && st.id === pull.id && ship);
    const caught = ours && st.phase === 'caught';
    const locked = ours && st.phase === 'locked';
    // the well: nothing while the gate's pull only has you (it takes you unseen), all of it once
    // gravity has you; gone at once if cut
    const want = locked ? 1 : 0;
    wellK = cut ? 0 : wellK + (want - wellK) * Math.min(1, dt * 1.5);
    if (!locked && wellK < 0.004) wellK = 0;
    well.visible = wellK > 0;
    // how hard it shakes the camera: a little while it's caught (all you feel of the pull), more and
    // more as the ship nears the eye
    const x = locked && st.well ? Math.min(1, Math.max(0, 1 - st.well.a / st.well.a0)) : 0;
    shake = locked ? 0.15 + 0.85 * x * x : caught ? 0.1 * st.k : 0;
    if (!well.visible) return;
    // (its axis: gravity's, once it has the ship; before, the line out to the ship as it is)
    if (locked && st.well) axis.set(...st.well.o);
    else if (ours) axis.set(ship.x - pull.at[0], ship.y - pull.at[1], ship.z - pull.at[2]).normalize();
    well.position.set(...pull.at);
    if (axis.lengthSq() > 0.5) well.quaternion.setFromUnitVectors(Z, axis);
    well.scale.setScalar(pull.gate);
    for (let i = 0; i < STREAKS; i++) {
      if (!reduced) {
        a[i] += turnOf(r[i]) * dt;
        r[i] *= Math.exp(-fallOf(r[i]) * dt);
        if (r[i] < EYE) {
          r[i] = outer();
          a[i] = rand() * Math.PI * 2;
        }
      }
      streak(i, 1);
    }
    streakGeo.attributes.position.needsUpdate = true;
    streakGeo.attributes.color.needsUpdate = true;
    streakMat.opacity = wellK;
    ripple.scale.setScalar(OUTER[0] * 0.9);
    rippleMat.uniforms.uT.value = t;
    rippleMat.uniforms.uK.value = 0.09 * wellK;
  }

  return {
    draw,
    get shake() {
      return shake;
    },
    dispose() {
      well.removeFromParent();
      for (const x of made) x.dispose();
    },
  };
}
