// The Citadel of Ricks in WebGL: the concourse (./concourse.js), the two
// rooms under it (./rooms.js) and the people (./people.js), drawn in the
// show's look (flat toon shading from ../portal/toon.js, a line round the
// cast only, no film grade but the alarm's, bloom on the light strips),
// with the third-person camera the towns use and a camera for each room's
// beat and for the cruiser getting away. The state
// it draws comes from ./CitadelWorld.jsx each frame, with its cues (what's
// just happened, for the people to react to). Every figure is stepped as
// lib/three/animBudget.js says: near and in view every frame, further off
// less often, out of view not at all; the crowd's nearest few are live
// figures of the people's cast (./crowd.js's live).
//
// createCitadelWorld(rt, { looks, track }) → Promise<{ render(state, ms),
// fx(type, at?), screenOf(kind, id), resize, dispose, info, lost,
// suggestYaw, stage }>, drawn on the runtime's renderer (../stage.js;
// ./module.js mounts it)

import * as THREE from 'three';
import { createStage } from '../stage';
import { createModels } from '../../../lib/models';
import { device } from '../../../lib/device';
import { POOL, loadCitadel, nearestLamps } from './boot';
import { createFx } from '../../middleearth/shire/fx';
import { createGhosts } from '../../middleearth/towns/ghosts';
import { createAnimBudget } from '../../../lib/three/animBudget';
import { applyEmote } from '../../../lib/emote';
import { groundWorld } from '../../../lib/three/groundwork';
import { houseOn } from '../../../lib/three/house';
import { grain } from '../../../lib/three/grain';
import { finishCruiserExterior } from '../cruiser3dCore';
import { LOOK, alarmGrade } from './look';
import { PLAIN } from '../world/look';
import { createFeel, feelGroups } from '../../../lib/three/feel';
import { damp } from '../../../lib/ease';
import { easeView, eyesPose, hidden, mixPose } from '../../../lib/viewMode';
import { createMeshyCast } from '../portal/meshyCast';
import { EDGE_BUILDINGS, buildConcourse } from './concourse';
import { createCrowd } from './crowd';
import { LIVE, createPeople } from './people';
import { ROOMS, buildRooms } from './rooms';
import { COLLIDERS, DOORS, PEN, RICK, spot } from './layout';
import { COLLIDERS as TOWN_COLLIDERS, COP, LIFT, MORTYTOWN, ORIGIN as TOWN } from './mortytown';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// the buildings at the terrace's edge, which the camera keeps out of
const EDGE = { from: 40.6, to: 46.6 };
// (hand: out of Rick's eyes (V): how high they are, and the walking camera's lift at rest, a level look)
const EYES = { up: 1.72, rest: 0.32 };
const FOG = { concourse: [0xd4c5ae, 92, 360], mortytown: [0x475363, 28, 210] };
const ALERT_LIGHT = new THREE.Color(0xff8a84);

// Replace selected structural finishes after baking, keeping the original
// maps, shared materials and draw batches. Characters and signage keep their paint.
const PLATING = new Map([
  [0xe4f1e6, [0xf0f4f8, 0.36, 0.22]],
  [0xb9d4c4, [0xc8d6d4, 0.44, 0.28]],
  [0x2f8f86, [0x3498db, 0.33, 0.31]],
  [0x5f8a78, [0x95a5a6, 0.44, 0.48]],
  [0x8fb0a8, [0x95a5a6, 0.39, 0.46]],
]);
const WEATHERED = new Map([
  [0x1e2426, [0x2c3e50, 0.72, 0.16]],
  [0x2a3432, [0x354347, 0.69, 0.32]],
  [0x5d6b66, [0x5d6b66, 0.64, 0.56]],
  [0x7a4a2e, [0x7a4a2e, 0.83, 0.16]],
]);

