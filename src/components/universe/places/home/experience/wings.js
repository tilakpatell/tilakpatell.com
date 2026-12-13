// The hall of roles’ two wings, built (home/experience.js’s museumOf says
// where). The rotunda: a ring of twelve columns under a dome with an eye of
// light at its top, and in the middle the timeline wound up, a ribbon of
// light turning round a column of it, a medallion a role on its way up, the
// newest at the top. The instrument room: three instruments on plinths and
// an armillary of the six roles, a ring each, a tile a tool going round on
// it. What stands still goes into each room’s bags (kit.js).
//
//   buildRotunda(ctx, bags) → update(t, dt)   ctx the scene’s; bags { lit, glow, haze } the rotunda’s
//   buildInstruments(ctx, bags) → update(t, dt)

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MUSEUM, ROLES } from '../experience';
import { BRONZE, DARK, INK, STEEL, WARM, ball, band, box, cone, disc, drum, hoop, run } from './kit';
import { column, spot } from './nave';

const TAU = Math.PI * 2;
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const c = new THREE.Color();
const e = new THREE.Euler();
export const ROLE_COLOURS = ['#58f29a', '#ffd9a0', '#ff5a4f', '#ffb347', '#6fe3ff', '#b79cff'];

const HELIX = { r: 1.08, y0: 0.9, h: 7.6, turns: 3 };
const helixAt = (k, r = HELIX.r) => [Math.cos(k * HELIX.turns * TAU) * r, HELIX.y0 + k * HELIX.h, Math.sin(k * HELIX.turns * TAU) * r];

