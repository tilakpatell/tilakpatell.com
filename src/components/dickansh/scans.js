// The terraces' scanned surfaces, in place of the pictures that were painted
// for them on canvases: the net centre's plywood, its floor of marble chips
// set in squares and its galvanised awning, and the picture hall's carpet
// pile; and the laterite beyond the gate's courtyard. Poly Haven's, CC0, fetched ahead of time by
// scripts/dickansh-textures.mjs into public/dickansh/tex/ (colour, an
// OpenGL normal map and `arm`: occlusion, roughness, metalness), their
// half-size copies on the low tier.
//
// scanned(set, { keep, renderer, own?, ...material }) → a MeshStandardMaterial
//   with vertex colours, ready to draw at once in its flat colour, that
//   takes the set's maps when they come; `material.userData.ready` settles
//   then. UVs are in metres over SCANS[set].metres (craft.js's bench and
//   terrace.js's floorDisc lay them so).
// SCANS → each set's metres a side, and the mean of its colour map in linear
//   light (so a part keeps its own colour under the grain: `own: false`)

import * as THREE from "three";
import { budget } from "../../lib/device";
import { loadTexture, variant } from "../../lib/three/textures";

const TEX = "/dickansh/tex";

// metres: what one repeat of the picture covers on the part (the plywood
// scan is half a metre of veneer; drawn a metre, its figure reads as a
// sheet's, not as a close-up of one). mean: linear RGB of the colour map
// (measured from the files: sharp, sRGB decoded per pixel)
export const SCANS = {
  plywood: {
    metres: 1,
    mean: [0.213, 0.123, 0.054],
    maps: ["color", "normal", "arm"],
  },
  mosaic: {
    metres: 2,
    mean: [0.229, 0.165, 0.124],
    maps: ["color", "normal", "arm"],
  },
  tin: {
    metres: 1.8,
    mean: [0.193, 0.188, 0.181],
    maps: ["color", "normal", "arm"],
  },
  carpet: { metres: 0.6, mean: null, maps: ["normal", "arm"] },
  // (the museum's velvet, ./materials.js's, its nap only: the stage's curtains)
  velvet: { metres: 0.28, mean: null, maps: ['normal', 'arm'] },
  cement: { metres: 2.5, mean: [0.2, 0.17, 0.116], maps: ['color', 'normal', 'arm'] },
  sand: {
    metres: 3,
    mean: [0.217, 0.102, 0.06],
    maps: ["color", "normal", "arm"],
  },
};

// `own`: true keeps the scan's own colour (the mosaic's chips, the tin's
// zinc and rust), so the vertex colours only shade it; false divides its
// mean out, so the part's own colour shows with the scan's grain over it
export function scanned(
  set,
  {
    keep = (x) => x,
    renderer = null,
    own = false,
    normalScale = 1,
    ...opts
  } = {},
) {
  const spec = SCANS[set];
  const m = keep(
    new THREE.MeshStandardMaterial({ vertexColors: true, ...opts }),
  );
  const small = budget().tier === "low";
  const load = (map) =>
    loadTexture(variant(`${TEX}/${set}/${map}.webp`, "-sm", small), {
      renderer,
      color: map === "color",
      wrap: true,
    });
  const tint = m.color.clone();
  m.userData.ready = Promise.all(spec.maps.map(load))
    .then((maps) => {
      const by = Object.fromEntries(
        spec.maps.map((name, i) => [name, maps[i]]),
      );
      if (by.color) {
        m.map = by.color;
        if (!own && spec.mean)
          m.color.setRGB(
            tint.r / spec.mean[0],
            tint.g / spec.mean[1],
            tint.b / spec.mean[2],
          );
      }
      if (by.normal) {
        m.normalMap = by.normal;
        m.normalScale.setScalar(normalScale);
      }
      if (by.arm) {
        // (the scan's own roughness, scaled by the material's: 1 keeps it as scanned)
        m.roughnessMap = by.arm;
        m.aoMap = by.arm;
        // (a metal part's bare and painted patches: where the scan says)
        if (m.metalness > 0) m.metalnessMap = by.arm;
      }
      m.needsUpdate = true;
    })
    .catch(() => {
      /* the flat colour will do */
    });
  return m;
}
