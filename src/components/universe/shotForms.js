// The guns' shots drawn as what they are (shotLooks.js says which): a laser's
// long bolt, the Falcon's quad lasers a pair side by side, an ion bolt short
// and fat with arcs crackling round it, Rick's plasma a ball with a tail, a
// pistol's tracer a hot head and a streak cooling behind it (a shotgun's
// pellets the same, small), a flak shell that bursts when its time's up, and
// Megatron's fusion shot, a ball with a long tail and arcs of its own.
//
// Every form is lib/three/bolts.js's way: one geometry in two groups, a core
// nearly white and well past the bloom's threshold inside shells of the
// shot's colour, each wider and fainter, the light in the vertex colours (so
// a streak can cool toward its tail); worn by the same pair of plain additive
// materials (no shader of its own, so it draws the same on every renderer).
// Each shot is one mesh, two draws, as the bolts were; a form's geometry is
// made the first time it's fired, a colour's pair of materials the same.
// Forms point along −z (the ship's nose), their middle where the shot is.
//
// createShots(parent, guns, { heat, burst }) → { meshes, show(), dispose() }
//   guns: lib/combat/flight/guns.js's pool (each slot's `look` is what it's
//     drawn as; none, the plain laser); meshes: one a slot (its userData the
//     slot, which the checks read); show(): each mesh put where its slot is,
//     turned, sized and dressed as it's fired, the arcs crackling; a shot
//     whose look bursts calls burst(at, look) as its flight runs out
//   heat(colour) → the colour as hot as the glow is drawn (HDR; a scene's own)
// formGeometry(form) → its geometry (made once; for the preview sheet)
// FORM_PARTS: each form's parts, pure numbers

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boltMaterials, boltShells } from '../../lib/three/bolts';

// a part: a round lump (a ball drawn out along z, from its front at −z), its
// radius r and length l, its middle at z (and x, for a pair), how bright
// (of the colour; the core's of its own), and how much its light falls away
// toward its back (fade 1: to nothing at its tail). An arc: a thread
// crackling round the axis, `turns` times along l, at radius r.
const shells = (r, l, o = {}) => boltShells(r, l).map((s) => ({ r: s.radius, l: s.length, light: s.light, core: s.core, ...o }));
const lump = (r, l, light, o = {}) => ({ r, l, light, ...o });
const arc = (r, l, light, seed, turns = 1.5) => ({ arc: true, r, l, light, seed, turns });

export const FORM_PARTS = {
  laser: shells(0.011, 0.8),
  // (the quad guns fire in pairs: two bolts a hand's width apart)
  quad: [...shells(0.0085, 0.72, { x: -0.028 }), ...shells(0.0085, 0.72, { x: 0.028 })],
  // (its colour is light all through, so its glow is kept tighter and fainter than a red bolt's)
  ion: [
    lump(0.0075, 0.26, 1, { core: true }),
    lump(0.012, 0.3, 0.09),
    lump(0.019, 0.34, 0.04),
    lump(0.03, 0.38, 0.016),
    arc(0.017, 0.36, 0.3, 1),
    arc(0.02, 0.32, 0.24, 2, -1.2),
    arc(0.015, 0.3, 0.26, 3, 2),
  ],
  plasma: [
    lump(0.014, 0.04, 1, { core: true }),
    lump(0.022, 0.06, 0.16),
    lump(0.034, 0.085, 0.08),
    lump(0.05, 0.11, 0.04),
    lump(0.07, 0.14, 0.016),
    lump(0.014, 0.3, 0.14, { z: 0.15, fade: 1 }),
  ],
  // (a bullet: its head at the front, the tracer's streak cooling behind it)
  tracer: [lump(0.0055, 0.022, 1, { core: true, z: -0.2 }), lump(0.003, 0.4, 0.5, { fade: 0.95 }), lump(0.009, 0.44, 0.06, { fade: 0.8 }), lump(0.016, 0.1, 0.08, { z: -0.2 })],
  pellet: [lump(0.0045, 0.016, 1, { core: true, z: -0.1 }), lump(0.0024, 0.2, 0.5, { fade: 0.95 }), lump(0.007, 0.22, 0.06, { fade: 0.8 }), lump(0.012, 0.06, 0.08, { z: -0.1 })],
  flak: [lump(0.008, 0.03, 1, { core: true, z: -0.06 }), lump(0.013, 0.05, 0.2, { z: -0.06 }), lump(0.024, 0.08, 0.06, { z: -0.06 }), lump(0.006, 0.22, 0.25, { z: 0.05, fade: 1 })],
  // (made half the size it's seen: the fusion cannon's shots are drawn twice
  // as big, outfit.js's `bolt`)
  fusion: [
    lump(0.008, 0.03, 1, { core: true }),
    lump(0.013, 0.045, 0.16),
    lump(0.02, 0.06, 0.08),
    lump(0.03, 0.08, 0.04),
    lump(0.042, 0.11, 0.015),
    lump(0.009, 0.36, 0.12, { z: 0.18, fade: 1 }),
    lump(0.004, 0.28, 0.3, { z: 0.14, fade: 1 }),
    arc(0.016, 0.1, 0.4, 4, 1),
    arc(0.014, 0.1, 0.35, 5, -1),
  ],
};
const PLAIN = { form: 'laser', colour: '#ff4a3d', bursts: false };
const CRACKLE = new Set(['ion', 'fusion']); // (rolled about their axis a frame at a time, so their arcs flicker)

