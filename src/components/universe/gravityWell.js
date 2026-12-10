// The Star Wars gate's pull, drawn (pull.js's beam, then its gravity well;
// pullScene.js steps it). The owner, 2026-12-10: “make the gravitational
// pull for Star Wars portal and make it even better”, picked as “Beam, then
// gravity”.
//
// The beam: a cone of light from the gate's mouth to the ship, narrow at the
// ship, soft at its edges, a bright line down its middle, rings of light
// running down it from the ship to the gate, and motes of light streaming
// down it from round the ship faster than it hauls you, so from the chase
// camera just behind the ship you see them rush on ahead and meet at the
// gate: what's reeling you in. It fades as gravity takes over.
//
// The well: streaks of light falling into the gate's eye on tightening
// spirals round the well's axis (the line out from the gate through the
// ship), the way round the ship goes, dipping into the mouth as they near
// it; and rings shrinking into it, faint. Seen faintly while the beam has
// you, fully once gravity has you. Under reduced motion all of it holds
// still (a steady beam, the streaks where they are).
//
// createGateWell(parent, { reduced }) → { draw({ st, ship, pull, dt, cut }), shake, dispose() }
//   st: pull.js's state; ship: where it is ({ x, y, z }); pull: the gate's (PULLS'); cut: put it all
//   out at once (the ship taken off elsewhere: a jump, a crossing), else it fades
//   shake, 0 … 1: how hard it shakes the camera, growing as the ship nears the eye in the well

import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const STREAKS = 800;
const OUTER = [2.5, 4]; // where a streak starts falling in, gate radii
const EYE = 0.1; // and where it's gone into the eye, gate radii
const DIP = 0.9; // how far into the mouth a streak has dipped by the eye, gate radii
const TAIL = 0.09; // seconds of its way behind it a streak's tail is
const BEAM = { opacity: 0.3, rings: 22, run: 1.4, fade: 1, narrow: 0.05 }; // (fade: seconds it takes to go once gravity has the ship; narrow: its radius at the ship, gate radii)
// Motes of light streaming down the beam from round the ship to the gate,
// faster than it hauls the ship: from the chase camera they rush on ahead
// and meet at the gate, so you see what's reeling you in (the cone itself,
// seen from its narrow end, covers no more than the gate does)
const MOTES = 480;
const MOTE = { run: 650, tail: 0.08 }; // (units a second down the beam; seconds of its way its streak is)

const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

// uv.y: 1 at the ship, 0 at the gate; the rings' phase is held as it runs on
// toward the gate, so each ring goes from the ship down to the mouth
const BEAM_FRAG = /* glsl */ `
uniform float uT;
uniform float uK;
uniform vec3 uColour;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vView;
void main() {
  float along = vUv.y;
  float face = abs(dot(normalize(vN), normalize(vView)));
  float soft = 0.35 + 0.65 * face;
  float ph = fract(along * ${BEAM.rings.toFixed(1)} + uT * ${BEAM.run.toFixed(2)});
  float ring = smoothstep(0.72, 1.0, 1.0 - abs(ph - 0.5) * 2.0);
  float ends = smoothstep(0.0, 0.06, along) * (1.0 - smoothstep(0.93, 1.0, along));
  float a = uK * soft * ends * (0.5 + 0.9 * ring);
  gl_FragColor = vec4(mix(uColour, vec3(1.0), ring * 0.5), a);
}`;

