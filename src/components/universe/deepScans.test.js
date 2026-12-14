import * as T from 'three';
import { describe, expect, it, vi } from 'vitest';
import { reservedIn } from './__fixtures__/glsl';
import { DEEP_SCANS, createDeepScans } from './deepScans';
import { WORLD_FRAG } from './deepspaceShaders';
import { WONDERS } from './deep';

const camera = new T.Vector3();
const finish = () => new Promise(resolve => setTimeout(resolve, 0));
const texture = (width = 4096) => {
  const t = new T.Texture({ width, height: width / 2 });
  vi.spyOn(t, 'dispose');
  return t;
};
const scans = (load, cap = 8192, signals = {}) => Object.assign(createDeepScans({
  tier: 'high', renderer: { capabilities: { maxTextureSize: cap, getMaxAnisotropy: () => 2 } },
  signals: { detail: 'ultra', memory: 8, ...signals }, load,
}), { load });
const add = (pool, id, at = [0, 0, 0]) => {
  const material = new T.ShaderMaterial({ uniforms: { uRadius: { value: 1 } } });
  pool.add(id, material, at);
  return material;
};

describe('Astra scans on the authored deep worlds', () => {
  it('covers each giant, orbiting world and rogue with a native scan', () => {
    const ids = WONDERS.flatMap(w => ['gas-giant', 'ice-giant', 'rogue'].includes(w.kind)
      ? [w.id] : (w.planets ?? []).map((_, i) => w.id + '-' + (i + 1)));
    expect(Object.keys(DEEP_SCANS).sort()).toEqual(ids.sort());
    expect(reservedIn(WORLD_FRAG)).toEqual([]);
  });

  it('follows the body as it moves, evicts its maps and streams a single layer at a time', async () => {
    const ice = texture(), veil = texture(), gas = texture();
    const load = vi.fn().mockResolvedValueOnce(ice).mockResolvedValueOnce(veil).mockResolvedValueOnce(gas);
    const pool = scans(load);
    const at = [20, 0, 0];
    const a = add(pool, 'glacia', at), b = add(pool, 'aurelia', [30, 0, 0]);
    pool.update(camera, .1);
    expect(load).not.toHaveBeenCalled();
    at[0] = 3;
    pool.update(camera, .1);
    await finish();
    expect(load.mock.calls).toEqual([['/astra/explorer/assets/neptune.webp']]);
    expect(a.uniforms.uScan.value).toBe(ice);
    expect(ice.wrapS).toBe(T.RepeatWrapping);
    expect(ice.anisotropy).toBe(2);
    pool.update(camera, .1);
    await finish();
    expect(load.mock.calls[1][0]).toBe('/astra/explorer/assets/uranus.webp');
    expect(a.uniforms.uHazeScan.value).toBe(veil);
    expect(a.uniforms.uScanMix.value.x).toBeGreaterThan(0);
    expect(a.uniforms.uScanMix.value.x).toBeLessThan(1);
    at[0] = 13;
    pool.update(camera, .1);
    expect(ice.dispose).not.toHaveBeenCalled();
    pool.update(new T.Vector3(30, 0, 0), .1);
    await finish();
    expect(ice.dispose).toHaveBeenCalledOnce();
    expect(veil.dispose).toHaveBeenCalledOnce();
    expect(a.uniforms.uScan.value).toBeNull();
    expect(a.uniforms.uScanMix.value.toArray()).toEqual([0, 0]);
    expect(b.uniforms.uScan.value).toBe(gas);
    pool.dispose();
    expect(gas.dispose).toHaveBeenCalledOnce();
  });

  it('gives a lighter device a smaller level of the same scan, and a data saver none', async () => {
    const cases = [
      [scans(vi.fn().mockResolvedValue(texture(2048)), 2048), 'jupiter-md', 2048],
      [scans(vi.fn().mockResolvedValue(texture(2048)), 4096, { detail: 'mid' }), 'jupiter-md', 2048],
      [scans(vi.fn().mockResolvedValue(texture(2048)), 8192, { memory: 2 }), 'jupiter-md', 2048],
      [scans(vi.fn().mockResolvedValue(texture(1024)), 8192, { detail: 'low' }), 'jupiter-sm', 1024],
      [scans(vi.fn().mockResolvedValue(texture(1024)), 1024), 'jupiter-sm', 1024],
    ];
    for (const [pool, file, width] of cases) {
      const m = add(pool, 'aurelia');
      expect(m.defines.ASTRA_SCAN).toBe(1);
      pool.update(camera, .1);
      await finish();
      expect(pool.load.mock.calls).toEqual([['/textures/universe/scans/' + file + '.webp']]);
      expect(m.uniforms.uScan.value.image.width).toBe(width);
      pool.dispose();
    }
    const low = createDeepScans({ tier: 'low', renderer: { capabilities: { maxTextureSize: 8192, getMaxAnisotropy: () => 2 } }, signals: { detail: 'ultra', memory: 8 }, load: vi.fn().mockResolvedValue(texture(1024)) });
    const mars = add(low, 'ember-1');
    low.update(camera, .1);
    await finish();
    expect(mars.uniforms.uScan.value.image.width).toBe(1024);
    low.dispose();

    const load = vi.fn();
    for (const pool of [scans(load, 8192, { saveData: true }), scans(load, 512)]) {
      const m = add(pool, 'aurelia');
      expect(m.defines.ASTRA_SCAN).toBeUndefined();
      pool.update(camera, .1);
      pool.dispose();
    }
    expect(load).not.toHaveBeenCalled();
  });

  it.each([[4096, 8, 'mercury'], [8192, 4, 'mercury'], [8192, 8, 'mars']])('respects a %i texture limit with %i GiB memory', async (cap, memory, source) => {
    const load = vi.fn().mockResolvedValue(texture(source === 'mars' ? 8192 : 4096));
    const pool = scans(load, cap, { memory });
    const m = add(pool, 'ember-1');
    pool.update(camera, .1);
    await finish();
    expect(load).toHaveBeenCalledWith('/textures/universe/scan-' + source + '.webp');
    expect(m.uniforms.uScan.value).toBeTruthy();
    pool.dispose();
  });

  it('reads the Wanderer’s scan from the measured Moon, not Astra’s file', async () => {
    const load = vi.fn().mockResolvedValue(texture());
    const pool = scans(load);
    const m = add(pool, 'wanderer');
    pool.update(camera, .1);
    await finish();
    expect(load.mock.calls).toEqual([['/textures/universe/scan-moon.webp']]);
    expect(m.uniforms.uScan.value).toBeTruthy();
    pool.dispose();
  });

  it('never installs an old fetch after a jump or disposal, or retries a failed request every frame', async () => {
    let resolve;
    const late = texture();
    const load = vi.fn().mockImplementationOnce(() => new Promise(done => { resolve = done; })).mockRejectedValueOnce(new Error('offline'));
    const pool = scans(load);
    const a = add(pool, 'aurelia'), b = add(pool, 'ember-2', [50, 0, 0]);
    pool.update(camera, .1);
    const here = new T.Vector3(50, 0, 0);
    pool.update(here, .1);
    expect(load).toHaveBeenCalledTimes(1);
    resolve(late);
    await finish();
    expect(late.dispose).toHaveBeenCalledOnce();
    expect(a.uniforms.uScan.value).toBeNull();
    pool.update(here, .1);
    await finish();
    pool.update(here, .1);
    expect(load).toHaveBeenCalledTimes(2);
    expect(b.uniforms.uScanMix.value.x).toBe(0);
    const last = texture();
    load.mockResolvedValueOnce(last);
    pool.update(camera, .1);
    pool.dispose();
    await finish();
    expect(last.dispose).toHaveBeenCalledOnce();
  });
});
