import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createRoomHost } from '../rooms/host';
import { BLEND, CUTS, SETS, coverStep, createArrival } from './arrival';
import { routeOf, shotFor } from './arrival/shots';
import { BEATS } from '../rules/arrival';
import { ANCHORS_C } from '../module';

// (how far an ease may carry the eye in its second and a half, and how far turn it: past that it is a whip)
const EASE_M = 8;
const EASE_TURN = 30; // degrees

describe('the arrival’s cuts', () => {
  it('eases only between shots that stand near each other; the rest cut', () => {
    const route = routeOf(ANCHORS_C.route);
    for (let i = 1; i < BEATS.length; i++) {
      const next = BEATS[i].id;
      if (CUTS.has(next)) continue;
      const a = shotFor(BEATS[i - 1].id, 1, { anchors: ANCHORS_C, route, sets: SETS });
      const b = shotFor(next, 0, { anchors: ANCHORS_C, route, sets: SETS });
      const moved = Math.hypot(...a.at.map((v, j) => v - b.at[j]));
      const da = a.look.map((v, j) => v - a.at[j]);
      const db = b.look.map((v, j) => v - b.at[j]);
      const turn = (Math.acos(Math.min(1, da.reduce((s, v, j) => s + v * db[j], 0) / Math.hypot(...da) / Math.hypot(...db))) * 180) / Math.PI;
      expect(moved / BLEND, `${BEATS[i - 1].id} → ${next}`).toBeLessThan(EASE_M / BLEND);
      expect(turn, `${BEATS[i - 1].id} → ${next}`).toBeLessThan(EASE_TURN);
    }
  });
});

it('returns the outdoor scene after a first-year leaves the Sorting feast', async () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  const grounds = new THREE.Group();
  const distantCut = new THREE.Group();
  distantCut.visible = false;
  const lake = [grounds, distantCut];
  scene.add(...lake);
  const under = [];
  const rooms = createRoomHost({
    scene,
    camera,
    outside: under,
    load: async () => ({ build: () => ({ group: new THREE.Group(), spawn: { at: [0, 0, 0], yaw: 0 } }) }),
  });
  // The world hands the room host only the outdoor objects currently on screen.
  const enter = rooms.enter;
  rooms.enter = (...args) => {
    under.splice(0, under.length, ...lake.filter((o) => o.visible));
    return enter(...args);
  };
  const arrival = createArrival({ scene, camera, rooms, lake, tier: 'low' });
  try {
    expect(arrival.opening).toBe(null);
    arrival.start();
    // (the station's figures, for the module's `ready` to hold the loading veil on)
    expect(typeof arrival.opening?.then).toBe('function');
    for (let elapsed = 0; elapsed < 240 && arrival.active; elapsed += 0.25) {
      arrival.step(0.25);
      await Promise.resolve();
    }
    expect(arrival.active).toBe(false);
    expect(arrival.opening).toBe(null);
    expect(arrival.save.house).toBeTruthy();
    expect(arrival.save.arrived).toBe(1);
    expect(rooms.id).toBe('greatHall');
    expect(rooms.walker).toBeTruthy();
    expect(grounds.visible).toBe(false);
    rooms.leave();
    expect(grounds.visible).toBe(true);
    expect(distantCut.visible).toBe(false);
  } finally {
    arrival.dispose();
    rooms.dispose();
  }
});

describe('a cut held in the black', () => {
  const fresh = (cap = 2.5) => ({ held: 0, count: -1, still: 0, cap });
  const run = (frames, at) => {
    let c = fresh();
    let i = 0;
    for (; c && i < frames; i++) c = coverStep(c, { dt: 1 / 60, ...at(i) });
    return { c, i };
  };
  it('lifts once the count has stood still six frames', () => {
    const { c, i } = run(100, () => ({ n: 40 }));
    expect(c).toBe(null);
    expect(i).toBe(7);
  });
  it('holds while the renderer still has pipelines on their way, though the count stands still', () => {
    // (WebGPU's guard builds a few at a time with a gap between: the count stood still through the gaps)
    const { c, i } = run(100, (k) => ({ n: 40, settling: k < 50 ? 4 : 0 }));
    expect(c).toBe(null);
    expect(i).toBe(56);
  });
  it('lifts at its cap whatever is still on its way, so the black never stays', () => {
    const { c, i } = run(1000, () => ({ n: 40, settling: 3 }));
    expect(c).toBe(null);
    // (2.5 s of sixtieths: 150 frames, give or take the last one's rounding)
    const atCap = (n) => expect(Math.abs(n - 150)).toBeLessThanOrEqual(1);
    atCap(i);
    atCap(run(1000, (k) => ({ n: k })).i);
    atCap(run(1000, () => ({ n: -1 })).i);
  });
  it('holds past its cap only while the part’s figures are not in, and never past their wait', () => {
    const waiting = (out) => {
      let c = { ...fresh(), wait: 5 };
      let i = 0;
      for (; c && i < 1000; i++) c = coverStep(c, { dt: 1 / 60, n: i, out: out(i) });
      return i;
    };
    const near = (n, want) => expect(Math.abs(n - want)).toBeLessThanOrEqual(1);
    // (in: the cap as before; out throughout: the wait; in at 3 s: lifts at once, the cap passed)
    near(waiting(() => false), 150);
    near(waiting(() => true), 300);
    near(waiting((k) => k < 180), 181);
    // (out, with a count stood still: it does not lift until they are in)
    expect(run(100, (k) => ({ n: 7, out: k < 30 })).i).toBe(36);
  });
  it('takes no settling, or one that is not a number, as nothing on its way', () => {
    expect(run(100, () => ({ n: 5, settling: undefined })).i).toBe(7);
    expect(run(100, () => ({ n: 5, settling: NaN })).i).toBe(7);
  });
});

