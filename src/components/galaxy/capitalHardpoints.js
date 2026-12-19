// Where a capital ship's own model has its guns: the top of each turret or cannon the owner's file
// already has modelled, for a fight to fire from and a sight to lock, so nothing is added to his
// ship and nothing fires out of bare plating. Measured from the files alone by
// scripts/capital-hardpoints.mjs (every part whose material names a gun, gathered into its separate
// pieces) and carried into the frame ./capitalFoes.js's loadFoe fits a model to: the bow along −z,
// the ship one unit long, its box's middle at the origin; a scene multiplies by the ship's metres.
//
//   HARDPOINTS: { venator: 8 heavy turrets, four a side beside the bridge (its `Turret_01`),
//     lucrehulk: 18 cannon round the ring's rim, upper and lower (its `CannonA`) }
//   gunsOf(kind) → [[x, y, z]] | null   a kind's own mounts; where its model names no gun, the places
//     the site's gun kit stands on it (./capitalKitMounts.js); null for a kind with neither

import { HARDPOINTS as DESTROYER_HARDPOINTS } from '../../lib/capital/destroyerHardpoints';
import { KIT_MOUNTS } from './capitalKitMounts';

// The Imperial II's 1,601.892 m hull centred at (0, 103.075, 0.254) in loadFoe's bow −z, starboard +x unit frame.
const ISD = { L: 1601.892, y: 103.075, z: 0.254 };
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const destroyerGuns = Object.freeze(
  Object.values(DESTROYER_HARDPOINTS).map(([x, y, z]) => Object.freeze([r5(x / ISD.L), r5((y - ISD.y) / ISD.L), r5((z - ISD.z) / ISD.L)])),
);

export const HARDPOINTS = Object.freeze({
  destroyer: destroyerGuns,
  venator: Object.freeze([
    Object.freeze([0.06173, -0.02351, 0.03254]),
    Object.freeze([-0.06074, -0.02359, 0.03255]),
    Object.freeze([-0.06364, -0.01927, 0.09994]),
    Object.freeze([0.06401, -0.0194, 0.09997]),
    Object.freeze([0.06715, -0.01554, 0.16882]),
    Object.freeze([-0.06662, -0.0155, 0.16885]),
    Object.freeze([-0.0697, -0.01188, 0.2382]),
    Object.freeze([0.06959, -0.01185, 0.23828]),
  ]),
  lucrehulk: Object.freeze([
    Object.freeze([0.41722, -0.05596, -0.16355]),
    Object.freeze([-0.42145, -0.05598, -0.16354]),
    Object.freeze([-0.42824, -0.03426, -0.1416]),
    Object.freeze([0.42399, -0.03423, -0.14156]),
    Object.freeze([0.42926, -0.05598, -0.11924]),
    Object.freeze([-0.43341, -0.05595, -0.11923]),
    Object.freeze([-0.43362, -0.03423, 0.06329]),
    Object.freeze([0.42931, -0.03422, 0.06342]),
    Object.freeze([0.42386, -0.05599, 0.08556]),
    Object.freeze([-0.42824, -0.05602, 0.08559]),
    Object.freeze([-0.42171, -0.03423, 0.10764]),
    Object.freeze([0.41749, -0.03426, 0.10768]),
    Object.freeze([0.32602, -0.05595, 0.26717]),
    Object.freeze([-0.33022, -0.05598, 0.26741]),
    Object.freeze([-0.31442, -0.03426, 0.28432]),
    Object.freeze([0.30998, -0.03427, 0.28452]),
    Object.freeze([-0.29748, -0.05598, 0.30009]),
    Object.freeze([0.29285, -0.05596, 0.30043]),
  ]),
});

// (a kind whose model names no gun stands the site's gun kit at ./capitalKitMounts.js's places)
export const gunsOf = (kind) => HARDPOINTS[kind] ?? KIT_MOUNTS[kind]?.map((m) => m.at) ?? null;
