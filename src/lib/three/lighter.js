// Which file a model is fetched from at this device's level: the lighter
// cut, <name>.lo.glb, where scripts/lighter-cuts.mjs made one (./lighterCuts.js)
// and the device keeps no map over 1,024 texels (lib/detail's modelTex: mid
// and low), else the URL as asked. The shared loader (./gltf.js) asks this
// of every file it fetches, so a world names the plain file and the cut is
// chosen for it; high and ultra fetch exactly what they did.
//
//   lighterUrl(url, cap, list?, base?) → url

import { LIGHTER } from './lighterCuts.js';

const LO_MAX = 1024; // (scripts/lib/lighter-cuts.mjs's: the cut's largest map)
let sets = null; // folder → Set of names, made from the list once

const setsOf = (list) => {
  if (list === LIGHTER) return (sets ??= new Map(Object.entries(LIGHTER).map(([d, n]) => [d, new Set(n)])));
  return new Map(Object.entries(list).map(([d, n]) => [d, new Set(n)]));
};

export function lighterUrl(url, cap, list = LIGHTER, base = import.meta.env?.BASE_URL ?? '/') {
  if (typeof url !== 'string' || !(cap > 0) || cap > LO_MAX) return url;
  const m = /^(.*?)([^/?#]+)\.glb([?#].*)?$/.exec(url);
  if (!m || /\.(lo|hq|ultra|lod\d)$/.test(m[2])) return url;
  // the folder as public/ has it: no origin, no base
  let dir = m[1].replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, '');
  if (base && base !== '/' && dir.startsWith(base)) dir = dir.slice(base.length);
  dir = dir.replace(/^\/+|\/+$/g, '');
  return setsOf(list).get(dir)?.has(m[2]) ? `${m[1]}${m[2]}.lo.glb${m[3] ?? ''}` : url;
}
