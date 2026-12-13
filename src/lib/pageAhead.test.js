import { describe, expect, it, vi } from 'vitest';
import { pageAhead, setPageLoaders } from './pageAhead';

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
});
