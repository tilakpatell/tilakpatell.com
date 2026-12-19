// What a Star Destroyer tour fetches once and keeps for as long as it lasts: the
// interior's scans (bridge-metal, corridor-wear…) loaded and handed to the GPU
// once a session rather than once a room, the last few rooms walked kept built
// so a walk back is instant, and the ship's files fetched ahead, while the
// page is idle, before a room asks for them. Wave 1 of the seamless walk: the
// tour (./tour.js) takes it up in a later change. Pure: the loader, the fetch
// and the idle hook are passed in (tested, preloadCache.test.js).
//
//   warmRoomsFor(detail) → 4 on 'high' and 'ultra', 2 on 'low' and 'mid'
//   createTourCache({ maxWarmRooms = 4 }) → cache
//     cache.getTexture(name, loader) → Promise<texture>   loader(name) runs once a name a session;
//       each call holds the texture once more (a loader that fails is forgotten, and tried again)
//     cache.releaseTexture(name)   one hold let go; the texture stays, owned by the session
//     cache.rememberRoom(id, room); cache.getRoom(id) → room | null   (a room got is the newest)
//     cache.forgetRoom(id) → room | null   taken out, not disposed
//     cache.evictFor(activeId, keepIds = []) → [[id, room]]   the oldest rooms past maxWarmRooms,
//       taken out for the caller to dispose; the room walked and those kept are never among them, nor a
//       room of OWN_SLOT_ROOMS: the hull seen from outside has a slot of its own, counted in no cap, so
//       going out (O) and back aboard neither builds her again nor pushes a walked room out
//     cache.stats() → { textures, holds, rooms: [ids, oldest first], own: [ids in a slot of their own], maxWarmRooms }
//     cache.dispose()   every texture's dispose(), the rooms forgotten (the caller disposes rooms)
//   EPHEMERAL_ROOMS, isCacheableRoom(id): the views never kept (a sortie, a battery: one-shot fight or dock state)
//   OWN_SLOT_ROOMS, hasOwnSlot(id): the views kept beside the walked rooms, outside their cap (the exterior)
//   IMPERIAL_SCANS, IMPERIAL_FILES: what the prefetch takes
//   cutOf(path, level) → path   the file the tour's own loader ends up fetching for `path` at a level
//     (held here so the prefetch costs no three.js; preloadCache.test.js holds it to the loaders):
//       models/imperial/*: lib/three/imperial's imperialHull, then lib/three/lighter's .lo on Mid and
//         Low (the shared loader's modelTexCap ≤ 1,024); the Destroyer on Low asks for her .far, which
//         lib/three/destroyer's loadDestroyer fetches as the .lo, so .lo on Low and Mid, the master above
//       models/galaxy/bf2017/*: lib/three/walrus's cutFor (.lod1 on Low and Mid, .ultra on Ultra)
//       models/gen3d/*: ./deckCrew's bodyFile (.lo, plain, .hq, .ultra)
//       anything else (Vader's body and clips, the Emperor): one file at every level
//   fallbackOf(path, level) → path | null   what the tour takes when that cut is missing: a crew body
//     falls back to its low cut (./deckCrew's loadFigure); the officer and the trooper have no plain
//     or .ultra file at all, so on High and Ultra the prefetch, like the tour, lands on the .lod1
//   imperialFetches({ base, small, level, cut }) → [{ url, fallback }]   each as the tour fetches it;
//     `small` (lib/device's saveData, or ./rules' smallScans): the scans' -sm and the bodies' low cut;
//     the scans are -sm on Low and Mid anyway (smallScans: a modelTexCap of 1,024 or less)
//   imperialUrls(opts) → [url]   the first choice of each
//   shouldPrefetch({ phone, deviceGate, kind, nearDestroyer, limitedBudget, saveData, asked }) → bool
//     never on a phone, never before the device gate is passed, only while the Destroyer is the ship
//     flown or she is near with her dock prompt showing, and on a limited budget or a saver connection
//     only once the visitor has asked: 14 MB on Low and Mid (and on a saver connection), 39 MB on
//     High and Ultra (read off public/ by the test), against the 6 MB one world is budgeted
//   warmImperialAssets({ base, small, level, cut, idleFn, fetchFn, seen, urls }) → { urls, done, cancel }
//     one file an idle moment, fetched at low priority with an AbortSignal (cancel() stops the one in
//     flight); a URL in `seen` (completed: kept across tours) is not fetched again; a no-op where there
//     is no window or fetch. The caller asks shouldPrefetch first.
//
// What one kept room holds (an estimate from the numbers the rooms are built with; wave 2 measures it
// in a browser before the cache is wired, and a kept room is taken out of the scene so it draws and
// steps nothing: no render, no shadow pass, no mixer update, no reflector pass):
//   - its key light's shadow map, lib/device's BUDGETS.shadowMap squared held to 2,048 (./deckLight.js's
//     SHADOW_MAX), at 4 to 8 bytes a texel (depth, and a packed colour where three keeps one): Low 512²
//     1–2 MB, Mid 1,024² 4–8 MB, High and Ultra 2,048² 16–32 MB;
//   - a mirror floor's target (./reflectorGuard.js's REFLECT_SIZE): the bridge's 640 × 384 about 2 MB with
//     its depth and mips, the passage's 768 × 448 and the hangar's 768 × 432 about 3 MB each;
//   - its figures: skinned clones share their files' geometry and maps (lib/three/gltfCache), so each
//     adds its bones and a mixer, well under 1 MB a figure, a few MB for a room's watch;
//   - its own geometry and canvases (the kit's instanced meshes, the screens' canvas maps): 5–20 MB.
//   So about 10–30 MB a kept room on Low and Mid, 30–65 MB on High and 80–160 MB on Ultra: four kept on
//   Ultra may hold over half a gigabyte, which is why the cap is the device's (warmRoomsFor).

