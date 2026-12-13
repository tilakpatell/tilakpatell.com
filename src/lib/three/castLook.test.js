import { describe, expect, it } from 'vitest';
import { BUILDS, MARK_KINDS, drawOf, lookFor, lookOf, seedOf, shipDrawOf } from './castLook';

// a people as its model describes it (the shape lib/three/castKits.js gives each body plan)
const PEOPLE = {
  palettes: [
    [0x5a6b4a, 0x3a2a1c, 0xd08a2a],
    [0x7a5a4a, 0x2a2a30, 0x60c0d0],
    [0x4a5a7a, 0x5a3a1c, 0xe0e0e0],
    [0x6a6a5a, 0x1c1c1c, 0xc03030],
    [0x8a7a5a, 0x3a4a2a, 0x90e040],
    [0x3a4a3a, 0x6a2a1c, 0xf0c060],
  ],
  builds: {
    lean: { scale: 0.96, bones: { Spine02: [0.9, 1, 0.9] } },
    standard: { scale: 1, bones: {} },
    heavy: { scale: 1.12, bones: { Spine02: [1.18, 1, 1.15], Head: [0.88, 0.88, 0.88] } },
  },
  kits: [[], ['helm'], ['pauldron.left', 'pauldron.right'], ['helm', 'pauldron.left', 'pauldron.right', 'plate']],
  marks: {
    'scar.face': { at: [0.04, 1.62, 0.1], dir: [0.6, -0.8, 0], len: 0.09, width: 0.012 },
    'scar.arm': { at: [0.32, 1.2, 0.02], dir: [0, -1, 0], len: 0.14, width: 0.014 },
    'burn.chest': { at: [-0.08, 1.3, 0.12], dir: [1, 0, 0], len: 0.06, width: 0.07 },
    'scar.back': { at: [0, 1.35, -0.12], dir: [0.7, 0.7, 0], len: 0.18, width: 0.012 },
  },
  limbs: { 'missing.left': ['LeftForeArm', 'LeftHand'] },
};

