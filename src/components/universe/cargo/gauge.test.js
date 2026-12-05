import { describe, expect, it } from 'vitest';
import { GAUGE, gaugeOf } from './gauge';

describe('the hold’s gauge', () => {
  it('shows nothing with no hold', () => {
    expect(gaugeOf({ used: 3, room: 0 }).show).toBe(false);
  });

  it('fills by the share of the room, and warns near and at full', () => {
    expect(gaugeOf({ used: 3, room: 12 })).toMatchObject({ show: true, fill: 0.25, level: 'ok', count: '3/12', line: '' });
    expect(gaugeOf({ used: 10, room: 12 })).toMatchObject({ level: 'near', line: 'Room for 2 more' });
    expect(gaugeOf({ used: 12, room: 12 })).toMatchObject({ fill: 1, level: 'full', line: 'Hold full' });
    expect(gaugeOf({ used: 12, room: 12, loose: 3 }).line).toBe('Hold full: the rest will drift');
  });

  it('names the last thing taken while it’s fresh, then goes back to the warning; full says so over it', () => {
    const last = { name: 'Iron ore', n: 2 };
    expect(gaugeOf({ used: 10, room: 12, last, lastAt: 10, now: 11 }).line).toBe('+2 iron ore');
    expect(gaugeOf({ used: 10, room: 12, last, lastAt: 10, now: 10 + GAUGE.fresh + 0.1 }).line).toBe('Room for 2 more');
    expect(gaugeOf({ used: 12, room: 12, last, lastAt: 10, now: 11 }).line).toBe('Hold full');
  });

  it('says what the tractor is drawing in while there’s room', () => {
    expect(gaugeOf({ used: 2, room: 12, loose: 4 }).line).toBe('Tractor: 4 drawing in');
  });

  it('changes its key only when something shown changes', () => {
    const a = gaugeOf({ used: 2, room: 12, now: 1 });
    const b = gaugeOf({ used: 2, room: 12, now: 9 });
    expect(a.key).toBe(b.key);
    expect(gaugeOf({ used: 3, room: 12 }).key).not.toBe(a.key);
  });

  it('holds junk to the room', () => {
    expect(gaugeOf({ used: 99, room: 6 }).count).toBe('6/6');
    expect(gaugeOf({ used: -4, room: 6 }).count).toBe('0/6');
  });
});
