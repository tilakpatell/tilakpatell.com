// The sight in the picture: the pick's mark drawn in the map's own scene, at the target's depth, in place of the
// overlay's spans (the design: docs/superpowers/specs/2026-12-15-lock-on-and-flight-sight-design.md, §4). It goes
// through the map's lens and its post chain with everything else, and is depth-tested, so a hull or a cockpit strut
// nearer than the target stands in front of it as it would of a sight projected out there; nothing behind it can
// hide it, and it stands clear of the target's own hull by the mark's margin.
//
// The pick's mark on the screen and the lead pip are drawn here (the pip's two half rings at the lead's own depth,
// apart by what the rules lack of trust in it, eased by the writer: flight.css's --q).
// The pick's mark is its side by its shape as the sheet draws it: a foe's four corners, a
// friend's four arcs (the corners rounded), a neutral's four flat ticks at the middles of its sides. The arrow at the
// edge, the ring and every word stay the overlay's (flightHud.js), which puts its own marks away while this draws them
// (the record's `layered`).
//
//   cornerQuads(side, arm, line, out) → out: a foe's corners as 8 quads (4 corners × 2 arms), 12 numbers a quad (x, y, z
//     a vertex), in pixels round the mark's middle, y up. Pure, tested.
//   markQuads(side, kind, size, out) → the number of quads written: a foe's corners, a friend's arcs (ARC segments a
//     corner) or a neutral's ticks, the rest of `out` left as nought (a quad of no size draws nothing). Pure, tested.
//   pipQuads(q, u, out) → out: the lead pip's two half rings as 2 × ARC strokes in px round its middle, each pushed out
//     from the middle by (1 − q) × 6 units, of five units' radius, as the sheet draws them. Pure, tested.
//   ringQuads(r, line, share, out) → the number of strokes written: an arc of a ring of radius r from the top clockwise
//     as far round as `share` (0…1), RING strokes to the whole, the rest of `out` left as nought. Pure, tested.
//   reticleQuads(now, u, out) → the number of quads written: the reticle as FlightHud.jsx's svg draws it, in px round
//     the guns' meeting point. At rest four arcs of a 13-unit ring, open on the axes, and a dot; now (a shot will land:
//     the record's `hot`) the ring whole and drawn in to 9 units, four ticks pointing in and no dot. Pure, tested.
//   tickQuads(kind, u, out) → the number written: a hit's four diagonal ticks outside the ring, a weak spot's the same
//     doubled, a kill's eight (kind 'hit' | 'crit' | 'kill'), as the svg's paths. Pure, tested.
//   arcQuads(angle, line, out, alpha) → the hit arc as ARC_STROKES strokes round the reticle at the layout's radius
//     (HIT_R px, the sheet's 66), seventy degrees centred on `angle` (0 ahead at the top, clockwise), twice the line;
//     `alpha` (one a vertex) full over its middle and fading to nothing at both ends, as the sheet's gradient. Pure, tested.
//   SIDE_INK  the colour of each side's mark, as the sheet has it (--sight-ink's white, --hud-friend, --hud-neutral)
//   markSize(r, u, out) → out { side, arm, line }: the mark's size in px as the sheet has it (flight.css's --side,
//     --arm and --sight-line) for a hull `r` px across at the sight's unit `u`. Pure, tested against the sheet.
//   createSightLayer({ parent, camera, coarse?, zoom? }) → { place(frame), hide(), dispose(), mesh, pip, ring, track,
//     reticle, ticks, arc }
//     ring and track: the missile lock's ring round the pick's mark, its arc in the ink (in the map's accent, brighter
//     than the film's white so its own bloom is the sight's one glow, once locked: frame.accent) and its faint whole
//     coarse: a coarse pointer (the page's, unless said); zoom(): the HUD's scale now (the window's, by frame.js's hudZoom)
//     parent: what the map's ships hang in (the universe map's `map` group: a thing hung at its scene's root is not
//     drawn there; the galaxy's scene); the mark is placed in that parent's frame; camera: the map's; place fills frame.layered and moves the mesh:
//     the record is frame.js's (lock.x, y in canvas px, z the depth in front, r; frame.h and frame.tanHalf the view's)
import * as THREE from 'three';
import { hudZoom } from './frame.js';

