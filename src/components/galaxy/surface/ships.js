// A ship overhead or standing on the ground keeps flying or standing in
// the same group while its model loads. The site’s moving parts and
// collision footprints keep the transforms of the built stand-in, which
// is out of sight until the hull comes and shown only if it never does.
import { imperialHull } from '../../../lib/three/imperial';
import { hazeMaterial } from '../../../lib/three/skyHaze';
import { buildGalaxyShip } from '../fleet';
import { freeImperial, imperialModel } from '../imperialFleet';

// A ship in the sky is drawn through the clear air's own haze rather than the
// ground's fog, which would swallow it: its far end softer than its near
// (lib/three/skyHaze.js), coloured by the sky that way (nodes/skyfog.js).
// `sky`: true, or { k } of the site's air.
export function hazed(root, sky) {
  const air = sky === true ? {} : sky;
  root.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) hazeMaterial(m, air);
  });
}

// `plate`: the Star Destroyer's paint layer, the node twin (lib/three/hullSurfaceNodes.js's plateHull)
export function surfaceShip(kind, { sky = false, settle, load, plate = null } = {}) {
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
  imperialModel(kind, cut, load, !settle, { plate })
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
      if (sky) hazed(model.holder, sky);
      settle?.(ship);
    })
    .catch(fallBack);
  return ship;
}
