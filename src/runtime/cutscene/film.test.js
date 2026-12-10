import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AHEAD, createFilm } from './film';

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
// decoder putting B-frames in order does, and `stamps` gives each the time of another chunk, as a
// frame put back in order has
function fakeDecoder({ failAt = null, hold = 0, stamps = false } = {}) {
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
      queueMicrotask(() => {
        if (this.state === 'closed') return;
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
  const f = createFilm({ base: '/films/cutscenes/hogwarts/', index: { 'dive-in': index('dive-in', frames), 'dive-hold': index('dive-hold', frames) }, loops, decoder: Decoder, fetch });
  return { film: f, made, fetch };
}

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
  afterEach(() => vi.unstubAllGlobals());

  it('primes a clip’s first eight frames', async () => {
    const { film: f, made, fetch } = film();
    await f.prime('dive-in');
    expect(AHEAD).toBe(8);
    expect(fetch).toHaveBeenCalledWith('/films/cutscenes/hogwarts/dive-in.h264');
    const [d] = made;
    expect(d.config.codec).toBe('avc1.640028');
    expect(d.chunks.map((c) => c.type)).toEqual(['key', ...Array(7).fill('delta')]);
    expect(d.chunks.map((c) => c.timestamp)).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map(at));
    expect(d.frames).toHaveLength(8);
    expect(d.frames.some((frame) => frame.closed)).toBe(false);
    // (each clip that may follow primed as early, by a decoder of its own)
    await f.prime('dive-hold');
    expect(made).toHaveLength(2);
    expect(made[1].frames).toHaveLength(8);
  });

  it('gives the frame at a time, decoding ahead', async () => {
    const { film: f, made } = film();
    await f.prime('dive-in');
    const [d] = made;
    const first = f.frameAt('dive-in', 0);
    expect(first.timestamp).toBe(0);
    await settle();
    expect(d.chunks).toHaveLength(1 + AHEAD); // (the frame asked for and eight beyond it)
    // a quarter of a second in: frame 6, those passed over closed and never given
    const sixth = f.frameAt('dive-in', 0.25);
    expect(sixth.timestamp).toBe(at(6));
    expect(d.frames.slice(1, 6).every((frame) => frame.closed)).toBe(true);
    expect(sixth.closed).toBe(false); // (the caller’s to close, once it is drawn)
    expect(first.closed).toBe(false);
    expect(f.frameAt('dive-in', 0.26)).toBeNull(); // (still frame 6: given already)
    await settle();
    expect(d.chunks).toHaveLength(6 + 1 + AHEAD);
    // past what has come out, the newest there is, and the decoder fed on
    const later = f.frameAt('dive-in', 1);
    expect(later.timestamp).toBe(at(14));
    await settle();
    expect(d.chunks).toHaveLength(24 + 1 + AHEAD);
    expect(f.frameAt('dive-in', 1).timestamp).toBe(at(24));
  });

  it('goes round a clip that loops, its next pass decoded before the seam', async () => {
    const { film: f, made } = film({ frames: 12, loops: ['dive-hold'] });
    await f.prime('dive-hold');
    const [d] = made;
    expect(f.frameAt('dive-hold', 10 / FPS).timestamp).toBe(at(7)); // (the newest there is, so far)
    await settle();
    // (the pass after it begins again at its key frame, its times the clip’s own)
    expect(d.chunks.map((c) => c.type).slice(12)).toEqual(['key', ...Array(6).fill('delta')]);
    expect(d.chunks.slice(12).map((c) => c.timestamp)).toEqual([0, 1, 2, 3, 4, 5, 6].map(at));
    expect(f.frameAt('dive-hold', 11 / FPS).timestamp).toBe(at(11));
    const round = f.frameAt('dive-hold', 1 / FPS);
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
    expect(d.frames).toHaveLength(AHEAD);
    expect(d.chunks).toHaveLength(AHEAD + 2);
    expect(d.frames.every((frame) => frame.closed)).toBe(true); // (each made again with its own time, sharing its picture)
    const third = f.frameAt('dive-in', 3 / FPS);
    expect(third.timestamp).toBe(at(3));
    expect(third.of).toBe(d.frames[3]);
    await settle();
    expect(d.chunks.length).toBeLessThanOrEqual(3 + 1 + AHEAD + 2);
    expect(f.frameAt('dive-in', 9 / FPS).timestamp).toBe(at(9));
  });

  it('closes every frame of a dropped clip', async () => {
    const { film: f, made } = film();
    await f.prime('dive-in');
    f.frameAt('dive-in', 0).close();
    const [d] = made;
    f.drop('dive-in');
    await settle();
    expect(d.state).toBe('closed');
    expect(d.frames.length).toBeGreaterThanOrEqual(AHEAD);
    expect(d.frames.every((frame) => frame.closed)).toBe(true);
  });

  it('a decode error rejects prime and frameAt gives null', async () => {
    const { film: f, made } = film({ failAt: 3 });
    await expect(f.prime('dive-in')).rejects.toThrow('decode failed');
    expect(f.frameAt('dive-in', 0)).toBeNull();
    expect(made[0].frames.every((frame) => frame.closed)).toBe(true);
  });

  it('a film that will not come rejects prime', async () => {
    const { film: f } = film();
    const missing = createFilm({ base: '/films/', index: { a: index('a', 4) }, decoder: fakeDecoder().Decoder, fetch: async () => ({ ok: false, status: 404 }) });
    await expect(missing.prime('a')).rejects.toThrow('404');
    await expect(f.prime('nowhere')).rejects.toThrow('no index');
  });
});