describe('a look from a seed', () => {
  it('is the same for the same seed, every time and in every browser', () => {
    expect(lookOf(42, PEOPLE)).toEqual(lookOf(42, PEOPLE));
    expect(lookOf('rime-17', PEOPLE)).toEqual(lookOf('rime-17', PEOPLE));
    expect(seedOf('rime-17')).toBe(seedOf('rime-17'));
    expect(Number.isInteger(seedOf('rime-17'))).toBe(true);
  });

  it('has the design’s persona fields: a palette, a build, marks and kit', () => {
    const look = lookOf(7, PEOPLE);
    expect(Object.keys(look).sort()).toEqual(['build', 'kit', 'marks', 'palette']);
    expect(look.palette).toBeGreaterThanOrEqual(0);
    expect(look.palette).toBeLessThan(PEOPLE.palettes.length);
    expect(BUILDS).toContain(look.build);
    expect(Array.isArray(look.marks)).toBe(true);
    expect(Array.isArray(look.kit)).toBe(true);
  });

  it('spreads over every palette, build and kit across a hundred seeds', () => {
    const looks = Array.from({ length: 100 }, (_, i) => lookOf(i, PEOPLE));
    expect(new Set(looks.map((l) => l.palette)).size).toBe(PEOPLE.palettes.length);
    expect(new Set(looks.map((l) => l.build)).size).toBe(BUILDS.length);
    expect(new Set(looks.map((l) => l.kit.join('+'))).size).toBe(PEOPLE.kits.length);
    expect(looks.some((l) => l.marks.length === 0)).toBe(true);
    expect(looks.some((l) => l.marks.length > 0)).toBe(true);
  });

  it('gives twelve of one people at least nine looks that differ in palette or build', () => {
    const twelve = Array.from({ length: 12 }, (_, i) => lookOf(`biped-${i}`, PEOPLE));
    expect(new Set(twelve.map((l) => `${l.palette}/${l.build}`)).size).toBeGreaterThanOrEqual(9);
  });

  it('lets the role decide first: a heavy is heavy and armoured, fodder light on kit, an ace marked', () => {
    for (let i = 0; i < 40; i++) {
      const heavy = lookOf(i, PEOPLE, { role: 'heavy' });
      expect(heavy.build).toBe('heavy');
      expect(heavy.kit.length).toBeGreaterThanOrEqual(2);
      expect(lookOf(i, PEOPLE, { role: 'fodder' }).kit.length).toBeLessThanOrEqual(1);
      expect(lookOf(i, PEOPLE, { role: 'ace' }).marks.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('works for a people with no marks or kits written', () => {
    const bare = { palettes: PEOPLE.palettes, builds: PEOPLE.builds };
    expect(lookOf(3, bare)).toMatchObject({ marks: [], kit: [] });
  });
});

describe('a persona’s look', () => {
  it('is the persona’s own when it carries one, the seed’s otherwise', () => {
    const own = { palette: 2, build: 'lean', marks: ['scar.face'], kit: ['helm'] };
    expect(lookFor({ id: 'x', seed: 9, look: own }, PEOPLE)).toEqual(own);
    expect(lookFor({ id: 'x', seed: 9, role: 'heavy' }, PEOPLE)).toEqual(lookOf(9, PEOPLE, { role: 'heavy' }));
    expect(lookFor({ id: 'rime-3' }, PEOPLE)).toEqual(lookOf('rime-3', PEOPLE));
  });

  it('reads a look off the wire or a save warily: unknown parts dropped, numbers held in range', () => {
    const odd = { palette: 99, build: 'giant', marks: ['scar.face', 'nonsense', 4], kit: ['helm', 'crown'] };
    const look = lookFor({ id: 'x', look: odd }, PEOPLE);
    expect(look.palette).toBeLessThan(PEOPLE.palettes.length);
    expect(look.build).toBe('standard');
    expect(look.marks).toEqual(['scar.face']);
    expect(look.kit).toEqual(['helm']);
  });
});

describe('what is drawn for a look', () => {
  it('tints by the palette, scales the build’s bones, shows the kit', () => {
    const plan = drawOf({ palette: 3, build: 'heavy', marks: [], kit: ['helm', 'plate'] }, PEOPLE);
    expect(plan.tint).toEqual(PEOPLE.palettes[3]);
    expect(plan.scale).toBe(1.12);
    expect(plan.bones.Spine02).toEqual([1.18, 1, 1.15]);
    expect(plan.show).toEqual(['helm', 'plate']);
    expect(plan.scars).toEqual([]);
  });

  it('draws scars and burns where the people’s marks are, of their kind', () => {
    const plan = drawOf({ palette: 0, build: 'standard', marks: ['scar.face', 'burn.chest'], kit: [] }, PEOPLE);
    expect(plan.scars).toHaveLength(2);
    expect(plan.scars[0]).toMatchObject({ kind: 'scar', at: PEOPLE.marks['scar.face'].at, len: 0.09 });
    expect(plan.scars[1].kind).toBe('burn');
    expect(MARK_KINDS).toEqual(expect.arrayContaining(['scar', 'burn']));
  });

  it('collapses a missing limb’s bones, at most four scars drawn', () => {
    const plan = drawOf({ palette: 0, build: 'lean', marks: ['missing.left', 'scar.face', 'scar.arm', 'burn.chest', 'scar.back'], kit: [] }, PEOPLE);
    expect(plan.bones.LeftForeArm).toEqual([0.001, 0.001, 0.001]);
    expect(plan.scars.length).toBeLessThanOrEqual(4);
  });
});

describe('a ship for a look', () => {
  const FAMILY = {
    palettes: PEOPLE.palettes,
    parts: ['pods', 'fins'],
    scorch: [
      [0.3, 0.1, 0.2],
      [-0.2, 0.05, -0.3],
      [0, -0.1, 0.1],
    ],
  };

  it('is painted in the pilot’s palette, scorched by its marks, its kit a part shown', () => {
    const plan = shipDrawOf({ palette: 1, build: 'standard', marks: ['scar.face', 'burn.chest'], kit: ['helm'] }, FAMILY);
    expect(plan.tint).toEqual(PEOPLE.palettes[1]);
    expect(plan.scorch).toHaveLength(2);
    expect(plan.scorch[0].at).toEqual(FAMILY.scorch[0]);
    expect(plan.show.length).toBeGreaterThanOrEqual(1);
    expect(FAMILY.parts).toEqual(expect.arrayContaining(plan.show));
  });

  it('is the same ship for the same look', () => {
    const look = lookOf(11, PEOPLE);
    expect(shipDrawOf(look, FAMILY)).toEqual(shipDrawOf(look, FAMILY));
  });
});
