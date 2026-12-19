// Your own ship's decks, made for the dock (../places/dockScene.js) as a home station's are
// (../places/homeDock.js's buildHome): the plan made solid by the rooms library, the kit stood on it
// (kitScene.js), and its lamps (../places/homeLamps.js on the deck's own rows). Which ships have decks to
// walk is index.js's DECKS: the Star Destroyer alone.
//
//   PLANS: { [ship kind]: { deck, lights, grade, lift } }, a row for every one of DECKS
//   buildShip(station, { tier }) → { layout, inside, lamps, spots, solids, ready, boardAt, stepOut, reflect } | null
//     boardAt: { x, z, reach }, where E takes the turbolift back up; stepOut: 0, you stand where the lift leaves you;
//     reflect({ renderer, scene, stride }) → what the deck reflects: deckProbe.js's cube of the room you stand in and the
//     deck's own mirror (floorMirror.js); null where there is no renderer for them. stride: a face every so many
//     steps (1 here: the dock takes its first cube whole, six steps in one go, ../places/dockScene.js; the tour's
//     deck, tourDeck.js, steps once a frame and asks for deckProbe.js's PROBE.stride)
//   lamps: the pool's shadow spots (../places/homeLamps.js) and the kit's lit faces as panels of light (deckLights.js)

import { buildLayout } from '../../../lib/rooms/layout';
import { createHomeLamps } from '../places/homeLamps';
import { DECK, FIXTURES, GRADE, HANGAR_DOOR, LIFT_DOOR, LIGHTS, levelOf } from './destroyer';
import { createDeckLights } from './deckLights';
import { createFloorMirror } from './floorMirror';
import { createDeckProbe } from './deckProbe';
import { DECKS } from './index';
import { createShipInside } from './kitScene';
import { briefingHoloAnchor, createCommandHolo } from './commandHolo';

export const PLANS = Object.freeze({
  destroyer: Object.freeze({ deck: DECK, lights: LIGHTS, grade: GRADE, lift: LIFT_DOOR, fixtures: FIXTURES, hangar: HANGAR_DOOR }),
});

const SOFT = Object.freeze({ radius: 5, samples: 16, bias: -0.0006, normalBias: 0.02 });
// (nothing aboard is set out by homePlan.js: no props, panels or spots of a home station's)
const NOTHING = Object.freeze({ props: [], panels: [], spots: [], solids: [] });

export function buildShip(station, { tier = 'high', inside: opts = {} } = {}) {
  const ship = PLANS[station?.ship];
  const glow = DECKS[station?.ship]?.glow;
  if (!ship) return null;
  const layout = buildLayout(ship.deck);
  const level = levelOf(tier); // (every level has the lamps, a shadow and the reflections: fewer, smaller)
  const inside = createShipInside(layout, { tier, ...(opts.load ? { load: opts.load } : {}), ...(opts.forget ? { forget: opts.forget } : {}) });
  const spots = createHomeLamps({ id: station.ship, lights: ship.lights, grade: ship.grade }, { tier, glow, plan: ship.deck, things: NOTHING, pool: { spots: level.spots, points: 0, shadow: true }, shadowSize: level.shadow });
  inside.root.add(spots.root);
  // (your shadow's edge soft, as a panel of light leaves it: the pool's caster is a spot)
  spots.pool.traverse((l) => {
    if (!l.isSpotLight || !l.castShadow) return;
    l.shadow.radius = SOFT.radius;
    l.shadow.blurSamples = SOFT.samples;
    l.shadow.bias = SOFT.bias;
    l.shadow.normalBias = SOFT.normalBias;
  });
  // the kit's lit faces, as panels of light (deckLights.js), handed out with the pool's spots and dark with them
  const panels = createDeckLights(ship.fixtures, { count: level.panels });
  inside.root.add(panels.root);
  // Live 3D tactical battle hologram above the Briefing room’s holotable pedestal (commandHolo.js).
  const holoAnchor = briefingHoloAnchor(ship.deck);
  const holo = createCommandHolo({ anchor: holoAnchor, tier });
  inside.attach?.(holoAnchor.room, holo.root);
  const lamps = {
    ...spots,
    update(dt, me, shows, said) {
      spots.update(dt, me, shows, said);
      panels.update(me, shows);
    },
    dispose() {
      holo.dispose();
      panels.dispose();
      spots.dispose();
    },
  };
  const reflect = ({ renderer, scene, stride = 1 }) => {
    const probe = createDeckProbe({ renderer, scene, layout, size: level.cube, stride });
    if (!probe) return null;
    probe.fit(inside.root);
    // (and the deck its own mirror, read where the room's cube was: after the box, which it falls back to)
    const deck = inside.deck();
    const mirror = deck.material ? createFloorMirror({ y: deck.y, level: tier }) : null;
    if (mirror) {
      mirror.teach(deck.material);
      for (const m of deck.meshes) mirror.watch(m);
    }
    return {
      get texture() {
        return probe.texture;
      },
      // (a cube part taken: the deck asks for frames till it is in, deckProbe.js's)
      get busy() {
        return probe.busy;
      },
      step: (at) => probe.step(at),
      dispose() {
        mirror?.dispose();
        probe.dispose();
      },
    };
  };
  const { x, z } = ship.hangar;
  const stops = [
    { id: 'hangar', kind: 'shipLift', room: 'spur', x, z, px: x, pz: z - 0.7, sign: 'Hangar lift' },
    { id: 'holotable', kind: 'commandHolo', room: holoAnchor.room, x: holoAnchor.standX, z: holoAnchor.standZ, px: holoAnchor.x, pz: holoAnchor.z, sign: 'Tactical hologram' },
  ];
  return { layout, inside, lamps, holo, holoAnchor, spots: stops, solids: [], ready: inside.ready, boardAt: ship.lift, stepOut: 0, reflect };
}
