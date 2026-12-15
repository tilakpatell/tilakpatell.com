import { describe, expect, it } from 'vitest';
import { exitVerdict } from './fly-exit.mjs';

const flight = (t) => ({ t, scene: 'flight', ships: 1, card: false, cover: false, from: null });
const map = (t, from = 1.4) => ({ t, scene: 'universe', ships: 1, card: false, cover: false, from });
const way = () => [flight(0), flight(100), flight(200), map(300), map(400)];

describe('exitVerdict', () => {
  it('passes one flight up: one ship drawn throughout, no card, no cover, the map over the planet', () => {
    const v = exitVerdict(way());
    expect(v).toEqual({ ok: true, faults: [], scenes: ['flight', 'universe'] });
  });

  it('fails a step with no ship, or two', () => {
    const s = way();
    s[1].ships = 0;
    s[3].ships = 2;
    const v = exitVerdict(s);
    expect(v.ok).toBe(false);
    expect(v.faults).toEqual(['100 ms: 0 ships visible in the flight', '300 ms: 2 ships visible in the universe']);
  });

  it('fails a gap with no world drawing', () => {
    const s = way();
    s.splice(3, 0, { t: 250, scene: null, ships: 0, card: false, cover: false, from: null });
    expect(exitVerdict(s).faults).toEqual(['250 ms: no world drawing']);
  });

  it('fails a cover or a loading card', () => {
    const s = way();
    s[2].cover = true;
    s[3].card = true;
    expect(exitVerdict(s).faults).toEqual(['200 ms: a cover is up', '300 ms: a loading card is up']);
  });

  it('fails a map that starts the ship away from the planet', () => {
    const s = way();
    s[3].from = 9000;
    s[4].from = 1;
    expect(exitVerdict(s).faults).toEqual(["the map's first ship is 9000.0 radii from the planet (3 at most)"]);
    s[3].from = null;
    expect(exitVerdict(s).faults).toEqual(["the map's first ship is nowhere near from the planet (3 at most)"]);
  });

  it('reads the map’s ship once the map has drawn, not under the flight’s last frame', () => {
    const s = way();
    s.splice(3, 0, { ...map(250, 9), drawn: false });
    expect(exitVerdict(s).ok).toBe(true);
  });

  it('fails a way out that never reaches the map, and no samples', () => {
    expect(exitVerdict([flight(0), flight(100)]).faults).toEqual(['the map never came up', 'the samples end before the map has the controls']);
    expect(exitVerdict([]).faults).toEqual(['no samples']);
  });
});
