import { expect, it, vi } from 'vitest';
import { flightHudReady } from './flightHudReady';

it('keeps both flight HUD faces behind the veil even if one fails', async () => {
  const medium = Promise.withResolvers();
  const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(medium.promise);
  const seen = vi.fn();
  const ready = flightHudReady({ load }).then(seen);
  await Promise.resolve();
  expect(load.mock.calls).toEqual([['400 16px "BF Univers Condensed"'], ['500 16px "BF Univers Condensed"']]);
  expect(seen).not.toHaveBeenCalled();
  medium.resolve();
  await ready;
  expect(seen).toHaveBeenCalledOnce();
});
