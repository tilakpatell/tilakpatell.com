import { describe, expect, it } from 'vitest';
import { BUILDS, drawOf, lookOf } from './castLook';
import { PEOPLE_KITS, SHIP_KITS, peopleKit, shipKit } from './castKits';

const PLANS = ['biped', 'quadruped', 'floater', 'swarm', 'serpent'];
const BIPED_BONES = new Set(['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']);
// (the biped's armour as scripts/meshy-peoples.mjs hangs it on its bones)
const PIECES = new Set(['helm', 'pauldron.left', 'pauldron.right', 'plate']);

describe('what each body plan can wear', () => {
  it('has a table for each of the five plans, and its ship', () => {
    expect(Object.keys(PEOPLE_KITS)).toEqual(PLANS);
    expect(Object.keys(SHIP_KITS)).toEqual(PLANS);
    expect(peopleKit('nobody')).toBe(PEOPLE_KITS.biped);
    expect(shipKit('nobody')).toBe(SHIP_KITS.biped);
  });

  it.each(PLANS)('%s: six palettes of three colours, every build, marks inside its box', (plan) => {
    const k = PEOPLE_KITS[plan];
    expect(k.palettes).toHaveLength(6);
    for (const p of k.palettes) {
      expect(p).toHaveLength(3);
      for (const c of p) expect(Number.isInteger(c) && c >= 0 && c <= 0xffffff).toBe(true);
    }
    expect(Object.keys(k.builds).sort()).toEqual([...BUILDS].sort());
    for (const m of Object.values(k.marks)) {
      for (const f of m.at) expect(f >= 0 && f <= 1).toBe(true);
      expect(m.len >= 0 && m.width > 0 && m.width <= 1).toBe(true);
    }
    // (a mark's name says its kind: what castLook draws it as)
    for (const name of Object.keys(k.marks)) expect(name).toMatch(/^(scar|burn)\./);
    expect(lookOf(1, k)).toMatchObject({ kit: expect.any(Array) });
  });

  it('scales only the biped’s own bones, and hangs only the pieces its model has', () => {
    const b = PEOPLE_KITS.biped;
    for (const build of Object.values(b.builds)) for (const bone of Object.keys(build.bones)) expect(BIPED_BONES.has(bone), bone).toBe(true);
    for (const bones of Object.values(b.limbs)) for (const bone of bones) expect(BIPED_BONES.has(bone), bone).toBe(true);
    for (const kit of b.kits) for (const p of kit) expect(PIECES.has(p), p).toBe(true);
  });

  it('makes a heavy bigger than a lean one, the head held back', () => {
    const b = PEOPLE_KITS.biped;
    expect(b.builds.heavy.scale).toBeGreaterThan(b.builds.lean.scale);
    expect(drawOf({ palette: 0, build: 'heavy', marks: [], kit: [] }, b).bones.Head[0]).toBeLessThan(1);
  });
});
