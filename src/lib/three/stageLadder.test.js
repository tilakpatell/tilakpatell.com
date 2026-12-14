import { describe, expect, it } from 'vitest';
import { RATIO_FLOOR, createLadder, rungRatio, stageRungs } from './stageLadder';

describe('the stage’s rungs', () => {
  it('sheds what is dearer than sharpness first: occlusion, then bloom, then a first step of 0.85', () => {
    const r = stageRungs({ full: 2, occlusion: true, bloom: true, shadows: true, samples: 8, smaa: true });
    expect(r.map((x) => x.name)).toEqual(['full', 'occlusion', 'bloom', 'ratio', 'shadows', 'softer', 'smaa', 'soft', 'low']);
    expect(r[0]).toMatchObject({ ratio: 2, occlusion: true, bloom: true, shadows: true, samples: 8, smaa: false });
    expect(r[1]).toMatchObject({ ratio: 2, occlusion: false, bloom: true });
    expect(r[2]).toMatchObject({ ratio: 2, bloom: false, samples: 8 }); // (anti-aliasing kept when bloom goes)
    expect(r[3].ratio).toBeCloseTo(1.7);
    expect(r[4]).toMatchObject({ shadows: false });
    expect(r[5].ratio).toBeCloseTo(1.4);
    expect(r[6]).toMatchObject({ samples: 0, smaa: true }); // (multisampling swapped for SMAA, never for nothing)
    expect(r[7].ratio).toBeCloseTo(1);
    expect(r[8].ratio).toBe(RATIO_FLOOR);
  });

  it('leaves out a rung that changes nothing for this scene', () => {
    const r = stageRungs({ full: 1, occlusion: false, bloom: true, shadows: false, samples: 4, smaa: false });
    // no occlusion, no shadows; 0.85 then the floor; multisampling shed for nothing where SMAA isn’t allowed
    expect(r.map((x) => x.name)).toEqual(['full', 'bloom', 'ratio', 'softer', 'smaa']);
    expect(r[3].ratio).toBe(0.75);
    expect(r[4]).toMatchObject({ samples: 0, smaa: false });
  });

  it('uses SMAA from the start where the target has no samples and it is allowed', () => {
    const r = stageRungs({ full: 1.5, samples: 0, smaa: true, bloom: true });
    expect(r[0]).toMatchObject({ samples: 0, smaa: true });
    expect(r.some((x) => x.name === 'smaa')).toBe(false);
  });

  it('never draws sharper down the ladder, never above the start, never below the floor (or the start, if lower)', () => {
    for (const full of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) {
      const r = stageRungs({ full, occlusion: true, bloom: true, shadows: true, samples: 4, smaa: true });
      for (let i = 1; i < r.length; i++) expect(r[i].ratio).toBeLessThanOrEqual(r[i - 1].ratio);
      for (const x of r) {
        expect(x.ratio).toBeLessThanOrEqual(full);
        expect(x.ratio).toBeGreaterThanOrEqual(Math.min(full, RATIO_FLOOR));
      }
    }
    expect(rungRatio(2, 0.85)).toBeCloseTo(1.7);
    expect(rungRatio(0.6, 0.5)).toBe(0.6);
  });

  it('on a device that keeps its sharpness, sheds in the one order (occlusion, bloom, the multisampling, the shadows last), and never the ratio', () => {
    const rungs = stageRungs({ full: 2, occlusion: true, bloom: true, shadows: true, samples: 4, smaa: true, steady: true });
    expect(rungs.map((r) => r.name)).toEqual(['full', 'occlusion', 'bloom', 'smaa', 'shadows']);
    expect(rungs.every((r) => r.ratio === 2)).toBe(true);
    expect(rungs.at(-1)).toMatchObject({ occlusion: false, bloom: false, shadows: false, samples: 0, smaa: true });
    // (a scene with nothing to shed has the one rung: it loses frames there)
    expect(stageRungs({ full: 1.5, bloom: false, steady: true })).toEqual([expect.objectContaining({ name: 'full', ratio: 1.5 })]);
  });

  it('a soft or weak stage starts past the bloom', () => {
    const r = stageRungs({ full: 1, bloom: false, samples: 0 });
    expect(r[0]).toMatchObject({ bloom: false, samples: 0, smaa: false });
  });
});

