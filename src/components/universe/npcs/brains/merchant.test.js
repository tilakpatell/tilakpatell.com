import { describe, expect, it } from 'vitest';
import merchant from './merchant';
import { NPC, apart } from './common';

// a station whose place moves, as a station going round the home sun does (scene.js hands the
// brains each station's live place)
const station = (at) => ({ id: 'projects', at, r: 25 });
const me = (pos) => ({ pos, mind: {}, memory: null });

describe('a merchant’s park', () => {
  it('stays just off its station wherever the station has gone, on the side it came in from', () => {
    const at = { x: 0, y: 0, z: -140 };
    const st = station(at);
    const m = me({ x: 0, y: 0, z: -40 });
    const world = { hunters: [], stations: [st], you: null };
    const first = merchant(null, m, world);
    expect(apart(first.to, at)).toBeCloseTo(st.r + NPC.park, 9);
    expect(first.to.z).toBeGreaterThan(at.z);
    // the station goes a minute round its ring: the park goes with it, the same way off it
    at.x = 61;
    at.z = -126;
    const later = merchant(null, m, world);
    expect(apart(later.to, at)).toBeCloseTo(st.r + NPC.park, 9);
    expect([later.to.x - at.x, later.to.z - at.z]).toEqual([first.to.x, first.to.z + 140]);
  });

  it('keeps where it is with no station near: out in deep space it never drives off', () => {
    const m = me({ x: 5000, y: 0, z: 0 });
    const out = merchant(null, m, { hunters: [], stations: [station({ x: 0, y: 0, z: -140 })], you: null });
    expect(out.to).toEqual({ x: 5000, y: 0, z: 0 });
  });
});
