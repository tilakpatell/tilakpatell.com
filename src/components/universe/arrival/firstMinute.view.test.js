import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createSaves } from '../../../runtime/saves';
import { cover } from '../flight';
import { spawn } from '../ship';
import { createFirstMinute } from './firstMinute';
import { ARRIVAL_ID, arrivalLane, arrivalPark } from './parks';

// The arrival and the open part it's framed for, under main's quiet HUD (merged into the lanes' branch): a ship
// flying has no side panel and no site's nav, so the bar is the flight's 56 px and a phone has no sheet. Its first
// measure, as the canvas loads, is the whole height under the bar; the thumbs' three rows take the foot only once
// the canvas is shown (276 at 390 × 844 with touch, measured in Chromium). Made once only, the arrival was framed
// for a screen without the thumbs, and the home system sat under them. Beside firstMinute.test.js, at its size.
const ONE = { w: 1, h: 1, rect: cover({ w: 1, h: 1 }) };
const QUIET = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 56 }) };
const THUMBS = { w: 390, h: 844, rect: cover({ w: 390, h: 844, top: 56, sheet: 276 }) };
const xyz = (s) => [s.x, s.y, s.z];

// a first visit (no save, no link) with the traffic's crossings faked, on a view the test moves
function rig(view = ONE) {
  const local = new Map();
  const saves = createSaves({ local: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => local.set(k, String(v)), removeItem: (k) => local.delete(k) } });
  const env = { view, wall: 100, now: 1.76e9 };
  const progress = new Map();
  let ids = 0;
  const traffic = {
    cross: vi.fn((pts) => (pts ? (progress.set(`g${++ids}`, 0), `g${ids}`) : null)),
    progress: (id) => progress.get(id) ?? null,
    end: vi.fn((id) => progress.set(id, null)),
  };
  const first = createFirstMinute({
    saves,
    shared: true,
    traffic,
    places: { resolve: () => null, solids: () => [] },
    events: { arrive: () => {} },
    charted: { named: () => {} },
    shown: () => true,
    wall: () => env.wall,
    now: () => env.now,
    view: () => env.view,
    rand: () => 0.5,
    win: new EventTarget(),
    doc: Object.assign(new EventTarget(), { hidden: false }),
    takeArrival: () => null,
  });
  const state = { clock: 0, ship: null, held: null, flown: false, dive: null, crash: null, jump: null, auto: null, kind: 'falcon', at: null, yaw: 0 };
  state.ship = spawn(null, first.start());
  first.started(state.ship);
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      env.wall += 0.5;
      env.now += 0.5;
      state.clock += 0.5;
      first.update(0.5, state);
    }
  };
  return { first, env, state, traffic, progress, tick };
}

