import { describe, expect, it } from 'vitest';
import { REACH, apart, clearOf } from './beltSow';
import { beltRocks } from './belt';
import { beltRocks as nodeRocks } from './beltNodes';
import { HOME_BAND } from './layout';
import { HOME_SPREAD, SUN_SCALE } from './scale';
import { HOME_OUT } from './layout';

const HOME_COUNT = Math.round(3200 * HOME_SPREAD * (SUN_SCALE * HOME_OUT) ** 2);
const overlaps = (rocks) => {
  let n = 0;
  for (let i = 0; i < rocks.length; i++)
    for (let j = i + 1; j < rocks.length; j++) {
      const a = rocks[i];
      const b = rocks[j];
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < (clearOf(a) + clearOf(b)) * (1 - 1e-6)) n++;
    }
  return n;
};

describe('the belt is sown apart', () => {
  it('leaves no two rocks of the home belt through each other, on any screen', () => {
    for (const small of [false, true]) expect(overlaps(beltRocks({ small, band: HOME_BAND, count: HOME_COUNT })), String(small)).toBe(0);
  });

  it('keeps each rock where it was drawn but for the push, and in its band', () => {
    const rocks = [
      { x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1, r: 0.9 },
      { x: 0.5, y: 0, z: 0, sx: 1, sy: 1, sz: 1, r: 0.9 },
      { x: 50, y: 0, z: 0, sx: 1, sy: 1, sz: 1, r: 0.9 },
    ];
    apart(rocks);
    expect(overlaps(rocks)).toBe(0);
    // the far one was never touched; the two split the push between them
    expect(rocks[2]).toMatchObject({ x: 50, y: 0, z: 0 });
    expect(rocks[0].x + rocks[1].x).toBeCloseTo(0.5, 6);
    // a rock's clearance is its largest half-axis at REACH, the hero rocks' longest
    expect(clearOf(rocks[0])).toBeCloseTo(REACH, 9);
  });

  it('gives the same rocks every time, and the node twin the same', () => {
    const a = beltRocks({ count: HOME_COUNT });
    expect(JSON.stringify(beltRocks({ count: HOME_COUNT }))).toBe(JSON.stringify(a));
    expect(JSON.stringify(nodeRocks({ count: HOME_COUNT }))).toBe(JSON.stringify(a));
  });
});
