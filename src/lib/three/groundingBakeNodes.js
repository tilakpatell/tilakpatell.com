// grounding-bake.js on the node renderer: a world's floor masks, made in
// the browser through the world's own scene, the same two ways and the same
// picture. Pure helpers live in ./groundingBakeCore.js (free of GLSL).

import * as THREE from 'three';
import { MeshBasicNodeMaterial, QuadMesh } from 'three/webgpu';
import { Fn, If, float, ivec2, positionWorld, screenCoordinate, select, step, textureLoad, uniform, vec4 } from 'three/tsl';
import {
  BAKE_LIFT,
  BAKE_TIERS,
  DEG,
  bakeJobs,
  bakeable,
  bytesToDataUrl,
  castersTop,
  coneDirections,
  fitShadowCamera,
  floorRange,
  heightFromPixels,
  holdForBake,
  liftSun,
  nextFrame,
  packHeight,
  runChunkedBake,
  skyDirections,
  unpackHeight,
} from './groundingBakeCore';

export { BAKE_LIFT, BAKE_TIERS, bakeable, bytesToDataUrl, castersTop, coneDirections, heightFromPixels, holdForBake, liftSun, packHeight, skyDirections, unpackHeight };

const LAYER = 31;
const read = (renderer, target, size) => renderer.readRenderTargetPixelsAsync(target, 0, 0, size, size);

function makeBaker(renderer, scene, { area, size, floor, casters, skip = [], filter = null, top = 90, bottom = -1, shadowSize = 4096 }) {
  const { x0, z0, w, d } = area;
  const cx = x0 + w / 2;
  const cz = z0 + d / 2;
  const radius = Math.hypot(w, d);
  const owned = [];
  const own = (x) => (owned.push(x), x);
  const floorMeshes = [];
  for (const root of floor) root.traverse((o) => (o.isMesh ? floorMeshes.push(o) : null));
  const centre = new THREE.Vector3(cx, 0, cz);
  const webgpu = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem;

  let kept = null;
  let restore = null;
  let casting = [];
  const begin = () => {
    kept = {
      target: renderer.getRenderTarget(),
      autoClear: renderer.autoClear,
      override: scene.overrideMaterial,
      background: scene.background,
      fog: scene.fog,
      clear: renderer.getClearColor(new THREE.Color()),
      alpha: renderer.getClearAlpha(),
    };
    restore = holdForBake(scene, { floor, casters, skip, radius: 2 * radius, filter });
    casting = [];
    scene.traverse((o) => {
      if (o.isMesh && o.castShadow && o.visible) {
        o.layers.enable(LAYER);
        casting.push(o);
      }
    });
    scene.updateMatrixWorld(true);
  };
  const end = () => {
    for (const o of casting) o.layers.disable(LAYER);
    casting = [];
    restore?.();
    restore = null;
    if (!kept) return;
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    scene.fog = kept.fog;
    renderer.autoClear = kept.autoClear;
    renderer.setClearColor(kept.clear, kept.alpha);
    renderer.setRenderTarget(kept.target);
    kept = null;
  };

  const pos = own(new THREE.RenderTarget(size, size, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true }));
  const posMat = own(new MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }));
  posMat.fragmentNode = vec4(positionWorld, 1);
  const drawPositions = () => {
    const above = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 1, 2000);
    above.up.set(0, 0, -1);
    above.position.set(cx, 1000, cz);
    above.lookAt(cx, 0, cz);
    above.updateMatrixWorld(true);
    above.layers.set(LAYER - 1);
    for (const m of floorMeshes) m.layers.enable(LAYER - 1);
    scene.background = null;
    scene.overrideMaterial = posMat;
    renderer.setRenderTarget(pos);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(scene, above);
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    for (const m of floorMeshes) m.layers.disable(LAYER - 1);
  };

  const depthTex = own(new THREE.DepthTexture(shadowSize, shadowSize, THREE.FloatType));
  const depth = own(new THREE.RenderTarget(shadowSize, shadowSize, { depthBuffer: true, depthTexture: depthTex }));
  const cheap = own(new MeshBasicNodeMaterial({ colorWrite: false, side: THREE.DoubleSide, fog: false }));
  const acc = own(new THREE.RenderTarget(size, size, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }));
  const u = { uShadowMatrix: uniform(new THREE.Matrix4()), uWeight: uniform(new THREE.Vector4()), uBias: uniform(0) };
  const add = own(new MeshBasicNodeMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true, fog: false }));
  add.fragmentNode = Fn(() => {
    const p = textureLoad(pos.texture, ivec2(screenCoordinate.xy)).toVar();
    const lit = float(1).toVar();
    If(p.w.greaterThan(0.5), () => {
      const sc = u.uShadowMatrix.mul(vec4(p.xyz, 1));
      const s = sc.xyz.div(sc.w).toVar();
      const sx = s.x.mul(0.5).add(0.5);
      const sy = s.y.mul(0.5).add(0.5).oneMinus();
      const sz = webgpu ? s.z : s.z.mul(0.5).add(0.5);
      const inside = sx.greaterThan(0).and(sx.lessThan(1)).and(sy.greaterThan(0)).and(sy.lessThan(1)).and(sz.lessThan(1));
      const at = ivec2(sx.mul(shadowSize).clamp(0, shadowSize - 1), sy.mul(shadowSize).clamp(0, shadowSize - 1));
      const seen = step(sz.sub(u.uBias), textureLoad(depthTex, at).x);
      lit.assign(select(inside, seen, float(1)));
    });
    return u.uWeight.mul(lit);
  })();
  const quad = new QuadMesh(add);
  const clearAcc = () => {
    renderer.setRenderTarget(acc);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
  };

  const cam = new THREE.OrthographicCamera();
  cam.layers.set(LAYER);
  const v = new THREE.Vector3();
  const pass = (dir, weight) => {
    fitShadowCamera(cam, centre, dir, area, bottom, top, v);
    cam.coordinateSystem = renderer.coordinateSystem;
    cam.updateProjectionMatrix();
    scene.overrideMaterial = cheap;
    scene.background = null;
    scene.fog = null;
    renderer.setRenderTarget(depth);
    renderer.autoClear = true;
    renderer.render(scene, cam);
    scene.overrideMaterial = kept.override;
    scene.background = kept.background;
    scene.fog = kept.fog;
    u.uShadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uWeight.value.copy(weight);
    u.uBias.value = 0.05 / (cam.far - cam.near);
    renderer.setRenderTarget(acc);
    renderer.autoClear = false;
    quad.render(renderer);
  };

  return {
    pos,
    acc,
    begin,
    end,
    drawPositions,
    clearAcc,
    pass,
    dispose() {
      for (const o of owned) o.dispose?.();
    },
  };
}

