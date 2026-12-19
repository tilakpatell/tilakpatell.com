// The Falcon's cabin past an arm's reach (./falcon.js puts it in): the
// consoles wrapping round the front, the two seats, and what the cabin is
// crowded with between them. Each console's sloped face sits in a frame,
// its body faced with bolted plates and a vent at its foot; every row of
// switches is guarded by a pair of rails, the odd switch under a red cover,
// a label under each row; the screens sit in hoods behind a bezel and a
// sheen of glass; the seats are rolls of quilted leather on their frames;
// the tube behind is ribbed by frames, inset panels between them, bolted on
// a pitch, its lamps in their cages. One draw a material, however many there
// are: the parts are merged where they stand still, the bolts are one draw.
//
//   consoles(segs, mats) → { group, faces: [{ face, shelf, w }], onFace(k, u, v, lift), faceQuat(k) }
//   seats(mats) → { group, bolts } (Chewie's and yours; yours has no headrest: it's behind your eyes)
//   trimmings({ onFace, faceQuat, rows, screens, overhead, walls, mats, r0, z0, axisY, lite }) →
//     { group, bolts }: the rails, covers, labels, bezels, sheen, ribs, wall panels and
//     lamps (`lite`, the lowest level: no labels, sheen, panels or ribs)
//   bolts: [{ at, n, s }] for ./falconParts.js's boltField

import * as THREE from 'three';
import { painted, rng, roundedBox } from '../kit';
import { creasedBox, inward, lathe, merged, placed } from './falconParts';
import { grain } from '../../../lib/three/grain';
import { scanned } from '../parts';

const PITCH = 0.021; // the switches' spacing along a row (./falcon.js's rows)

// ── the consoles ──
export function consoles(segs, { faces, body, trim, black }) {
  const group = new THREE.Group();
  const parts = { body: [], trim: [], black: [] };
  const bolts = [];
  const out = segs.map((sg, i) => {
    const { x, w, yaw, z = -0.62, y0 = 0.68, rise = 0.28, run = 0.3 } = sg;
    const g = new THREE.Group();
    g.position.x = x;
    g.rotation.y = yaw;
    g.updateMatrix();
    const at = (geo) => geo.applyMatrix4(g.matrix);
    const slope = Math.hypot(rise, run);
    const tilt = Math.atan2(run, rise); // from upright
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, slope), faces[i]);
    face.rotation.x = -tilt;
    face.position.set(0, y0 + rise / 2, z - run / 2);
    g.add(face);
    face.updateMatrix();
    // its frame, standing a little proud of it, so the face reads as set in
    const onIt = (geo, u, v, lift) => at(geo.translate(u, v, lift).applyMatrix4(face.matrix));
    for (const s of [-1, 1]) {
      parts.trim.push(onIt(creasedBox(w + 0.024, 0.014, 0.012, 0.003), 0, (s * (slope + 0.002)) / 2, 0.002));
      parts.trim.push(onIt(creasedBox(0.014, slope, 0.012, 0.003), (s * (w + 0.01)) / 2, 0, 0.002));
    }
    // the body behind and below, and the lip along its edge
    parts.body.push(at(placed(roundedBox(w + 0.02, y0 - 0.1, 0.42, 0.02), [0, 0.05 + (y0 - 0.1) / 2, z - 0.17])));
    parts.body.push(at(placed(new THREE.BoxGeometry(w + 0.02, rise + 0.06, run + 0.1), [0, y0 + rise / 2 - 0.04, z - run / 2 - 0.14], new THREE.Euler(-tilt, 0, 0), [1, 1, 0.5])));
    parts.trim.push(at(placed(roundedBox(w + 0.03, 0.035, 0.05, 0.01, 2), [0, y0 + 0.005, z + 0.01])));
    parts.trim.push(at(placed(roundedBox(w + 0.03, 0.03, 0.16, 0.01, 2), [0, y0 + rise + 0.01, z - run - 0.05])));
    // (the shelf's place, for the status lights along it)
    const shelf = new THREE.Object3D();
    shelf.position.set(0, y0 + rise + 0.01, z - run - 0.05);
    g.add(shelf);
    // plates on its front under the lip, bolted at their corners, and a vent at the foot
    const front = z + 0.04;
    const n = w > 0.5 ? 3 : 2;
    const pw = (w - 0.03 - (n - 1) * 0.012) / n;
    const top = y0 - 0.05;
    const ph = top - 0.2;
    for (let p = 0; p < n; p++) {
      const px = -w / 2 + 0.015 + pw / 2 + p * (pw + 0.012);
      parts.body.push(at(placed(creasedBox(pw, ph, 0.01, 0.003), [px, 0.2 + ph / 2, front + 0.005])));
      for (const [bx, by] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        bolts.push({ at: new THREE.Vector3(px + bx * (pw / 2 - 0.014), 0.2 + ph / 2 + by * (ph / 2 - 0.014), front + 0.01).applyMatrix4(g.matrix), n: new THREE.Vector3(0, 0, 1).applyEuler(g.rotation), s: 0.8 });
    }
    for (let k = 0; k < 6; k++) parts.black.push(at(placed(new THREE.BoxGeometry(w * 0.6, 0.007, 0.012), [0, 0.08 + k * 0.016, front + 0.004])));
    group.add(g);
    return { face, shelf, w };
  });
  for (const [k, list] of Object.entries(parts)) group.add(new THREE.Mesh(merged(list), { body, trim, black }[k]));
  group.updateMatrixWorld(true);
  const onFace = (k, u, v, lift = 0) => new THREE.Vector3(u, v, lift).applyMatrix4(out[k].face.matrixWorld);
  const faceQuat = (k) => new THREE.Quaternion().setFromRotationMatrix(out[k].face.matrixWorld);
  return { group, faces: out, onFace, faceQuat, bolts };
}

