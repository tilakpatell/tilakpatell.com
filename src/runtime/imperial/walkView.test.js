import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { EYE } from '../../lib/three/firstPerson';
import { VIEW_KEPT } from '../../lib/viewMode';
import { createWalker } from './walker';
import { ROOMS } from './shipPlan';
import { WALK_VIEW, bodyAt, ceilingOf, cineOf, createSoldierMemo, eyePose, facingOf, solidOf, stepBlend, thirdPose, turnYaw } from './walkView';

const EYE_UP = 1.89;
// a room `w` wide in x and 30 m long, its floor at 0
const box = (w, d = 30) => ({ bounds: [-w / 2, w / 2, -d / 2, d / 2] });
const pose = (floor, { eye = [0, EYE_UP, 0], yaw = 0, pitch = 0, ceiling = 4, frames = 1, arm } = {}) => {
  const memo = createSoldierMemo();
  let out;
  for (let i = 0; i < frames; i++) out = thirdPose({ eye, yaw, pitch, eyeUp: EYE_UP, solid: solidOf(floor), floorAt: () => 0, ceiling, arm, dt: 1 / 60, memo });
  return out;
};
const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};

describe('the walk seen from behind', () => {
  it('stands the camera the arm behind him and a shoulder to his right in an open room', () => {
    // (yaw 0 looks to the bow, −z: behind is +z, his right +x)
    const p = pose(box(20), { frames: 2 });
    expect(p.at[2]).toBeCloseTo(WALK_VIEW.arm, 1);
    expect(p.at[0]).toBeCloseTo(WALK_VIEW.side, 1);
    expect(p.at[1]).toBeCloseTo(EYE_UP - WALK_VIEW.shoulder + WALK_VIEW.up, 3);
    expect(p.squeezed).toBe(false);
    // (the view the eye's own: the way he looks)
    expect(p.lookAt[2] - p.at[2]).toBeCloseTo(-1, 5);
  });

  it('pulls the arm in at once where a 2.30 m-wide room would put it through the wall', () => {
    // (he looks along −x: the arm goes out toward +x, the wall 1.15 m off)
    const p = pose(box(2.3), { yaw: Math.PI / 2 });
    expect(p.arm).toBeLessThan(1.15);
    expect(p.at[0]).toBeLessThanOrEqual(1.15);
    expect(p.squeezed).toBe(false);
  });

  it('goes to his eyes when his back is to the wall', () => {
    const p = pose(box(4), { eye: [0, EYE_UP, 14.8] });
    expect(p.arm).toBeLessThan(WALK_VIEW.squeeze);
    expect(p.squeezed).toBe(true);
  });

  it('never stands the camera where he could not: off a walked floor’s edge, a closed door, a fitting', () => {
    // (a console 1 m behind him: not walkable, so solid to the arm)
    const floor = { bounds: [-10, 10, -10, 10], walkable: (x, z) => !(z > 0.9 && z < 2 && Math.abs(x) < 3) };
    const p = pose(floor);
    expect(p.arm).toBeLessThan(0.95);
    const solid = solidOf(floor);
    expect(solid(0, 1, 1.5)).toBe(true);
    expect(solid(0, 1, 0)).toBe(false);
    expect(solid(11, 1, 0)).toBe(true);
  });

  it('is kept off the floor and under the ceiling', () => {
    // (looking up hard: the arm swings down toward the deck)
    const low = pose(box(20), { pitch: 1.2, frames: 3 });
    expect(low.at[1]).toBeGreaterThanOrEqual(0.18 - 1e-9);
    // (looking down hard under a 2.4 m roof)
    const high = pose(box(20), { pitch: -1.4, ceiling: 2.4, frames: 3 });
    expect(high.at[1]).toBeLessThanOrEqual(2.4 - 0.14 + 1e-9);
  });

  it('eases the arm back out once clear, over about a fifth of a second', () => {
    const memo = createSoldierMemo();
    const narrow = solidOf(box(2.3));
    const open = solidOf(box(20));
    const at = (solid, dt) => thirdPose({ eye: [0, EYE_UP, 0], yaw: Math.PI / 2, eyeUp: EYE_UP, solid, floorAt: () => 0, ceiling: 4, dt, memo }).arm;
    const pulled = at(narrow, 1 / 60);
    const after = at(open, 1 / 60);
    expect(after).toBeGreaterThan(pulled);
    expect(after).toBeLessThan(WALK_VIEW.arm);
    let arm = after;
    for (let i = 0; i < 60; i++) arm = at(open, 1 / 60);
    expect(arm).toBeGreaterThan(WALK_VIEW.arm - 0.05);
  });

  it('reads a room’s ceiling from its floor and the plan’s height', () => {
    expect(ceilingOf({ id: 'corridor' }, ROOMS)).toBeCloseTo(ROOMS.corridor.size[1]);
    expect(ceilingOf({ id: 'control', floor: 9.4 }, ROOMS)).toBeCloseTo(9.4 + ROOMS.control.size[1]);
    expect(ceilingOf({ id: 'lift', ceiling: 3.1 }, ROOMS)).toBeCloseTo(3.1);
    expect(ceilingOf({ id: 'deck' }, ROOMS)).toBeNull();
  });
});

