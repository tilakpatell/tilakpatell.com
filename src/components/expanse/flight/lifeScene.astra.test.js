// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createLifeLayer } from './lifeScene';
import { expanseRow, planetSpecOf } from './planets';
import { worldOf } from '../../../lib/space/world';

const flat = { heightAt: () => 0, biomeAt: () => 0 };

describe('lifeScene', () => {
  it('makes nothing for a dead world: no draw, no brain', () => {
    // dead by Astra's own word: no habitability at all, on every kind of ground it makes (bare rock, a scorched
    // dry world, ice) and on a giant, each in a system nobody holds and no pirate works, so nothing of the site's
    // lives there either
    const DEAD = { 'e:-14,-20:2:1': 0, 'e:-14,-20:2:0': 2, 'e:-14,-20:2:7': 6, 'e:-14,-20:2:5': 4 };
    for (const [id, k] of Object.entries(DEAD)) {
      const world = worldOf(id);
      expect(world.k, id).toBe(k);
      expect(world.habitability, id).toBe(0);
      expect(expanseRow(id).system, id).toMatchObject({ faction: { id: 'independent' }, hazard: null });
      const spec = planetSpecOf(id);
      expect(spec.fauna?.density ?? 0, id).toBe(0);
      const scene = new THREE.Scene();
      const dead = createLifeLayer(scene, { spec, field: flat });
      dead.step({ x: 0, y: 300, z: 0, yaw: 0, pitch: 0, roll: 0 }, [0, 0, 0], 1 / 30);
      expect(dead.stats().dead, `${id}, ${spec.type}`).toBe(true);
      expect(scene.children, id).toHaveLength(0);
    }
  });
});
