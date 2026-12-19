// The galaxy ships’ hulls for the hits, loaded beside their models: one small
// bin a kind (public/models/galaxy/hulls/, src/data/galaxyHulls.json says
// which exist), read by lib/combat/hulls.js. A kind’s hull is null until it
// has loaded and stays null if it never does (a 404, a bucket that is down, a
// bin that fails hullOf’s checks): that ship keeps today’s sphere, and the
// failure is logged once, never thrown. The Nebulon-B drawn from its close-up
// cut (models.js: a row with `hq: true`) has the hull of that cut, hq/nebulon;
// a hunter drawn as none of the galaxy’s cuts would be hunter/<kind>, asked
// for by that key (none since lane C2: the hunters’ Slave I is the galaxy’s).
//
// has(kind) says whether a file is still to be had for the kind (there is one,
// and it hasn't failed): models.js makes a hull from what it draws for a kind
// with none, and for one whose file never came.
//
// createHulls({ load, models }) → { want(kinds), ready(), get(kind) → Hull | null, has(kind), dispose() }
//   load: loadBytes’s shape (path, { signal }) → Promise<ArrayBuffer>;
//   models: kind → row, the rows’ `hq` picking the key (models.js hands in MODELS)

import HULLS from '../../data/galaxyHulls.json';
import { loadBytes } from '../../lib/assetLoad';
import { hullOf } from '../../lib/combat/hulls';

export function createHulls({ load = loadBytes, models = {} } = {}) {
  const keyOf = (kind) => (models[kind]?.hq ? `hq/${kind}` : kind);
  const made = new Map(); // key → Hull
  const asked = new Map(); // keys fetched (or being), failures too: once each
  const failed = new Set(); // keys whose file never came, or wasn't a hull
  const ctrl = new AbortController();

  const fetchKey = (key) => {
    // (load may throw as well as reject: both are a failed fetch)
    let p;
    try {
      p = Promise.resolve(load(`/models/galaxy/hulls/${key}.bin`, { signal: ctrl.signal }));
    } catch (e) {
      p = Promise.reject(e);
    }
    const done = p.then((bin) => {
      // (throws on a malformed hull; a row's `turn`, a bin baked before its model's nose was turned: the Nebulon-B's)
      const hull = hullOf(bin, { turn: HULLS[key]?.turn ?? 0 });
      if (!ctrl.signal.aborted) made.set(key, hull);
    }).catch((e) => {
      if (e?.name === 'AbortError' || ctrl.signal.aborted) return;
      failed.add(key);
      console.warn(`galaxy hull ${key}: not loaded, the ship keeps its sphere (${e?.missing ? 'missing' : (e?.message ?? e)})`);
    });
    asked.set(key, done);
  };

  return {
    ready: () => Promise.all(asked.values()),
    want(kinds) {
      if (ctrl.signal.aborted) return;
      for (const kind of kinds) {
        const key = keyOf(kind);
        if (HULLS[key] && !asked.has(key)) fetchKey(key);
      }
    },
    get: (kind) => made.get(keyOf(kind)) ?? null,
    has: (kind) => Boolean(HULLS[keyOf(kind)]) && !failed.has(keyOf(kind)),
    dispose() {
      ctrl.abort();
      made.clear();
    },
  };
}
