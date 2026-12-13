import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// Each figure's tick, as a room's step hands it: the figure's group and the
// budget it was given (cast/budget.js), turned over that same step.
const ticks = vi.hoisted(() => []);
vi.mock('../cast/figures', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    figure(name, opts) {
      const f = real.figure(name, opts);
      f.tick = (dt, budget = null) => ticks.push({ name, group: f.group, rate: budget ? budget.rate(f.group) : null });
      return f;
    },
  };
});

const { default: charms } = await import('./charms');
const { default: potions } = await import('./potions');
const { default: library } = await import('./library');
const { default: hogshead } = await import('./hogshead');
const { default: gryffindor } = await import('./common/gryffindor');

// a camera 3 m from the figure, looking at it or the other way
const eye = (group, toward) => {
  const at = group.getWorldPosition(new THREE.Vector3());
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 100);
  camera.position.set(at.x + 3, at.y + 1.5, at.z);
  camera.lookAt(toward ? at.clone().setY(at.y + 1) : new THREE.Vector3(at.x + 10, at.y + 1.5, at.z));
  return camera;
};

const step = (room, camera) => {
  ticks.length = 0;
  room.step(1 / 60, { camera, at: null });
  return ticks.slice();
};

describe('the rooms’ lone figures, posed only on screen (cast/budget.js)', () => {
  const rooms = {
    flitwick: charms.build(null, { tier: 'low' }),
    snape: potions.build(null, { tier: 'low' }),
    pince: library.build(null, { tier: 'low' }),
    aberforth: hogshead.build(null, { tier: 'low', props: { hour: 20, found: {} } }),
    nick: gryffindor.build(null, { tier: 'low' }),
  };

  it('hands each its room’s budget: every frame in view, its pose held out of it', () => {
    for (const [name, room] of Object.entries(rooms)) {
      room.group.updateMatrixWorld(true);
      const [first] = step(room, null).filter((t) => t.name === name);
      expect(first, name).toBeTruthy();
      // (with no camera, every figure is posed every frame, as before the budget)
      expect(first.rate, name).toBe(1);
      const [seen] = step(room, eye(first.group, true)).filter((t) => t.name === name);
      expect(seen.rate, name).toBe(1);
      const [away] = step(room, eye(first.group, false)).filter((t) => t.name === name);
      expect(away.rate, name).toBe(0);
    }
  });
});
