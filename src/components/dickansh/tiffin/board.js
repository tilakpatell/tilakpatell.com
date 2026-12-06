// The stove's chopping board, at the worktop's front between the cook and
// the pot, for the work a curry wants before it goes in (./stations/stove.js
// PREP): what's on it laid along the board, the cut marks dashed across it
// where the knife should fall, the knife sweeping to and fro over it and
// coming down on each cut, the pieces parting where it fell; then the
// brinjals stuffed and the prawns cleaned one by one.
//
// createBoard(kit) → { group, update(board, dt), dispose }. board: the
//   stove's view().board ({ what, knife, cuts, marks, done, of }) or null
//   (then nothing shows). The group's x runs along the board (the knife's
//   0–1, left to right as the cook sees it), z towards the cook, y up from
//   the worktop.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { trackOf } from './closefx';
import { foodMat, lumpy, metal } from './foodkit';

const W = 0.34; // the board, along the knife's sweep
const D = 0.2;
const T = 0.018;
const SPAN = 0.3; // the knife's sweep: 0–1 over this much of the board
const xOf = (u) => -SPAN / 2 + SPAN * u;

// a long thing cut into pieces: its colour, its section (height, depth) and how it sits
const SLABS = {
  chicken: { c: 0xf0b8a8, h: 0.03, d: 0.1, round: 0.012, lump: 0.002 },
  mutton: { c: 0x9a2a22, h: 0.035, d: 0.11, round: 0.008, lump: 0.003, fat: 0xf2e6d8 },
  fish: { c: 0xc8ccc8, h: 0.032, d: 0.07, round: 0.016, lump: 0, back: 0x5a6670 },
  okra: { c: 0x4f8a2a, h: 0.016, d: 0.016, round: 0.007, lump: 0, rows: [-0.03, 0.03] },
};
// small things, one at each mark
const WHOLES = {
  brinjal: { c: 0x3a1430, size: [0.026, 0.026, 0.06], stem: 0x3f5a1e, fill: 0x6a3410 },
  tomato: { c: 0xc8261a, size: [0.04, 0.036, 0.04], stem: 0x3f6a1e, fill: 0xe8604a },
  chilli: { c: 0x3a7a1a, size: [0.012, 0.012, 0.09], stem: 0x2a5a14, fill: 0xe8f0c8 },
  prawn: { c: 0x8a8a80, size: [0.022, 0.02, 0.05], stem: 0x6a6a60, fill: 0xe8906a },
};

