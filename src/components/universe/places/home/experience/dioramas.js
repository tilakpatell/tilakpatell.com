// The hall of roles’ dioramas, one a role, oldest first (home/experience.js’s
// alcoves, src/data/roles through homeWords.js): what that work was, as a
// thing that moves on its dais. What stands still goes into the hall’s bags
// (kit.js); what moves is a few meshes under the alcove’s own group; the
// thing you stop at is a model: a matched set made on Meshy for this hall
// (scripts/meshy-home-experience.mjs: the radar, the desk, the spectrometer,
// the headphones, the engine, the rack, `experience/m-<piece>`), and beside
// them the CC0 and CC BY ones scripts/home-experience-models.mjs fetched and
// the home stations’ own cabinet. No words: the plaque beside each says what
// it was.
//
//   0 SRC         a radar turning over its documents, their pages rising into a knowledge graph
//   1 Empowerreg  an analyst’s desk, a device under review, its dashboards and the assistant
//   2 Pendar      an optical bench: the laser through its mirrors into the spectrometer, the trace live
//   3 Bose        headphones and a speaker, a waterfall of logs with the one bad line found
//   4 RTX         a turbine engine on its stand, workloads rising from the old cabinet into the cloud
//   5 AWS         a data hall in small: racks either side of an aisle, capacity going up, agents checking
//
//   buildDioramas(ctx) → update(t, dt): ctx is the scene’s ({ M, looks, lit, glow, haze, keep, inRoom, model,
//     solid, light, accent, low }); a builder below is (ctx, alcove, group) → its update or nothing

import * as THREE from 'three';
import { lumpy } from '../../../../../lib/three/grain';
import { BRONZE, DARK, INK, STEEL, WARM, ball, band, between, box, disc, drum, hoop, run } from './kit';

const TAU = Math.PI * 2;
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const c = new THREE.Color();
const Y = new THREE.Vector3(0, 1, 0);
const AMBER = '#ffb347';
const CYAN = '#6fe3ff';
const GREEN = '#58f29a';
const RED = '#ff5a4f';
const WHITE = new THREE.Color(1, 1, 1);
const TO = new THREE.Color(CYAN);

const set = (mesh, i, x, y, z, sx = 1, sy = sx, sz = sx, yaw = 0) => mesh.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromAxisAngle(Y, yaw), s.set(sx, sy, sz)));
const many = (ctx, group, geometry, material, n, name) => {
  const mesh = new THREE.InstancedMesh(ctx.keep(geometry), material, n);
  mesh.name = name;
  mesh.frustumCulled = false;
  // (its colours there from the first frame, so one set later is drawn)
  for (let i = 0; i < n; i++) mesh.setColorAt(i, WHITE);
  group.add(mesh);
  return mesh;
};
// a plinth a model stands on, into the bag
const plinth = (ctx, x, z, w, h, d = w) => {
  ctx.lit.add(box(w, h, d), DARK, { at: [x, 0, z] });
  ctx.lit.add(box(w + 0.08, 0.05, d + 0.08), BRONZE, { at: [x, h, z] });
};

