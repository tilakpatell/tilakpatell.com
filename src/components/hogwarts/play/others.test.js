import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (the cast's figure and the broom are downloads: stand-ins here, what each was asked for kept)
const made = [];
vi.mock('../cast/figures', () => ({
  figure: (name, opts) => {
    made.push([name, opts]);
    return { group: new THREE.Group(), set: vi.fn(), tick: vi.fn(), dispose: vi.fn() };
  },
  studentFor: (seed) => `student-${'abcdef'[seed % 6]}`,
}));
vi.mock('./props', async (real) => ({ ...(await real()), makeProp: () => new THREE.Group() }));

const { createOthers, makeStudent, seated, sway } = await import('./others');

describe('a student, to the others', () => {
  it('is one of the cast’s students in their house, with a broom under one who flies, sat on it', () => {
    const f = makeStudent({ house: 'hufflepuff', id: 'a' });
    expect(made.at(-1)).toEqual([expect.stringMatching(/^student-[a-f]$/), expect.objectContaining({ house: 'hufflepuff' })]);
    // (the same body for the same student every time, and not one body for everyone)
    expect(makeStudent({ id: 'a' }) && made.at(-1)[0]).toBe(made.at(-2)[0]);
    const bodies = new Set(['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'].map((id) => (makeStudent({ id }), made.at(-1)[0])));
    expect(bodies.size).toBeGreaterThan(1);
    expect(f.house).toBe('hufflepuff');
    expect(f.broom.visible).toBe(false);
    sway(f, { ride: true, moving: true, speed: 12 });
    expect(f.broom.visible).toBe(true);
    expect(f.fig.set).toHaveBeenLastCalledWith({ base: 'drive', speed: 0, side: 0 });
    expect(f.fig.group.position.y).toBeLessThan(0);
    // (a figure not yet loaded is left where sway put it, to be sat once it can be measured)
    expect(seated(f, { ride: true })).toBe(null);
    expect(seated(f, { ride: false })).toBe(null);
    sway(f, { moving: true, speed: 2.4 });
    expect(f.broom.visible).toBe(false);
    expect(f.fig.set).toHaveBeenLastCalledWith({ base: null, speed: 2.4, side: 0 });
    sway(f, { moving: false });
    expect(f.fig.set).toHaveBeenLastCalledWith({ base: null, speed: 0, side: 0 });
    f.dispose();
    expect(f.fig.dispose).toHaveBeenCalled();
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
