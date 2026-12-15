// The KTX2 loader, its probe, and the chip's compressed-format detection,
// kept in one place so gltf.js and textures.js can both reach it without
// importing each other.
//
//   COMPRESSED: the extension names three checks for GPU-compressed textures
//   probeRenderer(doc) → { extensions: { has, get } }: a throwaway WebGL
//                              context that reports which of those the chip
//                              has, then lets go
//   textureFormats(renderer) → { bc, astc, etc2 }: the compressed formats a
//                              renderer will accept for UASTC transcoding
//   detectSupport(ktx2, renderer, { timeoutMs }) → Promise<ktx2>: read the
//                              chip's formats into a KTX2Loader, waiting for
//                              a node renderer's init() where needed
//   ktx2Loader({ renderer }) → Promise<KTX2Loader>: the shared loader, made
//                              once, transcoder fetched on first decode
//   whenKtx2(fn): call fn(loader) as soon as the KTX2Loader exists, or at
//                              once if it already does

import { basisUp } from './wasmDecoders.js';
import { makeCanvas } from '../canvas';

let ktx2 = null; // the KTX2Loader, once something has needed it
let ktx2Pending = null;
let detectedWith = null; // the renderer the KTX2 support was read from

const ktx2Subscribers = [];

// Call fn(loader) the moment the KTX2Loader is made, or at once if it's
// already there.
export function whenKtx2(fn) {
  if (ktx2) fn(ktx2);
  else ktx2Subscribers.push(fn);
}

// What the graphics chip can take GPU-compressed textures as, read the way
// three's KTX2Loader reads it from a renderer, from any object with
// `extensions.has(name)` (a renderer, or the probe below).
// (the chip that will draw: the high-performance one; its formats are read
// at once and the context let go, so a probe never holds one of the
// browser's few live contexts)
export const COMPRESSED = ['WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_etc1', 'WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_bptc', 'EXT_texture_compression_rgtc', 'WEBGL_compressed_texture_pvrtc', 'WEBKIT_WEBGL_compressed_texture_pvrtc'];
export function probeRenderer(doc = typeof document !== 'undefined' ? document : null) {
  let gl = null;
  try {
    const canvas = doc ? doc.createElement('canvas') : makeCanvas(1, 1);
    const ask = { failIfMajorPerformanceCaveat: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl2', ask) ?? canvas.getContext('webgl', ask);
  } catch {
    gl = null;
  }
  const got = new Map(COMPRESSED.map((name) => [name, gl ? (gl.getExtension(name) ?? null) : null]));
  try {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    /* let go by the page's end instead */
  }
  const get = (name) => got.get(name) ?? null;
  return { isWebGPURenderer: false, extensions: { has: (name) => Boolean(get(name)), get } };
}

// (lane N4) The compressed formats a chip takes that UASTC transcodes to
// (three's KTX2Loader: ASTC 4×4, BC7, ETC2-EAC), from the renderer the
// way the loader reads it (its features on the node renderer, its
// extensions on WebGL), so the level loader asks for a UASTC row only where
// it will not be decoded to raw RGBA. No renderer, none known.
//   textureFormats(renderer) → { bc, astc, etc2 }
export function textureFormats(renderer = null) {
  if (!renderer) return { bc: false, astc: false, etc2: false };
  if (typeof renderer.hasFeature === 'function' && renderer.isWebGPURenderer) {
    return { bc: renderer.hasFeature('texture-compression-bc'), astc: renderer.hasFeature('texture-compression-astc'), etc2: renderer.hasFeature('texture-compression-etc2') };
  }
  const has = (n) => Boolean(renderer.extensions?.has?.(n));
  return { bc: has('EXT_texture_compression_bptc'), astc: has('WEBGL_compressed_texture_astc'), etc2: has('WEBGL_compressed_texture_etc') };
}

// The chip's formats read into the KTX2 loader. A node renderer answers
// from its device, which three (r186) has only once init() has resolved,
// and throws before; so one not yet up is waited for, within `timeoutMs`
// (three's init() hands back the promise already running, so asking again
// starts nothing, as its own detectSupportAsync did). A throw is a named
// KTX2SupportError, never an unhandled one.
//   detectSupport(ktx2, renderer, { timeoutMs }) → Promise<ktx2>
export async function detectSupport(k, renderer, { timeoutMs = 10000 } = {}) {
  let timer = null;
  try {
    if (typeof renderer?.hasInitialized === 'function' && renderer.hasInitialized() === false) {
      const late = new Promise((_, no) => (timer = setTimeout(() => no(new Error(`the renderer did not come up in ${timeoutMs} ms`)), timeoutMs)));
      await Promise.race([renderer.init(), late]);
    }
    k.detectSupport(renderer);
    return k;
  } catch (e) {
    const named = new Error(`ktx2: the chip's texture formats could not be read (${e?.message ?? e})`, { cause: e });
    named.name = 'KTX2SupportError';
    throw named;
  } finally {
    clearTimeout(timer);
  }
}

// The KTX2 loader, made and attached the first time it's needed; its
// transcoder (three's basis_transcoder.js and .wasm, bundled by Vite from
// three's own URL) only downloads on the first texture it decodes.
// The transcoder is brought up (fetched and compiled on the main thread,
// wasmDecoders.js's basisUp) before the loader is handed out, so a
// transcoder that can't be had is a named WasmError here and not a texture
// waiting for a worker that never answers; and a loader that failed so is
// let go, the next ask making another. The chip's formats are read the same
// way (detectSupport above): a renderer not yet up is waited for, and one
// that can't say is a named error and another try on the next ask.
export function ktx2Loader({ renderer = null } = {}) {
  if (!ktx2Pending) {
    ktx2Pending = import('three/examples/jsm/loaders/KTX2Loader.js')
      .then(async ({ KTX2Loader }) => {
        const k = new KTX2Loader();
        k.setWorkerLimit(Math.max(1, Math.min(2, (navigator?.hardwareConcurrency ?? 2) - 1)));
        try {
          await detectSupport(k, renderer ?? probeRenderer());
          // (what UASTC and ETC1S will be transcoded to on this chip, said once in development)
          if (import.meta.env?.DEV) console.info('KTX2 targets', JSON.stringify(k.workerConfig));
          await basisUp(k);
        } catch (e) {
          k.dispose();
          throw e;
        }
        ktx2 = k;
        detectedWith = renderer;
        for (const fn of ktx2Subscribers) fn(k);
        ktx2Subscribers.length = 0;
        return ktx2;
      })
      .catch((e) => {
        ktx2Pending = null;
        throw e;
      });
  }
  return ktx2Pending.then(async (k) => {
    if (renderer && detectedWith !== renderer) {
      // (one that can't say rejects this ask alone; the next asks again)
      await detectSupport(k, renderer);
      detectedWith = renderer;
    }
    return k;
  });
}