// ── 0. SRC: radar documents into knowledge graphs ──
function radar(ctx, a, g) {
  const spin = new THREE.Group();
  spin.position.set(-0.75, 0, -0.55);
  g.add(spin);
  ctx.model('experience/m-radar', { h: 3.1 }).then((m) => m && spin.add(m.group));
  // the scope on the floor round it: range rings, and the sweep going round
  for (const r of [0.7, 1.3, 1.9]) ctx.glow.add(band(r, r + 0.025, 64), GREEN, { at: [-0.75, 0.012, -0.55], k: 0.9 });
  const sweep = new THREE.Mesh(ctx.keep(band(0.2, 1.9, 24, 0, 0.7)), ctx.light(GREEN, 0.28));
  sweep.position.set(-0.75, 0.02, -0.55);
  g.add(sweep);
  // the receiver and the binders it filled
  plinth(ctx, 1.25, 0.55, 1.15, 0.8, 0.8);
  ctx.model('experience/radio', { w: 1.1 }).then((m) => m && (m.group.position.set(1.25, 0.85, 0.55), m.group.rotation.set(0, -0.35, 0), g.add(m.group)));
  ctx.model('experience/binder', { w: 0.42 }).then((m) => {
    if (!m) return;
    const part = m.parts[0];
    const stack = many(ctx, g, part.geometry, part.material, 4, 'exp-binders');
    for (let i = 0; i < 4; i++) set(stack, i, 0.35 + (i % 2) * 0.03, 0.02 + i * m.size[1] * 0.98, 1.35, 1, 1, 1, 0.4 + i * 0.5);
    stack.instanceMatrix.needsUpdate = true;
  });
  // the graph the pages become: nodes, and the edges between the near ones
  const rand = run(7);
  const nodes = Array.from({ length: 26 }, () => {
    const u = rand() * TAU;
    const v = Math.acos(2 * rand() - 1);
    const r = 0.45 + rand() * 0.6;
    return [Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r * 0.8, Math.sin(v) * Math.sin(u) * r];
  });
  const graph = new THREE.Group();
  graph.position.set(1.0, 2.75, -0.2);
  g.add(graph);
  const dots = many(ctx, graph, ball(0.055, 12), ctx.solid('#ffffff', 1), nodes.length, 'exp-graph-nodes');
  nodes.forEach((n, i) => {
    set(dots, i, ...n, i % 5 ? 1 : 1.7);
    dots.setColorAt(i, c.set(i % 5 ? CYAN : AMBER).multiplyScalar(1.7));
  });
  const edges = [];
  nodes.forEach((n, i) => nodes.forEach((o, j) => j > i && Math.hypot(n[0] - o[0], n[1] - o[1], n[2] - o[2]) < 0.62 && edges.push([n, o])));
  const lines = many(ctx, graph, new THREE.BoxGeometry(1, 1, 1), ctx.solid(CYAN, 0.75), edges.length, 'exp-graph-edges');
  edges.forEach(([n, o], i) => lines.setMatrixAt(i, between(m4, n, o, 0.012)));
  // the pages on their way up from the binders
  const pages = many(ctx, g, new THREE.PlaneGeometry(0.16, 0.21), ctx.light('#eaf6ff', 0.9), 7, 'exp-pages');
  return (t, dt) => {
    spin.rotation.y += dt * 0.35;
    sweep.rotation.y = -t * 1.4;
    graph.rotation.y = t * 0.22;
    graph.scale.setScalar(1 + Math.sin(t * 1.3) * 0.03);
    for (let i = 0; i < 7; i++) {
      const k = (t * 0.16 + i / 7) % 1;
      const e = k * k * (3 - 2 * k);
      set(pages, i, 0.35 + (1.0 - 0.35) * e + Math.sin(k * TAU) * 0.25, 0.5 + 2.1 * e, 1.35 + (-0.2 - 1.35) * e, 1 - e * 0.75, 1 - e * 0.75, 1, t * 1.5 + i);
    }
    pages.instanceMatrix.needsUpdate = true;
  };
}

