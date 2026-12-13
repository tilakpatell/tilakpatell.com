// The archive’s things to do, as the scene has them (home/resume.js lists
// them; places/homeDo.js counts them): the archivist’s way, the four seals
// and their sockets. E at the enquiry desk asks the next of resume.js’s
// ASKS: the archivist answers, and a trail of small lamps is laid on the
// floor along the rooms library’s way from where you stand to the exhibit
// that answers; walk it to its end and the trail goes out and the thing is
// done. Each seal turns over what it was left on, a deck up, until it is
// taken; its socket on the vault’s floor is dark until then, and lit after,
// and with all four in, the vault’s ring of sockets glows and its door, locked
// till then, opens. The press is a
// sheet’s (home/resumeSheets.jsx), not this. Talking to the archivist himself
// (E at him: homeFolk.js reports it) lays the trail too, the first time.
//
//   createWay({ plan, things, inRoom, keep, doing }) → { offers(spot), use(spot, me), update(dt, me, t), flags(), whole() }
//     offers: a seal’s spot only while it is there to take; use: what E did (HomeDo.jsx’s shape); flags: the
//     vault’s flag (resume.js’s VAULT_FLAG) once all four seals are in, which opens its door; whole: whether they are

import * as THREE from 'three';
import { buildLayout } from '../../../../lib/rooms/layout';
import { createNav, route } from '../../../../lib/rooms/nav';
import { ARCHIVE, ASKS, SEALED, VAULT_FLAG, sealsOf, trailOf } from './resume';

const GOLD = new THREE.Color(1.0, 0.78, 0.38);
const MARKS = 72; // the most marks a room of the trail shows
const STEP = 1.1; // metres between two marks
const THERE = 1.6; // metres from the answer at which you are there

