import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { BODIES, bodyFile, BODY_HEIGHT, OLIVE_GREY, PACE, STAND, STANDS, UNIFORM, WAIT, beatAt, lengthOf, scaleFor, standOf } from './deckCrew';
import { BRIDGE_CREW } from './bridge';
import { GUNNERY, GUNNERY_CREW } from './gunnery';
import { CONTROL, CONTROL_CREW } from './control';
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

describe('how each kind stands', () => {
  it('stands a trooper to attention, arms at his sides, and an officer at parade rest', () => {
    // (the game's unarmed stand: a trooper's gloves never through his back plate)
    expect(STANDS.trooper).toBe('idle');
    expect(standOf('trooper')).toBe('idle');
    expect(standOf('officer')).toBe(STAND);
    expect(standOf('admiral')).toBe(STAND);
    // (a body without the clip keeps the officers' stand rather than none)
    expect(standOf('trooper', () => false)).toBe(STAND);
  });
});

describe('the bridge’s crew', () => {
  const walkable = (x, z, y) => (y < -1 ? Math.abs(x) > 1.3 && Math.abs(x) < 5.3 && z > -4 && z < 6.4 : Math.abs(x) < 1.06 || z > 6.66);
  it('is unnamed officers and troopers on the owner’s bodies, each on a floor of the room', () => {
    // (five posts: Piett at the glass is one of the two people now, stood by ./deckPerson.js)
    expect(BRIDGE_CREW.length).toBeGreaterThanOrEqual(5);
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

describe('the new rooms’ watches', () => {
  it('stands the gunnery room’s watch inside it, clear of the stations, the plot and the gunnery station’s spot', () => {
    for (const p of GUNNERY_CREW) {
      const [x, z] = p.at;
      expect(Math.abs(x)).toBeLessThan(GUNNERY.half - 0.9);
      expect(z).toBeGreaterThan(GUNNERY.fore + 1.9);
      expect(z).toBeLessThan(GUNNERY.aft - 0.5);
      expect(GUNNERY.stations.some((s) => Math.abs(x - s) < 0.75) && z < GUNNERY.fore + 2.9).toBe(false);
      expect(Math.hypot(x + 1.1, z + 1.45)).toBeGreaterThan(0.9);
    }
  });
  it('stands flight control’s watch on the booth’s own deck, behind the hangar’s aft wall', () => {
    for (const p of CONTROL_CREW) {
      expect(p.y).toBeGreaterThanOrEqual(CONTROL.floor);
      expect(p.at[1]).toBeGreaterThan(CONTROL.glass + 0.5);
      expect(p.at[1]).toBeLessThan(CONTROL.glass + CONTROL.depth);
      expect(Math.abs(p.at[0])).toBeLessThan(CONTROL.half);
    }
    // (the glass stands just inside the hangar's aft wall, at 30.8: nothing of the booth is in his room)
    expect(CONTROL.glass).toBeGreaterThan(30.5);
  });
  it('names no one in either', () => {
    expect([...GUNNERY_CREW, ...CONTROL_CREW].every((p) => p.name === undefined && p.line === undefined)).toBe(true);
  });
});

describe('Admiral Piett on the bridge', () => {
  it('is not of the watch: he is one of the two people, stood where he was left (./deckPerson.js)', () => {
    expect(BRIDGE_CREW.some((p) => p.known || p.id === 'piett' || p.kind === 'admiral')).toBe(false);
  });
  it('is the generated admiral at the 1.73 m he was made at: his body is not scaled', () => {
    expect(scaleFor(undefined)).toBe(1);
    expect(scaleFor(1.73) * BODY_HEIGHT).toBeCloseTo(1.73);
  });
  it('keeps the other body ready: the game’s officer in a fleet officer’s olive-grey (tunic, breeches and cap, nothing else)', () => {
    expect(UNIFORM).toEqual(['M_Torso_05', 'M_Leg_03', 'SP_ImperialOfficer_Hat_mat_hat']);
    const [r, g, b] = [OLIVE_GREY >> 16, (OLIVE_GREY >> 8) & 255, OLIVE_GREY & 255];
    expect(g).toBeGreaterThan(r);
    expect(r).toBeGreaterThan(b);
    expect(g - b).toBeLessThan(40);
  });
});

describe('the generated admiral’s body', () => {
  it('has a committed cut for every level, and the game’s bodies keep the game’s own rule', () => {
    for (const level of ['ultra', 'high', 'mid', 'low']) expect(existsSync(`public${bodyFile('admiral', level)}`), level).toBe(true);
    expect(bodyFile('admiral', 'low')).toMatch(/crew-admiral-piett\.lo\.glb$/);
    expect(bodyFile('officer', 'low')).toMatch(/officer\.lod1\.glb$/);
    expect(Object.keys(BODIES)).toEqual(['officer', 'trooper', 'admiral']);
  });
});

