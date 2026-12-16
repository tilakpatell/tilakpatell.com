import { describe, expect, it } from 'vitest';
import { classOf } from '../../lib/combat/flight/classes';
import { HUNTER_KINDS } from './hunterRules';
import { KINDS as GALAXY_KINDS } from '../galaxy/hunted';
import { FIGHTERS } from './wars';

const unclassed = (kinds) => Object.keys(kinds).filter((kind) => classOf(kind) === null);

describe('the classes a ship fights as, over every map’s hunters', () => {
  it('has a class for every kind the universe map’s hunters fly', () => {
    expect(unclassed(HUNTER_KINDS)).toEqual([]);
  });

  it('has a class for every kind the galaxy map’s hunters fly', () => {
    expect(unclassed(GALAXY_KINDS)).toEqual([]);
  });

  it('has a class for every fighter of the wars', () => {
    expect(unclassed(FIGHTERS)).toEqual([]);
  });
});
