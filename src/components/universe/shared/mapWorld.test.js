import { describe, expect, it } from 'vitest';
import { mapWorld } from './mapWorld';

const store = (ship) => ({ get: (k) => (k === 'tp-universe-ship' ? ship : null) });

describe('mapWorld', () => {
  it('makes the map started over the planet left, risen, with the ship flown', async () => {
    const made = await mapWorld('/universe/E:1,0:0:1', { reduced: false, store: store('falcon') });
    expect(made.module.id).toBe('universe');
    expect(made.props).toMatchObject({ ship: 'falcon', startAt: 'E:1,0:0:1', risen: true, selected: null, frozen: false, charting: false, reduced: false });
    expect(made.props.loadout).toBeTruthy();
  });

  it('is nothing with no ship picked, or for a link that is no generated place', async () => {
    expect(await mapWorld('/universe/E:1,0:0:1', { store: store(null) })).toBeNull();
    expect(await mapWorld('/universe', { store: store('falcon') })).toBeNull();
    expect(await mapWorld('/galaxy/hoth', { store: store('falcon') })).toBeNull();
  });
});
