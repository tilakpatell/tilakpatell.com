// Settling what a ship's tiers show (modules.js's cargo pods and dish) on the hull it has (modules.js's seat):
// each part says which way the hull is from it ('up' for one slung under a
// wing or the belly, 'down' for one on top, 'in' for one strapped to a side,
// its mirror the other way), a few rays go that way from the part's facing
// side, and the part moves so that side meets the hull, its embed off it (at
// the rays' median: on a curved hull its high side sinks a little and its
// low side touches, as a part bolted to a curve does, rather than the whole
// of it lifted clear of the hull's highest point). Each ray starts a little out from the part, toward where it came from,
// so a part built sunk into the hull finds the hull's outside first and comes
// out to it (from inside, a model's own inner faces would draw it deeper). So
// a part sits flush on whatever's there: the real model once it's mounted,
// the stand-in before.
//
// createSeat({ group, holders, seats, ports }) → seat(root)
//   group: the parts' group (in the ship's frame); holders: { slot: Group };
//   seats: { slot: { dir, embed, key } } (key: what's fitted, for the cache);
//   ports: { slot: [[x, y, z], …] } the exhausts' and muzzles' places, moved with it
//   seat(root): settles every part on the meshes under root; again on another
//   root (the stand-in, then the model) it starts from where each part was built
// The moves are kept on the hull (root.userData), so trying parts on in the
// shipyard casts once a part and reuses it after.

import * as THREE from 'three';

const DIRS = { up: new THREE.Vector3(0, 1, 0), down: new THREE.Vector3(0, -1, 0), in: new THREE.Vector3(-1, 0, 0) };
const MARGIN = 0.02; // (each ray starts this far out from the part's facing side, to find a hull it's sunk into from outside)
const MOST = 0.04; // (the furthest a part is moved: a hit further off is something else)
const PER = ['x', 'y', 'z'];

export function createSeat({ group, holders, seats, ports }) {
  const applied = {}; // slot → the move it has now
  const v = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const inv = new THREE.Matrix4();

  // the part's side that faces the hull: its points furthest that way, a handful spread across it
  const facing = (holder, d, side) => {
    const pts = [];
    holder.traverse((o) => {
      if (!o.isMesh || o.userData.ink || o.material?.blending === THREE.AdditiveBlending) return; // (lights and the ink line aren't what touches)
      m4.multiplyMatrices(inv, o.matrixWorld);
      const pos = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 600));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m4);
        if (side && v.x <= 0.001) continue;
        pts.push(v.clone());
      }
    });
    if (!pts.length) return [];
    const proj = pts.map((p) => p.dot(d));
    const max = Math.max(...proj);
    const extent = max - Math.min(...proj);
    const near = pts.filter((_, i) => proj[i] >= max - Math.max(0.0008, extent * 0.08));
    const across = PER.filter((k) => Math.abs(d[k]) < 0.5);
    const pick = [near[proj.indexOf(max)] ?? near[0]];
    for (const k of across) {
      let lo = near[0];
      let hi = near[0];
      for (const p of near) {
        if (p[k] < lo[k]) lo = p;
        if (p[k] > hi[k]) hi = p;
      }
      pick.push(lo, hi);
    }
    const mid = near.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / near.length);
    pick.push(mid.addScaledVector(d, max - mid.dot(d)));
    return pick.filter(Boolean);
  };

  const move = (slot, by, side, d) => {
    const delta = by - (applied[slot] ?? 0);
    applied[slot] = by;
    if (!delta) return;
    const holder = holders[slot];
    if (side) {
      // (a mirrored pair: each side in toward its own side of the hull; a geometry once, though its ink shares it)
      const done = new Set();
      holder.traverse((o) => {
        if (!o.isMesh || done.has(o.geometry)) return;
        done.add(o.geometry);
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i);
          pos.setX(i, x - Math.sign(x + o.position.x + holder.position.x) * delta);
        }
        pos.needsUpdate = true;
        o.geometry.computeBoundingBox();
        o.geometry.computeBoundingSphere();
      });
      for (const p of ports[slot] ?? []) p[0] -= Math.sign(p[0]) * delta;
    } else {
      holder.position.addScaledVector(d, delta);
      for (const p of ports[slot] ?? []) for (let k = 0; k < 3; k++) p[k] += d.getComponent(k) * delta;
    }
  };

  return function seat(root) {
    if (!root) return;
    group.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const hull = [];
    const sides = [];
    root.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      for (let a = o; a && a !== root; a = a.parent) if (!a.visible) return;
      hull.push(o);
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) if (mat && mat.side !== THREE.DoubleSide) sides.push([mat, mat.side]);
    });
    if (!hull.length) return;
    const kept = (root.userData.seated ??= new Map());
    for (const [mat] of sides) mat.side = THREE.DoubleSide; // (a model's faces aren't always wound outward)
    const scale = new THREE.Vector3().setFromMatrixScale(group.matrixWorld).x || 1;
    const ray = new THREE.Raycaster();
    const origin = new THREE.Vector3();
    const way = new THREE.Vector3();
    try {
      for (const [slot, spec] of Object.entries(seats)) {
        const holder = holders[slot];
        if (!holder?.children.length) continue;
        const d = DIRS[spec.dir];
        const side = spec.dir === 'in';
        const key = `${slot}:${spec.key}`;
        if (kept.has(key)) {
          move(slot, kept.get(key), side, d);
          continue;
        }
        move(slot, 0, side, d); // (measured from where it was built)
        const was = holder.scale.x;
        holder.scale.setScalar(1); // (a part swinging in is measured at its size)
        group.updateMatrixWorld(true);
        inv.copy(group.matrixWorld).invert();
        const gaps = [];
        for (const p of facing(holder, d, side)) {
          origin.copy(p).addScaledVector(d, -MARGIN).applyMatrix4(group.matrixWorld);
          way.copy(d).transformDirection(group.matrixWorld);
          ray.set(origin, way);
          ray.far = (MOST + MARGIN) * scale;
          const hit = ray.intersectObjects(hull, false)[0];
          if (hit) gaps.push(hit.distance / scale - MARGIN);
        }
        gaps.sort((a, b) => a - b);
        const best = gaps.length ? gaps[Math.floor(gaps.length / 2)] : Infinity;
        holder.scale.setScalar(was);
        const by = Number.isFinite(best) ? Math.max(-MOST, Math.min(MOST, best - (spec.embed ?? 0.0012))) : 0;
        kept.set(key, by);
        move(slot, by, side, d);
      }
    } finally {
      for (const [mat, s] of sides) mat.side = s;
    }
  };
}
