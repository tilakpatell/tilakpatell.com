// Which guide a page gets, and what it's called. Small on purpose: the
// corner button needs it from the first page, while what each guide says
// (pages.js) loads with the panel, the first time it opens.

export const GUIDES = {
  '/home': { title: 'Home' },
  '/experience': { title: 'Experience' },
  '/projects': { title: 'Projects' },
  '/project': { title: 'This project' },
  '/resume': { title: 'Résumé' },
  '/contact': { title: 'Contact' },
  '/travel': { title: 'Travel' },
  '/terminal': { title: 'The terminal' },
  '/universe': { title: 'The universe' },
  '/galaxy': { title: 'A galaxy far, far away' },
  '/curve': { title: 'The Central Finite Curve' },
  '/galaxy/surface': { title: 'Down on the surface' },
  '/galaxy/mission': { title: 'Mission briefing' },
  '/deathstar': { title: 'The Death Star' },
  '/deathstar/inside': { title: 'Aboard the Death Star' },
  '/fly': { title: 'Planet flight' }, // planet flight (scripts/flight-island.mjs removes this row)
  '/caribbean': { title: 'The Caribbean' },
  '/invincible': { title: 'Invincible' },
  '/hogwarts': { title: 'Hogwarts' },
  '/middle-earth': { title: 'Middle-earth' },
  '/middle-earth/place': { title: 'A stop on the road' },
  '/middle-earth/road': { title: 'The Road' },
  '/avengers': { title: 'Avengers: Doomsday' },
  '/avengers/citadel': { title: 'The Citadel at the End of Time' },
  '/avengers/compound': { title: 'Avengers HQ' },
  '/scranton': { title: 'Scranton' },
  '/cybertron': { title: 'Cybertron' },
  '/albuquerque': { title: 'Albuquerque' },
  '/c-137': { title: 'Dimension C-137' },
  '/c-137/citadel': { title: 'The Citadel of Ricks' },
  '/c-137/planet': { title: 'A Rick and Morty planet' },
  '/dot-matrix': { title: 'Dot Matrix' },
  '/dot-matrix/64': { title: 'Super Mario 64 on the N64' },
  '/dot-matrix/minecraft': { title: 'Minecraft' },
  '/earth': { title: 'Earth' },
  '/music': { title: 'The music room' },
};

// The deeper paths share their section's guide: every role is Experience,
// every place on the map the universe, every Rick and Morty planet landed on
// from the map one of its own (not C-137's, and not its street's basics).
const RULES = [
  [/^\/(universe(\/.*)?)?$/, '/universe'],
  [/^\/experience\/[^/]+$/, '/experience'],
  [/^\/projects\/[^/]+$/, '/project'],
  [/^\/galaxy\/[^/]+\/surface$/, '/galaxy/surface'],
  [/^\/galaxy\/[^/]+\/mission$/, '/galaxy/mission'],
  [/^\/galaxy\/[^/]+$/, '/galaxy'],
  [/^\/fly\/[^/]+$/, '/fly'], // planet flight
  [/^\/middle-earth\/road$/, '/middle-earth/road'], // (the Road is a ride of its own, not a place on it)
  [/^\/middle-earth\/[^/]+$/, '/middle-earth/place'],
  [/^\/avengers\/compound\/[^/]+$/, '/avengers/compound'], // a building's game opens over the compound, so it's the compound's guide
  [/^\/c-137\/(?!citadel$)[a-z0-9-]+$/, '/c-137/planet'],
];

export const guideKeyFor = (pathname) => (GUIDES[pathname] ? pathname : (RULES.find(([re]) => re.test(pathname))?.[1] ?? null));

// { key, title } for a path, or null
export function guideMeta(pathname) {
  const key = guideKeyFor(pathname);
  return key ? { key, ...GUIDES[key] } : null;
}
