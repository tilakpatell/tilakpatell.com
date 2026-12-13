import { describe, expect, it } from 'vitest';
import { newStationPad, stationPad } from './pad';

describe('station controller gestures', () => {
  const neutral = { a: false, b: false, x: false, y: false, lb: false, rb: false, lx: 0, ly: 0, rx: 0, ry: 0 };
  it('primes held buttons, moves and releases a grabbed object', () => {
    let s = stationPad(newStationPad(), { ...neutral, a: true }, 16, true).state;
    expect(stationPad(s, { ...neutral, a: true }, 16, true).actions).toEqual([]);
    s = stationPad(s, neutral, 16, true).state;
    let step = stationPad(s, { ...neutral, a: true }, 16, true);
    expect(step.actions).toEqual([['grab', 0.5, 0.5]]);
    s = { ...step.state, held: true };
    step = stationPad(s, { ...neutral, a: true, lx: 1 }, 50, true);
    expect(step.actions[0][0]).toBe('move');
    expect(step.state.x).toBeGreaterThan(0.5);
    step = stationPad(step.state, neutral, 16, true);
    expect(step.actions[0][0]).toBe('drop');
  });
  it('cancels on ownership loss and primes after reconnect', () => {
    const s = { ...newStationPad(), armed: true, held: true, before: neutral };
    const lost = stationPad(s, null, 16, false);
    expect(lost.actions).toEqual([['cancel']]);
    expect(stationPad(lost.state, { ...neutral, a: true }, 16, true).actions).toEqual([]);
  });
  it('emits ticket, serve and leave actions once per press', () => {
    const s = stationPad(newStationPad(), neutral, 16, true).state;
    const held = { ...neutral, lb: true, rb: true, x: true, y: true, b: true };
    const step = stationPad(s, held, 16, true);
    expect(step.actions.map(([type]) => type)).toEqual(['previous', 'next', 'ticket', 'bell', 'leave']);
    expect(stationPad(step.state, held, 16, true).actions).toEqual([]);
  });
  it('starts the station again on View/Share, once per press', () => {
    const s = stationPad(newStationPad(), neutral, 16, true).state;
    const step = stationPad(s, { ...neutral, back: true }, 16, true);
    expect(step.actions).toEqual([['scrap']]);
    expect(stationPad(step.state, { ...neutral, back: true }, 16, true).actions).toEqual([]);
  });
});