// ── the seats ──
// the leather: a worn brown, grained, its rolls' seams darker, rubbed paler where sat on
function leatherMaps() {
  const r = rng(21);
  const grain = [];
  for (let i = 0; i < 2600; i++) grain.push([r(), r(), r(), r()]);
  const map = painted(512, 512, (g, W, H) => {
    g.fillStyle = '#5d4535';
    g.fillRect(0, 0, W, H);
    // (rubbed paler in broad patches)
    for (let i = 0; i < 14; i++) {
      const gr = g.createRadialGradient(r() * W, r() * H, 0, r() * W, r() * H, 60 + r() * 120);
      gr.addColorStop(0, 'rgba(150,118,92,0.32)');
      gr.addColorStop(1, 'rgba(150,118,92,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    }
    for (const [x, y, s, a] of grain) {
      g.fillStyle = a < 0.5 ? `rgba(30,20,14,${0.08 + s * 0.12})` : `rgba(190,160,130,${0.05 + s * 0.08})`;
      g.fillRect(x * W, y * H, 1 + s * 2, 1);
    }
    // (creases)
    g.strokeStyle = 'rgba(25,16,10,0.35)';
    for (let i = 0; i < 40; i++) {
      const x = r() * W;
      const y = r() * H;
      g.lineWidth = 0.6 + r();
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 20, x + (r() - 0.5) * 70, y + (r() - 0.5) * 30);
      g.stroke();
    }
  });
  const bump = painted(
    256,
    256,
    (g, W, H) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.2)';
        g.fillRect(r() * W, r() * H, 1 + r() * 1.5, 1 + r() * 1.5);
      }
    },
    { srgb: false },
  );
  return { map, bump };
}

