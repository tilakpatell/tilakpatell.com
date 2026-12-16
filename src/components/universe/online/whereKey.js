// Where on the site a pilot is, as a page key: the part of ./where.js that
// needs no place's name, so the shell (OnlineProvider.jsx, useOnline.js,
// handheld/rules.js) has it without Middle-earth's road and chapters, which
// only naming a place for the roster needs. ./where.js says the rest.

import { inGalaxyFlight } from '../../galaxy/names';

export const UNIVERSE = '/universe';
// a page that isn't on any map says so to no one: the other pilots see
// "somewhere else", with no way to follow
export const AWAY = '/away';
export const UNLISTED_WORLDS = new Set(['/dickansh', '/tatooine']);
export const MIDDLE_EARTH = '/middle-earth';

export function whereOf(pathname) {
  if (pathname === '/' || pathname.startsWith('/universe')) return UNIVERSE;
  if (UNLISTED_WORLDS.has(pathname)) return AWAY;
  if (pathname.startsWith(MIDDLE_EARTH)) {
    const place = pathname.slice(MIDDLE_EARTH.length).split('/')[1];
    return place ? `${MIDDLE_EARTH}/${place}` : MIDDLE_EARTH;
  }
  if (pathname.startsWith('/experience')) return '/experience';
  // a building's game opens over the compound, so the others still see you at
  // Avengers HQ (gone indoors), and the roster doesn't say you left each time a
  // game opens; matched here because universe/ may not import avengers/world/links.js
  // (the compound is /avengers/compound; the fandom's page, /avengers, is its own place)
  if (pathname.startsWith('/avengers/compound/')) return '/avengers/compound';
  return pathname;
}

// somewhere you fly (the universe map, or a system in the galaxy): the other
// pilots there are ships, not pointers on a page
export const isFlight = (where) => where === UNIVERSE || inGalaxyFlight(where);

// a page that draws who's online itself, in its own corner (Universe.jsx,
// Galaxy.jsx, GalaxySurface.jsx): the site leaves it to them
export const ownCorner = (where) => isFlight(where) || /^\/galaxy\/[a-z0-9-]+\/surface$/.test(where ?? '');

// a page key as it came in, or null if it isn't one
export function cleanWhere(raw) {
  if (typeof raw !== 'string' || raw.length > 64 || !/^\/[a-z0-9/-]*$/.test(raw)) return null;
  return raw;
}
