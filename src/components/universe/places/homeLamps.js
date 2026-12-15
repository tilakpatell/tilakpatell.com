// A home station’s light, drawn (homeLights.js says it; the design’s part D):
// the pool of real lights, each lamp’s own look, the room’s grade on the
// scene’s three lights, and your lead’s shadow.
//
// The pool: homeLights.js’s POOL for the quality level, so many spots and so
// many points (fewer where the station has fewer lamps of a kind than that,
// none where it has none), made once as the station’s inside is built and
// never added to or taken from. It stands in the scene itself (not under the rooms), shown
// for as long as the dock hides the map (the lift, the rooms, the rise), so
// those three have one set of lights between them and a material is made
// once, behind the lift (dockScene.js waits for the lift to hide the map
// before it readies the build’s shaders, since the node renderer makes a
// shader for the lights the frame has: three’s LightsNode keys it by each
// light’s id and whether it casts). Each frame the pool is handed to the
// lamps nearest you (pickLamps), a light with no lamp at nought.
//
// Each lamp’s own look costs no light and is there whether or not the pool
// has a light on it, so a far case still stands in its pool of light: its
// fitting (a can on a stem from the roof), its lens or bulb past white for
// the bloom, its cone where the air would show it (the room’s haze), its
// pool on the floor, a strip’s line and its spill. Every lamp of a room is
// one geometry a kind: four draws a lit room, none for a room out of sight.
//
// A lamp that moves, pulses or answers a flag (a row’s path, pulse or flag: homeLights.js’s lampNow) is
// one of the rows the same pool is handed to, its place, colour and strength set for the station’s clock
// each frame (the scene’s `lit()`: its t and what it says, homeDress.js’s; its own clock where there is
// none). Its look, where it has one, is drawn apart from the still lamps’, a mesh a part that goes with it
// and brightens with its light (on low its cone and pool are left off: what moves there is the scene’s).
//
// The grade: the scene’s key, fill and ambient set for the room you are in,
// eased through a door (gradeAt), with the picture’s exposure, the walls’
// own strips and how much the cones show.
//
// Your shadow (POOL’s `shadow`: high and ultra): the roof’s key throws it,
// its shadow box drawn in round your lead (the ship’s own shadow’s map, as
// spaceLight.js made it: nothing new casts), and the nearest spot throws a
// second, the pool’s first spot’s, as dark as that spot is clear of the next
// (so it fades out and in between two lamps, never jumps). The rooms’ lit
// meshes take shadows only on those levels, told so before their shaders
// are made (adopt).
//
//   createHomeLamps(id, { tier, glow, plan?, things?, pool?, shadowSize? }) → {   (pool: { spots, points, shadow } in homeLights.js's POOL's place)
//     root      each lamp’s look, to stand under the rooms (insideScene.js’s root)
//     pool      the real lights, to stand in the scene; visible while the map is hidden
//     lamps, count: { spots, points, shadow }
//     adopt(rooms, lead?)   the rooms’ lit meshes take shadows, the walls’ strips found, your lead casts
//     update(dt, me, shows, said?) the pool handed out for where you stand (me: { x, z, room } | null), a
//                           room’s look drawn only while shows(room); said: the station’s scene’s `lit()`
//                           ({ t, …what its rows read }), for the lamps that move, pulse or answer a flag
//     grade(key, fill, ambient, me, worn?) the three lights set for where you stand; the key’s shadow round
//                           you; worn: the materials wearing the hangar’s reflections (dockScene.js’s), turned
//                           down to the room’s `reflections`
//     show(on)              the pool in the frame or out of it; out, the reflections given back as they were
//     exposure() → the picture’s exposure there
//     dispose() }

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shadowBounds } from '../../../lib/three/light/heroShadow';
import { homeInteriorOf, homeThingsOf } from './homePlan';
import { stationOf } from './home';
import { prefersReducedMotion } from '../../../lib/hooks';
import { gradeAt, gradeOf, isLive, lampNow, lampsOf, pickLamps, poolOf, sharesAt } from './homeLights';

const LOOK = Object.freeze({ lens: 6, bulb: 4.5, strip: 2.4, cone: 0.032, pool: 0.5, spill: 0.2, fitting: '#1a1c21' });
const SHADOW = Object.freeze({ size: 1024, round: 2.4 }); // the spot’s shadow map; metres round your lead the key’s is drawn in
const DOWN = new THREE.Vector3(0, -1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);

