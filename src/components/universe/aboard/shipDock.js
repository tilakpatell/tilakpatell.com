// Your own ship's decks, made for the dock (../places/dockScene.js) as a home station's are
// (../places/homeDock.js's buildHome): the plan made solid by the rooms library, the kit stood on it
// (kitScene.js), and its lamps (../places/homeLamps.js on the deck's own rows). Which ships have decks to
// walk is index.js's DECKS: the Star Destroyer alone.
//
//   PLANS: { [ship kind]: { deck, lights, grade } }, a row for every one of DECKS
//   buildShip(station, { tier }) → { layout, inside, lamps, spots, solids, ready, board, stepOut } | null

import { buildLayout } from '../../../lib/rooms/layout';
import { createHomeLamps } from '../places/homeLamps';
import { DECK, GRADE, LIGHTS } from './destroyer';
import { DECKS } from './index';
import { createShipInside } from './kitScene';

export const PLANS = Object.freeze({
  destroyer: Object.freeze({ deck: DECK, lights: LIGHTS, grade: GRADE }),
});

// (nothing aboard is set out by homePlan.js: no props, panels or spots of a home station's)
const NOTHING = Object.freeze({ props: [], panels: [], spots: [], solids: [] });

export function buildShip(station, { tier = 'high', inside: opts = {} } = {}) {
  const ship = PLANS[station?.ship];
  const glow = DECKS[station?.ship]?.glow;
  if (!ship) return null;
  const layout = buildLayout(ship.deck);
  const inside = createShipInside(layout, { tier, ...(opts.load ? { load: opts.load } : {}), ...(opts.forget ? { forget: opts.forget } : {}) });
  const lamps = createHomeLamps({ id: station.ship, lights: ship.lights, grade: ship.grade }, { tier, glow, plan: ship.deck, things: NOTHING });
  inside.root.add(lamps.root);
  // (board: how near the turbolift's door its prompt comes up; stepOut: you stand where the lift leaves you)
  return { layout, inside, lamps, spots: [], solids: [], ready: inside.ready, board: 1.9, stepOut: 0 };
}