// frames of `ms` for `s` seconds
const run = (ladder, ms, s) => {
  const moves = [];
  for (let t = 0; t < s * 1000; t += ms) {
    const m = ladder.frame(ms);
    if (m) moves.push(m);
  }
  return moves;
};

describe('the stage’s watchdog', () => {
  const rungs = stageRungs({ full: 2, occlusion: true, bloom: true, shadows: true, samples: 8, smaa: true });

  it('judges nothing in its first three seconds, while shaders compile and the scene loads', () => {
    const l = createLadder({ rungs });
    expect(run(l, 50, 2.9)).toEqual([]);
    expect(l.level).toBe(0);
  });

  it('steps one rung at a time after a slow two seconds', () => {
    const l = createLadder({ rungs });
    run(l, 16, 3); // warm
    const moves = run(l, 30, 2.1);
    expect(moves).toEqual(['down']);
    expect(l.level).toBe(1);
    expect(l.rung.name).toBe('occlusion');
  });

  it('a hitch or two in a window is a hitch, not a pace', () => {
    const l = createLadder({ rungs });
    run(l, 16, 3);
    const moves = [];
    for (let i = 0; i < 400; i++) {
      const m = l.frame(i % 100 === 0 ? 240 : 16);
      if (m) moves.push(m);
    }
    expect(moves).toEqual([]);
  });

  it('a pause (a tab in the background) is not a slow frame', () => {
    const l = createLadder({ rungs });
    run(l, 16, 3);
    for (let i = 0; i < 20; i++) expect(l.frame(5000)).toBe(null);
    expect(l.level).toBe(0);
  });

  it('climbs back after clean running, and waits twice as long after a climb that brought the slowness back', () => {
    const l = createLadder({ rungs, wait: 4000, longest: 60000 });
    run(l, 16, 3);
    run(l, 30, 2.1);
    expect(l.level).toBe(1);
    // clean: back up after the wait (4 s) and no sooner
    expect(run(l, 16, 3.5)).toEqual([]);
    expect(run(l, 16, 2.5)).toEqual(['up']);
    expect(l.level).toBe(0);
    expect(l.wait).toBe(4000);
    // the climb was too much: down again at once, and the next climb waits 8 s
    expect(run(l, 30, 2.1)).toEqual(['down']);
    expect(l.wait).toBe(8000);
    expect(run(l, 16, 7)).toEqual([]);
    expect(run(l, 16, 2.5)).toEqual(['up']);
  });

  it('never waits longer than `longest`', () => {
    const l = createLadder({ rungs, wait: 4000, longest: 10000, settle: 30000 });
    run(l, 16, 3);
    for (let i = 0; i < 6; i++) {
      run(l, 30, 2.1);
      run(l, 16, 12);
    }
    expect(l.wait).toBe(10000);
  });

  it('a mean between the room and the slow line neither steps nor climbs', () => {
    const l = createLadder({ rungs });
    run(l, 16, 3);
    run(l, 30, 2.1);
    expect(run(l, 20, 30)).toEqual([]);
    expect(l.level).toBe(1);
  });

  it('at the last rung and still slow, says so (once a window) and goes no further', () => {
    const l = createLadder({ rungs });
    run(l, 16, 3);
    const moves = run(l, 60, 60);
    expect(l.level).toBe(rungs.length - 1);
    expect(moves.filter((m) => m === 'down')).toHaveLength(rungs.length - 1);
    expect(moves.at(-1)).toBe('floor');
  });

  it('hold(level) keeps it at that rung or past it: the ladder never climbs above', () => {
    const l = createLadder({ rungs });
    l.hold(2);
    expect(l.level).toBe(2);
    run(l, 16, 3);
    expect(run(l, 16, 120)).toEqual([]);
    expect(l.level).toBe(2);
    l.hold(1); // (a hold only ever goes further down)
    expect(l.level).toBe(2);
  });
});
