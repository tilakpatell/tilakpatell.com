// The kit's surfaces on scanned sets: each a painted surface of ./maps.js's
// (`from`) baked again with a CC0 scan of the material it stands for laid
// into it at its real size (scripts/station-surfaces.mjs). His layout is
// kept whole (his plates, seams, bolts, boards, drawn by his own painter);
// the scan is what they are made of: the steel's scratches, the paint's
// grain, the wood's figure. A drop-in for the painted surface: the same
// roles (colour, normal, occlusion-roughness-metal), tinted by the same
// looks, laid at his tile (the bake's own tile a whole number of his: the
// texture's repeat takes it there). WebP, the owner's rule: colour lossy at
// high quality, normal and ARM lossless, 4,096 (the bake's own size) on High
// and Ultra and the house's model-map sizes below (lib/detail.js: Mid 1,024,
// Low 512), so every level draws the same set. On the card a texel is four
// bytes, so a station holds a set only while its room is near (wantScans).
// The files are on the public bucket under PREFIX, never in git. Pure.
//
//   SCANS: { [name]: { from, tile, his, source: { site, id, page, licence, native, metres, stated, known? }, mix,
//     highpass?, soften? }
//     from: the painted surface it is baked over; tile: metres a tile of the bake (his layout `tile / his`
//     times across it); source: the scan, its size in metres as the source states it (`stated: false`
//     where the source states none: then `known`, the thing of known size in it the size was taken from);
//     mix: how strongly the scan's colour, roughness and normal are laid into his (0 … 1); highpass: metres
//     over which the scan's broad tone is divided out (its grain and scratches kept, its blotches, which would
//     repeat a tile, left to the room's wear in metres); soften: texels his colour is blurred by first,
//     where the scan's figure replaces his painted grain
//   SCAN_PX: { [level]: texels a side };  ROLES: color, normal, arm
//   isScanned(name) → whether a name is a row here
//   scanRepeats(row) → how many times the scan is laid across the bake's tile (a whole number, so it tiles)
//   repeatOf(row) → the texture's repeat on a surface laid at his tile (his / tile)
//   scanFile(name, role, px) → its file's name;  scanUrl(name, role, level, base) → its URL
//   pxPerMetre(name, level) → the texels a metre the level draws
//   cardBytes(px) → one map's bytes on the card, decoded (four a texel), with its mips
//   costOf(names, level, bytes) → { wire, card }: what a level fetches (bytes: ./scannedBytes.json, the files'
//     sizes by name) and holds on the card
//   wantScans(rooms, eye, held, { touch, far }) → { fetch, release }: rooms [{ min, max, scans, keep? }] (boxes in
//     the station's frame, [x, y, z]), the eye there. The room the eye stands in and every room whose box comes
//     within `touch` metres of it (its neighbours, through a door or a wall) are wanted, so a room's sets are on
//     the card before its door is in view and no surface is seen to change; a set held is released only once no
//     wanted room wears it and no room within `far` metres of the eye does; a room that `keep`s (the hangar,
//     where a visit starts and ends) keeps its sets wherever the eye is

export const PREFIX = 'station-kit/surfaces/v2';
export const ROLES = Object.freeze(['color', 'normal', 'arm']);
export const SCAN_PX = Object.freeze({ low: 512, mid: 1024, high: 4096, ultra: 4096 });

const acg = (id, native, metres, known = null) =>
  Object.freeze({ site: 'ambientCG', id, page: `https://ambientcg.com/a/${id}`, licence: 'CC0', native, metres, stated: !known, ...(known ? { known } : {}) });
const ph = (id, native, metres) => Object.freeze({ site: 'Poly Haven', id, page: `https://polyhaven.com/a/${id}`, licence: 'CC0', native, metres, stated: true });

