import { describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EPHEMERAL_ROOMS, IMPERIAL_FILES, IMPERIAL_SCANS, OWN_SLOT_ROOMS, createTourCache, cutOf, fallbackOf, hasOwnSlot, imperialFetches, imperialUrls, isCacheableRoom, shouldPrefetch, warmImperialAssets, warmRoomsFor } from './preloadCache';
import { imperialHull } from '../../lib/three/imperial';
import { lighterUrl } from '../../lib/three/lighter';
import { cutFor } from '../../lib/three/walrus';
import { modelTexCap } from '../../lib/detail';
import { BODIES, bodyFile } from './deckCrew';
import { BODY_OF } from './deckPerson';
import { smallScans } from './rules';

const LEVELS = ['low', 'mid', 'high', 'ultra'];
// the files under public/, with their sizes: read from the disk, or from git where the checkout leaves public/ out
const ROOT = new URL('../../../', import.meta.url);
const TREE = existsSync(new URL('public/models/imperial', ROOT))
  ? null
  : new Map(
      execFileSync('git', ['ls-tree', '-r', '-l', 'HEAD', '--', 'public/models'], { cwd: fileURLToPath(ROOT), encoding: 'utf8', maxBuffer: 256e6 })
        .trim()
        .split('\n')
        .map((line) => {
          const [meta, path] = line.split('\t');
          return [path, Number(meta.trim().split(/\s+/)[3])];
        }),
    );
