import { afterEach, expect, it, vi } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { namedRow } from '../../../../lib/land/flight/namedAstra.js';
import { namedWorldOf } from '../../../../lib/land/flight/namedSpec.js';
import { astraScatters, createHostedAstra, warmAstra } from './astra';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('shares an approach fetch with the flight and retries a failed warm on the same renderer', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: false, status: 503 });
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

it('leaves a named world’s scatter to the owner’s clutter and a generated world’s to Astra', () => {
  const hoth = namedWorldOf(namedRow('hoth'));
  expect(astraScatters(hoth)).toBe(false);
  const base = lookup(namedRow('hoth').base);
  expect(base?.k).toBeTypeOf('number');
  expect(astraScatters(base)).toBe(true);
  // (a named world whose row names Astra's stones for it keeps them)
  expect(astraScatters(Object.assign(Object.create(hoth), { cover: { stones: 'gazorp-red' } }))).toBe(true);
});

it('names a switch a level asked for that Astra does not have on, and leaves clouds to Astra’s own gate', async () => {
  const { switchesMissing } = await import('./astra');
  expect(switchesMissing(['plants', 'air', 'clouds'], ['plants', 'air'])).toEqual([]);
  expect(switchesMissing(['plants', 'air', 'clouds'], [])).toEqual(['plants', 'air']);
});
