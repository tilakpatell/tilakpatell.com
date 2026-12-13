import { describe, expect, it } from 'vitest';
import { PEOPLES, ROLES, peopleOf } from './peoples';
import { STRENGTHS, WEAKNESSES, authoredPersona, nameOf, personaOf, readPersona } from './persona';

const U = 'tilakverse';

describe('a person from a seed', () => {
  it('is the same person for the same seed, every run (determinism)', () => {
    for (let i = 0; i < 50; i++) {
      expect(personaOf(i, { universe: U })).toEqual(personaOf(i, { universe: U }));
      expect(personaOf(`hunter-${i}`, { universe: 'brine', people: 'rime', role: 'ace' }))
        .toEqual(personaOf(`hunter-${i}`, { universe: 'brine', people: 'rime', role: 'ace' }));
    }
    // a pinned person, so a change to the rolls is a change somebody meant
    const p = personaOf(7, { universe: U });
    expect(personaOf(7, { universe: U }).name).toBe(p.name);
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });

  it('differs across seeds and across universes, so a pocket universe’s people are its own', () => {
    const names = new Set();
    const ids = new Set();
    for (let i = 0; i < 200; i++) {
      const p = personaOf(i, { universe: U });
      names.add(p.name);
      ids.add(p.id);
    }
    expect(ids.size).toBe(200);
    expect(names.size).toBeGreaterThan(120);
    let same = 0;
    for (let i = 0; i < 100; i++) if (personaOf(i, { universe: U }).name === personaOf(i, { universe: 'brine' }).name) same++;
    expect(same).toBeLessThan(10);
    expect(personaOf(1, { universe: U }).id).not.toBe(personaOf(1, { universe: 'brine' }).id);
  });

  it('has the design’s shape, its numbers in range', () => {
    for (let i = 0; i < 300; i++) {
      const p = personaOf(i, { universe: U });
      expect(Object.keys(p).sort()).toEqual(['epithet', 'id', 'look', 'name', 'people', 'role', 'strengths', 'temper', 'voice', 'weakness'].sort());
      expect(peopleOf(p.people)).not.toBe(null);
      expect(ROLES).toContain(p.role);
      expect(p.epithet).toBe(null);
      for (const t of ['nerve', 'pride', 'patience']) {
        expect(Number.isFinite(p.temper[t])).toBe(true);
        expect(p.temper[t]).toBeGreaterThanOrEqual(0);
        expect(p.temper[t]).toBeLessThanOrEqual(1);
      }
      for (const s of p.strengths) expect(STRENGTHS).toContain(s);
      expect(new Set(p.strengths).size).toBe(p.strengths.length);
      expect(WEAKNESSES).toContain(p.weakness.split(':')[0]);
      expect(p.look.palette).toBeGreaterThanOrEqual(0);
      expect(p.look.palette).toBeLessThan(peopleOf(p.people).palettes);
      expect(['lean', 'standard', 'heavy']).toContain(p.look.build);
      expect(p.look.marks).toEqual([]);
      for (const k of p.look.kit) expect(peopleOf(p.people).kit).toContain(k);
      expect(p.voice).toMatch(new RegExp(`^${peopleOf(p.people).voice}-`));
    }
  });

  it('picks the role first and lets it decide the rest', () => {
    const ofRole = (role) => Array.from({ length: 200 }, (_, i) => personaOf(i, { universe: U, people: 'warden', role }));
    const avg = (list, f) => list.reduce((s, p) => s + f(p), 0) / list.length;
    const fodder = ofRole('fodder');
    const ace = ofRole('ace');
    const trader = ofRole('trader');
    expect(avg(ace, (p) => p.temper.nerve)).toBeGreaterThan(avg(fodder, (p) => p.temper.nerve) + 0.2);
    expect(avg(ace, (p) => p.strengths.length)).toBeGreaterThan(avg(fodder, (p) => p.strengths.length));
    expect(avg(trader, (p) => p.strengths.length)).toBe(0);
    expect(new Set(ace.map((p) => p.voice))).toEqual(new Set(['low-sharp']));
    for (const p of ofRole('sniper')) expect(p.strengths).toContain('sniper');
    for (const p of ofRole('caller')) expect(p.role).toBe('caller');
  });

  it('draws people and roles from the people’s own mix when not told', () => {
    const count = {};
    for (let i = 0; i < 2000; i++) count[personaOf(i, { universe: U, people: 'lumen' }).role] = (count[personaOf(i, { universe: U, people: 'lumen' }).role] ?? 0) + 1;
    expect(Object.keys(count).every((r) => r in peopleOf('lumen').roles)).toBe(true);
    expect(count.trader).toBeGreaterThan(count.sniper);
    const peoples = new Set(Array.from({ length: 200 }, (_, i) => personaOf(i, { universe: U }).people));
    expect(peoples.size).toBe(PEOPLES.length);
  });

  it('names a person in its people’s own sounds', () => {
    for (const people of PEOPLES) {
      for (let i = 0; i < 40; i++) {
        const name = personaOf(i, { universe: U, people: people.id }).name;
        expect(people.sounds.starts.some((s) => name.startsWith(s))).toBe(true);
        expect(people.sounds.ends.some((s) => name.endsWith(s))).toBe(true);
      }
    }
    expect(nameOf(() => 0, 'warden')).toBe('Korek');
  });

  it('gives a fear only of a people it fears, and a weakness that never comes from nowhere', () => {
    for (let i = 0; i < 400; i++) {
      const p = personaOf(i, { universe: U });
      if (p.weakness.startsWith('runsFrom:')) expect(peopleOf(p.people).takes[p.weakness.slice(9)][0]).toBe('fears');
    }
    // the Wardens fear nobody, so none runs from anyone
    for (let i = 0; i < 200; i++) expect(personaOf(i, { universe: U, people: 'warden' }).weakness.startsWith('runsFrom')).toBe(false);
  });

  it('rejects a people or role it does not know by falling back, never by throwing', () => {
    const p = personaOf(3, { universe: U, people: 'nobody', role: 'king' });
    expect(peopleOf(p.people)).not.toBe(null);
    expect(ROLES).toContain(p.role);
    expect(() => personaOf(undefined)).not.toThrow();
    expect(personaOf(10n, { universe: 99n })).toEqual(personaOf(10n, { universe: 99n }));
  });

  it('keeps an authored character’s own row and id, gaining no new face', () => {
    const vader = authoredPersona('vader', { name: 'Darth Vader', role: 'ace' });
    expect(vader.id).toBe('vader');
    expect(vader.name).toBe('Darth Vader');
    expect(vader.authored).toBe(true);
    expect(vader.people).toBe(null);
  });

  it('reads back a persona from a save, or nothing when it is not one', () => {
    const p = personaOf(5, { universe: U });
    expect(readPersona(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(readPersona({ ...p, temper: { nerve: Infinity, pride: 0, patience: 0 } })).toBe(null);
    expect(readPersona(null)).toBe(null);
    expect(readPersona({ ...p, role: 'king' })).toBe(null);
  });
});