export const warmRoomsFor = (detail) => (detail === 'high' || detail === 'ultra' ? 4 : 2);

// Ephemeral station views hold one-shot combat or dock state and must never stay warm-cached.
export const EPHEMERAL_ROOMS = Object.freeze(new Set(['sortie', 'battery']));
export const isCacheableRoom = (id) => !EPHEMERAL_ROOMS.has(id);
// The hull from outside (her model, its sky's PMREM, its own compositor) is kept in a slot of its own:
// built once a tour, it neither counts toward the walked rooms' cap nor is ever evicted for one.
export const OWN_SLOT_ROOMS = Object.freeze(new Set(['exterior']));
export const hasOwnSlot = (id) => OWN_SLOT_ROOMS.has(id);

export function createTourCache({ maxWarmRooms = 4 } = {}) {
  const textures = new Map(); // name → { promise, value, holds }
  const rooms = new Map(); // id → room, the oldest walked first
  const cap = Math.max(1, Math.floor(maxWarmRooms) || 1);

  function getTexture(name, loader) {
    let entry = textures.get(name);
    if (!entry) {
      entry = { promise: null, value: null, holds: 0 };
      const made = entry;
      made.promise = Promise.resolve()
        .then(() => loader(name))
        .then(
          (value) => {
            made.value = value;
            return value;
          },
          (err) => {
            if (textures.get(name) === made) textures.delete(name);
            throw err;
          },
        );
      textures.set(name, made);
    }
    entry.holds += 1;
    return entry.promise;
  }

  function releaseTexture(name) {
    const entry = textures.get(name);
    if (entry && entry.holds > 0) entry.holds -= 1;
  }

  function rememberRoom(id, room) {
    if (!isCacheableRoom(id)) return;
    rooms.delete(id);
    rooms.set(id, room);
  }

  function getRoom(id) {
    if (!rooms.has(id)) return null;
    const room = rooms.get(id);
    rooms.delete(id);
    rooms.set(id, room);
    return room;
  }

  function forgetRoom(id) {
    if (!rooms.has(id)) return null;
    const room = rooms.get(id);
    rooms.delete(id);
    return room;
  }

  function evictFor(activeId, keepIds = []) {
    const keep = new Set([activeId, ...keepIds]);
    const out = [];
    let counted = 0;
    for (const id of rooms.keys()) if (!hasOwnSlot(id)) counted += 1;
    for (const [id, room] of rooms) {
      if (counted - out.length <= cap) break;
      if (!keep.has(id) && !hasOwnSlot(id)) out.push([id, room]);
    }
    for (const [id] of out) rooms.delete(id);
    return out;
  }

  function stats() {
    let holds = 0;
    for (const entry of textures.values()) holds += entry.holds;
    const ids = [...rooms.keys()];
    return { textures: textures.size, holds, rooms: ids.filter((id) => !hasOwnSlot(id)), own: ids.filter(hasOwnSlot), maxWarmRooms: cap };
  }

  function dispose() {
    for (const entry of textures.values()) {
      if (entry.value) entry.value.dispose?.();
      // (one still on its way is let go as it lands)
      else entry.promise.then((value) => value?.dispose?.(), () => {});
    }
    textures.clear();
    rooms.clear();
  }

  return { getTexture, releaseTexture, rememberRoom, getRoom, forgetRoom, evictFor, stats, dispose };
}

