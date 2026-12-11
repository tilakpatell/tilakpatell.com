// The film behind an entry cutscene, decoded in the worker as it plays (docs/architecture/
// cutscenes.md). Each clip is one H.264 file in Annex B, fetched whole and cut into its frames by
// lib/cutscene/annexb.js’s accessUnits, and given its own WebCodecs decoder. The clip playing is
// kept AHEAD frames ahead of the frame last asked for; a clip primed before it plays (each that may
// follow the one playing) has only its first PRIMED out and waiting, enough for a cut to land on its
// frame, so the clips waiting hold few frames between them. A clip that loops (the hold) is fed
// round into its next pass before the seam, from its key frame again, so the seam is decoded ahead
// like any other frame. An outro can be decoded ahead to its skip point too, once a skip may come,
// so a skip lands on its frame; it keeps its first frames as well, and when it then plays from its
// start the decoder goes back to its key frame (it has no other) for the frames between.
//
// A frame is known by the order it came out in, which is the order it is shown in (a decoder puts
// frames that came in out of order back in order), and given back stamped with its own time in the
// clip: the ship is posed from that time, so the ship and the scenery never drift apart. A clip
// begun, or asked for a frame well past the last (a skip), gives nothing till the frame asked for
// is out: the stage keeps the picture it has, and never races through the frames between.
//
// A film that stops is said so, never waited on: a decode error, a clip that has not its first
// frames out in PRIME_MS of its bytes coming in, or a clip playing that gives no frame due for STALL_S of its own time
// (`film-stalled`), each rejects the clip’s prime and calls onError, and frameAt gives null after.
//
// Exports:
//   AHEAD = 8, PRIMED = 3 (frames); PRIME_MS = 2000; STALL_S = 1
//   createFilm({ base, index, small, loops, decoder, fetch, onError }) → film
//     base: the URL the world’s films are under (`/films/cutscenes/hogwarts/`)
//     index: { [clipId]: the clip’s index, <clip>.json: { fps, frames, codec, … } }
//     small: the 720p copy, <clip>-sm.h264, for tablets and the lower tiers (its frames are cut
//       from its own bytes, so it needs no index of its own)
//     loops: the ids of the clips that go round; decoder: WebCodecs’ VideoDecoder, or one shaped so
//     onError(clipId, error): a clip failed, whenever it does (error.message `film-stalled` for a
//       stall), its prime long settled or not
//   film.prime(clipId) → Promise: the clip fetched and its first PRIMED frames out; rejects if it
//     fails first
//   film.ahead(clipId, t): the clip, not yet playing, decoded ahead to t seconds in, and PRIMED
//     frames from there kept (an outro’s skip point, once the world is ready)
//   film.frameAt(clipId, t) → VideoFrame | null: the newest frame out at or before t seconds into
//     the clip, now the caller’s to close; those before it are closed, never to be shown. Null if
//     none has come since the last given, while a begun clip or a skip waits for its frame, or once
//     the clip has failed. An unprimed clip is primed now.
//   film.drop(clipId): every frame it holds closed, and its decoder
//   film.dispose(): every clip dropped

import { accessUnits } from '../../lib/cutscene/annexb';

export const AHEAD = 8;
export const PRIMED = 3;
export const PRIME_MS = 2000;
export const STALL_S = 1;

const US = 1e6;
// (each frame of a time gets its own frame, not the one before it, despite the float error in t × fps)
const EPSILON = 1e-6;
// (a frame asked for more than this past the last asked is a jump, a skip, not the film playing on)
const JUMP = 2;

const stalled = () => new Error('film-stalled');

