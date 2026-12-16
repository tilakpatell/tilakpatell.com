import { describe, expect, it } from 'vitest';
import { filmRadii, probeFaults } from './nebula-film.mjs';

describe('a film’s approach', () => {
  it('starts and ends where it is told, always nearer, easing at both ends', () => {
    const r = filmRadii(6, 0.9, 120);
    expect(r).toHaveLength(120);
    expect(r[0]).toBe(6);
    expect(r.at(-1)).toBeCloseTo(0.9, 12);
    for (let i = 1; i < r.length; i++) expect(r[i]).toBeLessThan(r[i - 1]);
    // (the share closed a frame: least at the ends, most in the middle)
    const closed = r.slice(1).map((x, i) => 1 - x / r[i]);
    expect(closed[0]).toBeLessThan(closed[59] / 10);
    expect(closed.at(-1)).toBeLessThan(closed[59] / 10);
  });
  it('refuses a film of one frame or to nowhere', () => {
    expect(() => filmRadii(6, 0.9, 1)).toThrow();
    expect(() => filmRadii(6, 0, 10)).toThrow();
  });
});

describe('a film read back', () => {
  const good = { codec_name: 'h264', width: 3840, height: 2160, pix_fmt: 'yuv420p', r_frame_rate: '24/1', nb_read_frames: '120', color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709' };
  const asked = { width: 3840, height: 2160, frames: 120, fps: 24 };
  it('passes H.264 at its size, count and rate, tagged BT.709', () => {
    expect(probeFaults(good, asked)).toEqual([]);
  });
  it('names a smaller frame, a short film, another codec and a missing tag', () => {
    expect(probeFaults({ ...good, width: 1920, height: 1080 }, asked)).toEqual(['1920 × 1080, not 3840 × 2160']);
    expect(probeFaults({ ...good, nb_read_frames: '119' }, asked)).toEqual(['119 frames, not 120']);
    expect(probeFaults({ ...good, codec_name: 'vp9' }, asked)).toEqual(['codec vp9, not h264']);
    expect(probeFaults({ ...good, color_space: undefined }, asked)).toEqual(['color_space untagged, not bt709']);
    expect(probeFaults(undefined, asked)).toEqual(['no video stream']);
  });
});
