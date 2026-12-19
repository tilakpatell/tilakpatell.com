import { describe, expect, it } from 'vitest';
import { CRATES, GRAIN_OF, LOOKS, PAINTS, ROOM_SETS, surfacesOf, tileOf } from './looks';
import { SURFACES } from './maps';
import { LEVELS, MIRROR, levelOf, mirrorShare } from './roomRules';
import { STRUCTURE } from './surfaces';
import { ROOMS } from './surfacesRooms';
import { HOME } from './surfacesHome';
import { EXPERIENCE } from './surfacesExperience';

const HEX = /^#[0-9a-f]{6}$/;
const cap = (k) => `${k[0].toUpperCase()}${k.slice(1)}`;

describe('the kit’s looks', () => {
  it('every look wears a surface that is painted, or is a plain one with a colour and a roughness', () => {
    for (const [name, look] of Object.entries(LOOKS)) {
      if (look.surface) {
        expect(SURFACES[look.surface], `${name}: ${look.surface}`).toBeTruthy();
        expect(look.plain, name).toBeUndefined();
      } else {
        expect([true, 'bare'], name).toContain(look.plain);
        expect(look.colour, name).toMatch(HEX);
        expect(look.roughness, name).toBeGreaterThan(0);
        expect(look.roughness, name).toBeLessThanOrEqual(1);
        expect(look.metalness, name).toBeGreaterThanOrEqual(0);
        expect(look.metalness, name).toBeLessThanOrEqual(1);
      }
      if (look.colour) expect(look.colour, name).toMatch(HEX);
      if (look.coat) expect(look.coat.length, name).toBe(2);
      if (look.grain) expect(look.grain.length, name).toBe(3);
      if (look.env) expect(look.env, name).toBeGreaterThan(0);
    }
    // (the table is one for both renderers: nothing may write to it)
    expect(Object.isFrozen(LOOKS)).toBe(true);
    expect(Object.isFrozen(ROOM_SETS)).toBe(true);
  });

  it('every paint and crate has its look, in its own tint', () => {
    expect(Object.keys(PAINTS).length).toBeGreaterThan(0);
    expect(Object.keys(CRATES).length).toBeGreaterThan(0);
    for (const [k, colour] of Object.entries(PAINTS)) expect(LOOKS[`p${cap(k)}`], k).toEqual({ surface: 'paint', colour });
    for (const [k, colour] of Object.entries(CRATES)) expect(LOOKS[`crate${cap(k)}`], k).toEqual({ surface: 'crate', colour });
    expect(LOOKS.pYellow.colour).toBe(PAINTS.yellow);
    expect(LOOKS.crateBlue.colour).toBe(CRATES.blue);
    // (no look is spelt the earlier way)
    expect(Object.keys(LOOKS).filter((n) => n.includes(':'))).toEqual([]);
  });

  it('every kind of room has its wall, floor and ceiling under rm.<kind>.<part>', () => {
    expect(Object.keys(ROOM_SETS)).toEqual(['prom', 'bayA', 'bayB', 'bayC', 'bayD', 'deck']);
    for (const [kind, set] of Object.entries(ROOM_SETS)) {
      expect(set, kind).toEqual({ wall: `rm.${kind}.wall`, floor: `rm.${kind}.floor`, ceil: `rm.${kind}.ceil` });
      const { wall, floor, ceil } = { wall: LOOKS[set.wall], floor: LOOKS[set.floor], ceil: LOOKS[set.ceil] };
      // (the walls and the ceiling laid by where they stand, seamless; the floor walked on)
      expect([wall.world, wall.floor], kind).toEqual([true, undefined]);
      expect([floor.floor, floor.world], kind).toEqual([true, undefined]);
      expect([ceil.surface, ceil.world, ceil.floor], kind).toEqual(['ceil', true, undefined]);
      expect(ceil.colour, kind).toMatch(HEX);
      for (const look of [wall, floor]) expect(ROOMS[look.surface], `${kind}: ${look.surface}`).toBeTruthy();
    }
    // (and no room’s look is left out of a set)
    const inSets = Object.values(ROOM_SETS).flatMap((set) => Object.values(set));
    expect(
      Object.keys(LOOKS)
        .filter((n) => n.startsWith('rm.'))
        .sort(),
    ).toEqual(inSets.sort());
  });

  it('only what is walked on takes the mirror', () => {
    const floors = Object.entries(LOOKS)
      .filter(([, l]) => l.floor)
      .map(([n]) => n);
    expect(floors).toContain('deck');
    expect(floors).toContain('gloss');
    for (const n of floors) expect(n === 'deck' || n === 'sDeck' || n === 'gloss' || n.endsWith('.floor'), n).toBe(true);
  });

  it('a look’s tile is its own, else its surface’s, else one metre', () => {
    expect(tileOf(LOOKS.walnut, 2)).toBe(1.2);
    expect(tileOf(LOOKS.deck, 4)).toBe(4);
    expect(tileOf(LOOKS.deck)).toBe(1);
    // (a crate’s surface is one tile a face: nought is kept, not taken for none)
    expect(tileOf(LOOKS.crateBlue, 0)).toBe(0);
    expect(tileOf(LOOKS.glass, 2)).toBe(0);
    expect(tileOf(LOOKS.chrome, 4)).toBe(1);
    expect(tileOf({ plain: true }, 4)).toBe(1);
  });

  it('a floor’s grain is fainter than a wall’s, never under three tiles a tile, and a look’s own is kept', () => {
    expect(GRAIN_OF(LOOKS.deck, 4)).toEqual([16, 0.1, 0.05]);
    expect(GRAIN_OF(LOOKS.wall, 4)).toEqual([16, 0.3, 0.12]);
    expect(GRAIN_OF(LOOKS.brushed, 0.5)[0]).toBe(3);
    expect(GRAIN_OF(LOOKS.brushed)).toEqual([4, 0.3, 0.12]);
    const [, floorLean, floorRough] = GRAIN_OF({ floor: true }, 2);
    const [, wallLean, wallRough] = GRAIN_OF({}, 2);
    expect(floorLean).toBeLessThan(wallLean);
    expect(floorRough).toBeLessThan(wallRough);
    // a room’s own, whatever the tile
    expect(GRAIN_OF(LOOKS['rm.bayD.wall'], 2)).toEqual([10, 0.5, 0.1]);
    expect(GRAIN_OF(LOOKS['rm.bayD.floor'], 2)).toBe(LOOKS['rm.bayD.floor'].grain);
    expect(GRAIN_OF(LOOKS['rm.bayB.wall'], 7)).toEqual([8, 0.22, 0.1]);
  });

  it('what has no normal map takes no grain, nor does a look that says none', () => {
    expect(GRAIN_OF(LOOKS.rubber)).toBe(null);
    expect(GRAIN_OF(LOOKS.glass, 2)).toBe(null);
    expect(GRAIN_OF({ surface: 'wall', grain: false }, 4)).toBe(null);
    // (a plain metal wears the micro-roughness’s normal: it takes the default)
    expect(GRAIN_OF(LOOKS.chrome, 1)).toEqual([4, 0.3, 0.12]);
  });

  it('says which surfaces a set of looks needs painted, each once', () => {
    expect(surfacesOf(['deck', 'hull', 'hullLight', 'chrome', 'steel', 'rubber', 'glass', 'pRed', 'pBlue']).sort()).toEqual(['deck', 'hull', 'micro', 'paint']);
    expect(surfacesOf(['rubber', 'glass'])).toEqual([]);
    expect(surfacesOf([])).toEqual([]);
    expect(surfacesOf(Object.values(ROOM_SETS.bayA)).sort()).toEqual(['ceil', 'molded', 'pcb']);
    // (the plastic called pcb is not the floor called pcb)
    expect(surfacesOf(['pcb'])).toEqual(['micro']);
    expect(() => surfacesOf(['deck', 'nothing'])).toThrow('no look called nothing');
    // every look at once: no surface asked for that is not painted, none twice
    const all = surfacesOf(Object.keys(LOOKS));
    expect(new Set(all).size).toBe(all.length);
    for (const name of all) expect(SURFACES[name], name).toBeTruthy();
  });
});

