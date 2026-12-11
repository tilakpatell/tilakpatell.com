import { describe, expect, it } from 'vitest';
import { SEEN_MS, SWAP_FLARE, VEIL_MS, swapFlare, veilShip } from './shipSwap';

const seen = { shown: true, seenMs: 2000, reduced: false, covered: false, frozen: false };

describe('the flare a ship’s model comes in under (shipSwap)', () => {
  it('is a soft one where the stand-in was on screen a while', () => {
    expect(swapFlare(seen)).toBe(SWAP_FLARE);
    expect(SWAP_FLARE).toBeLessThan(1.4); // (softer than a heavy round's kick)
    expect(SWAP_FLARE).toBeGreaterThan(1);
  });

  it('is none where nobody saw the stand-in: not drawn yet, or only for a moment', () => {
    expect(swapFlare({ ...seen, shown: false })).toBe(0);
    expect(swapFlare({ ...seen, seenMs: SEEN_MS - 1 })).toBe(0);
    expect(swapFlare({ ...seen, seenMs: SEEN_MS })).toBe(SWAP_FLARE);
  });

  it('is none under the cockpit or the intro, behind the Hangar or the shipyard, or with reduced motion', () => {
    expect(swapFlare({ ...seen, covered: true })).toBe(0);
    expect(swapFlare({ ...seen, frozen: true })).toBe(0);
    expect(swapFlare({ ...seen, reduced: true })).toBe(0);
  });
});

describe('the veil over a ship whose model is coming (shipSwap)', () => {
  const clock = () => {
    const timers = new Map();
    let id = 0;
    return {
      later: (fn, ms) => (timers.set(++id, { fn, ms }), id),
      cancel: (t) => timers.delete(t),
      run: () => [...timers.values()].forEach(({ fn }) => fn()),
      timers,
    };
  };
  const ship = () => ({ pivot: { visible: true } });

  it('hides the stand-in, its parts and its plumes, and shows the ship once its model is on', () => {
    const c = clock();
    const m = ship();
    const veil = veilShip(m, c);
    expect(m.pivot.visible).toBe(false);
    expect(veil.veiled).toBe(true);
    expect(veil.lift('mounted')).toBe(true);
    expect(m.pivot.visible).toBe(true);
    expect(veil.veiled).toBe(false);
    expect(c.timers.size).toBe(0); // (its fallback let go)
  });

  it('shows the stand-in after VEIL_MS when the model never comes, so a ship is never lost', () => {
    const c = clock();
    const m = ship();
    const veil = veilShip(m, c);
    expect([...c.timers.values()][0].ms).toBe(VEIL_MS);
    expect(VEIL_MS).toBeGreaterThanOrEqual(15000); // (longer than the map's own wait for it, scene.js's shipBy)
    c.run();
    expect(m.pivot.visible).toBe(true);
    expect(veil.standIn).toBe(true); // (the stand-in was what showed)
  });

  it('lifts once: a second lift, or a late timer, changes nothing', () => {
    const c = clock();
    const m = ship();
    const veil = veilShip(m, c);
    veil.lift('none');
    m.pivot.visible = false; // (hidden since by something else)
    expect(veil.lift('mounted')).toBe(false);
    expect(m.pivot.visible).toBe(false);
  });

  it('lets go of its timer when the ship goes first', () => {
    const c = clock();
    const veil = veilShip(ship(), c);
    veil.drop();
    expect(c.timers.size).toBe(0);
    expect(veil.veiled).toBe(false);
  });
});
