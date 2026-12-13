// The people in a home station, drawn (homeCast.js says who and where; lane
// F1 of the home stations’ insides). Everyone is first a still copy: its
// figure stood in its idle’s first pose (lib/three/bakePose.js) and drawn
// instanced, one draw a body a room, with a soft dark spot under each (one
// draw a room). The nearest few to you (homeCast.js’s LIVE, by quality
// level) are alive instead: a skeleton of their own on the shared animator
// (lib/three/animator.js, its legs lib/three/locomotion.js’s), the clip
// library’s calm idle and walk (lib/three/clipLibrary.js) or the figure’s
// own, stepped as often as lib/three/animBudget.js says for how far off
// they are. Someone alive turns to you as you come up, looks at you and
// waves the first time; two stood face to face talk with their hands; a
// worker reaches for what it works at; a walker goes its round by the rooms
// library’s ways (src/lib/rooms/nav.js), round whoever is in its way,
// and waits where it is once it is no longer one of the nearest. A figure
// on a skeleton of its own (the CC0 astronauts) plays the clips in its file
// on a plain mixer; one with no skeleton that plays here (a droid parked) is
// only ever its copy. A world’s code is never imported: only its models, by
// their URLs.
//
//   createHomeFolk({ id, tier, plan, things, load, shows, station? }) → {
//     root, ready, count, update(dt, me), near(me), bodies(), solids(), dispose() } | null (nobody there)
//     me: who walks, { x, y, z, yaw, room } (dockScene.js’s), or null
//     near(me) → who you are at and facing, as a spot for E (homePlan.js’s shape, kind 'talk'):
//       { kind: 'talk', id, name, room, x, z, px, pz, say() → { name, line } } or null; say() gives their
//       next line and has them talk, and reports it (homeDo.at(id).happen({ by: 'talk', id: who }))
//     bodies() → [{ x, z, r }] whoever walks (the doors open for them as for you)
//     solids() → the walker’s circles for whoever stays where they are, so you walk round them
//     debug() → { people: [{ id, who, room, x, z, does, alive }], live }

import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildLayout } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { createAnimator } from '../../../lib/three/animator';
import { createAnimBudget } from '../../../lib/three/animBudget';
import { bakePose } from '../../../lib/three/bakePose';
import { faceAhead, forFigure, restOf } from '../../../lib/three/clipLibrary';
import { stationOf } from './home';
import { LIVE, TALK, castOf, createWalk, easeYaw, folkUrl, greetStep, pickLive, stepWalk, talkNear } from './homeCast';
import { homeDo } from './homeDo';
import { partsOf } from './insideDress';

