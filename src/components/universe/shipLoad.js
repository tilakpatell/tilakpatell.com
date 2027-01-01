// The ship you fly's own model, made ahead (./shipSpares.js): the C-137
// page's cruiser with its crew sat in it, or the X-wing's, the Falcon's or
// the RV's model, the stand-in's to take over from. The page asks for it as
// soon as it knows the ship (UniverseMap.jsx, beside the map's own code
// coming, and again as the cockpit seats you in another), and scene.js's
// setShip takes it; one taken is never made twice, and the cruiser's
// models are fetched and parsed once for the page's life (cruiser3dCore's
// cast), so a change of ship and back, or a second visit, makes only the
// copies. One made ahead and never taken waits for the next visit: it has
// sent nothing to the graphics chip.
//
// shipAhead(kind)   one made ahead, if it has a model and none is coming
// takeShip(kind, level?) → Promise<{ group, … } (the cruiser's) | Object3D (a model) | null>
// crewLooks() → the crew's looks as the wardrobe has them now (the cruiser wears them; the entry
//   cutscene's worker, which has no storage, is handed them: scene.js's shipDress)

import { atPriority } from '../../lib/assetLoad';
import { local } from '../../lib/hooks';
import { LOOK_KEY, readLooks } from '../rickmorty/wardrobe/looks';
import { heroFile, loadHeroModel } from './heroModel';
import { CREW_INK, LENGTH, SHIP_MODELS } from './shipModelsCore';
import { createSpares } from './shipSpares';
import { plateHull } from '../../lib/three/hullSurface';
import { ASTRA } from '../../lib/three/filmTone';

// (its files ahead of the planets' maps in the site's pool, lib/assetLoad:
// it's what the first frame is waited on for, and what's looked at)
const SHIP_PRIORITY = 4;

// A detail change between visits must not hand out the other size of the Falcon.
const spareKey = (kind, level) => kind === 'cruiser' ? kind : heroFile(kind, SHIP_MODELS[kind], level);
const spares = createSpares({
  build(file) {
    // the C-137 page's cruiser, crew aboard; its ink drawn to the map's
    // scale (it's 2.7 across there, LENGTH here), theirs finer (they're drawn big)
    if (file === 'cruiser') return import('../rickmorty/cruiser3d').then((m) => atPriority(SHIP_PRIORITY, () => m.buildCruiser({ ink: LENGTH / 2.7, crewInk: CREW_INK, fine: true, keep: true })));
    return file ? atPriority(SHIP_PRIORITY, () => loadHeroModel(file, { plate: (hull) => plateHull(hull, { white: ASTRA.exposure }), white: ASTRA.exposure, turrets: true })) : null;
  },
});

export const shipAhead = (kind) => spares.want(spareKey(kind));

export const crewLooks = () => readLooks(local.get(LOOK_KEY));

export const takeShip = (kind, level) =>
  spares.take(spareKey(kind, level)).then((made) => {
    performance.mark?.('universe:ship-made', { detail: kind }); // (scripts/ship-load-check.mjs: built, before its shaders)
    // (made ahead, perhaps a visit ago: the crew in the wardrobe's looks as they are now)
    Promise.resolve(made?.setLooks?.(crewLooks())).catch(() => {});
    return made;
  });
