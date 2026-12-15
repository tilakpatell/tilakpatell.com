import { describe, expect, it } from 'vitest';
import { BODIES, PACE, WAIT, beatAt, lengthOf } from './deckCrew';
import { BRIDGE_CREW } from './bridge';
import { CORRIDOR_CREW } from './corridor';
import { HANGAR_CREW } from './hangar';

describe('a crew member’s beat', () => {
  const post = { id: 'p', kind: 'officer', at: [0, 5], beat: [[0, 5], [0, -5]] };
  it('stands a post with no beat where it is, facing its yaw', () => {
    expect(beatAt({ at: [2, 3], yaw: 1 }, 99)).toEqual({ x: 2, z: 3, yaw: 1, speed: 0 });
  });
  it('walks out at a watch-keeper’s pace, facing the way it goes', () => {
    const at = beatAt(post, 2);
    expect(at.z).toBeCloseTo(5 - 2 * PACE);
    expect(at.yaw).toBeCloseTo(0); // toward the bow
    expect(at.speed).toBe(PACE);
  });
  it('waits at the far end, then walks back the same way, turned about', () => {
    const out = lengthOf(post.beat) / PACE;
    expect(beatAt(post, out + WAIT / 2)).toMatchObject({ z: -5, speed: 0 });
    const back = beatAt(post, out + WAIT + 1);
    expect(back.z).toBeCloseTo(-5 + PACE);
    expect(Math.abs(back.yaw)).toBeCloseTo(Math.PI);
    // and is home again a whole round later
    expect(beatAt(post, 2 * (out + WAIT)).z).toBeCloseTo(5);
  });
  it('turns the corners of a beat with more than one leg', () => {
    const bent = { at: [0, 0], beat: [[0, 0], [0, -2], [3, -2]] };
    expect(lengthOf(bent.beat)).toBe(5);
    const at = beatAt(bent, 3 / PACE);
    expect(at.z).toBeCloseTo(-2);
    expect(at.x).toBeCloseTo(1);
  });
});

describe('the bridge’s crew', () => {
  const walkable = (x, z, y) => (y < -1 ? Math.abs(x) > 1.3 && Math.abs(x) < 5.3 && z > -4 && z < 6.4 : Math.abs(x) < 1.06 || z > 6.66);
  it('is unnamed officers and troopers on the owner’s bodies, each on a floor of the room', () => {
    expect(BRIDGE_CREW.length).toBeGreaterThanOrEqual(6);
    for (const post of BRIDGE_CREW) {
      expect(Object.keys(BODIES)).toContain(post.kind);
      expect(post.name).toBeUndefined();
      expect(post.line).toBeUndefined();
      for (const [x, z] of [post.at, ...(post.beat ?? [])]) expect(walkable(x, z, post.y ?? 0), `${post.id} at ${x}, ${z}`).toBe(true);
    }
    expect(new Set(BRIDGE_CREW.map((p) => p.id)).size).toBe(BRIDGE_CREW.length);
  });
  it('keeps the head of the command walk clear: the capital lane’s command station stands there', () => {
    for (const post of BRIDGE_CREW) for (const [x, z] of [post.at, ...(post.beat ?? [])]) expect(Math.hypot(x, z + 4.4)).toBeGreaterThan(0.9);
  });
});

describe('the passage’s and the flight deck’s crew', () => {
  it('walks the passage inside its walls, clear of the things left along them', () => {
    for (const post of CORRIDOR_CREW) for (const [x, z] of [post.at, ...(post.beat ?? [])]) {
      expect(Math.abs(x)).toBeLessThan(0.9);
      expect(Math.abs(z)).toBeLessThan(17.3);
    }
  });
  it('keeps the flight deck’s crew on the open deck between the berths, off the hangar station’s spot', () => {
    for (const post of HANGAR_CREW) for (const [x, z] of [post.at, ...(post.beat ?? [])]) {
      expect(Math.abs(x)).toBeLessThan(5);
      expect(z).toBeGreaterThan(-29.5);
      expect(z).toBeLessThan(30.8);
      expect(Math.hypot(x, z - 24)).toBeGreaterThan(1.5);
    }
  });
  it('gives no one a name or a line, and every post its own id', () => {
    const all = [...BRIDGE_CREW, ...CORRIDOR_CREW, ...HANGAR_CREW];
    expect(all.every((p) => p.name === undefined && p.line === undefined && Object.keys(BODIES).includes(p.kind))).toBe(true);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
  });
});