// ── 1. Empowerreg: dashboards, observability and an assistant for regulatory analysts ──
function regulatory(ctx, a, g) {
  const top = { y: 0.78 };
  ctx.model('experience/m-desk', { w: 1.9 }).then((m) => {
    if (!m) return;
    m.group.position.set(0, 0, -0.35);
    g.add(m.group);
    top.y = m.size[1];
    for (const o of on) o.position.y = top.y;
  });
  const on = [];
  const put = (name, opts, x, z, yaw) =>
    ctx.model(name, opts).then((m) => {
      if (!m) return;
      m.group.position.set(x, top.y, z);
      m.group.rotation.y = yaw;
      on.push(m.group);
      g.add(m.group);
    });
  put('experience/ecg', { h: 0.72 }, -0.45, -0.4, 0.25);
  put('experience/medbox', { w: 0.52 }, 0.55, -0.3, -0.4);
  // the dashboards over the desk: a frame, bars that move with the week, a trace with its reading going along it
  const F = { x: 0, y: 2.25, z: -0.75, w: 2.3, h: 1.15 };
  ctx.haze.add(new THREE.PlaneGeometry(F.w, F.h), CYAN, { at: [F.x, F.y, F.z], k: 0.07 });
  for (const [x, y, w, h] of [[0, F.h / 2, F.w, 0.02], [0, -F.h / 2, F.w, 0.02], [-F.w / 2, 0, 0.02, F.h], [F.w / 2, 0, 0.02, F.h], [0.05, 0, 0.012, F.h * 0.8]])
    ctx.glow.add(new THREE.BoxGeometry(w, h, 0.012), CYAN, { at: [F.x + x, F.y + y, F.z], k: 1.1 });
  const bars = many(ctx, g, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ctx.solid('#ffffff', 1), 8, 'exp-bars');
  for (let i = 0; i < 8; i++) bars.setColorAt(i, c.set(i === 5 ? AMBER : CYAN).multiplyScalar(1.5));
  const trace = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const beat = Math.exp(-((((u * 3) % 1) - 0.5) ** 2) * 180);
    trace.push([F.x + 0.16 + u * 0.92, F.y - 0.1 + beat * 0.36 - Math.exp(-((((u * 3) % 1) - 0.58) ** 2) * 300) * 0.14, F.z + 0.01]);
  }
  const line = many(ctx, g, new THREE.BoxGeometry(1, 1, 1), ctx.solid(GREEN, 1.5), trace.length - 1, 'exp-trace');
  for (let i = 0; i < trace.length - 1; i++) line.setMatrixAt(i, between(m4, trace[i], trace[i + 1], 0.016));
  const bead = new THREE.Mesh(ctx.keep(ball(0.04, 12)), ctx.solid('#ffffff', 2.2));
  g.add(bead);
  // the assistant: a small light with two rings round it, beside the analyst’s chair
  const orb = new THREE.Group();
  orb.position.set(1.45, 1.7, 0.65);
  g.add(orb);
  orb.add(new THREE.Mesh(ctx.keep(ball(0.16, 20)), ctx.solid(WARM, 1.9)));
  const rings = [0, 1].map((i) => {
    const r = new THREE.Mesh(ctx.keep(hoop(0.3 + i * 0.09, 0.008, 40)), ctx.solid(WARM, 1.2));
    orb.add(r);
    return r;
  });
  ctx.haze.add(ball(0.42, 16), WARM, { at: [1.45, 1.7, 0.65], k: 0.06 });
  return (t) => {
    for (let i = 0; i < 8; i++) {
      const h = 0.18 + 0.32 * (0.5 + 0.5 * Math.sin(t * 0.7 + i * 1.3)) + (i === 5 ? 0.2 : 0);
      set(bars, i, F.x - 1.0 + i * 0.115, F.y - F.h / 2 + 0.1, F.z + 0.01, 0.075, h, 0.012);
    }
    bars.instanceMatrix.needsUpdate = true;
    const k = (t * 0.22) % 1;
    const at = trace[Math.floor(k * (trace.length - 1))];
    bead.position.set(at[0], at[1], at[2] + 0.01);
    orb.position.y = 1.7 + Math.sin(t * 1.1) * 0.08;
    rings[0].rotation.set(t * 0.9, 0, t * 0.4);
    rings[1].rotation.set(0.6, t * 0.7, -t * 0.5);
  };
}

