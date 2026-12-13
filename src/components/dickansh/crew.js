// Who walks the picture hall: the visitor's own crew from the universe. The
// ship they fly there has two who step out of it (the cruiser's Rick and
// Morty, the RV's Walt and Jesse, the Falcon's Chewie and Han, the X-wing's
// Luke and Artoo), and they walk the hall as one of the two, in the figure
// and the looks the universe's landing draws them in (universe/shared/cast.js,
// loaded lazily: it's heavy). A friend is drawn as who they say they are, in
// the look they sent.
//
// createCrew({ load, person }) → { mine() → Promise<{ party, index, id, look }>,
//   make(id, look) → Promise<{ fig, spec }> }
// (person(look) → a fig of yourself, or null: the site's own people; one of
// them also stands in for a crew whose model won't load, before the
// universe's built stand-in, which only Artoo is by design)
// `look` is the wardrobe's, for the four it dresses (Rick, Morty, Walt,
// Jesse): mine() reads the one kept here, make() draws the one it's given.
// A fig is the universe's: { model (in the map's units, facing +z), bones,
//   update(dt, move, motion), after?, loco?, dispose }.
//
// Past the ship's two there's a third: yourself (YOU), one of the site's own
// people (lib/three/folk.js) in the look you've chosen ({ body, shirt, legs }
// by ids, kept as LOOK_KEY and sent as it is; a friend's is read by folk's
// readLook, so only its ids are believed). WHO_KEY says which: 0, 1, or 2
// for yourself. nextWho(mine) → what WHO_KEY is to be for the next one along.

import * as THREE from 'three';
import { local } from '../../lib/hooks';
import { FOLK, createPerson, readLook } from '../../lib/three/folk';
import { METRE } from '../universe/shared/foot';

export const WHO_KEY = 'tp-dickansh-who'; // which of the ship's two you walk as: 0 or 1, or 2: yourself
export const LOOK_KEY = 'tp-dickansh-look'; // how you look as yourself
export const YOU = { id: 'you', name: 'Yourself' };
export const FIRST_LOOK = { body: 'man', shirt: 'red', legs: 'navy' };
export const myLook = () => readLook(local.get(LOOK_KEY)) ?? FIRST_LOOK;
export const nextWho = (mine) => {
  const k = (mine.index + 1) % mine.party.length;
  return mine.party[k].id === YOU.id ? 2 : k;
};

// one of the site's people, as the universe's figures are: in the map's
// units, facing +z, a walk and a run from how fast it goes
async function personFigure(look) {
  const p = createPerson({ who: look.body, look, seed: 5 });
  if (!(await p.ready)) {
    p.dispose();
    return null;
  }
  const model = new THREE.Group();
  model.scale.setScalar(METRE);
  model.add(p.group);
  return {
    model,
    update: (dt, move, motion) => p.update(dt, Math.abs(motion?.speed ?? 0) / METRE),
    dispose: () => p.dispose(),
  };
}
const LOOK_MAX = 800; // characters of a look off the wire: more is no look

// a friend's look as it came: an object small enough to be one, or none
export const lookOffWire = (look) => {
  try {
    return look && typeof look === 'object' && !Array.isArray(look) && JSON.stringify(look).length <= LOOK_MAX ? look : null;
  } catch {
    return null;
  }
};

export function createCrew({ load = () => import('../universe/shared/cast'), person = personFigure } = {}) {
  let ready = null;
  let cast = null;
  const face = () => (ready ??= load());
  // (whose look a spec wears, as the wardrobe names them)
  const wearer = (spec) => spec.src?.meshy ?? spec.id;
  const specOf = (f, id) => Object.values(f.PARTY).flat().find((s) => s.id === id) ?? null;

  return {
    async mine() {
      const f = await face();
      const kind = f.parseShip(local.get(f.SHIP_KEY)) ?? 'falcon';
      const party = f.PARTY[kind] ?? f.PARTY.falcon;
      const list = [...party.map((s) => ({ id: s.id, name: s.name })), YOU];
      const kept = local.get(WHO_KEY, 0);
      if (kept === 2) return { party: list, index: list.length - 1, id: YOU.id, look: myLook() };
      const index = kept === 1 && party[1] ? 1 : 0;
      const spec = party[index];
      // (the look kept in this browser for one the wardrobe dresses: the cruiser's two and the RV's)
      return { party: list, index, id: spec.id, look: f.lookFor(wearer(spec), null) };
    },
    async make(id, look = null) {
      if (id === YOU.id) {
        const wear = readLook(look) ?? FIRST_LOOK;
        const fig = await person(wear).catch(() => null);
        if (fig) return { fig, spec: { id: YOU.id, name: YOU.name, tall: FOLK[wear.body].h } };
        // (and if the person won't load, the universe's Han, as for anyone it doesn't know)
      }
      const f = await face();
      // (someone the universe doesn't know: Han, as its own landing stands one in)
      const spec = specOf(f, id) ?? f.PARTY.falcon[1];
      let fig = null;
      try {
        if (spec.src?.meshy) {
          cast ??= f.crewCast();
          await cast.load(null, [spec.src.meshy]).catch(() => {});
        }
        // (in the look handed in, and never in what this browser keeps: a friend
        // who sent none is as the show has them, not as you dressed yours)
        fig = await f.loadCrewFigure(spec, cast, { [wearer(spec)]: look });
      } catch {
        fig = null;
      }
      if (!fig?.model && spec.src?.built !== 'artoo') {
        // (one whose model won't load, here or on the way (the game's people are
        // the bucket's alone): one of the site's own people in your look, as
        // the party's crowd is drawn, rather than the universe's blocky stand-in)
        const wear = readLook(look) ?? myLook();
        const own = await person(wear).catch(() => null);
        if (own) return { fig: own, spec: { ...spec, tall: FOLK[wear.body].h } };
      }
      if (!fig?.model) fig = f.builtFigure({ ...spec, src: { built: spec.id === 'artoo' ? 'artoo' : 'han' } });
      return { fig, spec };
    },
  };
}
