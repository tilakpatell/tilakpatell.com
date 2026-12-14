// The orbit maps a page asks for, baked in a worker (./orbitMap.worker.js,
// through runtime/workers.js's pool) and kept in memory only: at most `cap`,
// the least recently used dropped first. Never stored anywhere else; a map
// is made again when it is wanted again. Two asks for one map make one bake;
// a bake that comes back null (cancelled, failed) is not kept, so the next
// ask bakes again. No spec, or a page gone (dispose), answers null.
//
// A page that has only the planet's row (the universe, which never makes a
// spec on its own thread) asks forRow: the worker makes the spec. A row and
// its spec share a key, so either ask finds the other's map.
//
// An ask still waiting can be released (its body went before the map came):
// once no ask waits on a bake, the bake is cancelled in the worker's queue,
// so maps for places flown past never hold up the place you stop at, and
// the next ask bakes afresh.
//
// It reads the size alone (./orbitMapSize.js), never the bake: a page that
// asks for maps carries none of the field, the noise or the planet tables.
//
// A tier with a first map (High and Ultra: ./orbitMapSize.js) is asked for
// it with `{ first: true }` at the pool's first priority. Its own, sixteen
// times the texels, goes to the pool behind every first map waiting
// (priority 1), so a big map baking never holds up a world's first picture
// by more than the one bake in hand. On a tier with none, the first and the
// own are one map and one bake. The cap counts maps of 512 × 256 or under as
// one each and bigger ones by their texels (a 2,048 × 1,024 is sixteen).
// The optional { ultra: true } refinement is for the one world filling
// the view. A separate group bakes it by latitude and is terminated on
// release or completion. No 4K map enters the ordinary cache. The workers
// write it in texture order, wet alpha 255 (skinReady), so the draw thread
// never copies the two 32 MiB textures in the frame they arrive.
//
//   ORBIT_WORKER → the pool's name for it; makeOrbitWorker() → the worker
//   createOrbitMaps({ workers, make, cap = 16, textureOrder = false }) → { get(spec, tier, { first }) → Promise<map | null>,
//     forRow(row, tier, { first }) → Promise<map | null>, peek(spec | row, tier, { first }) → map | null,
//     release(spec | row, tier, { first }): one waiting ask no longer wants its map (it settles
//     null once none does), stats() → { cached, flying }, dispose() }
//   (a map: { width, height, rgba, biome, relief }. Alpha is 0 under water
//   except on skinReady maps, where the rows and alpha are in texture order.)

import { hasFirstMap, orbitMapSize } from './orbitMapSize.js';

export const ORBIT_WORKER = 'flight-orbit-map';
export const ORBIT_ULTRA_WORKER = 'flight-orbit-close';
export const makeOrbitWorker = () => new Worker(new URL('./orbitMap.worker.js', import.meta.url), { type: 'module' });

// Both refinements use the same native terrain samples and texture order.
// Each strip is copied once when it arrives. The draw thread never flips
// the entire planet or inverts a full alpha plane during a texture swap.
function addStrip(out, part, width, height, start, rows) {
  const pixels = width * rows;
  if (!part?.skinReady || part.width !== width || part.height !== height || part.start !== start || part.rows !== rows ||
    part.rgba?.length !== 4 * pixels || part.biome?.length !== pixels || part.relief?.length !== 4 * pixels) return null;
  out ??= { width, height, skinReady: true, rgba: new Uint8Array(width * height * 4), biome: new Uint8Array(width * height), relief: new Uint8Array(width * height * 4) };
  const offset = (height - start - rows) * width;
  out.rgba.set(part.rgba, offset * 4);
  out.biome.set(part.biome, offset);
  out.relief.set(part.relief, offset * 4);
  return out;
}

// A complete map weighs 72 MiB. Only one can be under construction. Each
// lane has one strip on the wire, so it never queues up returned buffers.
// Closing the group also stops work already in a synchronous noise loop.
function closeMaps(workers, make) {
  const width = 4096, height = 2048, rows = 64;
  const size = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 4) - 2));
  let active = null;
  const stop = () => {
    if (!active) return;
    active = null;
    workers.close(ORBIT_ULTRA_WORKER);
  };
  async function build(job, row) {
    if (active !== job) return null;
    workers.define(ORBIT_ULTRA_WORKER, make, { size });
    let next = 0;
    let out = null;
    const lane = async () => {
      while (active === job && next < height) {
        const start = next;
        next += rows;
        const key = `${row.id}:${width}x${height}:${start}`;
        const part = await workers.request(ORBIT_ULTRA_WORKER, { key, row, width, height, start, rows, skinReady: true });
        if (active !== job) return;
        out = addStrip(out, part, width, height, start, rows);
        if (!out) { stop(); return; }
      }
    };
    await Promise.all(Array.from({ length: size }, lane));
    return active === job ? out : null;
  }
  return {
    get(row) {
      if (active?.id === row.id) {
        active.waiting++;
        return active.result;
      }
      stop();
      const job = { id: row.id, waiting: 1 };
      active = job;
      job.result = Promise.resolve().then(() => build(job, row)).catch(() => null).finally(() => {
        if (active === job) stop();
      });
      return job.result;
    },
    release(row) {
      if (active && active.id === row.id && --active.waiting === 0) stop();
    },
    stop,
  };
}

