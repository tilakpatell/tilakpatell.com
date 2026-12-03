// The places an expansion may name over the wire (a hunt's list, a vote's
// choices): the universe's own pages and worlds with the pages inside them
// (universes.js), Middle-earth's chapters, each as the key a pilot's hello
// says for it (where.js's whereOf). A place that isn't here is never read
// from the wire, so a pack can only send a party somewhere the site has,
// and every one has a name (placeName) no other has: of the pages that share
// one (a world's and the pages inside it that say no more than the world),
// the first on the map stands for them all, so a list never says “Dot Matrix”
// twice for two places. Pure, so it's tested in Node.
//
// PLACES: the keys, in the map's order; isPlace(where); placeTitle(where) →
// its name to head a row or a button (“The Terminal”, where a sentence has
// “the Terminal”); pickPlaces(n, rand, not) → n of them, each once, none of
// `not` (fewer if there aren't n); readPlaces(raw, least, most) → a list
// from the wire, or null.

import { UNIVERSES } from '../../universes';
import { CHAPTERS } from '../../../middleearth/chapters';
import { placeName, whereOf } from '../where';

const keys = new Set();
for (const u of UNIVERSES) for (const to of [u.to, ...(u.pages ?? []).map((p) => p.to)]) keys.add(whereOf(to));
for (const c of CHAPTERS) keys.add(`/middle-earth/${c.id}`);
const named = new Set();
const first = (where) => {
  const name = placeName(where).toLowerCase();
  return !named.has(name) && Boolean(named.add(name));
};

export const PLACES = Object.freeze([...keys].filter(first));
const KNOWN = new Set(PLACES);
export const isPlace = (where) => typeof where === 'string' && KNOWN.has(where);
export function placeTitle(where) {
  const name = placeName(where);
  return name[0].toUpperCase() + name.slice(1);
}

export function pickPlaces(n, rand = Math.random, not = []) {
  const out = new Set(not);
  const left = PLACES.filter((p) => !out.has(p));
  const picked = [];
  while (picked.length < n && left.length) picked.push(left.splice(Math.min(left.length - 1, Math.floor(rand() * left.length)), 1)[0]);
  return picked;
}

// a list of places as it came in: each one known and once, `least` to `most` of them, or null
export function readPlaces(raw, least, most) {
  if (!Array.isArray(raw) || raw.length < least || raw.length > most) return null;
  if (!raw.every(isPlace) || new Set(raw).size !== raw.length) return null;
  return [...raw];
}