const pageCoarse = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
const pageZoom = () => (typeof window === 'undefined' ? 1 : hudZoom(window.innerWidth, window.innerHeight));

export const ARC = 6; // (a friend's corner: a quarter ring in this many strokes)
export const QUADS = 4 * ARC; // (the most any side's mark takes)
export const RING = 48; // (a whole ring in this many strokes)
export const TRACK = 0.2; // (the ring's faint whole, under the arc: the sheet's white at 0.2)
export const GLOW = 2.2; // (the locked ring over the film's white, so the map's own bloom takes it: the sight's one glow)

export function ringQuads(r, line, share, out = new Float32Array(RING * 12)) {
  out.fill(0);
  const n = Math.max(0, Math.ceil(RING * (share < 0 ? 0 : share > 1 ? 1 : share) - 1e-9)); // (an empty arc is nought, not −0)
  const end = (share > 1 ? 1 : share) * Math.PI * 2;
  for (let k = 0; k < n; k++) {
    const a0 = (k / RING) * Math.PI * 2;
    const a1 = Math.min(((k + 1) / RING) * Math.PI * 2, end);
    stroke(out, k, r * Math.sin(a0), r * Math.cos(a0), r * Math.sin(a1), r * Math.cos(a1), line);
  }
  return n;
}

export const AMBER = 0xffb347; // (a weak spot's ticks: the sheet's --sight-amber)
export const RETICLE_QUADS = RING + 4; // (the most the reticle takes: the whole ring and four ticks)

// a stroke between two points given in the svg's units (y down), scaled by the unit and turned to y up
const svgStroke = (out, i, x0, y0, x1, y1, u) => stroke(out, i, x0 * u, -y0 * u, x1 * u, -y1 * u, 1.5 * u);

export function reticleQuads(now, u, out = new Float32Array(RETICLE_QUADS * 12)) {
  out.fill(0);
  const line = 1.5 * u;
  let i = 0;
  if (now) {
    // the whole ring at 9 units, and four ticks from it 3 units in along the axes
    const r = 9 * u;
    for (let k = 0; k < RING; k++) {
      const a0 = (k / RING) * Math.PI * 2;
      const a1 = ((k + 1) / RING) * Math.PI * 2;
      stroke(out, i++, r * Math.cos(a0), r * Math.sin(a0), r * Math.cos(a1), r * Math.sin(a1), line);
    }
    for (const [x0, y0, x1, y1] of [[0, -9, 0, -6], [0, 9, 0, 6], [-9, 0, -6, 0], [9, 0, 6, 0]]) svgStroke(out, i++, x0, y0, x1, y1, u);
    return i;
  }
  // four arcs of 62°, from 14° to 76° in each quarter (the svg's dash: 62 on, 28 off, begun 14 round), and the dot
  const r = 13 * u;
  for (let q = 0; q < 4; q++) {
    for (let k = 0; k < ARC; k++) {
      const a0 = ((q * 90 + 14 + (k / ARC) * 62) * Math.PI) / 180;
      const a1 = ((q * 90 + 14 + ((k + 1) / ARC) * 62) * Math.PI) / 180;
      stroke(out, i++, r * Math.cos(a0), r * Math.sin(a0), r * Math.cos(a1), r * Math.sin(a1), line);
    }
  }
  stroke(out, i++, -u, 0, u, 0, 2 * u); // (the dot: two units across)
  return i;
}