export function createFilm({ base, index, small = false, loops = [], decoder: Decoder = globalThis.VideoDecoder, fetch = (...a) => globalThis.fetch(...a), onError = null }) {
  const clips = new Map();

  const stampOf = (c, n) => Math.round(((n % c.count) * US) / c.info.fps);
  const frameOf = (c, t) => Math.min(c.count - 1, Math.max(0, Math.floor(t * c.info.fps + EPSILON)));
  const playing = (c) => c.asked >= 0;
  const holds = (c, n) => c.held.some((h) => h.n === n);

  // every frame it holds closed, and nothing more from its decoder
  function shut(c) {
    clearTimeout(c.timer);
    for (const h of c.held) h.frame.close();
    c.held.length = 0;
    if (c.decoder && c.decoder.state !== 'closed') c.decoder.close();
  }

  function fail(c, error) {
    if (c.failed || c.gone) return;
    c.failed = error instanceof Error ? error : new Error(String(error));
    shut(c);
    c.reject(c.failed);
    onError?.(c.id, c.failed);
  }

  // a chunk in: the next in the stream, round to its key frame again past its end if it loops
  function feed(c) {
    const k = c.fed++;
    const u = c.units[k % c.count];
    c.decoder.decode(new EncodedVideoChunk({ type: u.key ? 'key' : 'delta', timestamp: stampOf(c, k), data: c.bytes.subarray(u.offset, u.offset + u.length) }));
  }

  // how far the stream is to be decoded: AHEAD past the frame asked for once it plays; till then its
  // first PRIMED, and as far as its skip point’s window once that is asked for
  function goal(c) {
    const g = playing(c) ? c.asked + 1 + AHEAD : c.skip != null && !c.skipOut ? c.skip + PRIMED : PRIMED;
    return c.loop ? g : Math.min(g, c.count);
  }

  // whether a frame that comes out is kept: not shown or held already, and the skip point’s window,
  // a clip’s first PRIMED before it plays, or, playing, any ahead of it (from the frame asked for,
  // while it waits for that one) but those of a skip-ahead still coming in as it began
  function keeps(c, n) {
    if (n <= c.shown || holds(c, n)) return false;
    if (c.skip != null && n >= c.skip && n < c.skip + PRIMED) return true;
    if (!playing(c)) return n < PRIMED;
    return n >= (c.catching ? c.asked : 0) && n <= c.asked + 2 * AHEAD;
  }

  // a frame the clip playing needs has gone by in the stream and was let go (the frames between an
  // outro’s first and its skip point, when it plays from its start after all)
  function passed(c) {
    const to = Math.min(c.asked + AHEAD, c.out - 1);
    for (let n = Math.max(c.asked, c.shown + 1); n <= to; n++) if (!holds(c, n)) return true;
    return false;
  }

  // back to the key frame the pass begins on (each pass begins on the clip’s one key frame), the
  // decoder emptied and fed again from there; frames that come out again already held are let go
  function rewind(c) {
    const from = Math.max(c.asked, c.shown + 1);
    c.decoder.reset();
    c.decoder.configure(c.config);
    c.fed = c.out = c.loop ? Math.floor(from / c.count) * c.count : 0;
    c.flushed = false;
  }

  // fed up to goal(c); a decoder that holds frames back is given more while it owes one; a clip
  // that doesn’t loop flushed at its end, so its last frames come out
  function pump(c) {
    if (!c.decoder || c.failed || c.gone || c.decoder.state === 'closed') return;
    if (playing(c) && passed(c)) rewind(c);
    const limit = c.loop ? Infinity : c.count;
    const want = goal(c);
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
    if (c.skip != null && n >= Math.min(c.skip + PRIMED, c.count) - 1) c.skipOut = true;
    if (!keeps(c, n)) frame.close();
    else {
      const stamp = stampOf(c, n);
      // (a decoder gives a frame the time of the chunk it came in, which for a frame put back in
      // order is another frame’s: stamped again with its own, which shares the picture)
      c.held.push({ n, frame: frame.timestamp === stamp ? frame : restamp(frame, stamp) });
      c.held.sort((a, b) => a.n - b.n);
    }
    if (!c.primed && c.out >= Math.min(PRIMED, c.count)) {
      c.primed = true;
      clearTimeout(c.timer);
      c.resolve();
    }
    pump(c);
  }

  async function load(c) {
    if (!c.info) throw new Error(`no index for ${c.id}`);
    const res = await fetch(`${base}${c.id}${small ? '-sm' : ''}.h264`);
    if (!res.ok) throw new Error(`${c.id}: ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (c.gone || c.failed) return;
    const units = accessUnits(bytes);
    if (!units.length || !units[0].key) throw new Error(`${c.id}: no key frame to begin on`);
    Object.assign(c, { bytes, units, count: units.length, config: { codec: c.info.codec, optimizeForLatency: true } });
    if (c.skip != null) c.skip = Math.min(c.skip, c.count - 1);
    c.decoder = new Decoder({ output: (frame) => took(c, frame), error: (e) => fail(c, e) });
    c.decoder.ondequeue = () => pump(c);
    c.decoder.configure(c.config);
    // (a clip whose bytes are in but hasn’t its first frames out in PRIME_MS would hold the scene: it
    // is stalled. Its fetch is not counted: a slow one is the first clip’s cap, the overlay’s, or a
    // later clip’s stall as it plays.)
    c.timer = setTimeout(() => c.primed || fail(c, stalled()), PRIME_MS);
    pump(c);
  }

  function open(id) {
    let c = clips.get(id);
    if (c) return c;
    const info = index[id];
    c = { id, info, loop: loops.includes(id), count: info?.frames ?? 1, config: null, bytes: null, units: null, decoder: null, fed: 0, out: 0, held: [], asked: -1, shown: -1, pass: 0, last: -1, catching: false, skip: null, skipOut: false, waitFrom: null, flushed: false, primed: false, failed: null, gone: false, timer: null };
    c.ready = new Promise((resolve, reject) => Object.assign(c, { resolve, reject }));
    c.ready.catch(() => {}); // (prime’s caller hears it; frameAt goes by c.failed)
    clips.set(id, c);
    load(c).catch((e) => fail(c, e));
    return c;
  }

  function ahead(id, t) {
    const c = open(id);
    if (c.failed || c.skip != null || playing(c) || !c.info) return;
    c.skip = frameOf(c, t);
    pump(c);
  }

  function frameAt(id, t) {
    const c = open(id);
    if (c.failed) return null;
    const i = frameOf(c, t);
    // (a clip that loops, asked for an earlier frame than the last: it has gone round)
    if (c.loop && i < c.last) c.pass += 1;
    c.last = i;
    const asked = c.pass * c.count + i;
    // (begun, or asked well past where it was: nothing till the frame asked for is out)
    if (c.asked < 0 || asked > c.asked + JUMP) {
      c.catching = true;
      c.waitFrom = null;
    }
    c.asked = Math.max(c.asked, asked);
    pump(c);
    let best = null;
    if (c.catching) {
      while (c.held.length && c.held[0].n < c.asked) c.held.shift().frame.close();
      if (c.held[0]?.n === c.asked) best = c.held.shift();
    } else {
      while (c.held.length && c.held[0].n <= c.asked) {
        best?.frame.close();
        best = c.held.shift();
      }
    }
    if (best) {
      c.shown = best.n;
      c.catching = false;
      c.waitFrom = null;
      return best.frame;
    }
    // (a frame due and none to give for STALL_S of the clip’s own time: the film has stalled)
    if (c.asked > c.shown) {
      if (c.waitFrom == null) c.waitFrom = c.asked;
      else if (c.asked - c.waitFrom >= c.info.fps * STALL_S) fail(c, stalled());
    }
    return null;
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
    ahead,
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
