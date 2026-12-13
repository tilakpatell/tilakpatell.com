// What a world with an entry cutscene fetches before it is gone into (the design’s §3), so the
// scene’s first clip is there by the white-out and the world’s code by the time its page goes up
// under the film. Two moments, from the universe map (wayIn.js):
//   - near: the ship comes within the world’s reach (universe/hudSkin.js’s LINK, where the HUD
//     takes its skin): the way in’s first clip, its index and its sky, at the size this device
//     plays (`-sm` below the high tier);
//   - the press that goes in: the world’s page and everything it imports, its module with it
//     (lib/pageAhead.js), then the rest of the clips the way may play (both branches, the hold, the
//     outro this visit ends on).
// Its pack (runtime/install.js) is not: an install is the visitor’s to ask for (the settings
// panel’s), and the page goes up under the scene within DIVE_MS of the press, its world fetching
// itself from there. Each file once a visit; nothing at all where the world gate would ask first
// (lib/device.js’s worldCheck: a weak device, Data Saver, too little room): there is no scene
// there, only today’s way in and its ask.
//
//   createAhead({ scriptFor, pageAhead, fetch, ask, small }) → { fetchAhead }
//   fetchAhead(to, { first, firstVisit? }) → Promise<void>; first: the first clip alone
//   fetchAhead (bound to the page’s): scripts/scripts.js’s scriptFor, lib/pageAhead.js, the
//     browser’s fetch, the gate’s WORLD_MB, the device’s tier
//   filmFiles(script, clip, small) → the paths a clip is played from: its index, its film, its sky

import { device, worldCheck } from '../../lib/device';
import { pageAhead as pageAheadOf } from '../../lib/pageAhead';
import { WORLD_MB } from '../worlds/worlds';
import { scriptFor as scriptForOf } from './worlds/scripts';

export function filmFiles(script, clip, small) {
  const base = `/films/cutscenes/${script.world}/`;
  return [`${base}${clip}.json`, `${base}${clip}${small ? '-sm' : ''}.h264`, `${base}${clip}-sky.webp`];
}

export function createAhead({ scriptFor, pageAhead, fetch, ask, small }) {
  const done = new Set();
  const once = (key, run) => {
    if (done.has(key)) return Promise.resolve();
    done.add(key);
    return Promise.resolve()
      .then(run)
      .catch(() => done.delete(key)); // (a fetch that fails is asked again next time)
  };
  const take = (url, priority) =>
    once(url, async () => {
      const res = await fetch(url, { priority });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      await res.arrayBuffer(); // (read whole, so it is in the browser’s cache when the worker asks)
    });

  async function fetchAhead(to, { first = false, firstVisit = false } = {}) {
    if (ask(to)) return;
    const script = await scriptFor(to);
    if (!script) return;
    const way = script.ways.dive;
    if (first) {
      await Promise.all(filmFiles(script, way.first, small()).map((u) => take(u, 'high')));
      return;
    }
    await once(`page:${to}`, () => pageAhead(to));
    const clips = [way.first, ...way.choice.options.map((o) => o.clip), way.hold, firstVisit ? way.outros.first : way.outros.later];
    for (const clip of clips) await Promise.all(filmFiles(script, clip, small()).map((u) => take(u, 'low')));
  }

  return { fetchAhead };
}

const page = createAhead({
  scriptFor: scriptForOf,
  pageAhead: pageAheadOf,
  fetch: (url, init) => globalThis.fetch(url, init),
  ask: (to) => worldCheck(WORLD_MB[to] ?? 0).ask,
  small: () => device().tier !== 'high',
});

export const fetchAhead = page.fetchAhead;
