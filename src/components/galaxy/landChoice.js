// The two ways down a world bf2-web's engine plays, as the galaxy asks
// between them when you land on it or fly into it (docs/decisions/2026-11-30-
// the-way-down-asks.md; LandChoice.jsx draws it, pages/Galaxy.jsx follows it):
// Battlefront II, the 2017 game in its engine, and the open world, the
// galaxy's own surface of it in free roam. Each side is fetched only once it
// is meant (WANTS: a pointer on it, the keys moved to it, or picked), so the
// open world waits on nothing of Battlefront's and Battlefront on nothing of
// the surface's. Pure; the caller reads the browser.
//
//   landChoice(system, { name, runs }) → { place, first, ways: [{ id, title, about, state, can, to, film }] },
//                                         or null for a world with the one way down
//     name: the world's, as its card has it
//     runs: lib/bf2web/engineSupport's answer for this browser, asked beforeAdapter (no GPU is woken to draw a
//           menu); null where it isn't asked
//     first: the way the keys start on (the open world, in a browser the engine can't run in)
//     can: false for Battlefront in such a browser (it can still be picked: its page says why in full)
//   stepWay(ways, id, step) → the id a step along the row (←/→) comes to, round the ends
//   WANTS → way id → what the page fetches ahead for it ('battlefront' | 'surface')

import { filmFor, tilesFor } from '../../lib/bf2017/films';
import { waysDown } from './gameLevels';

export const WANTS = { battlefront: 'battlefront', world: 'surface' };

export function landChoice(system, { name = null, runs = null } = {}) {
  const down = waysDown(system);
  if (!down) return null;
  const place = name ?? `${system[0].toUpperCase()}${system.slice(1)}`;
  const can = !runs || runs.ok;
  // (the world's own film on both where the game's menu tile isn't published: a card is never bare)
  const world = filmFor({ system });
  return {
    place,
    first: can ? 'battlefront' : 'world',
    ways: [
      {
        id: 'battlefront',
        title: 'Battlefront II',
        about: `The 2017 game’s own ${place}, in its engine: its menu, its bots and its rounds.`,
        state: can ? 'Needs a desktop browser with WebGPU' : `Can’t run in this browser: ${runs.missing[0]}`,
        can,
        to: down.battlefront,
        film: tilesFor('assault')[0] ?? world,
      },
      {
        id: 'world',
        title: 'Open world',
        about: `The galaxy’s own ${place}, in free roam: walk, ride, talk and find things.`,
        state: 'Runs in any browser',
        can: true,
        to: down.world,
        film: world,
      },
    ],
  };
}

export function stepWay(ways, id, step) {
  const i = ways.findIndex((w) => w.id === id);
  return ways[(Math.max(0, i) + step + ways.length) % ways.length].id;
}
