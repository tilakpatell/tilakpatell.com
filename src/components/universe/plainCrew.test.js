import { describe, expect, it, vi } from 'vitest';
import { loadCrewFigure } from './plainCrew';
import { PARTY } from './footFigures';

const figure = () => ({ model: { name: 'figure' }, dispose: vi.fn() });
const castOf = () => ({ load: vi.fn(async () => {}), dispose: vi.fn() });

describe('one of a crew, plainly lit', () => {
  it('loads a model of the site’s with no cast at all', async () => {
    const fig = figure();
    const make = vi.fn();
    const load = vi.fn(async () => fig);
    const walt = PARTY.rv[0];
    expect(await loadCrewFigure(walt, { make, load })).toBe(fig);
    expect(make).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledWith(walt, null);
  });

  it('makes a cast for one the cast makes, its file fetched first, and frees it with the figure', async () => {
    const fig = figure();
    const end = fig.dispose;
    const cast = castOf();
    const order = [];
    cast.load.mockImplementation(async (_, names) => void order.push(['fetch', names]));
    const load = vi.fn(async (spec, from) => (order.push(['figure', from]), fig));
    const rick = PARTY.cruiser[0];
    const got = await loadCrewFigure(rick, { make: () => cast, load });
    expect(got).toBe(fig);
    expect(order).toEqual([['fetch', ['rick']], ['figure', cast]]);
    expect(cast.dispose).not.toHaveBeenCalled();
    got.dispose();
    expect(end).toHaveBeenCalledTimes(1);
    expect(cast.dispose).toHaveBeenCalledTimes(1);
  });

  it('leaves a cast it was handed as it found it', async () => {
    const fig = figure();
    const end = fig.dispose;
    const cast = castOf();
    const make = vi.fn();
    const got = await loadCrewFigure(PARTY.cruiser[1], { cast, make, load: async () => fig });
    expect(make).not.toHaveBeenCalled();
    expect(cast.load).toHaveBeenCalledWith(null, ['morty']);
    got.dispose();
    expect(end).toHaveBeenCalledTimes(1);
    expect(cast.dispose).not.toHaveBeenCalled();
  });

  it('is null where there is no figure to be had, its cast freed; and frees it when the load fails', async () => {
    const none = castOf();
    expect(await loadCrewFigure(PARTY.cruiser[0], { make: () => none, load: async () => null })).toBeNull();
    expect(none.dispose).toHaveBeenCalledTimes(1);
    const failed = castOf();
    await expect(loadCrewFigure(PARTY.cruiser[0], { make: () => failed, load: async () => Promise.reject(new Error('404')) })).rejects.toThrow('404');
    expect(failed.dispose).toHaveBeenCalledTimes(1);
    expect(await loadCrewFigure(null, { load: async () => null })).toBeNull();
  });
});
