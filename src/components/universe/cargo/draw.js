// Loose cargo drawn (drift.js's pieces): a chunk of ore, a lump of ice, a
// canister with a lit band (two materials, so two draws), a rare's crystals, each kind one InstancedMesh of
// at most DRIFT.max (their shapes and materials are pieces.js's), and a glint for every piece, so a spill
// reads from a distance where a chunk the size of a fifth of the ship is under a pixel; close in, where
// the piece itself shows, its glint fades. A piece drawn in by the tractor glints brighter, a stream of
// motes running from it to the ship (one draw for all of them). Nothing is drawn, and no
// draw is made, while nothing is loose: each mesh is hidden at a count of 0.
// Made once, warmed once (the scene's prepare), written each frame there are
// pieces.
//
// Where ore broke off a rock, a chip: its fresh rubble, a few pale stones on its face round where it broke,
// kept while the visit lasts (CHIPS breaks at most, the oldest let go), one more instanced draw while any is in view.
//
// Inside a mined-out moon's band of tailings, its dust round the ship: motes fixed in the world, lit,
// fading out at the edge of the box they're kept in, so the band reads against the moon behind it.
//
// createDriftDraw(group, { prepare, tier }) → { update(pieces, t, ship), chip({ at, out, size, id: its rock's, for heal }), chipIds(), heal(id), dust(ship | null, r: the moon's radius, ring: its ring's frame, rigs.js's ringFrame: the motes in the ring), warm(prepare),
//   draws() → meshes shown, dustNow() → { shown, lit: the lit motes' places, sizes: theirs in pixels } (the checks'), dispose() }
//   ship: { x, y, z } or null (the beams start there)

import * as THREE from 'three';
import { ringCoords, ringPoint } from './rigs';
import { grained, rockMaterial, stone } from '../../../lib/three/rock';
import { hot } from '../../../lib/three/canvasTexture';
import { PALETTE } from '../palette';
import { DRIFT } from './drift';
import { KINDS, geometryOf, materialOf } from './pieces';
import { upgrade } from '../meshyProps';

// (the glints: just over the bloom's 1.7, so a spill twinkles without flaring; a drawn-in piece hotter)
const GLINT = { ore: hot(PALETTE.sun.hex, 1.9), ice: hot(PALETTE.engine.hex, 2), can: hot(PALETTE.sun.hex, 2.1), rare: hot(PALETTE.nebula.hex, 3.2) };
const HELD = 1.5;
const BEAM = hot(PALETTE.engine.hex, 1.6);
const MOTES = 6; // (a drawn-in piece's stream: this many motes between it and the ship)
// (a glint is a speck for a piece too small to see; where the piece shows, from about this close, it fades)
const NEAR = [1.2, 5];