// a geometry’s every vertex one colour (linear, past 1 for the bloom), times `fade(vertex)` where given
function paint(g, rgb, fade = null) {
  const pos = g.attributes.position;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = fade ? fade(pos.getX(i), pos.getY(i), pos.getZ(i)) : 1;
    c[i * 3] = rgb[0] * k;
    c[i * 3 + 1] = rgb[1] * k;
    c[i * 3 + 2] = rgb[2] * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const scaled = (rgb, k) => [rgb[0] * k, rgb[1] * k, rgb[2] * k];
const bare = (g) => {
  // (merged with others of its kind: the same attributes on each)
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) out.deleteAttribute(name);
  return out;
};

// a soft round falloff, white in the middle to nothing at its edge (a pool of light on a floor)
function poolTexture() {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.min(1, Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2);
      const v = Math.round(255 * (1 - r) ** 2 * (1 - r * r * 0.4));
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createHomeLamps(id, { tier = 'high', glow = '#cfe8ff', plan = homeInteriorOf(id), things = null, pool: said = null, shadowSize = SHADOW.size } = {}) {
  // (a home station by its id; or a place with rows of its own, given whole with its plan and things: a ship's decks, ../aboard/)
  const station = typeof id === 'string' ? stationOf(id) : id;
  const lamps = lampsOf(station, plan, things ?? homeThingsOf(id, plan, station), glow);
  // (no more lights than its rows can use: a station with two spots has two, one with no lamps none, each for good)
  // (a place may say its own pool and shadow map for the level: a ship's decks, ../aboard/, which keep a shadow on every level)
  const most = said ?? poolOf(tier);
  const count = { spots: Math.min(most.spots, lamps.filter((l) => l.kind === 'spot').length), points: Math.min(most.points, lamps.filter((l) => l.kind !== 'spot').length), shadow: most.shadow };
  const heights = new Map(plan.rooms.map((r) => [r.id, r.h]));
  const own = [];
  const keep = (x) => (own.push(x), x);
  const root = new THREE.Group();
  root.name = 'home-lamps';
  const pool = new THREE.Group();
  pool.name = 'home-lamp-pool';
  pool.visible = false;

  // ── the real lights: a fixed pool ──
  const spots = Array.from({ length: count.spots }, (_, i) => {
    const l = new THREE.SpotLight('#ffffff', 0, 10, 0.4, 0.6, 2);
    l.name = `home-spot-${i}`;
    pool.add(l, l.target);
    return l;
  });
  const points = Array.from({ length: count.points }, (_, i) => {
    const l = new THREE.PointLight('#ffffff', 0, 6, 2);
    l.name = `home-point-${i}`;
    pool.add(l);
    return l;
  });
  // (your shadow from the nearest spot: the pool’s first, casting from the start so nothing is made again for it)
  const caster = count.shadow && spots.length ? spots[0] : null;
  if (caster) {
    caster.castShadow = true;
    caster.shadow.mapSize.set(shadowSize, shadowSize);
    caster.shadow.camera.near = 0.4;
    caster.shadow.camera.far = 20;
    caster.shadow.bias = -0.0006;
    caster.shadow.normalBias = 0.02;
    caster.shadow.radius = 3;
    caster.shadow.intensity = 0;
    // (its map drawn once now, whatever it throws: a receiver samples it from its first frame, and a depth map
    // never drawn is refused on WebGL 2, every lit mesh of the rooms with it, until a spot first throws your
    // shadow; found by lane Z, 2026-12-14)
    caster.shadow.needsUpdate = true;
  }

  // ── each lamp’s look, a room at a time ──
  const texture = keep(poolTexture());
  const metal = keep(new THREE.MeshStandardMaterial({ color: LOOK.fitting, roughness: 0.45, metalness: 0.7 }));
  const lit = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }));
  const air = keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  const floor = keep(new THREE.MeshBasicMaterial({ vertexColors: true, map: texture, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  const byRoom = new Map(); // room → { fittings, glows, cones, pools }: geometries to merge
  const of = (room) => {
    if (!byRoom.has(room)) byRoom.set(room, { fittings: [], glows: [], cones: [], pools: [] });
    return byRoom.get(room);
  };
  const live = new Map(); // a lamp that moves, pulses or answers a flag → its own look’s parts, painted white
  const low = tier === 'low';
  const q = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const at = new THREE.Vector3();
  const flat = (w, d, x, y, z, rgb, uv = null) => {
    const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z);
    if (uv) for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, ...uv(g.attributes.uv.getX(i), g.attributes.uv.getY(i)));
    return bare(paint(g, rgb));
  };
  for (const row of lamps) {
    const moves = isLive(row);
    // (a live lamp’s look painted white, its colour and brightness its materials’, set each frame; on low no
    // cone or pool of its own)
    const lamp = moves ? { ...row, colour: [1, 1, 1], ...(low ? { cone: 0, pool: 0 } : null) } : row;
    const set = moves ? { fittings: [], glows: [], cones: [], pools: [] } : of(lamp.room);
    if (moves) live.set(row, set);
    if (lamp.kind === 'spot') {
      at.set(...lamp.at);
      dir.set(lamp.to[0] - lamp.at[0], lamp.to[1] - lamp.at[1], lamp.to[2] - lamp.at[2]);
      const run = dir.length();
      dir.divideScalar(run);
      if (lamp.fitting) {
        // its can, looking where the spot looks, on a stem from the roof where the roof is near
        q.setFromUnitVectors(DOWN, dir);
        set.fittings.push(bare(new THREE.CylinderGeometry(0.075, 0.105, 0.3, 12).applyMatrix4(m4.compose(at, q, one))));
        const up = (heights.get(lamp.room) ?? 0) - lamp.at[1];
        if (up > 0.08 && up < 3) set.fittings.push(bare(new THREE.BoxGeometry(0.04, up, 0.04).translate(lamp.at[0], lamp.at[1] + up / 2, lamp.at[2])));
        // its lens, at the can’s mouth
        q.setFromUnitVectors(AHEAD, dir);
        set.glows.push(bare(paint(new THREE.CircleGeometry(0.085, 14).applyMatrix4(m4.compose(at.clone().addScaledVector(dir, 0.16), q, one)), scaled(lamp.colour, LOOK.lens))));
      }
      if (lamp.cone > 0) {
        // its cone in the air: brightest at the lens, gone by what it lights
        // (short of what it lights and narrower than the light itself, so its side never lies along a wall)
        const len = Math.min(lamp.reach, run * 0.86);
        const r = Math.tan(lamp.angle) * len * 0.7;
        const g = new THREE.ConeGeometry(1, 1, 24, 5, true).translate(0, -0.5, 0);
        paint(g, scaled(lamp.colour, LOOK.cone * lamp.cone), (_x, y) => (1 + y) ** 1.6);
        q.setFromUnitVectors(DOWN, dir);
        set.cones.push(bare(g.applyMatrix4(m4.compose(at, q, new THREE.Vector3(r, len, r)))));
      }
      if (lamp.pool > 0) {
        // its pool, on the floor under what it lights
        const r = Math.tan(lamp.angle) * run * 1.5;
        set.pools.push(flat(r * 2, r * 2, lamp.to[0], 0.035, lamp.to[2], scaled(lamp.colour, LOOK.pool * lamp.pool)));
      }
    } else if (lamp.kind === 'point') {
      if (lamp.glow > 0) set.glows.push(bare(paint(new THREE.IcosahedronGeometry(lamp.glow, 1).translate(...lamp.at), scaled(lamp.colour, LOOK.bulb))));
      if (lamp.pool > 0) {
        const r = Math.min(lamp.reach, Math.max(1.2, lamp.at[1] * 1.3));
        set.pools.push(flat(r * 2, r * 2, lamp.at[0], 0.035, lamp.at[2], scaled(lamp.colour, LOOK.pool * 0.7 * lamp.pool)));
      }
    } else {
      // a strip: its line, and its spill on the floor either side (the pool’s falloff across it)
      const [ax, az] = lamp.from;
      const [bx, bz] = lamp.to;
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(bx - ax, bz - az);
      const mid = [(ax + bx) / 2, (az + bz) / 2];
      const line = new THREE.BoxGeometry(lamp.w, 0.02, len).rotateY(yaw).translate(mid[0], lamp.y, mid[1]);
      set.glows.push(bare(paint(line, scaled(lamp.colour, LOOK.strip))));
      const spill = new THREE.PlaneGeometry(lamp.spill * 2, len).rotateX(-Math.PI / 2);
      for (let i = 0; i < spill.attributes.uv.count; i++) spill.attributes.uv.setY(i, 0.5);
      spill.rotateY(yaw).translate(mid[0], lamp.y + 0.006, mid[1]);
      set.pools.push(bare(paint(spill, scaled(lamp.colour, LOOK.spill))));
    }
  }
  const rooms = new Map(); // room → [mesh]
  const mesh = (room, list, material, name, order = 0) => {
    if (!list.length) return;
    const g = keep(mergeGeometries(list, false));
    for (const x of list) x.dispose();
    const m = new THREE.Mesh(g, material);
    m.name = `home-lamp-${name}-${room}`;
    m.renderOrder = order;
    m.matrixAutoUpdate = false;
    if (!rooms.has(room)) rooms.set(room, []);
    rooms.get(room).push(m);
    root.add(m);
  };
  for (const [room, set] of byRoom) {
    mesh(room, set.fittings, metal, 'fittings');
    mesh(room, set.glows, lit, 'glows');
    mesh(room, set.pools, floor, 'pools', 1);
    mesh(room, set.cones, air, 'cones', 4);
  }
  // a live lamp’s look: its fitting, lens and cone in a group that goes where it is, its pool where it looks,
  // each lit by a material of its own (none at all for a lamp whose look its scene draws)
  const moving = []; // [{ lamp, body, pool, glow, cone, floor }]
  for (const [lamp, set] of live) {
    const one = (list, material) => {
      if (!list.length) return null;
      const g = keep(mergeGeometries(list, false));
      for (const x of list) x.dispose();
      const m = new THREE.Mesh(g, material);
      m.frustumCulled = false;
      return m;
    };
    const mine = (m) => keep(m.clone());
    const mats = { glow: set.glows.length ? mine(lit) : null, cone: set.cones.length ? mine(air) : null, floor: set.pools.length ? mine(floor) : null };
    const parts = [one(set.fittings, metal), one(set.glows, mats.glow), one(set.cones, mats.cone)].filter(Boolean);
    const pool = one(set.pools, mats.floor);
    if (!parts.length && !pool) continue;
    const body = new THREE.Group();
    body.name = `home-lamp-live-${lamp.id}`;
    if (parts[2]) parts[2].renderOrder = 4;
    if (parts.length) body.add(...parts); // (a lamp whose look is a pool alone: add() with nothing logged an error)
    if (pool) (pool.renderOrder = 1), (pool.name = `home-lamp-live-pool-${lamp.id}`);
    for (const m of [body, pool].filter(Boolean)) {
      root.add(m);
      if (!rooms.has(lamp.room)) rooms.set(lamp.room, []);
      rooms.get(lamp.room).push(m);
    }
    moving.push({ lamp, body, pool, ...mats });
  }
  const calm = prefersReducedMotion();
  let clock = 0;

  // ── the grade, and what it turns up and down ──
  let now = gradeOf(station, 'bay', glow);
  const strips = []; // [{ material, base }]: the walls’ own strips and skirting (insideScene.js’s)
  const shone = new Map(); // material → its own envMapIntensity, while the room’s is on it
  const unshine = () => {
    for (const [m, was] of shone) m.envMapIntensity = was;
    shone.clear();
  };
  // a live lamp’s look where it is now, as bright as its light
  const lookNow = (here) => {
    let i = 0;
    for (const m of moving) {
      while (lamps[i] !== m.lamp) i++;
      const n = here[i];
      const was = m.lamp;
      const k = was.strength > 0 ? (n.shine ?? was.strength) / was.strength : 0;
      m.body.position.set(n.at[0] - was.at[0], n.at[1] - was.at[1], n.at[2] - was.at[2]);
      if (m.pool) {
        const [a, b] = was.kind === 'spot' ? [n.to, was.to] : [n.at, was.at];
        m.pool.position.set(a[0] - b[0], 0, a[2] - b[2]);
      }
      m.glow?.color.setRGB(n.colour[0] * k, n.colour[1] * k, n.colour[2] * k);
      m.floor?.color.setRGB(n.colour[0] * k, n.colour[1] * k, n.colour[2] * k);
      m.cone?.color.setRGB(n.colour[0] * k * now.hazeColour[0] * now.haze, n.colour[1] * k * now.hazeColour[1] * now.haze, n.colour[2] * k * now.hazeColour[2] * now.haze);
    }
  };
  const centre = new THREE.Vector3();
  const lp = new THREE.Vector3();
  const tp = new THREE.Vector3();

  return {
    root,
    pool,
    lamps,
    count,
    adopt(roots, lead = null) {
      for (const r of roots)
        r?.traverse?.((o) => {
          if (!o.isMesh) return;
          if ((o.name === 'inside-skirting' || o.name === 'inside-lamps') && !strips.some((s) => s.material === o.material)) strips.push({ material: o.material, base: o.material.color.clone() });
          if (count.shadow && o.material?.isMeshStandardMaterial && !o.material.transparent) o.receiveShadow = true;
        });
      if (count.shadow) lead?.traverse?.((o) => o.isMesh && !o.material?.transparent && (o.castShadow = true));
    },
    update(dt, me, shows = () => true, said = null) {
      for (const [room, list] of rooms) {
        const on = shows(room);
        for (const m of list) m.visible = on;
      }
      // (the lamps that move, pulse or answer a flag, as they are on the station’s clock)
      clock = Number.isFinite(said?.t) ? said.t : clock + (dt || 0);
      const here = live.size ? lamps.map((l) => (live.has(l) ? lampNow(l, clock, said ?? {}, calm) : l)) : lamps;
      if (live.size) lookNow(here);
      const got = me?.room ? pickLamps(here, count, me, sharesAt(plan, me)) : { spots: [], points: [], shadow: null };
      // (the spot that throws your shadow on the pool’s first, the one that casts)
      const order = got.spots.slice();
      if (caster && got.shadow) {
        const i = order.findIndex((s) => s.lamp === got.shadow.lamp);
        if (i > 0) order.unshift(...order.splice(i, 1));
      }
      for (let i = 0; i < spots.length; i++) {
        const l = spots[i];
        const s = order[i];
        if (!s) {
          l.intensity = 0;
          continue;
        }
        const { lamp, k } = s;
        l.position.set(...lamp.at);
        l.target.position.set(...lamp.to);
        l.target.updateMatrixWorld();
        l.color.setRGB(...lamp.colour);
        l.intensity = (lamp.shine ?? lamp.strength) * k;
        l.distance = lamp.reach;
        l.angle = lamp.angle;
        l.penumbra = lamp.soft;
      }
      if (caster) {
        caster.shadow.intensity = got.shadow && order[0]?.lamp === got.shadow.lamp ? got.shadow.k : 0;
        caster.shadow.camera.far = Math.max(2, caster.distance);
        // (its map drawn only while it throws something: three’s ShadowNode reads autoUpdate each frame)
        caster.shadow.autoUpdate = caster.shadow.intensity > 0;
      }
      for (let i = 0; i < points.length; i++) {
        const l = points[i];
        const s = got.points[i];
        if (!s) {
          l.intensity = 0;
          continue;
        }
        l.position.set(s.at.x, s.at.y, s.at.z);
        l.color.setRGB(...s.lamp.colour);
        l.intensity = (s.lamp.shine ?? s.lamp.strength) * s.k;
        l.distance = s.lamp.reach;
      }
    },
    show(on) {
      pool.visible = on;
      if (!on) unshine();
    },
    grade(key, fill, ambient, me = null, worn = null) {
      if (me?.room) now = gradeAt(station, plan, me, glow);
      key.color.setRGB(...now.keyColour);
      key.intensity = now.key;
      fill.color.setRGB(...now.fillColour);
      fill.intensity = now.fill;
      ambient.color.setRGB(...now.ambientColour);
      ambient.intensity = now.ambient;
      air.color.setRGB(now.hazeColour[0] * now.haze, now.hazeColour[1] * now.haze, now.hazeColour[2] * now.haze);
      for (const s of strips) s.material.color.copy(s.base).multiplyScalar(now.strips);
      if (worn)
        for (const m of worn.keys()) {
          if (!shone.has(m)) shone.set(m, m.envMapIntensity ?? 1);
          m.envMapIntensity = shone.get(m) * now.reflections;
        }
      // (the roof’s shadow of you: the key’s own shadow map, its box drawn in round your lead)
      if (count.shadow && key.castShadow && me) {
        const cam = key.shadow.camera;
        key.updateMatrixWorld();
        key.target.updateMatrixWorld();
        lp.setFromMatrixPosition(key.matrixWorld);
        tp.setFromMatrixPosition(key.target.matrixWorld);
        Object.assign(cam, shadowBounds(lp, tp, centre.set(me.x, (me.y ?? 0) + 1, me.z), SHADOW.round));
        cam.updateProjectionMatrix();
        key.shadow.normalBias = 0.02;
      }
    },
    exposure: () => now.exposure,
    now: () => now,
    dispose() {
      root.removeFromParent();
      pool.removeFromParent();
      unshine();
      for (const l of [...spots, ...points]) l.dispose?.();
      for (const s of strips) s.material.color.copy(s.base);
      for (const x of own) x.dispose?.();
    },
  };
}