const EYES = 1.5; // where they look at you, metres up
const PICK = 0.25; // seconds between choosing who is alive
const BODY_R = 0.38;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// a figure’s template: its scene, its scale to its height, its clips, and what its still copy is drawn from
async function templateOf(spec, tier, load) {
  const gltf = await load(folkUrl(spec, tier)).catch(() => null);
  if (!gltf?.scene) return null;
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  if (box.isEmpty()) return null;
  const k = spec.tall / Math.max(box.max.y - box.min.y, 1e-3);
  const t = { spec, scene, k, ground: box.min.y, rig: spec.rig, clips: {}, stills: new Map() };
  const hips = spec.rig === 'meshy' ? scene.getObjectByName('Hips') : null;
  if (spec.rig === 'meshy' && !hips) t.rig = 'still';
  if (t.rig === 'meshy') {
    t.up = new THREE.Vector3(0, 1, 0).applyQuaternion(hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    t.hipsY = hips.position.y;
    t.rest = restOf(scene);
    t.key = `homefolk:${spec.url}`;
    const lib = (name) => forFigure(name, { hipsY: t.hipsY, up: t.up, key: t.key, rest: t.rest }).catch(() => null);
    const file = (url) => load(url).then((g) => g?.animations?.[0] ?? null, () => null);
    const [idle, walk] = await Promise.all([spec.clips?.idle ? file(spec.clips.idle) : lib('idle.calm'), spec.clips?.walk ? file(spec.clips.walk) : lib('walk.ual')]);
    // (a file of its own that will not load gives way to the library’s)
    t.clips.idle = idle ?? (await lib('idle.calm'));
    t.clips.walk = walk ?? (await lib('walk.ual'));
    if (!t.clips.idle) t.rig = 'still';
    else if (t.clips.walk) faceAhead(t.clips, t.up);
    t.lib = lib;
  } else if (t.rig === 'own') {
    for (const [as, name] of Object.entries(spec.clips ?? {})) {
      const clip = gltf.animations?.find((a) => a.name === name);
      if (clip) t.clips[as] = clip;
    }
    if (!t.clips.idle) t.rig = 'still';
  }
  return t;
}

// a soft dark spot for under everyone: one texture
function blobTexture() {
  if (typeof document === 'undefined') return new THREE.Texture(); // (a test: no canvas)
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createHomeFolk({ id, tier = 'high', plan, things, load, shows = () => true, station = stationOf(id) } = {}) {
  const people = castOf(station, plan, things, { tier });
  if (!people.length) return null;
  const root = new THREE.Group();
  root.name = 'home-folk';
  const own = [];
  const keep = (x) => (own.push(x), x);
  let gone = false;
  const layout = people.some((p) => p.does === 'walk') ? buildLayout(plan) : null;
  const nav = layout ? createNav(layout) : null;
  const solidsOf = (room) => (things.solids ?? []).filter((s) => s.room === room);
  const way = (from, to) => (nav ? route(nav, from, to, { solidsOf }) : null);
  const budget = createAnimBudget({ near: 10, far: 28, max: LIVE[tier] ?? LIVE.high });
  const state = new Map(); // person.id → { p, t (template), yaw, greet, rig, slot, blob, walk, said, next }
  const m4 = new THREE.Matrix4();
  const lift = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const s3 = new THREE.Vector3();
  const eye = new THREE.Vector3();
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
          const geometry = bakePose(t.scene, clip, 0);
          let material = null;
          t.scene.traverse((o) => o.isSkinnedMesh && !material && (material = [o.material].flat()[0]));
          t.stills.set(g.pose, geometry && material ? { parts: [{ geometry: keep(geometry), material }] } : null);
        }
        parts = t.stills.get(g.pose);
      }
      if (!parts) continue;
      for (const part of parts.parts) {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, g.list.length);
        mesh.name = `home-folk-${t.spec.url.split('/').pop().replace('.glb', '')}`;
        g.list.forEach((st, i) => {
          const place = (x, z, yaw) => {
            if (parts.k) {
              q.setFromAxisAngle(UP, yaw);
              mesh.setMatrixAt(i, m4.compose(v.set(x, st.p.y ?? 0, z), q, s3.setScalar(parts.k)));
            } else mesh.setMatrixAt(i, matrixOf(t, x, z, yaw, m4, st.p.y ?? 0));
            mesh.instanceMatrix.needsUpdate = true;
          };
          (st.slots ??= []).push({ mesh, i, place });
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
      const clips = { idle: p.seat ? (t.clips.sit ?? t.clips.idle) : t.clips.idle, ...(t.clips.walk ? { walk: t.clips.walk } : {}) };
      const anim = createAnimator(model, { clips, hipsY: t.hipsY, up: t.up, rest: t.rest, key: `${t.key}:${t.k.toFixed(3)}:${p.seat ? 'sit' : 'stand'}`, seed, unit: t.k });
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
  const show = (st, alive) => {
    if (st.alive === alive && (alive ? st.rig : true)) return;
    if (alive) wake(st);
    st.alive = alive && Boolean(st.rig);
    if (st.t.rig === 'own') return; // (its clone is its copy too)
    if (st.rig) st.rig.holder.visible = st.alive;
    for (const slot of st.slots ?? []) st.alive ? (slot.mesh.setMatrixAt(slot.i, ZERO), (slot.mesh.instanceMatrix.needsUpdate = true)) : slot.place(st.p.x, st.p.z, st.yaw);
  };

  let live = new Set();
  let pickIn = 0;
  let clock = 0;
  const settle = (r) => r?.catch?.(() => {});
  // talking with the hands, for a while (the library’s talk, on the arms and back)
  const talks = new Map(); // animator → when its talk stops, by the folk’s clock
  const gesture = (anim, lasts) => {
    settle(anim.play('talk', { layer: 'upper', loop: true }));
    talks.set(anim, clock + lasts);
  };

  return {
    root,
    ready,
    get count() {
      return people.length;
    },
    update(dt, me = null) {
      if (gone || !state.size) return;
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
          stepWalk(st.walk, dt, { way, bodies: others, hold: talking || (g.turn && d < TALK) });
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
          rig.anim.look(g.turn ? eye : null, { rate: 5 });
          if (g.wave) settle(rig.anim.play('wave', { layer: 'upper' }));
          // (now and then: two face to face talk with their hands, a worker reaches for its work)
          st.next -= dt;
          if (st.next <= 0 && !talking && speed < 0.08) {
            st.next = 7 + Math.random() * 9;
            if (p.mate && !g.turn) gesture(rig.anim, 3.2);
            else if (p.does === 'work') settle(rig.anim.play('interact', { layer: 'upper' }));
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
          if (st.rig?.anim) gesture(st.rig.anim, Math.max(2.5, line.length * 0.06));
          // (talked to: a station’s `talk` row counts who, homeDo.js)
          homeDo.at(id).happen({ by: 'talk', id: p.who });
          return { name: p.name, line };
        },
      };
    },
    bodies: () => [...state.values()].filter((st) => st.walk && st.alive).map((st) => ({ x: st.p.x, z: st.p.z, r: BODY_R })),
    solids: () => [...state.values()].filter((st) => !st.walk).map((st) => ({ room: st.p.room, circle: { x: st.p.x, z: st.p.z, r: BODY_R, y0: st.p.y ?? 0, y1: (st.p.y ?? 0) + st.p.spec.tall } })),
    debug: () => ({ live: [...live], people: [...state.values()].map((st) => ({ id: st.p.id, who: st.p.who, room: st.p.room, x: st.p.x, z: st.p.z, yaw: st.yaw, does: st.p.does, alive: st.alive })) }),
    dispose() {
      gone = true;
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
