// A ship's material read as what it is: paint, bare metal, glass or a light.
//
// A file comes with numbers no real surface has, and under one star and a dark sky each one reads wrong: paint at
// metalness 0.19 or 0.2 is a dim mirror with a fifth of its colour gone; a part at 0.65 or 0.7, half metal, is
// neither; glass at roughness 0.42 (a clamp meant for paint) or 1 is a grey film; a black at an albedo of 0 or 0.003
// is a hole no light shows the shape of. So a flown ship's and a fleet ship's materials are read into classes with
// the ranges a measured surface has (the ships' lighting model, item 3; docs/health/GRAPHICS.md, "Paint is not
// metal"), and the sky in each is the scene's own, at 1:
//
//   paint  metalness 0, roughness 0.35 … 0.75, albedo no darker than black paint's 0.04
//   metal  metalness 1, roughness 0.15 … 0.45, reflectance no darker than gunmetal's 0.15 (lib/light/plausible.js)
//   glass  metalness 0, roughness 0 … 0.05
//   light  as made: an emitter's surface is its glow
//   mapped as made but its sky: a metal map decides by texel (the ship models lane's maps), unless `as` reads the
//          file otherwise by name
//
// Only factors move: a map multiplies its factor, so glass with maps is held under 0.05 by its factor, and a map
// read as paint is multiplied by 0. The file and its maps are as they were. Numbers only, never a map taken away,
// so no shader is rebuilt.
//
//   CLASSES                   the classes' numbers
//   classOf(material, { as }) → 'paint' | 'metal' | 'glass' | 'light' | 'mapped'
//   settle(material, { as, paint }) → the material, in its class; `as` { name: class } reads a file's material by
//                             its name (a TIE's `solar`: a panel of cells under glass, paint), `paint` a narrower
//                             roughness for paint (the ship profile's satin)

export const CLASSES = Object.freeze({
  paint: Object.freeze({ metalness: 0, roughness: Object.freeze([0.35, 0.75]), least: 0.04 }),
  metal: Object.freeze({ metalness: 1, roughness: Object.freeze([0.15, 0.45]), least: 0.15 }),
  glass: Object.freeze({ metalness: 0, roughness: Object.freeze([0, 0.05]) }),
});

const GLASS = /glass|viewport|window|canopy|screen|visor|lens/i;
// (a name that says a metal; a gun, a barrel, an engine or a pipe is where a part is, and is painted on a ship)
const METAL = /metal|steel|iron|chrome|gold|silver|brass|copper|alumin|titan|fitting/i;

const glowing = (m) => Boolean(m.emissiveMap) || ((m.emissiveIntensity ?? 1) > 0 && (m.emissive?.getHex?.() ?? 0) !== 0);

export function classOf(m, { as = null } = {}) {
  const name = m?.name ?? '';
  if (as && Object.hasOwn(as, name)) return as[name];
  if (glowing(m)) return 'light';
  if (GLASS.test(name) || (m.transmission ?? 0) > 0) return 'glass';
  if (m.metalnessMap) return 'mapped';
  return (m.metalness ?? 0) >= 0.5 || METAL.test(name) ? 'metal' : 'paint';
}

const clamp = (v, [lo, hi]) => Math.min(Math.max(v, lo), hi);
const luma = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

// (a colour no darker than `least` in luminance, its hue kept; black is lifted to a grey)
function floor(color, least) {
  const l = luma(color);
  if (l >= least) return;
  if (l <= 0) color.setRGB(least, least, least);
  else color.multiplyScalar(least / l);
}

export function settle(m, { as = null, paint = CLASSES.paint.roughness } = {}) {
  if (!m) return m;
  const kind = classOf(m, { as });
  if (kind === 'light') return m;
  if ('envMapIntensity' in m) m.envMapIntensity = 1;
  if (kind === 'mapped') return m;
  const c = CLASSES[kind];
  if ('metalness' in m) m.metalness = c.metalness;
  if ('roughness' in m) {
    if (kind === 'glass') m.roughness = Math.min(m.roughness ?? 0, c.roughness[1]);
    else if (!m.roughnessMap) m.roughness = clamp(m.roughness ?? 1, kind === 'paint' ? paint : c.roughness);
  }
  if (c.least && m.color && !m.map) floor(m.color, c.least);
  return m;
}
