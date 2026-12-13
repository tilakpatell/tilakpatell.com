// The Tiffin House's people, Meshy's (../herocrowd.js: a draw a body for
// all of them; ../herofolk.js keeps their rows and their shadows): the manager behind the cash counter, the
// server in his white shirt, the two cooks in their vests with a towel on
// the shoulder, and the guests, a dozen places for whoever's in. Each walks
// ./plan.js's routes at a walking pace, turns to where it's going, and
// stands, sits, eats, stirs or cooks once there (../herocrowd.js CLIP); a plate
// can be put in someone's hands and goes where they go.
//
// createStaff(scene, { detail }) → { group, who: { manager, server, cookA,
//   cookB, guests: [id…] }, go(id, way, { kind, then }) → Promise (on
//   arrival), place(id, { x, z, face, kind, sit }), hide(id), shown(id),
//   at(id) → { x, z }, busy(id), hold(id, object3D | null), update(dt, t),
//   dispose }
//   `way`: [[x, z], …] (./plan.js route()); `face`: the walk's yaw (0 looks
//   down −z); `sit`: a seat of plan.js's SEATS, sat in facing its table

import * as THREE from 'three';
import { createFolk } from '../herofolk';
import { CLIP, createHeroCrowd, handOver } from '../herocrowd';
import { FLOOR, NODES, STATIONS } from './plan';
import { turnToward } from './staffmove';

const PACE = 1.25; // metres a second, a walk
const GUESTS = 12;
const AWAY = -60; // (where a guest who isn't in is kept: under the ground, out of sight)
const SHIRTS = [0xc81e2c, 0xe8b23a, 0x1f6f5c, 0x2a4fa8, 0x7a2f8f, 0xd9631e, 0x2d8a8a, 0xff3fa4, 0xf2ede2, 0x101010, 0x3a6b2f, 0x8a5a2a];
const LEGS = [0x1c2233, 0x3a2f28, 0x2b3a2e, 0x4a4f5c, 0x101010, 0xf2ede2];
// every clip anyone here is put into, baked up front: a body bakes only the
// clips it's given, and a guest who starts stood would otherwise walk, sit
// and eat in its first (stood, gliding)
export const KINDS = ['stand', 'counter', 'wait', 'walk', 'carry', 'cook', 'stir', 'sit', 'eat'];
export const STAFF_CLIPS = [...new Set(KINDS.map((k) => CLIP[k]))];
const HANDS = ['RightHand', 'LeftHand'];
// where the manager and the server stand when they've nothing in hand, and
// how: the manager leans on his cash counter (`counter`), the server waits
// at the pass facing the hall, hands together (`wait`), rather than either
// standing at rest; anywhere else, stood is stood
const POSTS = { manager: [NODES.manager, 'counter'], server: [NODES.pass, 'wait'] };
const NEAR_POST = 0.35;
export const restingKind = (id, kind, x, z) => {
  const [at, rest] = POSTS[id] ?? [];
  return kind === 'stand' && at && Math.hypot(x - at[0], z - at[1]) < NEAR_POST ? rest : kind;
};
const BOTH = 0.45; // (metres between the hands within which a plate is on both)
const PALM = 0.04; // (a plate's rest over the hand's bone)
// the walk's yaw (forward −sin, −cos) as the crowd's face (forward sin, cos)
const faceOf = (yaw) => yaw + Math.PI;

