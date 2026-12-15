// Generated stations drawn. A station whose model has a plan (stationPlans.js)
// is built in code from the hull kit (lib/three/hull, stationParts.js): its
// plating tiled PBR at the level's size, its windows, strips and running
// lights true emitters, its hangar a room lit by its own strips, and it is
// the same station on every level, with fewer segments and smaller maps lower
// down and a far cut by distance. One instanced mesh a material of a cut, for
// every station of that model in view ([the decision](docs/decisions/2026-12-14-a-generated-station-is-built-from-a-kit.md)).
// A model with no plan yet wears its Meshy model still (scripts/
// meshy-stations.mjs) from the mid tier up, its full cut near and its light
// cut far, and on the low tier, and while that model is on the way, the
// stand-in built of a hub and a ring. A station is drawn only while the
// camera is inside its system's reach (scenePlaces.js says which, and how
// grown in).
//
// createStationLook(group, { prepare, tier, level, renderer, loader, meshes, workers, clock, still }) → { update(rows), dispose() }
//   rows: [{ at: [x, y, z] (the map's frame), size, grow (0…1), kind, dist }],
//   the first MAX drawn, each at its at, scaled by size × grow (a model's
//   longest side SPAN × that, the stand-in's ring's span); kind is stationKindOf's
//   ({ model, yaw, tilt, tint }; without one, the stand-in), dist the
//   camera's distance from it (the near cut within NEAR × size, the far
//   cut beyond, either one in its place till the other's in). tier: lib/
//   device's, which says whether an unplanned model is fetched ('mid' and
//   'high'); level: lib/detail's ('low' … 'ultra'), a planned station's
//   detail and map size. prepare(mesh) is called once a mesh: the stand-in's
//   two on the first update (the scene's shader warm-up, which scene.js
//   declares after it makes the places), a cut's as it comes in, which is
//   drawn only once what prepare returns has settled (the scene's: its
//   pictures sent a slice a frame, then its shaders made). A planned station
//   is never drawn as the stand-in: it is not drawn till its cut is whole,
//   then eased in over EASE seconds. A cut neither drawn nor asked for in
//   LINGER seconds of clock() is let go: its meshes, and an unplanned
//   model's file through gltfCache's forgetGLTF; the kit's maps are shared by
//   every planned station and kept.
//   loader: a test's stand-in for the site's GLTF loader; meshes: for
//   stationMeshes; workers: the runtime's pool, where a plan is built off the
//   page's thread (station.worker.js); still: no blinking (less motion)
// A planned station's running lights blink together, BLINK seconds on in
// every BLINK_EVERY. An unplanned model's hangar mouth (stationKit.js's
// MOUTHS) is lit by a soft quad in its family's colour (MOUTH_GLOW), one
// instanced draw for every such mouth in view, drawn before the rest of what
// is seen through (renderOrder −1): a star's corona writes, beside the star,
// the depth of the line of sight's nearest pass by it (lib/three/
// starSurface.js), and a station over the pole is often past that, so a
// light drawn after the corona was lost there. A planned station's bay needs
// none: it is lit inside.

import * as THREE from 'three';
import { glowMat, parts } from '../kit';
import { PALETTE } from '../palette';
import { hot } from '../../../lib/three/canvasTexture';
import { forgetGLTF, loadGLTF } from '../../../lib/three/gltfCache';
import { fromScene } from '../meshyProps';
import { MOUTHS, MOUTH_GLOW, SPAN, stationUrl } from './stationKit';
import { stationMeshes } from './stationMeshes';
import { buildStation, planned } from './stationPlans';

export { SPAN };
export const MAX = 8;
export const NEAR = 30;
export const LINGER = 30;
export const EASE = 0.5;
export const BLINK = 0.22;
export const BLINK_EVERY = 1.7;
const MODEL_TIERS = new Set(['mid', 'high']);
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

const UP = new THREE.Vector3(0, 1, 0);
const GLOW = 0.45; // (a haze the bay's own floor and walls show through: at 1.2 and over, the map's grade made it a lit panel)
// (a mouth's light: a quad brightest a little under its middle and falling off softly all round, to nothing
// well inside its corners, as a lit bay reads from outside)
function mouthGlow() {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = Math.abs((i + 0.5) / n - 0.5) * 2;
      const v = Math.abs((j + 0.5) / n - 0.45) * 2;
      const a = Math.max(0, 1 - u * u - v * v) ** 2;
      data.set([255, 255, 255, Math.round(255 * a)], (j * n + i) * 4);
    }
  const map = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  map.magFilter = THREE.LinearFilter; // (a DataTexture's own is the nearest texel's: 32 steps across the quad)
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, MAX);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
  mesh.renderOrder = -1; // (before the corona's depth: the header's)
  return mesh;
}