export function seats({ trim, black, level = 'high' }) {
  const maps = leatherMaps();
  const leather = grain(new THREE.MeshStandardMaterial({ map: maps.map, bumpMap: maps.bump, bumpScale: 0.6, roughness: 0.62, metalness: 0 }), 'cloth', { repeat: 6, strength: 0.65 });
  if (level === 'high' || level === 'ultra') {
    scanned(leather, 'leather', { level, repeat: 3 })
      .then((m) => m.color.set(0x88644e))
      .catch(() => {});
  }
  const parts = { leather: [], trim: [], black: [] };
  const bolts = [];
  // a roll of the quilting: a capsule lying along x
  const roll = (len, rad) => new THREE.CapsuleGeometry(rad, len, 2, 8).rotateZ(Math.PI / 2);
  const seat = (x, z, headrest) => {
    const m = new THREE.Matrix4().makeTranslation(x, 0, z);
    const put = (list, geo) => list.push(geo.applyMatrix4(m));
    // the pan: a firm base and four rolls front to back on it
    put(parts.leather, placed(roundedBox(0.54, 0.1, 0.5, 0.04, 2), [0, 0.46, 0.04]));
    for (let i = 0; i < 4; i++) put(parts.leather, placed(roll(0.4, 0.038), [0, 0.525, -0.15 + i * 0.105]));
    // the back: a board, six rolls up it, bolsters at its sides; all leaning back
    const lean = new THREE.Euler(-0.12, 0, 0);
    const backAt = (bx, by, bz) => new THREE.Vector3(bx, by, bz).applyEuler(lean).add(new THREE.Vector3(0, 0.95, 0.31));
    put(parts.leather, placed(roundedBox(0.54, 0.78, 0.1, 0.04, 2), backAt(0, 0, 0.02), lean));
    for (let i = 0; i < 6; i++) put(parts.leather, placed(roll(0.34, 0.042), backAt(0, -0.3 + i * 0.12, -0.045), lean));
    for (const s of [-1, 1]) put(parts.leather, placed(roundedBox(0.08, 0.7, 0.13, 0.035, 2), backAt(s * 0.235, 0, -0.03), lean));
    if (headrest) {
      put(parts.leather, placed(roundedBox(0.34, 0.2, 0.1, 0.045), [0, 1.44, 0.37]));
      for (let i = 0; i < 2; i++) put(parts.leather, placed(roll(0.24, 0.035), [0, 1.4 + i * 0.075, 0.32]));
      put(parts.trim, placed(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), [-0.1, 1.32, 0.37]));
      put(parts.trim, placed(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), [0.1, 1.32, 0.37]));
    }
    // the frame: a post on a foot, rails under the pan, the armrests on brackets
    put(parts.trim, placed(lathe([[0, 0], [0.16, 0], [0.16, 0.02], [0.07, 0.04], [0.05, 0.4], [0, 0.4]], 16), [0, 0.0, 0.06]));
    for (const s of [-1, 1]) {
      put(parts.trim, placed(creasedBox(0.03, 0.03, 0.48, 0.006), [s * 0.22, 0.4, 0.04]));
      put(parts.black, placed(roundedBox(0.075, 0.055, 0.42, 0.022), [s * 0.31, 0.69, 0.04]));
      put(parts.leather, placed(roundedBox(0.07, 0.022, 0.34, 0.01), [s * 0.31, 0.725, 0.05]));
      put(parts.trim, placed(creasedBox(0.03, 0.2, 0.04, 0.006), [s * 0.3, 0.57, 0.18]));
      put(parts.trim, placed(creasedBox(0.03, 0.2, 0.04, 0.006), [s * 0.3, 0.57, -0.1]));
      for (const bz of [-0.1, 0.18]) bolts.push({ at: new THREE.Vector3(x + s * 0.317, 0.57, z + bz), n: new THREE.Vector3(s, 0, 0), s: 0.9 });
    }
  };
  seat(0.52, 0.0, true);
  seat(-0.42, 0.28, false);
  const group = new THREE.Group();
  for (const [k, list] of Object.entries(parts)) group.add(new THREE.Mesh(merged(list), { leather, trim, black }[k]));
  return { group, bolts, dispose: () => leather.dispose() };
}

