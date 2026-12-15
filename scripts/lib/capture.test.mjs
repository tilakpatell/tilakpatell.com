// The numbers a picture or a film handed to the owner must meet (./capture.mjs):
// drawn at the size asked for, never smaller and brought up; a film’s frames
// each that size, encoded H.264 in BT.709 and checked with ffprobe.
import { describe, expect, it } from 'vitest';
import { FOUR_K, filmArgs, frameFaults, probeFaults, sizeFaults, sizeOf } from './capture.mjs';

describe('the size a picture is drawn at', () => {
  it('reads a size as written', () => {
    expect(sizeOf('3840x2160')).toEqual([3840, 2160]);
    expect(FOUR_K).toEqual([3840, 2160]);
    expect(() => sizeOf('big')).toThrow(/size/);
  });
  it('passes a canvas and a scene drawn at the size asked for, or over it', () => {
    expect(sizeFaults({ want: [3840, 2160], buffer: [3840, 2160], scene: [3840, 2160] })).toEqual([]);
    expect(sizeFaults({ want: [3840, 2160], buffer: [5760, 3240], scene: [5760, 3240] })).toEqual([]);
  });
  it('fails a canvas smaller than asked: the lost session’s 800 by 450 film', () => {
    expect(sizeFaults({ want: [3840, 2160], buffer: [800, 450], scene: [800, 450] })[0]).toMatch(/final buffer is 800 x 450, under 3840 x 2160/);
  });
  it('fails a scene drawn under the canvas and brought up to it', () => {
    const faults = sizeFaults({ want: [3840, 2160], buffer: [3840, 2160], scene: [2560, 1440] });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toMatch(/scene.s target is 2560 x 1440, under 3840 x 2160/);
  });
  it('lets a rounding pixel by, and nothing more', () => {
    expect(sizeFaults({ want: [3840, 2160], buffer: [3840, 2160], scene: [3839.6, 2159.8] })).toEqual([]);
    expect(sizeFaults({ want: [3840, 2160], buffer: [3840, 2160], scene: [3830, 2154] })).toHaveLength(1);
  });
  it('fails when a size could not be read at all', () => {
    expect(sizeFaults({ want: [3840, 2160], buffer: null, scene: [3840, 2160] })[0]).toMatch(/could not be read/);
  });
});

describe('a film’s frames', () => {
  it('are each the size asked for, exactly: one of another size is named and the film is not encoded', () => {
    const frames = [
      { file: '0000.png', width: 3840, height: 2160 },
      { file: '0001.png', width: 800, height: 450 },
    ];
    expect(frameFaults(frames, [3840, 2160])).toEqual(['0001.png is 800 x 450, not 3840 x 2160']);
    expect(frameFaults(frames.slice(0, 1), [3840, 2160])).toEqual([]);
    expect(frameFaults([], [3840, 2160])[0]).toMatch(/no frames/);
  });
});

describe('the film’s encoding', () => {
  it('is H.264, BT.709 said in every tag, at the frames’ own size and a fixed rate', () => {
    const args = filmArgs({ pattern: 'f/%04d.png', fps: 30, out: 'landing.mp4' });
    const s = args.join(' ');
    expect(s).toContain('-framerate 30 -i f/%04d.png');
    expect(s).toContain('-c:v libx264');
    expect(s).toContain('-pix_fmt yuv420p');
    for (const tag of ['-colorspace bt709', '-color_primaries bt709', '-color_trc bt709', '-color_range tv']) expect(s).toContain(tag);
    expect(s).toContain('out_color_matrix=bt709');
    expect(s).not.toMatch(/scale=\d/); // (never resized)
    expect(args.at(-1)).toBe('landing.mp4');
  });
  it('is held by ffprobe: codec, size, the three BT.709 tags, the rate and the count of frames', () => {
    const good = { streams: [{ codec_name: 'h264', width: 3840, height: 2160, color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709', r_frame_rate: '30/1', nb_read_frames: '90', pix_fmt: 'yuv420p' }] };
    expect(probeFaults(good, { size: [3840, 2160], fps: 30, frames: 90 })).toEqual([]);
    const bad = { streams: [{ ...good.streams[0], width: 800, height: 450, color_space: 'smpte170m', nb_read_frames: '89' }] };
    const faults = probeFaults(bad, { size: [3840, 2160], fps: 30, frames: 90 });
    expect(faults.join('; ')).toMatch(/800 x 450/);
    expect(faults.join('; ')).toMatch(/color_space is smpte170m/);
    expect(faults.join('; ')).toMatch(/89 frames, not 90/);
    expect(probeFaults({ streams: [] }, { size: [3840, 2160], fps: 30, frames: 1 })[0]).toMatch(/no video stream/);
  });
});
