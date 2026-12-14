// The ship you fly, dressed: its stand-in built, its plumes put on it, the
// parts fitted in the hangar bolted on, the paint job worn, and its own model
// taken, taught the paint, readied and mounted over the stand-in when it
// comes. The universe map did all this in scene.js’s setShip; the entry
// cutscene draws the same ship in a Web Worker over its film, and the owner
// wants it no different there. So both dress it here, with the same calls in
// the same order, and the map keeps what is its own (the stats, the guns’
// rounds, the cockpit, the swap’s flare, lib/shipReady, the marks).
//
// Nothing here reads storage, device() or the page: a worker has none of
// them. What they would give is handed in (the paint and the parts, the
// crew’s looks, the detail level), and so are the model’s taking and its
// readying, which differ between the map and the worker.
//
//   HERO_MAPS: the map’s textures a built hull wears (the plates and the hull’s)
//   shipMaps(level) → Promise<those textures at that detail level>
//   createPlumes({ parent, small }) → { engines, exhaust }: every ship’s engine
//     flames, as one draw, and the one you fly’s exhaust (engines.js, shipExhaust.js)
//   hasModel(kind) → whether a model comes to take over from its stand-in
//   readyShip({ kind, model, take, prepare, wanted, looks? }) → Promise<{ made } | { none } | null>:
//     the model taken, dressed in `model`’s paint and readied, while wanted()
//   goneShip(made) → lets go of a model taken and not mounted
//   dressShip({ kind, T, build, loadout, tiers, looks?, exhaust, take, prepare, ahead?, place?, wanted? }) →
//     { model, paint(loadout, tiers?), outfit(loadout, tiers), ready: Promise<{ made } | { none } | null>,
//     dispose() }
//     take(kind): shipLoad.js’s takeShip, or the worker’s own
//     prepare(root): the model’s pictures sent and its shaders made (a promise)
//     looks: the crew’s, for the cruiser to wear, put on before it is readied (none: those the take gave it)
//     ahead: { model, made }, a stand-in built and readied ahead (the map’s, as the
//       cockpit seats you: scene.js’s onBoard), worn instead of a new one
//     place(model): the stand-in put where it flies, before its plumes go on
//     wanted(): whether a model that comes now is still to be mounted (the map’s always is; the
//       cutscene’s only till its scene begins: it never swaps a hull on screen), let go if not
//     ready settles once the model is mounted over the stand-in, or refused; dispose() lets
//     the ship go (its tree is the caller’s to free, as the map does)
//   A caller done with a ship takes its plumes off it too, exhaust.mount(null, null),
//   as well as dispose(): the map’s setShip does, and so does the cutscene’s worker.

import { disposeTree } from '../../lib/three/renderer';
import { createEngines } from './engines';
import { paintById } from './paint';
import { loadTextures } from './planetMaps';
import { createShipExhaust } from './shipExhaust';
import { SHIP_MODELS, buildShip } from './shipModels';

export const HERO_MAPS = ['plates', 'plates-normal', 'plates-rough', 'hull', 'hull-normal', 'hull-rough'];

// (the level handed in: a worker can’t ask the device for its own)
export const shipMaps = (level) => loadTextures({ level, only: HERO_MAPS });

export function createPlumes({ parent, small }) {
  const engines = createEngines({ parent, steps: small ? 8 : 18 }); // (a flame’s samples along each line of sight: fewer on a weak device)
  const exhaust = createShipExhaust({ parent, engines, small });
  return { engines, exhaust };
}

export const hasModel = (kind) => Boolean(SHIP_MODELS[kind] || kind === 'cruiser');
// (the X-wing’s, the Falcon’s or the RV’s a copy of the file, the cruiser the C-137 page’s, crew aboard)
const shipRoot = (kind, made) => (kind === 'cruiser' ? made.group : made);
export const goneShip = (made) => {
  made.dispose?.();
  disposeTree(made.group ?? made, { keepShared: true });
};

// a ship’s model taken, dressed in `model`’s paint (the stand-in it’s for),
// its pictures sent and its shaders made, while `wanted()`: { made }, { none }
// (no model to come), or null (gone)
export const readyShip = ({ kind, model, take, prepare, wanted, looks }) =>
  take(kind)
    .then((made) => {
      if (!made) return { none: true };
      if (!wanted()) {
        goneShip(made);
        return null;
      }
      const ready = () => {
        const root = model.dress(shipRoot(kind, made));
        return Promise.resolve(prepare(root)).then(() => ({ made }));
      };
      // (the map’s take, shipLoad.js’s, puts the wardrobe’s looks on itself and hands in none, and
      // goes straight on; a worker’s finds no wardrobe in storage, so the page’s are handed in, and
      // worn before the model is dressed and readied, so the crew it shows are the ones warmed)
      if (looks === undefined) return ready();
      return Promise.resolve(made.setLooks?.(looks))
        .catch(() => {})
        .then(() => {
          if (wanted()) return ready();
          goneShip(made);
          return null;
        });
    })
    .catch(() => null);

export function dressShip({ kind, T, build = null, loadout, tiers = null, looks, exhaust, take, prepare, ahead = null, place = null, wanted = () => true }) {
  const model = ahead?.model ?? buildShip(kind, T, { build });
  place?.(model); // (in its space before its plumes are, and its time marked there, as setShip always had it)
  exhaust.mount(kind, model);
  let worn = tiers; // (the tiers that show, as last fitted: the engines’ glow goes by them)
  // the parts fitted (outfit.js’s loadout) and their own plumes (a booster’s, a racing pipe’s)
  const outfit = (next, nextTiers) => {
    worn = nextTiers;
    const mods = model.outfit(next, nextTiers); // (and the tiers that show: ships/looks.js)
    exhaust.fit(mods);
    return mods;
  };
  // a paint job (paint.js), on its hull and in its engines’ glow and exhaust
  const paint = (next, nextTiers = worn) => {
    const coat = paintById(next.paint);
    model.paint(coat);
    exhaust.paint(coat.glow, nextTiers?.engines);
  };
  outfit(loadout, tiers);
  paint(loadout);
  let gone = false;
  // a garage build is whole as it is: no model to load over it
  const readying = ahead?.made ?? (build || !hasModel(kind) ? Promise.resolve({ none: true }) : readyShip({ kind, model, take, prepare, looks, wanted: () => !gone && wanted() }));
  // a readied model mounted over its stand-in, if that’s still the ship
  const ready = readying.then((r) => {
    if (!r?.made) return r ?? null;
    const { made } = r;
    const cruiser = kind === 'cruiser';
    const extra = cruiser ? { update: made.update, drive: made.drive, dispose: made.dispose, ownGlow: true, tint: made.tint, setLooks: made.setLooks } : undefined;
    if (gone || !wanted() || !model.mount(shipRoot(kind, made), extra)) {
      goneShip(made);
      return null;
    }
    exhaust.mounted(cruiser ? made.engines : undefined);
    return { made };
  });
  return {
    model,
    paint,
    outfit,
    ready,
    dispose() {
      gone = true;
      model.dispose();
    },
  };
}