export function createBoard(kit) {
  const { track, dispose } = trackOf(kit);
  const group = new THREE.Group();
  group.visible = false;
  const wood = track(new THREE.MeshStandardMaterial({ color: 0xb07a44, roughness: 0.75 }));
  const board = new THREE.Mesh(track(new RoundedBoxGeometry(W, T, D, 2, 0.006)), wood);
  board.position.y = T / 2;
  board.receiveShadow = board.castShadow = true;
  group.add(board);
  const top = T;

  // the knife: a steel blade standing on its edge across the board, a wooden handle towards the cook
  const knife = new THREE.Group();
  const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.003, 0.045, 0.16)), metal(kit, 'steel'));
  blade.position.set(0, 0.0225, -0.02);
  const handle = new THREE.Mesh(track(new RoundedBoxGeometry(0.014, 0.022, 0.09, 2, 0.005)), foodMat(kit, 'knife-handle', { color: 0x3a2214, rough: 0.6 }));
  handle.position.set(0, 0.03, 0.105);
  knife.add(blade, handle);
  knife.traverse((m) => m.isMesh && (m.castShadow = true));
  group.add(knife);

  // the marks: a dashed line across the board at each
  const dashGeo = track(new THREE.BoxGeometry(0.0025, 0.0008, 0.012));
  const dashMat = track(new THREE.MeshBasicMaterial({ color: 0x2a1406 }));
  const marks = new THREE.Group();
  group.add(marks);

  const things = new THREE.Group();
  group.add(things);
  const s = { key: null, cuts: 0, chop: 0, what: null };

  const clear = (g) => {
    for (const c of [...g.children]) {
      g.remove(c);
      c.traverse((m) => m.isMesh && m.userData.own && m.geometry.dispose());
    }
  };

  // a slab from x0 to x1 (pieces of it, parted a little at each cut)
  const slab = (spec, x0, x1, z) => {
    const len = Math.max(0.004, x1 - x0);
    const geo = new RoundedBoxGeometry(len, spec.h, spec.d, 2, Math.min(spec.round, len / 2 - 0.0005));
    if (spec.lump) lumpy(geo, spec.lump, 90, Math.round(x0 * 1000));
    const m = new THREE.Mesh(geo, foodMat(kit, `board:${spec.c}`, { color: spec.c, rough: 0.45, gloss: 0.4 }));
    m.userData.own = true;
    m.position.set((x0 + x1) / 2, top + spec.h / 2, z);
    m.castShadow = true;
    things.add(m);
    if (spec.back) {
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(len * 0.98, 0.004, spec.d * 0.5)), foodMat(kit, `board:${spec.back}`, { color: spec.back, rough: 0.4, gloss: 0.5 }));
      b.position.set(m.position.x, top + spec.h + 0.0005, z - spec.d * 0.15);
      things.add(b);
    }
    if (spec.fat) {
      const f = new THREE.Mesh(track(new THREE.BoxGeometry(len * 0.96, spec.h * 0.25, 0.012)), foodMat(kit, `board:${spec.fat}`, { color: spec.fat, rough: 0.6 }));
      f.position.set(m.position.x, top + spec.h * 0.55, z + spec.d / 2 - 0.004);
      things.add(f);
    }
  };

  const whole = (spec, x, opened, filled, bob, part = 1) => {
    const g = new THREE.Group();
    const [sx, sy, sz] = spec.size;
    const body = new THREE.Mesh(kit.get('geo:board:whole', () => new THREE.SphereGeometry(0.5, 24, 16)), foodMat(kit, `board:${filled && s.what === 'prawn' ? spec.fill : spec.c}`, { color: filled && s.what === 'prawn' ? spec.fill : spec.c, rough: 0.35, gloss: 0.6 }));
    body.scale.set(sx, sy, sz);
    body.castShadow = true;
    g.add(body);
    const stem = new THREE.Mesh(kit.get('geo:board:stem', () => new THREE.ConeGeometry(0.5, 1, 6).rotateX(Math.PI / 2)), foodMat(kit, `board:${spec.stem}`, { color: spec.stem, rough: 0.6 }));
    stem.scale.set(sx * 0.6, sy * 0.6, sz * 0.25);
    stem.position.z = -sz * 0.55;
    g.add(stem);
    if (opened && s.what !== 'prawn') {
      // the slit (or the halves' cut faces), and the stuffing in it once it's in
      const slit = new THREE.Mesh(
        kit.get('geo:board:slit', () => new THREE.BoxGeometry(1, 1, 1)),
        foodMat(kit, `board:slit:${filled ? spec.fill : 'cut'}`, { color: filled ? spec.fill : s.what === 'tomato' ? spec.fill : 0x2a1a10, rough: 0.8 }),
      );
      slit.scale.set(s.what === 'tomato' ? sx * 0.9 : sx * (filled ? 0.45 : 0.14), 0.004, sz * 0.7);
      slit.position.y = sy / 2 - 0.001;
      g.add(slit);
    }
    g.scale.x = part;
    g.position.set(x, top + sy / 2 + bob, 0);
    things.add(g);
  };

  const build = (b) => {
    clear(things);
    clear(marks);
    const cuts = [...b.cuts].sort((p, q) => p - q);
    // (a mark not yet cut: dashed across the board)
    for (const m of b.marks) {
      if (b.what in WHOLES && b.of) continue;
      if (cuts.some((c) => Math.abs(c - m) < 0.09)) continue;
      for (let k = -3; k <= 3; k++) {
        const d = new THREE.Mesh(dashGeo, dashMat);
        d.position.set(xOf(m), top + 0.0004, k * 0.026);
        marks.add(d);
      }
    }
    if (SLABS[b.what]) {
      const spec = SLABS[b.what];
      const xs = [xOf(0.06), ...cuts.map(xOf), xOf(0.94)].sort((p, q) => p - q);
      for (const z of spec.rows ?? [0]) {
        for (let i = 0; i < xs.length - 1; i++) {
          const gap = 0.003;
          const [x0, x1] = [xs[i] + (i ? gap : 0), xs[i + 1] - (i < xs.length - 2 ? gap : 0)];
          if (x1 - x0 > 0.002) slab(spec, x0, x1, z);
        }
      }
    } else if (WHOLES[b.what]) {
      const spec = WHOLES[b.what];
      b.marks.forEach((m, i) => {
        const opened = cuts.some((c) => Math.abs(c - m) < 0.09);
        const filled = i < (b.done ?? 0);
        // (the next to stuff or clean lifts a little, to say it's the one)
        const next = b.of && i === (b.done ?? 0) ? 0.006 : 0;
        if (s.what === 'tomato' && opened) {
          // a tomato cut in two: its halves part
          for (const side of [-1, 1]) whole(spec, xOf(m) + side * 0.012, true, false, 0, 0.5);
          return;
        }
        whole(spec, xOf(m), opened || s.what === 'prawn', filled, next);
      });
    }
  };

  return {
    group,
    update(b, dt) {
      group.visible = Boolean(b);
      if (!b) {
        s.key = null;
        return;
      }
      s.what = b.what;
      const key = `${b.what}|${b.cuts.map((c) => c.toFixed(3)).join()}|${b.marks.join()}|${b.done}|${b.of}`;
      if (key !== s.key) {
        if (b.cuts.length > s.cuts) s.chop = 1;
        s.cuts = b.cuts.length;
        s.key = key;
        build(b);
      }
      // the knife: over the board while there's cutting, down on each cut and back up
      const cutting = !b.of;
      knife.visible = cutting;
      s.chop = Math.max(0, s.chop - dt * 6);
      knife.position.set(xOf(b.knife), top + 0.012 + 0.05 * (1 - s.chop), 0);
    },
    dispose() {
      clear(things);
      clear(marks);
      dispose();
    },
  };
}
