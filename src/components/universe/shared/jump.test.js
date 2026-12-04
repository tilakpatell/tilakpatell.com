import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CREW_JUMP, createJumpDoor } from './jump';

vi.mock('../sounds', () => ({ fireSound: vi.fn() }));

describe('the crew doorway on both flight maps', () => {
  it('takes each ship from the bolt to the open mouth, then releases its effects', () => {
    const parent = new Group();
    const door = createJumpDoor(parent);
    const ship = { x: 0, y: 0, z: 25, heading: 0, speed: 0 };
    expect(door.fire('falcon', ship, [])).toBe(false);
    expect(parent.children).toHaveLength(0);
    for (const kind of ['cruiser', 'rv']) {
      expect(door.fire(kind, ship, [])).toBe(true);
      const [mouth, bolt] = parent.children[0].children;
      door.pose(0.1);
      expect(bolt.visible).toBe(true);
      expect(mouth.children[1].visible).toBe(false);
      const through = door.pose(CREW_JUMP.flight);
      expect(bolt.visible).toBe(false);
      expect(mouth.children[1].visible).toBe(true);
      expect(mouth.children[1].material.uniforms.uBlue.value).toBe(kind === 'rv' ? 1 : 0);
      expect([through.x, through.y, through.z]).toEqual(mouth.position.toArray());
      door.clear();
      expect(parent.children[0].visible).toBe(false);
    }
    door.dispose();
    expect(parent.children).toHaveLength(0);
  });
});
