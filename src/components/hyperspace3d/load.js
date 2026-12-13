// Fetches the 3D jump (three.js and its scene) ahead of time, so a jump never
// waits on the network: either the 3D version is here when the jump starts,
// or the 2D one plays. No three.js import here, so this costs nothing until
// it's asked for.

import { gpu, mode3D, resolve3D } from '../../lib/gpu';
import { prefersReducedMotion } from '../../lib/hooks';

const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 0));

let mod = null;
let pending = null;
let broken = false;

// the scene module, if it has arrived (and WebGL hasn't failed it this visit)
export const jumpScene = () => (broken ? null : mod);
export const jumpFailed = () => {
  broken = true;
};

// Whether a jump can take the ship through with it now (jumps/styles.js’s
// `ride`): only the 3D version draws the ship and the portal’s own tunnel,
// so its scene must be here, 3D on and motion too. Where it can’t, a page
// sends the crossing it had before (the Rift’s 2D portal, jumps/PortalJump.jsx).
export const canRide = () => Boolean(jumpScene()) && resolve3D(mode3D(), gpu()) && !prefersReducedMotion();

// A page warms the ships a crossing of its great portal flies out of it
// (crossing.js’s TRAFFIC, crossingTraffic.js): the jump’s scene fetched and
// its models loaded ahead, so they’re here when the crossing starts (one
// that isn’t is left out). Nothing where the jump would be drawn in 2D.
export function warmCrossing(look) {
  return Promise.resolve(preloadJump())
    .then((m) => m?.warmCrossing?.(look))
    .catch(() => {});
}

export function preloadJump() {
  if (mod || pending) return pending;
  if (typeof window === 'undefined' || prefersReducedMotion() || !resolve3D(mode3D(), gpu())) return null;
  pending = import('./scene')
    .then((m) => {
      // its canvas, renderer and four programs made now, in a quiet moment,
      // and kept (scene.js’s stage): the first jump links nothing as it starts
      idle(() => m.keepStage?.());
      return (mod = m);
    })
    .catch(() => {
      pending = null; // a dropped connection: try again next time
      return null;
    });
  return pending;
}

if (typeof window !== 'undefined') {
  // The first visit opens on the crawl, ~36 s before the jump: plenty of time,
  // once the crawl itself has had a moment to load.
  if (document.documentElement.dataset.intro === '1') setTimeout(preloadJump, 1200);

  // Later jumps (the Konami code, the terminal, the palette): once something
  // else on the page has loaded three.js (the globe, the mist, a diagram), the
  // scene is a small fetch, so take it then.
  const poll = setInterval(() => {
    if (mod || mode3D() === 'off') return clearInterval(poll);
    if (window.__THREE__ && !document.hidden) preloadJump();
  }, 4000);
}
