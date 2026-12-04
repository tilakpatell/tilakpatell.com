import { describe, expect, it } from 'vitest';
import { warmToward } from './shared.js';

const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const spread = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);

describe('a room’s warm lamps toned toward white', () => {
  it('takes an orange lamp toward grey, as bright as it was', () => {
    const was = warmToward(0xffa860, 0);
    const now = warmToward(0xffa860, 0.5);
    expect(spread(now)).toBeCloseTo(spread(was) * 0.5, 5);
    expect(luma(now)).toBeCloseTo(luma(was), 5);
  });

  it('leaves a coloured light its colour: a cauldron’s green, a dome’s blue', () => {
    for (const hex of [0x6ad89a, 0xbfd0ff, 0x5ad8a0]) expect(warmToward(hex, 0.6).getHex()).toBe(warmToward(hex, 0).getHex());
  });

  it('leaves every lamp as it is when a room asks for nothing', () => {
    expect(warmToward(0xff8a40).getHex()).toBe(warmToward(0xff8a40, 0).getHex());
  });
});
