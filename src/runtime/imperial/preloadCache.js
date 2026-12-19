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
//       taken out for the caller to dispose; the room walked and those kept are never among them
//     cache.stats() → { textures, holds, rooms: [ids, oldest first], maxWarmRooms }
//     cache.dispose()   every texture's dispose(), the rooms forgotten (the caller disposes rooms)
//   IMPERIAL_SCANS, IMPERIAL_FILES: what the prefetch takes
//   cutOf(path, level) → path   a body's file at a level (lib/three/walrus's cutFor and ./deckCrew's
//     bodyFile, held here so the prefetch costs no three.js; a caller may pass its own `cut`)
//   imperialUrls({ base, small, level, cut }) → [url]   each fetched as the tour itself would fetch it
//   warmImperialAssets({ base, small, level, cut, idleFn, fetchFn, seen, urls }) → { urls, done, cancel }
//     one file an idle moment; a URL in `seen` (completed: kept across tours) is not fetched again;
//     a no-op where there is no window or fetch

export const warmRoomsFor = (detail) => (detail === 'high' || detail === 'ultra' ? 4 : 2);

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
    for (const [id, room] of rooms) {
      if (rooms.size - out.length <= cap) break;
      if (!keep.has(id)) out.push([id, room]);
    }
    for (const [id] of out) rooms.delete(id);
    return out;
  }

  function stats() {
    let holds = 0;
    for (const entry of textures.values()) holds += entry.holds;
    return { textures: textures.size, holds, rooms: [...rooms.keys()], maxWarmRooms: cap };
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
  // (./deckPerson.js's BODY_OF and ./deckCrew.js's BODIES; the Emperor's body is the 2017 game's, beside the officer's)
  vader: 'models/seven-forms/vader.glb',
  palpatine: 'models/galaxy/bf2017/crew/palpatine.glb',
  'crew-admiral-piett': 'models/gen3d/crew-admiral-piett.glb',
  officer: 'models/galaxy/bf2017/crew/officer.glb',
  stormtrooper: 'models/galaxy/bf2017/crew/stormtrooper.glb',
});
const GEN3D = Object.freeze({ ultra: '.ultra', high: '.hq', mid: '', low: '.lo' });
export function cutOf(path, level = 'high') {
  if (path.includes('/gen3d/')) return path.replace(/\.glb$/, `${GEN3D[level] ?? GEN3D.high}.glb`);
  if (!path.includes('/bf2017/')) return path;
  return level === 'low' || level === 'mid' ? path.replace(/\.glb$/, '.lod1.glb') : level === 'ultra' ? path.replace(/\.glb$/, '.ultra.glb') : path;
}

const joined = (base, path) => (base.endsWith('/') ? base : base + '/') + path.replace(/^\//, '');

export function imperialUrls({ base = '/', small = false, level = 'high', cut = cutOf } = {}) {
  const scans = IMPERIAL_SCANS.map((name) => joined(base, `models/imperial/interior/${name}${small ? '-sm' : ''}.webp`));
  // (a body at the cut its figure ends with: the light cut alone on a saver connection, lib/three/walrus's cutsToLoad)
  const files = Object.values(IMPERIAL_FILES).map((path) => joined(base, cut(path, small ? 'low' : level)));
  return [...scans, ...files];
}

const done = new Set(); // every URL fetched whole this page, whichever tour asked
const browserIdle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 200));

export function warmImperialAssets({ base = '/', small = false, level = 'high', cut, idleFn, fetchFn, seen = done, urls } = {}) {
  const go = fetchFn ?? (typeof window !== 'undefined' && typeof fetch === 'function' ? (url) => fetch(url) : null);
  const list = (urls ?? imperialUrls({ base, small, level, cut })).filter((url) => !seen.has(url));
  if (!go || !list.length) return { urls: [], done: Promise.resolve([]), cancel() {} };
  const idle = idleFn ?? browserIdle;
  let stopped = false;
  const fetched = [];
  const finished = (async () => {
    for (const url of list) {
      await new Promise((resolve) => idle(resolve));
      if (stopped) break;
      if (seen.has(url)) continue;
      try {
        const res = await go(url);
        // (the body read whole, so the browser's cache holds it)
        if (res && res.ok !== false) {
          await res.arrayBuffer?.();
          seen.add(url);
          fetched.push(url);
        }
      } catch {
        // a file that will not come is left to the room that wants it
      }
    }
    return fetched;
  })();
  return { urls: list, done: finished, cancel() { stopped = true; } };
}
