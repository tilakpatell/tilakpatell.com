import { describe, expect, it, vi } from 'vitest';
import { mayFetchAhead, pageAhead, partsAhead, setPageLoaders } from './pageAhead';

describe('a page’s code fetched ahead', () => {
  it('runs the loader registered for its path', async () => {
    const load = vi.fn(async () => ({ default: () => null }));
    setPageLoaders({ '/hogwarts': load });
    await pageAhead('/hogwarts');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('is done at once for a path with none', async () => {
    await expect(pageAhead('/nowhere')).resolves.toBeUndefined();
  });

  it('lets a loader that fails go quietly', async () => {
    setPageLoaders({ '/broken': () => Promise.reject(new Error('offline')) });
    await expect(pageAhead('/broken')).resolves.toBeUndefined();
  });

  it('waits for every deep part a loader names: the page, its world, its scene', async () => {
    const done = [];
    const part = (name, ms) => new Promise((r) => setTimeout(() => (done.push(name), r({})), ms));
    setPageLoaders({ '/deep': () => [part('page', 1), part('world', 5), () => part('scene', 3)] });
    await pageAhead('/deep');
    expect(done.sort()).toEqual(['page', 'scene', 'world']);
  });

  it('asks for all the parts at once, not one after another', async () => {
    const asked = [];
    let open;
    const gate = new Promise((r) => (open = r));
    setPageLoaders({ '/together': () => [(asked.push('page'), gate), () => (asked.push('world'), gate)] });
    const pending = pageAhead('/together');
    await Promise.resolve();
    await Promise.resolve();
    expect(asked).toEqual(['page', 'world']);
    open();
    await pending;
  });

  it('lets one part fail and still waits for the others', async () => {
    let late = false;
    setPageLoaders({ '/half': () => [Promise.reject(new Error('offline')), new Promise((r) => setTimeout(() => ((late = true), r()), 3))] });
    await expect(pageAhead('/half')).resolves.toBeUndefined();
    expect(late).toBe(true);
  });

  it('finds a page under a pattern: one more part of the path, the exact row first', async () => {
    const asked = [];
    setPageLoaders({ '/c-137': () => asked.push('world'), '/c-137/citadel': () => asked.push('citadel'), '/c-137/*': () => asked.push('planet'), '/galaxy/*': () => asked.push('system') });
    await pageAhead('/c-137');
    await pageAhead('/c-137/citadel');
    await pageAhead('/c-137/squanch');
    await pageAhead('/galaxy/hoth?from=map');
    await pageAhead('/galaxy/hoth/surface'); // (two parts deeper: no row)
    await pageAhead('/c-1379');
    expect(asked).toEqual(['world', 'citadel', 'planet', 'system']);
  });

  it('matches a registered inner wildcard pattern', async () => {
    const asked = [];
    setPageLoaders({ '/inner/*/surface': () => asked.push('surface') });
    await pageAhead('/inner/hoth/surface');
    await pageAhead('/inner/hoth/other');
    expect(asked).toEqual(['surface']);
  });

  it('asks for a path’s parts once: a second press, or the cutscene’s own asking, fetches nothing again', async () => {
    const load = vi.fn(() => [Promise.resolve()]);
    setPageLoaders({ '/once': load });
    await Promise.all([pageAhead('/once'), pageAhead('/once')]);
    await pageAhead('/once');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('asks again for a path whose loader threw', async () => {
    let n = 0;
    setPageLoaders({ '/again': () => (n++ ? Promise.resolve() : Promise.reject(new Error('offline'))) });
    await pageAhead('/again');
    await pageAhead('/again');
    expect(n).toBe(2);
  });
});

describe('a list of parts fetched ahead', () => {
  it('asks for every part at once and lets a failed one go', async () => {
    const asked = [];
    const parts = [() => (asked.push('world'), Promise.resolve()), () => (asked.push('scene'), Promise.reject(new Error('offline'))), () => { throw new Error('no such file'); }];
    const pending = partsAhead(parts);
    expect(asked).toEqual(['world', 'scene']);
    await expect(pending).resolves.toBeUndefined();
  });

  it('is done at once with nothing to ask for', async () => {
    await expect(partsAhead(undefined)).resolves.toBeUndefined();
    await expect(partsAhead([])).resolves.toBeUndefined();
  });
});

describe('whether a press may fetch a world ahead', () => {
  const ok = { ask: false, phone: false, three: true };
  it('does on a computer or a tablet the gate lets straight in, with 3D on', () => {
    expect(mayFetchAhead(ok)).toBe(true);
  });
  it('does not where the world gate would ask first', () => {
    expect(mayFetchAhead({ ...ok, ask: true })).toBe(false);
  });
  it('does not on a phone: phones are Classic only', () => {
    expect(mayFetchAhead({ ...ok, phone: true })).toBe(false);
  });
  it('does not with 3D off', () => {
    expect(mayFetchAhead({ ...ok, three: false })).toBe(false);
    expect(mayFetchAhead()).toBe(false);
  });
});
