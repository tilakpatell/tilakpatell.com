// The suburb's landmarks as the Downtown City MegaKit builds a building: a
// ring of its 2 m wall modules round a box, a storey every 3 m, a cornice
// along the top and the kit's flat roof inside it (./houses.js is the same
// for the houses, with a slate mansard on top). Pure, as plain data from
// ./map.js's boxes (./landmarkKit.js draws them): the high school (four
// storeys of brick and trimmed windows, its double doors in the middle of
// the front where the map's door is, the portico's four columns from the
// kit's trim), Burger Mart (two storeys of the kit's metal, shop windows
// all round its ground floor but the back, its doors on the arterial side)
// and the strip's shops (a shopfront to the arterial under storeys of
// brick). Every part inside the box the flying collides with.
//
//   MOD, STOREY                       a module's width, a storey's height
//   ring(box, { storeys, wall, cornice, top }) → [{ model, x, y, z, yaw }]
//     box { x, z, w, d, yaw }: its front (+z at yaw 0) w across, d deep, both whole modules;
//     wall(face, storey, i, n) → a model's name (face 0 the front, then round to its right)
//   schoolParts(school), burgerParts(burgermart), shopParts(shop, k)

export const MOD = 2;
export const STOREY = 3;

// (a number from a place, 0 to 1, the same every time)
const hash = (a, b, c = 0) => {
  let h = Math.imul(Math.round(a * 10) | 0, 374761393) + Math.imul(Math.round(b * 10) | 0, 668265263) + Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function ring(box, { storeys, wall, cornice = null, top = 'Roof_2x2' }) {
  const nx = box.w / MOD;
  const nz = box.d / MOD;
  if (!Number.isInteger(nx) || !Number.isInteger(nz)) throw new Error(`ring: ${box.w} × ${box.d} is not whole modules`);
  const W = box.w;
  const D = box.d;
  const yaw0 = box.yaw ?? 0;
  const c = Math.cos(yaw0);
  const s = Math.sin(yaw0);
  const out = [];
  // (a point in the box's own frame, its front toward +z, into the world; three's turn about y)
  const put = (model, u, y, v, yaw) => out.push({ model, x: box.x + u * c + v * s, y, z: box.z - u * s + v * c, yaw: yaw + yaw0 });
  // the four faces, a module at a time from each one's left as seen from outside: front, right, back, left
  const faces = [
    { n: nx, at: (i) => [-W / 2 + 1 + MOD * i, D / 2], yaw: 0 },
    { n: nz, at: (i) => [W / 2, D / 2 - 1 - MOD * i], yaw: Math.PI / 2 },
    { n: nx, at: (i) => [W / 2 - 1 - MOD * i, -D / 2], yaw: Math.PI },
    { n: nz, at: (i) => [-W / 2, -D / 2 + 1 + MOD * i], yaw: -Math.PI / 2 },
  ];
  faces.forEach((f, face) => {
    for (let storey = 0; storey < storeys; storey++)
      for (let i = 0; i < f.n; i++) {
        const model = wall(face, storey, i, f.n);
        if (!model) continue;
        const [u, v] = f.at(i);
        put(model, u, storey * STOREY, v, f.yaw);
      }
    if (cornice)
      for (let i = 0; i < f.n; i++) {
        const [u, v] = f.at(i);
        put(cornice, u, storeys * STOREY, v, f.yaw);
      }
  });
  // the flat roof (the kit's tiles sit 0.2 m under their origin)
  for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) put(top, -W / 2 + 1 + MOD * a, storeys * STOREY + 0.2, -D / 2 + 1 + MOD * b, 0);
  return out;
}

// ── the high school: brick, its windows trimmed, its doors under the portico ──
export function schoolParts(sc) {
  const storeys = Math.round(sc.h / STOREY);
  const parts = ring(
    { x: sc.x, z: sc.z, w: sc.w, d: sc.d, yaw: 0 },
    {
      storeys,
      cornice: 'Cornice_Brick_Center',
      wall(face, storey, i, n) {
        const mid = n / 2;
        // (the double doors: the two modules either side of the front's middle)
        if (face === 0 && storey === 0 && (i === mid - 1 || i === mid)) return 'DoorFrame_Wooden';
        if (storey === 0) return i % 4 === 1 || i % 4 === 2 ? 'Brick_Window_Trim_Single' : 'Brick_BottomTrim';
        if (i === 0 || i === n - 1) return 'Brick_Plain_3';
        return 'Brick_Window_Trim_Single';
      },
    },
  );
  // the portico's columns (./landmarks.js's pediment on them): the kit's trim column, base, shaft and capital
  for (let k = 0; k < 4; k++)
    for (const [model, y] of [
      ['Trim_Column_Bottom', 0],
      ['Trim_Column_Center', STOREY],
      ['Trim_Column_Top', STOREY * 2],
    ])
      parts.push({ model, x: sc.x - 4.5 + k * 3, y, z: sc.z + sc.d / 2 + 2.6, yaw: 0 });
  return parts;
}

