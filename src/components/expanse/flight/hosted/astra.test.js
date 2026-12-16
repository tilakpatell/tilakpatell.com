import { afterEach, expect, it, vi } from 'vitest';
import { createHostedAstra, warmAstra } from './astra';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('shares an approach fetch with the flight and retries a failed warm on the same renderer', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
  vi.stubGlobal('__ASTRA_ELEVATE__', undefined);
  vi.stubGlobal('fetch', fetch);
  const renderer = {};
  const spec = { round: { radius: 1000, at: [0, 0, 1] } };
  warmAstra({ renderer });
  const first = createHostedAstra({ renderer, spec });
  await expect(first.ready).rejects.toThrow(/503/);
  expect(first.drawn()).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
  first.dispose();
  const retry = createHostedAstra({ renderer, spec });
  await expect(retry.ready).rejects.toThrow(/503/);
  expect(fetch).toHaveBeenCalledTimes(2);
  retry.dispose();
});

it('names a switch a level asked for that Astra does not have on, and leaves clouds to Astra’s own gate', async () => {
  const { switchesMissing } = await import('./astra');
  expect(switchesMissing(['plants', 'air', 'clouds'], ['plants', 'air'])).toEqual([]);
  expect(switchesMissing(['plants', 'air', 'clouds'], [])).toEqual(['plants', 'air']);
});
