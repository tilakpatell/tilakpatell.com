import { afterEach, describe, expect, it } from 'vitest';
import { jumpShip, setJumpShip } from './jumpShip';

describe('the ship a jump takes with it', () => {
  let undo = () => {};
  afterEach(() => undo());

  it('is none until a map leaves a way to its ship', () => {
    expect(jumpShip()).toBeNull();
  });

  it('is whatever the map flies at the moment it is asked for', () => {
    let flown = { object: 'stand-in', engines: [[0, 0, 0.1]] };
    undo = setJumpShip(() => flown);
    expect(jumpShip()).toBe(flown);
    flown = { object: 'model', engines: [] };
    expect(jumpShip().object).toBe('model');
    flown = null;
    expect(jumpShip()).toBeNull();
  });

  it('is none when the way to it throws, so a jump rides on without a ship', () => {
    undo = setJumpShip(() => {
      throw new Error('freed');
    });
    expect(jumpShip()).toBeNull();
  });

  it('is cleared by its own undo only, so a map gone after the next has come takes nothing of the newer one’s', () => {
    const first = setJumpShip(() => ({ object: 'first', engines: [] }));
    undo = setJumpShip(() => ({ object: 'second', engines: [] }));
    first();
    expect(jumpShip().object).toBe('second');
    undo();
    expect(jumpShip()).toBeNull();
    undo(); // (again: harmless)
    expect(jumpShip()).toBeNull();
  });

  it('takes only a function', () => {
    undo = setJumpShip({ object: 'not a getter' });
    expect(jumpShip()).toBeNull();
  });
});
