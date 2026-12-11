import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AHEAD, PRIMED, PRIME_MS, createFilm } from './film';

// An Annex B stream of n frames, as ffmpeg writes the films: each an access unit delimiter and then
// one slice, the first an IDR (lib/cutscene/annexb.js cuts it where the delimiters are)
const unit = (key) => [0, 0, 0, 1, 0x09, 0xf0, 0, 0, 0, 1, key ? 0x65 : 0x41, 0x88, 0x84];
const stream = (n) => new Uint8Array(Array.from({ length: n }, (_, i) => unit(i === 0)).flat());

const FPS = 24;
const at = (i) => Math.round((i * 1e6) / FPS);
const index = (id, frames) => ({ id, fps: FPS, frames, width: 1920, height: 1080, codec: 'avc1.640028', units: [], sky: `${id}-sky.webp` });

// WebCodecs’ decoder as a stand-in: each chunk comes out a frame a moment later, in order, with the
// chunk’s timestamp and a close(), and then leaves its queue (as Chrome’s does). `failAt` makes that
// chunk an error, as a corrupt one is; `hold` keeps that many frames back till more come in, as a
// decoder putting B-frames in order does; `stamps` gives each the time of another chunk, as a
// frame put back in order has; from chunk `stopAt` on nothing comes out, as a decoder that hangs;
// reset() lets go of what is in it, as WebCodecs’ does
function fakeDecoder({ failAt = null, hold = 0, stamps = false, stopAt = Infinity } = {}) {
  const made = [];
  class Decoder {
    constructor({ output, error }) {
      this.output = output;
      this.error = error;
      this.state = 'unconfigured';
      this.chunks = [];
      this.inbox = [];
      this.frames = [];
      this.decodeQueueSize = 0;
      this.gen = 0;
      this.resets = 0;
      made.push(this);
    }
    configure(config) {
      this.config = config;
      this.state = 'configured';
    }
    emit(chunk) {
      const frame = { timestamp: chunk.timestamp + (stamps ? 1 : 0), closed: false, close: vi.fn(() => (frame.closed = true)) };
      this.frames.push(frame);
      this.output(frame);
    }
    decode(chunk) {
      const n = this.chunks.push(chunk) - 1;
      this.decodeQueueSize += 1;
      const gen = this.gen;
      queueMicrotask(() => {
        if (this.state === 'closed' || gen !== this.gen || n >= stopAt) return;
        if (n === failAt) {
          this.state = 'closed';
          this.error(new Error('decode failed'));
          return;
        }
        this.inbox.push(chunk);
        while (this.inbox.length > hold) this.emit(this.inbox.shift());
        this.decodeQueueSize -= 1;
        this.ondequeue?.();
      });
    }
    flush() {
      return new Promise((resolve) =>
        queueMicrotask(() => {
          while (this.state !== 'closed' && this.inbox.length) this.emit(this.inbox.shift());
          resolve();
        }),
      );
    }
    reset() {
      this.gen += 1;
      this.resets += 1;
      this.inbox = [];
      this.decodeQueueSize = 0;
      this.state = 'unconfigured';
    }
    close() {
      this.state = 'closed';
    }
  }
  return { Decoder, made };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function film({ frames = 40, loops = [], ...odd } = {}) {
  const { Decoder, made } = fakeDecoder(odd);
  const fetch = vi.fn(async (url) => ({ ok: true, status: 200, arrayBuffer: async () => stream(frames).buffer, url }));
  const onError = vi.fn();
  const f = createFilm({ base: '/films/cutscenes/hogwarts/', index: { 'dive-in': index('dive-in', frames), 'dive-hold': index('dive-hold', frames) }, loops, decoder: Decoder, fetch, onError });
  return { film: f, made, fetch, onError };
}
// (the film’s own times, as the clock asks for them: frame i is at i / FPS seconds)
const t = (i) => i / FPS;

describe('the film', () => {
  // (EncodedVideoChunk is WebCodecs’ and Node has none: a stand-in that keeps what it was made with)
  beforeEach(() => {
    vi.stubGlobal(
      'EncodedVideoChunk',
      class {
        constructor(init) {
          Object.assign(this, init);
        }
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  // (three, not eight: each clip that may follow holds its few, the one playing decodes AHEAD)
  it('primes a clip’s first three frames', async () => {
    const { film: f, made, fetch } = film();
    await f.prime('dive-in');
    expect(PRIMED).toBe(3);
    expect(fetch).toHaveBeenCalledWith('/films/cutscenes/hogwarts/dive-in.h264');
    const [d] = made;
    expect(d.config.codec).toBe('avc1.640028');
    expect(d.chunks.map((c) => c.type)).toEqual(['key', 'delta', 'delta']);
    expect(d.chunks.map((c) => c.timestamp)).toEqual([0, 1, 2].map(at));
    expect(d.frames).toHaveLength(PRIMED);
    expect(d.frames.some((frame) => frame.closed)).toBe(false);
    // (each clip that may follow primed as early, by a decoder of its own)
    await f.prime('dive-hold');
    expect(made).toHaveLength(2);
    expect(made[1].frames).toHaveLength(PRIMED);
  });

  it('gives the frame at a time, decoding ahead', async () => {
    const { film: f, made } = film();
    await f.prime('dive-in');
    const [d] = made;
    const first = f.frameAt('dive-in', 0);
    expect(first.timestamp).toBe(0);
    await settle();
    expect(AHEAD).toBe(8);
    expect(d.chunks).toHaveLength(1 + AHEAD); // (the frame asked for and eight beyond it, once it plays)
    // two frames on: frame 2, the one passed over closed and never given
    const third = f.frameAt('dive-in', t(2));
    expect(third.timestamp).toBe(at(2));
    expect(d.frames[1].closed).toBe(true);
    expect(third.closed).toBe(false); // (the caller’s to close, once it is drawn)
    expect(first.closed).toBe(false);
    expect(f.frameAt('dive-in', t(2.5))).toBeNull(); // (still frame 2: given already)
    await settle();
    expect(d.chunks).toHaveLength(2 + 1 + AHEAD);
    for (let i = 3; i < 12; i++) {
      expect(f.frameAt('dive-in', t(i)).timestamp).toBe(at(i));
      await settle();
    }
  });

  // (a cut onto a clip, or a skip, never fast-forwards through the frames between)
  it('holds a begun clip, or a skip, till the frame asked for is out, never racing through those between', async () => {
    const { film: f, made } = film();
    await f.prime('dive-in');
    const [d] = made;
    // begun a second in: frames 0 … 2 are out, and none of them is given
    expect(f.frameAt('dive-in', 1)).toBeNull();
    await settle();
    const due = f.frameAt('dive-in', 1);
    expect(due.timestamp).toBe(at(24));
    expect(d.frames.slice(0, 24).every((frame) => frame.closed)).toBe(true);
    await settle();
    expect(f.frameAt('dive-in', t(25)).timestamp).toBe(at(25));
    // and a jump while playing (a skip): nothing till frame 36 is out, then frame 36
    expect(f.frameAt('dive-in', t(36))).toBeNull();
    await settle();
    expect(f.frameAt('dive-in', t(36)).timestamp).toBe(at(36));
    expect(d.frames.slice(26, 36).every((frame) => frame.closed)).toBe(true);
  });

  it('goes round a clip that loops, its next pass decoded before the seam', async () => {
    const { film: f, made } = film({ frames: 12, loops: ['dive-hold'] });
    await f.prime('dive-hold');
    const [d] = made;
    expect(f.frameAt('dive-hold', 0).timestamp).toBe(0);
    for (let i = 1; i < 12; i++) {
      await settle();
      expect(f.frameAt('dive-hold', t(i)).timestamp).toBe(at(i));
    }
    // (the pass after it begins again at its key frame, its times the clip’s own)
    expect(d.chunks[12].type).toBe('key');
    expect(d.chunks.slice(12).map((c) => c.timestamp)).toEqual(d.chunks.slice(12).map((_, i) => at(i)));
    const round = f.frameAt('dive-hold', t(1));
    expect(round.timestamp).toBe(at(1));
    expect(d.frames[12].closed).toBe(true); // (the next pass’s first, passed over)
  });

  // (as the films are made: x264’s B-frames, put back in order by the decoder, two frames late)
  it('feeds a decoder that holds frames back, and stamps each frame with its own time', async () => {
    vi.stubGlobal(
      'VideoFrame',
      class {
        constructor(of, { timestamp }) {
          Object.assign(this, { of, timestamp, closed: false, close: vi.fn(() => (this.closed = true)) });
        }
      },
    );
    const { film: f, made } = film({ hold: 2, stamps: true });
    await f.prime('dive-in');
    const [d] = made;
    expect(d.frames).toHaveLength(PRIMED);
    expect(d.chunks).toHaveLength(PRIMED + 2);
    expect(d.frames.every((frame) => frame.closed)).toBe(true); // (each made again with its own time, sharing its picture)
    const first = f.frameAt('dive-in', 0);
    expect(first.timestamp).toBe(0);
    expect(first.of).toBe(d.frames[0]);
    await settle();
    expect(d.chunks.length).toBeLessThanOrEqual(1 + AHEAD + 2);
    expect(f.frameAt('dive-in', t(2)).timestamp).toBe(at(2));
    await settle();
    expect(f.frameAt('dive-in', t(4)).timestamp).toBe(at(4));
  });

  // (once the world is ready a skip may come, and lands on its frame)
  it('decodes an outro ahead to its skip point, keeping its first frames and those from there on', async () => {
    const { film: f, made } = film({ frames: 84 });
    await f.prime('dive-in');
    const [d] = made;
    f.ahead('dive-in', 3); // (3.5 s, less the clock’s skipTail: frame 72)
    await settle();
    expect(d.chunks).toHaveLength(72 + PRIMED);
    expect(d.frames.slice(0, PRIMED).some((frame) => frame.closed)).toBe(false);
    expect(d.frames.slice(PRIMED, 72).every((frame) => frame.closed)).toBe(true);
    expect(d.frames.slice(72).some((frame) => frame.closed)).toBe(false);
    // the skip: frame 72 at once
    expect(f.frameAt('dive-in', 3).timestamp).toBe(at(72));
    expect(d.frames.slice(0, PRIMED).every((frame) => frame.closed)).toBe(true);
  });

  it('an outro that plays from its start after all goes back to its key frame for the frames between', async () => {
    const { film: f, made } = film({ frames: 84 });
    await f.prime('dive-in');
    const [d] = made;
    f.ahead('dive-in', 3);
    await settle();
    expect(f.frameAt('dive-in', 0).timestamp).toBe(0); // (its first, kept)
    expect(d.resets).toBe(1);
    expect(d.chunks.at(-1 - AHEAD).type).toBe('key'); // (fed again from its key frame)
    await settle();
    for (let i = 1; i < 12; i++) {
      expect(f.frameAt('dive-in', t(i)).timestamp).toBe(at(i));
      await settle();
    }
    expect(d.resets).toBe(1);
    // (and the skip point’s frames still held, should a skip come now)
    expect(d.frames.slice(72, 72 + PRIMED).some((frame) => frame.closed)).toBe(false);
  });

  it('closes every frame of a dropped clip', async () => {
    const { film: f, made } = film();
    await f.prime('dive-in');
    f.frameAt('dive-in', 0).close();
    await settle();
    const [d] = made;
    f.drop('dive-in');
    await settle();
    expect(d.state).toBe('closed');
    expect(d.frames.length).toBeGreaterThanOrEqual(AHEAD);
    expect(d.frames.every((frame) => frame.closed)).toBe(true);
  });

  it('a decode error rejects prime and frameAt gives null', async () => {
    const { film: f, made, onError } = film({ failAt: 1 });
    await expect(f.prime('dive-in')).rejects.toThrow('decode failed');
    expect(f.frameAt('dive-in', 0)).toBeNull();
    expect(made[0].frames.every((frame) => frame.closed)).toBe(true);
    expect(onError).toHaveBeenCalledWith('dive-in', expect.objectContaining({ message: 'decode failed' }));
  });

  // (its prime long settled: only onError can say so, and the worker posts it as an error)
  it('a decode error after priming is said, not waited on', async () => {
    const { film: f, made, onError } = film({ failAt: 6 });
    await f.prime('dive-in');
    expect(onError).not.toHaveBeenCalled();
    const shown = f.frameAt('dive-in', 0);
    await settle();
    expect(onError).toHaveBeenCalledWith('dive-in', expect.objectContaining({ message: 'decode failed' }));
    expect(f.frameAt('dive-in', t(1))).toBeNull();
    // (every frame it held let go; the one given is the caller’s, as ever)
    expect(made[0].frames.filter((frame) => frame !== shown).every((frame) => frame.closed)).toBe(true);
    expect(shown.closed).toBe(false);
  });

  // (a film that stops is an error the page can fall back on, never a scene held up)
  it('a clip whose first frames are not out in two seconds is stalled', async () => {
    vi.useFakeTimers();
    const { film: f, onError } = film({ stopAt: 0 });
    const primed = f.prime('dive-in');
    primed.catch(() => {});
    await vi.advanceTimersByTimeAsync(PRIME_MS - 10);
    expect(onError).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20);
    await expect(primed).rejects.toThrow('film-stalled');
    expect(onError).toHaveBeenCalledWith('dive-in', expect.objectContaining({ message: 'film-stalled' }));
  });

  it('times its two seconds from the bytes in, not from the fetch’s start', async () => {
    vi.useFakeTimers();
    const { Decoder } = fakeDecoder();
    const late = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const fetch = vi.fn(async (url) => {
      await late(PRIME_MS * 2);
      return { ok: true, status: 200, arrayBuffer: async () => stream(40).buffer, url };
    });
    const onError = vi.fn();
    const f = createFilm({ base: '/films/cutscenes/hogwarts/', index: { 'dive-in': index('dive-in', 40) }, decoder: Decoder, fetch, onError });
    const primed = f.prime('dive-in');
    await vi.advanceTimersByTimeAsync(PRIME_MS * 2 + 50);
    await expect(primed).resolves.toBeUndefined();
    expect(onError).not.toHaveBeenCalled();
  });

  it('a clip playing that gives no frame due for a second of its time is stalled', async () => {
    const { film: f, onError } = film({ stopAt: 10 });
    await f.prime('dive-in');
    let i = 0;
    for (; i < 10; i++) {
      expect(f.frameAt('dive-in', t(i)).timestamp).toBe(at(i));
      await settle();
    }
    // (frame 9 the last: from frame 10 on, a frame is due and none comes)
    let last = i;
    for (; i < 10 + 2 * FPS && !onError.mock.calls.length; i++) {
      expect(f.frameAt('dive-in', t(i))).toBeNull();
      last = i;
      await settle();
    }
    expect(last).toBe(10 + FPS); // (a second of the clip’s time after frame 10 was due)
    expect(onError).toHaveBeenCalledWith('dive-in', expect.objectContaining({ message: 'film-stalled' }));
    expect(f.frameAt('dive-in', t(last + 1))).toBeNull();
  });

  it('a film that will not come rejects prime', async () => {
    const { film: f } = film();
    const missing = createFilm({ base: '/films/', index: { a: index('a', 4) }, decoder: fakeDecoder().Decoder, fetch: async () => ({ ok: false, status: 404 }) });
    await expect(missing.prime('a')).rejects.toThrow('404');
    await expect(f.prime('nowhere')).rejects.toThrow('no index');
  });
});
