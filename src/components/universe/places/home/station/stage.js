// A station of the owner’s, staged: his runner’s main.js, less its page,
// taking a station module (his stations/<id>.js, the contract his
// home/README.md gives) where it once had Projects’ rooms written in. The
// module says its rooms as zones and builds them; this makes the kit’s maps
// and library at the level’s sizes, takes each room’s cube twice, sets the
// sun and the pool of four spots and four points, and does what a frame does
// to them for every station alike. The renderer, the camera, the post chain
// and the HUD are whoever stages it (the site’s dock; the kit’s check,
// scripts/fixtures/station-classic.js).
//
//   createStation({ renderer, scene, root, camera, level, module, act, ship, load, models, stations, step, now, lightmaps }) → Promise<{
//     ctx, zones, pool, planar, maps,
//     zoneAt(point) → the room a point stands in, or null
//     walkable(x, z, feet), floorY(x, z, feet): the station’s own frame (./walk.js; the module’s floorY)
//     resize(width, height): the drawn size (the mirror’s is a share of it)
//     frame(dt, time, camera, { outside, moving, hull }) → { zone, exposure } (outside: an eye in no room is out in space; moving: a ship is flying in, so the sun’s shadow is drawn again;
//       hull: the ship flying in, an Object3D, whose box throws the cones it reaches, ./cones.js): the pool handed on, the rooms’ own
//       clocks, the shadows’ turn, the cones, the mirror drawn; the caller draws the picture after it
//     dispose() }>
//     scene: the three scene it is drawn in; root: what its things stand under (the scene, or a group turned
//       and moved in it: a point given to zoneAt is in the station’s own frame, `local(point)`)
//     level: lib/three/built/roomRules.js’s row (tex, deck, cube, mirror, sun, shadow, …)
//     module: his station module’s contract, what of it the dock needs: { id, hub, zoneOrder, farZones,
//       sun: { center, bounds: [[x0, x1], [y0, y1], [z0, z1]], outside?: the same, the box while the eye is out in
//       space, round the hull }, zones(createZone) → { [name]: zone } (its `ext` the
//       space outside; a zone may give rigAt(eye) → one of its rigs, chosen by where the eye is), build(ctx, step) →
//       Promise, cones?: the box the cones it stands tumble in, walkMask?(x, z) → false where a room is cut away (a round
//       wall, a well), floorY?(x, z, feet) → the floor there, for decks and stairs, scans?: { [zone]: names }, the
//       scanned surfaces each room wears (lib/three/built/scanned.js), fetched from the bucket (VITE_ASSET_BASE; a check's
//       VITE_SCAN_BASE points the scans alone at it) at
//       the level’s size for the room the eye is in and its neighbours, so a room’s are in before its door is seen,
//       and freed once well away (scanned.js’s wantScans; the hub’s as the station is built, in the run in, and
//       kept); until a set comes its surface is the painted one it stands for }
//     camera: the camera, for a build that aims something at it (his ctx.camera); stations: the six, for the
//       departures board ([{ id, name, what, accent, built }])
//     act: { role(id), stop(id), fly(point, look), card(info), stations(info), toast(words) }: what a use asks of
//       whoever holds the camera and the page
//     ship(ctx) → Promise: stands the ship in the hangar (ctx.ship, ctx.noProbe, ctx.blocks) or nothing
//     load(url) → Promise<gltf>, models: { [name]: url }: the station’s own models, fetched by name (ctx.loadModel)
//     step(share, words) → Promise: told as the build goes, awaited (a frame let through)
//     lightmaps(id) → Promise<a bake | null>: the station’s light baked ahead (lib/three/built/bakeLoad.js’s loadBake unless
//       given; ctx.baked says how many meshes took a lightmap, lib/three/built/lightmap.js)

