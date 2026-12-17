// The site's own tables the count reads (./armament.mjs's armament takes them as one object), gathered in one
// place so the test and the script read the same: through Vite's resolver, whichever loads this file.
import { HULLS } from '../../src/data/hulls.js';
import { TURRETS } from '../../src/components/universe/wars.js';
import { HARDPOINTS } from '../../src/components/galaxy/capitalHardpoints.js';
import { KIT_MOUNTS } from '../../src/components/galaxy/capitalKitMounts.js';
import { HARDPOINTS as DESTROYER, HEAVY_BATTERIES, TURRET } from '../../src/lib/capital/destroyerHardpoints.js';
import { createBattery, layoutFor } from '../../src/lib/capital/batteries.js';

// (destroyerGuns.js's destroyerBatteries, without the three.js its file imports for the hull's mounts: the
// same two lines, held equal to it by ./armament.test.mjs)
const destroyerBatteries = (length = 1600) => [...HEAVY_BATTERIES.map((b) => createBattery({ ...b, at: [...b.at], arc: { ...b.arc } })), ...layoutFor(length, { heavy: 0 })];

export const SOURCES = Object.freeze({
  HULLS,
  TURRETS,
  HARDPOINTS,
  DESTROYER,
  KIT_MOUNTS,
  TURRET,
  destroyerBatteries,
  ownModel: (kind) => `public/models/galaxy/${kind}.glb`,
});
