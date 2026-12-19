import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HITCH_MS, HITCH_SETTLE, MAX_FLIGHT_STEP, clampFlightStep, flightOf } from './scene';

// The universe map in flight, lag and all (2026-12-19): a lag spike's step held to MAX_FLIGHT_STEP and its
// dive and crash held back, the pace's steps costing nothing to take, a frame making no garbage for Wave 2's
// session, nothing walked a second time, and a frozen map drawing nothing. The scene itself needs a renderer:
// its pure parts are run here, and the rest read from its source.
const src = readFileSync(new URL('./scene.js', import.meta.url), 'utf8');

describe('a lag spike’s step', () => {
  it('flies the ship MAX_FLIGHT_STEP seconds at the most, never handling.js’s 0.15 s leap', () => {
    expect(MAX_FLIGHT_STEP).toBeLessThanOrEqual(0.06);
    const out = clampFlightStep(0.05, 3, 150);
    expect(out.k * 0.05).toBeCloseTo(MAX_FLIGHT_STEP, 10);
    // (a frame on time keeps the share it was given, and a catch-up within the clamp too)
    expect(clampFlightStep(1 / 60, 1, 16.7).k).toBe(1);
    expect(clampFlightStep(1 / 60, 2, 33).k).toBe(2);
    // (nothing sensible given: the frame's own step)
    expect(clampFlightStep(1 / 60, NaN, 16.7).k).toBe(1);
    expect(clampFlightStep(0, 4, 16.7).k).toBe(4);
  });

  it('says a frame came after a spike: HITCH_MS of wall clock and twice the frames’ running mean', () => {
    expect(HITCH_MS).toBe(100);
    expect(HITCH_SETTLE).toBeGreaterThanOrEqual(2);
    const out = { k: 1, hitch: false, typical: 0 };
    for (let i = 0; i < 60; i++) clampFlightStep(1 / 60, 1, 16.7, out);
    expect(out.hitch).toBe(false);
    expect(clampFlightStep(0.05, 1, 180, out).hitch).toBe(true);
    // (the mean is barely moved by it, so the next frame on time is no spike)
    expect(clampFlightStep(1 / 60, 1, 16.7, out).hitch).toBe(false);
    expect(out.typical).toBeLessThan(30);
  });

  it('never calls a device slow throughout a spike', () => {
    const out = { k: 1, hitch: false, typical: 0 };
    const seen = [];
    for (let i = 0; i < 120; i++) seen.push(clampFlightStep(0.05, 2.4, 120, out).hitch);
    expect(seen.some(Boolean)).toBe(false);
    // (yet its steps are held as anyone's)
    expect(out.k * 0.05).toBeCloseTo(MAX_FLIGHT_STEP, 10);
  });

  it('is the ship’s step in render, and holds the dive and the crashes for HITCH_SETTLE frames after', () => {
    expect(src).toMatch(/state\.catchUp = clampFlightStep\(dt, catchUp\(ms, sinceMs\), sinceMs, flightStep\)\.k;/);
    expect(src).toMatch(/hitchHeld = flightStep\.hitch \? HITCH_SETTLE : Math\.max\(0, hitchHeld - 1\);/);
    // (the segment's air, a crash event, a ship hit, a late run's landing, the auto dive, the Maw)
    expect(src).toMatch(/if \(!hitchHeld && !outsized\(\) && !state\.jump && !state\.auto && !state\.held && stepEvents\.some/);
    expect(src).toMatch(/else if \(!state\.crash && !hitchHeld\) startCrash\(e\);/);
    expect(src).toMatch(/if \(!hitchHeld && !state\.jump && !state\.held && !state\.dive && !gunTake/);
    expect(src).toMatch(/if \(ran\?\.over === 'late' && !hitchHeld\) \{/);
    expect(src).toMatch(/if \(!hitchHeld && !outsized\(\) && !state\.jump && !state\.auto && landing\.air\(state\.ship\)\) return true;/);
    expect(src).toMatch(/if \(!hitchHeld && captured\(/);
  });
});

describe('the flight kept through a lost context', () => {
  it('is the ship’s own numbers, the seat and whose ship, nothing of the scene', () => {
    const model = { group: {} };
    const ship = { x: 1, y: -2, z: 3.5, heading: 0.25, pitch: 0.1, bank: -0.2, speed: 4, boosting: false, model, trail: [1, 2], name: 'red five', bad: NaN };
    const kept = flightOf(ship, { kind: 'xwing', view: 'cockpit' });
    expect(kept).toEqual({ kind: 'xwing', view: 'cockpit', x: 1, y: -2, z: 3.5, heading: 0.25, pitch: 0.1, roll: -0.2, speed: 4, seat: 'cockpit', ship: { x: 1, y: -2, z: 3.5, heading: 0.25, pitch: 0.1, bank: -0.2, speed: 4, boosting: false } });
    expect(JSON.parse(JSON.stringify(kept))).toEqual(kept);
  });

  it('is none without a ship where it can be put', () => {
    expect(flightOf(null)).toBe(null);
    expect(flightOf({ x: 1, y: 2, z: NaN, heading: 0 })).toBe(null);
    expect(flightOf({ x: 1, y: 2, z: 3 })).toBe(null);
    expect(flightOf({ x: 0, y: 0, z: 0, heading: 0 })).toMatchObject({ pitch: 0, roll: 0, speed: 0, kind: null });
  });

  it('is asked of the scene only in flight, and handed back to the same ship as the map is made again', () => {
    expect(src).toMatch(/snapshotState\(\) \{\s+if \(onFoot\(\) \|\| state\.crash \|\| state\.dive \|\| state\.jump \|\| dock\.phase\) return null;\s+return flightOf\(state\.ship, \{ kind: state\.kind, view: state\.view \}\);/);
    expect(src).toMatch(/let recoverState = ctx\.recoverState \?\? null;/);
    expect(src).toMatch(/const kept = !state\.ship && recoverState\?\.kind === kind && recoverState\.ship \? recoverState : null;\s+recoverState = null;/);
  });
});

describe('the pace’s steps, costing nothing to take', () => {
  it('keeps High and Ultra sharp, the post’s 4K buffers never made again, till the floor', () => {
    expect(src).toMatch(/adaptiveSharpness = at\.floor \|\| !holdsSharp\(\) \? at\.sharpness : 1;/);
  });

  it('keeps the planets’ real air, no halo’s shaders made in the flight, till the floor', () => {
    expect(src).toMatch(/p\.setLevel\(at\.step\);\s+if \(!at\.floor\) p\.setAir\?\.\('shell'\);/);
  });

  it('tells the space light the floor, the shadow’s map made again there alone', () => {
    expect(src).toMatch(/spaceLit\.setStep\(at\.step, at\.floor\);/);
  });
});

describe('a frame, in flight', () => {
  it('asks Wave 2’s session whether it has anything live before it gathers anything for it', () => {
    const drew = src.slice(src.indexOf('const rtDrew = '), src.indexOf('const drawPicture = '));
    expect(drew).toMatch(/^const rtDrew = \(dt, now\) => \{\s+if \(!rtPt\.isActive\(\)\) return false;/);
    expect(drew.indexOf('rtPt.isActive()')).toBeLessThan(drew.indexOf('rtStateNow()'));
    // (one state refilled, the boost and speed with it, and the picture's closures made once)
    expect(src).toMatch(/rtState\.boosting = Boolean\(state\.boosting\);\s+rtState\.speed = s\?\.speed \?\? 0;\s+return rtState;/);
    expect(src).toMatch(/const drawLit = \(\) => spaceLit\.draw\(drawPicture\);/);
    expect(src).toMatch(/if \(drawing\) drawn\(drawLit\);/);
  });

  it('takes on only what came into the scene since the last frame, and still counts its frames', () => {
    expect(src).not.toMatch(/house\.adopt\(scene\);[^\n]*\n[^\n]*240/);
    expect(src).not.toMatch(/houseFrames\+\+ % 240/);
    expect(src).toMatch(/houseFrames \+= 1;\s+adoptAdded\(\);/);
    expect(src).toMatch(/house\.adopt\(scene\);\s+scene\.traverse\(hear\);/);
    expect(src).toMatch(/o\.addEventListener\('childadded', onAdded\);/);
    expect(src).toMatch(/drawnFrames: houseFrames/);
  });

  it('frozen, draws the frame it froze on and nothing after, but for a resize or the menu lifting', () => {
    expect(src).toMatch(/const frozenHeld = Boolean\(props\.frozen\) && frozeDrawn && !sized && !under\.lifted;/);
    expect(src).toMatch(/const drawing = under\.draw && \(!unseen \|\| under\.lifted\) && !frozenHeld;/);
    expect(src).toMatch(/frozeDrawn = Boolean\(props\.frozen\) && \(frozeDrawn \|\| drawing\);/);
  });
});