// ── 2. Pendar: a real-time acquisition app for laser sensor testing ──
function laser(ctx, a, g) {
  // the optical table: a slab on four legs, a rail along it
  const T = { y: 0.9, w: 3.0, d: 1.35 };
  ctx.lit.add(box(T.w, 0.14, T.d), INK, { at: [0, T.y - 0.14, 0] });
  ctx.lit.add(box(T.w + 0.06, 0.03, T.d + 0.06), STEEL, { at: [0, T.y - 0.17, 0] });
  for (const [x, z] of [[-1.3, -0.5], [1.3, -0.5], [-1.3, 0.5], [1.3, 0.5]]) ctx.lit.add(drum(0.07, T.y - 0.17, 16), STEEL, { at: [x, 0, z] });
  ctx.lit.add(box(T.w - 0.4, 0.03, 0.08), STEEL, { at: [0, T.y, 0.5] });
  // the laser’s head, two mirrors on posts, a lens, and the way the beam goes between them
  ctx.lit.add(box(0.55, 0.2, 0.24), DARK, { at: [-1.1, T.y, 0.5] });
  ctx.glow.add(drum(0.03, 0.02, 16), RED, { at: [-0.82, T.y + 0.1, 0.5], rot: [0, 0, -Math.PI / 2], k: 2.4 });
  const y = T.y + 0.1;
  const path = [[-0.82, y, 0.5], [0.95, y, 0.5], [0.95, y, -0.3], [-0.2, y, -0.3]];
  for (const [x, , z] of path.slice(1, 3)) {
    ctx.lit.add(drum(0.025, 0.1, 12), STEEL, { at: [x, T.y, z] });
    ctx.lit.add(drum(0.07, 0.015, 20), '#c9d4de', { at: [x, y - 0.0075, z], rot: [Math.PI / 2, Math.PI / 4, 0] });
  }
  ctx.lit.add(drum(0.02, 0.06, 12), STEEL, { at: [0.35, T.y, -0.3] });
  ctx.haze.add(ball(0.075, 16), CYAN, { at: [0.35, y, -0.3], scale: [0.35, 1, 1], k: 0.35 });
  const n = path.length - 1;
  const beam = many(ctx, g, new THREE.CylinderGeometry(0.5, 0.5, 1, 12), ctx.solid(RED, 2.6), n, 'exp-beam');
  const halo = many(ctx, g, new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true), ctx.light(RED, 0.22), n, 'exp-beam-halo');
  path.slice(0, -1).forEach((at, i) => {
    beam.setMatrixAt(i, between(m4, at, path[i + 1], 0.014));
    halo.setMatrixAt(i, between(m4, at, path[i + 1], 0.07));
  });
  // the spectrometer the beam ends in, and the oscilloscope beside it
  ctx.model('experience/m-spectrometer', { h: 0.8 }).then((m) => m && (m.group.position.set(-0.55, T.y, -0.3), m.group.rotation.set(0, Math.PI / 2, 0), g.add(m.group)));
  ctx.model('experience/scope', { h: 0.6 }).then((m) => m && (m.group.position.set(-1.15, T.y, -0.25), m.group.rotation.set(0, 0.3, 0), g.add(m.group)));
  // the trace, live over the bench: a frame and its bars
  const F = { x: 0.1, y: 2.2, z: -0.7, w: 2.2, h: 1.0 };
  ctx.haze.add(new THREE.PlaneGeometry(F.w, F.h), RED, { at: [F.x, F.y, F.z], k: 0.045 });
  for (const [x, yy, w, h] of [[0, -F.h / 2, F.w, 0.02], [-F.w / 2, 0, 0.02, F.h]]) ctx.glow.add(new THREE.BoxGeometry(w, h, 0.012), WARM, { at: [F.x + x, F.y + yy, F.z], k: 1.2 });
  const N = 36;
  const bars = many(ctx, g, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ctx.solid(AMBER, 1.6), N, 'exp-spectrum');
  let last = -1;
  const peaks = [0.22, 0.5, 0.71];
  return (t) => {
    const pulse = 0.75 + 0.25 * Math.sin(t * 9);
    beam.material.color.set(RED).multiplyScalar(2.6 * pulse);
    // (the trace ten times a second, as an acquisition is read)
    const tick = Math.floor(t * 10);
    if (tick === last) return;
    last = tick;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      let h = 0.05 + 0.03 * Math.sin(tick * 1.7 + i * 2.1);
      for (const [k, pk] of peaks.entries()) h += (0.5 - k * 0.12) * Math.exp(-(((u - pk - Math.sin(tick * 0.05 + k) * 0.01) / 0.035) ** 2)) * (0.85 + 0.15 * Math.sin(tick * 0.9 + k));
      set(bars, i, F.x - F.w / 2 + 0.12 + u * (F.w - 0.24), F.y - F.h / 2 + 0.03, F.z + 0.01, 0.034, h, 0.012);
    }
    bars.instanceMatrix.needsUpdate = true;
  };
}

