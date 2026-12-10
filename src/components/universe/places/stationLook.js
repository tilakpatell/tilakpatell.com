// Generated stations drawn. From the mid tier up each is its Meshy model
// (scripts/meshy-stations.mjs: one a family and archetype, stationKit.js
// says which), turned, tipped and tinted by its own seed, its full cut near
// and its light cut far, an instanced mesh a cut in view; on the low tier,
// and while its model is still on the way, the procedural station, original
// to the site (a hub, a ring on four spokes, a docking arm), as two instanced
// meshes, its hull and its lights. So the stations in view are a few draw
// calls and none at all when there's none. A station is drawn only while the
// camera is inside its system's reach (scenePlaces.js says which, and how
// grown in).
//
// createStationLook(group, { prepare, tier, loader, clock }) → { update(rows), dispose() }
//   rows: [{ at: [x, y, z] (the map's frame), size, grow (0…1), kind, dist }],
//   the first MAX drawn, each at its at, scaled by size × grow (a model's
//   longest side SPAN × that, the built ring's span); kind is stationKindOf's
//   ({ model, yaw, tilt, tint }; without one, the built station), dist the
//   camera's distance from it (the full cut within NEAR × size, the light
//   cut beyond, either one in its place till the other's in). tier: lib/
//   device's; 'mid' and 'high' fetch the models (lib/three/gltfCache, each
//   file once, when a station of it is first in view), anything else draws
//   the built station alone. prepare(mesh) is called once a mesh: the built
//   two on the first update (the scene's shader warm-up, which scene.js
//   declares after it makes the places), a model's cut as it comes in, which
//   is drawn only once what prepare returns has settled (the scene's: its
//   pictures sent a slice a frame, then its shaders made). A cut neither
//   drawn nor asked for in LINGER seconds of clock() is let go: its mesh, and
//   the file through gltfCache's forgetGLTF (its pictures, on the chip and
//   decoded), so what is held is the stations' near the ship, not every
//   model passed (a full cut's maps are about 32 MB on the chip, with their mipmaps), and it is
//   fetched again when a station of it is next in view.
//   loader: a test's stand-in for the site's GLTF loader
// A model's hangar mouth (stationKit.js's MOUTHS) is lit: a soft quad in it, its family's colour
// (MOUTH_GLOW), a haze the bay's own floor and walls show through, one instanced draw for every mouth in view,
// made only where the models are drawn. It is drawn before the rest of what is seen through (renderOrder
// −1): a star's corona writes, beside the star, the depth of the line of sight's nearest pass by it
// (lib/three/starSurface.js), and a station over the pole is often past that, so a light drawn after the
// corona was lost there. It reads the hulls' depth all the same, which are drawn first, being solid

import * as THREE from 'three';
import { glowMat, parts } from '../kit';
import { PALETTE } from '../palette';
import { hot } from '../../../lib/three/canvasTexture';
import { forgetGLTF, loadGLTF } from '../../../lib/three/gltfCache';
import { fromScene } from '../meshyProps';
import { MOUTHS, MOUTH_GLOW, SPAN, stationUrl } from './stationKit';

export { SPAN };
export const MAX = 8;
export const NEAR = 30;
export const LINGER = 30;
const MODEL_TIERS = new Set(['mid', 'high']);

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

export function createStationLook(group, { prepare = () => {}, tier = null, loader, clock = () => performance.now() / 1000 } = {}) {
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

  // the models' cuts, a url each: { mesh } once it's in and readied (null till then, and for good if it
  // never comes), seen: when it was last drawn or asked for, left: let go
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
  const cutOf = (url) => {
    let c = cuts.get(url);
    if (c) return c;
    const cut = { mesh: null, n: 0, seen: now, left: false };
    cuts.set(url, cut);
    loadGLTF(url, { loader })
      .then((gltf) => (gltf?.scene ? fromScene(gltf.scene) : null))
      .catch(() => null)
      .then((p) => {
        if (!p || gone || cut.left) return p?.geometry.dispose();
        // (its own material, the textures the cache's: tinted by instance, the cut's colour left as it came)
        const m = new THREE.InstancedMesh(p.geometry, p.material.clone(), MAX);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3).fill(1), 3);
        hide(m);
        return Promise.resolve(prepare(m))
          .catch(() => {})
          .then(() => {
            if (gone || cut.left) free(m);
            else cut.mesh = m;
          });
      });
    return cut;
  };
  // (a cut let go: its mesh, and the cache's hold on the file and its pictures; asked for again, it is fetched again)
  const letGo = (url, c) => {
    c.left = true;
    cuts.delete(url);
    if (c.mesh) free(c.mesh);
    forgetGLTF(url);
  };
  // the cut a station's drawn with this frame, or null (the built one): the one its distance wants,
  // else the other if that's in; asking for a cut fetches it, the other's only looked at
  const cutFor = (r) => {
    const full = stationUrl(r.kind.model);
    const light = stationUrl(r.kind.model, { light: true });
    const near = !(r.dist > NEAR * r.size);
    const want = cutOf(near ? full : light);
    want.seen = now;
    if (want.mesh) return want;
    const other = cuts.get(near ? light : full);
    return other?.mesh ? other : null;
  };

  let warmed = false;
  const mat = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const still = new THREE.Quaternion();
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
        const cut = models && r.kind ? cutFor(r) : null;
        if (cut) {
          q.setFromEuler(turn.set(r.kind.tilt[0], r.kind.yaw, r.kind.tilt[1]));
          mat.compose(pos, q, scale.setScalar(k * SPAN));
          cut.mesh.setMatrixAt(cut.n, mat);
          cut.mesh.setColorAt(cut.n, tint.setRGB(r.kind.tint[0], r.kind.tint[1], r.kind.tint[2]));
          cut.n++;
          const mouth = MOUTHS[r.kind.model];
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
        } else {
          mat.compose(pos, still, scale.setScalar(k));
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
      for (const [url, c] of cuts) {
        if (c.n) c.seen = now;
        else if (now - c.seen > LINGER) {
          letGo(url, c);
          continue;
        }
        if (!c.mesh) continue;
        c.mesh.count = c.n;
        c.mesh.visible = c.n > 0;
        if (c.n) {
          c.mesh.instanceMatrix.needsUpdate = true;
          c.mesh.instanceColor.needsUpdate = true;
        }
      }
    },
    // (how many stations each model's cut drew last update, by file: the checks' and the tests')
    get drawn() {
      return Object.fromEntries([...cuts].filter(([, c]) => c.mesh && c.n).map(([url, c]) => [url, c.n]));
    },
    // (how many mouths are lit: the tests')
    get lit() {
      return glow?.count ?? 0;
    },
    // (the cuts held, and about what their maps take on the chip, in MB, mipmaps counted: the checks')
    get held() {
      const maps = new Set();
      let cut = 0;
      for (const c of cuts.values()) {
        if (!c.mesh) continue;
        cut++;
        for (const v of Object.values(c.mesh.material)) if (v?.isTexture) maps.add(v);
      }
      let mb = 0;
      for (const t of maps) mb += ((t.image?.width ?? 0) * (t.image?.height ?? 0) * 4 * 4) / 3 / 1048576;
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
      // (a cut's geometry is its own, made from the cached model's; its textures are the cache's, kept)
      for (const c of cuts.values()) if (c.mesh) free(c.mesh);
      cuts.clear();
    },
  };
}