describe('the painted surfaces’ rows', () => {
  it('are the structure’s, the rooms’, the Home station’s and the Experience station’s together, no name in two', () => {
    expect(Object.keys(SURFACES).sort()).toEqual([...Object.keys(STRUCTURE), ...Object.keys(ROOMS), ...Object.keys(HOME), ...Object.keys(EXPERIENCE)].sort());
    expect(Object.keys(SURFACES).length).toBe(Object.keys(STRUCTURE).length + Object.keys(ROOMS).length + Object.keys(HOME).length + Object.keys(EXPERIENCE).length);
    for (const [name, row] of Object.entries(SURFACES)) expect(row, name).toBe(STRUCTURE[name] ?? ROOMS[name] ?? HOME[name] ?? EXPERIENCE[name]);
    expect(Object.isFrozen(SURFACES)).toBe(true);
  });

  it('a row says its recipe, its tile in metres, and its size: a share of the level’s tile, the deck’s own, or texels', () => {
    for (const [name, s] of Object.entries(SURFACES)) {
      expect(Object.keys(s).sort(), name).toEqual(['paint', 'size', 'tile']);
      expect(typeof s.paint, name).toBe('function');
      expect(s.tile, name).toBeGreaterThanOrEqual(0);
      if (s.size === 'deck') continue;
      expect(typeof s.size, name).toBe('number');
      if (s.size > 1) expect(Math.log2(s.size) % 1, name).toBe(0);
      // (a share halves a power of two to a power of two)
      else expect([1, 0.5, 0.25], name).toContain(s.size);
    }
  });

  it('the deck is the one surface at the level’s deck size, a crate the one laid a tile a face', () => {
    const named = (test) =>
      Object.entries(SURFACES)
        .filter(([, s]) => test(s))
        .map(([n]) => n);
    expect(named((s) => s.size === 'deck')).toEqual(['deck']);
    expect(named((s) => s.tile === 0)).toEqual(['crate']);
    expect([SURFACES.deck.tile, SURFACES.wall.tile, SURFACES.hull.tile, SURFACES.plating.tile]).toEqual([4, 4, 2, 9]);
    expect([SURFACES.wall.size, SURFACES.hull.size, SURFACES.fabric.size, SURFACES.micro.size]).toEqual([1, 0.5, 256, 0.5]);
    // (a room’s walls and floors are two metres a tile at the level’s full size; its ceiling half)
    for (const [name, s] of Object.entries(ROOMS)) expect([s.tile, s.size], name).toEqual([2, name === 'ceil' ? 0.5 : 1]);
    // (the Home station’s: each at the level’s full size, but the cloth, which the owner painted at 512 whatever the level)
    for (const [name, s] of Object.entries(HOME)) expect(s.size, name).toBe(name === 'cloth' ? 512 : 1);
  });
});