// ── 3. Bose: the log-analysis platform that debugs device firmware ──
function audio(ctx, a, g) {
  plinth(ctx, -1.05, 0.2, 1.5, 0.75, 0.7);
  ctx.model('experience/boombox', { w: 1.5 }).then((m) => m && (m.group.position.set(-1.05, 0.8, 0.2), m.group.rotation.set(0, 0.3, 0), g.add(m.group)));
  // the headphones on their stand, turning
  ctx.lit.add(drum(0.34, 0.06, 28), DARK, { at: [1.0, 0, 0.55] });
  ctx.lit.add(drum(0.035, 1.25, 16), STEEL, { at: [1.0, 0.06, 0.55] });
  const turn = new THREE.Group();
  turn.position.set(1.0, 1.3, 0.55);
  g.add(turn);
  ctx.model('experience/m-headphones', { w: 0.9 }).then((m) => m && turn.add(m.group));
  // what the speaker plays, going out as rings
  const rings = many(ctx, g, hoop(1, 0.012, 48).rotateX(Math.PI / 2), ctx.light('#ffffff', 1), 5, 'exp-sound');
  // the logs: a waterfall of lines behind, most of them fine, and the one that is not, found
  const ROWS = 15;
  const COLS = 3;
  const logs = many(ctx, g, new THREE.BoxGeometry(1, 1, 1), ctx.solid('#ffffff', 1), ROWS * COLS, 'exp-logs');
  const rand = run(11);
  const wide = Array.from({ length: ROWS * COLS * 4 }, () => 0.25 + rand() * 0.75);
  const W = { x: 0.2, y: 1.25, z: -1.25, w: 2.6, h: 2.3 };
  ctx.haze.add(new THREE.PlaneGeometry(W.w + 0.2, W.h + 0.2), CYAN, { at: [W.x, W.y + W.h / 2, W.z - 0.02], k: 0.04 });
  const seek = new THREE.Mesh(ctx.keep(new THREE.BoxGeometry(W.w + 0.1, 0.11, 0.01)), ctx.light(AMBER, 0.3));
  g.add(seek);
  return (t, dt) => {
    turn.rotation.y += dt * 0.5;
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.45 + i / 5) % 1;
      rings.setMatrixAt(i, m4.compose(p.set(-1.05 + 0.25 * k, 1.12, 0.55 + k * 1.3), q.setFromAxisAngle(Y, 0.3), s.setScalar(0.12 + k * 0.6)));
      rings.setColorAt(i, c.set(AMBER).multiplyScalar((1 - k) * 0.9));
    }
    rings.instanceMatrix.needsUpdate = true;
    rings.instanceColor.needsUpdate = true;
    // the lines run down; every few seconds the search stops on the bad one
    const scroll = t * 0.9;
    const cycle = (t * 0.18) % 1;
    const found = cycle > 0.55;
    const badRow = 4 + (Math.floor(t * 0.18) % 6);
    for (let r = 0; r < ROWS; r++) {
      const row = Math.floor(scroll) + r;
      const y = W.y + W.h - ((r + 1 - (scroll % 1)) / ROWS) * W.h;
      const bad = found && r === badRow;
      for (let k = 0; k < COLS; k++) {
        const w = wide[(row * COLS + k) % wide.length] * (W.w / COLS - 0.1);
        const i = r * COLS + k;
        set(logs, i, W.x - W.w / 2 + (k * W.w) / COLS + w / 2 + 0.05, found ? W.y + W.h - ((r + 0.5) / ROWS) * W.h : y, W.z, w, 0.045, 0.01);
        logs.setColorAt(i, c.set(bad ? RED : (row + k) % 7 === 0 ? AMBER : CYAN).multiplyScalar(bad ? 2.4 : found ? 0.35 : 0.9));
      }
    }
    logs.instanceMatrix.needsUpdate = true;
    logs.instanceColor.needsUpdate = true;
    seek.visible = !found || Math.sin(t * 14) > -0.2;
    seek.position.set(W.x, found ? W.y + W.h - ((badRow + 0.5) / ROWS) * W.h : W.y + W.h - (cycle / 0.55) * W.h, W.z + 0.01);
  };
}

