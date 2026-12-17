// The people in a home station, drawn (homeCast.js says who and where; lane
// F1 of the home stations’ insides). Everyone is first a still copy: its
// figure stood in its idle’s first pose (lib/three/bakePose.js) and drawn
// instanced, one draw a body a room, with a soft dark spot under each (one
// draw a room). The nearest few to you (homeCast.js’s LIVE, by quality
// level) are alive instead: a skeleton of their own on the shared animator
// (lib/three/animator.js, its legs lib/three/locomotion.js’s), the clip
// library’s calm idle and walk (lib/three/clipLibrary.js) or the figure’s
// own, stepped as often as lib/three/animBudget.js says for how far off
// they are (homeBody.js the body, homeMoves.js what it plays). Someone alive
// turns to you as you come up, looks at you and waves the first time; two
// stood face to face take turns, one talking, one listening; a walker
// reaches for what is at each stop of its round; a
// worker reaches for what it works at; a walker goes its round by the rooms
// library’s ways (src/lib/rooms/nav.js), round whoever is in its way,
// and waits where it is once it is no longer one of the nearest. A figure
// on a skeleton of its own (the CC0 astronauts) plays the clips in its file
// on a plain mixer; one with no skeleton that plays here (a droid parked) is
// only ever its copy. A world’s code is never imported: only its models, by
// their URLs.
//
//   createHomeFolk({ id, tier, plan, things, load, shows, station? }) → {
//     root, ready, count, fill(), crowd(), update(dt, me), near(me), bodies(), solids(), dispose() } | null (nobody
//     there: no cast, and a station that says `crowd: false`)
//     fill() → Promise: the station's crowd placed (crowdShare.js how many, crowdPlace.js where, by the seed) and
//       drawn (stationCrowd.js: lib/three/crowd.js, one draw a body a room), once the station's own scene has
//       said its solids; its walkers and standers join bodies() and solids(). crowd() → it, or null; face() → its
//       read-only face for the characters in the open world lane (crowdFace.js), or null
//     me: who walks, { x, y, z, yaw, room } (dockScene.js’s), or null
//     near(me) → who you are at and facing, as a spot for E (homePlan.js’s shape, kind 'talk'):
//       { kind: 'talk', id, name, room, x, z, px, pz, say() → { name, line } } or null; say() gives their
//       next line and has them talk, and reports it (homeDo.at(id).happen({ by: 'talk', id: who }))
//     bodies() → [{ x, z, r }] whoever walks (the doors open for them as for you)
//     solids() → the walker’s circles for whoever stays where they are, so you walk round them
//     debug() → { people: [{ id, who, room, x, z, does, alive, mate, upper (the clip on its arms and back) }], live }

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildLayout } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { createAnimator } from '../../../lib/three/animator';
import { createAnimBudget } from '../../../lib/three/animBudget';
import { stationOf } from './home';
import { bakeParts, clipsFor, templateOf } from './homeBody';
import { MOVES, chatTurn, idleOf, talkOf } from './homeMoves';
import { LIVE, TALK, castOf, createWalk, easeYaw, greetStep, pickLive, stepWalk, talkNear } from './homeCast';
import { crowdOf } from './crowdShare';
import { placeCrowd } from './crowdPlace';
import { blobTexture, createStationCrowd } from './stationCrowd';
import { LIVE_MOST, createCrowdFace, glanceAt, headTurn } from './crowdFace';
import { BODIES as CROWD_BODIES } from './crowdFolk';
import { homeDo } from './homeDo';
import { partsOf } from './insideDress';

const EYES = 1.5; // where they look at you, metres up
const PICK = 0.25; // seconds between choosing who is alive
const BODY_R = 0.38;
const UP = new THREE.Vector3(0, 1, 0);