describe('the blend between the two views', () => {
  it('reaches his eyes in about a quarter of a second, and back', () => {
    let k = 0;
    for (let t = 0; t < 0.25; t += 1 / 60) k = stepBlend(k, { first: true, dt: 1 / 60 });
    expect(k).toBeGreaterThan(0.94);
    for (let t = 0; t < 0.5; t += 1 / 60) k = stepBlend(k, { first: false, dt: 1 / 60 });
    expect(k).toBe(0);
  });
  it('goes to the eyes while squeezed, and at once under less motion', () => {
    expect(stepBlend(0, { squeezed: true, dt: 1 })).toBe(1);
    expect(stepBlend(0, { first: true, reduced: true })).toBe(1);
    expect(stepBlend(1, { first: false, reduced: true })).toBe(0);
  });
  it('puts the eye ahead of his face out of his eyes, and his feet under it from behind', () => {
    expect(bodyAt([0, EYE_UP, 0], 0, EYE_UP, 0)).toEqual([0, 0, 0]);
    const first = bodyAt([0, EYE_UP, 0], 0, EYE_UP, 1);
    // (looking to the bow, −z: his feet stand EYE behind, +z)
    expect(first[2]).toBeCloseTo(EYE);
    const look = eyePose([0, EYE_UP, 0], 0, 0);
    expect(look.look[2]).toBeLessThan(0);
  });
  it('turns his body to the way he walks from behind, and to his look out of his eyes', () => {
    expect(facingOf({ yaw: 0.2, look: 1, heading: 2, moving: true, k: 0 })).toBe(2);
    expect(facingOf({ yaw: 0.2, look: 1, heading: 2, moving: false, k: 0 })).toBe(0.2);
    expect(facingOf({ yaw: 0.2, look: 1, heading: 2, moving: true, k: 1 })).toBe(1);
    expect(turnYaw(0, 3, 0.1)).toBeCloseTo(WALK_VIEW.turn * 0.1);
    expect(turnYaw(3.1, -3.1, 0.1)).toBeCloseTo(-3.1);
    expect(turnYaw(Number.NaN, 1, 0)).toBe(1);
  });
  it('holds the camera for the call, the plot, the duel and any view not walked', () => {
    expect(cineOf({})).toBe(false);
    for (const one of [{ onFoot: false }, { holo: true }, { gliding: true }, { held: true }, { duel: true }]) expect(cineOf(one)).toBe(true);
  });
});

// a figure: a helmet and a suit of its own, as Vader's file has them
function figure({ helmet = true } = {}) {
  const root = new T.Group();
  const part = (name) => {
    const m = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ name }));
    m.castShadow = true;
    root.add(m);
    return m;
  };
  const suit = part('suit');
  const head = helmet ? part('helmet') : null;
  const walks = [];
  return {
    suit, head, walks,
    person: {
      root,
      put({ x, z, yaw, floor = 0 }, scene) {
        root.position.set(x, floor, z);
        root.rotation.y = yaw + Math.PI;
        if (root.parent !== scene) scene.add(root);
      },
      away() { root.parent?.remove(root); },
      walk(speed) { walks.push(speed); },
    },
  };
}
const roomOf = (id, w = 20) => {
  const camera = new T.PerspectiveCamera();
  camera.rotation.order = 'YXZ';
  camera.position.set(0, EYE_UP, 0);
  return { id, scene: new T.Scene(), camera, floor: box(w) };
};
const settle = async () => new Promise((r) => setTimeout(r, 0));
const frameOf = (walker, room, opts = {}) => walker.frame(room, 1 / 60, { floor: room.floor, ground: () => 0, ceiling: 4, eyeUp: EYE_UP, ...opts });

