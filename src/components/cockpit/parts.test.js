import { describe, expect, it } from 'vitest';
import { partUrl, scanUrls } from './parts';

describe('the cockpit parts', () => {
  it('takes the cut for the level', () => {
    expect(partUrl('switches', 'ultra')).toMatch(/models\/cockpit\/parts\/switcheshq\.glb$/);
    expect(partUrl('switches', 'mid')).toMatch(/models\/cockpit\/parts\/switches\.glb$/);
    expect(partUrl('switches', 'low')).toMatch(/models\/cockpit\/parts\/switcheslo\.glb$/);
  });
  it('reads a scanned set at full size on the high levels, and its 512 cut below', () => {
    expect(scanUrls('painted-metal', 'ultra')).toEqual({ color: '/hq/tex/painted-metal/color.webp', normal: '/hq/tex/painted-metal/normal.jpg', arm: '/hq/tex/painted-metal/arm.jpg' });
    expect(scanUrls('painted-metal', 'low').normal).toBe('/hq/tex/painted-metal/normal-512.jpg');
    expect(scanUrls('frame-paint', 'high', 'models/cockpit/parts/tex')).toEqual({
      color: '/models/cockpit/parts/tex/frame-paint/color.webp',
      normal: '/models/cockpit/parts/tex/frame-paint/normal.webp',
      arm: '/models/cockpit/parts/tex/frame-paint/arm.webp',
    });
    expect(scanUrls('frame-paint', 'low', 'models/cockpit/parts/tex')).toEqual({
      color: '/models/cockpit/parts/tex/frame-paint/color-512.webp',
      normal: '/models/cockpit/parts/tex/frame-paint/normal-512.webp',
      arm: '/models/cockpit/parts/tex/frame-paint/arm-512.webp',
    });
  });
});
