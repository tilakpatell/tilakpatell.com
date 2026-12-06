import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CREW_JUMP, createJumpDoor } from './jump';

vi.mock('../sounds', () => ({ fireSound: vi.fn() }));

describe('the crew doorway on both flight maps', () => {
  it('hands off the moving approach on the shot clock even when physics steps are capped', () => {
    let now = 5000;
    const door = createJumpDoor(new Group(), () => now);
    const ship = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
    for (let shot = 0; shot < 2; shot++) {
      door.fire('cruiser', ship, []);
      expect(CREW_JUMP.from(door.age)).toBeNull();
      now += 600;
      expect(CREW_JUMP.from(door.age)).toBeNull();
      now += 350;
      const approaching = door.pose(door.age);
      expect(CREW_JUMP.from(door.age)).toBe(950);
      now += 500;
      expect(door.age).toBe(1.45);
      expect(CREW_JUMP.from(door.age)).toBe(1150);
      expect(door.pose(door.age).z).toBeLessThan(approaching.z);
      door.clear();
    }
    door.dispose();
  });

  it('counts active time through a held tunnel and leaves a deliberate pause out', () => {
    let now = 0;
    const door = createJumpDoor(new Group(), () => now);
    const ship = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
    door.fire('cruiser', ship, []);
    now = 330;
    door.setPaused(true);
    now += 6000;
    door.setPaused(true);
    expect(door.age).toBe(0.33);
    door.setPaused(false);
    now += 1000;
    expect(door.age).toBe(1.33);
    door.clear(); // the mouth is gone, but the next system is still being built
    const tunnelAt = door.age;
    now += 12000;
    expect(door.age - tunnelAt).toBe(12);
    door.dispose();
  });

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

  it('keeps the door swirling, open, while the page’s jump is late to cover it', () => {
    // (the overlay's code still loading: the scene waits up to CREW_JUMP.wait for its flash)
    const parent = new Group();
    const door = createJumpDoor(parent);
    door.fire('cruiser', { x: 0, y: 0, z: 0, heading: 0, speed: 0 }, []);
    const swirl = parent.children[0].children[0].children[1];
    door.pose(CREW_JUMP.flight);
    const at = swirl.material.uniforms.uTime.value;
    door.pose(CREW_JUMP.flight + 2);
    expect(swirl.material.uniforms.uTime.value).toBeGreaterThan(at); // (not frozen at the mouth)
    for (const t of [CREW_JUMP.flight + 4, CREW_JUMP.flight + CREW_JUMP.wait, 60]) {
      door.pose(t);
      expect(parent.children[0].visible).toBe(true);
      expect(swirl.visible).toBe(true);
      expect(swirl.material.uniforms.uOpen.value).toBe(1); // (never shutting on a ship still in its mouth)
    }
    door.dispose();
  });
});
