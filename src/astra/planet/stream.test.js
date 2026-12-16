import { describe, expect, it } from 'vitest';
import { buildChunk } from './chunk.js';
import { groundAt, latticeDir } from './lattice.js';
import { frustumPlanes, lensK, ranges, select } from './select.js';
import { createStream } from './stream.js';
import { runJob, unpack } from './jobs.js';
import { testWorld } from './fixtures/world.js';

const W = testWorld(5e3, 400, 0.03);

// the host's loop, with the workers done in place: select, send, take back
// (until the finest level stands, when `frames` is 'finest', at most 80)
function fly(stream, eye, frames, perFrame = Infinity) {
  const r = ranges({ R: W.R, K: lensK(1080, 60), tau: 1 });
  let drawn = [];
  const until = frames === 'finest' ? 80 : frames;
  for (let f = 0; f < until; f++) {
    if (frames === 'finest' && drawn.some((d) => d.level === 10)) break;
    stream.begin(eye);
    // looking straight down, as a camera on the ground would see it
    const down = eye.map((v) => -v), side = [down[1], -down[0], 0];
    const planes = frustumPlanes(eye, down, side, 60, 16 / 9);
    drawn = select({ eye, R: W.R, ranges: r, bounds: stream.bounds, planes, horizon: W.R + W.hmin });
    let n = 0;
    for (const job of stream.jobs()) if (n++ < perFrame) stream.done(unpack(runJob(W, job).message));
  }
  return drawn;
}

describe('the stream', () => {
  it('makes the six faces first, the one under the eye first of all', () => {
    const s = createStream({ R: W.R, maxInFlight: 4 });
    const dir = latticeDir(4, 2, 50, 70), eye = dir.map((v) => v * (W.R + groundAt(W, dir) + 2));
    s.begin(eye);
    select({ eye, R: W.R, ranges: ranges({ R: W.R, K: 1000 }), bounds: s.bounds });
    const first = s.jobs();
    expect(first.map((j) => j.level)).toEqual([0, 0, 0, 0]);
    // +Z, the face under the eye, before the others
    expect(first[0].face).toBe(4);
    expect(s.inFlight()).toBe(4);
    expect(s.jobs()).toEqual([]);
  });

  it('comes down to the finest level under the eye, a frame at a time', () => {
    const s = createStream({ R: W.R, maxInFlight: 16 });
    const dir = latticeDir(4, 2, 50, 70), eye = dir.map((v) => v * (W.R + groundAt(W, dir) + 2));
    const drawn = fly(s, eye, 60);
    expect(Math.max(...drawn.map((d) => d.level))).toBe(10);
    expect(s.inFlight()).toBe(0);
  });

  it('lets go of the least lately used once it holds too many, and never a face\'s root', () => {
    const s = createStream({ R: W.R, maxResident: 200, maxInFlight: 48 });
    const over = (dir) => dir.map((v) => v * (W.R + groundAt(W, dir) + 2));
    const a = latticeDir(4, 2, 50, 70), b = latticeDir(1, 2, 20, 10);
    const there = fly(s, over(a), 'finest').filter((d) => d.level === 10)[0];
    fly(s, over(b), 'finest');
    // the finest ground under the first place was let go for the second's
    s.begin(over(b));
    expect(s.bounds(there.face, there.level, there.i, there.j)).toBeNull();
    s.begin([0, 0, 1e9]);
    for (let f = 0; f < 6; f++) expect(s.bounds(f, 0, 0, 0)).not.toBeNull();
  });

  it('hands over a chunk whole: the worker\'s arrays are the chunk\'s', () => {
    const { message, transfer } = runJob(W, { id: 3, face: 2, level: 4, i: 5, j: 6 });
    expect(message.id).toBe(3);
    expect(transfer).toHaveLength(4);
    expect(unpack(message).position).toEqual(buildChunk(W, 2, 4, 5, 6).position);
  });
});