export function createStaff(scene, { detail = 'high' } = {}) {
  const yawAt = (s) => STATIONS[s].face;
  const rows = [
    { id: 'manager', x: NODES.manager[0], z: NODES.manager[1], face: faceOf(Math.PI), kind: 'counter', shirt: 0xf2ede2, legs: 0x1c2233, belly: true, seed: 2 },
    { id: 'server', x: NODES.pass[0], z: NODES.pass[1], face: faceOf(Math.PI / 2), kind: 'wait', shirt: 0xfbf8f2, legs: 0x101010, seed: 5 },
    { id: 'cookA', x: STATIONS.tawa.stand[0], z: STATIONS.tawa.stand[1], face: faceOf(yawAt('tawa')), kind: 'cook', shirt: 0xf6f1e6, legs: 0x3a2f28, towel: true, seed: 7 },
    { id: 'cookB', x: STATIONS.stove.stand[0], z: STATIONS.stove.stand[1], face: faceOf(yawAt('stove')), kind: 'stir', shirt: 0xf6f1e6, legs: 0x2b3a2e, towel: true, seed: 9 },
    ...Array.from({ length: GUESTS }, (_, i) => ({ id: `guest${i}`, x: 0, z: 0, y: AWAY, face: 0, kind: 'stand', shirt: SHIRTS[i % SHIRTS.length], legs: LEGS[(i * 5) % LEGS.length], seed: 11 + i * 1.7, belly: i % 5 === 3 })),
  ];
  const placed = rows.map((r) => ({ ...r, y: r.y ?? FLOOR }));
  const handed = handOver(placed);
  const folk = createFolk(placed, { coarse: detail === 'low' });
  const crowd = createHeroCrowd({ folk, rows: handed, near: detail === 'low' ? 0 : 12, switches: STAFF_CLIPS, bones: HANDS });
  const drawnAs = new Map(handed.map((i, k) => [i, k])); // (a row → its copy in the crowd)
  const group = new THREE.Group();
  group.name = 'tiffin-staff';
  group.add(folk.group, crowd.group);
  scene.add(group);
  const index = new Map(rows.map((r, i) => [r.id, i]));
  const moving = new Map(); // id → { way, i, kind, then, resolve }
  const holding = new Map(); // id → Object3D
  const bone = new THREE.Matrix4();
  const bone2 = new THREE.Matrix4();
  const hand = new THREE.Vector3();
  const hand2 = new THREE.Vector3();
  const goals = new Map(); // id → the face they're turning to (./staffmove.js: eased, never snapped)

  const person = (id) => folk.people[index.get(id)];
  const put = (id, change) => folk.put(index.get(id), change);
  const staff = {
    group,
    who: { manager: 'manager', server: 'server', cookA: 'cookA', cookB: 'cookB', guests: rows.slice(4).map((r) => r.id) },
    // walk a way; resolves when there (or straight away, with nowhere to go)
    go(id, way, { kind = 'walk', then = 'stand', face = null } = {}) {
      const prev = moving.get(id);
      prev?.resolve(false);
      if (!way || way.length < 1) return Promise.resolve(true);
      const p = person(id);
      if (p.y < AWAY / 2) put(id, { x: way[0][0], z: way[0][1], y: FLOOR });
      return new Promise((resolve) => {
        moving.set(id, { way, i: 0, kind, then, face, resolve });
        put(id, { kind, walkT: 0 });
      });
    },
    // stand, sit or work somewhere, now
    place(id, { x, z, face = null, kind = 'stand', sit = null } = {}) {
      moving.get(id)?.resolve(false);
      moving.delete(id);
      if (sit) {
        // (on the chair, facing the table: the chair stands 0.12 m behind the
        // seat's spot (./house.js), and the library's sit puts the hips that
        // far behind the body's feet, so the body stands on the spot itself)
        put(id, { x: sit.x, z: sit.z, y: FLOOR, face: faceOf(sit.face), kind: kind === 'eat' ? 'eat' : 'sit', walkT: undefined });
        goals.set(id, faceOf(sit.face));
        return;
      }
      put(id, { x, z, y: FLOOR, ...(face != null && { face: faceOf(face) }), kind: restingKind(id, kind, x, z), walkT: undefined });
      if (face != null) goals.set(id, faceOf(face));
    },
    hide(id) {
      moving.get(id)?.resolve(false);
      moving.delete(id);
      put(id, { y: AWAY, kind: 'stand' });
      staff.hold(id, null);
    },
    shown: (id) => person(id).y > AWAY / 2,
    at: (id) => ({ x: person(id).x, z: person(id).z }),
    busy: (id) => moving.has(id),
    // a plate (or a ticket, a tumbler) in their hands, carried where they go; null to let go
    hold(id, obj) {
      const had = holding.get(id);
      if (had && had !== obj) had.removeFromParent();
      if (!obj) {
        holding.delete(id);
        return;
      }
      holding.set(id, obj);
      group.add(obj);
    },
    update(dt, t) {
      for (const [id, m] of moving) {
        const p = person(id);
        let left = PACE * dt;
        while (left > 0 && m.i < m.way.length) {
          const [tx, tz] = m.way[m.i];
          const dx = tx - p.x;
          const dz = tz - p.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001) goals.set(id, Math.atan2(dx, dz));
          if (d <= left) {
            put(id, { x: tx, z: tz });
            left -= d;
            m.i++;
          } else {
            put(id, { x: p.x + (dx / d) * left, z: p.z + (dz / d) * left });
            left = 0;
          }
        }
        put(id, { walkT: (p.walkT ?? 0) + dt });
        if (m.i >= m.way.length) {
          moving.delete(id);
          put(id, { kind: restingKind(id, m.then, p.x, p.z), walkT: undefined });
          if (m.face != null) goals.set(id, faceOf(m.face));
          m.resolve(true);
        }
      }
      // everyone turns toward where they're going, eased
      for (const [id, goal] of goals) put(id, { face: turnToward(person(id).face, goal, dt) });
      folk.update(t);
      crowd.update(t);
      // what's held: on their hands, as the clip moves them (between the two
      // when both are under it, else on the right, a palm's depth up), kept
      // level; before them at a hand's height while their body isn't in
      for (const [id, obj] of holding) {
        const p = person(id);
        const k = drawnAs.get(index.get(id));
        const r = k == null ? null : crowd.boneOf(k, 'RightHand', bone);
        const l = r && crowd.boneOf(k, 'LeftHand', bone2);
        if (r) {
          hand.setFromMatrixPosition(r);
          if (l && hand2.setFromMatrixPosition(l).distanceTo(hand) < BOTH) hand.lerp(hand2, 0.5);
          obj.position.set(hand.x, hand.y + PALM, hand.z);
        } else {
          const sitting = p.kind === 'sit' || p.kind === 'eat';
          obj.position.set(p.x + Math.sin(p.face) * 0.42, p.y + (sitting ? 0.7 : 1.05), p.z + Math.cos(p.face) * 0.42);
        }
        obj.rotation.y = p.face;
      }
    },
    dispose() {
      for (const m of moving.values()) m.resolve(false);
      moving.clear();
      for (const obj of holding.values()) obj.removeFromParent();
      folk.dispose();
      crowd.dispose();
      group.removeFromParent();
    },
  };
  return staff;
}