export function createStationLook(group, { prepare = () => {}, tier = null, level = tier ?? 'high', renderer = null, loader, meshes: meshesOf = stationMeshes, workers = null, clock = () => performance.now() / 1000, still = false } = {}) {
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

  // the cuts, a key each (an unplanned model's file, a planned model's name and cut): { meshes } once
  // it's in and readied (null till then, and for good if it never comes), seen: when it was last drawn
  // or asked for, left: let go, since: when it came in (a planned one's, eased in from then)
  const models = MODEL_TIERS.has(tier);
  const glow = models ? mouthGlow() : null;
  if (glow) hide(glow);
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
  // an unplanned model's cut: its file, one mesh
  const fileCut = (url) =>
    cutOf(url, (cut) => {
      loadGLTF(url, { loader })
        .then((gltf) => (gltf?.scene ? fromScene(gltf.scene) : null))
        .catch(() => null)
        .then((p) => {
          if (!p || gone || cut.left) return p?.geometry.dispose();
          // (its own material, the textures the cache's: tinted by instance, the cut's colour left as it came)
          const m = new THREE.InstancedMesh(p.geometry, p.material.clone(), MAX);
          m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
          hide(m);
          return ready(cut, [m], { file: url });
        });
    });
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
  // (a cut let go: its meshes, and the cache's hold on an unplanned model's file and its pictures; asked for
  // again, it is made again)
  const letGo = (key, c) => {
    c.left = true;
    cuts.delete(key);
    for (const m of c.meshes ?? []) free(m);
    if (c.file) forgetGLTF(c.file);
  };
  // the cut a station's drawn with this frame, or null: the one its distance wants, else the other if
  // that's in; asking for a cut makes it, the other's only looked at
  const cutFor = (r) => {
    const near = !(r.dist > NEAR * r.size);
    const kit = planned(r.kind.model);
    const [nearKey, farKey] = kit ? [r.kind.model, `${r.kind.model}:far`] : [stationUrl(r.kind.model), stationUrl(r.kind.model, { light: true })];
    const want = kit ? kitCut(r.kind.model, !near) : fileCut(near ? nearKey : farKey);
    want.seen = now;
    if (want.meshes) return want;
    const other = cuts.get(near ? farKey : nearKey);
    return other?.meshes ? other : null;
  };

  let warmed = false;
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const still0 = new THREE.Quaternion();
  const turn = new THREE.Euler();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();
  const local = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const face = new THREE.Quaternion();
  const stretch = new THREE.Vector3();
  return {
    update(rows) {
      if (!warmed) {
        warmed = true;
        for (const m of meshes) prepare(m);
        if (glow) prepare(glow);
      }
      now = clock();
      for (const c of cuts.values()) c.n = 0;
      let built = 0;
      let lit = 0;
      const n = Math.min(MAX, rows.length);
      for (let i = 0; i < n; i++) {
        const r = rows[i];
        const k = Math.max(1e-6, r.size * r.grow);
        pos.set(r.at[0], r.at[1], r.at[2]);
        const kit = r.kind ? planned(r.kind.model) : false;
        const cut = r.kind && (kit || models) ? cutFor(r) : null;
        if (cut) {
          // (a planned station's cut eases in as it comes, so it never appears whole in one frame)
          const ease = cut.eased ? Math.min(1, (now - cut.since) / EASE) : 1;
          q.setFromEuler(turn.set(r.kind.tilt[0], r.kind.yaw, r.kind.tilt[1]));
          mat.compose(pos, q, scale.setScalar(k * SPAN * (ease * ease * (3 - 2 * ease))));
          tint.setRGB(r.kind.tint[0], r.kind.tint[1], r.kind.tint[2]);
          for (const m of cut.meshes) {
            m.setMatrixAt(cut.n, mat);
            m.setColorAt(cut.n, tint);
          }
          cut.n++;
          const mouth = kit ? null : MOUTHS[r.kind.model];
          if (mouth) {
            // (the quad in the mouth's own frame: a hair out of it, facing out, as wide as the mouth)
            local.compose(
              place.set(mouth.at[0] + mouth.face[0] * 0.004, mouth.at[1] + mouth.face[1] * 0.004, mouth.at[2] + mouth.face[2] * 0.004),
              face.setFromAxisAngle(UP, Math.atan2(mouth.face[0], mouth.face[2])),
              stretch.set(mouth.r * 2, mouth.r * 1.4, 1),
            );
            glow.setMatrixAt(lit, mat.multiply(local));
            glow.setColorAt(lit, tint.set(MOUTH_GLOW[r.kind.family] ?? MOUTH_GLOW.own).multiplyScalar(GLOW));
            lit++;
          }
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
      if (glow) {
        glow.count = lit;
        glow.visible = lit > 0;
        if (lit) {
          glow.instanceMatrix.needsUpdate = true;
          glow.instanceColor.needsUpdate = true;
        }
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
    // (how many stations each model's cut drew last update, by file: the checks' and the tests')
    get drawn() {
      return Object.fromEntries([...cuts].filter(([, c]) => c.meshes && c.n).map(([key, c]) => [key, c.n]));
    },
    // (how many mouths are lit by the quad: the tests')
    get lit() {
      return glow?.count ?? 0;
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
      glow?.material.map.dispose();
      for (const m of glow ? [...meshes, glow] : meshes) {
        group.remove(m);
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
      // (a cut's geometry is its own; its textures are the cache's, kept)
      for (const c of cuts.values()) for (const m of c.meshes ?? []) free(m);
      cuts.clear();
    },
  };
}
