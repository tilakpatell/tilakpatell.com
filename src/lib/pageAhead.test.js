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
});
