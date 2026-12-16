// The ship you fly round the map, whole, for a world that is not the map:
// the same hull, in the paint picked in the hangar, and its own model
// mounted over the stand-in when it comes. scene.js's setShip does this for
// the map itself, with all that flies with a ship there (its plumes, its
// guns, the cockpit's flash); this is the ship alone, as scene.js builds it,
// for the planet flight to fly down a world's sky and park on its ground.
//
// The model is the map's own file, taken plainly (takePlain): the X-wing's,
// the Falcon's and the RV's as they are, and the cruiser, crew aboard, from
// rickmorty's face in its plain paint, where the map's (shipLoad.js) comes
// down a toon ramp with a line round it. A world of one art that is not the
// toon's draws it lit as everything else there is (docs/health/RULES.md).
//
// The tiers that show (ships/looks.js) are the wallet's: read here they
// would bring the whole economy with them, so the ship wears its Mk I look.
//
// heroKind(store) → which ship the visitor flies ('falcon' with none picked)
// heroFit(kind, saves) → { loadout, paint }: the paint job, from the yard's saves
//   (shipyard/yardPage.js's readSaves)
// HERO_MAPS: the map's textures a built hull wears (the plates and the hull's), lent on
//   from ./shipDress.js, which a worker can import (this file reaches the page)
// takePlain(kind) → Promise<the cruiser ({ group, … }) | a model | null>
// loadHeroShip({ kind, saves, textures, build, take, ready }) → Promise<{ kind, group (nose along
//   −z, LENGTH long), length, whole: Promise<boolean> (its own model mounted, or false: the
//   built one stays, hidden for a Destroyer), update(t), setThrottle(0…1), park(on), seated(on) (the crew sat aboard
//   shown, where the ship has one), dispose() }>
//   ready(root) → a promise: the model's shaders made before it's shown (the caller's warm-up)

import { local } from '../../lib/hooks';
import { SHIP_KEY, parseShip } from './crews';
import { heroFile, loadHeroModel } from './heroModel';
import { readLoadout } from './outfit';
import { paintById } from './paint';
import { loadTextures } from './planetMaps';
import { CREW_INK, LENGTH, SHIP_MODELS, buildShip } from './shipModels';
import { HERO_MAPS } from './shipDress';
import { readSaves } from './shipyard/yardPage';
import { plateHull } from '../../lib/three/hullSurface';
import { ASTRA } from '../../lib/three/filmTone';

export { HERO_MAPS };

export const heroKind = (store = local) => parseShip(store.get(SHIP_KEY)) ?? 'falcon';

export function heroFit(kind, saves) {
  const loadout = readLoadout(saves?.loadouts?.[kind]);
  return { loadout, paint: paintById(loadout.paint) };
}

export function takePlain(kind) {
  // (the cruiser's code a chunk of its own: only its pilots fetch it)
  if (kind === 'cruiser') return import('../rickmorty/shared/plain').then((m) => m.buildPlainCruiser({ ink: LENGTH / 2.7, crewInk: CREW_INK }));
  if (SHIP_MODELS[kind]) return loadHeroModel(heroFile(kind, SHIP_MODELS[kind]), { plate: (hull) => plateHull(hull, { white: ASTRA.exposure }), white: ASTRA.exposure, turrets: true });
  return Promise.resolve(null);
}

// (the X-wing's, the Falcon's or the RV's a copy of the file, the cruiser the C-137 page's, crew aboard)
const rootOf = (kind, made) => (kind === 'cruiser' ? made.group : made);
// (a copy's materials are its own; its shapes and maps are the file's, kept for the next copy.
// The cruiser frees what it made)
const letGo = (made) => {
  if (made.group) return void made.dispose?.();
  made.traverse((o) => {
    for (const m of [].concat(o.material ?? [])) m.dispose();
  });
};

export async function loadHeroShip({ kind = heroKind(), saves = readSaves(), textures = () => loadTextures({ only: HERO_MAPS }), build = buildShip, take = takePlain, ready = () => {} } = {}) {
  const fit = heroFit(kind, saves);
  // The Destroyer's built frame is only a mount. Its GLB supplies every
  // texture, so don't queue the stand-in's plate maps ahead of the hull.
  const capital = kind === 'destroyer';
  const T = capital ? {} : await Promise.resolve().then(textures).catch(() => ({}));
  const model = build(kind, T ?? {});
  if (capital) model.group.visible = false;
  model.paint(fit.paint);
  let gone = false;
  let crew = null; // (the cruiser's, who can get out)
  let copy = null; // (a model file's copy, mounted: its materials are freed with the ship)
  // its own model over the stand-in
  const whole =
    !(SHIP_MODELS[kind] || kind === 'cruiser')
      ? Promise.resolve(false)
      : Promise.resolve()
          .then(() => take(kind))
          .then(async (made) => {
            if (!made) return false;
            let mounted = false;
            try {
              if (gone) return false;
              const root = model.dress(rootOf(kind, made));
              if (capital) await ready(root);
              else await Promise.resolve(ready(root)).catch(() => {});
              const extra = kind === 'cruiser' ? { update: made.update, drive: made.drive, dispose: made.dispose, ownGlow: true, tint: made.tint, setLooks: made.setLooks } : undefined;
              if (gone || !model.mount(root, extra)) return false;
              mounted = true;
              if (capital) model.group.visible = true;
              crew = made.seated ?? null;
              if (!made.group) copy = made;
              return true;
            } finally {
              if (!mounted) letGo(made);
            }
          })
          .catch(() => false);
  return {
    kind,
    group: model.group,
    size: model.size ?? 1, // (its length in ship lengths, scale.js's SHIP_SIZE: what frames it reads this)
    length: LENGTH * (model.size ?? 1), // (its true length as built: scale.js's SHIP_SIZE, from src/data/hulls.js)
    whole,
    update: (t) => model.update?.(t),
    setThrottle: (k) => model.setThrottle?.(k),
    park: (on) => model.park?.(on),
    seated: (on) => crew?.(on),
    dispose() {
      if (gone) return;
      gone = true;
      model.dispose();
      if (copy) letGo(copy);
    },
  };
}