function finishDeck(group, floor, below = false) {
  const sourceFloor = floor?.material;
  const profile = below ? WEATHERED : PLATING;
  const made = new Map();
  const changed = [];
  group.traverse((mesh) => {
    const src = mesh.material;
    if (!mesh.isMesh || mesh.userData.shared || !src?.isMeshToonMaterial || src.transparent || !mesh.geometry.hasAttribute('uv')) return;
    const isFloor = src === sourceFloor;
    const values = isFloor ? [0xffffff, below ? 0.70 : 0.49, below ? 0.08 : 0.16] : !src.map && profile.get(src.color.getHex());
    if (!values) return;
    if (!made.has(src)) {
      const [color, roughness, metalness] = values;
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, side: src.side, map: src.map, emissiveMap: src.emissiveMap, fog: src.fog, vertexColors: src.vertexColors });
      m.emissive = src.emissive; // the concourse's red alert still drives the deck rings
      m.emissiveIntensity = isFloor && below ? 0.12 : src.emissiveIntensity;
      made.set(src, grain(m, isFloor && below ? 'ground' : 'metal', { repeat: isFloor ? 28 : 4, strength: below ? 0.22 : 0.12 }));
    }
    mesh.material = made.get(src);
    changed.push([mesh, src]);
  });
  return () => {
    for (const [mesh, src] of changed) mesh.material = src;
    for (const m of made.values()) {
      m.normalMap.dispose();
      m.roughnessMap.dispose();
      m.dispose();
    }
  };
}

// a box in its own frame: how far outside it (x, z) is (negative inside)
function boxDist(b, x, z) {
  const t = b.turn || 0;
  const dx = x - b.x;
  const dz = z - b.z;
  const lx = dx * Math.cos(t) - dz * Math.sin(t);
  const lz = dx * Math.sin(t) + dz * Math.cos(t);
  return Math.max(Math.abs(lx) - b.w / 2, Math.abs(lz) - b.d / 2);
}
// what the camera can't go through
const BLOCKERS = COLLIDERS.filter((c) => !c.low).map((c) => ({ ...c, y: c.top ?? 3 }));
function insideAt(x, y, z) {
  if (y < 0.5) return true;
  const r = Math.hypot(x, z);
  if (r > EDGE.from && r < EDGE.to) {
    const a = Math.atan2(z, x);
    for (const b of EDGE_BUILDINGS) if (y < b.top + 0.4 && Math.abs(Math.atan2(Math.sin(a - b.a), Math.cos(a - b.a))) < b.half + 0.02) return true;
  }
  for (const c of BLOCKERS) {
    if (y > c.y) continue;
    if (c.kind === 'circle') {
      if (Math.hypot(x - c.x, z - c.z) < c.r + 0.3) return true;
    } else if (boxDist(c, x, z) < 0.3) return true;
  }
  return false;
}
// Mortytown's: its blocks, the lift, and its edge (the camera is in the
// world's frame, the district at TOWN)
const TOWN_BLOCKERS = TOWN_COLLIDERS.filter((c) => !c.low).map((c) => ({ ...c, y: c.top ?? 3 }));
function insideTown(x, y, z) {
  const lx = x - TOWN.x;
  const ly = y - TOWN.y;
  const lz = z - TOWN.z;
  if (ly < 0.5) return true;
  if (ly < 9 && (lx < MORTYTOWN.x0 + 0.4 || lx > MORTYTOWN.x1 - 0.4 || lz < MORTYTOWN.z0 + 0.4 || lz > MORTYTOWN.z1 - 0.4)) return true;
  for (const c of TOWN_BLOCKERS) {
    if (ly > c.y) continue;
    if (c.kind === 'circle') {
      if (Math.hypot(lx - c.x, lz - c.z) < c.r + 0.3) return true;
    } else if (boxDist(c, lx, lz) < 0.3) return true;
  }
  return false;
}
// how far from `from` to `to` the camera can go before it's inside
// something, as a fraction
function clearance(from, to, inside = insideAt) {
  const N = 16;
  for (let i = 1; i <= N; i++) {
    const k = i / N;
    if (inside(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k)) return Math.max(0.16, (i - 1) / N);
  }
  return 1;
}

const fontReady = (face, ms = 3000) => (typeof document !== 'undefined' && document.fonts?.load ? Promise.race([document.fonts.load(face).catch(() => {}), new Promise((r) => setTimeout(r, ms))]) : Promise.resolve());

