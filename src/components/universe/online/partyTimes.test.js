import { describe, expect, it } from 'vitest';
import { CATCH_MS, HANDBACK_MS, INVITE_MS, JOIN_GRACE_MS, NO_AGAIN_MS, graceFor } from './partyTimes';

describe('a party’s timings', () => {
  it('give one not yet seen in it as long as their own yes waits, and one seen the old grace', () => {
    expect(graceFor(false)).toBe(INVITE_MS);
    expect(graceFor(true)).toBe(JOIN_GRACE_MS);
    expect(graceFor(false)).toBeGreaterThan(graceFor(true));
  });

  it('keep their order: a roster again more than once inside a heartbeat and the grace, a hand-back past an invite', () => {
    expect(CATCH_MS).toBeLessThan(15000); // (client.js's heartbeat)
    expect(CATCH_MS).toBeLessThan(JOIN_GRACE_MS);
    expect(JOIN_GRACE_MS).toBeLessThan(INVITE_MS);
    expect(NO_AGAIN_MS).toBeLessThan(INVITE_MS);
    expect(HANDBACK_MS).toBeGreaterThan(INVITE_MS);
  });
});
