import { Group, Layers } from 'three';
import { nextFrame } from '../../lib/three/gpuWork.js';

const materialModes = [
  'transparent', 'side', 'blending', 'depthWrite', 'depthTest', 'vertexColors',
  'morphTargets', 'flatShading', 'wireframe', 'alphaHash', 'alphaToCoverage',
  'premultipliedAlpha', 'toneMapped', 'fog', 'dithering', 'forceSinglePass',
  'normalMapType', 'combine', 'sizeAttenuation', 'depthPacking', 'glslVersion',
  'blendSrc', 'blendDst', 'blendEquation', 'blendSrcAlpha', 'blendDstAlpha',
  'blendEquationAlpha', 'depthFunc', 'colorWrite', 'stencilWrite', 'clipIntersection',
];
const materialFeatures = ['alphaTest', 'clearcoat', 'iridescence', 'sheen', 'transmission', 'anisotropy', 'dispersion'];

function materialSignature(material) {
  if (!material) return null;
  const textures = Object.keys(material).sort().flatMap((key) => {
    const value = material[key];
    if (!value?.isTexture && !(value && (key === 'map' || key.endsWith('Map')))) return [];
    return [[key, value.channel, value.mapping, value.colorSpace, Boolean(value.isVideoTexture)]];
  });
  return [
    material.type,
    typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey() : material.customProgramCacheKey,
    materialModes.map((key) => material[key]),
    materialFeatures.map((key) => material[key] > 0),
    Object.entries(material.defines ?? {}).sort(([a], [b]) => (a < b ? -1 : Number(a > b))),
    material.clippingPlanes?.length ?? 0,
    textures,
  ];
}

function attributeSignature(attribute) {
  return [
    attribute?.itemSize, Boolean(attribute?.normalized), attribute?.gpuType,
    (attribute?.array ?? attribute?.data?.array)?.constructor.name,
    Boolean(attribute?.isInstancedBufferAttribute || attribute?.data?.isInstancedInterleavedBuffer),
    attribute?.data?.stride, attribute?.offset,
  ];
}

export function shaderSignature(object) {
  const geometry = object.geometry;
  const attributes = geometry?.attributes ?? {};
  const morphs = geometry?.morphAttributes ?? {};
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  return JSON.stringify([
    object.type,
    Boolean(object.isInstancedMesh), Boolean(object.isSkinnedMesh), Boolean(object.isBatchedMesh),
    Boolean(object.isPoints), Boolean(object.isLine), Boolean(object.isSprite),
    Boolean(object.instanceColor), Boolean(object.morphTexture), Boolean(object.receiveShadow),
    Object.keys(attributes).sort().map((key) => [key, attributeSignature(attributes[key])]),
    Object.keys(morphs).sort().map((key) => [key, morphs[key].length, attributeSignature(morphs[key][0])]),
    Boolean(geometry?.morphTargetsRelative),
    Array.isArray(object.material) ? [...new Set(geometry?.groups?.map((group) => group.materialIndex))].sort() : null,
    materials.map(materialSignature),
  ]);
}

export function collectWarmTargets(root) {
  const objects = [];
  const signatures = new Set();
  const visited = new Set();
  let skippedDuplicates = 0;
  const visit = (object) => {
    if (visited.has(object)) return;
    visited.add(object);
    if (!object.material || (Array.isArray(object.material) && !object.material.some(Boolean))) return;
    const signature = shaderSignature(object);
    if (signatures.has(signature)) {
      skippedDuplicates++;
      return;
    }
    signatures.add(signature);
    objects.push(object);
  };

  const stack = (Array.isArray(root) ? root : [root]).slice().reverse();
  while (stack.length) {
    const object = stack.pop();
    if (!object || visited.has(object)) continue;
    if (typeof object.traverse === 'function') object.traverse(visit);
    else {
      visit(object);
      for (let i = (object.children?.length ?? 0) - 1; i >= 0; i--) stack.push(object.children[i]);
    }
  }
  return { objects, uniqueSignatures: signatures.size, skippedDuplicates, totalVisited: visited.size };
}

