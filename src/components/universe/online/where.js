// Where on the site a pilot is, as the other pilots see it: a page key
// (the universe map is one place whatever's picked on it, and so are the
// roles on the experience page; each of the galaxy's star systems is a place
// of its own, so you meet the pilots in the system you're in, and so is each
// of Middle-earth's chapters, a world of its own to walk, apart from the map),
// checked when it comes in, and named for the roster ("Bree", "Hoth").

import { byPath } from '../universes';
import { GALAXY, SYSTEM_NAMES, inGalaxyFlight, systemOfPath } from '../../galaxy/names';
import { chapter } from '../../middleearth/chapters';
import { hidden } from '../../middleearth/hidden';
import { AWAY, MIDDLE_EARTH, UNIVERSE } from './whereKey';

// (the page keys, which need no names: ./whereKey.js, the shell's)
export { AWAY, UNIVERSE, UNLISTED_WORLDS, cleanWhere, isFlight, ownCorner, whereOf } from './whereKey';

const NAMES = { [AWAY]: 'somewhere else', [UNIVERSE]: 'the universe', [GALAXY]: 'a galaxy far, far away', '/deathstar': 'the Death Star', '/deathstar/inside': 'the Death Star’s corridors', '/projects': 'Projects', '/travel': 'Travel', '/resume': 'the résumé', '/c-137/citadel': 'the Citadel', '/middle-earth/road': 'the Road' };

export function placeName(where) {
  if (!where) return 'somewhere';
  if (NAMES[where]) return NAMES[where];
  if (where.startsWith(`${MIDDLE_EARTH}/`)) {
    const id = where.slice(MIDDLE_EARTH.length + 1);
    return (chapter(id) ?? hidden(id))?.name ?? placeName(MIDDLE_EARTH);
  }
  const sys = systemOfPath(where);
  if (sys) return inGalaxyFlight(where) ? SYSTEM_NAMES[sys] : where.endsWith('/surface') ? `down on ${SYSTEM_NAMES[sys]}` : `the ${SYSTEM_NAMES[sys]} briefing`;
  // (a world, or a Rick and Morty planet's: '/c-137/squanch' is Planet Squanch, not C-137)
  const u = byPath(where);
  if (u) return u.world ?? u.place ?? u.label;
  if (where.startsWith('/projects/')) return 'a project';
  const word = where.slice(1).split('/')[0].replace(/-/g, ' ');
  return word ? word[0].toUpperCase() + word.slice(1) : 'the front door';
}