const RIPPLE_FRAG = /* glsl */ `
uniform float uT;
uniform float uK;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ph = fract(r * 4.0 + uT * 0.45);
  float ring = smoothstep(0.78, 1.0, 1.0 - abs(ph - 0.5) * 2.0);
  float fade = smoothstep(1.0, 0.6, r) * smoothstep(0.1, 0.3, r);
  gl_FragColor = vec4(vec3(0.55, 0.72, 1.0), ring * fade * uK);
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

  // the beam, unit high, its narrow top (+y) at the ship, as wide as the mouth at the gate
  const beamMat = own(new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uColour: { value: new THREE.Color('#8fd0ff') } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const beam = new THREE.Mesh(own(new THREE.CylinderGeometry(BEAM.narrow, 1, 1, 40, 1, true)), beamMat);
  beam.name = 'tractor-beam';
  beam.visible = false;
  beam.frustumCulled = false;
  const coreGeo = own(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)));
  const coreMat = own(new THREE.LineBasicMaterial({ color: '#dff1ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const core = new THREE.Line(coreGeo, coreMat);
  core.name = 'tractor-core';
  core.visible = false;
  core.frustumCulled = false;
  // the motes: each `along` the beam (0 at the ship, 1 at the gate), `round` it and `out` from its
  // middle (a share of its radius there)
  const along = new Float32Array(MOTES);
  const round = new Float32Array(MOTES);
  const out = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) {
    along[i] = rand();
    round[i] = rand() * Math.PI * 2;
    out[i] = 0.25 + 0.75 * Math.sqrt(rand());
  }
  const motePos = new Float32Array(MOTES * 6);
  const moteCol = new Float32Array(MOTES * 6);
  const moteGeo = own(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  const moteMat = own(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const motes = new THREE.LineSegments(moteGeo, moteMat);
  motes.name = 'tractor-motes';
  motes.visible = false;
  motes.frustumCulled = false;
  parent.add(beam, core, motes);
  const side1 = new THREE.Vector3();
  const side2 = new THREE.Vector3();

  // the motes down the beam from `s` (the ship) to `g` (the gate), `l` long, its way `u` (unit, ship to gate)
  function stream(s, g, u, l, gate, k, dt) {
    side1.set(u.z, 0, -u.x);
    if (side1.lengthSq() < 1e-9) side1.set(1, 0, 0);
    side1.normalize();
    side2.crossVectors(u, side1);
    const step = reduced ? 0 : (MOTE.run * dt) / l;
    const tail = (MOTE.run * MOTE.tail) / l;
    for (let i = 0; i < MOTES; i++) {
      along[i] += step;
      if (along[i] > 1) {
        along[i] -= 1;
        round[i] = rand() * Math.PI * 2;
      }
      for (const [j, a] of [[0, along[i]], [3, Math.max(0, along[i] - tail)]]) {
        const r = gate * (BEAM.narrow + (1 - BEAM.narrow) * a) * out[i];
        const c = Math.cos(round[i]) * r;
        const sn = Math.sin(round[i]) * r;
        const o = i * 6 + j;
        motePos[o] = s.x + u.x * a * l + side1.x * c + side2.x * sn;
        motePos[o + 1] = s.y + u.y * a * l + side1.y * c + side2.y * sn;
        motePos[o + 2] = s.z + u.z * a * l + side1.z * c + side2.z * sn;
      }
      // (bright at its head, its tail dark; faded in off the ship and out into the gate)
      const a = along[i];
      const b = k * Math.min(1, a / 0.04) * Math.min(1, (1 - a) / 0.15);
      moteCol.set([0.7 * b, 0.88 * b, b, 0, 0, 0], i * 6);
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteGeo.attributes.color.needsUpdate = true;
  }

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
  let beamK = 0;
  let wellK = 0;
  let shake = 0;
  const axis = new THREE.Vector3();
  const tmp = new THREE.Vector3();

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
    if (cut) {
      beamK = 0;
      wellK = 0;
    }
    // the beam: as hard as it has you; fading once gravity has you
    beamK = caught ? st.k : locked ? Math.max(0, beamK - dt / BEAM.fade) : 0;
    beam.visible = beamK > 0.001;
    core.visible = beam.visible;
    motes.visible = beam.visible;
    if (beam.visible) {
      const g = new THREE.Vector3(...pull.at);
      const s = new THREE.Vector3(ship.x, ship.y, ship.z);
      const d = tmp.copy(s).sub(g);
      const l = d.length() || 1e-6;
      beam.position.copy(g).addScaledVector(d, 0.5);
      beam.quaternion.setFromUnitVectors(UP, d.normalize());
      beam.scale.set(pull.gate, l, pull.gate);
      const pulse = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 9);
      beamMat.uniforms.uT.value = t;
      beamMat.uniforms.uK.value = BEAM.opacity * beamK * pulse;
      coreGeo.attributes.position.array.set([g.x, g.y, g.z, s.x, s.y, s.z]);
      coreGeo.attributes.position.needsUpdate = true;
      coreMat.opacity = 0.7 * beamK * pulse;
      stream(s, g, tmp.copy(g).sub(s).divideScalar(l), l, pull.gate, 1, dt);
      moteMat.opacity = Math.min(1, 1.5 * beamK);
    }
    // the well: faint while the beam has you, all of it once gravity has you; gone at once if cut
    const want = locked ? 1 : caught ? 0.3 * st.k : 0;
    wellK = cut ? 0 : wellK + (want - wellK) * Math.min(1, dt * 1.5);
    if (!locked && !caught && wellK < 0.004) wellK = 0;
    well.visible = wellK > 0;
    // how hard it shakes the camera: a little in the beam, more and more as the ship nears the eye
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
    ripple.scale.setScalar(OUTER[1]);
    rippleMat.uniforms.uT.value = t;
    rippleMat.uniforms.uK.value = 0.14 * wellK;
  }

  return {
    draw,
    get shake() {
      return shake;
    },
    dispose() {
      beam.removeFromParent();
      core.removeFromParent();
      motes.removeFromParent();
      well.removeFromParent();
      for (const x of made) x.dispose();
    },
  };
}
