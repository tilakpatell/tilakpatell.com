import { describe, expect, it } from 'vitest';
import { classOf } from '../../lib/combat/flight/classes';
import { KINDS as GALAXY_KINDS } from './hunted';

const unclassed = (kinds) => Object.keys(kinds).filter((kind) => classOf(kind) === null);

describe('the classes a ship fights as, over the galaxy map’s hunters', () => {
  it('has a class for every kind the galaxy map’s hunters fly', () => {
    expect(unclassed(GALAXY_KINDS)).toEqual([]);
  });
});