// the svg's tick paths, a stroke each: [x0, y0, x1, y1]
const TICKS = {
  hit: [[10.6, 10.6, 14.1, 14.1], [-10.6, 10.6, -14.1, 14.1], [10.6, -10.6, 14.1, -14.1], [-10.6, -10.6, -14.1, -14.1]],
  crit: [[11.6, 9.6, 15.1, 13.1], [9.6, 11.6, 13.1, 15.1], [-11.6, 9.6, -15.1, 13.1], [-9.6, 11.6, -13.1, 15.1], [11.6, -9.6, 15.1, -13.1], [9.6, -11.6, 13.1, -15.1], [-11.6, -9.6, -15.1, -13.1], [-9.6, -11.6, -13.1, -15.1]],
  kill: [[10.6, 10.6, 17, 17], [-10.6, 10.6, -17, 17], [10.6, -10.6, 17, -17], [-10.6, -10.6, -17, -17], [0, -15, 0, -24], [0, 15, 0, 24], [-15, 0, -24, 0], [15, 0, 24, 0]],
};

export function tickQuads(kind, u, out = new Float32Array(8 * 12)) {
  out.fill(0);
  const t = TICKS[kind] ?? [];
  for (let i = 0; i < t.length; i++) svgStroke(out, i, t[i][0], t[i][1], t[i][2], t[i][3], u);
  return t.length;
}

export const HIT_R = 66; // (the hit arc's radius in px, the layout's, as the sheet's 132 px box: not the sight's unit)
export const ARC_STROKES = 14; // (seventy degrees in this many strokes, five degrees each)
export const WARN = 0xff4632; // (what is on you: the sheet's --sight-warn)

// how much of the arc shows at a point `deg` degrees from its start (of 70): the sheet's gradient, nothing at either
// end, whole from 14 to 56
const arcShare = (deg) => (deg <= 0 || deg >= 70 ? 0 : deg < 14 ? deg / 14 : deg > 56 ? (70 - deg) / 14 : 1);

export function arcQuads(angle, line, out = new Float32Array(ARC_STROKES * 12), alpha = new Float32Array(ARC_STROKES * 4)) {
  const w = 2 * line;
  const r = HIT_R - w / 2;
  for (let k = 0; k < ARC_STROKES; k++) {
    const d0 = (k / ARC_STROKES) * 70;
    const d1 = ((k + 1) / ARC_STROKES) * 70;
    const a0 = angle + ((d0 - 35) * Math.PI) / 180;
    const a1 = angle + ((d1 - 35) * Math.PI) / 180;
    stroke(out, k, r * Math.sin(a0), r * Math.cos(a0), r * Math.sin(a1), r * Math.cos(a1), w);
    // (a stroke's four corners: the first two at its start, the last two at its end)
    alpha[k * 4] = alpha[k * 4 + 1] = arcShare(d0);
    alpha[k * 4 + 2] = alpha[k * 4 + 3] = arcShare(d1);
  }
  return out;
}

export const SIDE_INK = Object.freeze({ foe: 0xffffff, friend: 0x6dff9a, neutral: 0xc9d2dc });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function markSize(r, u, out = { side: 0, arm: 0, line: 0 }) {
  out.side = Math.max(18 * u, r + 8 * u);
  out.arm = clamp(out.side / 5, 5 * u, 14 * u);
  out.line = 1.5 * u;
  return out;
}

// one quad: its four corners, counter-clockwise from the lower left
const quad = (out, i, x0, y0, x1, y1) => {
  const o = i * 12;
  out[o] = x0; out[o + 1] = y0; out[o + 2] = 0;
  out[o + 3] = x1; out[o + 4] = y0; out[o + 5] = 0;
  out[o + 6] = x1; out[o + 7] = y1; out[o + 8] = 0;
  out[o + 9] = x0; out[o + 10] = y1; out[o + 11] = 0;
};

