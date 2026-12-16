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
//   SIDE_INK  the colour of each side's mark, as the sheet has it (--sight-ink's white, --hud-friend, --hud-neutral)
//   markSize(r, u, out) → out { side, arm, line }: the mark's size in px as the sheet has it (flight.css's --side,
//     --arm and --sight-line) for a hull `r` px across at the sight's unit `u`. Pure, tested against the sheet.
//   createSightLayer({ parent, camera, coarse?, zoom? }) → { place(frame), hide(), dispose(), mesh, pip }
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
  const size = { side: 0, arm: 0, line: 0 };
  const local = new THREE.Matrix4();
  const inverse = new THREE.Matrix4();
  const at = new THREE.Vector3();
  let drawn = -1; // (the side and the size last written: the quads are rewritten only when one changes)

  function place(frame) {
    placeMark(frame);
    placePip(frame);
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
  function hide() {
    mesh.visible = false;
    pip.visible = false;
  }
  function dispose() {
    parent.remove(mesh);
    parent.remove(pip);
    geometry.dispose();
    pipGeometry.dispose();
    material.dispose();
    pip.material.dispose();
  }
  return { place, hide, dispose, mesh, pip };
}