// looks: the wardrobe's ({ rick, morty }): Rick's is the one you walk about as
export async function createCitadelWorld(rt, { looks = null, track = null } = {}) {
  const tier = device().tier;
  const soft = tier === 'low';
  const stage = createStage(rt, { soft, shadows: false, fov: 52, near: 0.1, far: 520, bloom: LOOK.bloom, autoReset: false, track });
  // the shake (lib/three/feel: trauma², none under reduced motion) at the
  // Citadel's own numbers: a decay of 0.8 a second, 0.5 off at full, no roll
  const feel = createFeel({ baseFov: 52, offset: 0.5 });
  feel.set({ decay: 0.8, roll: 0 });
  stage.grade(PLAIN);
  const { scene, camera, renderer } = stage;
  // the upper dome's pale warm haze
  scene.fog = new THREE.Fog(...FOG.concourse);

  // ── light: a cool, even interior light, a key from the dome, and a pool
  // of lamps lent to the concourse round Rick, or to the room he's in. The
  // lamps and the alarm fall off as real lights do, set as strong as they
  // were where they land: the floor 4 m under a lamp (5 m in the rooms), the
  // concourse about 20 m round the alarm ──
  const hemi = new THREE.HemisphereLight(0xe0efff, 0x82919c, 0.92);
  const key = new THREE.DirectionalLight(0xf5fbff, 2.0);
  key.position.set(-44, 65, 42);
  scene.add(hemi, key, key.target);
  const pool = Array.from({ length: POOL[tier] ?? POOL.high }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 16, 2);
    scene.add(l);
    return l;
  });
  const alarm = new THREE.PointLight(0xff3040, 0, 60, 2);
  alarm.position.set(0, 14, 0);
  scene.add(alarm);

  // the sparks and puffs that say something happened (the Shire's, pooled)
  const fxRoot = new THREE.Group();
  scene.add(fxRoot);
  const fx = createFx(fxRoot, { scale: tier === 'high' ? 1 : tier === 'mid' ? 0.6 : 0.35 });

  // ── what's drawn ──
  // (if any of it fails to load, what was made is undone, and the stage
  // with it, before the failure goes on to the page)
  const models = createModels({ base: '/games/kenney' });
  const made = [];
  let concourse, rooms, people, crowd, props, upperFinish, cruiserFinish;
  // the Central Finite Curve's words are painted in Orbitron (./curve.js),
  // the face the page loads for itself: waited for (three seconds at most),
  // or the band came out in the fallback whenever the font arrived after the
  // world began building, which was a matter of which was quicker. Only the
  // concourse waits for it: the rooms, the people, the crowd and the saucer
  // are fetched beside the wait (./boot.js), the people and the crowd into
  // groups of their own, on the concourse once it's built.
  const outdoors = new THREE.Group();
  const crowdRoot = new THREE.Group();
  props = createMeshyCast();
  made.push(props);
  try {
    ({ concourse, rooms, people, crowd } = await loadCitadel(
      {
        font: () => fontReady('700 54px Orbitron'),
        concourse: () => buildConcourse(renderer, { models, tier }),
        rooms: () => buildRooms(renderer, { models, tier }),
        crowd: () => createCrowd(crowdRoot, { tier }),
        people: (r) => createPeople({ outdoors, factory: r.factory, council: r.council, places: r.places, tier, look: looks?.rick ?? null }),
        saucer: () => props.load(null, ['saucer']),
      },
      made,
    ));
    upperFinish = finishDeck(concourse.group, concourse.floor);
    concourse.group.add(outdoors, crowdRoot);
    scene.add(concourse.group, rooms.factory, rooms.council);
    // (the crowd's nearest few, live: figures of the people's cast)
    crowd.live({ make: people.live, free: people.unlive }, LIVE);
    // the cruiser, waiting in the hangar
    const cruiser = props.prop('saucer', 1.7);
    cruiserFinish = finishCruiserExterior(cruiser);
    concourse.setCruiser(cruiser);
  } catch (e) {
    cruiserFinish?.();
    upperFinish?.();
    for (const m of made) m.dispose?.();
    models.dispose();
    stage.dispose();
    throw e;
  }

  // others online here (CitadelWorld's useTravellers), as the Middle-earth
  // towns and the Avengers compound show theirs: each a Rick from another
  // dimension (it's the Citadel: nobody blinks), pale and shimmering, with
  // their name over him. On the concourse only; nothing here touches them.
  const ghosts = createGhosts({
    make: () => {
      const o = people.other('rick');
      const group = new THREE.Group();
      if (!o) {
        group.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.3, 4, 10).translate(0, 0.88, 0), new THREE.MeshStandardMaterial()));
        return { group, top: 1.8 };
      }
      o.f.group.rotation.y = Math.PI / 2; // (a ghost's face, like Rick's, is measured from +x; a figure faces +z)
      group.add(o.f.group);
      return { group, top: 1.95, rick: o, shared: true, dispose: o.stop };
    },
    // their feet paced to how they say they move, and what they've struck off
    // their wheel (an older client's packet has neither: their pace as before)
    animate: (f, t, p) => {
      const m = p.motion ?? null;
      f.rick?.step(t, Math.min(1, Math.abs(m?.speed ?? p.speed ?? (p.moving ? RICK.walk : 0)) / RICK.run), m ? { speed: m.speed ?? 0, side: m.side ?? 0, turn: m.turn ?? 0 } : null);
      if (f.rick) f.shown = applyEmote(f.rick.f, p.emote ?? null, f.shown ?? null);
    },
    tag: 0.36,
    halo: 0.9,
  });
  concourse.group.add(ghosts.group);

  // how often each figure's stepped, and whether it's on screen (by last
  // frame's camera: near enough)
  const budget = createAnimBudget({ near: 12, far: 40, max: tier === 'high' ? 40 : tier === 'mid' ? 24 : 14 });
  const frustum = new THREE.Frustum();
  const viewProj = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(), 1.3);
  const view = (p) => {
    ball.center.set(p.x, p.y + 0.9, p.z);
    return frustum.intersectsSphere(ball);
  };
  const figures = { camera, budget, view };

  const A = { t: 0, mode: null, beat: null, room: null, where: null, cam: { at: V(0, 6, 40), look: V(0, 2, 30) }, suggest: null, mood: 'day', red: 0, near: [], nearAt: -1, view: 0 };

  // ── Mortytown, built the first time the lift goes down (./district.js,
  // ./townsfolk.js): its street, its people and its own floor light, far
  // under everything else and shown only while Rick's there ──
  let town = null;
  let townJob = null;
  // the house look (lib/three/house), on once the city's built
  let house = null;
  const enterTown = () => {
    if (town) return Promise.resolve(true);
    if (!townJob) {
      townJob = Promise.all([import('./district'), import('./townsfolk')])
        .then(async ([{ buildDistrict }, { createTownsfolk }]) => {
          const district = await buildDistrict(renderer, { tier });
          if (stage.disposed) {
            district.dispose();
            return false;
          }
          scene.add(district.group);
          const folk = await createTownsfolk({ parent: district.group, tier }).catch(() => null);
          if (stage.disposed) {
            folk?.dispose();
            district.dispose();
            return false;
          }
          const finish = finishDeck(district.group, district.floor, true);
          const lights = district.lights.map(([x, y, z, c]) => [x + TOWN.x, y + TOWN.y, z + TOWN.z, c]);
          const tracked = [...(folk?.movers ?? []), people.rick].filter((f) => f?.group).map(walker);
          const ground = groundWorld({ renderer, scene, floor: [district.floor], sun: key, casters: [district.group], skip: [fxRoot, ...district.hide], movers: tracked, shade: 0x2a2418, blobOpacity: 0.6, tier, auto: true, clip: true });
          house?.adopt(district.group);
          try {
            await stage.precompile(district.group);
            if (stage.disposed) return false;
            district.group.visible = false;
            town = { district, folk, ground, lights, finish };
            return true;
          } finally {
            if (!town) {
              ground.dispose();
              folk?.dispose();
              finish();
              district.dispose();
            }
          }
        })
        .catch((e) => {
          if (import.meta.env.DEV) console.error(e);
          townJob = null;
          return false;
        });
    }
    return townJob;
  };
  const tmp = V(0, 0, 0);
  const tmp2 = V(0, 0, 0);
  const look = V(0, 0, 0);

  // the grade each frame: only the alarm's, changed in place (nothing new made a frame)
  const graded = alarmGrade(0, 0, false);
  const render = (s, ms, fast = 1) => {
    const dt = Math.min(0.05 * fast, ms / 1000);
    A.t += dt;
    const t = A.t;
    const inside = s.mode === 'inside';
    const h = s.rick;
    // in Mortytown: Rick's spot is in its frame, the district at TOWN
    const away = s.where === 'mortytown' && Boolean(town);
    const ox = away ? TOWN.x : 0;
    const oy = away ? TOWN.y : 0;
    const oz = away ? TOWN.z : 0;
    if (A.where !== (away ? 'mortytown' : 'concourse')) {
      A.where = away ? 'mortytown' : 'concourse';
      const [c, near, far] = FOG[A.where];
      scene.fog.color.set(c);
      scene.fog.near = near;
      scene.fog.far = far;
      A.nearAt = -1;
      // Rick goes where he is
      const rg = people.rick?.group;
      const home = away ? town.district.group : concourse.group;
      if (rg && rg.parent !== home) home.add(rg);
    }

    // the mood: an ordinary day, election day, red alert
    concourse.setMood(s.mood);
    A.red += ((s.mood === 'red' ? 1 : 0) - A.red) * Math.min(1, dt * 1.5);
    const pulse = A.red * (0.55 + 0.45 * Math.sin(t * 4.2));
    hemi.intensity = (away ? 0.76 : 0.92) * (1 - A.red * 0.35);
    hemi.color.set(away ? 0xb8c9df : 0xe0efff).lerp(ALERT_LIGHT, A.red * 0.28);
    hemi.groundColor.set(away ? 0x2c3e50 : 0x82919c);
    key.color.set(away ? 0xa5b8d4 : 0xf5fbff);
    key.intensity = (away ? 0.64 : 2.0) * (1 - A.red * 0.45);
    alarm.intensity = inside || away ? 0 : pulse * 1540;
    stage.grade(alarmGrade(A.red, pulse, s.chased, graded));

    concourse.update(t, dt, { gateOpen: s.gateOpen, hangarOpen: s.hangarOpen, escapeT: s.escapeT });
    concourse.group.visible = !inside && !away;
    if (town) {
      town.district.group.visible = away;
      if (away) {
        town.district.setMood(s.mood);
        town.district.update(t, dt);
      }
    }
    rooms.factory.visible = inside && s.room === 'factory';
    rooms.council.visible = inside && s.room === 'council';

    // ── the lamps ──
    if (inside) {
      const list = rooms.lights[s.room] ?? [];
      pool.forEach((l, i) => {
        const v = list[i];
        if (!v) return (l.intensity = 0);
        l.position.set(v[0], v[1], v[2]);
        l.color.set(v[3]);
        l.intensity = s.room === 'council' ? (i < 2 ? 42 : 23) : 27;
        l.distance = 18;
        return undefined;
      });
      key.intensity *= 0.25;
      hemi.intensity *= s.room === 'council' ? 0.35 : 0.45;
    } else {
      // the nearest of the concourse's lamps to Rick (or Mortytown's), picked now and then
      if (t - A.nearAt > 0.5) {
        A.nearAt = t;
        A.near = nearestLamps(away ? town.lights : concourse.lights, h.x + ox, h.z + oz, pool.length);
      }
      pool.forEach((l, i) => {
        const v = A.near[i];
        if (!v) return (l.intensity = 0);
        l.position.set(v[0], v[1], v[2]);
        const hue = v[3] === 0xffd9a0 ? (away ? 0xffbc60 : 0x8cd8ff) : v[3];
        l.color.set(s.mood === 'red' && !away ? 0xff6a70 : hue);
        l.intensity = away ? 27 : 19;
        l.distance = away ? 13 : 16;
        return undefined;
      });
    }

    // (the shade follows the dome's light, its colour and how much of it there is)
    house?.follow();

    // ── the people ──
    ghosts.update(s.travellers ?? [], t, dt);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    budget.frame();
    people.update(s, t, camera.position, figures);
    // out of Rick's eyes (V, lib/viewMode), while he walks: the blend from
    // behind him to there, where he isn't drawn. A talk, a room, the lift
    // and the getaway have cameras of their own (out to them at once, as
    // they cut), and an emote is watched from behind.
    const first = Boolean(s.first) && s.mode === 'walk' && !s.emote;
    A.view = first || A.mode === s.mode ? easeView(A.view, first, dt) : 0;
    if (hidden(A.view) && people.rick) people.rick.group.visible = false;
    if (away) town.folk?.update(s, t, camera.position, figures);
    crowd.setMood(s.mood);
    if (!inside && !away) crowd.update(t, dt, { ...figures, rick: s.mode === 'walk' || s.mode === 'talk' ? h : null, cues: s.cues });

    // ── the camera ──
    let camAt;
    let camLook;
    if (inside) {
      const c = rooms.update(s.room, s.beat, t, dt, { line: s.line });
      camAt = c?.at ?? tmp.copy(ROOMS[s.room] ?? ROOMS.factory).add(V(0, 3, 6));
      camLook = c?.look ?? look.copy(ROOMS[s.room] ?? ROOMS.factory);
    } else if (s.mode === 'escape') {
      const c = concourse.escapeCam();
      camAt = c.at;
      camLook = c.look;
    } else {
      const yaw = s.camYaw ?? 0;
      const pitch = s.camPitch ?? 0.34;
      const dist = s.mode === 'talk' ? 4.6 : (s.camDist ?? 7);
      look.set(h.x + ox, 1.45 + oy, h.z + oz);
      camAt = tmp.set(look.x + Math.sin(yaw) * Math.cos(pitch) * dist, look.y + Math.sin(pitch) * dist, look.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      const inn = away ? insideTown : insideAt;
      let k = clearance(look, camAt, inn);
      A.suggest = null;
      if (k < 0.6) {
        let best = k;
        for (const dy of [0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) {
          const y2 = yaw + dy;
          const kk = clearance(look, tmp2.set(look.x + Math.sin(y2) * Math.cos(pitch) * dist, look.y + Math.sin(pitch) * dist, look.z + Math.cos(y2) * Math.cos(pitch) * dist), inn);
          if (kk > best + 0.15) {
            best = kk;
            A.suggest = y2;
          }
        }
      }
      if (k < 0.55) {
        // backed up against something: look down from higher instead
        const high = tmp2.set(look.x + Math.sin(yaw) * Math.cos(0.85) * dist, look.y + Math.sin(0.85) * dist, look.z + Math.cos(yaw) * Math.cos(0.85) * dist);
        const kh = clearance(look, high, inn);
        if (kh > k) {
          camAt.copy(high);
          k = kh;
        }
      }
      if (k < 1) camAt.lerpVectors(look, camAt, k);
      camLook = look;
    }
    if (import.meta.env.DEV && s.debugCam) {
      camAt = tmp.set(...s.debugCam.at);
      camLook = look.set(...s.debugCam.look);
    }
    const jump = A.mode !== s.mode || A.beat !== s.beat || A.room !== s.room;
    A.mode = s.mode;
    A.beat = s.beat;
    A.room = s.room;
    // (by dt: 8.58 and 2.55 a second are the 8 and 2.5 it had a frame at 60 Hz)
    const ease = jump ? 1 : damp(s.mode === 'walk' ? 8.58 : 2.55, dt);
    A.cam.at.lerp(camAt, ease);
    A.cam.look.lerp(camLook, ease);
    if (A.view > 0) {
      // (the camera's yaw is where it sits round him: he looks the other way)
      const eyes = eyesPose([h.x + ox, EYES.up + oy, h.z + oz], (s.camYaw ?? 0) + Math.PI, EYES.rest - (s.camPitch ?? EYES.rest));
      const at = mixPose({ pos: A.cam.at.toArray(), look: A.cam.look.toArray() }, eyes, A.view);
      camera.position.fromArray(at.pos);
      camera.lookAt(at.look[0], at.look[1], at.look[2]);
    } else {
      camera.position.copy(A.cam.at);
      camera.lookAt(A.cam.look);
    }
    feel.update(dt, camera);

    fx.step(dt, t, { night: 0, day: 1 });
    ground?.update();
    town?.ground.update();
    renderer.info.reset();
    stage.render(ms / fast);
  };

  // ── events: a burst of sparks, a puff, a shake ──
  const LINE_AT = (x = 0, y = 1.5) => V(ROOMS.factory.x + x * 1.2, ROOMS.factory.y + y, ROOMS.factory.z);
  const fxEvent = (type, at = null) => {
    const p = at ? V(at.x ?? 0, at.y ?? 1.2, at.z ?? 0) : null;
    if (type === 'portal') fx.pop(V(DOORS.portal.x, 2.6, DOORS.portal.z - 1), 'green', 40, 3);
    else if (type === 'penned') fx.pop(p ?? V(PEN.gate.x - 1, 1, 0), 'gold', 18, 1.8);
    else if (type === 'scatter') {
      fx.puff(V(PEN.gate.x + 0.5, 0.6, 0), V(1, 0.3, 0), 12);
      feel.trauma(0.05);
    } else if (type === 'layer') fx.pop(LINE_AT(at?.x ?? 0, at?.y ?? 1.4), 'white', 8, 1.2);
    else if (type === 'cut') rooms.drop(at ?? { x: 0, w: 0.1 });
    else if (type === 'spoilt') {
      rooms.drop({ ...(at ?? { x: 0, w: 1 }), y: 2.2, side: Math.sign(at?.x ?? 1) || 1 });
      fx.pop(LINE_AT(at?.x ?? 0, 1.6), 'red', 14, 1.5);
      feel.trauma(0.06);
    } else if (type === 'good') fx.pop(LINE_AT(0, 1.9), 'gold', 30, 2.2);
    else if (type === 'contempt') {
      fx.pop(V(ROOMS.council.x, ROOMS.council.y + 3.4, ROOMS.council.z - 6.6), 'red', 18, 2);
      feel.trauma(0.06);
    } else if (type === 'vote') {
      const b = spot('ballot');
      fx.pop(V(b.x - 1.3, 2.2, b.z - 1.3), 'gold', 26, 2.2);
      fx.pop(V(b.x - 1.3, 2.2, b.z - 1.3), 'blue', 18, 2);
    } else if (type === 'red') {
      for (let i = 0; i < 6; i++) fx.pop(V(Math.cos(i) * 7, 9, Math.sin(i) * 7), 'red', 16, 2.4);
      feel.trauma(0.25);
    } else if (type === 'seen') feel.trauma(0.08);
    else if (type === 'caught') feel.trauma(0.3);
    else if (type === 'found' && at) fx.pop(V(at.x + TOWN.x, 1.9 + TOWN.y, at.z + TOWN.z), 'gold', 18, 1.6);
    else if (type === 'delivered') fx.pop(V(COP.x + TOWN.x, 1.8 + TOWN.y, COP.z + TOWN.z), 'blue', 22, 1.8);
    else if (type === 'locos') {
      fx.pop(V(COP.x + TOWN.x, 2.4 + TOWN.y, COP.z + TOWN.z), 'gold', 34, 2.6);
      fx.pop(V(COP.x + 2 + TOWN.x, 2 + TOWN.y, COP.z + 1 + TOWN.z), 'blue', 24, 2.2);
    } else if (type === 'liftdown') fx.puff(V(LIFT.x + 1.6 + TOWN.x, 1 + TOWN.y, LIFT.z + TOWN.z), V(1, 0.4, 0), 14);
    else if (type === 'liftup') fx.puff(V(DOORS.mortytown.x * 0.95, 1, DOORS.mortytown.z * 0.95), V(0.6, 0.3, -0.6), 14);
    else if (type === 'liftoff') {
      fx.pop(V(DOORS.hangar.x, 1.5, DOORS.hangar.z), 'white', 30, 3);
      feel.trauma(0.15);
    }
  };

  // Where someone is on screen, for the speech bubbles: { x, y } in CSS
  // pixels of the canvas, or null when they're off it
  const socialHead = new THREE.Vector3();
  const screenOf = (kind, id, resident = null) => {
    let p = kind === 'town' ? town?.folk?.headOf(id) : people.headOf(kind, id);
    if (!p && resident) {
      const district = kind === 'town' ? town?.district.group : concourse.group;
      const { x, z } = resident.position;
      p = district?.localToWorld(socialHead.set(x, 2.15, z));
    }
    if (!p) return null;
    p.project(camera);
    if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) return null;
    const { w, h } = stage.size;
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h };
  };

  // every shader compiled before the first frame (everything's still
  // visible here, the rooms too)
  // ── the concourse's floor light, baked when it's first drawn (after Bruno
  // Simon's folio: lib/three/groundwork): the buildings' and the terminal's
  // soft shadows and their feet darkened on the deck, a bounce off it, and a
  // blob under everyone who walks it, where nothing grounded them before ──
  const walker = (f) => ({ object: f.group, size: [0.8, 0.8] });
  const ground = concourse.floor
    ? groundWorld({
        renderer,
        scene,
        floor: [concourse.floor],
        sun: key,
        casters: [concourse.group],
        skip: [fxRoot, ghosts.group, ...concourse.hide],
        movers: [people.rick, ...(people.cast?.values() ?? []), ...(people.mortys ?? []), ...(people.cops ?? []), ...(people.crowd ?? [])].filter((f) => f?.group).map(walker),
        shade: 0x3a3424,
        blobOpacity: 0.55, // (the deck is pale and evenly lit: a lighter touch)
        tier,
        auto: true,
        clip: true,
      })
    : null;
  const setRick = (look) => {
    const was = people.rick;
    people.setRick(look);
    if (people.rick !== was) {
      if (was?.group) ground?.untrack(was.group);
      if (people.rick?.group) ground?.track(people.rick.group, [0.8, 0.8]);
      if (was?.group) town?.ground.untrack(was.group);
      if (people.rick?.group) town?.ground.track(people.rick.group, [0.8, 0.8]);
      // (made again on the concourse: back down with him if he's in Mortytown)
      if (A.where === 'mortytown' && people.rick?.group && town) town.district.group.add(people.rick.group);
    }
  };

  // the house look: one shadow colour from the dome's light; the city keeps its own haze
  // (the stage starts at the house's exposure already: lifting it again would wash the city out)
  // (set on the renderer the stage's way, and kept as the stage's: ../stage)
  const was = stage.hold();
  house = houseOn({ renderer, scene, sun: key, hemi, keepExposure: true, look: { fog: false } });
  if (was) stage.giveBack();
  await stage.precompile();

  return {
    ground: import.meta.env.DEV ? ground : null, // for the QA scripts
    scene: import.meta.env.DEV ? scene : null, // for the QA scripts
    people: import.meta.env.DEV ? people : null, // (and their figures: people.cast.get(id).react('greet'), …)
    render,
    prepare: stage.prepare, // (everything sent to the graphics chip before it's seen: ../stage)
    fx: fxEvent,
    // Mortytown: built (once) before the lift takes Rick down; resolves true
    // when it's ready, false if it couldn't be
    enterTown,
    get townReady() {
      return Boolean(town);
    },
    // where a Mortytown walker is now (Evil Rick, to come up to)
    townAt: (id) => town?.folk?.at(id) ?? null,
    residents: where => where === 'mortytown' ? town?.folk?.residents ?? [] : [...people.residents, crowd.residents],
    screenOf,
    resize: stage.resize,
    // behind ?debug: the stage's bloom, the shake's numbers, and what the page adds
    tune: (groups = []) => stage.tune([...feelGroups(feel), ...groups]),
    // a new look from the wardrobe
    setLooks: (next) => setRick(next?.rick),
    info() {
      const i = renderer.info;
      return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, quality: stage.quality, tier };
    },
    get lost() {
      return stage.lost;
    },
    // (the module's: the renderer held the stage's way round a frame, the
    // governor's level, the canvas's ratio)
    stage,
    // a yaw with more room behind Rick, when the camera's boxed in
    get suggestYaw() {
      return A.suggest ?? null;
    },
    dispose() {
      town?.ground.dispose();
      town?.folk?.dispose();
      town?.finish();
      town?.district.dispose();
      ground?.dispose();
      ghosts.dispose();
      people.dispose();
      crowd.dispose();
      cruiserFinish?.();
      upperFinish?.();
      props.dispose();
      concourse.dispose();
      rooms.dispose();
      models.dispose();
      stage.dispose();
    },
  };
}
