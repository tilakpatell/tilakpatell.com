import { describe, expect, it } from 'vitest';
import { cameraTrack, cameraTurn, clipSwitches, continuity, covered, filmTimes, floatSink, judge, plants, pops, quatAngle, reactions, response, stride, turning } from './rules.mjs';

// a foot sample: game time in ms, the sole's place in metres (y up), the ground's height under it
const foot = (t, x, h, z = 0) => ({ t, p: [x, h, z], ground: 0 });

describe('filmTimes', () => {
  it('rounds each frame from the start, so a third of a millisecond never adds up', () => {
    expect(filmTimes(200, 15)).toEqual([0, 67, 133, 200]);
    expect(filmTimes(1000, 4)).toEqual([0, 250, 500, 750, 1000]);
  });
  it('refuses a rate it cannot film', () => {
    expect(() => filmTimes(100, 0)).toThrow();
  });
});

describe('plants', () => {
  it('finds a run of frames with the sole on the ground and measures how far it moved over it', () => {
    const s = [foot(0, 0, 0.2), foot(50, 0.1, 0.01), foot(100, 0.11, 0.0), foot(150, 0.13, 0.01), foot(200, 0.4, 0.15)];
    const out = plants(s);
    expect(out).toHaveLength(1);
    expect(out[0].from).toBe(50);
    expect(out[0].to).toBe(150);
    expect(out[0].cm).toBeCloseTo(3, 5);
  });
  it('needs three frames to call it a plant', () => {
    expect(plants([foot(0, 0, 0.01), foot(50, 0, 0.01), foot(100, 0, 0.3)])).toEqual([]);
  });
  it('counts only the slide along the ground, not the sole lifting', () => {
    const s = [foot(0, 0, 0.0), foot(50, 0, 0.03), foot(100, 0, 0.0)];
    expect(plants(s)[0].cm).toBe(0);
  });
});

describe('floatSink', () => {
  it('gives the least and most height of a planted sole over the ground, in centimetres', () => {
    const s = [foot(0, 0, 0.02), foot(50, 0, -0.03), foot(100, 0, 0.01), foot(150, 0, 0.4)];
    expect(floatSink(s)).toEqual({ least: -3, most: 2 });
  });
  it('is null with no sole near the ground', () => {
    expect(floatSink([foot(0, 0, 0.5)])).toBeNull();
  });
});

describe('stride', () => {
  it('is the body’s speed over the clip’s', () => {
    expect(stride({ speed: 3, clipSpeed: 1.5 })).toBe(2);
    expect(stride({ speed: 0, clipSpeed: 0 })).toBeNull();
  });
});

describe('quatAngle and pops', () => {
  const q = (deg) => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)];
  it('measures the turn between two orientations in degrees, either sign of the quaternion', () => {
    expect(quatAngle(q(0), q(90))).toBeCloseTo(90, 5);
    expect(quatAngle(q(10), q(10).map((v) => -v))).toBeCloseTo(0, 5);
  });
  it('finds the largest change of any joint between two drawn frames', () => {
    const frames = [
      { t: 0, joints: { Hips: q(0), Head: q(0) } },
      { t: 33, joints: { Hips: q(5), Head: q(2) } },
      { t: 67, joints: { Hips: q(10), Head: q(60) } },
    ];
    const p = pops(frames);
    expect(p.joint).toBe('Head');
    expect(p.at).toBe(67);
    expect(p.deg).toBeCloseTo(58, 5);
  });
  it('skips a joint missing from either frame', () => {
    expect(pops([{ t: 0, joints: { A: q(0) } }, { t: 33, joints: { B: q(90) } }]).deg).toBe(0);
  });
});

describe('clipSwitches', () => {
  it('lists a change of clip and flags one faded in under 80 ms', () => {
    const out = clipSwitches([
      { t: 0, clip: 'idle', fade: 0 },
      { t: 500, clip: 'walk', fade: 200 },
      { t: 900, clip: 'run', fade: 50 },
    ]);
    expect(out).toEqual([
      { at: 500, from: 'idle', to: 'walk', fadeMs: 200, snap: false },
      { at: 900, from: 'walk', to: 'run', fadeMs: 50, snap: true },
    ]);
  });
});

describe('turning', () => {
  it('gives degrees a second and calls it a spin when no foot lifts', () => {
    const frames = [0, 100, 200, 300].map((t, i) => ({ t, yaw: i * 9, feetMoved: false }));
    expect(turning(frames)).toEqual({ degPerS: 90, stepped: false });
  });
  it('calls it a step when a foot moves while turning', () => {
    const frames = [{ t: 0, yaw: 0, feetMoved: false }, { t: 500, yaw: 45, feetMoved: true }];
    expect(turning(frames)).toEqual({ degPerS: 90, stepped: true });
  });
  it('wraps across ±180', () => {
    expect(turning([{ t: 0, yaw: 170 }, { t: 1000, yaw: -170 }]).degPerS).toBeCloseTo(20, 5);
  });
});

