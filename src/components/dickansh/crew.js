// Who walks the picture hall: the visitor's own crew from the universe. The
// ship they fly there has two who step out of it (the cruiser's Rick and
// Morty, the RV's Walt and Jesse, the Falcon's Chewie and Han, the X-wing's
// Luke and Artoo), and they walk the hall as one of the two, in the figure
// and the looks the universe's landing draws them in (universe/shared/cast.js,
// loaded lazily: it's heavy). A friend is drawn as who they say they are, in
// the look they sent.
//
// createCrew({ load }) → { mine() → Promise<{ party, index, id, look }>,
//   make(id, look) → Promise<{ fig, spec }> }
// A fig is the universe's: { model (in the map's units, facing +z), bones,
//   update(dt, move, motion), after?, loco?, dispose }.

import { local } from '../../lib/hooks';

export const WHO_KEY = 'tp-dickansh-who'; // which of the ship's two you walk as: 0 or 1
const LOOK_MAX = 800; // characters of a look off the wire: more is no look

// a friend's look as it came: an object small enough to be one, or none
export const lookOffWire = (look) => {
  try {
    return look && typeof look === 'object' && !Array.isArray(look) && JSON.stringify(look).length <= LOOK_MAX ? look : null;
  } catch {
    return null;
  }
};

export function createCrew({ load = () => import('../universe/shared/cast') } = {}) {
  let ready = null;
  let cast = null;
  const face = () => (ready ??= load());
  const specOf = (f, id) => Object.values(f.PARTY).flat().find((s) => s.id === id) ?? null;

  return {
    async mine() {
      const f = await face();
      const kind = f.parseShip(local.get(f.SHIP_KEY)) ?? 'falcon';
      const party = f.PARTY[kind] ?? f.PARTY.falcon;
      const index = local.get(WHO_KEY, 0) === 1 && party[1] ? 1 : 0;
      const spec = party[index];
      return { party: party.map((s) => ({ id: s.id, name: s.name })), index, id: spec.id, look: spec.src?.meshy ? f.lookFor(spec.src.meshy, null) : null };
    },
    async make(id, look = null) {
      const f = await face();
      // (someone the universe doesn't know: Han, as its own landing stands one in)
      const spec = specOf(f, id) ?? f.PARTY.falcon[1];
      let fig = null;
      try {
        if (spec.src?.meshy) {
          cast ??= f.crewCast();
          await cast.load(null, [spec.src.meshy]).catch(() => {});
        }
        // (a look handed in is theirs; with none, the cast's two wear what's kept in this browser)
        fig = await f.loadCrewFigure(spec, cast, look && spec.src?.meshy ? { [spec.src.meshy]: look } : null);
      } catch {
        fig = null;
      }
      if (!fig?.model) fig = f.builtFigure({ ...spec, src: { built: spec.id === 'artoo' ? 'artoo' : 'han' } });
      return { fig, spec };
    },
  };
}
