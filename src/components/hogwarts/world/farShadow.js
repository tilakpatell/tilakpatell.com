// The castle's own shadows at any distance, on High and Ultra: a second
// shadow map past the sun's cascades. The cascades (lib/three/light/sun.js,
// two of them out to hooks.js's TIERS reach, 60 m) shadow what stands round
// the camera; past them the grounds were lit everywhere, so the castle seen
// across the lawn or the water stood unshadowed, its towers throwing nothing
// on its roofs or the slope under it. This is the cascades' distant term
// (castCascades' `farShadow`: faded into over the last cascade's last share,
// alone past it), a map of a fixed box round the castle and the grounds
// about it (FAR_BOX: the castle, the lawn, the pitch, the hut and the
// shore), drawn from the sun.
//
// The box is fixed and what is drawn into it stands still (the far castle,
// the far ground, the forest's roof: proxies of their geometry in a scene of
// their own, none of the sinks that ease them down near the camera), so the
// map never follows the camera and its edges never crawl; it is drawn again
// only as the sun turns (a quarter of a degree, a few seconds of the world's
// clock), at once for a jump, and now and then besides (a draw the frame
// guard held back while its pipeline was made is drawn next time). Fitted
// to the box in the light's own frame (fitFar: the box's eight corners
// projected on the light's right, up and along it, so every corner is
// inside and one touches each side; the box being convex, all of it is:
// proofs/Proofs/FarShadow.lean). Read with a normal offset of a texel and a
// half and four taps, a soft edge a texel wide, which at fifty metres and
// more is all that is seen of it.
//
// The pace lets it go (grounds.js's SHED.far, before the mirror): the map is
// no longer drawn and the term reads lit, no shader built again.
//
//   FAR_BOX: { min, max } the box the map covers (m); FAR_MAP: the map's side by tier
//   farMapFor(tier) → the map's side (0: none, Mid and Low)
//   cornersOf(box) → its eight corners; axesOf(dir) → { right, up } with dir the third axis (pure)
//   fitFar(box, dir) → { centre, right, up, half: [x, y], position, near, far }   (pure)
//   farDue(last, dir, now) → whether a draw is owed ({ dir, at } of the last, or null) (pure)
//   createFarShadow(renderer, { tier, proxies }) → null on Mid and Low, else {
//     node (the term, for castCascades' farShadow), draw(dir, now) (when due), on(k) (0: let go),
//     info() → { draws, size }, dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, If, float, normalWorld, positionWorld, step, texture, uniform, vec2, vec4 } from 'three/tsl';

// (x from the hut's wood to past the pitch, z from the forest's edge behind the castle to the south shore;
// y from the lake's bed to over the Astronomy Tower's spire and the forest's roof)
export const FAR_BOX = { min: [-492, -12, -572], max: [532, 232, 452] };
export const FAR_MAP = { high: 2048, ultra: 4096 };
const MARGIN = 20; // m past the box along the light, at either end
const STEP = 0.0044; // rad between draws as the sun turns (a quarter of a degree)
const WAIT = 500; // ms at least between draws as it turns
const EVERY = 4000; // ms: drawn again now and then whatever
const JUMP = 0.05; // rad: a jump (a time asked for) is drawn at once
const NORMAL_TEXELS = 1.5; // the normal offset, in texels
const BIAS = 0.6; // m of depth a surface may stand behind the map's and still be lit

export const farMapFor = (tier) => FAR_MAP[tier] ?? 0;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export function cornersOf({ min, max }) {
  const out = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) out.push([x, y, z]);
  return out;
}

// (right × up = dir: a camera's frame, looking down −dir; the hint the world's up but under a sun straight overhead)
export function axesOf(dir) {
  const d = norm(dir);
  const hint = Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
  const right = norm(cross(hint, d));
  return { right, up: cross(d, right) };
}

export function fitFar(box, dir) {
  const d = norm(dir);
  const { right, up } = axesOf(d);
  const centre = box.min.map((v, i) => (v + box.max[i]) / 2);
  let hx = 0;
  let hy = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of cornersOf(box)) {
    const o = [c[0] - centre[0], c[1] - centre[1], c[2] - centre[2]];
    hx = Math.max(hx, Math.abs(dot(o, right)));
    hy = Math.max(hy, Math.abs(dot(o, up)));
    const a = dot(o, d);
    lo = Math.min(lo, a);
    hi = Math.max(hi, a);
  }
  const back = hi + MARGIN;
  return { centre, right, up, half: [hx, hy], position: centre.map((v, i) => v + d[i] * back), near: MARGIN / 2, far: hi - lo + 2 * MARGIN };
}

export function farDue(last, dir, now) {
  if (!last) return true;
  const turn = Math.acos(Math.min(1, Math.max(-1, dot(norm(dir), norm(last.dir)))));
  if (turn >= JUMP) return true;
  if (now - last.at >= EVERY) return true;
  return turn >= STEP && now - last.at >= WAIT;
}