describe('the room’s rules', () => {
  const ORDER = ['low', 'mid', 'high', 'ultra'];

  it('the levels’ rows are as written, and a name that is no level reads High’s', () => {
    expect(LEVELS).toEqual({
      low: { tex: 512, deck: 512, cube: 128, mirror: 0.25, mirrorEvery: 2, sun: 2048, shadow: 512, shadowEvery: 3, occlusion: { samples: 6, scale: 0.5 }, msaa: 0 },
      mid: { tex: 1024, deck: 1024, cube: 256, mirror: 0.5, mirrorEvery: 1, sun: 2048, shadow: 1024, shadowEvery: 1, occlusion: { samples: 8, scale: 0.5 }, msaa: 2 },
      high: { tex: 1024, deck: 1024, cube: 256, mirror: 0.5, mirrorEvery: 1, sun: 4096, shadow: 1024, shadowEvery: 1, occlusion: { samples: 12, scale: 1 }, msaa: 4 },
      ultra: { tex: 1024, deck: 2048, cube: 256, mirror: 0.75, mirrorEvery: 1, sun: 4096, shadow: 2048, shadowEvery: 1, occlusion: { samples: 12, scale: 1 }, msaa: 4 },
    });
    expect(Object.keys(LEVELS)).toEqual(ORDER);
    for (const l of ORDER) expect(levelOf(l)).toBe(LEVELS[l]);
    for (const l of ['nothing', undefined]) expect(levelOf(l)).toBe(LEVELS.high);
  });

  it('every level has every effect, a lighter level a cheaper one and never none', () => {
    ORDER.forEach((l, i) => {
      const r = LEVELS[l];
      // (a cube, a mirror, a shadow and an occlusion to draw at all: a size, a share or a count, none of them nought)
      for (const k of ['tex', 'deck', 'cube', 'sun', 'shadow']) expect(r[k] >= 64 && Math.log2(r[k]) % 1 === 0, `${l}: ${k}`).toBe(true);
      for (const share of [r.mirror, r.occlusion.scale]) expect(share > 0 && share <= 1, l).toBe(true);
      for (const n of [r.mirrorEvery, r.shadowEvery, r.occlusion.samples]) expect(Number.isInteger(n) && n >= 1, l).toBe(true);
      // (and none dearer than the level above it)
      const a = LEVELS[ORDER[Math.max(0, i - 1)]];
      for (const k of ['tex', 'deck', 'cube', 'mirror', 'sun', 'shadow', 'msaa']) expect(a[k], `${l}: ${k}`).toBeLessThanOrEqual(r[k]);
      for (const k of ['mirrorEvery', 'shadowEvery']) expect(a[k], `${l}: ${k}`).toBeGreaterThanOrEqual(r[k]);
      for (const k of ['samples', 'scale']) expect(a.occlusion[k], `${l}: ${k}`).toBeLessThanOrEqual(r.occlusion[k]);
    });
  });

  it('a smooth floor shows all of the mirror, a rough one none, never more than its strength, never rising with roughness', () => {
    expect([mirrorShare(0), mirrorShare(MIRROR.fade[0], 1), mirrorShare(MIRROR.fade[1], 1), mirrorShare(1, 1)]).toEqual([1, 1, 0, 0]);
    let last = 0.8;
    for (let r = 0; r <= 1.0001; r += 0.01) {
      const s = mirrorShare(r, 0.8);
      expect(s >= 0 && s <= last + 1e-12, `${r}`).toBe(true);
      last = s;
    }
    // (five taps, their weights the whole of the picture)
    expect(MIRROR.taps.length).toBe(5);
    expect(MIRROR.taps.reduce((s, t) => s + t[2], 0)).toBeCloseTo(1, 12);
  });
});