export const SCANS = Object.freeze({
  // the hangar's deck: his 2 m plates (tread, hatches, drains, bolts) in scratched steel plate, 1.6 m as ambientCG
  // states it, laid twice across his 4 m tile (2 m: a quarter larger, so a level's texels a metre are his painted
  // deck's, never fewer); its slope laid light, where its sheet's dents read as ripples under the floor's mirror
  sDeck: Object.freeze({ from: 'deck', tile: 4, his: 4, source: acg('MetalPlates014', 8192, 1.6), mix: Object.freeze({ colour: 0.9, rough: 0.7, normal: 0.2 }), highpass: 0.12 }),
  // the hangar's wall: his painted steel cladding (panels, vents, rivets, chips) in powder-coated steel; ambientCG
  // states no size, so it is taken from the coat's orange peel (`known`): 0.8 m, five across his 4 m tile
  sWall: Object.freeze({
    from: 'wall',
    tile: 4,
    his: 4,
    source: acg('Metal027', 8192, 0.8, 'the powder coat’s orange peel: its dimples repeat every 15 texels of the 4,096 scan (its height map’s autocorrelation), about 270 across it, and a sprayed coat’s orange peel is about 3 mm a wave'),
    mix: Object.freeze({ colour: 0.6, rough: 0.9, normal: 0.35 }),
    highpass: 0.12,
  }),
  // walnut: his boards (the `walnut` look's planks at its 1.2 m) in American walnut veneer, 1 m as Poly Haven states
  // it, laid once across the 1.2 m tile (a fifth larger than the leaf it was cut from)
  sWalnut: Object.freeze({ from: 'planks', tile: 1.2, his: 1.2, source: ph('american_walnut_veneer', 8192, 1), mix: Object.freeze({ colour: 1, rough: 0.7, normal: 0.8 }), soften: 3 }),
});

export const isScanned = (name) => Object.hasOwn(SCANS, name);
export const scanRepeats = (row) => Math.max(1, Math.round(row.tile / row.source.metres));
export const repeatOf = (row) => row.his / row.tile;

export const scanFile = (name, role, px) => `${name}-${role}-${px}.webp`;
export function scanUrl(name, role, level = 'high', base = '') {
  return `${String(base).replace(/\/+$/, '')}/${PREFIX}/${scanFile(name, role, SCAN_PX[level] ?? SCAN_PX.high)}`;
}
export const scanUrls = (names, level, base = '') => names.flatMap((n) => ROLES.map((r) => scanUrl(n, r, level, base)));

export function pxPerMetre(name, level) {
  const row = SCANS[name];
  if (!row) throw new Error(`no scanned surface called ${name}`);
  return Math.round((SCAN_PX[level] ?? SCAN_PX.high) / row.tile);
}

export const cardBytes = (px) => Math.round((px * px * 4 * 4) / 3);

export function costOf(names, level, bytes = {}) {
  const px = SCAN_PX[level] ?? SCAN_PX.high;
  let wire = 0;
  for (const n of names) for (const r of ROLES) wire += bytes[scanFile(n, r, px)] ?? 0;
  return { wire, card: names.length * ROLES.length * cardBytes(px) };
}

// (the distance from a point to a box, nought inside it)
const away = (p, min, max) => Math.hypot(Math.max(min[0] - p[0], 0, p[0] - max[0]), Math.max(min[1] - p[1], 0, p[1] - max[1]), Math.max(min[2] - p[2], 0, p[2] - max[2]));

// (the distance between two boxes, nought where they touch or overlap)
const apart = (a, b) => Math.hypot(Math.max(a.min[0] - b.max[0], 0, b.min[0] - a.max[0]), Math.max(a.min[1] - b.max[1], 0, b.min[1] - a.max[1]), Math.max(a.min[2] - b.max[2], 0, b.min[2] - a.max[2]));

export function wantScans(rooms, eye, held = [], { touch = 3, far = 24 } = {}) {
  const here = rooms.filter((r) => away(eye, r.min, r.max) === 0);
  const wanted = rooms.filter((r) => r.keep || here.includes(r) || here.some((h) => apart(h, r) <= touch));
  const want = new Set(wanted.flatMap((r) => r.scans));
  const kept = new Set([...want, ...rooms.filter((r) => away(eye, r.min, r.max) <= far).flatMap((r) => r.scans)]);
  const have = new Set(held);
  return { fetch: [...want].filter((n) => !have.has(n)), release: [...have].filter((n) => !kept.has(n)) };
}