export function createHomeFolk({ id, tier = 'high', plan, things, load, shows = () => true, station = stationOf(id) } = {}) {
  const people = castOf(station, plan, things);
  if (!plan || (!people.length && station?.crowd === false)) return null;
  const root = new THREE.Group();
  root.name = 'home-folk';
  const own = [];
  const keep = (x) => (own.push(x), x);
  let gone = false;
  // (the rooms library's ways, for whoever walks: a cast row's round, or the crowd's)
  let nav = null;
  const navOf = () => (nav ??= createNav(buildLayout(plan)));
  if (people.some((p) => p.does === 'walk')) navOf();
  const solidsOf = (room) => (things.solids ?? []).filter((s) => s.room === room);
  const way = (from, to) => (nav ? route(nav, from, to, { solidsOf }) : null);
  // ── the crowd (crowdShare.js how many, crowdPlace.js where, stationCrowd.js drawn): placed by fill(), once the
  // station's own scene has said its furniture's solids ──
  let crowd = null;
  let face = null; // (its read-only face: crowdFace.js)
  // (the crowd's copies made live to glance at a point: notice's, each a figure on its own mixer, its idle playing,
  // head and neck turned after the mixer, then given back to the crowd)
  const glances = [];
  const gq = new THREE.Quaternion();
  const gr = new THREE.Quaternion();
  const ga = new THREE.Vector3();
  const glancer = {
    most: LIVE_MOST,
    count: () => glances.length,
    add(row, figure, o) {
      if (!crowd?.release(row.id)) return false;
      const model = figure.children[0];
      const mixer = new THREE.AnimationMixer(model);
      const idle = figure.userData.clips?.idle;
      if (idle) mixer.clipAction(idle).play();
      root.add(figure);
      glances.push({ row, figure, mixer, head: model.getObjectByName('Head'), neck: model.getObjectByName('neck') ?? model.getObjectByName('Neck'), t: 0, ...o });
      return true;
    },
  };
  // (a bone turned about the world's up by `a` radians, after the mixer has posed it)
  const turnBone = (bone, a) => {
    if (!bone?.parent || !a) return;
    bone.parent.getWorldQuaternion(gq).invert();
    bone.quaternion.premultiply(gr.setFromAxisAngle(ga.copy(UP).applyQuaternion(gq), a));
  };
  const glance = (dt) => {
    for (let i = glances.length - 1; i >= 0; i--) {
      const g = glances[i];
      g.t += dt;
      if (g.t >= g.seconds) {
        g.mixer.stopAllAction();
        g.figure.removeFromParent();
        crowd?.restore(g.row.id);
        glances.splice(i, 1);
        continue;
      }
      g.mixer.update(dt);
      const a = headTurn(g.row.facing, g.point[0] - g.row.at[0], g.point[2] - g.row.at[2], g.weight, glanceAt(g.t, g.seconds));
      g.figure.updateMatrixWorld(true);
      turnBone(g.neck, a * 0.4);
      turnBone(g.head, a * 0.6);
    }
  };
  let crowdReady = false;
  const budget = createAnimBudget({ near: 10, far: 28, max: LIVE[tier] ?? LIVE.high });
  const state = new Map(); // person.id → { p, t (template), yaw, greet, rig, slot, blob, walk, said, next }
  const m4 = new THREE.Matrix4();
  const lift = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const mateEye = new THREE.Vector3();
  const here = { x: 0, y: 0, z: 0 };
  const camera = { position: { x: 0, y: 0, z: 0 } };
  const rooms = new Map(); // room → [Object3D]
  const inRoom = (room, o) => {
    if (!rooms.has(room)) rooms.set(room, []);
    rooms.get(room).push(o);
    root.add(o);
    return o;
  };
  // where a figure’s root goes for someone at (x, z) facing yaw: its feet on the floor (y, its deck’s), at its height
  const matrixOf = (t, x, z, yaw, out = m4, y = 0) => {
    q.setFromAxisAngle(UP, yaw);
    out.compose(v.set(x, y, z), q, s3.setScalar(t.k));
    return out.multiply(lift.makeTranslation(0, -t.ground, 0));
  };

  // ── everyone’s still copy, a draw a body a room; the spots under them ──
  const ready = (async () => {
    const specs = [...new Set(people.map((p) => p.spec))];
    const templates = new Map((await Promise.all(specs.map((spec) => templateOf(spec, tier, load)))).map((t, i) => [specs[i], t]));
    if (gone) return;
    const groups = new Map(); // `${url}:${pose}:${room}` → { t, pose, room, list }
    for (const p of people) {
      const t = templates.get(p.spec);
      if (!t) continue;
      const st = { p, t, yaw: p.yaw, greet: {}, rig: null, slot: null, blob: null, walk: p.does === 'walk' && t.clips.walk ? createWalk(p) : null, said: 0, next: 4 + Math.random() * 8, alive: false };
      state.set(p.id, st);
      if (t.rig === 'own') continue; // (its own clone, stood still till it is alive)
      const pose = p.seat && t.rig === 'meshy' ? 'sit' : 'stand';
      const key = `${p.spec.url}:${pose}:${p.room}`;
      if (!groups.has(key)) groups.set(key, { t, pose, room: p.room, list: [] });
      groups.get(key).list.push(st);
    }
    // (a sitter’s seat: the library’s sat idle, in place of the standing one)
    await Promise.all([...new Set([...groups.values()].filter((g) => g.pose === 'sit').map((g) => g.t))].map(async (t) => (t.clips.sit = await t.lib('sit.idle'))));
    if (gone) return;
    for (const g of groups.values()) {
      const { t } = g;
      let parts = null;
      if (t.rig === 'still' && !t.clips.idle) {
        // (no skeleton to stand: its meshes as they are, their foot’s middle at the origin, in metres at its height)
        if (!t.stills.has('parts')) {
          const got = partsOf(t.scene);
          t.stills.set('parts', got ? { parts: got.parts.map((x) => ({ geometry: keep(x.geometry), material: keep(x.material) })), k: t.spec.tall / got.size[1] } : null);
        }
        parts = t.stills.get('parts');
      } else {
        if (!t.stills.has(g.pose)) {
          const clip = g.pose === 'sit' ? (t.clips.sit ?? t.clips.idle) : t.clips.idle;
          // (a part a material: Leia’s, the Rodian’s and the Mandalorian’s each wore their first alone)
          const baked = bakeParts(t.scene, clip);
          t.stills.set(g.pose, baked.length ? { parts: baked.map((x) => ({ geometry: keep(x.geometry), material: x.material })) } : null);
        }
        parts = t.stills.get(g.pose);
      }
      if (!parts) continue;
      for (const part of parts.parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, g.list.length);
        mesh.name = `home-folk-${t.spec.url.split('/').pop().replace('.glb', '')}`;
        const slots = (mesh.userData.slots = []); // (by where each is drawn: the first `count` still, the rest alive)
        g.list.forEach((st, i) => {
          const slot = { mesh, i, st, place: null };
          const place = (x, z, yaw) => {
            const i = slot.i;
            if (parts.k) {
              q.setFromAxisAngle(UP, yaw);
              mesh.setMatrixAt(i, m4.compose(v.set(x, st.p.y ?? 0, z), q, s3.setScalar(parts.k)));
            } else mesh.setMatrixAt(i, matrixOf(t, x, z, yaw, m4, st.p.y ?? 0));
            mesh.instanceMatrix.needsUpdate = true;
          };
          slot.place = place;
          slots.push(slot);
          (st.slots ??= []).push(slot);
          place(st.p.x, st.p.z, st.p.yaw);
        });
        mesh.computeBoundingSphere();
        mesh.frustumCulled = false; // (a room’s few: its copies move as they come alive and go still)
        inRoom(g.room, mesh);
      }
    }
    // (the spots under them, a draw a room)
    const tex = keep(blobTexture());
    const blobGeo = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const blobMat = keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const byRoom = new Map();
    for (const st of state.values()) byRoom.set(st.p.room, [...(byRoom.get(st.p.room) ?? []), st]);
    for (const [room, list] of byRoom) {
      const mesh = new THREE.InstancedMesh(blobGeo, blobMat, list.length);
      mesh.name = 'home-folk-spots';
      mesh.renderOrder = 1;
      mesh.frustumCulled = false;
      list.forEach((st, i) => {
        st.blob = (x, z) => {
          mesh.setMatrixAt(i, m4.compose(v.set(x, (st.p.y ?? 0) + 0.02, z), q.identity(), s3.setScalar(st.p.spec.tall * 0.62)));
          mesh.instanceMatrix.needsUpdate = true;
        };
        st.blob(st.p.x, st.p.z);
      });
      inRoom(room, mesh);
    }
    // (a figure on a skeleton of its own has no baked copy: its clone, stood in its idle)
    for (const st of state.values()) if (st.t.rig === 'own') wake(st, true);
  })().catch(() => undefined);

  // ── someone alive: a skeleton of their own ──
  function wake(st, still = false) {
    const { t, p } = st;
    if (st.rig || t.rig === 'still') return;
    const model = cloneSkinned(t.scene);
    model.scale.setScalar(t.k);
    model.position.y = -t.ground * t.k;
    const holder = new THREE.Group();
    holder.name = `home-folk-live-${p.id}`;
    holder.add(model);
    model.traverse((o) => o.isSkinnedMesh && (o.frustumCulled = false));
    const seed = [...p.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
    if (t.rig === 'meshy') {
      const idle = p.seat ? 'sit' : idleOf(p.id);
      const clips = clipsFor(t, { seat: p.seat, idle });
      const anim = createAnimator(model, { clips, hipsY: t.hipsY, up: t.up, rest: t.rest, key: `${t.key}:${t.k.toFixed(3)}:${idle}`, seed, unit: t.k });
      // (stood in its idle before it is first drawn: the budget steps one 10 m off on half the frames and one further
      // on a quarter, and till its first step it stood in its rig's T; lane Z)
      anim.update(0);
      anim.after(0);
      st.rig = { holder, anim };
    } else {
      const mixer = new THREE.AnimationMixer(model);
      const acts = Object.fromEntries(Object.entries(t.clips).map(([name, clip]) => [name, mixer.clipAction(clip)]));
      acts.idle.play();
      acts.idle.time = (Math.abs(seed) % 100) / 30;
      if (acts.walk) acts.walk.play().setEffectiveWeight(0);
      mixer.update(0);
      st.rig = { holder, mixer, acts, walkW: 0 };
    }
    root.add(holder);
    (rooms.get(p.room) ?? rooms.set(p.room, []).get(p.room)).push(holder);
    holder.position.set(p.x, p.y ?? 0, p.z);
    holder.rotation.y = st.yaw;
    if (!still) st.alive = true;
  }
  // someone alive is not drawn as a still copy at all: their copy moved past the mesh's count (swapped with the
  // last still one), not stood at nothing, whose triangles were drawn all the same (lane Z: Rick twice in the
  // concourse on low, 82,150 triangles); gone still again, back within it, where they stand
  const swap = (slot, at) => {
    const { slots } = slot.mesh.userData;
    const other = slots[at];
    slots[at] = slot;
    slots[slot.i] = other;
    other.i = slot.i;
    slot.i = at;
    return other;
  };
  const unstill = (slot) => {
    const { mesh } = slot;
    if (slot.i >= mesh.count) return;
    const other = swap(slot, mesh.count - 1);
    mesh.count -= 1;
    if (other !== slot) other.place(other.st.p.x, other.st.p.z, other.st.yaw);
  };
  const restill = (slot) => {
    const { mesh } = slot;
    if (slot.i < mesh.count) return void slot.place(slot.st.p.x, slot.st.p.z, slot.st.yaw);
    swap(slot, mesh.count);
    mesh.count += 1;
    slot.place(slot.st.p.x, slot.st.p.z, slot.st.yaw);
  };
  const show = (st, alive) => {
    if (st.alive === alive && (alive ? st.rig : true)) return;
    if (alive) wake(st);
    st.alive = alive && Boolean(st.rig);
    if (st.t.rig === 'own') return; // (its clone is its copy too)
    if (st.rig) st.rig.holder.visible = st.alive;
    for (const slot of st.slots ?? []) st.alive ? unstill(slot) : restill(slot);
  };

  let live = new Set();
  let pickIn = 0;
  let clock = 0;
  const settle = (r) => r?.catch?.(() => {});
  // talking with the hands, for a while (the library’s talk, on the arms and back; a broad body’s with open
  // hands, homeMoves.js’s talkOf)
  const talks = new Map(); // animator → when its talk stops, by the folk’s clock
  const gesture = (st, lasts) => {
    const anim = st.rig.anim;
    settle(anim.play(talkOf(st.t.wide), { layer: 'upper', loop: true }));
    talks.set(anim, clock + lasts);
  };
  // two face to face, both alive: one talks while the other listens, and they swap (homeMoves.js’s chatTurn)
  const chatting = new Set([MOVES.talk, MOVES.talkWide, MOVES.listen]);
  const chat = (st, mate, quiet) => {
    const anim = st.rig.anim;
    const now = anim.playing('upper');
    if (quiet || !mate?.alive || !mate.rig?.anim) {
      if (chatting.has(now) && !talks.has(anim)) anim.stop('upper', 0.4);
      return false;
    }
    if (talks.has(anim) || (now && !chatting.has(now))) return true; // (talking to you, or waving: let it be)
    const pair = [st.p.id, mate.p.id].sort();
    const speaks = chatTurn(clock, (pair[0].length % 7) / 7) === (pair[0] === st.p.id ? 0 : 1);
    const want = speaks ? talkOf(st.t.wide) : MOVES.listen;
    if (now !== want) settle(anim.play(want, { layer: 'upper', loop: true, fade: 0.5 }));
    return true;
  };

  return {
    root,
    ready,
    get count() {
      return people.length;
    },
    // the crowd placed and drawn, once: after the station's own scene is in (its solids then said). A station says
    // `crowd: { seats, works, rails, pads, off }` beside its cast, each optional (off: rooms that stand no crowd); a
    // bay told no pad has its own, the plan's start, a pad of 9 m
    fill() {
      if (gone || crowd || station?.crowd === false) return crowd?.ready ?? Promise.resolve(false);
      const say = station?.crowd ?? {};
      const byRoom = (list) => (list ?? []).reduce((m, x) => ((m[x.room] = (m[x.room] ?? 0) + 1), m), {});
      const start = plan.starts?.rebel;
      const pads = say.pads ?? (start ? [{ room: start.room ?? 'bay', x: start.x, z: start.z, r: 9 }] : []);
      const padsBy = pads.reduce((m, p) => ((m[p.room] ??= []).push(p), m), {});
      const counts = crowdOf(plan, { level: tier, seats: byRoom(say.seats), works: byRoom(say.works), pads: padsBy });
      for (const r of say.off ?? []) counts[r] = 0;
      const placed = placeCrowd(plan, {
        counts,
        level: tier,
        place: 'home',
        solids: things.solids ?? [],
        spots: things.spots ?? [],
        seats: say.seats ?? [],
        works: say.works ?? [],
        rails: say.rails ?? [],
        pads,
        taken: people.map((p) => ({ room: p.room, x: p.x, z: p.z, tall: p.spec.tall })),
        // (the way down the spine from the ship to the screen, kept clear as the cast keeps it)
        aisle: { bay: 1.6, lobby: 1.6, hall: 1.6, screen: 1.6 },
      });
      if (!placed.length) return Promise.resolve(false);
      if (placed.some((p) => p.does === 'walk')) navOf();
      crowd = createStationCrowd({ people: placed, tier, shows, way, contact: (type, ev) => face?.emit(type, ev) });
      // (its face, for the characters in the open world lane: crowdFace.js. A figure is a body's template, loaded
      // the first time one of it is asked for (till then the ask is refused as 'far': ask again), as a live cast
      // row's is; no weapon in a home station, and never scattered)
      const made = new Map();
      const figureOf = (row) => {
        const t = made.get(row.body);
        if (t === undefined) {
          const b = CROWD_BODIES[row.body];
          made.set(row.body, null);
          if (b) templateOf({ url: b.url, lo: b.lo, tall: b.tall, rig: 'meshy' }, tier, load).then((x) => made.set(row.body, x ?? false), () => made.set(row.body, false));
          return null;
        }
        if (!t || t.rig === 'still') return null;
        const model = cloneSkinned(t.scene);
        model.scale.setScalar(t.k * (row.height / t.spec.tall));
        model.position.y = -t.ground * t.k * (row.height / t.spec.tall);
        model.traverse((o) => o.isSkinnedMesh && (o.frustumCulled = false));
        const figure = new THREE.Group();
        figure.name = `crowd-taken-${row.id}`;
        figure.add(model);
        figure.position.set(row.at[0], row.at[1], row.at[2]);
        figure.rotation.y = row.facing;
        figure.userData.clips = t.clips;
        return figure;
      };
      face = createCrowdFace({ crowd, figureOf, legal: placed.legal, ways: placed.ways, doors: plan.doors ?? [], scatterOk: false, live: glancer });
      root.add(crowd.root);
      crowd.ready.then((ok) => (crowdReady = ok));
      return crowd.ready;
    },
    crowd: () => crowd,
    face: () => face,
    update(dt, me = null) {
      if (gone) return;
      crowd?.update(dt, me);
      if (glances.length) glance(dt);
      if (!state.size) return;
      clock += dt;
      for (const [room, list] of rooms) {
        const on = shows(room);
        for (const o of list) if (!o.name.startsWith('home-folk-live-')) o.visible = on;
      }
      pickIn -= dt;
      if (pickIn <= 0) {
        pickIn = PICK;
        live = pickLive(people, me, LIVE[tier] ?? LIVE.high, live, shows);
        for (const st of state.values()) show(st, live.has(st.p.id));
      }
      for (const [anim, until] of talks)
        if (clock >= until) {
          talks.delete(anim);
          if (anim.playing('upper') === 'talk') anim.stop('upper', 0.4);
        }
      if (!me) return;
      budget.frame();
      camera.position.x = me.x;
      camera.position.z = me.z;
      eye.set(me.x, (me.y ?? 0) + EYES, me.z);
      for (const st of state.values()) {
        const { p, rig } = st;
        if (!rig) continue;
        const on = shows(p.room);
        if (st.t.rig === 'own') rig.holder.visible = on;
        if (!st.alive || !on) continue;
        const d = Math.hypot(me.x - p.x, me.z - p.z);
        const g = greetStep(st.greet, d);
        const talking = clock < st.said;
        let speed = 0;
        let turn = 0;
        if (st.walk) {
          const others = [{ x: me.x, z: me.z }];
          for (const o of state.values()) if (o !== st && o.p.room === p.room) others.push(o.p);
          const going = Boolean(st.walk.path);
          stepWalk(st.walk, dt, { way, bodies: others, hold: talking || (g.turn && d < TALK) });
          // (come to a stop on its round: it reaches for what is there)
          if (going && !st.walk.path && st.walk.wait > 2 && rig.anim && !g.turn) settle(rig.anim.play(MOVES.reach, { layer: 'upper' }));
          if (st.walk.room !== p.room) {
            // (through a door: drawn with the room it is in now)
            const from = rooms.get(p.room);
            from?.splice(from.indexOf(rig.holder), 1);
            (rooms.get(st.walk.room) ?? rooms.set(st.walk.room, []).get(st.walk.room)).push(rig.holder);
          }
          p.x = st.walk.x;
          p.z = st.walk.z;
          p.room = st.walk.room;
          speed = st.walk.speed;
          turn = st.walk.turn;
          st.yaw = speed > 0.08 ? st.walk.yaw : g.turn ? easeYaw(st.yaw, Math.atan2(me.x - p.x, me.z - p.z), dt * 4) : st.yaw;
          if (speed <= 0.08) st.walk.yaw = st.yaw;
          st.blob?.(p.x, p.z);
        } else if (!p.seat) st.yaw = easeYaw(st.yaw, g.turn ? Math.atan2(me.x - p.x, me.z - p.z) : p.yaw, dt * (g.turn ? 4 : 2));
        rig.holder.position.set(p.x, p.y ?? 0, p.z);
        rig.holder.rotation.y = st.yaw;
        here.x = p.x;
        here.z = p.z;
        const lodRate = budget.rate(here, camera);
        if (rig.anim) {
          const mate = p.mate ? state.get(p.mate) : null;
          const paired = p.mate && !g.wave ? chat(st, mate, g.turn || talking) : false;
          rig.anim.look(g.turn ? eye : paired ? mateEye.set(mate.p.x, EYES * (mate.p.spec.tall / 1.8), mate.p.z) : null, { rate: 5 });
          if (g.wave) settle(rig.anim.play(MOVES.wave, { layer: 'upper' }));
          // (now and then: one stood with a mate not alive talks with its hands, a worker reaches for its work)
          st.next -= dt;
          if (st.next <= 0 && !talking && speed < 0.08) {
            st.next = 7 + Math.random() * 9;
            if (p.mate && !paired && !g.turn) gesture(st, 3.2);
            else if (p.does === 'work') settle(rig.anim.play(MOVES.reach, { layer: 'upper' }));
          }
          rig.anim.locomote({ move: speed > 0.08 ? Math.min(1, speed / 1.4) * 0.5 : 0, speed, side: 0, turn, down: 0, air: 0 });
          rig.anim.update(dt, { lodRate });
          rig.anim.after(dt);
        } else {
          // (a skeleton of its own: its idle and its walk, cross-faded by how fast it goes)
          rig.walkW += ((speed > 0.08 ? 1 : 0) - rig.walkW) * Math.min(1, dt * 6);
          rig.acts.walk?.setEffectiveWeight(rig.walkW);
          rig.acts.idle.setEffectiveWeight(1 - (rig.acts.walk ? rig.walkW : 0));
          if (g.wave && rig.acts.wave) rig.acts.wave.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.2).play();
          rig.mixer.update(lodRate > 0 ? dt : 0);
        }
      }
    },
    near(me) {
      const p = talkNear(people.filter((x) => state.has(x.id) && shows(x.room)), me);
      if (!p) return null;
      const st = state.get(p.id);
      return {
        kind: 'talk',
        id: p.id,
        name: p.name,
        room: p.room,
        x: me.x,
        z: me.z,
        px: p.x,
        pz: p.z,
        reach: TALK,
        say() {
          const line = p.lines[st.n ?? 0];
          st.n = ((st.n ?? 0) + 1) % p.lines.length;
          st.said = clock + Math.max(2.5, line.length * 0.06);
          if (st.rig?.anim) gesture(st, Math.max(2.5, line.length * 0.06));
          // (talked to: a station’s `talk` row counts who, homeDo.js)
          homeDo.at(id).happen({ by: 'talk', id: p.who });
          return { name: p.name, line };
        },
      };
    },
    bodies: () => [...[...state.values()].filter((st) => st.walk && st.alive).map((st) => ({ x: st.p.x, z: st.p.z, r: BODY_R })), ...(crowd?.bodies() ?? [])],
    solids: () => [...[...state.values()].filter((st) => !st.walk).map((st) => ({ room: st.p.room, circle: { x: st.p.x, z: st.p.z, r: BODY_R, y0: st.p.y ?? 0, y1: (st.p.y ?? 0) + st.p.spec.tall } })), ...(crowd?.solids() ?? [])],
    debug: () => ({ crowd: crowd ? { count: crowd.count, ready: crowdReady } : null, live: [...live], people: [...state.values()].map((st) => ({ id: st.p.id, who: st.p.who, room: st.p.room, x: st.p.x, z: st.p.z, yaw: st.yaw, does: st.p.does, alive: st.alive, mate: st.p.mate ?? null, upper: st.rig?.anim?.playing('upper') ?? null })) }),
    dispose() {
      gone = true;
      for (const g of glances) g.mixer.stopAllAction(), g.figure.removeFromParent();
      glances.length = 0;
      crowd?.dispose();
      for (const st of state.values()) {
        st.rig?.anim?.dispose();
        st.rig?.mixer?.stopAllAction();
        st.rig?.holder.removeFromParent();
      }
      state.clear();
      root.removeFromParent();
      for (const x of own) x.dispose?.();
    },
  };
}
