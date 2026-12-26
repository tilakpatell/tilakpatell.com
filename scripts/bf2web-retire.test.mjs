import { describe, expect, it } from 'vitest';
import { DAY, retire } from './bf2web-retire.mjs';

const NOW = Date.parse('2026-12-26T12:00:00Z');
const at = (id) => ({ site: `sites/${id}/`, uiData: `sites/${id}/ui-data/`, export: 'web/' });
const PLAY = { build: 'live', ...at('live'), retainedBuilds: { last: at('last') }, retiredBuilds: ['old', 'older'] };

// a bucket of keys, each with its date, that answers and forgets as R2 does
function bucket(keys, { refuse = null } = {}) {
  const held = new Map(Object.entries(keys));
  return {
    held,
    asked: [],
    async files(prefix) { this.asked.push(prefix); return [...held].filter(([k]) => k.startsWith(prefix)).map(([key, modified]) => ({ key, size: 1000, modified })); },
    async removeAll(list) { for (const k of list) if (k !== refuse) held.delete(k); return list.filter((k) => k === refuse); },
  };
}
const long = '2026-12-01T00:00:00Z';
const FULL = { 'sites/live/a': long, 'sites/last/a': long, 'sites/old/a': long, 'sites/old/ui-data/b': long, 'sites/older/a': long, 'sites/old-but-other/a': long, 'web/fonts/f': long };
const quiet = { log() {}, now: () => NOW };

describe('retiring builds from the bucket', () => {
  it('deletes the retired builds’ folders whole and nothing else', async () => {
    const r2 = bucket(FULL);
    const done = await retire(PLAY, r2, { ...quiet, remove: true });
    expect([...r2.held.keys()]).toEqual(['sites/live/a', 'sites/last/a', 'sites/old-but-other/a', 'web/fonts/f']);
    expect(done).toEqual({ removed: 3, bytes: 3000, waiting: [], failed: [] });
    // (run again it finds nothing, and lists only the retired folders)
    expect(await retire(PLAY, r2, { ...quiet, remove: true })).toEqual({ removed: 0, bytes: 0, waiting: [], failed: [] });
    expect(new Set(r2.asked)).toEqual(new Set(['sites/old/', 'sites/older/']));
  });

  it('only says what it would delete unless told to', async () => {
    const r2 = bucket(FULL);
    expect((await retire(PLAY, r2, quiet)).removed).toBe(0);
    expect(r2.held.size).toBe(Object.keys(FULL).length);
  });

  it('leaves a build someone wrote to in the last day, which may be going up again, and one with no date', async () => {
    const r2 = bucket({ ...FULL, 'sites/old/c': new Date(NOW - DAY / 2).toISOString(), 'sites/older/b': undefined });
    expect(await retire(PLAY, r2, { ...quiet, remove: true })).toEqual({ removed: 0, bytes: 0, waiting: ['old', 'older'], failed: [] });
    expect(r2.held.has('sites/old/a')).toBe(true);
  });

  it('says which build has files the bucket would not delete', async () => {
    const r2 = bucket(FULL, { refuse: 'sites/old/a' });
    expect(await retire(PLAY, r2, { ...quiet, remove: true })).toEqual({ removed: 2, bytes: 2000, waiting: [], failed: ['old'] });
  });

  it('stops before deleting if the bucket answers with a key outside the folder asked for', async () => {
    const r2 = bucket(FULL);
    r2.files = async () => [{ key: 'sites/live/a', size: 1, modified: long }];
    await expect(retire(PLAY, r2, { ...quiet, remove: true })).rejects.toThrow(/outside/);
    expect(r2.held.size).toBe(Object.keys(FULL).length);
  });
});
