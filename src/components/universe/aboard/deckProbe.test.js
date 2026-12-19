import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { buildLayout } from '../../../lib/rooms/layout';
import { DECK, H, LEVELS, levelOf } from './destroyer';
import { PROBE, createDeckProbe, probeBox, shouldRefreshProbe, shouldStepFace, wantsTake } from './deckProbe';

// the cockpit's live probe as far as the deck's reads it: a face a call, the cube's texture at the sixth
vi.mock('../../cockpit/liveProbe', async () => {
  const T = await import('three');
  return {
    createLiveProbe: () => {
      let faces = 0;
      const texture = new T.Texture();
      return {
        texture: null,
        uniforms: { probeToBox: { value: new T.Matrix4() }, probeHalf: { value: new T.Vector3() }, probeAt: { value: new T.Vector3() }, probeBoxed: { value: 0 } },
        face: () => (++faces % 6 === 0 ? texture : null),
        fit: () => {},
        dispose: () => {},
      };
    },
  };
});

const layout = buildLayout(DECK);

describe('the deck’s reflections', () => {
  it('box each room by its walls, its deck and its roof', () => {
    for (const r of layout.rooms.values()) {
      const b = probeBox(r);
      expect(b.half[0] * 2).toBeCloseTo(r.box.x1 - r.box.x0);
      expect(b.half[2] * 2).toBeCloseTo(r.box.z1 - r.box.z0);
      expect(b.centre[1] - b.half[1]).toBeCloseTo(0);
      expect(b.centre[1] + b.half[1]).toBeCloseTo(H);
      // (the cube is taken inside its box, at head height)
      expect(PROBE.eye).toBeGreaterThan(b.centre[1] - b.half[1]);
      expect(PROBE.eye).toBeLessThan(b.centre[1] + b.half[1]);
    }
    expect(probeBox(null)).toBeNull();
  });

  it('are taken again for another room or a door that has moved, and not while nothing has', () => {
    expect(wantsTake(null, { room: 'mid', doors: 0 })).toBe(true);
    expect(wantsTake({ room: 'mid', doors: 0 }, { room: 'mid', doors: 0 })).toBe(false);
    expect(wantsTake({ room: 'mid', doors: 0 }, { room: 'cross', doors: 0 })).toBe(true);
    expect(wantsTake({ room: 'mid', doors: 0 }, { room: 'mid', doors: 4 })).toBe(true);
  });

  it('are not made with no renderer, nor on the node renderer', () => {
    expect(createDeckProbe({ renderer: null, scene: {}, layout, size: 256 })).toBeNull();
    expect(createDeckProbe({ renderer: { isWebGPURenderer: true }, scene: {}, layout, size: 256 })).toBeNull();
    expect(createDeckProbe({ renderer: {}, scene: null, layout, size: 256 })).toBeNull();
  });

  it('have a cube on every level, the lamps a shadow, smaller where the level is', () => {
    for (const tier of ['low', 'mid', 'high', 'ultra']) {
      const l = levelOf(tier);
      expect(l.cube).toBeGreaterThan(0);
      expect(l.shadow).toBeGreaterThan(0);
      expect(l.spots).toBeGreaterThanOrEqual(1);
    }
    expect(LEVELS.low.cube).toBeLessThan(LEVELS.high.cube);
    expect(LEVELS.low.shadow).toBeLessThan(LEVELS.ultra.shadow);
    expect(levelOf('nonsense')).toBe(LEVELS.high);
  });
});

describe('the deck’s reflections taken a face at a time', () => {
  it('take a face every second step, the cube in after six faces', () => {
    expect(PROBE.stride).toBe(2);
    expect(PROBE.frames).toBe(6 * PROBE.stride);
    expect([0, 1, 2, 3, 4, 5].map((t) => shouldStepFace(t, 2))).toEqual([true, false, true, false, true, false]);
    expect([0, 1, 2].map((t) => shouldStepFace(t, 1))).toEqual([true, true, true]);
    // (a stride under two: every step; none given: PROBE's own)
    expect([shouldStepFace(3, 0), shouldStepFace(3, undefined), shouldStepFace(1)]).toEqual([true, false, false]);
  });

  it('want a new cube for another room, or the doors settled, never while one slides', () => {
    const was = { room: 'mid', mask: 0 };
    // (a first step, another room: yes, settled or not)
    expect(shouldRefreshProbe({ previous: null, room: 'mid', mask: 0, settled: true, wasSettled: true })).toBe(true);
    expect(shouldRefreshProbe({ previous: was, room: 'cross', mask: 0, settled: false, wasSettled: false })).toBe(true);
    // (standing still, nothing moved: none)
    expect(shouldRefreshProbe({ previous: was, room: 'mid', mask: 0, settled: true, wasSettled: true })).toBe(false);
    // (a door sliding: none, step after step)
    expect(shouldRefreshProbe({ previous: was, room: 'mid', mask: 4, settled: false, wasSettled: true })).toBe(false);
    expect(shouldRefreshProbe({ previous: was, room: 'mid', mask: 4, settled: false, wasSettled: false })).toBe(false);
    // (the door come to rest: one, the step it settles)
    expect(shouldRefreshProbe({ previous: was, room: 'mid', mask: 4, settled: true, wasSettled: false })).toBe(true);
    // (settled at another door: one)
    expect(shouldRefreshProbe({ previous: was, room: 'mid', mask: 4, settled: true, wasSettled: true })).toBe(true);
  });

  it('take the cube over PROBE.frames steps at its stride, drawing the room alone between', () => {
    const room = [...layout.rooms.keys()][0];
    const probe = createDeckProbe({ renderer: {}, scene: new THREE.Scene(), layout, size: 64 });
    const got = [];
    for (let i = 0; i < PROBE.frames; i++) {
      got.push(probe.step({ room }));
      if (i < PROBE.frames - 2) expect(probe.busy).toBe(true);
    }
    // (faces on steps 0, 2 … 10: the cube on the eleventh, in its PROBE.frames)
    expect(got.findIndex(Boolean)).toBe(2 * 5);
    expect(got.filter(Boolean)).toHaveLength(1);
    expect(probe.busy).toBe(false);
    // (nothing moved since: no more)
    expect(probe.step({ room })).toBeNull();
    expect(probe.busy).toBe(false);
    probe.dispose();
  });

  it('take it every step at a stride of one, as the dock’s first cube is', () => {
    const room = [...layout.rooms.keys()][0];
    const probe = createDeckProbe({ renderer: {}, scene: new THREE.Scene(), layout, size: 64, stride: 1 });
    const got = Array.from({ length: 6 }, () => probe.step({ room }));
    expect(got.findIndex(Boolean)).toBe(5);
    probe.dispose();
  });

  it('leave whoever walks out of the cube and put them back', () => {
    const room = [...layout.rooms.keys()][0];
    const walker = new THREE.Object3D();
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(1, 0, 0);
    const probe = createDeckProbe({ renderer: {}, scene, layout, size: 64 });
    probe.step({ room, hide: [walker, null] });
    expect(walker.visible).toBe(true);
    expect(scene.background.r).toBe(1);
    probe.dispose();
  });
});
