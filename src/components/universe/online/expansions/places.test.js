import { describe, expect, it } from 'vitest';
import { PLACES, isPlace, pickPlaces, placeTitle, readPlaces } from './places';
import { cleanWhere, placeName } from '../where';

// a rand that walks a list of numbers, round and round
const dealt = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('the places an expansion may name', () => {
  it('are keys a hello may carry, each once, each with a name of its own', () => {
    expect(PLACES.length).toBeGreaterThan(20);
    expect(new Set(PLACES).size).toBe(PLACES.length);
    for (const p of PLACES) {
      expect(cleanWhere(p)).toBe(p);
      expect(placeName(p)).toBeTruthy();
      expect(placeName(p)).not.toBe('somewhere');
    }
  });

  it('hold the worlds, the pages inside them and Middle-earth’s chapters', () => {
    for (const p of ['/experience', '/galaxy', '/deathstar/inside', '/hogwarts', '/middle-earth', '/middle-earth/bree', '/dot-matrix']) expect(isPlace(p)).toBe(true);
  });

  it('have a name each that no other has: of pages that share one, the first on the map', () => {
    const names = PLACES.map((p) => placeName(p).toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    expect(isPlace('/dot-matrix/64')).toBe(false); // (“Dot Matrix” again)
  });

  it('head a row with a capital, whatever a sentence has', () => {
    expect(placeName('/terminal')).toBe('the Terminal');
    expect(placeTitle('/terminal')).toBe('The Terminal');
    expect(placeTitle('/hogwarts')).toBe('Hogwarts');
  });

  it('know only their own', () => {
    for (const junk of ['/nowhere', '', null, 7, '/middle-earth/', 'https://example.com', ['/galaxy']]) expect(isPlace(junk)).toBe(false);
  });
});

describe('pickPlaces', () => {
  it('gives as many as asked, each once', () => {
    const got = pickPlaces(8, dealt(0.1, 0.9, 0.5, 0.3));
    expect(got).toHaveLength(8);
    expect(new Set(got).size).toBe(8);
    expect(got.every(isPlace)).toBe(true);
  });

  it('leaves out what it’s told to', () => {
    const not = PLACES.slice(0, PLACES.length - 3);
    const got = pickPlaces(5, dealt(0), not);
    expect(got).toHaveLength(3);
    for (const p of got) expect(not).not.toContain(p);
  });

  it('never reads past the end on a rand of 1', () => {
    expect(pickPlaces(3, () => 1).every(isPlace)).toBe(true);
  });
});

describe('readPlaces', () => {
  it('takes a list of known places within its bounds', () => {
    expect(readPlaces(['/galaxy', '/hogwarts'], 2, 4)).toEqual(['/galaxy', '/hogwarts']);
  });

  it('turns away a short one, a long one, a repeat, a stranger and junk', () => {
    expect(readPlaces(['/galaxy'], 2, 4)).toBeNull();
    expect(readPlaces(['/galaxy', '/hogwarts', '/earth', '/music', '/avengers'], 2, 4)).toBeNull();
    expect(readPlaces(['/galaxy', '/galaxy'], 2, 4)).toBeNull();
    expect(readPlaces(['/galaxy', '/nowhere'], 2, 4)).toBeNull();
    expect(readPlaces('/galaxy', 1, 4)).toBeNull();
    expect(readPlaces(null, 0, 4)).toBeNull();
  });
});
