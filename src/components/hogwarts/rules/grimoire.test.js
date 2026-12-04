import { describe, expect, it } from 'vitest';
import { CARRY, DARK, FOUND, SCHOOL, book, carried, carry, find, finds, foundById, grimoireOf, isDusk, isNight, newGrimoire, spotFor, spotsIn } from './grimoire';
import { SPELLS, spellById } from './spells';
import { LOCAL } from '../rooms/host';

describe('the spells to find', () => {
  it('are seven dark and three school spells, each its own word, colour, look and sound', () => {
    expect(DARK).toHaveLength(7);
    expect(SCHOOL).toHaveLength(3);
    for (const key of ['id', 'word', 'colour', 'look', 'sound']) expect(new Set(FOUND.map((s) => s[key])).size).toBe(FOUND.length);
    // (none shares a name with the wheel’s nine)
    for (const s of FOUND) expect(SPELLS.some((w) => w.id === s.id || w.word === s.word)).toBe(false);
  });
  it('each says what it does in a duel, what it costs and where it hides, in the site’s words', () => {
    for (const s of FOUND) {
      for (const k of ['does', 'costs', 'hint', 'page']) {
        expect(s[k].length).toBeGreaterThan(10);
        expect(s[k]).not.toMatch(/'/);
      }
      expect(s.cooldown).toBeGreaterThan(0);
    }
    // a dark spell always has a price; each price is different
    const prices = DARK.map((id) => JSON.stringify(foundById(id).price));
    expect(new Set(prices).size).toBe(DARK.length);
  });
  it('are known to the wand by id, off the wheel', () => {
    for (const s of FOUND) expect(spellById(s.id)).toBe(s);
    expect(spellById('fulgur').bolt).toEqual({ speed: 30, radius: 0.14 });
  });
  it('hide in rooms that exist, or at places on the grounds', () => {
    for (const s of FOUND) {
      if (s.where.room) expect(LOCAL[s.where.room], s.id).toBeTruthy();
      else expect(s.where.place).toBeTruthy();
    }
  });
});

describe('finding one', () => {
  it('the forest’s edge after dark with the wand lit, and only then', () => {
    expect(finds({ place: 'forest-edge', hour: 22, lit: true })).toEqual(['nocticula']);
    expect(finds({ place: 'forest-edge', hour: 22, lit: false })).toEqual([]);
    expect(finds({ place: 'forest-edge', hour: 13, lit: true })).toEqual([]);
    expect(finds({ place: 'forest-edge', hour: 22, lit: true, room: 'shack' })).toEqual([]);
  });
  it('the stone circle at dusk', () => {
    expect(finds({ place: 'stone-circle', hour: 19 })).toEqual(['celeritas']);
    expect(finds({ place: 'stone-circle', hour: 23 })).toEqual([]);
  });
  it('the Restricted Section’s chained book, opened after curfew', () => {
    expect(finds({ room: 'library', event: { type: 'restricted', opened: true, night: true } })).toEqual(['spinacorda']);
    expect(finds({ room: 'library', hour: 12, event: { type: 'restricted', opened: true, night: false } })).toEqual([]);
    expect(finds({ room: 'library', hour: 12, event: { type: 'restricted', opened: false, night: true } })).toEqual([]);
  });
  it('a room’s page lies there until it’s read', () => {
    expect(spotsIn('shack').map((s) => s.id)).toEqual(['fulgur']);
    expect(spotsIn('shack', ['fulgur'])).toEqual([]);
    expect(spotsIn('library')).toEqual([]);
    expect(spotsIn(null)).toEqual([]);
  });
  it('by its room’s named place, or a few steps in from the door', () => {
    expect(spotFor(foundById('fulgur'), { places: [{ id: 'shack', at: [2, 3] }] }).at).toEqual([3.3, 3.9]);
    // (Ravenclaw's by the eagle's page when the room names it, else from the door)
    expect(spotFor(foundById('finite'), { places: [{ id: 'eagle-page', at: [4.9, -1.4] }] }).at).toEqual([4.9, -1.4]);
    expect(spotFor(foundById('finite'), { spawn: { at: [0, 0, 0], yaw: 0 } }).at.map((v) => Math.round(v * 10) / 10)).toEqual([1.4, -2.6]);
    const s = spotFor(foundById('murus'), { spawn: { at: [0, 0, 0], yaw: 0 } });
    expect(s.at[0]).toBeCloseTo(-0.8);
    expect(s.at[1]).toBeCloseTo(-1.6);
  });
  it('once each', () => {
    let r = find([], 'vinculum');
    expect(r).toEqual({ found: ['vinculum'], fresh: true });
    r = find(r.found, 'vinculum');
    expect(r.fresh).toBe(false);
    expect(find([], 'nonsense').fresh).toBe(false);
  });
  it('night and dusk by the world’s hours', () => {
    expect([isNight(21), isNight(3), isNight(12), isNight(44)]).toEqual([true, true, false, true]);
    expect([isDusk(18.5), isDusk(21), isDusk(-5)]).toEqual([true, false, true]);
  });
});

describe('the spellbook', () => {
  it('reads whatever the save has, keeping only what it knows', () => {
    expect(grimoireOf(null)).toEqual(newGrimoire());
    const g = grimoireOf({ found: ['fulgur', 'x', 'fulgur', 'murus'], carry: ['murus', 'larvaris'], light: 'nightshade', finish: 'gold' });
    expect(g).toEqual({ found: ['fulgur', 'murus'], carry: ['murus'], light: 'nightshade', finish: null });
  });
  it('carries the first three found until you pick, and three at most', () => {
    const g = { ...newGrimoire(), found: ['fulgur', 'murus', 'finite', 'mutesco'] };
    expect(carried(g)).toEqual(['fulgur', 'murus', 'finite']);
    expect(carried(carry(g, ['mutesco', 'mutesco', 'larvaris']))).toEqual(['mutesco']);
    expect(carry(g, ['fulgur', 'murus', 'finite', 'mutesco']).carry).toHaveLength(CARRY);
  });
  it('lists every spell to find, found or not', () => {
    const rows = book({ ...newGrimoire(), found: ['fulgur'] });
    expect(rows).toHaveLength(FOUND.length);
    expect(rows.find((r) => r.id === 'fulgur')).toMatchObject({ found: true, carried: true, school: 'dark' });
    expect(rows.find((r) => r.id === 'murus')).toMatchObject({ found: false, carried: false, school: 'school' });
  });
});