import * as THREE from 'three';
import { createLibrary } from '../../../../../lib/three/built/library';
import { createMaps } from '../../../../../lib/three/built/maps';
import { createMirror } from '../../../../../lib/three/built/mirror';
import { bakeRooms } from '../../../../../lib/three/built/probe';
import { applyLightmaps } from '../../../../../lib/three/built/lightmap';
import { loadBake } from '../../../../../lib/three/built/bakeLoad';
import { DETAIL_U, PLANAR_U, createZone } from '../../../../../lib/three/built/room';
import { fontsReady, setAniso } from '../../../../../lib/three/built/signs';
import { lerp } from '../../../../../lib/three/built/kit';
import { LEVELS } from '../../../../../lib/three/built/roomRules';
import { decodeScan } from '../../../../../lib/three/built/scanDecode';
import { wantScans } from '../../../../../lib/three/built/scanned';
import { SUN } from './worldSky';
import { knock, stepCone } from './cones';
import { walkable } from './walk';

const CUT_M = 6; // metres the eye moves in a frame that is a cut, not a walk (frame())

export async function createStation({ renderer, scene, root = scene, camera = null, level, module, act = {}, ship = null, load = null, models = {}, stations = [], step = async () => {}, now = () => 0, lightmaps = null }) {
  // (everything the station makes stands under `root`: the scene itself, or a group whoever stages it has
  // turned and moved; `ctx.turn` is that turn, for what follows the eye, the sky)
  root.updateWorldMatrix(true, false);
  const turn = new THREE.Matrix4().extractRotation(root.matrixWorld);
  const ctx = { floors: [], noAO: [], noProbe: [], blocks: [], hots: [], walk: [], act, zones: {}, scene: root, camera, turn, station: module, stations, px: 1 };
  const pool = { spots: [], points: [], sun: null, k: 1, target: null, applied: null };
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  await fontsReady(); // (the signs are painted on canvases: in the page’s own faces, once it has them)
  await step(0.1, 'Rolling steel: generating surface textures');
  // (a check's switch: `tp-scans` "off" in the page's storage builds the station with the painted surfaces alone, the
  // picture before the scans, from the same build)
  let scansOff = false;
  try {
    scansOff = globalThis.localStorage?.getItem('tp-scans') === 'off';
  } catch {
    scansOff = false;
  }
  const scanning = Boolean(module.scans) && !scansOff;
  const scanLevel = Object.keys(LEVELS).find((k) => LEVELS[k] === level) ?? 'high';
  const maps = createMaps({ tex: level.tex, deck: level.deck, grain: 512, renderer, now, scanLevel, scanBase: import.meta.env?.VITE_SCAN_BASE || import.meta.env?.VITE_ASSET_BASE || '', decode: scanning ? decodeScan : null });
  // (the hub's sets come while the station is built and the ship runs in)
  if (scanning) maps.want(module.scans[module.hub] ?? []);
  DETAIL_U.tDetail.value = maps.grain();
  // (the painted maps by their surfaces’ names, as the rooms ask for the few they use bare)
  ctx.T = new Proxy({}, { get: (_, name) => maps.of(name) });
  ctx.L = createLibrary(maps);

  const Z = ctx.zones;
  Object.assign(Z, module.zones(createZone));
  for (const z of Object.values(Z)) {
    root.add(z.group);
    z.place(root.matrixWorld);
  }
  // (his runner’s loadShip and loadModel: the ship is whoever stages the station’s; a model of the station’s own is
  // fetched by its name, stood on the floor at `pos` and scaled to `size` its longest side or `h` its height)
  if (ship) ctx.loadShip = () => ship(ctx);
  ctx.loadModel = async (name, o = {}) => {
    const url = models[name];
    if (!url || !load) throw new Error(`no model called ${name}`);
    const gltf = await load(url);
    const m = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(m);
    const sz = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const s = o.h ? o.h / sz.y : (o.size || 1) / Math.max(sz.x, sz.y, sz.z);
    const holder = new THREE.Group();
    const P = o.pos || [0, 0, 0];
    m.position.set(-c.x, -box.min.y, -c.z);
    holder.add(m);
    holder.scale.setScalar(s);
    holder.position.set(P[0], P[1], P[2]);
    holder.rotation.y = o.ry || 0;
    m.traverse((q) => {
      if (!q.isMesh) return;
      q.castShadow = q.receiveShadow = true;
      q.material = q.material.clone();
      q.material.side = THREE.FrontSide;
      q.material.userData.envI = o.envI ?? 1.1;
    });
    (o.parent || Z[o.zone || module.hub].group).add(holder);
    return holder;
  };
  await module.build(ctx, step);

  await step(0.66, 'Rigging lights');
  for (const z of Object.values(Z)) z.localize();
  // (the light that does not move, baked ahead where the station has a bake: put on before the cubes are taken, so
  // what they mirror is lit by it too)
  const bake = await (lightmaps ?? loadBake)(module.id).catch(() => null);
  ctx.baked = bake ? applyLightmaps(Z, bake) : 0;

  // ── the lights: the sun through the door and the windows, and the pool ──
  const sun = new THREE.DirectionalLight(0xfff3e4, 11);
  pool.sun = sun;
  {
    const c = new THREE.Vector3(...module.sun.center);
    sun.position.copy(c).addScaledVector(SUN, 160);
    sun.target.position.copy(c);
    root.add(sun, sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(level.sun, level.sun);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.07;
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    const cam = sun.shadow.camera;
    cam.position.copy(sun.position);
    cam.lookAt(c);
    cam.updateMatrixWorld();
  }
  // (the sun’s shadow box: what it reaches inside, or, out in space, the hull round it where the module says how far
  // that is: a shadow’s texel is the box’s width over the map’s)
  let sunBox = null;
  const fitSun = (bounds) => {
    if (bounds === sunBox) return;
    sunBox = bounds;
    const cam = sun.shadow.camera;
    const [BX, BY, BZ] = bounds;
    const inv = cam.matrixWorld.clone().invert();
    const b = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const x of BX) for (const y of BY) for (const z of BZ) b.expandByPoint(v.set(x, y, z).applyMatrix4(inv));
    cam.left = b.min.x;
    cam.right = b.max.x;
    cam.bottom = b.min.y;
    cam.top = b.max.y;
    cam.near = Math.max(1, -b.max.z - 5);
    cam.far = -b.min.z + 5;
    cam.updateProjectionMatrix();
    sun.shadow.needsUpdate = true;
  };
  fitSun(module.sun.bounds);
  for (let i = 0; i < 4; i++) {
    const s = new THREE.SpotLight(0xffffff, 0, 30, 0.8, 0.6, 2);
    s.castShadow = true;
    s.shadow.mapSize.set(level.shadow, level.shadow);
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.03;
    s.shadow.camera.near = 0.6;
    s.shadow.autoUpdate = false;
    root.add(s, s.target);
    pool.spots.push(s);
    const p = new THREE.PointLight(0xffffff, 0, 12, 2);
    root.add(p);
    pool.points.push(p);
  }
  const setPoolK = (k) => {
    pool.k = k;
    const d = k * (pool.applied?.dim ?? 1);
    for (const s of pool.spots) s.intensity = s.userData.i * d;
    for (const p of pool.points) p.intensity = p.userData.i * d;
  };
  // (a room’s rig, or the one its rigAt(eye) chooses where the eye is: his Zone.rigAt, a room that lights what you
  // stand by; the cubes are taken under the room’s own)
  const at = new THREE.Vector3();
  // (the eye in the station’s own frame, as frame() last saw it: his ctx.camera, for what a room redraws only near it)
  ctx.eye = at;
  const rigOf = (z) => (z.rigAt ? z.rigAt(at) : z.rig);
  const applyRig = (z, rig = rigOf(z)) => {
    pool.rig = rig;
    pool.spots.forEach((s, i) => {
      const r = rig.spots[i];
      s.userData.i = r ? r.i : 0;
      if (r) {
        s.position.set(...r.p);
        s.target.position.set(...r.t);
        s.color.set(r.c);
        s.angle = r.a;
        s.penumbra = r.pen;
        s.distance = r.d;
        s.shadow.camera.far = r.d;
        s.shadow.camera.updateProjectionMatrix();
        s.target.updateMatrixWorld();
      }
      s.shadow.needsUpdate = true;
    });
    pool.points.forEach((p, i) => {
      const r = rig.points[i];
      p.userData.i = r ? r.i : 0;
      if (r) {
        p.position.set(...r.p);
        p.color.set(r.c);
        p.distance = r.d;
      }
    });
    setPoolK(pool.k);
  };

  const planar = createMirror({ scale: level.mirror, every: level.mirrorEvery });
  planar.hide = ctx.floors;

  // ── the rooms’ cubes: each from its own point with its own lamps on, twice over (one bounce) ──
  // (the station alone in the picture while a cube is taken: where it is staged in a scene that holds other
  // things, they and their lights are out of it, and whatever holds the station is shown)
  const alone = () => {
    if (root === scene) return () => {};
    const was = [];
    for (let o = root; o.parent; o = o.parent) {
      was.push([o, o.visible]);
      o.visible = true;
      for (const other of o.parent.children) if (other !== o) (was.push([other, other.visible]), (other.visible = false));
    }
    return () => {
      for (const [o, v] of was) o.visible = v;
    };
  };
  const zs = Object.values(Z);
  let taken = 0;
  await bakeRooms(renderer, scene, zs, {
    size: level.cube,
    far: 3000,
    hide: ctx.noProbe,
    light(z, pass) {
      pool.k = 1;
      applyRig(z, z.rig);
      pool.sun.shadow.needsUpdate = pass === 0 && z === zs[0];
      const back = alone();
      // (the hull’s cube is the sky alone)
      if (z.name === 'ext') for (const o of zs) o.group.visible = false;
      return () => {
        if (z.name === 'ext') for (const o of zs) o.group.visible = true;
        back();
      };
    },
    step: () => step(0.68 + (++taken / (zs.length * 2)) * 0.24, 'Baking reflection probes'),
  });
  pool.sun.shadow.needsUpdate = true;
  const HUB = Z[module.hub];
  applyRig(HUB);
  pool.applied = pool.target = HUB;
  pool.k = 1;

  // (the rooms that wear scanned sets, their boxes in the station's own frame: wantScans's)
  const scanRooms = Object.entries(module.scans ?? {})
    .filter(([k]) => Z[k])
    .map(([k, scans]) => ({ min: Z[k].min.toArray(), max: Z[k].max.toArray(), scans, keep: k === module.hub }));
  const zoneAt = (p) => {
    for (const k of module.zoneOrder) if (Z[k].contains(p)) return Z[k];
    return null;
  };
  let exposure = 1;
  let frames = 0;
  const eye = new THREE.Vector3();
  const lastEye = new THREE.Vector3();
  let seen = false;
  // the cones round pad 01 against the hull flying in: its box and its way, in the station’s frame
  const hullBox = new THREE.Box3();
  const was = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const vel = [0, 0, 0];
  let tracking = false;
  const toLocal = new THREE.Matrix4();
  const room = module.cones;
  const cones = (dt, hull) => {
    if (!ctx.cones?.length || !room) return;
    if (hull && dt > 0) {
      toLocal.copy(root.matrixWorld).invert();
      hullBox.setFromObject(hull).applyMatrix4(toLocal);
      hullBox.getCenter(mid);
      if (tracking) mid.clone().sub(was).divideScalar(dt).toArray(vel);
      was.copy(mid);
      tracking = true;
      const box = { min: hullBox.min.toArray(), max: hullBox.max.toArray() };
      for (const c of ctx.cones) knock(c, box, vel);
    } else tracking = false;
    for (const c of ctx.cones) {
      if (!c.moving) continue;
      stepCone(c, dt, room);
      // (it turns about its middle: lying, that middle is its radius off the deck)
      const lean = Math.abs(Math.sin(c.tilt));
      c.group.position.set(c.x, c.y + 0.28 - lean * 0.08, c.z);
      c.group.rotation.set(c.tilt, c.yaw, 0, 'YXZ');
    }
  };
  return {
    ctx,
    zones: Z,
    pool,
    planar,
    maps,
    zoneAt,
    applyRig,
    // whether a walker may stand at (x, z) with its feet at `feet`, the station’s own frame (./walk.js: his walkable(),
    // his station’s walkMask, its blocks on their own floors), and the floor there (his station’s floorY, else 0)
    walkable: (x, z, feet = 0) => walkable(x, z, feet, { walk: ctx.walk, blocks: ctx.blocks, walkMask: module.walkMask }),
    floorY: (x, z, feet = 0) => module.floorY?.(x, z, feet) ?? 0,
    root,
    // a point of the world, in the station’s own frame
    local: (p) => root.worldToLocal(p.clone()),
    resize(width, height) {
      planar.setSize(width, height);
      ctx.px = height / 900;
      if (ctx.dust) ctx.dust.material.uniforms.uPx.value = height / 900;
    },
    frame(dt, time, camera, { outside = false, moving = false, hull = null } = {}) {
      frames += 1;
      cones(dt, hull);
      // (the eye, in the station’s own frame)
      const cp = root.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      at.copy(cp);
      if (scanning && frames % 20 === 1) {
        const r = wantScans(scanRooms, cp.toArray(), maps.held());
        if (r.fetch.length) maps.want(r.fetch);
        if (r.release.length) maps.release(r.release);
      }
      const z = zoneAt(cp) || (outside ? Z.ext : pool.applied === Z.ext ? HUB : pool.applied);
      if (z !== pool.target) pool.target = z;
      // (a cut, the eye further in a frame than anyone walks: the room it lands in is lit at once, where a walk
      // through a door fades the lamps down and up; the landing’s cameras handing on to whoever steps out)
      const cut = seen && cp.distanceTo(lastEye) > CUT_M;
      seen = true;
      lastEye.copy(cp);
      if (cut && pool.target !== pool.applied) {
        pool.applied = pool.target;
        applyRig(pool.applied);
        setPoolK(1);
      } else if (pool.target !== pool.applied) {
        setPoolK(Math.max(0, pool.k - dt / 0.28));
        if (pool.k <= 0) {
          pool.applied = pool.target;
          applyRig(pool.applied);
        }
      } else if (pool.applied.rigAt && rigOf(pool.applied) !== pool.rig) {
        // (the same room, another of its rigs: down and up again, a little quicker than through a door)
        setPoolK(Math.max(0, pool.k - dt / 0.22));
        if (pool.k <= 0) applyRig(pool.applied);
      } else setPoolK(Math.min(1, pool.k + dt / 0.55));
      exposure = lerp(exposure, pool.applied.exposure, Math.min(1, dt * 1.6));
      const out = pool.applied === Z.ext;
      fitSun(out ? (module.sun.outside ?? module.sun.bounds) : module.sun.bounds);
      for (const zn of Object.values(Z)) {
        const far = out && module.farZones.includes(zn.name);
        zn.slow = far && zn !== HUB ? 4 : 1;
        if (zn === pool.applied || far || zn.contains(cp, 13)) for (const f of zn.tick) f(time, dt);
      }
      if (ctx.skyU) ctx.skyU.uTime.value = time;
      // (the lamps’ shadows every frame, or every few on a lighter level; the sun’s when something sunlit moves)
      if (frames % level.shadowEvery === 0) for (const s of pool.spots) if (s.intensity > 0) s.shadow.needsUpdate = true;
      if (((pool.applied.sunDyn || moving) && (level.sun >= 4096 || frames % 2 === 0)) || frames % 240 === 0) pool.sun.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      PLANAR_U.uPlanarStrength.value = 1;
      planar.render(renderer, scene, camera);
      return { zone: pool.applied, exposure };
    },
    dispose() {
      planar.dispose();
      maps.dispose();
      ctx.L.dispose();
      for (const z of zs) z.cube?.dispose();
    },
  };
}
