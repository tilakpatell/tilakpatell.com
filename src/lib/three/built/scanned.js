// The kit's surfaces on scanned sets: each a painted surface of ./maps.js's
// (`from`) baked again with a CC0 scan of the material it stands for laid
// into it at its real size (scripts/station-surfaces.mjs). His layout is
// kept whole (his plates, seams, bolts, boards, drawn by his own painter);
// the scan is what they are made of: the steel's scratches, the paint's
// grain, the wood's figure. A drop-in for the painted surface: the same
// roles (colour, normal, occlusion-roughness-metal), tinted by the same
// looks, so a room switched to `sDeck` reads as it did, made of steel.
// Every level takes the same set, at the hull's sizes (Low 1,024). The
// files are on the public bucket under PREFIX, never in git. Pure.
//
//   SCANS: { [name]: { from, tile, his, source: { site, id, page, licence, native, metres, stated }, mix, roles } }
//     from: the painted surface it is baked over; tile: metres a tile of the bake (his layout `tile / his`
//     times across it); source: the scan, its size in metres as the source states it (`stated: false`
//     where the source states none: then the size it is laid at, judged from the material);
//     mix: how strongly the scan's colour, roughness and normal are laid into his (0 … 1); highpass: metres
//     over which the scan's broad tone is divided out (its grain and scratches kept, its blotches, which would
//     repeat a tile, left to the macro map laid in metres); soften: texels his colour is blurred by first,
//     where the scan's figure replaces his painted grain
//   SCAN_SIZE: { [level]: '4k' | '2k' | '1k' };  SIDE: { '4k': 4096 … }
//   isScanned(name) → whether a name is a row here
//   scanRepeats(row) → how many times the scan is laid across the bake's tile (a whole number, so it tiles)
//   scanUrl(name, role, level, base) → the file's URL;  scanUrls(names, level, base) → every file a level asks
//   pxPerMetre(name, level) → the texels a metre the level draws
//   cardBytes(side) → one map's bytes on the card, its mips with it (BC7: a byte a texel)
//   costOf(names, level, bytes) → { wire, card }: what a level fetches (bytes: the baked files' sizes,
//     ./scannedBytes.json) and holds on the card

export const PREFIX = "station-kit/surfaces/v1";
export const ROLES = Object.freeze(["color", "normal", "arm"]);
export const SCAN_SIZE = Object.freeze({
  low: "1k",
  mid: "2k",
  high: "4k",
  ultra: "4k",
});
export const SIDE = Object.freeze({ "4k": 4096, "2k": 2048, "1k": 1024 });

const acg = (id, native, metres, stated = true) =>
  Object.freeze({
    site: "ambientCG",
    id,
    page: `https://ambientcg.com/a/${id}`,
    licence: "CC0",
    native,
    metres,
    stated,
  });
const ph = (id, native, metres) =>
  Object.freeze({
    site: "Poly Haven",
    id,
    page: `https://polyhaven.com/a/${id}`,
    licence: "CC0",
    native,
    metres,
    stated: true,
  });

export const SCANS = Object.freeze({
  // the hangar's deck: his 2 m plates (tread, hatches, drains, bolts) in scratched steel plate, 1.6 m as
  // ambientCG states it, five across an 8 m tile that holds his 4 m tile twice each way
  sDeck: Object.freeze({
    from: "deck",
    tile: 8,
    his: 4,
    source: acg("MetalPlates014", 8192, 1.6),
    mix: Object.freeze({ colour: 0.9, rough: 0.8, normal: 0.7 }),
    highpass: 0.12,
  }),
  // the hangar's wall: his painted steel cladding (panels, vents, rivets, chips) in powder-coated steel;
  // ambientCG states no size: laid at 1 m, the scale of a coat's orange peel
  sWall: Object.freeze({
    from: "wall",
    tile: 4,
    his: 4,
    source: acg("Metal027", 8192, 1, false),
    mix: Object.freeze({ colour: 0.6, rough: 0.9, normal: 0.5 }),
    highpass: 0.12,
  }),
  // walnut: his boards (the `walnut` look's planks at its 1.2 m) in American walnut veneer, 1 m as Poly
  // Haven states it, laid once across the 1.2 m tile (a fifth larger than the leaf it was cut from)
  sWalnut: Object.freeze({
    from: "planks",
    tile: 1.2,
    his: 1.2,
    source: ph("american_walnut_veneer", 8192, 1),
    mix: Object.freeze({ colour: 1, rough: 0.7, normal: 0.8 }),
    soften: 3,
  }),
});

export const isScanned = (name) => Object.hasOwn(SCANS, name);
export const scanRepeats = (row) =>
  Math.max(1, Math.round(row.tile / row.source.metres));

export function scanUrl(name, role, level = "high", base = "") {
  return `${String(base).replace(/\/+$/, "")}/${PREFIX}/${name}-${role}-${SCAN_SIZE[level] ?? "2k"}.ktx2`;
}
export const scanUrls = (names, level, base = "") =>
  names.flatMap((n) => ROLES.map((r) => scanUrl(n, r, level, base)));

export function pxPerMetre(name, level) {
  const row = SCANS[name];
  if (!row) throw new Error(`no scanned surface called ${name}`);
  return Math.round(SIDE[SCAN_SIZE[level] ?? "2k"] / row.tile);
}

export const cardBytes = (side) => Math.round((side * side * 4) / 3);

export function costOf(names, level, bytes = {}) {
  const k = SCAN_SIZE[level] ?? "2k";
  let wire = 0;
  for (const n of names) for (const r of ROLES) wire += bytes[n]?.[k]?.[r] ?? 0;
  return { wire, card: names.length * ROLES.length * cardBytes(SIDE[k]) };
}