// ── 4. RTX: the modernisation roadmap, workloads moved onto the cloud ──
function engine(ctx, a, g) {
  // the engine on its own stand, side on to the nave
  ctx.model('experience/m-engine', { w: 2.8 }).then((m) => m && (m.group.position.set(0.2, 0, 0.5), m.group.rotation.set(0, Math.PI / 2, 0), g.add(m.group)));
  // the old estate at the back: a cabinet of applications
  ctx.model('cabinet', { h: 1.7 }).then((m) => m && (m.group.position.set(-1.3, 0, -1.3), m.group.rotation.set(0, 0.35, 0), g.add(m.group)));
  // the cloud over it
  const cloud = new THREE.Group();
  cloud.position.set(0.7, 3.5, -0.7);
  g.add(cloud);
  const puff = ctx.keep(new THREE.MeshStandardMaterial({ color: '#dfe9f5', roughness: 0.95, metalness: 0, emissive: '#5d7fa8', emissiveIntensity: 0.35 }));
  [[0, 0, 0, 0.55], [0.55, -0.05, 0.1, 0.42], [-0.5, -0.08, -0.05, 0.4], [0.15, 0.22, -0.1, 0.4], [-0.15, -0.12, 0.3, 0.34]].forEach(([x, y, z, r], i) => {
    const m = new THREE.Mesh(ctx.keep(lumpy(r, { detail: 3, seed: 3 + i, amount: 0.12, squash: [1.15, 0.72, 1] })), puff);
    m.position.set(x, y, z);
    cloud.add(m);
  });
  ctx.haze.add(disc(1.2, 32), CYAN, { at: [0.7, 3.12, -0.7], rot: [Math.PI, 0, 0], k: 0.08 });
  // the workloads on their way up: out of the cabinet, round and into the cloud
  const N = 12;
  const loads = many(ctx, g, new THREE.BoxGeometry(0.13, 0.13, 0.13), ctx.solid('#ffffff', 1), N, 'exp-workloads');
  // the roadmap on the floor: an arc of milestones, lit one after the next
  const STEPS = 6;
  ctx.glow.add(band(2.0, 2.03, 48, Math.PI * 0.15, Math.PI * 0.7), WARM, { at: [0, 0.012, 0], k: 0.8 });
  const pips = many(ctx, g, drum(0.07, 0.02, 20), ctx.solid('#ffffff', 1), STEPS, 'exp-roadmap');
  for (let i = 0; i < STEPS; i++) {
    const an = Math.PI * (0.15 + (0.7 * i) / (STEPS - 1));
    set(pips, i, Math.cos(an) * 2.015, 0.012, Math.sin(an) * 2.015);
  }
  return (t) => {
    cloud.position.y = 3.5 + Math.sin(t * 0.5) * 0.06;
    for (let i = 0; i < N; i++) {
      const k = (t * 0.11 + i / N) % 1;
      const e = k * k * (3 - 2 * k);
      const an = k * TAU * 1.25;
      const r = 0.55 * Math.sin(k * Math.PI);
      const sc = k < 0.1 ? k / 0.1 : k > 0.9 ? (1 - k) / 0.1 : 1;
      set(loads, i, -1.25 + 1.95 * e + Math.cos(an) * r, 1.75 + 1.65 * e, -1.15 + 0.45 * e + Math.sin(an) * r, sc, sc, sc, t + i);
      loads.setColorAt(i, c.set(AMBER).lerp(TO, e).multiplyScalar(1.7));
    }
    loads.instanceMatrix.needsUpdate = true;
    loads.instanceColor.needsUpdate = true;
    const lit = (t * 0.5) % (STEPS + 2);
    for (let i = 0; i < STEPS; i++) pips.setColorAt(i, c.set(i <= lit ? CYAN : WARM).multiplyScalar(i <= lit ? 2 : 0.5));
    pips.instanceColor.needsUpdate = true;
  };
}

