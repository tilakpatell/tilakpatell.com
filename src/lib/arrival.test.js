import { afterEach, describe, expect, it } from 'vitest';
import { awayCovered, awayPath, onAwayCover, setAwayCover } from './arrival';

afterEach(() => setAwayCover(false));

describe('where the cockpit’s launch goes on to', () => {
  it('goes through Rick’s portal straight onto the Curve’s own page, never by the map', () => {
    expect(awayPath('curve')).toBe('/curve');
  });

  it('comes out on the map for a sector with no page of its own, and for nothing it doesn’t know', () => {
    for (const x of [null, undefined, '', 'rickmorty', 'toString', 'constructor', 42]) expect(awayPath(x)).toBeNull();
  });
});

describe('the launch’s cover over the page it goes on to', () => {
  it('is off till the launch says, and off again after', () => {
    expect(awayCovered()).toBe(false);
    setAwayCover(true);
    expect(awayCovered()).toBe(true);
    setAwayCover(false);
    expect(awayCovered()).toBe(false);
  });

  it('tells whoever listens of each change, once, and none once they stop', () => {
    const heard = [];
    const off = onAwayCover((on) => heard.push(on));
    setAwayCover(true);
    setAwayCover(true);
    setAwayCover(false);
    off();
    setAwayCover(true);
    expect(heard).toEqual([true, false]);
  });
});