// ── the trimmings ──
// labels: an atlas of strips of the ship's own script (strokes on a little
// grid, not a font: there's none for it), pale on dark or dark on pale
const STRIPS = 32;
function labelAtlas() {
  const r = rng(77);
  return painted(512, 512, (g, W) => {
    const sh = W / (STRIPS / 2);
    for (let i = 0; i < STRIPS; i++) {
      const x = (i % 2) * (W / 2);
      const y = Math.floor(i / 2) * sh;
      const pale = i % 3 === 0;
      g.fillStyle = pale ? '#d8d0b8' : '#18181a';
      g.fillRect(x, y, W / 2, sh);
      g.strokeStyle = pale ? '#202022' : '#d9d2bc';
      g.lineWidth = 1.6;
      g.lineCap = 'square';
      let gx = x + 8;
      while (gx < x + W / 2 - 14) {
        // a glyph: two to four strokes on a 3 × 4 grid
        const cw = 6;
        const chh = sh * 0.5;
        const gy = y + sh * 0.25;
        g.beginPath();
        for (let s = 0, n = 2 + Math.floor(r() * 3); s < n; s++) {
          const a = [Math.floor(r() * 3), Math.floor(r() * 4)];
          const b = r() < 0.5 ? [a[0], Math.floor(r() * 4)] : [Math.floor(r() * 3), a[1]];
          g.moveTo(gx + (a[0] * cw) / 2, gy + (a[1] * chh) / 3);
          g.lineTo(gx + (b[0] * cw) / 2, gy + (b[1] * chh) / 3);
        }
        g.stroke();
        gx += cw + 5 + (r() < 0.2 ? 8 : 0);
      }
    }
  });
}
// a quad on a surface, `w` × `h`, picking strip `i` of the atlas
function labelQuad(w, h, i) {
  const q = new THREE.PlaneGeometry(w, h);
  const uv = q.attributes.uv;
  const u0 = (i % 2) * 0.5;
  const v1 = 1 - Math.floor(i / 2) / (STRIPS / 2);
  const v0 = v1 - 1 / (STRIPS / 2);
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * Math.min(0.5, w / 0.12) * 0.98 + 0.005, v0 + uv.getY(k) * (v1 - v0));
  return q;
}
// the glass over a screen: a sheen across it, brighter at a corner
function sheenMap() {
  return painted(128, 128, (g, W, H) => {
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.12)');
    gr.addColorStop(0.55, 'rgba(255,255,255,0.02)');
    gr.addColorStop(0.62, 'rgba(255,255,255,0.1)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.0)');
    gr.addColorStop(1, 'rgba(255,255,255,0.0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  });
}

export function trimmings({ onFace, faceQuat, rows, screens, overhead, walls, mats, r0, z0, axisY, lite = false }) {
  const group = new THREE.Group();
  const parts = { trim: [], red: [], black: [], label: [], sheen: [], frame: [], panel: [], lamp: [] };
  const bolts = [];
  const r = rng(5);
  const m = new THREE.Matrix4();
  // a part in a console face's own space (x across, y up it, z out of it)
  const onIt = (k, geo, u, v, lift = 0) => geo.applyMatrix4(m.compose(onFace(k, u, v, lift), faceQuat(k), new THREE.Vector3(1, 1, 1)));
  let strip = 0;
  // each row of switches: a rail above and below on posts, a label under, the odd one under a red cover
  for (const [k, u0, v, n] of rows) {
    const len = n * PITCH + 0.012;
    for (const s of [-1, 1]) {
      parts.trim.push(onIt(k, new THREE.BoxGeometry(len, 0.0032, 0.0032), u0, v + s * 0.0125, 0.017));
      for (const e of [-1, 1]) parts.trim.push(onIt(k, new THREE.BoxGeometry(0.003, 0.003, 0.017), u0 + (e * len) / 2, v + s * 0.0125, 0.0085));
    }
    parts.label.push(onIt(k, labelQuad(len - 0.01, 0.0085, strip++ % STRIPS), u0, v - 0.024, 0.0012));
    if (r() < 0.6) {
      const i = Math.floor(r() * n);
      const cover = new THREE.BoxGeometry(0.015, 0.028, 0.0035).translate(0, 0.014, 0).rotateX(-1.1);
      parts.red.push(onIt(k, cover, u0 + (i - (n - 1) / 2) * PITCH, v + 0.0085, 0.006));
    }
  }
  // the screens: a bezel round the outer hood lip, screwed at its corners, curved glass glare in front of the recessed CRT
  for (const { k, u, v, w, h } of screens) {
    const lift = 0.044; // (outer lip of the recessed cowling, ./falcon.js)
    for (const s of [-1, 1]) {
      parts.trim.push(onIt(k, creasedBox(w + 0.016, 0.009, 0.004, 0.0015), u, v + (s * (h + 0.009)) / 2, lift));
      parts.trim.push(onIt(k, creasedBox(0.009, h, 0.004, 0.0015), u + (s * (w + 0.009)) / 2, v, lift));
      for (const t of [-1, 1]) bolts.push({ at: onFace(k, u + (s * (w + 0.009)) / 2, v + (t * (h + 0.009)) / 2, lift + 0.002), n: new THREE.Vector3(0, 0, 1).applyQuaternion(faceQuat(k)), s: 0.45 });
    }
    parts.sheen.push(onIt(k, new THREE.PlaneGeometry(w, h), u, v, lift - 0.003));
    parts.label.push(onIt(k, labelQuad(w * 0.6, 0.008, strip++ % STRIPS), u, v + h / 2 + 0.018, 0.0012));
  }
  // the overhead banks: framed, a label under each row of switches (./falconDetail.js's rows)
  for (const panel of [...overhead, ...walls]) {
    panel.updateWorldMatrix(true, false);
    const { width: pw, height: ph } = panel.geometry.parameters;
    const put = (geo, x, y, z = 0) => geo.translate(x, y, z).applyMatrix4(panel.matrixWorld);
    for (const s of [-1, 1]) {
      parts.trim.push(put(creasedBox(pw + 0.03, 0.016, 0.014, 0.003), 0, (s * (ph + 0.016)) / 2, 0.002));
      parts.trim.push(put(creasedBox(0.016, ph, 0.014, 0.003), (s * (pw + 0.016)) / 2, 0, 0.002));
      for (const t of [-1, 1]) bolts.push({ at: new THREE.Vector3((s * (pw + 0.016)) / 2, (t * (ph - 0.03)) / 2, 0.01).applyMatrix4(panel.matrixWorld), n: new THREE.Vector3(0, 0, 1).applyQuaternion(panel.getWorldQuaternion(new THREE.Quaternion())), s: 0.8 });
    }
    if (overhead.includes(panel)) for (const v of [0.18 - 0.022, 0.12 - 0.022, -0.14 - 0.022]) parts.label.push(put(labelQuad(0.22, 0.01, strip++ % STRIPS), 0, v, 0.0015));
  }
  // the tube behind the canopy: frames round it (not under the floor), panels inset between them, bolted
  const RIBS = [z0 + 0.25, z0 + 0.72, z0 + 1.19, z0 + 1.66];
  const reachA = Math.PI * 0.78;
  for (const z of RIBS) {
    const s = new THREE.Shape();
    s.absarc(0, 0, r0 + 0.01, Math.PI / 2 - reachA, Math.PI / 2 + reachA, false);
    s.absarc(0, 0, r0 - 0.05, Math.PI / 2 + reachA, Math.PI / 2 - reachA, true);
    const rib = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 40 });
    parts.frame.push(rib.translate(0, axisY, z - 0.03));
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI / 2 - reachA + 0.08 + (i / 14) * (reachA * 2 - 0.16);
      const n = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0);
      bolts.push({ at: new THREE.Vector3(Math.cos(a) * (r0 - 0.05), axisY + Math.sin(a) * (r0 - 0.05), z + 0.018), n, s: 0.9 });
      bolts.push({ at: new THREE.Vector3(Math.cos(a) * (r0 - 0.05), axisY + Math.sin(a) * (r0 - 0.05), z - 0.018), n, s: 0.9 });
    }
  }
  for (let j = 0; j < RIBS.length - 1; j++) {
    const za = RIBS[j] + 0.04;
    const zb = RIBS[j + 1] - 0.04;
    for (let p = 0; p < 7; p++) {
      const a0 = -reachA + 0.02 + (p / 7) * reachA * 2;
      const a1 = a0 + (reachA * 2) / 7 - 0.04;
      const g = new THREE.CylinderGeometry(r0 - 0.012, r0 - 0.012, zb - za, 8, 1, true, a0, a1 - a0);
      parts.panel.push(inward(g).rotateX(-Math.PI / 2).translate(0, axisY, (za + zb) / 2));
    }
  }
  // the cabin's lamps: the dome's over the seats in its cage, and one either
  // side over the canopy's back ring, the console's glow (./falcon.js's lights)
  for (const [x, z, w] of [
    [0, 0.6, 0.2],
    [-0.62, -0.2, 0.12],
    [0.62, -0.2, 0.12],
  ]) {
    const a = Math.asin(x / (r0 - 0.02));
    const at = new THREE.Vector3(x, axisY + Math.cos(a) * (r0 - 0.02), z);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -a);
    parts.trim.push(placed(lathe([[0, 0], [w / 2, 0], [w / 2 + 0.012, 0.02], [w / 2 + 0.012, 0.035], [0, 0.035]], 12), at.clone().add(new THREE.Vector3(0, -0.035, 0).applyQuaternion(turn)), turn));
    parts.lamp.push(placed(new THREE.CircleGeometry(w / 2 - 0.006, 12).rotateX(Math.PI / 2), at.clone().add(new THREE.Vector3(0, -0.036, 0).applyQuaternion(turn)), turn));
    for (let b = 0; b < 4; b++) parts.trim.push(placed(new THREE.BoxGeometry(0.006, 0.006, w + 0.01), at.clone().add(new THREE.Vector3(((b - 1.5) * w) / 4, -0.04, 0).applyQuaternion(turn)), turn));
  }
  // (the lowest level: none of the labels, glass, panels or ribs)
  if (lite) for (const k of ['label', 'sheen', 'panel', 'frame']) parts[k].length = 0;
  const atlas = labelAtlas();
  const labelMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.55, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const sheenMat = new THREE.MeshBasicMaterial({ map: sheenMap(), transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const panelMat = mats.panel;
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x222018, emissive: 0xffe2c0, emissiveIntensity: 2.2, roughness: 0.4 });
  const matOf = { trim: mats.trim, red: mats.red, black: mats.black, label: labelMat, sheen: sheenMat, frame: mats.frame, panel: panelMat, lamp: lampMat };
  for (const [k, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(merged(list), matOf[k]);
    if (k === 'sheen') mesh.renderOrder = 5;
    group.add(mesh);
  }
  return {
    group,
    bolts,
    dispose() {
      labelMat.dispose();
      sheenMat.dispose();
      lampMat.dispose();
    },
  };
}
