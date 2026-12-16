import { describe, expect, it } from 'vitest';
import { classOf } from '../../lib/combat/flight/classes';
import { HUNTER_KINDS } from './hunterRules';
import { FIGHTERS } from './wars';

const unclassed = (kinds) => Object.keys(kinds).filter((kind) => classOf(kind) === null);

describe('the classes a ship fights as, over the universe map’s hunters and the wars', () => {
  it('has a class for every kind the universe map’s hunters fly', () => {
    expect(unclassed(HUNTER_KINDS)).toEqual([]);
  });

  it('has a class for every fighter of the wars', () => {
    expect(unclassed(FIGHTERS)).toEqual([]);
  });
});
