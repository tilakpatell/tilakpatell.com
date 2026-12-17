// Generated stations drawn. A station whose model has a plan (stationPlans.js)
// is built in code from the hull kit (lib/three/hull, stationParts.js): its
// plating tiled PBR at the level's size, its windows, strips and running
// lights true emitters, its hangar a room lit by its own strips, and it is
// the same station on every level, with fewer segments and smaller maps lower
// down and a far cut by distance. One instanced mesh a material of a cut, for
// every station of that model in view ([the decision](docs/decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md)).
// Every one of the twenty has its plan; a station with no kind is the
// stand-in built of a hub and a ring. A station is drawn only while the
// camera is inside its system's reach (scenePlaces.js says which, and how
// grown in).
//
// createStationLook(group, { prepare, tier, level, renderer, meshes, workers, clock, still }) → { update(rows), nearest(out), dispose() }
//   rows: [{ at: [x, y, z] (the map's frame), size, grow (0…1), kind, dist }],
//   the first MAX drawn, each at its at: a planned model at its plan's metres
//   (MAP_METRE a metre) × grow, whatever its size; the stand-in scaled by size ×
//   grow (its ring's span); kind is stationKindOf's ({ model, yaw, tilt, tint };
//   without one, the stand-in), dist the camera's distance from it (the near
//   cut within NEAR of its longest sides, the far cut beyond, either one in its
//   place till the other's in). tier: lib/
//   device's, the level where none is given; level: lib/detail's ('low' …
//   'ultra'), a station's detail and map size. prepare(mesh) is called once a mesh: the stand-in's
//   two on the first update (the scene's shader warm-up, which scene.js
//   declares after it makes the places), a cut's as it comes in, which is
//   drawn only once what prepare returns has settled (the scene's: its
//   pictures sent a slice a frame, then its shaders made). A planned station
//   is never drawn as the stand-in: it is not drawn till its cut is whole,
//   then eased in over EASE seconds. A cut neither drawn nor asked for in
//   LINGER seconds of clock() is let go: its meshes; the kit's maps are shared
//   by every station and kept.
//   meshes: a test's stand-in for stationMeshes; workers: the runtime's pool, where a plan is built off the
//   page's thread (station.worker.js); still: no blinking (less motion)
// A station's running lights blink together, BLINK seconds on in every
// BLINK_EVERY. Its bay is lit inside, by its own strips.

import * as THREE from 'three';
import { glowMat, parts } from '../kit';
import { PALETTE } from '../palette';
import { hot } from '../../../lib/three/canvasTexture';
import { MAP_METRE } from '../../../data/hulls';
import { stationMeshes } from './stationMeshes';
import { buildStation, lengthOf, planned } from './stationPlans';
export const MAX = 8;
export const NEAR = 18; // (its longest sides: the near cut's reach, as it was at 30 sizes of SPAN 1.7)
export const LINGER = 30;
export const EASE = 0.5;
export const BLINK = 0.22;
export const BLINK_EVERY = 1.7;
const HALF_DIAGONAL = Math.sqrt(3) / 2; // (a plan's box's corner from its middle, at most, in its longest sides)
const WORKER = 'station';

// (a station of size 1: its ring's outer edge at about 1, the scale its row's size gives it)
function hullGeometry() {
  const spoke = (a) => [new THREE.BoxGeometry(0.06, 0.06, 0.62), [Math.sin(a) * 0.38, 0, Math.cos(a) * 0.38], [0, a, 0]];
  return parts([
    [new THREE.CylinderGeometry(0.16, 0.16, 0.5, 16), [0, 0, 0]],
    [new THREE.SphereGeometry(0.2, 16, 8), [0, 0.28, 0]],
    [new THREE.TorusGeometry(0.78, 0.07, 8, 48), [0, 0, 0], [Math.PI / 2, 0, 0]],
    spoke(0),
    spoke(Math.PI / 2),
    spoke(Math.PI),
    spoke((3 * Math.PI) / 2),
    // (the docking arm, out along the pole, and its cradle)
    [new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), [0, -0.5, 0]],
    [new THREE.BoxGeometry(0.3, 0.05, 0.3), [0, -0.76, 0]],
  ]);
}
function lightGeometry() {
  const lamp = (a) => [new THREE.BoxGeometry(0.05, 0.05, 0.05), [Math.sin(a) * 0.86, 0, Math.cos(a) * 0.86]];
  return parts([...Array.from({ length: 12 }, (_, i) => lamp((i / 12) * Math.PI * 2)), [new THREE.BoxGeometry(0.34, 0.02, 0.02), [0, -0.79, 0]]]);
}