export function buildRotunda(ctx, bags) {
  const { M, accent } = ctx;
  const R = M.rotunda;
  const B = ctx.boxes.rotunda;
  const local = { ...ctx, ...bags };
  const TOP = 9;
  for (const col of R.columns) column(local, col.x, col.z, TOP);
  // the ring the columns carry, and the dome over it
  bags.lit.add(new THREE.TorusGeometry(R.ring, 0.55, 14, 72).rotateX(Math.PI / 2), DARK, { at: [R.x, TOP + 0.4, R.z], scale: [1, 0.75, 1] });
  bags.glow.add(hoop(R.ring - 0.52, 0.035, 96), accent, { at: [R.x, TOP + 0.1, R.z], k: 1.6 });
  const rise = B.h - TOP - 0.5;
  const dome = new THREE.Mesh(
    ctx.keep(new THREE.SphereGeometry(R.ring + 0.3, 56, 18, 0, TAU, 0, Math.PI / 2).scale(1, rise / (R.ring + 0.3), 1)),
    ctx.keep(new THREE.MeshStandardMaterial({ color: '#1a2236', roughness: 0.85, metalness: 0.1, side: THREE.BackSide, emissive: '#0c1830', emissiveIntensity: 0.6 })),
  );
  dome.position.set(R.x, TOP + 0.5, R.z);
  dome.name = 'exp-dome';
  ctx.inRoom('rotunda', dome);
  // (its ribs of light, twelve meridians, and the eye at the top with its shaft down to the middle)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    for (let k = 1; k < 7; k++) {
      const v = (k / 8) * (Math.PI / 2);
      const rr = (R.ring + 0.22) * Math.sin(Math.PI / 2 - v);
      bags.glow.add(ball(0.035, 10), WARM, { at: [R.x + Math.cos(a) * rr, TOP + 0.5 + rise * Math.sin(v) * 0.985, R.z + Math.sin(a) * rr], k: 1.6 });
    }
  }
  bags.glow.add(disc(1.25, 40), WARM, { at: [R.x, B.h - 0.12, R.z], rot: [Math.PI, 0, 0], k: 2.3 });
  bags.glow.add(hoop(1.3, 0.05, 48), accent, { at: [R.x, B.h - 0.14, R.z], k: 1.4 });
  if (!ctx.low) bags.haze.add(cone(1.25, 2.4, B.h - 0.2, 36), WARM, { at: [R.x, 0.05, R.z], fade: [0.012, 0.1] });

  // the floor: rings of light, the timeline in from the door and once round to the middle
  for (const [r, k, col] of [[2.3, 1.3, accent], [5.2, 0.7, WARM], [R.ring - 1.0, 0.7, WARM]]) bags.glow.add(band(r, r + 0.04, 96), col, { at: [R.x, 0.03, R.z], k });
  bags.glow.add(box(R.x - 5.2 - B.x0 - 0.3, 0.012, 0.3), accent, { at: [(B.x0 + 0.3 + R.x - 5.2) / 2, 0.025, R.z], k: 1.5 });
  {
    // (a spiral from the outer ring to the inner: a flat ribbon)
    const N = 96;
    const pos = [];
    const at = (i, side) => {
      const u = i / N;
      const a = Math.PI + u * TAU;
      const r = 5.2 - (5.2 - 2.3) * u + side * 0.15;
      return [Math.cos(a) * r, 0, Math.sin(a) * r];
    };
    for (let i = 0; i < N; i++) pos.push(...at(i, -1), ...at(i, 1), ...at(i + 1, 1), ...at(i, -1), ...at(i + 1, 1), ...at(i + 1, -1));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    bags.glow.add(g, accent, { at: [R.x, 0.026, R.z], k: 1.5 });
  }
  // the middle: a plinth, a column of light, the timeline wound up round it
  bags.lit.add(drum(MUSEUM.plinth, 0.45, 56), INK, { at: [R.x, 0, R.z] });
  bags.lit.add(drum(MUSEUM.plinth + 0.22, 0.18, 56), BRONZE, { at: [R.x, 0, R.z] });
  bags.lit.add(drum(0.5, 0.45, 32, 0.34), BRONZE, { at: [R.x, 0.45, R.z] });
  bags.glow.add(hoop(MUSEUM.plinth - 0.08, 0.025, 72), accent, { at: [R.x, 0.462, R.z], k: 1.6 });
  bags.glow.add(drum(0.07, HELIX.h + 0.4, 16), WARM, { at: [R.x, HELIX.y0, R.z], k: 1.3 });
  bags.haze.add(cone(0.3, 0.5, HELIX.h + 0.4, 24), accent, { at: [R.x, HELIX.y0, R.z], fade: [0.16, 0.03] });

  const helix = new THREE.Group();
  helix.position.set(R.x, 0, R.z);
  helix.name = 'exp-helix';
  ctx.inRoom('rotunda', helix);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 121 }, (_, i) => new THREE.Vector3(...helixAt(i / 120))));
  helix.add(new THREE.Mesh(ctx.keep(new THREE.TubeGeometry(curve, 360, 0.04, 10)), ctx.solid(accent, 1.7)));
  // a medallion a role: its year and name facing out, a bead on the ribbon and an arm between
  const names = [];
  const arms = [];
  const plates = [];
  for (let i = 0; i < ROLES; i++) {
    const k = (i + 0.5) / ROLES;
    const a = k * HELIX.turns * TAU;
    const [x, y, z] = helixAt(k, HELIX.r + 0.75);
    // (its words on both faces of a dark plate, so they are read from either side as it goes round)
    const front = ctx.sheet.quad(i, 3.2, 0.5);
    front.computeBoundingBox();
    const wide = front.boundingBox.max.x - front.boundingBox.min.x + 0.3;
    const back = front.clone();
    const out = [Math.cos(a) * 0.02, Math.sin(a) * 0.02];
    names.push(front.rotateY(Math.PI / 2 - a).translate(x + out[0], y + 0.34, z + out[1]));
    names.push(back.rotateY(-Math.PI / 2 - a).translate(x - out[0], y + 0.34, z - out[1]));
    plates.push(new THREE.PlaneGeometry(wide, 0.62).rotateY(Math.PI / 2 - a).translate(x, y + 0.34, z));
    const h = helixAt(k);
    arms.push(ball(0.09, 14).translate(h[0], h[1], h[2]));
    arms.push(new THREE.BoxGeometry(0.75, 0.014, 0.014).rotateY(-a).translate((h[0] + x) / 2, y, (h[2] + z) / 2));
    arms.push(new THREE.BoxGeometry(0.014, 0.014, 1.7).rotateY(-a).translate(x, y, z));
  }
  const backs = new THREE.Mesh(ctx.keep(mergeGeometries(plates, false)), ctx.keep(new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide })));
  helix.add(backs);
  for (const g of plates) g.dispose();
  const labels = new THREE.Mesh(ctx.keep(mergeGeometries(names, false)), ctx.sheet.material);
  labels.renderOrder = 1;
  helix.add(labels);
  for (const g of names) g.dispose();
  const armGeo = ctx.keep(mergeGeometries(arms.map((g) => (g.index ? g.toNonIndexed() : g)), false));
  for (const g of arms) g.dispose();
  helix.add(new THREE.Mesh(armGeo, ctx.solid(WARM, 1.5)));
  // light going up the ribbon, and dust in the shaft
  const beads = new THREE.InstancedMesh(ctx.keep(ball(0.06, 12)), ctx.solid('#ffffff', 2.2), 5);
  beads.frustumCulled = false;
  helix.add(beads);
  const MOTES = ctx.low ? 0 : 36;
  const rand = run(23);
  const seeds = Array.from({ length: MOTES }, () => [rand() * TAU, 0.3 + rand() * 1.9, rand(), 0.02 + rand() * 0.03]);
  const motes = MOTES ? new THREE.InstancedMesh(ctx.keep(new THREE.PlaneGeometry(1, 1)), ctx.light(WARM, 0.55), MOTES) : null;
  if (motes) {
    motes.frustumCulled = false;
    motes.position.set(R.x, 0, R.z);
    ctx.inRoom('rotunda', motes);
  }
  return (t, dt, me) => {
    helix.rotation.y -= dt * 0.16;
    for (let i = 0; i < 5; i++) {
      const k = (t * 0.07 + i / 5) % 1;
      const at = helixAt(k);
      beads.setMatrixAt(i, m4.compose(p.set(at[0], at[1], at[2]), q.identity(), s.setScalar(0.6 + Math.sin(k * Math.PI) * 0.8)));
    }
    beads.instanceMatrix.needsUpdate = true;
    if (motes) {
      // (each a speck turned to whoever walks, drifting up the shaft)
      const yaw = me ? Math.atan2(me.x - R.x, me.z - R.z) : 0;
      q.setFromAxisAngle(p.set(0, 1, 0), yaw);
      seeds.forEach(([a, r, ph, size], i) => {
        const k = (t * 0.03 + ph) % 1;
        motes.setMatrixAt(i, m4.compose(p.set(Math.cos(a + t * 0.1) * r, 0.4 + k * (B.h - 1.2), Math.sin(a + t * 0.1) * r), q, s.setScalar(size)));
      });
      motes.instanceMatrix.needsUpdate = true;
    }
  };
}

