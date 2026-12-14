// The file a sky's light is read from at a detail level (lib/detail): the
// 2,048-wide `env-hq.hdr` on High and Ultra where scripts/hq-assets.mjs made
// one (the catalog's `hq`), else the 512 `env.hdr` every level has. PMREM
// makes a cube a quarter of the map's width, so the 2,048 map gives chrome
// and glass a 512 face to reflect where the 512 map gave them 128.
//
//   envFile(name, { level, skies }) → 'sky/<name>/env-hq.hdr' | 'sky/<name>/env.hdr'

import { SKIES } from './catalog';

const SHARP = new Set(['high', 'ultra']);

export function envFile(name, { level = 'high', skies = SKIES } = {}) {
  return skies[name]?.hq && SHARP.has(level) ? `sky/${name}/env-hq.hdr` : `sky/${name}/env.hdr`;
}
