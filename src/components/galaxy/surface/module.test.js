import { describe, expect, it } from 'vitest';
import surface, { surfaceFor } from './module';
import { pickBackend } from '../../../runtime/backend';

describe('the galaxy surface module', () => {
  it('uses the smaller raster only for opted-in worlds on low software graphics', () => {
    const soft = { detail: 'low', why: ['software'] };
    const site = { softwareRaster: true };
    expect(surfaceFor(site, soft)).not.toBe(surface);
    expect(surfaceFor(site, soft)).toBe(surfaceFor(site, soft));
    expect(surfaceFor(null, soft)).toBe(surface);
    expect(surfaceFor(site, { detail: 'low', why: ['memory'] })).toBe(surface);
    expect(surfaceFor(site, { ...soft, detail: 'high' })).toBe(surface);
  });

  // (the owner's ruling on lane T2: the Star Wars surfaces draw on WebGPU,
  // or on the node renderer over WebGL 2, at every level; no classic path)
  it('is a nodes module with no classic path, so it never gets the classic renderer', () => {
    expect(surface.shading).toBe('nodes');
    expect(surface).not.toHaveProperty('classic');
    for (const gpu of [true, false])
      for (const override of [null, 'webgl', 'webgpu'])
        for (const lost of [false, true]) expect(pickBackend({ gpu, shading: surface.shading, override, lost })).not.toBe('webgl');
  });
});