const sizeOf = (url) => {
  const rel = 'public/' + url.replace(/^\//, '');
  if (TREE) return TREE.get(rel) ?? null;
  const file = new URL(rel, ROOT);
  return existsSync(file) ? statSync(file).size : null;
};
// the file the tour ends on: the cut asked for, or where it is missing, its fallback
const landed = ({ url, fallback }) => (sizeOf(url) != null ? url : fallback);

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

describe('warmImperialAssets: what is fetched', () => {
  it('names every scan and file of the ship', () => {
    expect(IMPERIAL_SCANS).toEqual(['bridge-metal', 'corridor-wear']);
    expect(Object.keys(IMPERIAL_FILES)).toEqual(['star-destroyer', 'tie-advanced', 'tie-fighter', 'vader', 'vader-clips', 'palpatine', 'crew-admiral-piett', 'officer', 'stormtrooper']);
    // (the people's files are the ones their figures name)
    expect('/' + IMPERIAL_FILES.vader).toBe('/' + BODY_OF.vader.model);
    expect(IMPERIAL_FILES['vader-clips']).toBe(BODY_OF.vader.clips);
    expect('/' + IMPERIAL_FILES.officer).toBe(BODIES.officer);
    expect('/' + IMPERIAL_FILES.stormtrooper).toBe(BODIES.trooper);
    expect('/' + IMPERIAL_FILES['crew-admiral-piett']).toBe(BODIES.admiral);
    expect(IMPERIAL_FILES.palpatine).toBe('models/galaxy/crew/palpatine.glb');
  });

  it('cuts each file as the tour’s own loader does, at every level', () => {
    const master = imperialHull('destroyer', 'near', 'ultra').url;
    for (const level of LEVELS) {
      const cap = modelTexCap(level);
      // the hulls: imperialHull, the shared loader's .lo, and loadDestroyer's .far → .lo
      for (const [kind, name] of [['destroyer', 'star-destroyer'], ['tieadvanced', 'tie-advanced'], ['tie', 'tie-fighter']]) {
        const asked = imperialHull(kind, 'near', level).url;
        const fetched = asked.endsWith('.far.glb') ? lighterUrl(master, 512, undefined, '/') : lighterUrl(asked, cap, undefined, '/');
        expect('/' + cutOf(IMPERIAL_FILES[name], level)).toBe(fetched);
      }
      expect('/' + cutOf(IMPERIAL_FILES.officer, level)).toBe(bodyFile('officer', level));
      expect('/' + cutOf(IMPERIAL_FILES.stormtrooper, level)).toBe(bodyFile('trooper', level));
      expect('/' + cutOf(IMPERIAL_FILES['crew-admiral-piett'], level)).toBe(bodyFile('admiral', level));
      expect(cutOf(IMPERIAL_FILES.officer, level)).toBe(cutFor(IMPERIAL_FILES.officer, level));
      // (a crew body falls back to its low cut, ./deckCrew.js's loadFigure)
      const back = fallbackOf(IMPERIAL_FILES.officer, level);
      expect(back === null ? null : '/' + back).toBe(bodyFile('officer', level) === bodyFile('officer', 'low') ? null : bodyFile('officer', 'low'));
      for (const name of ['vader', 'vader-clips', 'palpatine']) {
        expect(cutOf(IMPERIAL_FILES[name], level)).toBe(IMPERIAL_FILES[name]);
        expect(fallbackOf(IMPERIAL_FILES[name], level)).toBeNull();
      }
      // the scans: -sm where ./rules' smallScans says so for the level's cap
      const scans = imperialUrls({ level }).filter((url) => url.endsWith('.webp'));
      expect(scans.every((url) => url.endsWith('-sm.webp') === smallScans({ cap }))).toBe(true);
    }
  });

  it('lands every fetch on a file under public/, and never a master on Low or a saver connection', () => {
    const mb = {};
    for (const level of LEVELS) {
      for (const small of [false, true]) {
        const fetches = imperialFetches({ level, small });
        for (const f of fetches) expect(landed(f), `${level}${small ? ' small' : ''}: ${f.url}`).toBeTruthy();
        const bytes = fetches.reduce((sum, f) => sum + sizeOf(landed(f)), 0);
        mb[level + (small ? '-small' : '')] = bytes / 1e6;
      }
    }
    for (const opts of [{ level: 'low' }, { level: 'mid' }, { level: 'ultra', small: true }]) {
      const urls = imperialFetches(opts).map(landed);
      expect(urls.filter((url) => /models\/imperial\/[a-z-]+\.glb$/.test(url))).toEqual([]);
      expect(urls.filter((url) => url.includes('/interior/') && !url.endsWith('-sm.webp'))).toEqual([]);
    }
    // (what the header says, read off the tree on 19 Dec: 14.0 MB on Low, 14.4 on Mid, 38.7 on High, 39.3 on Ultra)
    expect(mb.low).toBeLessThan(15);
    expect(mb.mid).toBeLessThan(15);
    expect(mb['ultra-small']).toBeLessThan(15);
    expect(mb.high).toBeLessThan(40);
    expect(mb.ultra).toBeLessThan(41);
  });

  it('lands the officer and the trooper on their .lod1 at High and Ultra, as the tour does', () => {
    for (const level of ['high', 'ultra']) {
      const fetches = imperialFetches({ level });
      const officer = fetches.find((f) => f.url.includes('/crew/officer'));
      expect(landed(officer)).toBe('/models/galaxy/bf2017/crew/officer.lod1.glb');
      expect(landed(fetches.find((f) => f.url.includes('/crew/stormtrooper')))).toBe('/models/galaxy/bf2017/crew/stormtrooper.lod1.glb');
    }
    const saver = imperialUrls({ base: '/site/', small: true, level: 'ultra' });
    expect(saver).toContain('/site/models/imperial/interior/corridor-wear-sm.webp');
    expect(saver).toContain('/site/models/galaxy/crew/palpatine.glb');
    expect(saver).toContain('/site/models/seven-forms/vader.anim');
    expect(saver).toContain('/site/models/gen3d/crew-admiral-piett.lo.glb');
    expect(saver.every((url) => url.startsWith('/site/models/'))).toBe(true);
    expect(imperialUrls({ cut: (path) => path + '?v' })[2]).toBe('/models/imperial/star-destroyer.glb?v');
  });
});

describe('shouldPrefetch: when the fetch may start', () => {
  const desk = { phone: false, deviceGate: true, kind: 'destroyer' };
  it('starts on a desktop past the gate while the Destroyer is flown, or near with her prompt', () => {
    expect(shouldPrefetch(desk)).toBe(true);
    expect(shouldPrefetch({ ...desk, kind: 'falcon', nearDestroyer: true })).toBe(true);
  });
  it('never on a phone, before the gate, unprompted, or by default', () => {
    expect(shouldPrefetch({ ...desk, phone: true })).toBe(false);
    expect(shouldPrefetch({ ...desk, phone: true, asked: true })).toBe(false);
    expect(shouldPrefetch({ ...desk, deviceGate: false })).toBe(false);
    expect(shouldPrefetch({ ...desk, kind: 'falcon' })).toBe(false);
    expect(shouldPrefetch({ ...desk, kind: null, nearDestroyer: false, asked: true })).toBe(false);
    expect(shouldPrefetch()).toBe(false);
  });
  it('asks first on a limited budget or a saver connection', () => {
    expect(shouldPrefetch({ ...desk, limitedBudget: true })).toBe(false);
    expect(shouldPrefetch({ ...desk, saveData: true })).toBe(false);
    expect(shouldPrefetch({ ...desk, limitedBudget: true, asked: true })).toBe(true);
    expect(shouldPrefetch({ ...desk, saveData: true, asked: true })).toBe(true);
  });
});

describe('warmImperialAssets', () => {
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

  it('fetches at low priority, and cancel() stops the file in flight', async () => {
    let signal;
    const fetchFn = vi.fn((url, opts) => {
      signal = opts.signal;
      expect(opts.priority).toBe('low');
      return new Promise((resolve, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    });
    const seen = new Set();
    const run = warmImperialAssets({ fetchFn, idleFn: now, seen, urls: ['/a/big.glb', '/a/next.glb'] });
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    run.cancel();
    expect(signal.aborted).toBe(true);
    expect(await run.done).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(seen.size).toBe(0);
  });

  it('takes the low cut where the cut asked for is missing, as the crew does', async () => {
    const seen = new Set();
    const fetchFn = vi.fn(async (url) => (sizeOf(url) != null ? { ok: true, arrayBuffer: async () => new ArrayBuffer(1) } : { ok: false }));
    const got = await warmImperialAssets({ level: 'high', fetchFn, idleFn: now, seen }).done;
    expect(got).toContain('/models/galaxy/bf2017/crew/officer.lod1.glb');
    expect(got).not.toContain('/models/galaxy/bf2017/crew/officer.glb');
    expect(got.length).toBe(IMPERIAL_SCANS.length + Object.keys(IMPERIAL_FILES).length);
    // (a body landed on its fallback is not asked for again)
    expect(warmImperialAssets({ level: 'high', fetchFn, idleFn: now, seen }).urls).toEqual([]);
  });

  it('never warm-caches the ephemeral sortie or battery views, and keeps the exterior', () => {
    expect([...EPHEMERAL_ROOMS].sort()).toEqual(['battery', 'sortie']);
    expect(isCacheableRoom('sortie')).toBe(false);
    expect(isCacheableRoom('battery')).toBe(false);
    expect(isCacheableRoom('exterior')).toBe(true);
    expect(isCacheableRoom('bridge')).toBe(true);
    expect(isCacheableRoom('hangar')).toBe(true);
    const cache = createTourCache({ maxWarmRooms: 4 });
    cache.rememberRoom('sortie', { id: 'sortie' });
    cache.rememberRoom('battery', { id: 'battery' });
    cache.rememberRoom('bridge', { id: 'bridge' });
    cache.rememberRoom('exterior', { id: 'exterior' });
    expect(cache.getRoom('sortie')).toBeNull();
    expect(cache.getRoom('battery')).toBeNull();
    expect(cache.getRoom('bridge')).toEqual({ id: 'bridge' });
    expect(cache.getRoom('exterior')).toEqual({ id: 'exterior' });
  });

  it('gives the exterior a slot of its own: counted in no cap, and never evicted for a room walked', () => {
    expect([...OWN_SLOT_ROOMS]).toEqual(['exterior']);
    expect(hasOwnSlot('exterior')).toBe(true);
    expect(hasOwnSlot('bridge')).toBe(false);
    const cache = createTourCache({ maxWarmRooms: 4 });
    // (the bridge walked, the rooms a door or two away built round it, and then out to see her: O)
    for (const id of ['bridge', 'corridor', 'training', 'lift']) {
      cache.rememberRoom(id, { id });
      expect(cache.evictFor(id)).toEqual([]);
    }
    cache.rememberRoom('exterior', { id: 'exterior' });
    cache.getRoom('exterior');
    expect(cache.evictFor('exterior')).toEqual([]);
    expect(cache.stats()).toMatchObject({ rooms: ['bridge', 'corridor', 'training', 'lift'], own: ['exterior'], maxWarmRooms: 4 });
    // back aboard, and on: the walked rooms take the cap among themselves, the exterior stays whatever is evicted
    cache.getRoom('bridge');
    cache.rememberRoom('holocomm', { id: 'holocomm' });
    const out = cache.evictFor('holocomm', ['bridge']);
    expect(out.map(([id]) => id)).toEqual(['corridor']);
    expect(cache.getRoom('exterior')).toEqual({ id: 'exterior' });
    // (and a cap of one evicts every other walked room, never her)
    const tight = createTourCache({ maxWarmRooms: 1 });
    for (const id of ['exterior', 'bridge', 'corridor', 'hangar']) tight.rememberRoom(id, { id });
    expect(tight.evictFor('hangar').map(([id]) => id)).toEqual(['bridge', 'corridor']);
    expect(tight.stats()).toMatchObject({ rooms: ['hangar'], own: ['exterior'] });
    // (forgotten by name, as the tour's dispose does, it goes)
    expect(tight.forgetRoom('exterior')).toEqual({ id: 'exterior' });
    expect(tight.stats().own).toEqual([]);
  });

  it('does nothing where there is no fetch', async () => {
    const out = warmImperialAssets({ idleFn: now, seen: new Set() });
    if (typeof window === 'undefined') {
      expect(out.urls).toEqual([]);
      expect(await out.done).toEqual([]);
    }
  });
});