describe('the arrival framed for the open part under main’s quiet HUD', () => {
  it('keeps the Sun above the controls on an already measured tablet and after it turns', () => {
    const tablet = { w: 768, h: 1024, rect: cover({ w: 768, h: 1024, top: 56, sheet: 260 }) };
    const r = rig(tablet);
    expect(r.state.ship.pitch).toBeGreaterThan(0);
    expect(r.state.ship.pitch).toBeCloseTo(arrivalPark({ view: tablet }).ship.pitch, 4);
    const landscape = { w: 1024, h: 768, rect: cover({ w: 1024, h: 768, top: 56 }) };
    r.env.view = landscape;
    r.tick();
    // (pitched to frame Home for the new view since the arrival became the start, 2026-12-17: level till then)
    expect(r.state.ship.pitch).toBeCloseTo(arrivalPark({ view: landscape }).ship.pitch, 4);
  });

  it('is made again as the open part changes while it is as it was, the thumbs coming in with the canvas shown', () => {
    const r = rig();
    const { turn, near } = r.first.debug.plan().arrival;
    r.env.view = QUIET;
    r.tick(4); // (made again for the canvas loading, and the crossing laid across it)
    const loading = arrivalPark({ turn, near, view: QUIET });
    expect(xyz(r.state.ship)).toEqual(xyz(loading.ship));
    expect(r.traffic.cross.mock.calls.map((c) => c[0])).toEqual([arrivalLane(loading, QUIET)]);
    const old = r.first.debug.lane();
    r.env.view = THUMBS;
    r.tick();
    const shown = arrivalPark({ turn, near, view: THUMBS });
    for (const k of ['x', 'y', 'z', 'heading']) expect(r.state.ship[k], k).toBeCloseTo(shown.ship[k], 9);
    expect(r.state.yaw).toBeCloseTo(-shown.ship.heading, 12);
    expect(r.first.debug.arrival()).toMatchObject({ ship: shown.ship, giant: ARRIVAL_ID, turn, near });
    // (the crossing across the old view ended, and laid again across this one)
    expect(r.traffic.end).toHaveBeenCalledWith(old);
    r.tick();
    expect(r.traffic.cross.mock.calls.map((c) => c[0])).toEqual([arrivalLane(loading, QUIET), arrivalLane(shown, THUMBS)]);
    expect(r.first.debug.lane()).not.toBe(old);
  });
  it('leaves a crossing past half way flying across the old view, as the arrival is made again', () => {
    // (a desktop's window resized or a phone turned in the first 20 s: ended, it vanished in mid-flight, and
    // crossStep lays one again only while it hasn't passed in front of the home system)
    const r = rig();
    const { turn, near } = r.first.debug.plan().arrival;
    r.env.view = QUIET;
    r.tick(4);
    const old = r.first.debug.lane();
    expect(old).not.toBeNull();
    r.progress.set(old, 0.6);
    r.env.view = THUMBS;
    r.tick(3);
    const shown = arrivalPark({ turn, near, view: THUMBS });
    for (const k of ['x', 'y', 'z', 'heading']) expect(r.state.ship[k], k).toBeCloseTo(shown.ship[k], 9);
    expect(r.traffic.end).not.toHaveBeenCalled();
    expect(r.first.debug.lane()).toBe(old);
    expect(r.traffic.cross).toHaveBeenCalledTimes(1);
  });
  it('moves nothing for a change once the stick’s taken', () => {
    const r = rig();
    r.env.view = QUIET;
    r.tick(2);
    r.state.flown = true;
    const flown = { ...r.state.ship };
    r.env.view = THUMBS;
    r.tick(3);
    expect(xyz(r.state.ship)).toEqual(xyz(flown));
  });
});

// The line on a desktop under main's quiet HUD: the HUD's prompt says it, in the band a first-flight hint once shared
// (hud.css) and lay over on every first visit. The scene marks a word on the HUD a moment a note; the hint itself is
// gone (the owner's: it only took up space). Read from their source, as the scene's wiring is pinned elsewhere
// (sceneLanding.test.js).
describe('the line, in the HUD’s prompt', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  it('is marked a note on the HUD’s prompt by the scene', () => {
    const scene = read('../scene.js');
    const a = scene.indexOf('const placePrompt = () => {');
    expect(a).toBeGreaterThan(0);
    const prompt = scene.slice(a, scene.indexOf('\n  };\n', a));
    expect(prompt).toMatch(/else if \(state\.note && wall\(\) < state\.note\.until && !onFoot\(\)\) \{\n\s+text = state\.note\.text;\n\s+plain = 'note';/);
    expect(prompt).toMatch(/\bnote: plain === 'note'/);
  });
  it('has no first-flight hint for a note to be said under (the owner: it only took up space)', () => {
    expect(read('../UniverseMap.jsx')).not.toMatch(/universe-hint-fly|throttle, arrows steer/);
    for (const css of ['../hud.css', '../universe.css', '../thumbs.css']) expect(read(css), css).not.toMatch(/universe-hint-(fly|turn|more)/);
  });
  // (on a touch screen the prompt sits over the thumbs' grid, one line with an ellipsis in a box the grid's inset and the
  // edge leave: at 390 × 844 the arrival's line, 456 px, had 358, and a phone never read Tempest's name. A note wraps)
  it('lets a note wrap on a touch screen, so a phone reads the line whole', () => {
    const css = read('../thumbs.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const a = css.indexOf('@media (pointer: coarse) {');
    expect(a).toBeGreaterThan(0);
    const touch = css.slice(a, css.indexOf('\n}\n', a));
    expect(touch).toMatch(/:root \.universe-map\[data-ship\]:not\(\.galaxy-map\) \.universe-prompt\[data-note\] \{[^}]*white-space: normal;[^}]*\}/);
  });
});
