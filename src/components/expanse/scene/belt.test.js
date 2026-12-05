import { describe, expect, it } from 'vitest';
import { BELT_ROCKS, ROCKS_NEAR, createBelt, rocksOf } from './belt';
import { RING_FRAG } from './ringLook';

const belt = { inner: 900, outer: 1100, mid: 1000, thick: 10, kind: 'ice', colours: ['#cfe3ee', '#8fa7b6'], dust: 0.5, seed: 123456, revs: 4 };

describe('a belt’s rocks', () => {
  it('are scattered the same every time, inside the belt, thicker towards its middle', () => {
    const a = rocksOf(belt, 400);
    expect(rocksOf(belt, 400)).toEqual(a);
    expect(rocksOf({ ...belt, seed: 7 }, 400)).not.toEqual(a);
    let middle = 0;
    for (const p of a) {
      const out = Math.hypot(p.at[0], p.at[2]);
      expect(out).toBeGreaterThanOrEqual(belt.inner);
      expect(out).toBeLessThanOrEqual(belt.outer);
      expect(Math.abs(p.at[1])).toBeLessThanOrEqual(belt.thick);
      expect(p.size).toBeGreaterThan(1);
      expect(p.size).toBeLessThan(6);
      if (Math.abs(out - belt.mid) < 50) middle++;
    }
    expect(middle / a.length).toBeGreaterThan(0.6);
  });
});

describe('a belt, drawn', () => {
  it('is a band of dust on a ring’s own program, thinner, and one instanced draw of rocks', () => {
    const b = createBelt(belt, { tier: 'mid' });
    const dust = b.group.getObjectByName('belt-dust');
    const rocks = b.group.getObjectByName('belt-rocks');
    expect(dust.material.fragmentShader).toBe(RING_FRAG);
    expect(dust.material.uniforms.uDim.value).toBeGreaterThan(0.1);
    expect(dust.material.uniforms.uDim.value).toBeLessThan(0.85);
    // (rubble, not a ring: all but unbanded, so it clumps and has no swept gaps)
    expect(dust.material.uniforms.uBand.value).toBeLessThan(0.3);
    expect(RING_FRAG).toContain('mix(1.0, gap, uBand)');
    expect(dust.material.uniforms.uSun.value.length()).toBe(0);
    expect(rocks.isInstancedMesh).toBe(true);
    expect(rocks.count).toBe(BELT_ROCKS.mid);
    expect(createBelt(belt, { tier: 'low' }).group.getObjectByName('belt-rocks').count).toBeLessThan(rocks.count);
    b.dispose();
  });
  it('turns as one on the orbits’ clock, and draws its rocks only from near once it is readied', () => {
    const b = createBelt(belt);
    const rocks = b.group.getObjectByName('belt-rocks');
    b.update(0, [0, 5000, 0]);
    expect(b.group.rotation.y).toBe(0);
    expect(rocks.visible).toBe(true); // (as made, till readied: its program is made with the system's)
    b.readied();
    b.update(65536 / 8, [0, 5000, 0]);
    expect(b.group.rotation.y).toBeCloseTo(Math.PI, 9); // (four turns a cycle: half a turn in an eighth of one)
    expect(rocks.visible).toBe(false);
    b.update(0, [1000, 20, 0]);
    expect(rocks.visible).toBe(true);
    b.update(0, [0, 0, 0]); // (at the star: the belt's inner edge is 900 off, the limit)
    expect(rocks.visible).toBe(belt.inner <= ROCKS_NEAR);
    b.update(0, [belt.outer + ROCKS_NEAR + 50, 0, 0]);
    expect(rocks.visible).toBe(false);
    b.dispose();
  });
});
