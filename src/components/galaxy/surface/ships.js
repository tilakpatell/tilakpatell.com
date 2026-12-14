// A ship overhead or standing on the ground keeps flying or standing in
// the same group while its model loads. The site’s moving parts and
// collision footprints keep the transforms of the built stand-in, which
// is out of sight until the hull comes and shown only if it never does.
import { imperialHull } from '../../../lib/three/imperial';
import { buildGalaxyShip } from '../fleet';
import { freeImperial, imperialModel } from '../imperialFleet';

export function surfaceShip(kind, { sky = false, settle, load } = {}) {
  const ship = buildGalaxyShip(kind);
  const cut = imperialHull(kind);
  if (!cut) return ship;
  let dead = false;
  let current;
  const builtParts = [...ship.group.children];
  for (const part of builtParts) part.visible = false;
  const fallBack = () => {
    if (!dead && !current) for (const part of builtParts) part.visible = true;
  };
  const release = ship.dispose;
  ship.dispose = () => {
    if (dead) return;
    dead = true;
    if (!current) return release();
    current.holder.removeFromParent();
    freeImperial(current);
  };
  // A craft settled on struts or dug into the ground has cold engines.
  imperialModel(kind, cut, load, !settle)
    .then((model) => {
      if (!model) return fallBack();
      if (dead) return freeImperial(model);
      current = model;
      release();
      ship.group.traverse((o) => o.geometry?.dispose());
      ship.group.clear();
      ship.group.add(model.holder);
      ship.size.copy(model.size);
      ship.update = null;
      if (sky) model.holder.traverse((o) => {
        if (!o.material) return;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.fog = false;
      });
      settle?.(ship);
    })
    .catch(fallBack);
  return ship;
}
