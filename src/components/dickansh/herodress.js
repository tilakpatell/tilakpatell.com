// What the party's people wear, as the birthday video has them: the flag
// dancers either side of the carpet in white lehengas thick with gold butas,
// a broad red band at the hem, red blouses worked in gold and sheer white
// veils; the dhol drummers at the gate in plain white kurtas with a green
// strap across the chest; the women of the family in silk sarees and half
// sarees (magenta and gold, parrot green, mango, temple red) with jasmine in
// their braids and gold at the neck and the waist; the men in cream and gold
// kurtas and sherwanis, a few in shirts. Pure: colours and choices, no three.
//
// DRESS[kind] → { skirt: 'bell' | 'tube' | null, len (m, waist down), flare
//   (the hem's reach, × the shape's), veil, pallu, braid, bun, gold, strap }
// dressRow(row) → the row with its dress's parts filled in (what herofolk.js
//   draws): skirt, len, flare, veil, pallu, braid, bun, gold, and the
//   colours: shirt (blouse or kurta), legs, cloth (the skirt), border (its
//   hem and the pallu's edge), buta (gold motifs on the cloth)
// guestOf(k) → a guest's dress and colours, the k-th of the crowd (seeded):
//   about half women (sarees most, then half sarees, a few lehengas), the
//   men in kurtas, sherwanis or shirts
// TROUPE: the flag dancers' and his dancers' look; DRUMMER: the dhol men's

export const DRESS = {
  lehenga: { skirt: 'bell', len: 0.93, flare: 1, veil: true, bun: true, gold: true },
  halfsaree: { skirt: 'bell', len: 0.93, flare: 0.82, pallu: true, braid: true, gold: true },
  saree: { skirt: 'tube', len: 0.93, flare: 1, pallu: true, braid: true, gold: true },
  kurta: { skirt: 'tube', len: 0.5, flare: 0.95 },
  sherwani: { skirt: 'tube', len: 0.62, flare: 0.9 },
  shirt: { skirt: null },
};

// the silks: [the body, its border]
export const SILKS = [
  [0xd81b7a, 0xe2b13c], // magenta, gold zari
  [0x2f9a4a, 0xd81b7a], // parrot green, a pink border
  [0xf08a1e, 0x1f7a3c], // mango, a green border
  [0xc8102e, 0xe2b13c], // temple red, gold
  [0x1b8a8a, 0xe2b13c], // peacock teal, gold
  [0xe8b23a, 0x8a1030], // turmeric, maroon
  [0xff5fa8, 0xe2b13c], // rani pink, gold
  [0x6a2c8a, 0xe2b13c], // aubergine, gold
];
export const KURTAS = [0xf3e6c8, 0xe2c27a, 0xfaf6ee, 0x7a1428, 0x1c2a4a, 0xd9a441];
export const GOLD = 0xe2b13c;

export const TROUPE = { dress: 'lehenga', shirt: 0xc8102e, cloth: 0xf7f2e6, border: 0xc8102e, buta: true, hair: 0x120c09 };
export const DRUMMER = { dress: 'kurta', shirt: 0xfaf6ee, legs: 0xfaf6ee, cloth: 0xfaf6ee, border: 0xfaf6ee, strap: 0x1f9a3c };

// (a seeded number in [0, 1), the same each time)
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const pick = (list, u) => list[Math.floor(u * list.length) % list.length];

export function guestOf(k) {
  const u = (i) => hash(k * 7.31 + i * 1.97);
  if (u(0) < 0.5) {
    // a woman of the family, in silk
    const w = u(1);
    const dress = w < 0.6 ? 'saree' : w < 0.85 ? 'halfsaree' : 'lehenga';
    const [cloth, border] = pick(SILKS, u(2));
    const [blouse] = pick(SILKS, u(3));
    return { dress, cloth, border, shirt: dress === 'saree' ? border : blouse, buta: u(4) < 0.45 };
  }
  const m = u(5);
  if (m < 0.45) {
    const kurta = pick(KURTAS, u(6));
    return { dress: 'kurta', shirt: kurta, cloth: kurta, border: kurta, legs: u(7) < 0.7 ? 0xf3ede0 : 0x1c2233 };
  }
  if (m < 0.7) {
    const coat = pick([0xe2c27a, 0xf3e6c8, 0x7a1428, 0x1c2a4a], u(8));
    return { dress: 'sherwani', shirt: coat, cloth: coat, border: GOLD, legs: u(9) < 0.5 ? 0xf3ede0 : 0x8a1030 };
  }
  return { dress: 'shirt' };
}

export function dressRow(row) {
  const d = DRESS[row.dress];
  if (!d) return row;
  const out = { ...d, ...row };
  if (d.skirt) {
    out.cloth ??= row.shirt ?? 0xf2ede2;
    out.border ??= out.cloth;
    // (legs that show under a skirt as it swings take its colour, so they read as its folds)
    if (d.len > 0.8) out.legs = out.cloth;
  }
  if (out.gold && !out.shirt) out.shirt = out.border;
  return out;
}
