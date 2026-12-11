// Whether this browser can play an entry cutscene (the design’s §9): a canvas it can hand to a
// worker and draw WebGL 2 on there, and a video decoder for the films’ H.264 that really decodes a
// frame, the fixture’s first (three frames of ffmpeg’s, 1.2 KB, inlined by the build). Asked once
// a visit and kept in sessionStorage (`tp-cutscene-can`), as the ship comes near a world with a
// scene (wayIn.js), so the answer is there by the press. Where it can’t, the way in is today’s.
//
//   canCutscene(opts?) → Promise<boolean>; opts, for the tests: { env (globalThis), store
//     ({ get(), set(v) } over sessionStorage), fixture (the bytes’ URL) }
//   CODEC: the films’ codec string (H.264 High, level 4.0: scripts/cutscene-film.mjs’s)

import FIXTURE from '../../lib/cutscene/fixtures/three.h264?url';
import { accessUnits } from '../../lib/cutscene/annexb';

export const CODEC = 'avc1.640028';
const KEY = 'tp-cutscene-can';
// ms the fixture’s first frame has to come out in
const DECODE_MS = 1500;

const session = {
  get: () => {
    try {
      return globalThis.sessionStorage?.getItem(KEY) ?? null;
    } catch {
      return null; // (storage refused: asked again next time)
    }
  },
  set: (v) => {
    try {
      globalThis.sessionStorage?.setItem(KEY, v);
    } catch {
      // (storage refused: the answer is kept for this page only)
    }
  },
};

// (WebGL 2 on an OffscreenCanvas here says it in a worker too: the browsers that have one have both)
function canDraw(env) {
  if (typeof env.OffscreenCanvas !== 'function' || typeof env.Worker !== 'function') return false;
  if (env.HTMLCanvasElement && !('transferControlToOffscreen' in env.HTMLCanvasElement.prototype)) return false;
  try {
    // (the chip the worker’s renderer asks for, as every context the site makes does: lib/gpu.test.js)
    const gl = new env.OffscreenCanvas(1, 1).getContext('webgl2', { powerPreference: 'high-performance' });
    if (!gl) return false;
    gl.getExtension?.('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

async function canDecode(env, fixture) {
  const Decoder = env.VideoDecoder;
  if (typeof Decoder !== 'function' || typeof env.EncodedVideoChunk !== 'function') return false;
  const { supported } = await Decoder.isConfigSupported({ codec: CODEC }).catch(() => ({ supported: false }));
  if (!supported) return false;
  const bytes = new Uint8Array(await (await env.fetch(fixture)).arrayBuffer());
  const first = accessUnits(bytes)[0];
  if (!first?.key) return false;
  return new Promise((resolve) => {
    let done = false;
    const end = (ok, frame = null) => {
      frame?.close?.();
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        if (decoder.state !== 'closed') decoder.close();
      } catch {
        // (closed already)
      }
      resolve(ok);
    };
    const timer = setTimeout(() => end(false), DECODE_MS);
    const decoder = new Decoder({ output: (frame) => end(true, frame), error: () => end(false) });
    try {
      decoder.configure({ codec: CODEC, optimizeForLatency: true });
      decoder.decode(new env.EncodedVideoChunk({ type: 'key', timestamp: 0, data: bytes.subarray(first.offset, first.offset + first.length) }));
      decoder.flush().catch(() => end(false));
    } catch {
      end(false);
    }
  });
}

async function ask({ env = globalThis, store = session, fixture = FIXTURE }) {
  const kept = store.get();
  if (kept === '1' || kept === '0') return kept === '1';
  let ok = false;
  try {
    ok = canDraw(env) && (await canDecode(env, fixture));
  } catch {
    ok = false;
  }
  store.set(ok ? '1' : '0');
  return ok;
}

let asked = null;
export function canCutscene(opts) {
  if (opts) return ask(opts);
  asked ??= ask({});
  return asked;
}
