// The galaxy's worlds' suns, for what flies over them to hold its own to: in
// space, as systems.js has them ({ dir, color, size }), and on the ground,
// as each world's site does ({ az, el, color, size }).
//
//   spaceSuns(id) → [{ dir, color, size }] or null
//   groundSuns(id) → [{ az, el, color, size, glow }] or null

import { systemById } from '../systems';
import { SITES } from '../surface/sites/index';

export const spaceSuns = (id) => systemById(id)?.suns ?? null;
export const groundSuns = (id) => SITES[id]?.sky?.suns ?? null;