// the interior's scans (./tour.js's rooms) and the ship's files, as the tour's rooms and people take them
export const IMPERIAL_SCANS = Object.freeze(['bridge-metal', 'corridor-wear']);
export const IMPERIAL_FILES = Object.freeze({
  'star-destroyer': 'models/imperial/star-destroyer.glb',
  'tie-advanced': 'models/imperial/tie-advanced.glb',
  'tie-fighter': 'models/imperial/tie-fighter.glb',
  // (./deckPerson.js's BODY_OF: Vader's body and the clips his stand plays)
  vader: 'models/seven-forms/vader.glb',
  'vader-clips': 'models/seven-forms/vader.anim',
  // (the Emperor's figure, one file at every level)
  palpatine: 'models/galaxy/crew/palpatine.glb',
  // (./deckCrew.js's BODIES)
  'crew-admiral-piett': 'models/gen3d/crew-admiral-piett.glb',
  officer: 'models/galaxy/bf2017/crew/officer.glb',
  stormtrooper: 'models/galaxy/bf2017/crew/stormtrooper.glb',
});
const LIGHT = (level) => level === 'low' || level === 'mid';
const GEN3D = Object.freeze({ ultra: '.ultra', high: '.hq', mid: '', low: '.lo' });
export function cutOf(path, level = 'high') {
  if (path.includes('/gen3d/')) return path.replace(/\.glb$/, `${GEN3D[level] ?? GEN3D.high}.glb`);
  if (path.includes('/bf2017/')) return LIGHT(level) ? path.replace(/\.glb$/, '.lod1.glb') : level === 'ultra' ? path.replace(/\.glb$/, '.ultra.glb') : path;
  if (/(^|\/)models\/imperial\/[^/]+\.glb$/.test(path)) return LIGHT(level) ? path.replace(/\.glb$/, '.lo.glb') : path;
  return path;
}
export function fallbackOf(path, level = 'high') {
  if (!path.includes('/bf2017/') && !path.includes('/gen3d/')) return null;
  const low = cutOf(path, 'low');
  return low === cutOf(path, level) ? null : low;
}

const joined = (base, path) => (base.endsWith('/') ? base : base + '/') + path.replace(/^\//, '');

export function imperialFetches({ base = '/', small = false, level = 'high', cut = cutOf } = {}) {
  const smallScans = small || LIGHT(level);
  const scans = IMPERIAL_SCANS.map((name) => ({ url: joined(base, `models/imperial/interior/${name}${smallScans ? '-sm' : ''}.webp`), fallback: null }));
  // (a body at the cut its figure ends with: the light cut alone on a saver connection, lib/three/walrus's cutsToLoad)
  const at = small ? 'low' : level;
  const files = Object.values(IMPERIAL_FILES).map((path) => {
    const back = fallbackOf(path, at);
    return { url: joined(base, cut(path, at)), fallback: back ? joined(base, back) : null };
  });
  return [...scans, ...files];
}
export const imperialUrls = (opts) => imperialFetches(opts).map((f) => f.url);

export function shouldPrefetch({ phone = true, deviceGate = false, kind = null, nearDestroyer = false, limitedBudget = false, saveData = false, asked = false } = {}) {
  if (phone || !deviceGate) return false;
  if (kind !== 'destroyer' && !nearDestroyer) return false;
  return (!limitedBudget && !saveData) || asked === true;
}

const done = new Set(); // every URL fetched whole this page, whichever tour asked
const browserIdle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));

export function warmImperialAssets({ base = '/', small = false, level = 'high', cut, idleFn, fetchFn, seen = done, urls } = {}) {
  const go = fetchFn ?? (typeof window !== 'undefined' && typeof fetch === 'function' ? (url, opts) => fetch(url, opts) : null);
  const all = urls ? urls.map((url) => ({ url, fallback: null })) : imperialFetches({ base, small, level, cut });
  const list = all.filter((f) => !seen.has(f.url) && !(f.fallback && seen.has(f.fallback)));
  if (!go || !list.length) return { urls: [], done: Promise.resolve([]), cancel() {} };
  const idle = idleFn ?? browserIdle;
  const abort = typeof AbortController === 'function' ? new AbortController() : null;
  let stopped = false;
  const fetched = [];
  // (the body read whole, so the browser's cache holds it); true when it came
  const take = async (url) => {
    const res = await go(url, { priority: 'low', signal: abort?.signal });
    if (!res || res.ok === false) return false;
    await res.arrayBuffer?.();
    if (stopped) return false;
    seen.add(url);
    fetched.push(url);
    return true;
  };
  const finished = (async () => {
    for (const { url, fallback } of list) {
      await new Promise((resolve) => idle(resolve));
      if (stopped) break;
      if (seen.has(url)) continue;
      try {
        if (!(await take(url)) && fallback && !stopped && !seen.has(fallback)) await take(fallback);
      } catch {
        // a file that will not come (or was stopped) is left to the room that wants it
      }
    }
    return fetched;
  })();
  return {
    urls: list.map((f) => f.url),
    done: finished,
    cancel() {
      stopped = true;
      abort?.abort();
    },
  };
}
