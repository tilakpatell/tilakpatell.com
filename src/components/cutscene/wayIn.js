// The universe map’s way into a world with an entry cutscene (pages/Universe.jsx’s go()): what is
// readied as the ship comes near the world, what is fetched at the press, and, at the white-out,
// the scene played in place of the way cover. Where any part of it can’t be had (no script, a
// browser that can’t play one, the world gate that would ask first, reduced motion, no ship), it
// says so and the map goes on as it always did (jumps/wayCover.js’s coverWay).
//
//   readyWays({ idle }?) → as the map comes up and is quiet, asks once whether this browser can
//     play a scene (can.js, kept for the visit) and loads each world’s script (a few KB each, not
//     its films), so both are in before any press, however soon; idle: requestIdleCallback, for
//     the tests
//   nearWorld(to) → readies the way in as the ship comes within the world’s reach: its script
//     loaded, the browser asked whether it can play one (can.js), the first clip fetched (ahead.js)
//   pressWorld(to) → the press that goes in: the world’s page and the rest of the way’s clips fetched
//   cutsceneWay({ to, colour, dress, arrival, outcome }) → true once the scene is playing (the caller then
//     navigates), false where it can’t, and the caller takes the way cover as before; into a world
//     that lands the ship live (landsLive), the cloud held over it (landingHold.js), `outcome` ('smooth'
//     or 'crash') the landing it brings down
//   landsLive(to, dress) → whether that world brings this ship down itself (pure)
//     colour: the colour the map washed out in (the sheet the scene opens on); dress: the scene’s
//     shipDress() (the map’s ship); arrival: the way cover’s way in, for it to take over with
//   wayReady(to, { reduced, ask, can, script, dress }) → whether a scene plays (pure)

import { pageAhead } from '../../lib/pageAhead';
import { device, worldCheck } from '../../lib/device';
import { prefersReducedMotion } from '../../lib/hooks';
import { WORLD_MB } from '../worlds/worlds';
import { fetchAhead } from './ahead';
import { canCutscene, canNow } from './can';
import { playCutscene } from './store';
import { firstVisitOf, scriptFor, scripted } from './worlds/index';

// what is known of each world with a script: its script once loaded, and whether this browser can play it
const known = new Map(); // to → { script, can }
const near = new Set(); // the worlds whose first clip has been fetched ahead

// The worlds that bring the ship you came in on down themselves, live (lib/landing.js: Hogwarts’
// world/landing.js, the Shire’s shire/landing.js, Dot Matrix’s dotmatrix/landing.js), and the ships
// each can draw: come in so, no film plays, only the cloud held over the page till the world is ready
// (landingHold.js); a world here plays no film of its own for any other ship either
const LIVE = { '/hogwarts': ['falcon'], '/middle-earth/shire': ['falcon'], '/dot-matrix': ['falcon'] };
export const landsLive = (to, dress) => Boolean(!dress?.build && LIVE[to]?.includes(dress?.kind));
const liveWorld = (to) => Boolean(LIVE[to]);

export function wayReady(to, { reduced, ask, can, script, dress }) {
  return Boolean(to && !reduced && !ask && can === true && script && script.to === to && dress?.kind);
}

const asks = (to) => worldCheck(WORLD_MB[to] ?? 0).ask;
const firstOf = (to, script) => (script ? firstVisitOf(script.world)() : false);

// its script asked for once and kept as it comes, with the browser’s answer
function knowOf(to) {
  if (known.has(to)) return known.get(to);
  const p = scriptFor(to);
  if (!p) return null;
  const k = { script: null, can: null };
  known.set(to, k);
  p.then((s) => (k.script = s)).catch(() => known.delete(to));
  canCutscene().then((ok) => (k.can = ok));
  return k;
}

export function readyWays({ idle = globalThis.requestIdleCallback } = {}) {
  const ready = () => {
    canCutscene().catch(() => {});
    for (const to of scripted()) if (!asks(to)) knowOf(to);
  };
  if (typeof idle === 'function') idle(ready, { timeout: 4000 });
  else setTimeout(ready, 1500);
}

export function nearWorld(to) {
  if (prefersReducedMotion() || liveWorld(to)) return;
  if (!scriptFor(to) || near.has(to) || asks(to)) return;
  near.add(to);
  knowOf(to);
  fetchAhead(to, { first: true }).catch(() => {});
}

export function pressWorld(to, dress, outcome = 'smooth') {
  if (prefersReducedMotion() || asks(to)) return;
  // (a world that brings the ship down itself: its page fetched, and nothing else)
  if (liveWorld(to)) {
    void pageAhead(to);
    return;
  }
  if (outcome === 'crash') return;
  if (!scriptFor(to)) return;
  nearWorld(to); // (pressed before the ship was near: a sign clicked, the nav map’s go)
  const k = known.get(to);
  const go = () => fetchAhead(to, { first: false, firstVisit: firstOf(to, k?.script) }).catch(() => {});
  if (k?.script) go();
  else scriptFor(to)?.then(go, () => {});
}

export function cutsceneWay({ to, colour, dress, arrival = null, outcome = 'smooth' }) {
  if (prefersReducedMotion() || asks(to)) return false;
  if (landsLive(to, dress)) {
    playCutscene({ to, landing: outcome === 'crash' ? 'crash' : 'smooth', card: known.get(to)?.script?.card ?? null, dress, colour, arrival });
    return true;
  }
  if (liveWorld(to) || outcome === 'crash') return false;
  const k = known.get(to);
  // (the answer as it is kept, readyWays’s as the map came up, over the ship’s own ask, which may not be back yet)
  const can = canNow() ?? k?.can;
  if (!wayReady(to, { reduced: prefersReducedMotion(), ask: asks(to), can, script: k?.script, dress })) return false;
  const { level, ...rest } = dress;
  playCutscene({ to, script: k.script, way: 'dive', firstVisit: firstOf(to, k.script), dress: rest, colour, arrival, level: level ?? 'high', tier: device().tier });
  return true;
}
