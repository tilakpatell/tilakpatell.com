// Your own ship's decks, made for the dock (../places/dockScene.js) as a home station's are
// (../places/homeDock.js's buildHome): the plan made solid by the rooms library, the kit stood on it
// (kitScene.js), and its lamps (../places/homeLamps.js on the deck's own rows). Which ships have decks to
// walk is index.js's DECKS: the Star Destroyer alone.
//
//   PLANS: { [ship kind]: { deck, lights, grade, lift } }, a row for every one of DECKS
//   buildShip(station, { tier }) → { layout, inside, lamps, spots, solids, ready, boardAt, stepOut, reflect } | null
//     boardAt: { x, z, reach }, where E takes the turbolift back up; stepOut: 0, you stand where the lift leaves you;
//     reflect({ renderer, scene }) → deckProbe.js's probe of the room you stand in, or null where there is none

import { buildLayout } from '../../../lib/rooms/layout';
import { createHomeLamps } from '../places/homeLamps';
import { DECK, GRADE, LIFT_DOOR, LIGHTS, levelOf } from './destroyer';
import { createDeckProbe } from './deckProbe';
import { DECKS } from './index';
import { createShipInside } from './kitScene';

export const PLANS = Object.freeze({
  destroyer: Object.freeze({ deck: DECK, lights: LIGHTS, grade: GRADE, lift: LIFT_DOOR }),
});

// (nothing aboard is set out by homePlan.js: no props, panels or spots of a home station's)
const NOTHING = Object.freeze({ props: [], panels: [], spots: [], solids: [] });

export function buildShip(station, { tier = 'high', inside: opts = {} } = {}) {
  const ship = PLANS[station?.ship];
  const glow = DECKS[station?.ship]?.glow;
  if (!ship) return null;
  const layout = buildLayout(ship.deck);
  const level = levelOf(tier); // (every level has the lamps, a shadow and the reflections: fewer, smaller)
  const inside = createShipInside(layout, { ...(opts.load ? { load: opts.load } : {}), ...(opts.forget ? { forget: opts.forget } : {}) });
  const lamps = createHomeLamps({ id: station.ship, lights: ship.lights, grade: ship.grade }, { tier, glow, plan: ship.deck, things: NOTHING, pool: { spots: level.spots, points: 0, shadow: true }, shadowSize: level.shadow });
  inside.root.add(lamps.root);
  const reflect = ({ renderer, scene }) => {
    const probe = createDeckProbe({ renderer, scene, layout, size: level.cube });
    probe?.fit(inside.root);
    return probe;
  };
  return { layout, inside, lamps, spots: [], solids: [], ready: inside.ready, boardAt: ship.lift, stepOut: 0, reflect };
}
