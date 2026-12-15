// The Projects station, staged: its rooms built (./world.js, ./dress.js,
// ./exhibits.js, ./exterior.js, ./interact.js), each a zone with its own
// cube, a pool of real lights handed to the room the eye is in, the floor’s
// mirror, and what a frame does to them. The owner’s reference station’s
// main.js, converted one for one, less its page: the renderer, the camera,
// the post chain and the HUD are whoever stages it (the site’s dock; the
// kit’s check, scripts/fixtures/station-classic.js).
//
//   ZONES: the rooms’ names in the order the eye is looked for in them
//   createStation({ renderer, scene, root, level, act, ship, step, now }) → Promise<{
//     ctx, zones, pool, planar, maps,
//     zoneAt(point) → the room a point stands in, or null
//     resize(width, height): the drawn size (the mirror’s is a share of it)
//     frame(dt, time, camera, { outside, moving, hull }) → { zone, exposure } (outside: an eye in no room is out in space; moving: a ship is flying in, so the sun’s shadow is drawn again;
//       hull: the ship flying in, an Object3D, whose box throws the cones it reaches, ./cones.js): the pool handed on, the rooms’ own
//       clocks, the shadows’ turn, the cones, the mirror drawn; the caller draws the picture after it
//     dispose() }>
//     scene: the three scene it is drawn in; root: what its things stand under (the scene, or a group turned
//       and moved in it: a point given to zoneAt is in the station’s own frame, `local(point)`)
//     level: lib/three/built/roomRules.js’s row (tex, deck, cube, mirror, sun, shadow, …)
//     act: { role(id), stop(id), fly(point, look) }: what a use asks of whoever holds the camera
//     ship(ctx) → Promise: stands the ship in the hangar (ctx.ship, ctx.noProbe, ctx.blocks) or nothing
//     step(share, words) → Promise: told as the build goes, awaited (a frame let through)

import * as THREE from 'three';
import { createLibrary } from '../../../../../lib/three/built/library';
import { createMaps } from '../../../../../lib/three/built/maps';
import { createMirror } from '../../../../../lib/three/built/mirror';
import { bakeRooms } from '../../../../../lib/three/built/probe';
import { DETAIL_U, PLANAR_U, createZone } from '../../../../../lib/three/built/room';
import { fontsReady, setAniso } from '../../../../../lib/three/built/signs';
import { lerp } from '../../../../../lib/three/built/kit';
import { BAYS, SUN, buildBay, buildDeck, buildHangar, buildPromenade, buildSky } from './world';
import { HANGAR } from './plan';
import { exDeck, exDevspace, exGPU, exGameBoy, exOpenSource } from './exhibits';
import { buildExterior } from './exterior';
import { dressBays, dressDeck, dressPromenade } from './dress';
import { buildHangarControls, buildMarkers } from './interact';
import { knock, stepCone } from './cones';

const CUT_M = 6; // metres the eye moves in a frame that is a cut, not a walk (frame())

export const ZONES = ['bayA', 'bayB', 'bayC', 'bayD', 'deck', 'hangar', 'prom'];

