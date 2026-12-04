import { describe, expect, it } from 'vitest';
import { createGrimoire } from './grimoire';

// a save like rt.saves: get, set, register
function saves(start = {}) {
  let data = { 'tp-hogwarts': start };
  return { register() {}, get: (k, d) => data[k] ?? d, set: (k, v) => (data = { ...data, [k]: v }), data: () => data['tp-hogwarts'] };
}
const room = (id) => ({ id, group: { add() {} }, spawn: { at: [0, 0, 0], yaw: 0 }, places: [{ id: 'shack', at: [0, 0] }], floorAt: () => 0, use: (spot) => `own:${spot}` });

describe('the spells you find, composed', () => {
  it('a room’s page, read, goes in the spellbook, once, and the achievements are told', () => {
    const told = [];
    const s = saves({ house: 'ravenclaw', points: { own: {} } });
    const r = room('shack');
    const tints = [];
    const g = createGrimoire({ saves: s, tell: (type, data) => told.push([type, data]), room: () => r, wand: { tint: (c) => tints.push(c) } });
    g.hear('room', { id: 'shack' });
    expect(r.spots.map((p) => p.id)).toEqual(['page:fulgur']);
    expect(r.use('card:x')).toBe('own:card:x');
    expect(r.use('page:fulgur')).toBe(true);
    expect(r.spots).toEqual([]);
    expect(s.data().grimoire.found).toEqual(['fulgur']);
    expect(s.data().house).toBe('ravenclaw');
    expect(told.find(([t]) => t === 'line')[1].name).toContain('Fulgur Atrum');
    expect(told.filter(([t]) => t === 'achievement').map(([, d]) => d.id)).toEqual(['hp-dark']);
    expect(tints).toHaveLength(1);
    // (gone into again: nothing to read)
    const again = room('shack');
    const g2 = createGrimoire({ saves: s, room: () => again });
    g2.hear('room', { id: 'shack' });
    expect(again.spots ?? []).toEqual([]);
    expect(g2.find('fulgur')).toBe(false);
  });
  it('the forest’s edge after dark with a lit wand; the library’s chained book after curfew', () => {
    const s = saves();
    let hour = 22;
    let lit = false;
    const g = createGrimoire({ saves: s, where: () => ({ room: null, x: -330, z: -270, lit }), hours: () => hour });
    g.step(1);
    expect(g.view().found).toEqual([]);
    lit = true;
    g.step(1);
    expect(g.view().found).toEqual(['nocticula']);
    g.hear('restricted', { opened: true, night: true });
    expect(g.view().found).toEqual(['nocticula', 'spinacorda']);
    hour = 12;
    expect(g.night()).toBe(false);
  });
  it('keeps the duelling club’s record, and a win with a found spell is Fighting dirty', () => {
    const told = [];
    const s = saves();
    const g = createGrimoire({ saves: s, tell: (t, d) => told.push([t, d]) });
    g.hear('club', { won: false });
    g.hear('club', { won: true, dark: true });
    expect(s.data().duels.club).toEqual({ won: 1, lost: 1 });
    expect(told.some(([t, d]) => t === 'achievement' && d.id === 'hp-club-dark')).toBe(true);
  });
  it('carries three at most, and dresses the wand only in what’s been earned', () => {
    const s = saves({ grimoire: { found: ['fulgur', 'murus', 'finite', 'mutesco'] } });
    const dressed = [];
    const g = createGrimoire({ saves: s, wand: { dress: (d) => dressed.push(d) } });
    expect(g.carried()).toEqual(['fulgur', 'murus', 'finite']);
    g.carry(['mutesco']);
    expect(g.carried()).toEqual(['mutesco']);
    g.dress({ light: 'nightshade' }, []);
    expect(g.view().light).toBeNull();
    g.dress({ light: 'nightshade' }, ['hp-dark']);
    expect(g.view().light).toBe('nightshade');
    expect(dressed.at(-1).light).toMatch(/^#/);
    expect(s.data().grimoire.light).toBe('nightshade');
  });
});

describe('duels between students, kept', () => {
  it('the kit the duel pack needs, and each result once, with what it earned', () => {
    const told = [];
    const s = saves({ grimoire: { found: ['fulgur'] } });
    const g = createGrimoire({ saves: s, tell: (t, d) => told.push([t, d]), hours: () => 23 });
    g.dress({}, ['hp-duel']);
    expect(g.kit()).toEqual({ k: ['fulgur'], night: true, title: 'Duellist', house: null });
    expect(g.duelled({ n: 7, won: true, dark: false, unbroken: false })).toBe(true);
    expect(g.duelled({ n: 7, won: true, dark: false, unbroken: false })).toBe(false);
    expect(s.data().duels.players).toEqual({ won: 1, lost: 0, streak: 1, best: 1 });
    expect(told.filter(([t]) => t === 'achievement').map(([, d]) => d.id)).toEqual(['hp-duel', 'hp-duel-clean']);
    expect(g.view().players.won).toBe(1);
  });
});