export function createFarShadow(renderer, { tier = 'high', proxies = [] } = {}) {
  const size = farMapFor(tier);
  if (!size || !renderer) return null;
  const depth = new THREE.DepthTexture(size, size, THREE.FloatType);
  // (read as a plain depth, nearest: a float depth is not filterable on WebGPU)
  depth.compareFunction = null;
  depth.minFilter = depth.magFilter = THREE.NearestFilter;
  // (a colour of one byte a texel beside it: the depth is what is read)
  const target = new THREE.RenderTarget(size, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, depthTexture: depth });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2);
  const scene = new THREE.Scene();
  const material = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false });
  for (const p of proxies) {
    if (!p?.geometry) continue;
    const m = new THREE.Mesh(p.geometry, material);
    if (p.matrixWorld) {
      m.matrixAutoUpdate = false;
      m.matrix.copy(p.matrixWorld);
    }
    m.frustumCulled = false;
    scene.add(m);
  }
  scene.updateMatrixWorld(true);

  const uMatrix = uniform(new THREE.Matrix4());
  const uOn = uniform(0); // (0 until the map is first drawn, and once let go)
  const uReversed = uniform(0);
  const uBias = uniform(0); // (BIAS in the map's depth)
  const uOffset = uniform(1); // (the normal offset, m)
  const uTexel = uniform(1 / size);
  const map = texture(depth);
  const node = Fn(() => {
    const lit = float(1).toVar();
    If(uOn.greaterThan(0.5), () => {
      const p = positionWorld.add(normalWorld.mul(uOffset));
      const sc = uMatrix.mul(vec4(p, 1));
      const uv = vec2(sc.x, sc.y.oneMinus());
      const inside = uv.x.greaterThanEqual(0).and(uv.x.lessThanEqual(1)).and(uv.y.greaterThanEqual(0)).and(uv.y.lessThanEqual(1)).and(sc.z.lessThanEqual(1)).and(sc.z.greaterThanEqual(0));
      If(inside, () => {
        const tap = (dx, dy) => {
          const d = map.sample(uv.add(vec2(dx, dy).mul(uTexel))).r;
          // (lit where nothing nearer the sun stands: a smaller depth, or a larger in a reversed buffer)
          return step(sc.z.sub(uBias), d).mul(uReversed.oneMinus()).add(step(d, sc.z.add(uBias)).mul(uReversed));
        };
        lit.assign(tap(-0.75, -0.75).add(tap(0.75, -0.75)).add(tap(-0.75, 0.75)).add(tap(0.75, 0.75)).mul(0.25));
      });
    });
    return vec4(lit);
  })();

  const scale = new THREE.Matrix4();
  const basis = new THREE.Matrix4();
  let last = null;
  let draws = 0;
  let on = true;
  return {
    node,
    draw(dir, now, { camera: view = null } = {}) {
      if (!on) return false;
      const d = Array.isArray(dir) ? dir : [dir.x, dir.y, dir.z];
      // (no shadow from a light under the horizon: the sun set and the moon not up give none to speak of)
      if (d[1] < 0.02 || !farDue(last, d, now)) return false;
      const f = fitFar(FAR_BOX, d);
      Object.assign(camera, { left: -f.half[0], right: f.half[0], top: f.half[1], bottom: -f.half[1], near: f.near, far: f.far });
      // (the main camera's depth and coordinates, as the lake's mirror takes them)
      if (view) {
        camera.coordinateSystem = view.coordinateSystem;
        camera._reversedDepth = view.reversedDepth;
      }
      camera.position.set(...f.position);
      basis.makeBasis(new THREE.Vector3(...f.right), new THREE.Vector3(...f.up), new THREE.Vector3(...norm(d)));
      camera.quaternion.setFromRotationMatrix(basis);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
      const was = renderer.getRenderTarget();
      const mrt = renderer.getMRT?.() ?? null;
      const clear = renderer.autoClear;
      renderer.setMRT?.(null);
      renderer.setRenderTarget(target);
      renderer.autoClear = true;
      try {
        renderer.render(scene, camera);
      } finally {
        renderer.setRenderTarget(was);
        renderer.setMRT?.(mrt);
        renderer.autoClear = clear;
      }
      // (three's own shadow matrix: x and y to 0…1; z to 0…1 too, unless the projection already gives it)
      const reversed = camera.reversedDepth === true;
      const zIdentity = camera.coordinateSystem === THREE.WebGPUCoordinateSystem || reversed;
      scale.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, zIdentity ? 1 : 0.5, zIdentity ? 0 : 0.5, 0, 0, 0, 1);
      uMatrix.value.multiplyMatrices(scale, camera.projectionMatrix).multiply(camera.matrixWorldInverse);
      uReversed.value = reversed ? 1 : 0;
      uBias.value = BIAS / (f.far - f.near);
      uOffset.value = (NORMAL_TEXELS * 2 * Math.max(f.half[0], f.half[1])) / size;
      uOn.value = 1;
      last = { dir: d, at: now };
      draws += 1;
      return true;
    },
    on(k) {
      on = Boolean(k);
      if (!on) {
        uOn.value = 0;
        last = null;
      }
    },
    info: () => ({ draws, size }),
    dispose() {
      target.dispose();
      depth.dispose();
      material.dispose();
    },
  };
}
