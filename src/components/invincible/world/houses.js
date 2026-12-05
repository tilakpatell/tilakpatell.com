// The suburb's houses as the Downtown City MegaKit's modules, as plain data
// from ./map.js's houses (./houseKit.js draws them). The kit's walls are
// 2 m across and 3 m a storey, their face on their own +z and 0.2 m deep
// behind it; a map house is sized to them (an odd number across, so its
// front door is a module's middle, two storeys, 6 m), and so is drawn as a
// ring of brick: the door in its frame in the middle of the front, windows
// round both storeys (plain brick at the corners, and where a wide house's
// garage is), a slate mansard 3 m high round the top with a dormer over
// the door, and the flat roof inside it. Pure: the same house, the same
// parts, every one of them inside the map's box the flying collides with.
//
//   MOD, WALL, ROOF                     a module's width, the walls' height, the roof's
//   houseParts(house) → [{ model, x, y, z, yaw }]   in the world, each the kit's model by name
//   kitPattern(house) → { parity, garage }   which bays down the sides and back are plain, and the
//                                       front's garage module (−1 for none): ./city.js's far houses match
//   HTILE                               the streamed square; htileOf(x, z) → key
//   housesByTile(world) → Map(key → [house index])

export const MOD = 2;
export const STOREY = 3;
export const WALL = 6;
export const ROOF = 3;
export const HTILE = 100;

export const htileOf = (x, z) => `${Math.floor(x / HTILE)},${Math.floor(z / HTILE)}`;
export function housesByTile(world) {
  const tiles = new Map();
  world.houses.forEach((h, i) => {
    const key = htileOf(h.x, h.z);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(i);
  });
  return tiles;
}

// (a number from a house, 0 to 1, the same every time: which windows it has)
const hash = (a, b, c = 0) => {
  let h = Math.imul(Math.round(a * 10) | 0, 374761393) + Math.imul(Math.round(b * 10) | 0, 668265263) + Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export const WALLS = { plain: 'Brick_Plain_3', window: 'Brick_Window_Trim_Single', frame: 'DoorFrame_Wooden', door: 'Door_2' };
export const SLATE = { side: 'Roof_Slate_Center', corner: 'Roof_Slate_Corner', dormer: 'Roof_Slate_Window_1', top: 'Roof_2x2' };

export function kitPattern(h) {
  const W = Math.round(h.w / MOD) * MOD;
  return {
    parity: Math.floor(hash(h.x, h.z, 3) * 2),
    // (./city.js's drive, before a wide house's garage)
    garage: h.w >= 12 ? Math.round((h.w * 0.5 - 2.7 + W / 2 - 1) / MOD) : -1,
  };
}

export function houseParts(h) {
  const nx = Math.round(h.w / MOD);
  const nz = Math.round(h.d / MOD);
  const W = nx * MOD;
  const D = nz * MOD;
  const c = Math.cos(h.yaw);
  const s = Math.sin(h.yaw);
  const out = [];
  // (a point in the house's own frame, its front toward +z, into the world; three's turn about y)
  const put = (model, u, y, v, yaw) => out.push({ model, x: h.x + u * c + v * s, y, z: h.z - u * s + v * c, yaw: yaw + h.yaw });
  const mid = (nx - 1) / 2;
  const { parity, garage } = kitPattern(h);
  // the four faces, a module at a time, both storeys: front (+z), right (+x), back, left
  const faces = [
    { n: nx, at: (i) => [-W / 2 + 1 + MOD * i, D / 2], yaw: 0 },
    { n: nz, at: (i) => [W / 2, D / 2 - 1 - MOD * i], yaw: Math.PI / 2 },
    { n: nx, at: (i) => [W / 2 - 1 - MOD * i, -D / 2], yaw: Math.PI },
    { n: nz, at: (i) => [-W / 2, -D / 2 + 1 + MOD * i], yaw: -Math.PI / 2 },
  ];
  faces.forEach((f, side) => {
    for (let storey = 0; storey < 2; storey++)
      for (let i = 0; i < f.n; i++) {
        const [u, v] = f.at(i);
        const y = storey * STOREY;
        const corner = i === 0 || i === f.n - 1;
        let model = WALLS.window;
        if (side === 0 && storey === 0 && i === mid) {
          model = WALLS.frame;
          // (the leaf is the kit's 1 m door, hung from its left: a half module across)
          put(WALLS.door, u + 0.5, 0, v - 0.02, f.yaw);
        } else if (corner || (side === 0 && storey === 0 && i === garage)) model = WALLS.plain;
        // (round the sides and the back, every other window bricked, as the house's own hash has it)
        else if (side !== 0 && (i + parity) % 2 === 1) model = WALLS.plain;
        put(model, u, y, v, f.yaw);
      }
  });
  // the mansard: each face's middle pieces at the top of the walls, a corner where two faces meet
  // (the corner the first module of each face as one walks round, which the kit's corner fits),
  // a dormer over the door
  faces.forEach((f, side) => {
    for (let i = 0; i < f.n; i++) {
      const [u, v] = f.at(i);
      if (i === 0) put(SLATE.corner, u, WALL, v, f.yaw);
      else if (i < f.n - 1) put(side === 0 && i === mid ? SLATE.dormer : SLATE.side, u, WALL, v, f.yaw);
    }
  });
  // the flat roof inside the slate (the kit's tiles sit 0.2 m under their origin)
  for (let a = 0; a < nx - 2; a++) for (let b = 0; b < nz - 2; b++) put(SLATE.top, -W / 2 + 3 + MOD * a, WALL + ROOF + 0.2, -D / 2 + 3 + MOD * b, 0);
  return out;
}
