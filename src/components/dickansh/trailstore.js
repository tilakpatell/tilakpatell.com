// His trail as it stands for the visit, for the world's scenes (./trailmarks.js):
// the page publishes what's earned (./DickanshWorld.jsx), the markers read the
// next stop from it, as the places read the photos (./photostore.js).
//
// trailNow() → ./trail.js progress() of what's earned
// onTrail(fn) → stop(): fn(progress) each time it changes
// publishTrail(have) — the page's alone

import { progress } from './trail';

let now = progress([]);
const listeners = new Set();

export const trailNow = () => now;

export function onTrail(fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function publishTrail(have = []) {
  const next = progress(have);
  if (next.got === now.got && next.next?.id === now.next?.id) return;
  now = next;
  for (const fn of [...listeners]) fn(now);
}
