// The Imperial II's eight heavy turrets as data (no three.js): the owner's
// hull has them modelled as stacks of drums with no gun, four a side along
// the superstructure's flank (the file's `cyl` instances 3 to 34, four to a
// stack). A hardpoint is an empty mount at a stack's top, in the hull's
// metres (+Y up, −Z to the bow). lib/three/destroyerTurrets.js mounts the gun
// houses on them; lib/combat/shipParts.js reads them into the hull's unit
// frame. One table, read by both.
//
//   HARDPOINTS       id → [x, y, z]: 'port-1' … 'port-4', 'starboard-1' … 'starboard-4', bow to stern
//   TURRET           the gun house's size on the hull, its limits and its recoil
//   HEAVY_BATTERIES  the hull's own table for the capital rules (lib/capital/batteries.js's createBattery):
//                    its eight heavy turbolasers, each at its hardpoint, facing its own beam

const STACKS = [[207, 59.4, 162], [209, 62.2, 209], [211, 65, 256], [213, 67.8, 303]];
export const HARDPOINTS = Object.freeze(Object.fromEntries(STACKS.flatMap(([x, y, z], i) => [[`port-${i + 1}`, Object.freeze([-x, y, z])], [`starboard-${i + 1}`, Object.freeze([x, y, z])]])));

// The house is 26 m on its longer side: inside the 30 m top drum of his stack. Eight barrels, an Imperial II's
// octuple barbette.
export const TURRET = Object.freeze({ barrels: Object.freeze([4, 2]), span: 26, ahead: 0, pitch: Object.freeze([-0.09, 1.05]), recoil: 2.4 });

// Each lays its fire over its own beam (yaw 0 the bow, +π/2 starboard), a half circle wide, from just
// under level to steeply up; it cannot fire down through the deck or across the tower.
export const HEAVY_BATTERIES = Object.freeze(Object.entries(HARDPOINTS).map(([id, at]) => Object.freeze({ id, kind: 'heavy', at, facing: at[0] > 0 ? Math.PI / 2 : -Math.PI / 2, arc: Object.freeze({ yaw: Math.PI / 2, up: TURRET.pitch[1], down: -TURRET.pitch[0] }) })));

// Her two ion and four point-defence guns: the site's gun kit (public/models/gen3d/gun-kit-*.glb) at true size, each at
// the nearest place to where lib/capital/batteries.js's layoutFor puts its battery that has a level footprint and a
// clear arc (found on her own plating by scripts/capital-gun-places.mjs; held by scripts/capital/placesHeld.test.mjs).
// In her metres, as HARDPOINTS; `size` the gun's width in metres. Not drawn yet.
export const KIT_PLACES = Object.freeze({
  'ion-s1': Object.freeze({ gun: 'ion-cannon', size: 14, at: Object.freeze([183.7, 35.5, -90.5]) }),
  'ion-p1': Object.freeze({ gun: 'ion-cannon', size: 14, at: Object.freeze([-199.8, 32.3, -81.6]) }),
  'defence-1': Object.freeze({ gun: 'point-defence', size: 5, at: Object.freeze([0, 35.3, -600]) }),
  'defence-2': Object.freeze({ gun: 'point-defence', size: 5, at: Object.freeze([2, 107.7, -198.4]) }),
  'defence-3': Object.freeze({ gun: 'point-defence', size: 5, at: Object.freeze([6.6, 182.1, 192.5]) }),
  'defence-4': Object.freeze({ gun: 'point-defence', size: 5, at: Object.freeze([8.7, 315.9, 558.4]) }),
});
