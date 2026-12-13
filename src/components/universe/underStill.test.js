import { describe, expect, it } from 'vitest';
import { createUnderStill } from './underStill';

const run = (u, beats) => beats.map((b) => u.beat(b));

describe('the map under the menu’s still', () => {
  it('draws every beat with no still over it, and lifts nothing', () => {
    const u = createUnderStill();
    expect(run(u, [{}, { covered: false }, {}])).toEqual([
      { draw: true, lifted: false },
      { draw: true, lifted: false },
      { draw: true, lifted: false },
    ]);
  });
  it('draws the first beat under the still, which the still is copied from, then none', () => {
    const u = createUnderStill();
    u.beat({});
    expect(run(u, [{ covered: true }, { covered: true }, { covered: true }]).map((b) => b.draw)).toEqual([true, false, false]);
  });
  it('draws the first beat after the still and says it may lift', () => {
    const u = createUnderStill();
    run(u, [{ covered: true }, { covered: true }]);
    expect(u.beat({ covered: false })).toEqual({ draw: true, lifted: true });
    expect(u.beat({ covered: false })).toEqual({ draw: true, lifted: false });
  });
  it('draws a beat whose buffer was sized again under the still, so no cleared canvas is lifted off', () => {
    const u = createUnderStill();
    run(u, [{ covered: true }, { covered: true }]);
    expect(u.beat({ covered: true, resized: true }).draw).toBe(true);
    expect(u.beat({ covered: true }).draw).toBe(false);
  });
  it('leaves a frozen scene to draw its frame and rest, as before', () => {
    const u = createUnderStill();
    expect(run(u, [{ covered: true, frozen: true }, { covered: true, frozen: true }]).map((b) => b.draw)).toEqual([true, true]);
    // (frozen offline, then the menu shut: it lifts on the drawn beat after, as online)
    expect(u.beat({})).toEqual({ draw: true, lifted: true });
  });
  it('starts again for a still that comes back', () => {
    const u = createUnderStill();
    run(u, [{ covered: true }, { covered: true }, {}]);
    expect(run(u, [{ covered: true }, { covered: true }]).map((b) => b.draw)).toEqual([true, false]);
  });
});