// ── Burger Mart: the kit's metal, shop windows round the ground floor, its doors to the arterial (east) ──
export function burgerParts(m) {
  return ring(
    // (its front east: turned a quarter, so its own width is the map's depth)
    { x: m.x, z: m.z, w: m.d, d: m.w, yaw: Math.PI / 2 },
    {
      storeys: Math.round(m.h / STOREY),
      cornice: 'Cornice_Brick_Center',
      wall(face, storey, i, n) {
        const mid = n / 2;
        if (face === 0 && storey === 0 && (i === mid - 1 || i === mid)) return 'DoorFrame_Metal_Single';
        if (storey === 0) return face === 2 ? 'Metal_FirstFloor_Wall' : 'Metal_FirstFloor_Window';
        return 'Metal_Plain_3';
      },
    },
  );
}

// ── a shop on the strip: its shopfront to the arterial (east), brick storeys over it ──
export function shopParts(sh, k = 0) {
  const pale = hash(sh.x, sh.z, k) < 0.5;
  return ring(
    { x: sh.x, z: sh.z, w: sh.d, d: sh.w, yaw: Math.PI / 2 },
    {
      storeys: Math.round(sh.h / STOREY),
      cornice: 'Cornice_Brick_Center',
      wall(face, storey, i, n) {
        if (storey === 0) {
          if (face !== 0) return 'Trim_FirstFloor_Wall';
          return i === Math.floor(n / 2) ? 'DoorFrame_Metal_Single' : 'Trim_FirstFloor_Window_001';
        }
        if (i === 0 || i === n - 1) return 'Brick_Plain_3';
        return face === 0 || (i + (pale ? 1 : 0)) % 2 ? 'Brick_Window_Trim_Single' : 'Brick_Plain_3';
      },
    },
  );
}

// ── the car parks' cars: the strip's and Burger Mart's, nose in to a row ──
// The ground paints their bays (./ground.js: a line every 3 m of z, from 30 m off a block's N–S
// streets' centres); a car stands in a bay's middle, along x, in rows of two back to back, about
// half the bays taken, clear of every building and of Burger Mart's door, for ./cars.js's fleet
// (`kind` ./life.js's: saloons, SUVs, a van).
const ROWS = [-1772, -1767, -1752, -1747]; // (x: two pairs of rows, back to back, nose to the row's aisle)
const KINDS = [0, 0, 0, 1, 1, 3];
export function lotCars(world) {
  const blocks = new Set(world.shops.map((s) => Math.round(s.z / 70) * 70));
  const burger = world.landmarks.find((l) => l.id === 'burgermart');
  if (burger) blocks.add(Math.round(burger.z / 70) * 70);
  const door = world.places.find((p) => p.id === 'burgermart')?.door;
  const boxes = world.boxes.filter((b) => b.shop || b.landmark === 'burgermart');
  const out = [];
  for (const cz of [...blocks].sort((a, b) => a - b))
    for (let z = Math.ceil((cz - 27) / 3) * 3 + 1.5; z <= cz + 26; z += 3)
      ROWS.forEach((x, row) => {
        if (hash(x, z, 31) > 0.55) return;
        if (boxes.some((b) => x > b.x0 - 2.6 && x < b.x1 + 2.6 && z > b.z0 - 1.2 && z < b.z1 + 1.2)) return;
        if (door && Math.hypot(x - door[0], z - door[1]) < 8) return;
        // (the rows' noses to their aisle: the first of each pair faces −x, the second +x)
        out.push({ x, z, yaw: row % 2 ? Math.PI / 2 : -Math.PI / 2, kind: KINDS[Math.floor(hash(z, x, 7) * KINDS.length)], colour: hash(x, z, 11), id: out.length });
      });
  return out;
}