describe('cameraTrack', () => {
  it('gives the distance and height from the walker, a jump’s size and whether it went under the ground', () => {
    const f = [
      { t: 0, cam: [0, 2, 4], look: [0, 0, -1], body: [0, 0, 0], ground: 0 },
      { t: 33, cam: [0, 2, 4.1], look: [0, 0, -1], body: [0, 0, 0], ground: 0 },
      { t: 67, cam: [0, -0.5, 1], look: [1, 0, 0], body: [0, 0, 0], ground: 0 },
    ];
    const c = cameraTrack(f);
    expect(c.dist.most).toBeCloseTo(Math.hypot(2, 4.1), 5);
    expect(c.height.least).toBeCloseTo(-0.5, 5);
    expect(c.under).toEqual([67]);
    expect(c.jump.m).toBeCloseTo(Math.hypot(2.5, 3.1), 5);
    expect(c.jump.deg).toBeCloseTo(90, 5);
    expect(c.jump.at).toBe(67);
  });
});

describe('response', () => {
  it('is the game time from the key going down to the first frame the body has moved', () => {
    const f = [{ t: 0, body: [0, 0, 0] }, { t: 33, body: [0, 0, 0.004] }, { t: 67, body: [0, 0, 0.02] }];
    expect(response(10, f)).toBe(57);
    expect(response(10, f.slice(0, 2))).toBeNull();
  });
});

describe('continuity', () => {
  it('lists every cut, fade or jump of place, with its length', () => {
    const f = [
      { t: 0, cam: [0, 0, 0], look: [0, 0, -1], veil: 0 },
      { t: 33, cam: [0, 0, 0.1], look: [0, 0, -1], veil: 0.7 },
      { t: 67, cam: [0, 0, 0.2], look: [0, 0, -1], veil: 0.8 },
      { t: 100, cam: [50, 0, 0], look: [0, 0, -1], veil: 0 },
    ];
    expect(continuity(f)).toEqual([
      { kind: 'veil', at: 33, ms: 67 },
      { kind: 'cut', at: 100, ms: 0, m: 50, deg: 0 },
    ]);
  });
});

describe('judge', () => {
  it('calls a slide over 5 cm, a pop, a camera under the ground or a cut a break; an old game’s feel rough', () => {
    expect(judge({ slideCm: 6 })).toBe('break');
    expect(judge({ popDeg: 50 })).toBe('break');
    expect(judge({ under: 1 })).toBe('break');
    expect(judge({ cuts: 1 })).toBe('break');
    expect(judge({ slideCm: 3 })).toBe('rough');
    expect(judge({ snaps: 1 })).toBe('rough');
    expect(judge({ slideCm: 1 })).toBeNull();
    expect(judge({ absent: true })).toBe('absent');
  });
});

describe('cameraTurn', () => {
  it('gives the camera’s turn in degrees a second, the most and the mean', () => {
    const r = (deg) => [Math.sin((deg * Math.PI) / 180), 0, -Math.cos((deg * Math.PI) / 180)];
    const f = [{ t: 0, look: r(0) }, { t: 100, look: r(10) }, { t: 200, look: r(40) }];
    const c = cameraTurn(f);
    expect(c.most).toBeCloseTo(300, 5);
    expect(c.mean).toBeCloseTo(200, 5);
  });
  it('is nought with one frame', () => {
    expect(cameraTurn([{ t: 0, look: [0, 0, -1] }])).toEqual({ most: 0, mean: 0 });
  });
});

describe('covered', () => {
  it('gives the share of a box that panels cover, counting an overlap once', () => {
    const box = { x: 0, y: 0, w: 10, h: 10 };
    expect(covered(box, [{ x: 0, y: 5, w: 10, h: 5 }])).toBeCloseTo(0.5, 2);
    expect(covered(box, [{ x: 0, y: 5, w: 10, h: 5 }, { x: 0, y: 5, w: 10, h: 5 }])).toBeCloseTo(0.5, 2);
    expect(covered(box, [{ x: 20, y: 20, w: 5, h: 5 }])).toBe(0);
    expect(covered(null, [])).toBeNull();
  });
});

describe('reactions', () => {
  it('says of each bystander whether it moved, turned or changed its mood after a shot', () => {
    const before = [{ key: 'a', at: [0, 0], mood: 'calm', stress: 0 }, { key: 'b', at: [5, 5], mood: 'calm', stress: 0 }, { key: 'c', at: [9, 9], mood: 'calm', stress: 0 }];
    const after = [{ key: 'a', at: [0, 0], mood: 'calm', stress: 0 }, { key: 'b', at: [7, 5], mood: 'calm', stress: 0 }, { key: 'c', at: [9, 9], mood: 'afraid', stress: 0.6 }];
    expect(reactions(before, after)).toEqual([
      { key: 'a', did: [] },
      { key: 'b', did: ['moved 2 m'] },
      { key: 'c', did: ['mood calm → afraid', 'stress +0.6'] },
    ]);
  });
});
