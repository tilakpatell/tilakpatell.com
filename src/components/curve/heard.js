// What a portal in the Curve sounds like, from the scene's own events: the
// gun's shot and the portal opening, its hum while it holds, its snap as it
// shuts, the rush of going through. `heardFor` is the rule, plain data; the
// voice plays it with Rick's sounds (lib/rickSounds.js: the series' gun, and
// designed matches for the hum, the shut and the crossing, which the site
// has no recording of).
//
//   heardFor(humming, what) → { plays: name[], hum: boolean }
//     what: true (a portal opened), false (it shut), 'through' (the ship went in), null (the page is going)
//   portalVoice({ sound, hum }) → { hear(what) }

import { portalHum, rickSound } from '../../lib/rickSounds';

export function heardFor(humming, what) {
  // (the gun's recording is its shot and the portal opening after it, so it is the one sound)
  if (what === true) return { plays: ['gun'], hum: true };
  if (what === 'through') return { plays: ['portal-through'], hum: false };
  // (a portal that shuts is heard only if it was open to be heard: one already gone through is not shut twice)
  if (what === false) return { plays: humming ? ['portal-close'] : [], hum: false };
  return { plays: [], hum: false };
}

export function portalVoice({ sound = rickSound, hum = portalHum } = {}) {
  let held = null;
  return {
    hear(what) {
      const next = heardFor(Boolean(held), what);
      for (const name of next.plays) sound(name);
      if (held && (!next.hum || what === true)) {
        held.stop();
        held = null;
      }
      if (next.hum) held = hum();
    },
  };
}
