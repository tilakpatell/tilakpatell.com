import { describe, expect, it } from 'vitest';
import { GALLEY, hobOf, newGalley, pressGalley, steamOf, stepGalley } from './galley';

// stepped a frame at a time until `until` says so, the events gathered
const run = (st, until, max = 60 * 60) => {
  let s = st;
  const events = [];
  for (let i = 0; i < max && !until(s); i++) {
    const r = stepGalley(s, 1 / 60);
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
};

describe('the galley bench', () => {
  it('is cold until E lights the hob, and then climbs', () => {
    const g = newGalley();
    expect(g.phase).toBe('cold');
    expect(steamOf(g)).toBe(0);
    expect(hobOf(g)).toBe(0);
    expect(stepGalley(g, 5).state.pressure).toBe(0);
    const lit = pressGalley(g);
    expect(lit.event).toBe('lit');
    expect(hobOf(lit.state)).toBe(1);
    expect(stepGalley(lit.state, 1).state.pressure).toBeGreaterThan(0);
  });

  it('says not yet under the green, and lets off a batch in it', () => {
    let s = pressGalley(newGalley()).state;
    s = stepGalley(s, 0.5).state;
    expect(pressGalley(s).event).toBe('early');
    expect(pressGalley(s).state.phase).toBe('heating');
    const { s: green, events } = run(s, (x) => x.pressure >= GALLEY.band[0] + 0.02);
    expect(events).toContain('ready');
    const r = pressGalley(green);
    expect(r.event).toBe('done');
    expect(r.state.batches).toBe(1);
    expect(steamOf(r.state)).toBeGreaterThan(0.5);
  });

  it('lets off a late one past the green, and blows its valve past the red', () => {
    const lit = pressGalley(newGalley()).state;
    const { s: hot } = run(lit, (x) => x.pressure > GALLEY.band[1] + 0.02);
    expect(pressGalley(hot).event).toBe('late');
    const { s: blown, events } = run(hot, (x) => x.phase === 'blown');
    expect(events).toContain('blown');
    expect(blown.pressure).toBeGreaterThanOrEqual(GALLEY.blow);
    expect(steamOf(blown)).toBeCloseTo(1, 6);
    expect(pressGalley(blown).event).toBeNull();
  });

  it('rests, its steam dying away, and is cold again', () => {
    let s = pressGalley(newGalley()).state;
    s = run(s, (x) => x.pressure >= GALLEY.band[0] + 0.02).s;
    s = pressGalley(s).state;
    const early = steamOf(stepGalley(s, 0.2).state);
    const later = steamOf(stepGalley(s, 2).state);
    expect(later).toBeLessThan(early);
    const { s: cold, events } = run(s, (x) => x.phase === 'cold');
    expect(events).toContain('cold');
    expect(cold.batches).toBe(1);
    expect(pressGalley(cold).event).toBe('lit');
  });
});