// a soft round dot for the glints (a point is a square without one): 32 px, made once
function dot() {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (!c) return null;
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const axis = new THREE.Vector3();
const col = new THREE.Color();
const e3 = new THREE.Euler();

export const CHIPS = 24;
const RUBBLE = 6;
const DUST = 1400; // (motes in the dust: enough round the hull to read by parallax, the check's ring step; one draw however many)
export const DUST_BOX = 56;
const BOX = DUST_BOX; // (map units, at most: the box is the moon's radius and a fifth, so a small moon's band is as thick with it)
const DUST_TINT = new THREE.Color('#efe6d4'); // (under 1: drawn over the scene, not added to it, so never blown out on a lit moon or a sun)
// where a mote's trail points on the screen, the dust's shader's sums in plain numbers (for its tests and the check):
// its place `pos` and the ship's velocity `vel` (× MOTE.streak.s) both in the dust's own frame, the map's, turned to the
// camera by the dust's model-view (THREE.Matrix4s), the screen's half size in pixels → [dx, dy], from the mote back
// along where it came from (y up), its length uncapped
export function trailOnScreen(modelView, projection, pos, vel, half) {
  const mv = new THREE.Vector4(pos[0], pos[1], pos[2], 1).applyMatrix4(modelView);
  const turn = new THREE.Vector3(vel[0], vel[1], vel[2]).applyMatrix3(new THREE.Matrix3().setFromMatrix4(modelView));
  const now = mv.clone().applyMatrix4(projection);
  const was = new THREE.Vector4(mv.x + turn.x, mv.y + turn.y, mv.z + turn.z, 1).applyMatrix4(projection);
  return [(was.x / was.w - now.x / now.w) * half[0], (was.y / was.w - now.y / now.w) * half[1]];
}
// a mote's look by how near the ship it is, its own grain g (0..1) for some spread: its size in the world (drawn with
// attenuation, so one a few units off is a soft blob and the far ones specks: parallax tells it from the stars) and
// how solid it is, fading out to the edge of its box. Drawn on the screen MOTE.px wide at most, and at least
export const MOTE = Object.freeze({ size: [0.014, 0.03], px: [1.5, 16], alpha: [0.3, 1], streak: { px: 28, s: 0.06 } }); // (px: CSS pixels, scaled by the pixel ratio as it's drawn)
export function moteLook(o, g = 1) {
  if (!(o < 1)) return { size: MOTE.size[0], alpha: 0 };
  const n = 1 - Math.max(0, o);
  return { size: MOTE.size[0] + (MOTE.size[1] - MOTE.size[0]) * g, alpha: (MOTE.alpha[0] + (MOTE.alpha[1] - MOTE.alpha[0]) * n) * (0.8 + 0.2 * g) };
}
const CHIP = '#ddd2bd'; // (fresh stone, under the weathered skin)
const up = new THREE.Vector3(0, 1, 0);
// each kind's model (../meshyProps.js)
const PROP = { ore: 'ore', ice: 'ice', can: 'canister', rare: 'crystal' };

export function createDriftDraw(group, { prepare = null, tier = 'mid', reduced = false } = {}) {
  const root = new THREE.Group();
  root.name = 'cargo-drift';
  group.add(root);
  const meshes = {};
  for (const kind of KINDS) {
    const m = new THREE.InstancedMesh(geometryOf(kind), materialOf(kind, tier), DRIFT.max);
    m.name = `cargo-${kind}`;
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false; // (the pieces move: its bounds would be stale)
    root.add(m);
    meshes[kind] = m;
    // (from mid up, the piece Meshy made in its place, when it comes: ../meshyProps.js)
    upgrade(m, PROP[kind], { tier, free: true });
  }
  const glintGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array(DRIFT.max * 3);
  const gCol = new Float32Array(DRIFT.max * 3);
  glintGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage));
  glintGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3).setUsage(THREE.DynamicDrawUsage));
  const glints = new THREE.Points(glintGeo, new THREE.PointsMaterial({ size: 9, map: dot(), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glints.name = 'cargo-glints';
  glints.frustumCulled = false;
  glints.visible = false;
  root.add(glints);
  // the tractor's beams: a stream of motes from each piece it's drawing in to the ship, running in
  // (a line a pixel wide read as a wire, not a beam)
  const beamGeo = new THREE.BufferGeometry();
  const bPos = new Float32Array(DRIFT.max * MOTES * 3);
  const bCol = new Float32Array(DRIFT.max * MOTES * 3);
  beamGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3).setUsage(THREE.DynamicDrawUsage));
  beamGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3).setUsage(THREE.DynamicDrawUsage));
  const beams = new THREE.Points(
    beamGeo,
    new THREE.PointsMaterial({ size: 5, map: glints.material.map, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  );
  beams.name = 'cargo-beams';
  beams.frustumCulled = false;
  beams.visible = false;
  root.add(beams);
  // the chips: where a rock broke, its fresh rubble, pale (the stone under the weathered skin), a few
  // small stones lying on the face round where it broke, RUBBLE a break
  const chips = new THREE.InstancedMesh(stone(5, { detail: 2, smooth: true }), grained(rockMaterial({ tier })), CHIPS * RUBBLE);
  chips.material.color.set(CHIP);
  chips.material.flatShading = false; // (round stones, not facets: the low tier's rock is flat-lit)
  chips.name = 'cargo-chips';
  chips.count = 0;
  chips.visible = false;
  root.add(chips);
  const chipList = [];
  const tan = new THREE.Vector3();
  const bit = new THREE.Vector3();
  const chipAt = (c, i) => {
    const o = axis.set(c.out[0], c.out[1], c.out[2]);
    tan.crossVectors(o, Math.abs(o.y) < 0.9 ? up : bit.set(1, 0, 0)).normalize();
    bit.crossVectors(o, tan);
    for (let j = 0; j < RUBBLE; j++) {
      const h = (n) => {
        const x = Math.sin((i * RUBBLE + j) * 12.9898 + n * 78.233) * 43758.5453;
        return x - Math.floor(x);
      };
      const a = h(1) * Math.PI * 2;
      const d = c.size * (0.15 + 0.85 * h(2));
      const k = c.size * (0.1 + 0.16 * h(3));
      p.set(c.at[0], c.at[1], c.at[2]).addScaledVector(tan, Math.cos(a) * d).addScaledVector(bit, Math.sin(a) * d).addScaledVector(o, k * 0.4);
      q.setFromEuler(e3.set(h(4) * 6.28, h(5) * 6.28, h(6) * 6.28));
      s.setScalar(k);
      chips.setMatrixAt(i * RUBBLE + j, m4.compose(p, q, s));
    }
  };

  // the tailings' dust: DUST motes in a box BOX wide round the ship, each fixed in the world and
  // wrapped round as the ship moves (so flying through it, it streams past)
  const dustBase = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST * 3; i++) dustBase[i] = (Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1;
  const dPos = new Float32Array(DUST * 3);
  const dCol = new Float32Array(DUST * 4); // (its tint and how solid it is: drawn over, not added)
  const dSize = new Float32Array(DUST).fill(MOTE.size[0]); // (each one's size in the world: moteLook's)
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 4).setUsage(THREE.DynamicDrawUsage));
  dustGeo.setAttribute('dSize', new THREE.BufferAttribute(dSize, 1).setUsage(THREE.DynamicDrawUsage));
  // (its own shader: a soft disc its size in the world, MOTE.px wide on the screen at most and at least, and while the
  // ship moves a short trail behind it along its motion on the screen, MOTE.streak.px at most; none with motion
  // reduced. One draw: Points, the trail inside each one's square)
  const dustU = { uHalf: { value: new THREE.Vector2(640, 400) }, uVel: { value: new THREE.Vector3() }, uPx: { value: new THREE.Vector2(...MOTE.px) }, uStreak: { value: reduced ? 0 : MOTE.streak.px }, uOn: { value: 1 } };
  const streakPx = reduced ? 0 : MOTE.streak.px;
  const dustMat = new THREE.ShaderMaterial({
    uniforms: dustU,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute float dSize; // (its colour three's own: vec4, the tint and how solid)
      uniform vec2 uHalf;
      uniform vec3 uVel; // (the ship's velocity in the dust's own frame, the map's, × MOTE.streak.s: trailOnScreen's)
      uniform vec2 uPx;
      uniform float uStreak;
      uniform float uOn;
      varying vec4 vColor;
      varying vec2 vTrail;
      varying float vRadius;
      varying float vSide;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec4 clip = projectionMatrix * mv;
        vec4 was = projectionMatrix * vec4(mv.xyz + mat3(modelViewMatrix) * uVel, 1.0);
        vec2 d = (clip.xy / clip.w - was.xy / was.w) * uHalf;
        float len = (uStreak > 0.0 && was.w > 0.0) ? min(length(d), uStreak) : 0.0;
        float px = clamp(dSize * uHalf.y * projectionMatrix[1][1] / max(-mv.z, 1e-3), uPx.x, uPx.y);
        vRadius = px * 0.5;
        vTrail = len > 0.01 ? -normalize(d) * len : vec2(0.0);
        vSide = (px + 2.0 * len) * uOn;
        vColor = color;
        gl_PointSize = vSide;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vColor;
      varying vec2 vTrail;
      varying float vRadius;
      varying float vSide;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * vSide;
        p.y = -p.y;
        float t = dot(vTrail, vTrail) > 0.0 ? clamp(dot(p, vTrail) / dot(vTrail, vTrail), 0.0, 1.0) : 0.0;
        float dd = length(p - vTrail * t);
        float f = 1.0 - smoothstep(vRadius * 0.3, vRadius, dd);
        float a = vColor.a * f * (1.0 - 0.6 * t);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb, a);
      }`,
  });
  const mapVel = new THREE.Vector3();
  const dust = new THREE.Points(dustGeo, dustMat);
  // (the trail by the camera's own motion, in its frame, and the screen's size, as it's drawn)
  dust.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(dustU.uHalf.value).multiplyScalar(0.5);
    // (MOTE's pixels are the page's, CSS pixels: the drawing buffer's are the pixel ratio's more)
    const k = renderer.getPixelRatio?.() ?? 1;
    dustU.uPx.value.set(MOTE.px[0] * k, MOTE.px[1] * k);
    dustU.uStreak.value = streakPx * k;
    // (the map's velocity as it is: the shader turns it by the dust's own model-view, the map's yaw and the camera's turn in one)
    dustU.uVel.value.copy(mapVel).multiplyScalar(MOTE.streak.s);
  };
  dust.name = 'cargo-dust';
  dust.frustumCulled = false;
  dust.visible = false;
  root.add(dust);
  // In the ring's frame (cargo/rigs.js's ringFrame, `ring`): every mote in the ring, laid by its own place across
  // its width, its thickness and round it, the arc a box long round the ship's bearing (its period the ring's
  // round cut to a whole number of boxes, so the motes stay where they are in it as the ship goes round), lit
  // fading out to half a box from the ship: the dust is the ring's, turning with the moon
  const placeRing = (ship, box, ring) => {
    const at = [ship.x, ship.y, ship.z];
    const c = ringCoords(ring, at);
    const mid = (ring.inner + ring.outer) / 2;
    const round = 2 * Math.PI * mid;
    const per = round / Math.max(1, Math.round(round / box));
    const lo = Math.atan2(c.b, c.a) * mid - per / 2;
    for (let i = 0; i < DUST; i++) {
      const s = lo + ((((Math.abs(dustBase[i * 3]) * per - lo) % per) + per) % per);
      const rho = ring.inner + Math.abs(dustBase[i * 3 + 1]) * (ring.outer - ring.inner);
      const h = (Math.abs(dustBase[i * 3 + 2]) * 2 - 1) * ring.half;
      const w = ringPoint(ring, rho * Math.cos(s / mid), rho * Math.sin(s / mid), h);
      dPos.set(w, i * 3);
      const o = Math.hypot(w[0] - at[0], w[1] - at[1], w[2] - at[2]) / (box / 2);
      const look = moteLook(o, Math.abs(dustBase[i * 3 + 1]));
      dCol.set([DUST_TINT.r, DUST_TINT.g, DUST_TINT.b, look.alpha], i * 4);
      dSize[i] = look.size;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.color.needsUpdate = true;
    dustGeo.attributes.dSize.needsUpdate = true;
  };
  const placeDust = (ship, box) => {
    const BOX = box;
    const lo = [ship.x - BOX / 2, ship.y - BOX / 2, ship.z - BOX / 2];
    for (let i = 0; i < DUST; i++) {
      let d2 = 0;
      for (let a = 0; a < 3; a++) {
        const b = Math.abs(dustBase[i * 3 + a]) * BOX;
        const w = lo[a] + ((((b - lo[a]) % BOX) + BOX) % BOX);
        dPos[i * 3 + a] = w;
        const o = (w - (lo[a] + BOX / 2)) / (BOX / 2);
        d2 += o * o;
      }
      const look = moteLook(Math.sqrt(d2), Math.abs(dustBase[i * 3]));
      dCol.set([DUST_TINT.r, DUST_TINT.g, DUST_TINT.b, look.alpha], i * 4);
      dSize[i] = look.size;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustGeo.attributes.color.needsUpdate = true;
    dustGeo.attributes.dSize.needsUpdate = true;
  };

  // (warmed once with something to draw, then hidden again)
  const warm = (prepare) => {
    for (const m of Object.values(meshes)) (m.count = 1), (m.visible = true);
    dust.visible = true;
    if (!chipList.length) (chips.count = 1), (chips.visible = true);
    glintGeo.setDrawRange(0, 1);
    glints.visible = true;
    beamGeo.setDrawRange(0, 1);
    beams.visible = true;
    return Promise.resolve(prepare(root)).finally(() => {
      for (const m of Object.values(meshes)) if (!m.userData.live) (m.count = 0), (m.visible = false);
      if (!glints.userData.live) glints.visible = false;
      if (!beams.userData.live) beams.visible = false;
      chips.count = chipList.length * RUBBLE;
      chips.visible = chipList.length > 0;
      if (!dust.userData.live) dust.visible = false;
    });
  };
  if (prepare) warm(prepare);

  const counts = { ore: 0, ice: 0, can: 0, rare: 0 };
  return {
    update(pieces, t, ship = null) {
      for (const k of KINDS) counts[k] = 0;
      let n = 0;
      let b = 0;
      for (const pc of pieces) {
        const m = meshes[pc.kind];
        const i = counts[pc.kind]++;
        const fade = Math.min(1, (pc.life - pc.age) / DRIFT.fade);
        q.setFromAxisAngle(axis.set(pc.axis[0], pc.axis[1], pc.axis[2]), pc.spin * (t + pc.id));
        s.setScalar(pc.size * Math.max(0.05, fade));
        m.setMatrixAt(i, m4.compose(p.set(pc.at[0], pc.at[1], pc.at[2]), q, s));
        gPos.set(pc.at, n * 3);
        const away = ship ? Math.hypot(pc.at[0] - ship.x, pc.at[1] - ship.y, pc.at[2] - ship.z) : NEAR[1];
        const far = Math.min(1, Math.max(0.12, (away - NEAR[0]) / (NEAR[1] - NEAR[0])));
        col.copy(GLINT[pc.kind]).multiplyScalar(fade * far * (pc.held ? HELD : 1) * (0.75 + 0.25 * Math.sin(t * 5 + pc.id * 1.7)));
        gCol.set([col.r, col.g, col.b], n * 3);
        n++;
        if (pc.held && ship) {
          // (motes running from the piece in to the ship, brightest midway, gone at either end)
          for (let j = 0; j < MOTES; j++) {
            const u = (t * 1.6 + j / MOTES + pc.id * 0.37) % 1;
            const k = Math.sin(u * Math.PI) * fade;
            bPos.set([pc.at[0] + (ship.x - pc.at[0]) * u, pc.at[1] + (ship.y - pc.at[1]) * u, pc.at[2] + (ship.z - pc.at[2]) * u], b * 3);
            bCol.set([BEAM.r * k, BEAM.g * k, BEAM.b * k], b * 3);
          b++;
        }
        }
      }
      for (const k of KINDS) {
        const m = meshes[k];
        m.userData.live = counts[k] > 0;
        m.count = counts[k];
        m.visible = counts[k] > 0;
        if (m.count) m.instanceMatrix.needsUpdate = true;
      }
      glints.userData.live = n > 0;
      glints.visible = n > 0;
      glintGeo.setDrawRange(0, n);
      beams.userData.live = b > 0;
      beams.visible = b > 0;
      beamGeo.setDrawRange(0, b);
      if (b) {
        beamGeo.attributes.position.needsUpdate = true;
        beamGeo.attributes.color.needsUpdate = true;
      }
      if (n) {
        glintGeo.attributes.position.needsUpdate = true;
        glintGeo.attributes.color.needsUpdate = true;
      }
    },
    warm,
    // the band's dust round the ship, or none
    dust(ship, r = BOX, ring = null, vel = null) {
      if (vel) mapVel.set(vel[0], vel[1], vel[2]);
      else mapVel.set(0, 0, 0);
      dust.userData.live = Boolean(ship);
      dust.visible = Boolean(ship);
      const box = Math.min(BOX, Math.max(6, r * 1.2));
      if (ship && ring) placeRing(ship, box, ring);
      else if (ship) placeDust(ship, box);
    },
    // (the checks': whether the dust is shown, and where its lit motes are)
    dustNow: () => ({ shown: dust.visible, lit: Array.from({ length: DUST }, (_, i) => i).filter((i) => dCol[i * 4 + 3] > 0).map((i) => [dPos[i * 3], dPos[i * 3 + 1], dPos[i * 3 + 2]]), sizes: Array.from({ length: DUST }, (_, i) => i).filter((i) => dCol[i * 4 + 3] > 0).map((i) => dSize[i]) }),
    // a chip where a rock broke (at its face, `out` the way out of it, `size` the rock's radius)
    chip({ at, out, size, id = null }) {
      if (!at || !out || !(size > 0)) return;
      // (spread over a patch an eighth of the rock across, never smaller than the ship nor bigger than 2.5 units)
      const k = Math.min(2.5, Math.max(0.4, size * 0.12));
      if (chipList.length >= CHIPS) chipList.shift();
      chipList.push({ at: [...at], out: [...out], size: k, id });
      chipList.forEach(chipAt);
      chips.count = chipList.length * RUBBLE;
      chips.visible = true;
      chips.instanceMatrix.needsUpdate = true;
      chips.computeBoundingSphere();
    },
    // the rocks with chips (cargo/heal.js), and a rock's chips cleared, its rest ended
    chipIds: () => [...new Set(chipList.map((c) => c.id).filter((id) => id != null))],
    heal(id) {
      const n = chipList.length;
      for (let i = chipList.length - 1; i >= 0; i--) if (chipList[i].id === id) chipList.splice(i, 1);
      if (chipList.length === n) return;
      chipList.forEach(chipAt);
      chips.count = chipList.length * RUBBLE;
      chips.visible = chipList.length > 0;
      chips.instanceMatrix.needsUpdate = true;
      if (chipList.length) chips.computeBoundingSphere();
    },
    draws: () => KINDS.reduce((n, k) => n + (meshes[k].visible ? [meshes[k].material].flat().length : 0), 0) + (glints.visible ? 1 : 0) + (beams.visible ? 1 : 0) + (chips.visible ? 1 : 0) + (dust.visible ? 1 : 0),
    dispose() {
      for (const m of Object.values(meshes)) {
        m.geometry.dispose();
        for (const mat of [m.material].flat()) mat.dispose();
        m.dispose();
      }
      glintGeo.dispose();
      glints.material.map?.dispose();
      glints.material.dispose();
      beamGeo.dispose();
      beams.material.dispose();
      dustGeo.dispose();
      dust.material.dispose();
      chips.geometry.dispose();
      chips.material.dispose();
      chips.dispose();
      root.removeFromParent();
    },
  };
}
