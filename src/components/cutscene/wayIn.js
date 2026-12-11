// The universe map’s way into a world with an entry cutscene (pages/Universe.jsx’s go()): what is
// readied as the ship comes near the world, what is fetched at the press, and, at the white-out,
// the scene played in place of the way cover. Where any part of it can’t be had (no script, a
// browser that can’t play one, the world gate that would ask first, reduced motion, no ship), it
// says so and the map goes on as it always did (jumps/wayCover.js’s coverWay).
//
//   readyWays({ idle }?) → asks once, as the map comes up and is quiet, whether this browser can
//     play a scene (can.js, kept for the visit), so the answer is in before any press; idle:
//     requestIdleCallback, for the tests
//   nearWorld(to) → readies the way in as the ship comes within the world’s reach: its script
//     loaded, the browser asked whether it can play one (can.js), the first clip fetched (ahead.js)
//   pressWorld(to) → the press that goes in: the world’s page and the rest of the way’s clips fetched
//   cutsceneWay({ to, colour, dress, arrival }) → true once the scene is playing (the caller then
//     navigates), false where it can’t, and the caller takes the way cover as before
//     colour: the colour the map washed out in (the sheet the scene opens on); dress: the scene’s
//     shipDress() (the map’s ship); arrival: the way cover’s way in, for it to take over with
//   wayReady(to, { reduced, ask, can, script, dress }) → whether a scene plays (pure)

import { device, worldCheck } from '../../lib/device';
import { prefersReducedMotion } from '../../lib/hooks';
import { WORLD_MB } from '../worlds/worlds';
import { fetchAhead } from './ahead';
import { canCutscene, canNow } from './can';
import { playCutscene } from './store';
import { firstVisitOf, scriptFor } from './worlds/index';

// what is known of each world near: its script once loaded, and whether this browser can play it
const known = new Map(); // to → { script, can }

export function wayReady(to, { reduced, ask, can, script, dress }) {
  return Boolean(to && !reduced && !ask && can === true && script && script.to === to && dress?.kind);
}

const asks = (to) => worldCheck(WORLD_MB[to] ?? 0).ask;
const firstOf = (to, script) => (script ? firstVisitOf(script.world)() : false);

export function readyWays({ idle = globalThis.requestIdleCallback } = {}) {
  const ask = () => void canCutscene().catch(() => {});
  if (typeof idle === 'function') idle(ask, { timeout: 4000 });
  else setTimeout(ask, 1500);
}

export function nearWorld(to) {
  const p = scriptFor(to);
  if (!p || known.has(to) || asks(to)) return;
  const k = { script: null, can: null };
  known.set(to, k);
  p.then((s) => (k.script = s)).catch(() => known.delete(to));
  canCutscene().then((ok) => (k.can = ok));
  fetchAhead(to, { first: true }).catch(() => {});
}

export function pressWorld(to) {
  if (!scriptFor(to) || asks(to)) return;
  nearWorld(to); // (pressed before the ship was near: a sign clicked, the nav map’s go)
  const k = known.get(to);
  const go = () => fetchAhead(to, { first: false, firstVisit: firstOf(to, k?.script) }).catch(() => {});
  if (k?.script) go();
  else scriptFor(to)?.then(go, () => {});
}

export function cutsceneWay({ to, colour, dress, arrival = null }) {
  const k = known.get(to);
  // (the answer as it stands where the ship’s own ask hasn’t come back yet: readyWays asked it as the map came up)
  const can = k?.can ?? canNow();
  if (!wayReady(to, { reduced: prefersReducedMotion(), ask: asks(to), can, script: k?.script, dress })) return false;
  const { level, ...rest } = dress;
  playCutscene({ to, script: k.script, way: 'dive', firstVisit: firstOf(to, k.script), dress: rest, colour, arrival, level: level ?? 'high', tier: device().tier });
  return true;
}
