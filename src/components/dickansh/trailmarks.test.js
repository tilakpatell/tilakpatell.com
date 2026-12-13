import { describe, expect, it } from 'vitest';
import { markLook } from './trailmarks';
import { TRAIL, progress } from './trail';

describe('the trail’s marks in the world', () => {
  it('lights the next stop, dims those still to come and leaves the stamped unmarked', () => {
    const p = progress(['trail:gate', 'trail:talkies']);
    expect(markLook('museum', p)).toEqual({ show: true, lit: true, scale: 1.25 });
    expect(markLook('net', p)).toEqual({ show: true, lit: false, scale: 0.7 });
    expect(markLook('talkies', p).show).toBe(false);
  });
  it('shows none once every stop is stamped', () => {
    const p = progress(TRAIL.map((s) => `trail:${s.id}`));
    for (const s of TRAIL) expect(markLook(s.id, p).show).toBe(false);
  });
});
