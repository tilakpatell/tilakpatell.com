import { describe, expect, it } from 'vitest';
import { createDispositionStore, MEMORY_KEY, MEMORY_LIMIT } from './dispositionStore';

const storage = (initial = null) => {
  let value = initial;
  const writes = [];
  return { writes, getItem: () => value, setItem: (key, next) => { writes.push([key, next]); value = next; } };
};
const remembered = { grievance: 0.6, familiarity: 0.2, memories: [{ kind: 'shot', by: 'player' }] };

describe('bounded local NPC memory', () => {
  it('batches writes, scopes identities by world and restores a fresh visit', () => {
    const disk = storage();
    const a = createDispositionStore({ storage: disk });
    a.write('tatooine:vendor', remembered);
    a.write('naboo:vendor', { ...remembered, grievance: 0 });
    expect(disk.writes).toHaveLength(0);
    expect(a.flush()).toBe(true);
    expect(disk.writes[0][0]).toBe(MEMORY_KEY);
    const b = createDispositionStore({ storage: disk });
    expect(b.read('tatooine:vendor')).toEqual(remembered);
    expect(b.read('naboo:vendor').grievance).toBe(0);
    a.flush();
    expect(disk.writes).toHaveLength(1);
  });

  it('bounds the saved population, keeping recent encounters', () => {
    const disk = storage();
    const a = createDispositionStore({ storage: disk });
    for (let i = 0; i < MEMORY_LIMIT + 20; i++) a.write(`world:${i}`, remembered);
    a.flush();
    const b = createDispositionStore({ storage: disk });
    expect(b.read('world:0')).toBe(null);
    expect(b.read(`world:${MEMORY_LIMIT + 19}`)).toEqual(remembered);
    expect(JSON.parse(disk.writes[0][1]).entries).toHaveLength(MEMORY_LIMIT);
  });

  it('ignores broken or oversized saves and sanitises values instead of trusting storage', () => {
    for (const input of ['{broken', 'null', JSON.stringify({ version: 99 }), 'x'.repeat(200001)]) {
      expect(createDispositionStore({ storage: storage(input) }).read('world:0')).toBe(null);
    }
    const disk = storage();
    const a = createDispositionStore({ storage: disk });
    a.write('__proto__', { grievance: Infinity, familiarity: 4, memories: [{ kind: 'bad' }] });
    a.write('a'.repeat(600), remembered);
    a.flush();
    expect(a.read('__proto__')).toEqual({ grievance: 0, familiarity: 1, memories: [] });
    expect(a.read('a'.repeat(600))).toBe(null);
    expect({}.grievance).toBeUndefined();
  });

  it('survives unavailable storage and retries a failed flush', () => {
    let fails = true;
    const disk = { getItem() { throw Error('blocked'); }, setItem() { if (fails) throw Error('full'); } };
    const a = createDispositionStore({ storage: disk });
    a.write('world:person', remembered);
    expect(a.flush()).toBe(false);
    expect(a.read('world:person')).toEqual(remembered);
    fails = false;
    expect(a.flush()).toBe(true);
  });

  it('keeps escaped identities within the same encoded size limit used on reload', () => {
    const disk = storage();
    const a = createDispositionStore({ storage: disk });
    for (let i = 0; i < MEMORY_LIMIT; i++) a.write('\n'.repeat(500) + i, remembered);
    expect(a.flush()).toBe(true);
    expect(disk.writes[0][1].length).toBeLessThanOrEqual(200000);
    const b = createDispositionStore({ storage: disk });
    expect(b.read('\n'.repeat(500) + (MEMORY_LIMIT - 1))).toEqual(remembered);
  });

  it('returns copies and does not save people who have no encounters', () => {
    const disk = storage();
    const a = createDispositionStore({ storage: disk });
    a.write('nobody', { grievance: 0, familiarity: 0, memories: [] });
    a.flush();
    expect(disk.writes).toHaveLength(0);
    a.write('somebody', remembered);
    a.read('somebody').memories.length = 0;
    expect(a.read('somebody')).toEqual(remembered);
  });
});
