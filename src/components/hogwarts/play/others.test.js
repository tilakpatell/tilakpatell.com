import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createOthers, makeStudent, sway } from './others';

describe('a student, to the others', () => {
  it('is one mesh, robes and a pointed hat, a first-year’s height, and a broom under one who flies', () => {
    const f = makeStudent();
    const meshes = [];
    f.group.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes).toEqual([f.body, f.broom]);
    expect(f.broom.visible).toBe(false);
    sway(f, 0, { ride: true });
    expect(f.broom.visible).toBe(true);
    sway(f, 0, { moving: true });
    expect(f.broom.visible).toBe(false);
    expect(f.top).toBeCloseTo(1.85);
    f.dispose();
  });

  it('rises walking, leans into the wind flying, and stands at rest', () => {
    const f = makeStudent();
    for (let i = 0; i < 120; i++) sway(f, i / 60 + 0.1, { moving: true }, 1 / 60);
    expect(f.gait).toBeGreaterThan(0.99);
    expect(f.body.rotation.x).toBeCloseTo(0, 3);
    for (let i = 0; i < 120; i++) sway(f, 2 + i / 60, { moving: true, ride: true }, 1 / 60);
    expect(f.body.rotation.x).toBeCloseTo(0.5, 2);
    expect(f.body.position.y).toBeCloseTo(0, 3); // (no step in the air)
    for (let i = 0; i < 240; i++) sway(f, 4 + i / 60, { moving: false }, 1 / 60);
    expect(f.body.rotation.x).toBeCloseTo(0, 2);
    f.dispose();
  });
});

describe('the others at Hogwarts', () => {
  const ORIGIN = [0, -500, 0];
  const setUp = ({ room = null, riding = null, away = false } = {}) => {
    const scene = new THREE.Scene();
    const said = [];
    const rooms = { room, id: room?.id ?? null, walker: room ? { state: { x: ORIGIN[0] + 3, z: ORIGIN[2] - 4, yaw: 0, speed: 1 } } : null };
    const others = createOthers({ scene, floorAt: () => 12, rooms, origin: ORIGIN, walker: () => ({ x: 40, z: 50, yaw: 0, speed: 2.4 }), rider: () => riding, away: () => away });
    others.online(() => ({ pose: (h, flags) => said.push([h, flags]), list: () => [] }));
    return { scene, said, others };
  };

  it('says where you walk on the grounds, and stands the others on them', () => {
    const { scene, said, others } = setUp();
    others.step(1 / 60);
    expect(said[0]).toEqual([expect.objectContaining({ x: 40, z: 50, y: 0, speed: 2.4 }), { area: 'grounds' }]);
    expect(scene.children).toContain(others.group);
    expect(others.group.position.toArray()).toEqual([0, 0, 0]);
    others.dispose();
    expect(scene.children).not.toContain(others.group);
  });

  it('says where you fly, as high over the ground as the broom is', () => {
    const { said, others } = setUp({ riding: { p: [1, 30, 2], yaw: 0.4, spd: 12 } });
    others.step(1 / 60);
    expect(said[0]).toEqual([expect.objectContaining({ x: 1, z: 2, y: 18, speed: 12 }), { area: 'grounds', ride: true }]);
  });

  it('in a room says its frame and its floor, and stands the others where the room does', () => {
    const { said, others } = setUp({ room: { id: 'staircase', floorAt: () => 7 } });
    others.step(1 / 60);
    expect(said[0]).toEqual([expect.objectContaining({ x: 3, z: -4, y: 7, speed: 1 }), { area: 'staircase' }]);
    expect(others.group.position.toArray()).toEqual(ORIGIN);
    const stood = setUp({ room: { id: 'astronomy', origin: [100, 60, -200] } });
    stood.others.step(1 / 60);
    expect(stood.others.group.position.toArray()).toEqual([100, 60, -200]);
  });

  it('says you’re gone while the world has you on its rails, and goes on with no room handed in', () => {
    const { said, others } = setUp({ away: true });
    others.step(1 / 60);
    expect(said[0][1]).toEqual({ area: 'grounds', inside: true });
    others.online(null);
    expect(() => others.step(1 / 60)).not.toThrow();
    others.online(() => null);
    expect(() => others.step(1 / 60)).not.toThrow();
  });
});