describe('the one walked, seen', () => {
  it('keeps P’s choice across a lift’s ride to another deck, and for the visit', async () => {
    const storage = store();
    const fig = figure();
    const walker = createWalker({ personOf: () => Promise.resolve(fig.person), who: () => 'vader', storage });
    expect(walker.view).toBe('third');
    const corridor = roomOf('corridor', 3.3);
    frameOf(walker, corridor)?.();
    expect(walker.toggle()).toBe('first');
    expect(storage.getItem(VIEW_KEPT)).toBe('first');
    const hangar = roomOf('hangar', 36);
    frameOf(walker, hangar)?.();
    expect(walker.view).toBe('first');
    // (a walker made again in the visit reads it back)
    expect(createWalker({ personOf: () => Promise.resolve(null), who: () => 'vader', storage }).view).toBe('first');
    await settle();
  });

  it('moves the camera behind him for the picture alone and gives the eye back exactly', async () => {
    const fig = figure();
    const walker = createWalker({ personOf: () => Promise.resolve(fig.person), who: () => 'vader', storage: store() });
    const room = roomOf('bridge');
    room.camera.rotation.set(-0.2, 7.5, 0);
    const back = frameOf(walker, room);
    expect(Math.hypot(room.camera.position.x, room.camera.position.z)).toBeGreaterThan(1);
    back();
    expect(room.camera.position.toArray()).toEqual([0, EYE_UP, 0]);
    // (the yaw as the drag left it, past a whole turn: not one read back off a quaternion)
    expect(room.camera.rotation.y).toBe(7.5);
    expect(room.camera.rotation.x).toBe(-0.2);
    await settle();
  });

  it('stands his figure under the eye, hides his helmet out of his eyes and gives it back, his shadow untouched', async () => {
    const fig = figure();
    const walker = createWalker({ personOf: () => Promise.resolve(fig.person), who: () => 'vader', storage: store(), reduced: true });
    const room = roomOf('corridor', 3.3);
    frameOf(walker, room)?.();
    await settle();
    frameOf(walker, room)?.();
    expect(fig.person.root.parent).toBe(room.scene);
    expect(fig.head.visible).toBe(true);
    walker.toggle();
    expect(frameOf(walker, room)).toBeNull();
    expect(fig.head.visible).toBe(false);
    expect(fig.suit.visible).toBe(true);
    expect(fig.head.castShadow).toBe(true);
    walker.toggle();
    frameOf(walker, room)?.();
    expect(fig.head.visible).toBe(true);
  });

  it('hides the whole figure out of his eyes where his head is no part of its own', async () => {
    const fig = figure({ helmet: false });
    const walker = createWalker({ personOf: () => Promise.resolve(fig.person), who: () => 'piett', storage: store(), reduced: true });
    const room = roomOf('bridge');
    frameOf(walker, room)?.();
    await settle();
    walker.toggle();
    frameOf(walker, room);
    expect(fig.person.root.visible).toBe(false);
    walker.toggle();
    frameOf(walker, room)?.();
    expect(fig.person.root.visible).toBe(true);
  });

  it('leaves the camera and his head to the call, and takes him out for the plot', async () => {
    const fig = figure();
    const walker = createWalker({ personOf: () => Promise.resolve(fig.person), who: () => 'vader', storage: store(), reduced: true });
    const room = roomOf('holocomm');
    frameOf(walker, room)?.();
    await settle();
    walker.toggle();
    frameOf(walker, room);
    expect(fig.head.visible).toBe(false);
    // (the Emperor's call kneels him: his head is given back and he is the call's)
    expect(frameOf(walker, room, { held: true })).toBeNull();
    expect(fig.head.visible).toBe(true);
    expect(fig.person.root.parent).toBe(room.scene);
    expect(frameOf(walker, room, { cine: true })).toBeNull();
    expect(fig.person.root.parent).toBeNull();
    expect(room.camera.position.toArray()).toEqual([0, EYE_UP, 0]);
  });

  it('walks his figure as fast as the eye goes, and stands it when the eye stops', async () => {
    const fig = figure();
    const walker = createWalker({ personOf: () => Promise.resolve(fig.person), who: () => 'vader', storage: store() });
    const room = roomOf('corridor', 3.3);
    frameOf(walker, room)?.();
    await settle();
    for (let i = 0; i < 30; i++) {
      room.camera.position.z -= 1.4 / 60;
      frameOf(walker, room)?.();
    }
    expect(fig.walks.at(-1)).toBeGreaterThan(1.2);
    for (let i = 0; i < 30; i++) frameOf(walker, room)?.();
    expect(fig.walks.at(-1)).toBe(0);
  });
});
