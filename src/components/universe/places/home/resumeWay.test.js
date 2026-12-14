import { describe, expect, it } from 'vitest';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { VAULT_FLAG } from './resume';
import { createWay } from './resumeWay';

// The archive’s things to do as its scene has them: the seals open the vault; the archivist’s trail leads, and is done there.
const plan = homeInteriorOf('resume');
const things = homeThingsOf('resume', plan);
const fake = () => {
  const seen = new Set();
  return { seen: (by, id) => seen.has(`${by}:${id}`), happen: ({ by, id }) => seen.add(`${by}:${id}`), all: seen };
};
const wayOf = (doing) => {
  const drawn = [];
  const way = createWay({ plan, things, inRoom: (room, o) => (drawn.push({ room, o }), o), keep: (x) => x, doing });
  return { way, drawn };
};
const spot = (use) => things.spots.find((s) => s.kind === 'use' && s.use === use);

describe('the archive’s way', () => {
  it('sets the vault’s flag only once all four seals are taken, each offered until it is', () => {
    const doing = fake();
    const { way } = wayOf(doing);
    const seals = ['roles', 'work', 'school', 'skills'].map((s) => spot(`seal-${s}`));
    seals.forEach((s, i) => {
      expect(way.flags().has(VAULT_FLAG)).toBe(false);
      expect(way.offers(s)).toBe(true);
      expect(way.use(s, { x: s.x, z: s.z, room: s.room }).say).toContain(i < 3 ? `${i + 1} of 4` : 'fourth');
      expect(way.offers(s)).toBe(false);
      expect(way.use(s, null)).toBe(false);
    });
    expect(way.flags().has(VAULT_FLAG)).toBe(true);
    expect([...doing.all].filter((k) => k.startsWith('find:'))).toHaveLength(4);
  });

  it('lays the archivist’s trail on asking, and is done when you reach the answer', () => {
    const doing = fake();
    const { way, drawn } = wayOf(doing);
    const ask = spot('ask');
    const said = way.use(ask, { x: ask.x, z: ask.z, room: ask.room });
    expect(said.did).toBe(false);
    expect(said.say).toContain('Experience');
    const marks = drawn.filter((d) => d.o.name?.startsWith('archive-trail-')).reduce((n, d) => n + d.o.count, 0);
    expect(marks).toBeGreaterThan(0);
    way.update(0.1, { x: ask.x, z: ask.z, room: ask.room }, 1);
    expect(doing.seen('use', 'archivist-led')).toBe(false);
    const to = things.spots.find((s) => s.id === 'hall-roles');
    way.update(0.1, { x: to.x, z: to.z, room: to.room }, 2);
    expect(doing.seen('use', 'archivist-led')).toBe(true);
    expect(drawn.filter((d) => d.o.name?.startsWith('archive-trail-')).reduce((n, d) => n + d.o.count, 0)).toBe(0);
  });

  it('lays the trail when you first talk to the archivist himself (homeFolk.js reports it), as if you had asked', () => {
    const doing = fake();
    const { way, drawn } = wayOf(doing);
    const ask = spot('ask');
    const me = { x: ask.x, z: ask.z, room: ask.room };
    const marks = () => drawn.filter((d) => d.o.name?.startsWith('archive-trail-')).reduce((n, d) => n + d.o.count, 0);
    way.update(0.1, me, 1);
    expect(marks()).toBe(0);
    doing.happen({ by: 'talk', id: 'quill' });
    way.update(0.1, me, 2);
    expect(marks()).toBeGreaterThan(0);
  });
});