// ── 5. AWS: planning tools and data-quality automation for data-centre capacity ──
function capacity(ctx, a, g) {
  const K = 0.62; // the racks in small
  const rows = [-0.85, 0.85];
  const at = [];
  for (const x of rows) for (let i = 0; i < 3; i++) at.push([x, -1.05 + i * 0.86, x < 0 ? Math.PI / 2 : -Math.PI / 2]);
  ctx.model('experience/m-rack', { h: 2.2 * K }).then((m) => {
    if (!m) return;
    for (const part of m.parts) {
      const racks = many(ctx, g, part.geometry, part.material, at.length, 'exp-racks');
      at.forEach(([x, z, yaw], i) => set(racks, i, x, 0.04, z, 1, 1, 1, yaw));
      racks.instanceMatrix.needsUpdate = true;
    }
  });
  // the raised floor and the cold aisle’s line of light
  ctx.lit.add(box(2.9, 0.04, 2.9), INK, { at: [0, 0, -0.2] });
  ctx.glow.add(box(0.05, 0.012, 2.6), CYAN, { at: [0, 0.04, -0.2], k: 1.5 });
  // their lights, blinking on each one’s front (its open front 0.31 m out from its middle, in small)
  const PER = 10;
  const leds = many(ctx, g, new THREE.PlaneGeometry(0.03, 0.03), ctx.solid('#ffffff', 1), at.length * PER, 'exp-leds');
  at.forEach(([x, z, yaw], r) => {
    for (let i = 0; i < PER; i++) {
      set(leds, r * PER + i, x + Math.sin(yaw) * 0.33, 0.3 + Math.floor(i / 2) * 0.2, z + ((i % 2) - 0.5) * 0.2, 1, 1, 1, yaw);
      leds.setColorAt(r * PER + i, c.set(GREEN).multiplyScalar(2));
    }
  });
  // capacity going up over the hall: a column a quarter, each filling to its plan
  const COLS = 6;
  const plan = [0.35, 0.5, 0.62, 0.8, 0.95, 1.15];
  const grown = many(ctx, g, new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ctx.solid('#ffffff', 1), COLS, 'exp-capacity');
  const target = many(ctx, g, new THREE.BoxGeometry(1, 1, 1), ctx.solid(WARM, 1.3), COLS, 'exp-plan');
  for (let i = 0; i < COLS; i++) set(target, i, -0.95 + i * 0.38, 2.15 + plan[i], -0.9, 0.3, 0.014, 0.014);
  ctx.glow.add(box(2.3, 0.014, 0.014), WARM, { at: [0, 2.14, -0.9], k: 1.1 });
  // the agents: three lights going down the aisle and back, each stopping at a rack to check it
  const agents = many(ctx, g, ball(0.06, 12), ctx.solid('#ffffff', 1), 3, 'exp-agents');
  const scans = many(ctx, g, new THREE.BoxGeometry(1, 1, 1), ctx.light(GREEN, 0.5), 3, 'exp-scans');
  let last = -1;
  return (t) => {
    for (let i = 0; i < COLS; i++) {
      const k = Math.min(1, Math.max(0, ((t * 0.12) % 1.4) * 1.6 - i * 0.12));
      set(grown, i, -0.95 + i * 0.38, 2.15, -0.9, 0.26, 0.02 + plan[i] * k, 0.05);
      grown.setColorAt(i, c.set(k >= 1 ? GREEN : CYAN).multiplyScalar(1.5));
    }
    grown.instanceMatrix.needsUpdate = true;
    grown.instanceColor.needsUpdate = true;
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.13 + i / 3) % 1;
      const z = -1.25 + (u < 0.5 ? u * 2 : 2 - u * 2) * 2.1;
      const side = i % 2 ? 1 : -1;
      const y = 0.75 + Math.sin(t * 2 + i * 2) * 0.12 + i * 0.12;
      set(agents, i, side * 0.12, y, z);
      agents.setColorAt(i, c.set(WARM).multiplyScalar(2));
      scans.setMatrixAt(i, between(m4, [side * 0.12, y, z], [side * 0.32, y - 0.05 + Math.sin(t * 5 + i) * 0.25, z], 0.012));
    }
    agents.instanceMatrix.needsUpdate = true;
    agents.instanceColor.needsUpdate = true;
    scans.instanceMatrix.needsUpdate = true;
    const tick = Math.floor(t * 4);
    if (tick !== last) {
      last = tick;
      for (let i = 0; i < at.length * PER; i++) if ((i * 7 + tick * 3) % 11 === 0) leds.setColorAt(i, c.set((i + tick) % 13 === 0 ? AMBER : GREEN).multiplyScalar((i + tick) % 5 === 0 ? 0.3 : 2));
      leds.instanceColor.needsUpdate = true;
    }
  };
}

// (each a third bigger than life, so it reads from the nave)
const SCALE = 1.3;
const BUILD = [radar, regulatory, laser, audio, engine, capacity];

export function buildDioramas(ctx) {
  const ups = [];
  for (const a of ctx.M.alcoves) {
    const yaw = a.sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    const g = new THREE.Group();
    g.name = `exp-diorama-${a.i}`;
    g.position.set(a.x, ctx.daisH, a.z);
    g.rotation.y = yaw;
    g.scale.setScalar(SCALE);
    g.updateMatrix();
    for (const b of [ctx.lit, ctx.glow, ctx.haze]) b.at(g.matrix);
    const up = BUILD[a.i]?.(ctx, a, g);
    if (up) ups.push(up);
    ctx.inRoom('hall', g);
  }
  for (const b of [ctx.lit, ctx.glow, ctx.haze]) b.at(null);
  return (t, dt) => {
    for (const up of ups) up(t, dt);
  };
}