export async function bakeFloorMask(renderer, scene, { area, size = 1024, floor, casters, times, sunAt, sunSamples = 48, skySamples = 64, cone = 4 * DEG, top = 90, shadowSize = 4096, onProgress = null } = {}) {
  const baker = makeBaker(renderer, scene, { area, size, floor, casters, top, shadowSize, filter: (o) => o.isMesh && o.visible });
  baker.begin();
  try {
    baker.drawPositions();
    baker.clearAcc();
    const { jobs, named } = bakeJobs({ times, sunAt, sunSamples, skySamples, cone });
    const t0 = performance.now();
    for (let i = 0; i < jobs.length; i++) {
      baker.pass(jobs[i][0], jobs[i][1]);
      if (i % 4 === 3) {
        onProgress?.({ done: i + 1, of: jobs.length, ms: performance.now() - t0 });
        await nextFrame();
      }
    }
    const raw = await read(renderer, baker.acc, size);
    const pos = await read(renderer, baker.pos, size);
    const rowZ = (row) => {
      for (let x = 0; x < size; x++) if (pos[(row * size + x) * 4 + 3] > 0.5) return pos[(row * size + x) * 4 + 2];
      return null;
    };
    const flip = (rowZ(0) ?? 0) > (rowZ(size - 1) ?? 0);
    const data = new Uint8Array(size * size * 4);
    const has = [0, 1, 2].map((c) => named.some((x) => x.channel === c));
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const s = ((flip ? size - 1 - j : j) * size + i) * 4;
        const o = (j * size + i) * 4;
        for (let c = 0; c < 3; c++) data[o + c] = has[c] ? Math.round(Math.min(1, Math.max(0, raw[s + c])) * 255) : 255;
        data[o + 3] = Math.round(Math.min(1, Math.max(0, raw[s + 3])) * 255);
      }
    return { width: size, height: size, data, ms: performance.now() - t0, passes: jobs.length };
  } finally {
    baker.end();
    baker.dispose();
  }
}

