import { describe, expect, it } from 'vitest';
import { HITSTOP } from './flightRig.js';

describe('the maps’ hitstops, from the feel table (lib/feel/events.js)', () => {
  it('holds a kill 60 ms and a crash 90, as before', () => {
    expect(HITSTOP).toEqual({ crash: 90, kill: 60 });
  });
});
