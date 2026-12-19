import { describe, expect, it, vi } from 'vitest';
import { IMPERIAL_FILES, IMPERIAL_SCANS, createTourCache, cutOf, imperialUrls, warmImperialAssets, warmRoomsFor } from './preloadCache';

const now = (fn) => fn();

describe('createTourCache: the scans', () => {
  it('loads a scan once a session however many rooms ask for it', async () => {
    const cache = createTourCache();
    const loader = vi.fn(async (name) => ({ name, dispose: vi.fn() }));
    const [a, b, c] = await Promise.all([cache.getTexture('bridge-metal', loader), cache.getTexture('bridge-metal', loader), cache.getTexture('corridor-wear', loader)]);
    expect(a).toBe(b);
    expect(c.name).toBe('corridor-wear');
    expect(loader).toHaveBeenCalledTimes(2);
    expect(cache.stats()).toMatchObject({ textures: 2, holds: 3 });
  });

  it('keeps a scan let go by every room, until the session ends', async () => {
    const cache = createTourCache();
    const loader = vi.fn(async (name) => ({ name, dispose: vi.fn() }));
    const map = await cache.getTexture('bridge-metal', loader);
    cache.releaseTexture('bridge-metal');
    cache.releaseTexture('bridge-metal');
    expect(cache.stats()).toMatchObject({ textures: 1, holds: 0 });
    expect(await cache.getTexture('bridge-metal', loader)).toBe(map);
    expect(loader).toHaveBeenCalledTimes(1);
    cache.dispose();
    expect(map.dispose).toHaveBeenCalledTimes(1);
    expect(cache.stats().textures).toBe(0);
  });

  it('forgets a scan that would not load, and tries it again', async () => {
    const cache = createTourCache();
    const loader = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ dispose() {} });
    await expect(cache.getTexture('corridor-wear', loader)).rejects.toThrow('offline');
    expect(cache.stats().textures).toBe(0);
    await expect(cache.getTexture('corridor-wear', loader)).resolves.toBeTruthy();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('lets go of a scan still on its way when the session ends', async () => {
    const cache = createTourCache();
    let land;
    const map = { dispose: vi.fn() };
    const pending = cache.getTexture('bridge-metal', () => new Promise((resolve) => (land = resolve)));
    await Promise.resolve();
    cache.dispose();
    land(map);
    await pending;
    await Promise.resolve();
    expect(map.dispose).toHaveBeenCalledTimes(1);
  });
});

describe('createTourCache: the warm rooms', () => {
  it('keeps four rooms warm on High and Ultra, two on Low and Mid', () => {
    expect(warmRoomsFor('ultra')).toBe(4);
    expect(warmRoomsFor('high')).toBe(4);
    expect(warmRoomsFor('mid')).toBe(2);
    expect(warmRoomsFor('low')).toBe(2);
    expect(warmRoomsFor(undefined)).toBe(2);
  });

  it('walks bridge, corridor, lift and hangar with every one still built', () => {
    const cache = createTourCache({ maxWarmRooms: warmRoomsFor('high') });
    for (const id of ['bridge', 'corridor', 'lift', 'hangar']) {
      cache.rememberRoom(id, { id });
      expect(cache.evictFor(id)).toEqual([]);
    }
    expect(cache.getRoom('bridge')).toEqual({ id: 'bridge' });
    expect(cache.stats().rooms).toEqual(['corridor', 'lift', 'hangar', 'bridge']);
  });

  it('frees the room walked longest ago, never the one walked or those kept', () => {
    const cache = createTourCache({ maxWarmRooms: 2 });
    cache.rememberRoom('bridge', { id: 'bridge' });
    cache.rememberRoom('corridor', { id: 'corridor' });
    cache.rememberRoom('lift', { id: 'lift' });
    cache.rememberRoom('hangar', { id: 'hangar' });
    const out = cache.evictFor('hangar', ['bridge']);
    expect(out.map(([id]) => id)).toEqual(['corridor', 'lift']);
    expect(cache.stats().rooms).toEqual(['bridge', 'hangar']);
    expect(cache.getRoom('corridor')).toBeNull();
  });

  it('keeps more than the cap when everything left is walked or kept', () => {
    const cache = createTourCache({ maxWarmRooms: 1 });
    cache.rememberRoom('bridge', {});
    cache.rememberRoom('hangar', {});
    expect(cache.evictFor('hangar', ['bridge'])).toEqual([]);
    expect(cache.forgetRoom('bridge')).toEqual({});
    expect(cache.forgetRoom('bridge')).toBeNull();
    expect(cache.stats().rooms).toEqual(['hangar']);
  });
});