export function resolveMask(acc, pos, size, range) {
  const at = (x, y) => (y * size + x) * 4;
  const zOf = (row) => {
    let s = 0;
    let n = 0;
    for (let x = 0; x < size; x++) {
      const i = at(x, row);
      if (pos[i + 3] > 0.5) {
        s += pos[i + 2];
        n++;
      }
    }
    return n ? s / n : null;
  };
  const xOf = (col) => {
    let s = 0;
    let n = 0;
    for (let y = 0; y < size; y++) {
      const i = at(col, y);
      if (pos[i + 3] > 0.5) {
        s += pos[i];
        n++;
      }
    }
    return n ? s / n : null;
  };
  const firstRow = zOf(0);
  const lastRow = zOf(size - 1);
  const flipRows = firstRow != null && lastRow != null && firstRow > lastRow;
  const firstCol = xOf(0);
  const lastCol = xOf(size - 1);
  const flipCols = firstCol != null && lastCol != null && firstCol > lastCol;
  const out = new Uint8Array(size * size * 4);
  const span = Math.max(range[1] - range[0], 1e-4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const sx = flipCols ? size - 1 - i : i;
      const sy = flipRows ? size - 1 - j : j;
      let r = 0;
      let a = 0;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          const k = (2 - Math.abs(di)) * (2 - Math.abs(dj));
          const q = at(Math.min(size - 1, Math.max(0, sx + di)), Math.min(size - 1, Math.max(0, sy + dj)));
          r += k * acc[q];
          a += k * acc[q + 3];
        }
      const o = (j * size + i) * 4;
      const p = at(sx, sy);
      if (pos[p + 3] < 0.5) {
        out[o] = 255;
        out[o + 3] = 255;
        continue;
      }
      const t = Math.min(1, Math.max(0, (pos[p + 1] - range[0]) / span));
      const v = 1 + Math.floor(t * 65534 + 0.5);
      out[o] = Math.round(Math.min(1, Math.max(0, r / 16)) * 255);
      out[o + 1] = v >> 8;
      out[o + 2] = v & 255;
      out[o + 3] = Math.round(Math.min(1, Math.max(0, a / 16)) * 255);
    }
  return out;
}

export async function bakeFloorTexture(renderer, scene, { area, floor = [], casters = [], skip = [], sun, size = BAKE_TIERS.mid.size, sunSamples = BAKE_TIERS.mid.sun, skySamples = BAKE_TIERS.mid.sky, shadowSize = BAKE_TIERS.mid.shadow, cone = 4 * DEG, lift = BAKE_LIFT, top = null, range = null, chunk = 6, signal = null } = {}) {
  if (!renderer?.readRenderTargetPixelsAsync || !area || !floor.length) return null;
  let baker = null;
  try {
    scene.updateMatrixWorld(true);
    const span = range ?? floorRange(floor);
    const reach = top ?? castersTop(casters, 2 * Math.hypot(area.w, area.d), span[0]);
    baker = makeBaker(renderer, scene, { area, size, floor, casters, skip, top: span[0] + reach, bottom: Math.min(-1, span[0]), shadowSize });
    const { jobs } = bakeJobs({ times: sun ? [{ tod: 0, channel: 0, lift }] : [], sunAt: () => sun.clone().normalize(), sunSamples, skySamples, cone });
    const t0 = performance.now();
    if (!(await runChunkedBake(baker, jobs, chunk, signal))) return null;
    const acc = await read(renderer, baker.acc, size);
    const pos = await read(renderer, baker.pos, size);
    const pixels = resolveMask(acc, pos, size, span);
    const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    texture.colorSpace = THREE.NoColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return { texture, pixels, size, range: span, area: { ...area }, ms: performance.now() - t0, passes: jobs.length, dispose: () => texture.dispose() };
  } catch (err) {
    if (typeof console !== 'undefined') console.warn('[grounding] the floor bake failed; the world stands without it', err);
    return null;
  } finally {
    baker?.dispose();
  }
}