export function createStationLook(group, { prepare = () => {}, tier = null, level = tier ?? 'high', renderer = null, meshes: meshesOf = stationMeshes, workers = null, clock = () => performance.now() / 1000, still = false } = {}) {
  const hullMat = new THREE.MeshStandardMaterial({ color: PALETTE.bone.hex, roughness: 0.6, metalness: 0.4, emissive: new THREE.Color(PALETTE.grey.hex).multiplyScalar(0.08) });
  const lightMat = glowMat(hot(PALETTE.sun.hex, 2.2));
  const meshes = [new THREE.InstancedMesh(hullGeometry(), hullMat, MAX), new THREE.InstancedMesh(lightGeometry(), lightMat, MAX)];
  const hide = (m) => {
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false; // (the instances are spread over a system: the mesh's own bounds say nothing)
    group.add(m);
  };
  for (const m of meshes) hide(m);

  // the cuts, a key each (a model's name, and ':far' for its far cut): { meshes } once it's in and readied
  // (null till then, and for good if it never comes), seen: when it was last drawn or asked for, left: let
  // go, since: when it came in (eased in from then)
  const cuts = new Map();
  let gone = false;
  let now = clock();
  const free = (m) => {
    group.remove(m);
    m.geometry.dispose();
    m.material.dispose();
    m.dispose();
  };
  const ready = (cut, made, extra = {}) =>
    Promise.all(made.map((m) => Promise.resolve(prepare(m)).catch(() => {}))).then(() => {
      if (gone || cut.left) for (const m of made) free(m);
      else Object.assign(cut, { meshes: made, since: now, ...extra });
    });
  const cutOf = (key, make) => {
    let c = cuts.get(key);
    if (c) return c;
    const cut = { meshes: null, n: 0, seen: now, left: false, since: 0, blink: null, eased: false };
    cuts.set(key, cut);
    make(cut);
    return cut;
  };
  // (a plan is built off the page's thread where the runtime has workers, and here where it has none or one fails)
  if (workers?.define) workers.define(WORKER, () => new Worker(new URL('./station.worker.js', import.meta.url), { type: 'module' }), { size: 1 });
  const build = workers?.request
    ? (model, o) =>
        Promise.resolve(workers.request(WORKER, { key: `${model}:${o.detail}`, model, detail: o.detail }))
          .then((r) => r?.built ?? buildStation(model, o))
          .catch(() => buildStation(model, o))
    : undefined;
  // a planned model's cut: built from the kit, a mesh a material
  const kitCut = (model, far) =>
    cutOf(`${model}${far ? ':far' : ''}`, (cut) => {
      Promise.resolve()
        .then(() => meshesOf(model, { level, far, max: MAX, renderer, ...(build ? { build } : {}) }))
        .catch(() => null)
        .then((built) => {
          if (!built || gone || cut.left) return built?.dispose();
          for (const m of built.meshes) hide(m);
          return ready(cut, built.meshes, { blink: built.blink, eased: true });
        });
    });
  // (a cut let go: its meshes; asked for again, it is made again)
  const letGo = (key, c) => {
    c.left = true;
    cuts.delete(key);
    for (const m of c.meshes ?? []) free(m);
  };
  // the cut a station's drawn with this frame, or null: the one its distance wants, else the other if
  // that's in; asking for a cut makes it, the other's only looked at
  const cutFor = (r) => {
    const near = !(r.dist > NEAR * lengthOf(r.kind.model) * MAP_METRE);
    const [nearKey, farKey] = [r.kind.model, `${r.kind.model}:far`];
    const want = kitCut(r.kind.model, !near);
    want.seen = now;
    if (want.meshes) return want;
    const other = cuts.get(near ? farKey : nearKey);
    return other?.meshes ? other : null;
  };

  let warmed = false;
  let near = null;
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const still0 = new THREE.Quaternion();
  const turn = new THREE.Euler();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();
  return {
    update(rows) {
      if (!warmed) {
        warmed = true;
        for (const m of meshes) prepare(m);
      }
      now = clock();
      for (const c of cuts.values()) c.n = 0;
      let built = 0;
      near = null;
      const n = Math.min(MAX, rows.length);
      for (let i = 0; i < n; i++) {
        const r = rows[i];
        const k = Math.max(1e-6, r.size * r.grow);
        pos.set(r.at[0], r.at[1], r.at[2]);
        const kit = r.kind ? planned(r.kind.model) : false;
        const cut = kit ? cutFor(r) : null;
        if (cut) {
          // (a planned station's cut eases in as it comes, so it never appears whole in one frame)
          const ease = cut.eased ? Math.min(1, (now - cut.since) / EASE) : 1;
          q.setFromEuler(turn.set(r.kind.tilt[0], r.kind.yaw, r.kind.tilt[1]));
          mat.compose(pos, q, scale.setScalar(MAP_METRE * r.grow * (ease * ease * (3 - 2 * ease))));
          tint.setRGB(r.kind.tint[0], r.kind.tint[1], r.kind.tint[2]);
          for (const m of cut.meshes) {
            m.setMatrixAt(cut.n, mat);
            m.setColorAt(cut.n, tint);
          }
          cut.n++;
          // (the nearest drawn, for the key's shadow round it and the ship: its sphere, the plan's box's corner)
          if (!near || r.dist < near.dist) near = { at: r.at, r: lengthOf(r.kind.model) * MAP_METRE * r.grow * HALF_DIAGONAL * ease, dist: r.dist ?? 0 };
        } else if (!kit) {
          mat.compose(pos, still0, scale.setScalar(k));
          for (const m of meshes) m.setMatrixAt(built, mat);
          built++;
        }
      }
      for (const m of meshes) {
        m.count = built;
        m.visible = built > 0;
        if (built) m.instanceMatrix.needsUpdate = true;
      }
      // (the running lights: on together for BLINK in every BLINK_EVERY, dim between; steady with less motion)
      const lamp = still || now % BLINK_EVERY < BLINK ? 1 : 0.06;
      for (const [key, c] of cuts) {
        if (c.n) c.seen = now;
        else if (now - c.seen > LINGER) {
          letGo(key, c);
          continue;
        }
        if (!c.meshes) continue;
        if (c.blink) c.blink.material.color.setScalar(lamp);
        for (const m of c.meshes) if (m.material.uniforms?.uBlink) m.material.uniforms.uBlink.value = lamp; // (its lamps' glints)
        for (const m of c.meshes) {
          m.count = c.n;
          m.visible = c.n > 0;
          if (c.n) {
            m.instanceMatrix.needsUpdate = true;
            m.instanceColor.needsUpdate = true;
          }
        }
      }
    },
    // the nearest station drawn last update, its sphere where it is drawn now: `out`'s at (a Vector3) and r
    // filled, or null (spaceLight.js's station(), for the key's shadow)
    nearest(out) {
      if (!near) return null;
      group.updateWorldMatrix(true, false);
      out.at.set(near.at[0], near.at[1], near.at[2]).applyMatrix4(group.matrixWorld);
      out.r = near.r * group.matrixWorld.getMaxScaleOnAxis();
      return out;
    },
    // (how many stations each model's cut drew last update, by file: the checks' and the tests')
    get drawn() {
      return Object.fromEntries([...cuts].filter(([, c]) => c.meshes && c.n).map(([key, c]) => [key, c.n]));
    },
    // (the cuts held, and about what their maps take on the chip, in MB, mipmaps counted, a compressed map a
    // quarter of a plain one: the checks')
    get held() {
      const maps = new Set();
      let cut = 0;
      for (const c of cuts.values()) {
        if (!c.meshes) continue;
        cut++;
        for (const m of c.meshes) for (const v of Object.values(m.material)) if (v?.isTexture) maps.add(v);
      }
      let mb = 0;
      for (const t of maps) mb += ((t.image?.width ?? 0) * (t.image?.height ?? 0) * (t.isCompressedTexture ? 1 : 4) * 4) / 3 / 1048576;
      return { cuts: cut, mb: Math.round(mb * 10) / 10 };
    },
    dispose() {
      gone = true;
      for (const m of meshes) {
        group.remove(m);
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
      // (a cut's geometry and material are its own; the kit's maps are shared, kept)
      for (const c of cuts.values()) for (const m of c.meshes ?? []) free(m);
      cuts.clear();
    },
  };
}