export function createFramePacer({ windowSize = 120, targetMs = 16.67, hitchMs = 33.34 } = {}) {
  if (!Number.isSafeInteger(windowSize) || windowSize < 1) throw new RangeError('Invalid frame window size');
  const samples = new Array(windowSize);
  let count = 0;
  let cursor = 0;

  return {
    record(frameMs) {
      if (!Number.isFinite(frameMs) || frameMs < 0) return;
      samples[cursor] = frameMs;
      cursor = (cursor + 1) % windowSize;
      count = Math.min(count + 1, windowSize);
    },
    reset() {
      count = 0;
      cursor = 0;
    },
    summary() {
      const sorted = samples.slice(0, count).sort((a, b) => a - b);
      const percentile = (ratio) => sorted[Math.ceil(count * ratio) - 1] ?? 0;
      const meanMs = count ? sorted.reduce((sum, time) => sum + time, 0) / count : 0;
      const jankCount16ms = sorted.filter((time) => time > targetMs).length;
      const jankCount33ms = sorted.filter((time) => time > hitchMs).length;
      return {
        count, meanMs, minMs: sorted[0] ?? 0, maxMs: sorted[count - 1] ?? 0,
        p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99),
        fps: meanMs ? 1000 / meanMs : 0,
        jankCount16ms, jankCount33ms, hitchRatio: count ? jankCount33ms / count : 0,
      };
    },
    compare(before, after) {
      return {
        p50DeltaMs: after.p50Ms - before.p50Ms,
        p95DeltaMs: after.p95Ms - before.p95Ms,
        p99DeltaMs: after.p99Ms - before.p99Ms,
        maxDeltaMs: after.maxMs - before.maxMs,
        hitchReductionPct: before.hitchRatio ? 100 * (1 - after.hitchRatio / before.hitchRatio) : 0,
        speedupP95: after.p95Ms ? before.p95Ms / after.p95Ms : (before.p95Ms ? Infinity : 1),
      };
    },
  };
}

// The compilation root holds only the selected drawables. Inherit their render
// data and preserve the live graph, including visibility, parent and children.
function batchRoot(objects, camera) {
  const batch = new Group();
  batch.matrixWorldAutoUpdate = false;
  const layers = new Layers();
  layers.mask = camera?.layers?.mask ?? layers.mask;
  batch.layers.mask = layers.mask;
  batch.children = objects.map((object) => Object.assign(Object.create(object), {
    children: [], parent: batch, visible: true, frustumCulled: false, layers,
  }));
  return batch;
}

const clock = () => globalThis.performance?.now() ?? Date.now();
const interrupted = Symbol('warm-up interrupted');

async function withinTime(run, remainingMs, signal) {
  if (remainingMs <= 0 || signal?.aborted) return interrupted;
  let timer;
  let stop;
  const limit = new Promise((resolve) => {
    stop = () => resolve(interrupted);
    signal?.addEventListener('abort', stop, { once: true });
    if (Number.isFinite(remainingMs)) timer = setTimeout(stop, remainingMs);
  });
  try {
    return await Promise.race([run(), limit]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}

export async function warmFirstPaced({
  renderer, scene, camera, roots, budgetMs = 6, maxTotalMs = 15000,
  now = clock, yieldFrame = nextFrame, signal, onProgress, pacer,
} = {}) {
  const start = now();
  const { objects, skippedDuplicates } = signal?.aborted
    ? { objects: [], skippedDuplicates: 0 }
    : collectWarmTargets(roots ?? [scene]);
  const total = objects.length;
  const remaining = () => maxTotalMs - (now() - start);
  const metrics = pacer ?? createFramePacer();
  let compiled = 0;
  let failed = 0;
  let batches = 0;
  let maxBatchMs = 0;
  let budgetExceededBatches = 0;
  let cursor = 0;
  let size = 1;

  if (!signal?.aborted) onProgress?.(total ? 0 : 1, 'shaders');
  while (cursor < total && !signal?.aborted && remaining() > 0) {
    const list = objects.slice(cursor, cursor + size);
    const started = now();
    let finished = false;
    try {
      const batch = batchRoot(list, camera);
      const result = await withinTime(() => {
        const compile = typeof renderer?.compileAsync === 'function' ? renderer.compileAsync : renderer?.compile;
        if (typeof compile !== 'function') throw new TypeError('Renderer has no compile method');
        return compile.call(renderer, batch, camera, scene ?? batch);
      }, remaining(), signal);
      if (result !== interrupted) {
        compiled += list.length;
        finished = true;
      }
    } catch {
      failed += list.length;
      finished = true;
    }

    const duration = Math.max(0, now() - started);
    metrics.record(duration);
    batches++;
    maxBatchMs = Math.max(maxBatchMs, duration);
    if (duration > budgetMs) budgetExceededBatches++;
    if (!finished) break;
    cursor += list.length;
    onProgress?.(cursor / total, 'shaders');
    if (cursor === total || signal?.aborted || remaining() <= 0) break;

    size = Math.max(1, Math.min(32, size * 2, Math.floor(budgetMs * list.length / Math.max(0.1, duration))));
    if (await withinTime(yieldFrame, remaining(), signal) === interrupted) break;
  }

  const aborted = Boolean(signal?.aborted);
  return {
    compiled, skippedDuplicates, batches, failed, aborted, elapsedMs: Math.max(0, now() - start),
    maxBatchMs, budgetExceededBatches, settled: !aborted && compiled === total,
  };
}
