// The film behind an entry cutscene, decoded in the worker as it plays (docs/architecture/
// cutscenes.md). Each clip is one H.264 file in Annex B, fetched whole and cut into its frames by
// lib/cutscene/annexb.js’s accessUnits, and given its own WebCodecs decoder, which is kept AHEAD
// frames ahead of the frame last asked for. A clip primed before it plays (each that may follow
// the one playing) has its first AHEAD frames decoded and waiting, so a cut lands on its frame.
// A clip that loops (the hold) is fed round into its next pass before the seam, from its key frame
// again, so the seam is decoded ahead like any other frame.
//
// A frame is known by the order it came out in, which is the order it is shown in (a decoder puts
// frames that came in out of order back in order), and given back stamped with its own time in the
// clip: the ship is posed from that time, so the ship and the scenery never drift apart.
//
// Exports:
//   AHEAD = 8
//   createFilm({ base, index, small, loops, decoder, fetch }) → film
//     base: the URL the world’s films are under (`/films/cutscenes/hogwarts/`)
//     index: { [clipId]: the clip’s index, <clip>.json: { fps, frames, codec, … } }
//     small: the 720p copy, <clip>-sm.h264, for tablets and the lower tiers (its frames are cut
//       from its own bytes, so it needs no index of its own)
//     loops: the ids of the clips that go round; decoder: WebCodecs’ VideoDecoder, or one shaped so
//   film.prime(clipId) → Promise: the clip fetched and its first AHEAD frames out; rejects if it
//     can’t be fetched or decoded
//   film.frameAt(clipId, t) → VideoFrame | null: the newest frame out at or before t seconds into
//     the clip, now the caller’s to close; those before it are closed, never to be shown. Null if
//     none has come since the last given (or the clip failed). An unprimed clip is primed now.
//   film.drop(clipId): every frame it holds closed, and its decoder
//   film.dispose(): every clip dropped

import { accessUnits } from '../../lib/cutscene/annexb';

export const AHEAD = 8;

const US = 1e6;
// (each frame of a time gets its own frame, not the one before it, despite the float error in t × fps)
const EPSILON = 1e-6;

export function createFilm({ base, index, small = false, loops = [], decoder: Decoder = globalThis.VideoDecoder, fetch = (...a) => globalThis.fetch(...a) }) {
  const clips = new Map();

  const stampOf = (c, n) => Math.round(((n % c.count) * US) / c.info.fps);

  // every frame it holds closed, and nothing more from its decoder
  function shut(c) {
    for (const h of c.held) h.frame.close();
    c.held.length = 0;
    if (c.decoder && c.decoder.state !== 'closed') c.decoder.close();
  }

  function fail(c, error) {
    if (c.failed || c.gone) return;
    c.failed = error instanceof Error ? error : new Error(String(error));
    shut(c);
    c.reject(c.failed);
  }

  // a chunk in: the next in the stream, round to its key frame again past its end if it loops
  function feed(c) {
    const k = c.fed++;
    const u = c.units[k % c.count];
    c.decoder.decode(new EncodedVideoChunk({ type: u.key ? 'key' : 'delta', timestamp: stampOf(c, k), data: c.bytes.subarray(u.offset, u.offset + u.length) }));
  }

  // fed up to AHEAD frames past the one asked for; a clip that doesn’t loop flushed at its end, so
  // its last frames come out
  function pump(c) {
    if (!c.decoder || c.failed || c.gone || c.decoder.state === 'closed') return;
    const limit = c.loop ? Infinity : c.count;
    const want = c.asked + 1 + AHEAD;
    while (c.fed < limit && c.fed < want) feed(c);
    // (a decoder holds a frame or two back to put them in order, or to decode on several threads:
    // one that has taken all it was given and still owes a wanted frame is given another, as long as
    // it owes fewer than AHEAD)
    if (c.fed < limit && c.out < want && c.decoder.decodeQueueSize === 0 && c.fed - c.out < AHEAD) feed(c);
    if (c.fed >= limit && !c.flushed) {
      c.flushed = true;
      c.decoder.flush().catch(() => {});
    }
  }

  function took(c, frame) {
    if (c.gone || c.failed) return void frame.close();
    const n = c.out++;
    const stamp = stampOf(c, n);
    // (a decoder gives a frame the time of the chunk it came in, which for a frame put back in order
    // is another frame’s: stamped again with its own, which shares the picture)
    const own = frame.timestamp === stamp ? frame : restamp(frame, stamp);
    if (n <= c.shown) own.close();
    else c.held.push({ n, frame: own });
    if (!c.primed && c.out >= Math.min(AHEAD, c.count)) {
      c.primed = true;
      c.resolve();
    }
    pump(c);
  }

  async function load(c) {
    if (!c.info) throw new Error(`no index for ${c.id}`);
    const res = await fetch(`${base}${c.id}${small ? '-sm' : ''}.h264`);
    if (!res.ok) throw new Error(`${c.id}: ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (c.gone) return;
    const units = accessUnits(bytes);
    if (!units.length || !units[0].key) throw new Error(`${c.id}: no key frame to begin on`);
    Object.assign(c, { bytes, units, count: units.length });
    c.decoder = new Decoder({ output: (frame) => took(c, frame), error: (e) => fail(c, e) });
    c.decoder.ondequeue = () => pump(c);
    c.decoder.configure({ codec: c.info.codec, optimizeForLatency: true });
    pump(c);
  }

  function open(id) {
    let c = clips.get(id);
    if (c) return c;
    const info = index[id];
    c = { id, info, loop: loops.includes(id), count: info?.frames ?? 1, bytes: null, units: null, decoder: null, fed: 0, out: 0, held: [], asked: -1, shown: -1, pass: 0, last: -1, flushed: false, primed: false, failed: null, gone: false };
    c.ready = new Promise((resolve, reject) => Object.assign(c, { resolve, reject }));
    c.ready.catch(() => {}); // (prime’s caller hears it; frameAt goes by c.failed)
    clips.set(id, c);
    load(c).catch((e) => fail(c, e));
    return c;
  }

  function frameAt(id, t) {
    const c = open(id);
    if (c.failed) return null;
    const i = Math.min(c.count - 1, Math.max(0, Math.floor(t * c.info.fps + EPSILON)));
    // (a clip that loops, asked for an earlier frame than the last: it has gone round)
    if (c.loop && i < c.last) c.pass += 1;
    c.last = i;
    c.asked = Math.max(c.asked, c.pass * c.count + i);
    pump(c);
    let best = null;
    while (c.held.length && c.held[0].n <= c.asked) {
      best?.frame.close();
      best = c.held.shift();
    }
    if (!best) return null;
    c.shown = best.n;
    return best.frame;
  }

  function drop(id) {
    const c = clips.get(id);
    if (!c) return;
    c.gone = true;
    clips.delete(id);
    shut(c);
    c.reject(new Error(`${id}: dropped`));
  }

  return {
    prime: (id) => open(id).ready,
    frameAt,
    drop,
    dispose() {
      for (const id of [...clips.keys()]) drop(id);
    },
  };
}

function restamp(frame, timestamp) {
  const own = new VideoFrame(frame, { timestamp });
  frame.close();
  return own;
}