// a deterministic jitter, so a form is the same every visit
const jitter = (seed) => {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280) * 2 - 1;
};

const colour = (g, light, fade, z0, l) => {
  const pos = g.attributes.position;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    // (0 at its front, 1 at its tail)
    const back = l > 0 ? Math.min(1, Math.max(0, (pos.getZ(i) - z0 + l / 2) / l)) : 0;
    c.fill(light * (1 - fade * back), i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  return g;
};

function partGeometry(p) {
  if (p.arc) {
    const rand = jitter(p.seed);
    const points = [];
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const a = t * p.turns * Math.PI * 2 + p.seed + rand() * 0.6;
      const r = p.r * (0.7 + 0.3 * Math.abs(rand()));
      points.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -p.l / 2 + t * p.l));
    }
    // (a spark's thread: three sides round is all a line two pixels wide shows)
    return colour(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, 0.0014, 3, false), p.light, 0, 0, p.l);
  }
  const z = p.z ?? 0;
  const g = new THREE.SphereGeometry(1, 12, 8)
    .rotateX(Math.PI / 2)
    .scale(p.r, p.r, p.l / 2)
    .translate(p.x ?? 0, 0, z);
  return colour(g, p.light, p.fade ?? 0, z, p.l);
}

// the core's parts first in the buffer (material 1), then the glow (material 0), as bolts.js has them
function build(parts) {
  const cores = parts.filter((p) => p.core).map(partGeometry);
  const glows = parts.filter((p) => !p.core).map(partGeometry);
  const merged = mergeGeometries([...cores, ...glows]);
  const core = cores.reduce((n, g) => n + g.index.count, 0);
  merged.clearGroups();
  merged.addGroup(0, core, 1);
  merged.addGroup(core, merged.index.count - core, 0);
  for (const g of [...cores, ...glows]) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

const geometries = new Map();
export function formGeometry(form) {
  const f = FORM_PARTS[form] ? form : 'laser';
  if (!geometries.has(f)) geometries.set(f, build(FORM_PARTS[f]));
  return geometries.get(f);
}

const sixTimes = (c) => c.multiplyScalar(6);

export function createShots(parent, guns, { heat = sixTimes, burst = null } = {}) {
  const mats = new Map(); // by colour: [glow, core]
  const tint = new THREE.Color();
  const materialsFor = (hex) => {
    if (!mats.has(hex)) mats.set(hex, boltMaterials(heat(tint.set(hex))));
    return mats.get(hex);
  };
  const meshes = guns.bolts.map((b) => {
    const m = new THREE.Mesh(formGeometry(PLAIN.form), materialsFor(PLAIN.colour));
    m.visible = false;
    m.rotation.order = 'YXZ';
    m.userData = b; // (its slot: what the checks read off a bolt)
    parent.add(m);
    return m;
  });
  let roll = 0;
  return {
    meshes,
    // the meshes put where their slots are (turned, sized and dressed once, as they're fired)
    show() {
      roll += 2.399; // (the golden angle: a new roll each frame, never a pattern)
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        const b = guns.bolts[i];
        if (!b.on) {
          // (run out of flight rather than stopped by a hit: a shell bursts where it got to)
          if (m.visible && b.life <= 0 && b.look?.bursts && burst) burst(m.position, b.look);
          m.visible = false;
          continue;
        }
        m.visible = true;
        m.position.copy(b.at);
        const look = b.look ?? PLAIN;
        if (b.fresh) {
          m.geometry = formGeometry(look.form);
          m.material = materialsFor(look.colour);
          m.rotation.set(b.pitch, b.heading, 0);
          m.scale.set(b.scale, b.scale, 1 + (b.scale - 1) * 0.4);
          b.fresh = false;
        }
        if (CRACKLE.has(look.form)) m.rotation.z = roll + i;
      }
    },
    dispose() {
      for (const m of meshes) m.removeFromParent();
      for (const pair of mats.values()) for (const x of pair) x.dispose();
      mats.clear();
    },
  };
}