export function buildInstruments(ctx, bags) {
  const { M } = ctx;
  const T = M.instruments;
  const B = ctx.boxes.instruments;
  const local = { ...ctx, ...bags };
  // three instruments on plinths along the west wall, a lamp over each
  const SIZE = { instrument: { w: 0.95 }, toolchest: { w: 1.0 }, microscope: { h: 1.05 } };
  for (const pl of T.plinths) {
    bags.lit.add(drum(0.62, 0.9, 32), INK, { at: [pl.x, 0, pl.z] });
    bags.lit.add(drum(0.7, 0.1, 32), BRONZE, { at: [pl.x, 0, pl.z] });
    bags.lit.add(drum(0.68, 0.06, 32), BRONZE, { at: [pl.x, 0.9, pl.z] });
    bags.glow.add(hoop(0.6, 0.016, 48), ctx.accent, { at: [pl.x, 0.972, pl.z], k: 1.5 });
    spot(local, pl.x, pl.z, B.h - 0.45, 0.96, 0.75);
    ctx.model(`experience/${pl.piece}`, SIZE[pl.piece], 0).then((m) => {
      if (!m) return;
      m.group.position.set(pl.x, 0.96, pl.z);
      m.group.rotation.y = Math.PI / 2 - 0.3;
      ctx.inRoom('instruments', m.group);
    });
  }
  // the armillary: a base, and a ring a role, each turning its own way, a tile a tool going round on it
  const A = { x: T.x + 1.2, y: 2.05, z: T.z };
  bags.lit.add(drum(1.25, 0.22, 48), INK, { at: [A.x, 0, A.z] });
  bags.lit.add(drum(1.4, 0.1, 48), BRONZE, { at: [A.x, 0, A.z] });
  bags.lit.add(drum(0.09, 0.75, 20, 0.05), STEEL, { at: [A.x, 0.22, A.z] });
  bags.glow.add(hoop(1.2, 0.02, 64), ctx.accent, { at: [A.x, 0.232, A.z], k: 1.5 });
  spot(local, A.x, A.z, B.h - 0.45, 0.23, 1.3, WARM, 0.8);
  const arm = new THREE.Group();
  arm.position.set(A.x, A.y, A.z);
  arm.name = 'exp-armillary';
  ctx.inRoom('instruments', arm);
  arm.add(new THREE.Mesh(ctx.keep(ball(0.2, 24)), ctx.solid(WARM, 1.9)));
  bags.haze.add(ball(0.5, 16), WARM, { at: [A.x, A.y, A.z], k: 0.07 });
  const rings = new THREE.InstancedMesh(ctx.keep(hoop(1, 0.016, 72)), ctx.solid('#ffffff', 1), ROLES);
  rings.frustumCulled = false;
  arm.add(rings);
  const counts = Array.from({ length: ROLES }, (_, i) => ctx.words[`tools${i}`]?.card?.lines.length ?? 4);
  const total = counts.reduce((a, b) => a + b, 0);
  const tiles = new THREE.InstancedMesh(ctx.keep(new THREE.BoxGeometry(0.13, 0.075, 0.02)), ctx.solid('#ffffff', 1), total);
  tiles.frustumCulled = false;
  arm.add(tiles);
  let n = 0;
  for (let i = 0; i < ROLES; i++) {
    rings.setColorAt(i, c.set(ROLE_COLOURS[i]).multiplyScalar(1.3));
    for (let k = 0; k < counts[i]; k++) tiles.setColorAt(n++, c.set(ROLE_COLOURS[i]).multiplyScalar(1.9));
  }
  return (t) => {
    let at = 0;
    for (let i = 0; i < ROLES; i++) {
      const r = 0.55 + i * 0.17;
      q.setFromEuler(e.set(0.5 + i * 0.55 + t * (0.11 + i * 0.013), t * (0.19 - i * 0.021) + i, i * 0.4));
      rings.setMatrixAt(i, m4.compose(p.set(0, 0, 0), q, s.setScalar(r)));
      for (let k = 0; k < counts[i]; k++) {
        const a = (k / counts[i]) * TAU + t * (0.35 - i * 0.04);
        p.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(q);
        q2.setFromAxisAngle(s.set(0, 1, 0), -a + Math.PI / 2).premultiply(q);
        tiles.setMatrixAt(at++, m4.compose(p, q2, s.set(1, 1, 1)));
      }
    }
    rings.instanceMatrix.needsUpdate = true;
    tiles.instanceMatrix.needsUpdate = true;
  };
}