// one stroke from (x0, y0) to (x1, y1), `w` wide, as a quad
const stroke = (out, i, x0, y0, x1, y1, w) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const k = w / 2 / (Math.hypot(dx, dy) || 1);
  const nx = -dy * k;
  const ny = dx * k;
  const o = i * 12;
  out[o] = x0 + nx; out[o + 1] = y0 + ny; out[o + 2] = 0;
  out[o + 3] = x0 - nx; out[o + 4] = y0 - ny; out[o + 5] = 0;
  out[o + 6] = x1 - nx; out[o + 7] = y1 - ny; out[o + 8] = 0;
  out[o + 9] = x1 + nx; out[o + 10] = y1 + ny; out[o + 11] = 0;
};

export function markQuads(side, kind, size, out = new Float32Array(QUADS * 12)) {
  out.fill(0);
  const h = side / 2;
  const { arm, line } = size;
  if (kind === 'friend') {
    // a quarter ring a corner, its middle the arm's inner corner, along the line's middle (the sheet's rounded box)
    const r = arm - line / 2;
    let i = 0;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = sx * (h - arm);
        const cy = sy * (h - arm);
        for (let k = 0; k < ARC; k++) {
          const a0 = (k / ARC) * (Math.PI / 2);
          const a1 = ((k + 1) / ARC) * (Math.PI / 2);
          stroke(out, i++, cx + sx * r * Math.cos(a0), cy + sy * r * Math.sin(a0), cx + sx * r * Math.cos(a1), cy + sy * r * Math.sin(a1), line);
        }
      }
    }
    return i;
  }
  if (kind === 'neutral') {
    // a flat tick at the middle of each side, an arm long, inside the box
    const t = h - line / 2;
    stroke(out, 0, -arm / 2, t, arm / 2, t, line);
    stroke(out, 1, -arm / 2, -t, arm / 2, -t, line);
    stroke(out, 2, t, -arm / 2, t, arm / 2, line);
    stroke(out, 3, -t, -arm / 2, -t, arm / 2, line);
    return 4;
  }
  cornerQuads(side, arm, line, out);
  return 8;
}

export function pipQuads(q, u, out = new Float32Array(2 * ARC * 12)) {
  const line = 1.5 * u;
  const r = 5 * u - line / 2;
  const gap = (1 - (q < 0 ? 0 : q > 1 ? 1 : q)) * 6 * u;
  let i = 0;
  for (const sx of [-1, 1]) {
    // a half ring a side, from the top round its own side to the foot
    for (let k = 0; k < ARC; k++) {
      const a0 = Math.PI / 2 + (k / ARC) * Math.PI;
      const a1 = Math.PI / 2 + ((k + 1) / ARC) * Math.PI;
      stroke(out, i++, sx * (gap - r * Math.cos(a0)), r * Math.sin(a0), sx * (gap - r * Math.cos(a1)), r * Math.sin(a1), line);
    }
  }
  return out;
}

export function cornerQuads(side, arm, line, out = new Float32Array(QUADS * 12)) {
  const h = side / 2;
  let i = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      // the arm along the top or the foot, then the one up the side: both inside the mark's box, the line's width in
      const xa = sx * h;
      const xb = sx * (h - arm);
      const ya = sy * h;
      const yb = sy * (h - arm);
      quad(out, i++, Math.min(xa, xb), Math.min(ya, sy * (h - line)), Math.max(xa, xb), Math.max(ya, sy * (h - line)));
      quad(out, i++, Math.min(xa, sx * (h - line)), Math.min(ya, yb), Math.max(xa, sx * (h - line)), Math.max(ya, yb));
    }
  }
  return out;
}