export async function createStation({ renderer, scene, root = scene, level, act = {}, ship = null, step = async () => {}, now = () => 0 }) {
  // (everything the station makes stands under `root`: the scene itself, or a group whoever stages it has
  // turned and moved; `ctx.turn` is that turn, for what follows the eye, the sky)
  root.updateWorldMatrix(true, false);
  const turn = new THREE.Matrix4().extractRotation(root.matrixWorld);
  const ctx = { floors: [], noAO: [], noProbe: [], blocks: [], hots: [], act, zones: {}, scene: root, turn };
  const pool = { spots: [], points: [], sun: null, k: 1, target: null, applied: null };
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  await fontsReady(); // (the signs are painted on canvases: in the page’s own faces, once it has them)
  await step(0.1, 'Rolling steel: generating surface textures');
  const maps = createMaps({ tex: level.tex, deck: level.deck, grain: 512, renderer, now });
  DETAIL_U.tDetail.value = maps.grain();
  // (the painted maps by their surfaces’ names, as the rooms ask for the few they use bare)
  ctx.T = new Proxy({}, { get: (_, name) => maps.of(name) });
  ctx.L = createLibrary(maps);

  await step(0.38, 'Assembling the hangar');
  const Z = ctx.zones;
  // (the hangar’s room is plan.js’s HANGAR: its cube is taken a third of the way up, over pad 01)
  Z.hangar = createZone('hangar', [HANGAR.x0, 0, HANGAR.z0], [HANGAR.x1, HANGAR.h, HANGAR.z1], [HANGAR.pads[0].x, HANGAR.h * 0.42, HANGAR.pads[0].z + 14], { exposure: 1.0 });
  Z.prom = createZone('prom', [23, 0, 8], [74, 5, 16], [48, 2.6, 12], { exposure: 1.0 });
  for (const k of Object.keys(BAYS)) {
    const B = BAYS[k];
    const z0 = B.front ? -6 : 16.6;
    const z1 = B.front ? 7.4 : 30;
    Z[k] = createZone(k, [B.cx - 8, 0, z0], [B.cx + 8, 6.5, z1], [B.cx, 3.2, (z0 + z1) / 2 + (B.front ? 2 : -2)], { exposure: B.front ? 1.0 : 1.12 });
  }
  Z.deck = createZone('deck', [74, 0, -2], [100, 8, 26], [87, 4, 12], { exposure: 1.1 });
  Z.ext = createZone('ext', [-600, -600, -600], [600, 600, 600], [0, 70, -110], { exposure: 0.8, envIntensity: 2.4 });
  Z.ext.contains = () => false;
  for (const z of Object.values(Z)) {
    root.add(z.group);
    z.place(root.matrixWorld);
  }
  Z.bayB.sunDyn = true;
  Z.deck.sunDyn = true;
  buildSky(ctx);
  buildHangar(ctx);
  await step(0.42, 'Building the promenade and bays');
  buildPromenade(ctx);
  for (const k of Object.keys(BAYS)) buildBay(ctx, k);
  buildDeck(ctx);
  await step(0.44, 'Cladding the hull');
  buildExterior(ctx);
  dressPromenade(ctx);
  dressBays(ctx);
  dressDeck(ctx);
  await step(0.5, 'Installing exhibits');
  exGameBoy(ctx);
  exOpenSource(ctx);
  await step(0.52, 'Installing exhibits');
  exGPU(ctx);
  exDevspace(ctx);
  await step(0.54, 'Installing exhibits');
  exDeck(ctx);

  await step(0.58, 'Towing the ship onto pad 01');
  if (ship) await ship(ctx).catch(() => {});
  buildHangarControls(ctx);
  buildMarkers(ctx);
  Z.ext.rig = { spots: [Z.hangar.rig.spots[0], Z.bayA.rig.spots[0], Z.bayB.rig.spots[0], Z.deck.rig.spots[0]], points: [Z.deck.rig.points[1], Z.bayA.rig.points[1], Z.bayB.rig.points[1], Z.deck.rig.points[2]] };

  await step(0.66, 'Rigging lights');
  for (const z of Object.values(Z)) z.localize();

  // ── the lights: the sun through the door and the windows, and the pool ──
  const sun = new THREE.DirectionalLight(0xfff3e4, 11);
  pool.sun = sun;
  {
    const c = new THREE.Vector3(39, 8, -3);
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
    const inv = cam.matrixWorld.clone().invert();
    const b = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const x of [HANGAR.x0 - 36, 103]) for (const y of [-8, HANGAR.h + 19]) for (const z of [-40, HANGAR.z1 + 3]) b.expandByPoint(v.set(x, y, z).applyMatrix4(inv));
    cam.left = b.min.x;
    cam.right = b.max.x;
    cam.bottom = b.min.y;
    cam.top = b.max.y;
    cam.near = Math.max(1, -b.max.z - 5);
    cam.far = -b.min.z + 5;
    cam.updateProjectionMatrix();
  }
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
  const applyRig = (z) => {
    pool.spots.forEach((s, i) => {
      const r = z.rig.spots[i];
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
      const r = z.rig.points[i];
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
      applyRig(z);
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
  applyRig(Z.hangar);
  pool.applied = pool.target = Z.hangar;
  pool.k = 1;

  const zoneAt = (p) => {
    for (const k of ZONES) if (Z[k].contains(p)) return Z[k];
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
  const room = { x0: HANGAR.x0, x1: HANGAR.x1, z0: HANGAR.z0, z1: HANGAR.z1 };
  const cones = (dt, hull) => {
    if (!ctx.cones?.length) return;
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
    root,
    // a point of the world, in the station’s own frame
    local: (p) => root.worldToLocal(p.clone()),
    resize(width, height) {
      planar.setSize(width, height);
      if (ctx.dust) ctx.dust.material.uniforms.uPx.value = height / 900;
    },
    frame(dt, time, camera, { outside = false, moving = false, hull = null } = {}) {
      frames += 1;
      cones(dt, hull);
      // (the eye, in the station’s own frame)
      const cp = root.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
      const z = zoneAt(cp) || (outside ? Z.ext : pool.applied === Z.ext ? Z.hangar : pool.applied);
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
      } else setPoolK(Math.min(1, pool.k + dt / 0.55));
      exposure = lerp(exposure, pool.applied.exposure, Math.min(1, dt * 1.6));
      const out = pool.applied === Z.ext;
      for (const zn of Object.values(Z)) {
        const far = out && (zn.name === 'bayA' || zn.name === 'bayB' || zn.name === 'deck' || zn.name === 'hangar');
        zn.slow = far && zn.name !== 'hangar' ? 4 : 1;
        if (zn === pool.applied || far || zn.contains(cp, 13)) for (const f of zn.tick) f(time, dt);
      }
      ctx.skyU.uTime.value = time;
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
