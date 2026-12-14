// The Curve’s look (components/worlds/looks.js): its own, and the universe
// map’s picture. Until 2026-12-14 it was drawn as the show draws space, in
// flat colour with no tone map; the owner’s rule since is a photograph
// (docs/health/RULES.md, “Photoreal”), in every pocket universe as on the
// map. So its space is light: a sun that is a star, stars that are points,
// a band of glowing gas and dust in the Curve’s two colours, the hulls lit
// by that sun alone and shaded by what the sky itself sends.
//
// It is drawn through the universe map’s lens (universe/post.js, lent as
// universe/shared/lens.js): the mip-chain bloom, where only what is brighter
// than the picture can hold glares, one exposure, and the map’s film in the
// last pass (lib/three/filmTone.js: a toe that keeps the faint sky, a
// straight middle and a shoulder that goes to white). So the renderer maps
// no tone, and the look keeps no bloom numbers of its own: they are the
// map’s (universe/look.js’s CHAIN), the glare starting where that film runs
// out of white at the exposure held.
//
// KEY: the sun’s light on a face square to it, the universe map’s own
// (universe/lighting.js’s KEY), so one exposure serves both.
// EXPOSURE: the one exposure the Curve is held at, everywhere: Astra’s, on
// the unit of a scene lit by that key (filmTone.js’s exposureOf: a white
// face in the key’s light sends back KEY / π and lands where Astra puts it).

import { exposureOf } from '../../lib/three/filmTone';

export const KEY = 2.35;
export const EXPOSURE = exposureOf(KEY);

export const LOOK = {
  art: 'own',
  tone: 'none',
  bloom: false,
  why: {
    art: 'photographed, not drawn: its sun the photosphere every star wears, its stars points, its band baked gas and dust in its own two lights, the worlds the universe map’s own shaders',
    tone: 'the universe map’s lens (universe/post.js) exposes the picture and maps it through the map’s film (lib/three/filmTone.js) in its last pass, so the renderer maps none',
    bloom: 'the lens’s own chain, not a pass of the look’s: nothing here says how much glows',
  },
};
