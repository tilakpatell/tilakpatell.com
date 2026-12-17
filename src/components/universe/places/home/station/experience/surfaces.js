// The Experience station’s surfaces: his runner’s stations/experience_plan.js
// surfaces(), less its plan (./plan.js) and its list of things to do (the
// site’s, ../../experience.js’s todo). Its painted surfaces are rows of the
// kit’s (lib/three/built/surfacesExperience.js); these are the materials a
// room wears of them, his numbers kept.
//
//   surfaces(ctx) → M: one set a room (hangar, lobby, nave, rotunda, instr, screen: { wall, floor, ceil }), and the
//     finishes the rooms share (stone, block, part, coffer, bronze, bronzeDark, steel, ink, felt, carpet, dome,
//     caseGlass, plate, plateDark, plateBronze)

import * as THREE from 'three';

/** The station's surfaces: one set per room, and the finishes the rooms share. */
export function surfaces(ctx) {
  if (ctx.M) return ctx.M;
  const { L, T } = ctx,
    rs = L.roomSet,
    mr = { roughnessMap: T.micro.orm, normalMap: T.micro.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) };
  const M = (ctx.M = {
    hangar: rs('xSteel', 'xFloor', 0x6c727b, { wallTile: 4, floorTile: 4 }),
    lobby: rs('xWall', 'xFloor', 0xffffff, { wallTile: 3, floorTile: 3, ceil: 'xCoffer' }),
    nave: rs('xWall', 'xFloor', 0xffffff, { wallTile: 4, floorTile: 4, ceil: 'xCoffer' }),
    rotunda: rs('xNight', 'xFloor', 0x1a2236, { wallTile: 4.5, floorTile: 4 }),
    instr: rs('xInstr', 'xParquet', 0x2c3038, { wallTile: 3, floorTile: 2.4 }),
    screen: rs('xPad', 'xCarpet', 0x22201f, { wallTile: 2.4, floorTile: 2 }),
    stone: L.std(T.xStone, {}, 2.4),
    block: L.std(T.xBlock, {}, 2),
    part: L.wuv(L.std(T.xWall, { color: 0xd8dce4 }, 3)),
    coffer: L.std(T.xCoffer, { side: THREE.DoubleSide }, 0),
    bronze: L.plain({ color: 0x8a6a45, metalness: 1, roughness: 0.34, ...mr }, 1),
    bronzeDark: L.plain({ color: 0x4a3a2a, metalness: 1, roughness: 0.46, ...mr }, 1),
    steel: L.plain({ color: 0x8d949c, metalness: 1, roughness: 0.38, ...mr }, 1),
    ink: L.plain({ color: 0x0c0e12, metalness: 0.3, roughness: 0.5, ...mr }, 1),
    felt: L.std(T.cloth, { color: 0x23262d }, 0.5),
    carpet: L.std(T.xCarpet, {}, 2),
    dome: L.plain({ color: 0x1a2236, metalness: 0, roughness: 0.8, emissive: 0x0c1830, emissiveIntensity: 1, side: THREE.BackSide }, 0),
    caseGlass: L.phys({ color: 0x9fb0c0, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }, 0),
    plate: L.std(T.plating, { color: 0x77808c, metalness: 0.55 }, 14),
    plateDark: L.std(T.plating, { color: 0x33373f, metalness: 0.6 }, 12),
    plateBronze: L.std(T.plating, { color: 0xb5854c, metalness: 0.9, roughness: 0.8 }, 6),
  });
  M.nave.floor.userData.envI = 1.2;
  M.nave.wall.userData.envI = 1.5;
  M.part.userData.envI = 1.5;
  M.lobby.wall.userData.envI = 1.5;
  M.rotunda.wall.userData.envI = 1.4;
  M.instr.wall.userData.envI = 1.7;
  M.screen.wall.userData.envI = 1.6;
  M.caseGlass.userData.envI = 1.6;
  M.coffer.userData.envI = 0.8;
  M.dome.userData.envI = 0.3;
  for (const k of ['plate', 'plateDark', 'plateBronze', 'coffer']) M[k].shadowSide = THREE.DoubleSide;
  return M;
}
