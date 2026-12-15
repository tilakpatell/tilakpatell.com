import { describe, expect, it } from 'vitest';
import { presetValues } from './video.js';
import { fromVideo, universeVideo } from './videoLook';

const AS_DRAWN = { grain: 0, aberration: 1, bloom: true, samples: Infinity };

describe('the video settings on the universe map', () => {
  it('keeps the map’s look for a level picked whole, whatever its row says', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) expect(fromVideo(presetValues(level), level)).toEqual(AS_DRAWN);
    expect(fromVideo(null, 'high')).toEqual(AS_DRAWN);
  });

  it('takes what the visitor turned: the grain, the aberration, the bloom and the multisampling', () => {
    const ultra = presetValues('ultra');
    expect(fromVideo({ ...ultra, filmGrain: 'off' }, 'ultra').grain).toBe(0);
    expect(fromVideo({ ...ultra, filmGrain: 'low' }, 'ultra').grain).toBe(0.5);
    expect(fromVideo({ ...ultra, aberration: 'off' }, 'ultra').aberration).toBe(0);
    expect(fromVideo({ ...ultra, bloom: 'off' }, 'ultra').bloom).toBe(false);
    expect(fromVideo({ ...ultra, msaa: '0' }, 'ultra').samples).toBe(0);
    expect(fromVideo({ ...ultra, msaa: '2' }, 'ultra').samples).toBe(2);
  });

  it('never takes away what the map draws for a control turned on over a row that has it off', () => {
    const low = presetValues('low');
    expect(fromVideo({ ...low, bloom: 'on', filmGrain: 'full' }, 'low')).toEqual({ ...AS_DRAWN, grain: 1 });
  });
});

describe('Universe graphics', () => {
  it('starts each preset and an old save with clear edges in flight', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      expect(universeVideo(presetValues(level), level)).toMatchObject({ grain: 0, flightBlur: 0, cornerBlur: 0, fixedResolution: level === 'high' || level === 'ultra', bloomAmount: 1 });
    }
    expect(universeVideo(null, 'mid')).toMatchObject({ flightBlur: 0, cornerBlur: 0, fixedResolution: false, grain: 0 });
    expect(universeVideo(null, 'high')).toMatchObject({ flightBlur: 0, cornerBlur: 0, fixedResolution: true, grain: 0 });
    expect(universeVideo(presetValues('low'), 'low').grain).toBe(0);
  });

  it('holds the resolution on High and Ultra whatever Resolution scaling says, and leaves Low and Mid adaptive', () => {
    for (const level of ['high', 'ultra']) expect(universeVideo({ universeResolution: 'adaptive' }, level).fixedResolution).toBe(true);
    for (const level of ['low', 'mid']) {
      expect(universeVideo({ universeResolution: 'adaptive' }, level).fixedResolution).toBe(false);
      expect(universeVideo({ universeResolution: 'fixed' }, level).fixedResolution).toBe(true);
    }
  });

  it('maps the live choices independently and respects the shared bloom switch', () => {
    expect(universeVideo({ universeBlur: 'full' }, 'high').flightBlur).toBe(1);
    expect(universeVideo({ universeBlur: 'low', universeDefocus: 'full', universeResolution: 'fixed', universeBloom: 'low', filmGrain: 'low' }, 'high'))
      .toMatchObject({ flightBlur: 0.4, cornerBlur: 1, fixedResolution: true, bloom: true, bloomAmount: 0.5, grain: 0.3 });
    expect(universeVideo({ universeBloom: 'off' }, 'low').bloom).toBe(false);
    expect(universeVideo({ universeBloom: 'high', bloom: 'off' }, 'high')).toMatchObject({ bloom: false, bloomAmount: 1.3 });
  });
});