export function createWay({ plan, things, inRoom, keep, doing }) {
  const layout = buildLayout(plan);
  const nav = createNav(layout);
  const B = Object.fromEntries([...layout.rooms.values()].map((r) => [r.id, r.box]));
  const desk = things.props.find((p) => p.piece === 'resume/desk' && p.room === 'stacks');
  const seals = desk ? sealsOf(B, B.hall, desk) : [];
  const solidsOf = (room) => things.solids.filter((s) => s.room === room);
  const seen = (id) => Boolean(doing?.seen('find', id));

  // ── the seals: a gold disc, its rim lit, turning over what it was left on ──
  const metal = keep(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 0.9, roughness: 0.32, emissive: GOLD, emissiveIntensity: 0.25 }));
  const lit = keep(new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(2.2), toneMapped: false }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: 0x2a2116, metalness: 0.7, roughness: 0.5 }));
  const disc = keep(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 28).rotateX(Math.PI / 2));
  const rim = keep(new THREE.TorusGeometry(0.17, 0.012, 6, 32));
  const shown = seals.map((x) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(disc, metal), new THREE.Mesh(rim, lit));
    g.position.set(x.x, x.y + 0.22, x.z);
    g.name = `archive-${x.id}`;
    g.visible = !seen(x.id);
    inRoom(x.room, g);
    return { seal: x, g };
  });

  // ── their sockets: a ring of four on the vault’s floor round the case, each lit once its seal is found ──
  const V = B.vault;
  const [vx, vz] = [(V.x0 + V.x1) / 2, (V.z0 + V.z1) / 2];
  const socket = keep(new THREE.TorusGeometry(0.3, 0.03, 6, 32).rotateX(Math.PI / 2));
  const sockets = seals.map((x, i) => {
    const a = (i / seals.length) * Math.PI * 2 + Math.PI / 4;
    const m = new THREE.Mesh(socket, seen(x.id) ? lit : dark);
    m.position.set(vx + Math.sin(a) * 1.75, ARCHIVE.DECK + 0.03, vz + Math.cos(a) * 1.75);
    m.name = `archive-socket-${x.section}`;
    inRoom('vault', m);
    return { seal: x, m };
  });
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(1.75, 0.025, 6, 64).rotateX(Math.PI / 2)), lit);
  ring.position.set(vx, ARCHIVE.DECK + 0.03, vz);
  ring.name = 'archive-seals-ring';
  inRoom('vault', ring);
  const whole = () => seals.length > 0 && seals.every((x) => seen(x.id));
  ring.visible = whole();

  // ── the trail: a mark a step along the way, an instanced mesh a room it may cross ──
  const mark = keep(new THREE.MeshBasicMaterial({ color: GOLD.clone().multiplyScalar(1.6), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  const dot = keep(new THREE.CircleGeometry(0.11, 16).rotateX(-Math.PI / 2));
  const trails = new Map();
  for (const room of layout.rooms.keys()) {
    const m = new THREE.InstancedMesh(dot, mark, MARKS);
    m.count = 0;
    m.frustumCulled = false;
    m.name = `archive-trail-${room}`;
    inRoom(room, m);
    trails.set(room, m);
  }
  const at = new THREE.Matrix4();
  const lay = (marks) => {
    const n = new Map();
    for (const p of marks) {
      const m = trails.get(p.room);
      const k = n.get(p.room) ?? 0;
      if (!m || k >= MARKS) continue;
      m.setMatrixAt(k, at.makeTranslation(p.x, (layout.floorAt(p.room, p.x, p.z) ?? 0) + 0.03, p.z));
      n.set(p.room, k + 1);
    }
    for (const [room, m] of trails) {
      m.count = n.get(room) ?? 0;
      m.instanceMatrix.needsUpdate = true;
    }
  };
  let asked = 0;
  let goal = null; // the spot the trail leads to
  // (the next question asked from where you stand: the archivist’s answer, and the trail laid to it)
  const askFrom = (from) => {
    const q = ASKS[asked++ % ASKS.length];
    const to = things.spots.find((s) => s.id === q.to);
    const way = to && route(nav, { x: from.x, z: from.z, room: from.room }, { x: to.x, z: to.z, room: to.room }, { solidsOf });
    goal = way ? to : null;
    lay(way ? trailOf(way, STEP) : []);
    return q;
  };
  // (talked to himself, the first time it counts: homeFolk.js reports `talk:quill`, and the save keeps it)
  let talked = Boolean(doing?.seen('talk', 'quill'));

  const NONE = new Set();
  const OPEN = new Set([VAULT_FLAG]);
  return {
    flags: () => (whole() ? OPEN : NONE),
    whole,
    offers(spot) {
      const s = shown.find((x) => x.seal.id === spot.use);
      return s ? !seen(s.seal.id) : true;
    },
    use(spot, me) {
      if (spot.use === 'ask') {
        const q = askFrom({ x: me?.x ?? spot.x, z: me?.z ?? spot.z, room: me?.room ?? spot.room });
        return { did: false, say: `“${q.q}” ${q.a}` };
      }
      const s = shown.find((x) => x.seal.id === spot.use);
      if (!s) return undefined;
      if (seen(s.seal.id)) return false;
      doing?.happen({ by: 'find', id: s.seal.id });
      const n = seals.filter((x) => seen(x.id)).length;
      return { did: false, say: n === seals.length ? 'The fourth seal. The vault’s sockets are lit: the résumé is yours to read.' : `The seal of ${SEALED[s.seal.section]}: ${n} of ${seals.length}. Its socket is on the vault’s floor.` };
    },
    update(dt, me, t) {
      if (!talked && doing?.seen('talk', 'quill')) {
        talked = true;
        if (me) askFrom(me);
      }
      for (const s of shown) {
        s.g.visible = !seen(s.seal.id);
        if (s.g.visible) {
          s.g.rotation.y = t * 0.9;
          s.g.position.y = s.seal.y + 0.22 + Math.sin(t * 1.4 + s.seal.x) * 0.04;
        }
      }
      for (const s of sockets) s.m.material = seen(s.seal.id) ? lit : dark;
      ring.visible = whole();
      if (goal) {
        mark.opacity = 0.6 + 0.3 * Math.sin(t * 3);
        if (me && me.room === goal.room && Math.hypot(me.x - goal.x, me.z - goal.z) < THERE) {
          goal = null;
          lay([]);
          doing?.happen({ by: 'use', id: 'archivist-led' });
        }
      }
    },
  };
}