export function createSightLayer({ parent, camera, coarse = pageCoarse(), zoom = pageZoom }) {
  const positions = new Float32Array(QUADS * 12);
  const index = [];
  for (let q = 0; q < QUADS; q++) index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(index);
  // (the ink: white at the sheet's 0.86, unlit, under the film's white so it is paper and not a lamp; no depth written,
  // so it never hides what is drawn after it)
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sight-layer';
  mesh.frustumCulled = false; // (its box is rewritten in place: eight quads are not worth a cull)
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  mesh.renderOrder = 10;
  parent.add(mesh);
  // the lead pip: its own few quads, always the ink, at the lead's depth
  const pipPositions = new Float32Array(2 * ARC * 12);
  const pipGeometry = new THREE.BufferGeometry();
  pipGeometry.setAttribute('position', new THREE.BufferAttribute(pipPositions, 3));
  pipGeometry.setIndex(index.slice(0, 2 * ARC * 6));
  const pip = new THREE.Mesh(pipGeometry, material.clone());
  pip.name = 'sight-pip';
  pip.frustumCulled = false;
  pip.matrixAutoUpdate = false;
  pip.visible = false;
  pip.renderOrder = 10;
  parent.add(pip);
  let pipDrawn = -1;
  // the missile lock's ring: a faint whole (the track) and the arc over it, each its own few quads round the mark
  const ringIndex = index.length >= RING * 6 ? index.slice(0, RING * 6) : Array.from({ length: RING }, (_, q) => [q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3]).flat();
  const ringMesh = (name, opacity) => {
    const p = new THREE.Float32BufferAttribute(new Float32Array(RING * 12), 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', p);
    g.setIndex(ringIndex);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.name = name;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.visible = false;
    m.renderOrder = 10;
    parent.add(m);
    return m;
  };
  const track = ringMesh('sight-ring-track', TRACK);
  const ring = ringMesh('sight-ring', 0.86);
  let ringDrawn = -1;
  // the reticle and its ticks, at the guns' meeting point: two more meshes of the same kind
  const quadIndex = (n) => Array.from({ length: n }, (_, q) => [q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3]).flat();
  const flat = (name, n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 12), 3));
    g.setIndex(quadIndex(n));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.86, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.name = name;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.visible = false;
    m.renderOrder = 10;
    parent.add(m);
    return m;
  };
  const reticle = flat('sight-reticle', RETICLE_QUADS);
  const ticks = flat('sight-ticks', 8);
  let reticleDrawn = -1;
  // the hit arc: its own strokes, each corner its own alpha (the fade to both ends), in the red of what is on you
  const arcGeometry = new THREE.BufferGeometry();
  arcGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(ARC_STROKES * 12), 3));
  // (a BufferAttribute over the array itself: a Float32BufferAttribute would copy it, and writes here would reach nothing)
  const arcColour = new Float32Array(ARC_STROKES * 4 * 4);
  arcGeometry.setAttribute('color', new THREE.BufferAttribute(arcColour, 4));
  arcGeometry.setIndex(quadIndex(ARC_STROKES));
  const arc = new THREE.Mesh(arcGeometry, new THREE.MeshBasicMaterial({ color: WARN, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  arc.name = 'sight-arc';
  arc.frustumCulled = false;
  arc.matrixAutoUpdate = false;
  arc.visible = false;
  arc.renderOrder = 10;
  parent.add(arc);
  const arcAlpha = new Float32Array(ARC_STROKES * 4);
  let arcDrawn = NaN;
  let ticksDrawn = -1;
  let accent = '';
  const size = { side: 0, arm: 0, line: 0 };
  const local = new THREE.Matrix4();
  const inverse = new THREE.Matrix4();
  const at = new THREE.Vector3();
  let drawn = -1; // (the side and the size last written: the quads are rewritten only when one changes)

  function place(frame) {
    placeMark(frame);
    placePip(frame);
    placeRing(frame);
    placeReticle(frame);
    placeArc(frame);
  }
  function placeMark(frame) {
    const lock = frame.lock;
    const rect = frame.rect;
    const on = Boolean(frame.on && !frame.foot && lock.on && SIDE_INK[lock.side] !== undefined && lock.z > 0 && frame.h > 0 && rect && lock.x >= rect.x && lock.x <= rect.x + rect.w && lock.y >= rect.y && lock.y <= rect.y + rect.h);
    frame.layered = on;
    mesh.visible = on;
    if (!on) return;
    markSize(lock.r, zoom() * (coarse ? 1.25 : 1), size);
    // (one whole number, no string made a frame: the side, then the size and the arm in quarter pixels)
    const key = (lock.side === 'friend' ? 1 : lock.side === 'neutral' ? 2 : 0) * 1e9 + Math.round(size.side * 4) * 4096 + Math.round(size.arm * 4);
    if (key !== drawn) {
      drawn = key;
      markQuads(size.side, lock.side, size, positions);
      material.color.setHex(SIDE_INK[lock.side]);
      geometry.attributes.position.needsUpdate = true;
    }
    // its middle: the canvas point through the camera's own projection (the map frames its ship off the middle of the
    // view, so the lens is not centred), at the target's depth less the mark's half size, so the target's own hull
    // never stands in front of its mark
    const reach = (2 * lock.z * frame.tanHalf) / frame.h;
    put(mesh, frame, lock.x, lock.y, Math.max(camera.near * 2, lock.z - (size.side / 2) * reach));
  }
  // an object at a canvas point and a depth in front, a pixel there in the world's units: through the camera's own
  // projection, then into the parent's frame (the parent may be turned, as the universe map's is)
  function put(obj, frame, x, y, z) {
    const w = frame.h * camera.aspect;
    const per = (2 * z * frame.tanHalf) / frame.h;
    at.set((x / w) * 2 - 1, 1 - (y / frame.h) * 2, 0.5).applyMatrix4(camera.projectionMatrixInverse);
    at.multiplyScalar(-z / at.z);
    local.makeScale(per, per, per).setPosition(at);
    obj.matrix.multiplyMatrices(camera.matrixWorld, local);
    parent.updateWorldMatrix(true, false);
    obj.matrix.premultiply(inverse.copy(parent.matrixWorld).invert());
    obj.matrixWorldNeedsUpdate = true;
  }
  function placePip(frame) {
    const lead = frame.lead;
    const on = Boolean(frame.on && !frame.foot && lead.on && lead.z > 0 && frame.h > 0);
    frame.pipLayered = on;
    pip.visible = on;
    if (!on) return;
    const u = zoom() * (coarse ? 1.25 : 1);
    // (one whole number: the halves' closing in hundredths and the unit in quarter pixels)
    const key = Math.round(lead.eased * 100) * 4096 + Math.round(u * 4);
    if (key !== pipDrawn) {
      pipDrawn = key;
      pipQuads(lead.eased, u, pipPositions);
      pipGeometry.attributes.position.needsUpdate = true;
    }
    put(pip, frame, lead.x, lead.y, Math.max(camera.near * 2, lead.z));
  }
  function placeRing(frame) {
    const lock = frame.lock;
    const on = Boolean(frame.layered && lock.missile !== 'none');
    frame.ringLayered = on;
    const locked = on && lock.missile === 'locked';
    ring.visible = on;
    track.visible = on && !locked;
    if (!on) return;
    // (round the mark, five units out: the sheet's inset; the arc as far round as the lock has come, whole once locked)
    const u = zoom() * (coarse ? 1.25 : 1);
    const r = size.side / 2 + 5 * u - size.line / 2;
    const share = locked ? 1 : lock.acq;
    const key = (locked ? 1 : 0) * 1e12 + Math.round(share * 1000) * 1e6 + Math.round(r * 4) * 64 + Math.round(u * 4);
    if (key !== ringDrawn) {
      ringDrawn = key;
      ringQuads(r, size.line, share, ring.geometry.attributes.position.array);
      ring.geometry.attributes.position.needsUpdate = true;
      ringQuads(r, size.line, 1, track.geometry.attributes.position.array);
      track.geometry.attributes.position.needsUpdate = true;
      ring.material.color.set(0xffffff);
      if (locked) ring.material.color.set(frame.accent || '#ff6a52').multiplyScalar(GLOW);
      accent = locked ? frame.accent : '';
    } else if (locked && frame.accent !== accent) {
      accent = frame.accent;
      ring.material.color.set(accent || '#ff6a52').multiplyScalar(GLOW);
    }
    ring.matrix.copy(mesh.matrix);
    track.matrix.copy(mesh.matrix);
    ring.matrixWorldNeedsUpdate = true;
    track.matrixWorldNeedsUpdate = true;
  }
  function placeReticle(frame) {
    const ret = frame.reticle;
    const on = Boolean(frame.on && !frame.foot && ret.on && ret.z > 0 && frame.h > 0);
    frame.reticleLayered = on;
    reticle.visible = on;
    if (!on) {
      ticks.visible = false;
      return;
    }
    const u = zoom() * (coarse ? 1.25 : 1);
    // (one whole number: now or not, and the unit in quarter pixels)
    const key = (ret.hot ? 1 : 0) * 1e6 + Math.round(u * 4);
    if (key !== reticleDrawn) {
      reticleDrawn = key;
      reticleQuads(ret.hot, u, reticle.geometry.attributes.position.array);
      reticle.geometry.attributes.position.needsUpdate = true;
      reticle.material.color.set(ret.hot ? frame.accent || '#ff6a52' : 0xffffff);
    }
    put(reticle, frame, ret.x, ret.y, ret.z);
    // a hit's, a weak spot's or a kill's ticks, the kill's over the others, while the record's flag is up (no going
    // out: in the scene they are there or not, as with motion reduced)
    const kind = ret.kill ? 'kill' : ret.crit ? 'crit' : ret.hit ? 'hit' : null;
    ticks.visible = Boolean(kind);
    if (!kind) return;
    const tk = (kind === 'kill' ? 2 : kind === 'crit' ? 1 : 0) * 1e6 + Math.round(u * 4);
    if (tk !== ticksDrawn) {
      ticksDrawn = tk;
      tickQuads(kind, u, ticks.geometry.attributes.position.array);
      ticks.geometry.attributes.position.needsUpdate = true;
      ticks.material.color.set(kind === 'crit' ? AMBER : 0xffffff);
    }
    ticks.matrix.copy(reticle.matrix);
    ticks.matrixWorldNeedsUpdate = true;
  }
  // the hit arc round the reticle, turned to where the last hit came from, while the record has it: in the reticle's own
  // place, a pixel there a pixel on the screen, so its radius is the layout's 66 px
  function placeArc(frame) {
    const on = Boolean(frame.reticleLayered && frame.arc.on);
    frame.arcLayered = on;
    arc.visible = on;
    if (!on) return;
    const u = zoom() * (coarse ? 1.25 : 1);
    // (the angle in thousandths of a radian and the unit: one number)
    const key = Math.round(frame.arc.angle * 1000) * 64 + Math.round(u * 4);
    if (key !== arcDrawn) {
      arcDrawn = key;
      arcQuads(frame.arc.angle, 1.5 * u, arcGeometry.attributes.position.array, arcAlpha);
      // (white times the material's red, its alpha the fade)
      for (let i = 0; i < arcAlpha.length; i++) {
        arcColour[i * 4] = arcColour[i * 4 + 1] = arcColour[i * 4 + 2] = 1;
        arcColour[i * 4 + 3] = arcAlpha[i];
      }
      arcGeometry.attributes.position.needsUpdate = true;
      arcGeometry.attributes.color.needsUpdate = true;
    }
    arc.matrix.copy(reticle.matrix);
    arc.matrixWorldNeedsUpdate = true;
  }
  function hide() {
    arc.visible = false;
    reticle.visible = false;
    ticks.visible = false;
    mesh.visible = false;
    pip.visible = false;
    ring.visible = false;
    track.visible = false;
  }
  function dispose() {
    parent.remove(mesh);
    parent.remove(pip);
    for (const m of [ring, track, reticle, ticks, arc]) {
      parent.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    geometry.dispose();
    pipGeometry.dispose();
    material.dispose();
    pip.material.dispose();
  }
  return { place, hide, dispose, mesh, pip, ring, track, reticle, ticks, arc };
}
