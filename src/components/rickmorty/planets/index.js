// The Rick and Morty sector's big planets, as worlds on the galaxy's surface
// engine (galaxy/surface/): one raw site each (./sites/<id>.js, data on the
// galaxy's site shape), made whole by its siteFrom and named as the
// universe map names it. pages/RmPlanet.jsx opens ./RmSurface.jsx for these
// and C-137's RmWorld for the rest (destinations.js's BIG, which the test
// holds to this book).

import { siteFrom } from '../../galaxy/surface/sites';
import { byId } from '../../universe/universes';
import { SITE as birdworld } from './sites/birdworld';
import { SITE as cronenberg } from './sites/cronenberg';
import { SITE as gazorpazorp } from './sites/gazorpazorp';
import { openRange } from './sites/gazorpRange';
import { LINES } from './lines';
import { RM_JOBS } from './jobs';
import { layersOf, secondsOf, weatherOf } from '../air';

export const PLANET_SITES = { gazorpazorp: openRange(gazorpazorp), birdworld, cronenberg };

// the show's portal green: the planets' accent on the compass and the HUD
export const ACCENT = '#8dff5a';

export const isBigPlanet = (id) => Object.hasOwn(PLANET_SITES, id);

// a planet's places that are achievements once found ({ planet: { place:
// achievement } }: Gazorpazorp's gate was C-137's, before the surface took
// the planet over), and the ones `found` has earned
export const PLANET_ACHIEVE = { gazorpazorp: { gate: 'gazorp' } };
// (and a quest that is one once done: Earth C-137's shovel, taken to Beth, was C-137's `cronenberg`)
export const QUEST_ACHIEVE = { cronenberg: { cronenberg: 'cronenberg' } };
export const planetAchievements = (id, found, done = []) => [...found.map((p) => PLANET_ACHIEVE[id]?.[p]), ...done.map((q) => QUEST_ACHIEVE[id]?.[q])].filter(Boolean);

export function planetSite(id, { mission = false } = {}) {
  if (!isBigPlanet(id)) return null;
  // The timed Dust Wall run keeps the compact course and its original loading cost.
  const raw = mission && id === 'gazorpazorp' ? gazorpazorp : PLANET_SITES[id];
  // (Rick and Morty climbing out say the planet's landing lines, ./lines.js, unless the site has its own)
  // (and the cruiser's board of odd jobs in the planets' kinds and words: ./jobs.js)
  const out = raw.lines?.out ?? LINES[id]?.landing;
  // (its weather is the forecast's, by the wall clock: ../air.js says what the world wears, the engine's
  // airNow.js draws it by the hour; a mission keeps the weather it was timed under)
  const air = mission ? {} : { weather: layersOf(id), forecast: (ms) => weatherOf(id, secondsOf(ms)) };
  return siteFrom({ ...raw, ...air, ...(out ? { lines: { ...raw.lines, out } } : {}), jobs: RM_JOBS }, id, { name: byId(id)?.label ?? id, accent: ACCENT });
}

// a planet's mission (the galaxy's mission shape: missions/index.js), by
// planet; played at ?mission=<its id>, its best run kept in tp-rm-missions.
// Gazorpazorp's: round the dry riverbed on the rock sled and back to the
// cruiser before a wall of dust lands on it (a quest mission: the galaxy's
// Lothal starmap is the pattern); its start told by nobody, its end in the
// planet's own won and lost lines (./lines.js).
const MISSIONS = {
  gazorpazorp: {
    id: 'dustwall',
    system: 'gazorpazorp',
    kind: 'quest',
    name: 'The dust wall',
    ride: 'rocksled',
    start: [8, -4],
    yaw: -0.46, // (toward the first gate, up the riverbed)
    stars: [42, 52],
    site: { weather: [{ kind: 'sand', count: 2400 }], fog: { color: '#d07a54', density: 0.0024 } },
    ends: {
      won: 'Out from under the dust',
      lost: 'The dust wall caught the sled',
      why: { time: 'The dust wall rolled over the sled before it got back to the cruiser.', down: 'Thrown from the sled, and the dust closed in.' },
    },
    lines: {
      start: { cruiser: [[null, 'A wall of red dust is coming over the dunes. Round the riverbed and back to the cruiser before it lands.']] },
      won: LINES.gazorpazorp.won,
      lost: LINES.gazorpazorp.lost,
    },
    quest: {
      id: 'mission-dustwall',
      name: 'The dust wall',
      steps: [
        {
          type: 'race',
          ride: 'rocksled',
          // up the riverbed north, round under the south mesa and back down to the cruiser
          gates: [[30, 40], [70, 110], [40, 190], [-40, 220], [-90, 160], [-120, 60], [-80, -20], [-20, -30], [8, -4]],
          r: 10,
          time: 60,
          text: 'Round the riverbed and back to the cruiser before the dust lands',
        },
      ],
    },
  },
};
export const planetMission = (id) => MISSIONS[id] ?? null;