describe('a held cut on slow frames', () => {
  it('lifts on the wall’s time, not only the ride’s capped seconds', async () => {
    // (frames of two seconds each, a ride step of at most a quarter: and a program linked every frame, so it
    // never stands still; the cap, counted in ride seconds, was 20 frames and 40 s of black)
    const memory = { programs: 0 };
    let now = 0;
    const rt = { gfx: { renderer: { info: { memory } } } };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const arrival = createArrival({ rt, scene, camera, tier: 'low', clock: () => now });
    try {
      arrival.start('path');
      await new Promise((r) => setTimeout(r, 0));
      let frames = 0;
      while (arrival.info().since === 0 && frames < 100) {
        memory.programs += 1;
        now += 2000;
        arrival.step(0.25);
        frames += 1;
      }
      // (the path's cap: 2.5 s, or 4 while the boats' figures are out; at 2 s a frame, three frames at most)
      expect(frames).toBeLessThanOrEqual(4);
    } finally {
      arrival.dispose();
    }
  });
  it('holds the hall’s cut while the hall is still coming, to its own wait and no further', async () => {
    // (the room host fetches and builds the hall at its cut: never, here; until it is in there is nothing to see)
    const memory = { programs: 0 };
    let now = 0;
    const rt = { gfx: { renderer: { info: { memory } } } };
    const rooms = { enter: () => new Promise(() => {}), leave: () => {}, step: () => {} };
    const arrival = createArrival({ rt, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), rooms, tier: 'low', clock: () => now });
    try {
      arrival.start('hall');
      let frames = 0;
      while (arrival.info().since === 0 && frames < 100) {
        now += 1000;
        arrival.step(0.25);
        frames += 1;
      }
      // (a second a frame: held well past the hall's 4 s cap, and let go at its 10 s wait)
      expect(frames).toBeGreaterThanOrEqual(9);
      expect(frames).toBeLessThanOrEqual(12);
    } finally {
      arrival.dispose();
    }
  });
});

describe('the arrival held for the entry cutscene’s cue', () => {
  const make = () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const rooms = createRoomHost({ scene, camera, outside: [], load: async () => ({ build: () => ({ group: new THREE.Group(), spawn: { at: [0, 0, 0], yaw: 0 } }) }) });
    const arrival = createArrival({ scene, camera, rooms, lake: [], tier: 'low' });
    const veil = scene.children.find((o) => o.isMesh && o.renderOrder === 10000);
    const pose = () => [...camera.position.toArray(), ...camera.quaternion.toArray()].map((v) => Math.round(v * 1e4) / 1e4);
    return { arrival, camera, veil, pose };
  };

  it('stands at its first frame, with no black in front of it', () => {
    const { arrival, veil, pose } = make();
    try {
      arrival.start(null, { held: true });
      expect(arrival.held).toBe(true);
      arrival.step(0);
      const first = pose();
      for (let i = 0; i < 8; i++) arrival.step(0.25);
      expect(pose()).toEqual(first);
      expect(veil.visible).toBe(false);
      expect(arrival.info().beat ?? 'station').toBe('station');
    } finally {
      arrival.dispose();
    }
  });

  it('released, it rides from there without the fade in', () => {
    const { arrival, veil, pose } = make();
    try {
      arrival.start(null, { held: true });
      arrival.step(0.25);
      const first = pose();
      expect(arrival.release()).toBe(true);
      expect(arrival.release()).toBe(false);
      arrival.step(0.1);
      expect(veil.visible).toBe(false);
      for (let i = 0; i < 12; i++) arrival.step(0.25);
      expect(pose()).not.toEqual(first);
    } finally {
      arrival.dispose();
    }
  });

  it('unheld, it fades in from black as it always did', () => {
    const { arrival, veil } = make();
    try {
      arrival.start(null);
      arrival.step(0.1);
      expect(veil.visible).toBe(true);
    } finally {
      arrival.dispose();
    }
  });
});