describe('warmImperialAssets', () => {
  it('names every scan and file of the ship, at the cut the tour takes', () => {
    expect(IMPERIAL_SCANS).toEqual(['bridge-metal', 'corridor-wear']);
    expect(Object.keys(IMPERIAL_FILES)).toEqual(['star-destroyer', 'tie-advanced', 'tie-fighter', 'vader', 'palpatine', 'crew-admiral-piett', 'officer', 'stormtrooper']);
    const full = imperialUrls({ base: '/', level: 'high' });
    expect(full).toContain('/models/imperial/interior/bridge-metal.webp');
    expect(full).toContain('/models/imperial/star-destroyer.glb');
    expect(full).toContain('/models/galaxy/bf2017/crew/officer.glb');
    expect(full).toContain('/models/gen3d/crew-admiral-piett.hq.glb');
    const saver = imperialUrls({ base: '/site/', small: true, level: 'ultra' });
    expect(saver).toContain('/site/models/imperial/interior/corridor-wear-sm.webp');
    expect(saver).toContain('/site/models/galaxy/bf2017/crew/palpatine.lod1.glb');
    expect(saver).toContain('/site/models/gen3d/crew-admiral-piett.lo.glb');
    expect(saver.every((url) => url.startsWith('/site/models/'))).toBe(true);
  });

  it('cuts a body as the crew loads it at each level', () => {
    const officer = 'models/galaxy/bf2017/crew/officer.glb';
    const piett = 'models/gen3d/crew-admiral-piett.glb';
    expect(['low', 'mid', 'high', 'ultra'].map((level) => cutOf(officer, level))).toEqual([
      'models/galaxy/bf2017/crew/officer.lod1.glb',
      'models/galaxy/bf2017/crew/officer.lod1.glb',
      officer,
      'models/galaxy/bf2017/crew/officer.ultra.glb',
    ]);
    expect(['low', 'mid', 'high', 'ultra'].map((level) => cutOf(piett, level).replace('models/gen3d/crew-admiral-', ''))).toEqual(['piett.lo.glb', 'piett.glb', 'piett.hq.glb', 'piett.ultra.glb']);
    expect(cutOf('models/imperial/star-destroyer.glb', 'low')).toBe('models/imperial/star-destroyer.glb');
    expect(imperialUrls({ cut: (path) => path + '?v' })[2]).toBe('/models/imperial/star-destroyer.glb?v');
  });

  it('fetches each file once, one an idle moment, and never again', async () => {
    const seen = new Set();
    const fetchFn = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
    const idleFn = vi.fn(now);
    const first = warmImperialAssets({ fetchFn, idleFn, seen });
    const got = await first.done;
    expect(got.length).toBe(IMPERIAL_SCANS.length + Object.keys(IMPERIAL_FILES).length);
    expect(fetchFn).toHaveBeenCalledTimes(got.length);
    expect(idleFn).toHaveBeenCalledTimes(got.length);
    const again = warmImperialAssets({ fetchFn, idleFn, seen });
    expect(again.urls).toEqual([]);
    expect(await again.done).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(got.length);
  });

  it('leaves a file that will not come for its room, and stops when told', async () => {
    const seen = new Set();
    const fetchFn = vi.fn(async (url) => (url.endsWith('bridge-metal.webp') ? { ok: false } : Promise.reject(new Error('offline'))));
    expect(await warmImperialAssets({ fetchFn, idleFn: now, seen, urls: ['/a/bridge-metal.webp', '/a/x.glb'] }).done).toEqual([]);
    expect(seen.size).toBe(0);
    let wake;
    const later = warmImperialAssets({ fetchFn, idleFn: (fn) => (wake = fn), seen, urls: ['/a/y.glb'] });
    later.cancel();
    wake();
    expect(await later.done).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('does nothing where there is no fetch', async () => {
    const out = warmImperialAssets({ idleFn: now, seen: new Set() });
    if (typeof window === 'undefined') {
      expect(out.urls).toEqual([]);
      expect(await out.done).toEqual([]);
    }
  });
});
