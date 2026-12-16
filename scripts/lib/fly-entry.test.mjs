import { describe, expect, it } from 'vitest';
import { entryVerdict } from './fly-entry.mjs';

const map = (t) => ({ t, scene: 'universe', ships: 1, card: false, cover: false, controls: false });
const flight = (t, controls = false) => ({ t, scene: 'flight', ships: 1, card: false, cover: false, controls });
const way = () => [map(0), map(100), flight(200), flight(300, true)];

describe('entryVerdict', () => {
  it('passes a way down with no cover: one ship throughout, the controls handed over on the flight', () => {
    expect(entryVerdict(way())).toEqual({ ok: true, faults: [], scenes: ['universe', 'flight'] });
  });

  it('fails a cover, a loading card, a step with no world, and a ship not drawn', () => {
    const s = way();
    s[1].cover = true;
    s[2].card = true;
    s.splice(2, 0, { t: 150, scene: null, ships: 0, card: false, cover: false, controls: false });
    s[1].ships = 0;
    expect(entryVerdict(s).faults).toEqual(['100 ms: 0 ships visible in the universe', '100 ms: a cover is up', '150 ms: no world drawing', '200 ms: a loading card is up']);
  });

  it('fails a way down that never hands over the controls, and no samples', () => {
    expect(entryVerdict([map(0), flight(100)]).faults).toEqual(['the samples end before the flight hands over the controls']);
    expect(entryVerdict([]).faults).toEqual(['no samples']);
  });
});
