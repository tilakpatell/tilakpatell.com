import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { flightMaps, loadFirst } from './maps';
import { PACK } from './pack';
import { WORLD_MB } from '../worlds/worlds';

const desktop = { tier: 'high', detail: 'ultra', memory: 8 };
const asset = url => fileURLToPath(new URL('../../../public' + url, import.meta.url));

describe('Earth flight imagery', () => {
  it('uses native day, night and sky plates at Ultra and keeps their downloads in the pack and budget', async () => {
    const maps = flightMaps(desktop, 8192);
    let bytes = statSync(asset('/models/sketchfab/earth-plane.glb')).size;
    for (const [name, [url]] of Object.entries(maps)) {
      const { width, height } = await sharp(asset(url)).metadata();
      expect(width, name).toBe(['day', 'night', 'sky'].includes(name) ? 8192 : 4096);
      expect(height).toBe(width / 2);
      bytes += statSync(asset(url)).size;
    }
    expect(PACK.urls).toEqual(expect.arrayContaining(maps.sky));
    expect(Math.ceil(bytes / 1e6)).toBe(WORLD_MB['/earth']);
    expect(flightMaps({ ...desktop, memory: null }, 8192)).toEqual(maps);
  });

  it('uses 4K across the globe on a 4K GPU, and keeps the 8K daytime map on High when it fits', () => {
    const maps = flightMaps(desktop, 4096);
    expect(maps.day).toEqual(['/textures/earth/day-sm.webp']);
    expect(maps.night).toEqual(['/textures/earth/night-sm.webp']);
    expect(maps.sky[0]).toBe('/textures/universe/sky.webp');
    for (const name of ['clouds', 'water', 'relief']) expect(maps[name][0]).toBe('/textures/earth/' + name + '.webp');
    const high = flightMaps({ ...desktop, detail: 'high' }, 8192);
    expect(high).toEqual({ ...maps, day: ['/textures/earth/day.webp', ...maps.day] });
  });

  it('uses only the lighter files for restricted devices or a small view', () => {
    const small = flightMaps(desktop, 8192, true);
    for (const files of Object.values(small)) expect(files).toEqual([expect.stringMatching(/-sm\.webp$/)]);
    for (const cap of [{ phone: true }, { memory: 4 }, { saveData: true }, { tier: 'mid' }])
      expect(flightMaps({ ...desktop, ...cap }, 8192)).toEqual(small);
    expect(flightMaps(desktop, 2048)).toEqual(small);
  });

  it('falls back one size at a time and stops when the scene has gone', async () => {
    const { sky } = flightMaps(desktop, 8192);
    const load = vi.fn().mockRejectedValueOnce(new Error('missing')).mockResolvedValue('loaded');
    expect(await loadFirst(sky, load, () => true)).toBe('loaded');
    expect(load.mock.calls.flat()).toEqual(['/textures/universe/sky-hq.webp', '/textures/universe/sky.webp']);
    const fail = vi.fn().mockRejectedValue(new Error('gone'));
    expect(await loadFirst(sky, fail, () => !fail.mock.calls.length)).toBeNull();
    expect(fail).toHaveBeenCalledOnce();
  });
});
