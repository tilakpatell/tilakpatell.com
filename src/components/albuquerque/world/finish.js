// A finish for the town's models, which came from Meshy with a colour map
// and nothing else (the scripts asked for no PBR maps): lit as they were,
// each reads as plasticine, one even shine over paint, glass and tyre
// alike. Made again with their maps would cost the owner's credits; this
// is the finish in the page instead, on High and Ultra (it costs a few
// texture reads a pixel), the house style's rule 4 for a model with no
// maps of its own:
//
//   - relief from its own colour map (three's bump map, read off the same
//     picture): the painted panel lines, window frames, seams and folds
//     stand up from the surface and catch the low sun, with no seam where
//     the map's islands meet, since it is the map's own;
//   - a roughness that varies, lib/three/grain's map for the kind (a car's
//     smudged paint, a wall's render, a jacket's weave), so the sky's light
//     off it breaks up instead of lying in one even sheen;
//   - a roughness for the kind: paint has a sheen, render and cloth none.
//
//   finishModel(root, kind, { tier }) → root: kind 'car', 'building' or 'person'
//   FINISH: each kind's numbers

import { grain } from '../../../lib/three/grain';

export const FINISH = {
  car: { grain: 'metal', repeat: 6, roughness: 0.4, bump: 1.4 },
  building: { grain: 'plaster', repeat: 8, roughness: 0.88, bump: 2.2 },
  person: { grain: 'cloth', repeat: 10, roughness: 0.78, bump: 0.9 },
};

export function finishModel(root, kind, { tier = 'high' } = {}) {
  const f = FINISH[kind];
  if (!f || tier !== 'high' || !root) return root;
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m?.isMeshStandardMaterial || m.userData.finish || m.normalMap || m.bumpMap) continue;
      m.userData.finish = kind;
      m.roughness = f.roughness;
      if (m.map) {
        m.bumpMap = m.map;
        m.bumpScale = f.bump;
      }
      grain(m, f.grain, { repeat: f.repeat, tier });
      // (grain's normal map would take the bump's place: three reads one or the other)
      if (m.bumpMap) m.normalMap = null;
      m.needsUpdate = true;
    }
  });
  return root;
}
