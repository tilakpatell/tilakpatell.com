import { describe, expect, it } from 'vitest';
import { goneRow } from './gone';

const SYSTEM = { id: 'E:1,0:3', at: [100, 0, 0] };
const PLANET = { id: 'E:1,0:3:0', at: [140, 0, 0] };
const MOON = { id: 'E:1,0:3:0:1', at: [142, 0, 0] };
const OTHER = { id: 'E:1,0:4:2', at: [9000, 0, 0] };
const records = (map) => (id) => map[id] ?? null;

describe('what the nav map no longer names', () => {
  it('drops a blown star, and its worlds and their moons with it', () => {
    const gone = goneRow({ sun: records({ 'E:1,0:3': { mode: 'gone' } }) });
    for (const row of [SYSTEM, PLANET, MOON]) expect(gone(row), row.id).toBe(true);
    expect(gone(OTHER)).toBe(false);
    // (a star heated but not yet blown is still there)
    expect(goneRow({ sun: records({ 'E:1,0:3': { mode: 'on' } }) })(SYSTEM)).toBe(false);
  });

  it('drops a broken world and its moons, not its star or its neighbours', () => {
    const gone = goneRow({ record: records({ 'E:1,0:3:0': { mode: 'gone' }, 'E:1,0:4:2': { mode: 'loose' } }) });
    expect(gone(PLANET)).toBe(true);
    expect(gone(MOON)).toBe(true);
    expect(gone(SYSTEM)).toBe(false);
    expect(gone(OTHER)).toBe(false); // (knocked loose is moved, not gone)
    // (a moon broken on its own)
    expect(goneRow({ record: records({ 'E:1,0:3:0:1': { mode: 'gone' } }) })(MOON)).toBe(true);
    expect(goneRow({ record: records({ 'E:1,0:3:0:1': { mode: 'gone' } }) })(PLANET)).toBe(false);
  });

  it('drops a place the Maw has torn up, by where it is', () => {
    const gone = goneRow({ eaten: (at) => at[0] < 1000 });
    expect(gone(SYSTEM)).toBe(true);
    expect(gone(PLANET)).toBe(true);
    expect(gone(OTHER)).toBe(false);
    expect(gone({ id: PLANET.id })).toBe(false); // (no place to ask about)
  });

  it('never drops a hand-made place or junk, and asks nothing with nothing to ask', () => {
    const gone = goneRow({ sun: () => ({ mode: 'gone' }), record: () => ({ mode: 'gone' }), eaten: () => true });
    for (const id of ['tatooine', null, 42, 'E:x']) expect(gone({ id, at: [0, 0, 0] }), String(id)).toBe(false);
    expect(gone(null)).toBe(false);
    const none = goneRow();
    for (const row of [SYSTEM, PLANET, MOON]) expect(none(row)).toBe(false);
  });

  it('drops a thing, a rogue or a wonder the Maw has eaten, never a station or a nebula, and nothing else does', () => {
    const gone = goneRow({ sun: () => ({ mode: 'gone' }), record: () => ({ mode: 'gone' }), eaten: (at) => at[0] < 1000 });
    expect(gone({ id: 'E:1,0:w2', kind: 'pulsar', at: [0, 0, 0] })).toBe(true);
    expect(gone({ id: 'E:1,0:w700', kind: 'rogue', at: [0, 0, 0] })).toBe(true);
    expect(gone({ id: 'E:1,0:w700', kind: 'rogue', at: [5000, 0, 0] })).toBe(false);
    expect(gone({ id: 'E:1,0:w3', kind: 'nebula', at: [0, 0, 0] })).toBe(false);
    expect(gone({ id: 'E:1,0:w10003', kind: 'station', at: [0, 0, 0] })).toBe(false);
    expect(gone({ id: 'E:1,0:w700', kind: 'rogue' })).toBe(false); // (no place to ask about)
  });

  it('reads ids in the sector’s other form the same (the layer off the middle)', () => {
    const gone = goneRow({ sun: records({ 'E:1,0,2:3': { mode: 'gone' } }) });
    expect(gone({ id: 'E:1,0,2:3:0', at: [0, 0, 0] })).toBe(true);
    expect(gone({ id: 'E:1,0:3:0', at: [0, 0, 0] })).toBe(false);
  });
});