export function createOrbitMaps({ workers, make = makeOrbitWorker, cap = 16, textureOrder = false } = {}) {
  workers.define(ORBIT_WORKER, make, { size: 1 });
  const close = closeMaps(workers, make);
  const cached = new Map(); // key → map, the most recent last
  // (what a map weighs against the cap: one at 512 × 256 or under, else its texels' worth)
  const weightOf = (map) => Math.max(1, (map.width * map.height) / (512 * 256));
  let held = 0;
  const forget = (key) => {
    const map = cached.get(key);
    if (!map) return;
    cached.delete(key);
    held -= weightOf(map);
  };
  const flying = new Map(); // key → Promise<map | null>
  const waiting = new Map(); // key → how many asks wait on its bake
  let disposed = false;

  const keyOf = (spec, tier, first) => {
    const { width, height } = orbitMapSize(tier, { first });
    return { key: `${spec.id}:${width}x${height}`, width, height };
  };

  const peek = (spec, tier, { first = false } = {}) => {
    if (!spec?.id) return null;
    const { key } = keyOf(spec, tier, first);
    const map = cached.get(key);
    if (!map) return null;
    cached.delete(key);
    cached.set(key, map);
    return map;
  };

  // Only one 18 MiB intermediate map is assembled at a time.
  let fineTail = Promise.resolve();
  // Yield the worker after each band so a new preview can overtake a fine
  // pass, and a world that has gone away never holds up a whole 2K bake.
  async function fineMap(msg, job) {
    const { width, height, key } = msg;
    let out = null;
    for (let start = 0; start < height; start += 64) {
      const rows = Math.min(64, height - start);
      const part = await workers.request(ORBIT_WORKER, { ...msg, start, rows, skinReady: true });
      if (flying.get(key) !== job) return null;
      out = addStrip(out, part, width, height, start, rows);
      if (!out) return null;
    }
    return out;
  }

  // `of` is the spec or the row; `what` the message's own field for it
  function bake(of, tier, what, first) {
    if (typeof of?.id !== 'string' || !of.id || disposed) return Promise.resolve(null);
    const { key, width, height } = keyOf(of, tier, first);
    const map = peek(of, tier, { first });
    if (map) return Promise.resolve(map);
    if (flying.has(key)) {
      waiting.set(key, waiting.get(key) + 1);
      return flying.get(key);
    }
    // (a bake let go, or a page gone, before its ask reached the pool is never sent)
    const job = Promise.resolve()
      .then(() => {
        if (flying.get(key) !== job) return null;
        const fine = !first && hasFirstMap(tier);
        const msg = { key, [what]: of, width, height, ...(fine ? { priority: 1 } : {}) };
        if (!textureOrder || !fine) return workers.request(ORBIT_WORKER, msg);
        const next = fineTail.then(() => flying.get(key) === job ? fineMap(msg, job) : null);
        fineTail = next.then(() => {}, () => {});
        return next;
      })
      .catch(() => null)
      .then((answer) => {
        // (a bake let go, or one that comes back after dispose, is kept by no one)
        if (flying.get(key) !== job) return null;
        flying.delete(key);
        waiting.delete(key);
        if (!answer?.rgba || disposed) return null;
        const out = answer.skinReady ? answer : { width: answer.width, height: answer.height, rgba: answer.rgba, biome: answer.biome, relief: answer.relief };
        cached.set(key, out);
        held += weightOf(out);
        while (held > cap && cached.size > 1) forget(cached.keys().next().value);
        return out;
      });
    flying.set(key, job);
    waiting.set(key, 1);
    return job;
  }

  function release(of, tier, { first = false, ultra = false } = {}) {
    if (typeof of?.id !== 'string' || !of.id) return;
    if (ultra) return close.release(of);
    const { key } = keyOf(of, tier, first);
    const n = waiting.get(key) ?? 0;
    if (n > 1) waiting.set(key, n - 1);
    else if (n === 1) {
      waiting.delete(key);
      flying.delete(key);
      workers.cancel(ORBIT_WORKER, key);
    }
  }

  return {
    get: (spec, tier, { first = false } = {}) => bake(spec, tier, 'spec', first),
    forRow: (row, tier, { first = false, ultra = false } = {}) => {
      if (!ultra) return bake(row, tier, 'row', first);
      if (disposed || !hasFirstMap(tier) || !row?.id) return Promise.resolve(null);
      return close.get(row);
    },
    peek,
    release,
    stats: () => ({ cached: cached.size, flying: flying.size }),
    dispose() {
      disposed = true;
      close.stop();
      workers.close(ORBIT_WORKER);
      cached.clear();
      held = 0;
      flying.clear();
      waiting.clear();
    },
  };
}
