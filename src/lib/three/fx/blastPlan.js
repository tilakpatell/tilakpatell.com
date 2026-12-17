// The explosion library's plan: which baked blast a burst plays, where in
// its atlases a moment of it is, how the scene's light falls on it, what
// colour its fire burns and how it lights what is near, and where its sparks
// are. Pure; ../explosions.js draws it.
//
// The blasts are solved and rendered ahead in Houdini
// (scripts/houdini/ships/blast_bake.py) and packed by
// scripts/ships/blast-pack.mjs: each take is three atlases of its frames
// (`pos`: its light from +x, +y, +z and its opacity; `neg`: from -x, -y, -z
// and its fire's heat; `mv`: its motion, its thickness and the temperature
// its fire shows) and a JSON of its scales and its curve (the fire's heat
// and temperature, frame by frame). Two families, because the physics
// differ: `vacuum` (a flash, gas swelling evenly with no rise and thinning
// fast, sparks flying straight and never slowing) and `air` (a ball rolling
// and climbing, smoke hanging, sparks slowing and falling).
//
// blastKind(size) → 'fighter' | 'freighter' | 'section': which bake a blast
//   `size` across (map units) plays
// blastTake(library, family, kind, u) → a take's name, or null: one of the
//   kind's takes (u in 0..1 picks), or the nearest kind's when it has none
// blastFiles(name, level) → { pos, neg, mv, meta }: its atlases at the
//   level's size (Ultra and High the big ones, the rest the small: the same
//   picture, lighter) and its JSON
// blastFrame(meta, t, rate) → { a, b, k, done }: the two frames `t` seconds
//   in falls between and how far from a to b, held on the last pair
// tileOf(meta, i) → [column, row]: frame i's tile, rows running down
// sixWay(light, spin) → { pos: [x, y, z], neg: [x, y, z] }: a light's
//   direction (toward it, in the eye's frame: x right, y up, z toward the
//   eye) as the weights of the six ways the bake was lit, on a card turned
//   `spin` radians on the screen
// blackbody(u) → [r, g, b], linear, its largest 1: the colour of the fire at
//   `u` of the bake's hottest (Planck's law through the eye's colour
//   matching, from about 1,250 K to 3,300 K)
// blastLight(meta, t) → { strength, colour, heat }: how it lights what is
//   near, in whites (over the bloom's line while it burns), `t` seconds in:
//   its flash as it goes up, then its fire's baked heat
// sparkPlan(size, family, rand, count) → sparks, drawn once at the burst
// sparkAt(spark, at, t, family) → { head, tail, heat, width }: where a
//   spark is and the streak its flight leaves in one shutter

export const BLASTS = Object.freeze({
  vacuum: Object.freeze({ fighter: Object.freeze([1]), freighter: Object.freeze([]), section: Object.freeze([]) }),
  air: Object.freeze({ fighter: Object.freeze([]), freighter: Object.freeze([]), section: Object.freeze([]) }),
});
export const BLAST_ROOT = '/blasts/v1';
const KINDS = ['fighter', 'freighter', 'section'];
const BIG = new Set(['ultra', 'high']);
export const TILE_BIG = 384;
export const TILE_SMALL = 192;
export const GLOW = 4; // its fire at its hottest, in whites: well over the bloom's line (universe/look.js: 1.7)
export const FLASH = 10; // its flash at its start, in whites
const FLASH_TIME = 0.025; // seconds: the flash's fall to a third
export const SHUTTER = 0.05; // seconds of a spark's flight its streak shows
const KELVIN_FROM = 700;
const KELVIN_SPAN = 2600;
// Planck's law at each temperature, through the CIE 1931 colour matching
// (Wyman, Sloan and Shirley's fit), to linear sRGB, its largest channel 1
const BLACKBODY = [
  [800, [1, 0, 0]],
  [1000, [1, 0.0287, 0]],
  [1200, [1, 0.0732, 0]],
  [1400, [1, 0.121, 0]],
  [1600, [1, 0.1698, 0]],
  [1900, [1, 0.2426, 0]],
  [2200, [1, 0.3132, 0.0281]],
  [2600, [1, 0.4021, 0.0833]],
  [3000, [1, 0.4842, 0.1546]],
  [3600, [1, 0.5942, 0.2836]],
  [4500, [1, 0.7317, 0.5035]],
  [6500, [1, 0.9444, 0.9926]],
];

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const pos0 = (v) => Math.max(v, 0) + 0; // (and never -0)

export function blastKind(size) {
  if (size < 1) return 'fighter';
  if (size < 4) return 'freighter';
  return 'section';
}

export function blastTake(library, family, kind, u = 0) {
  const kinds = library?.[family];
  if (!kinds) return null;
  const at = KINDS.indexOf(kind);
  // the kind's own takes, else the nearest kind's, the smaller first
  const order = [...KINDS].sort((x, y) => Math.abs(KINDS.indexOf(x) - at) - Math.abs(KINDS.indexOf(y) - at) || KINDS.indexOf(x) - KINDS.indexOf(y));
  for (const k of order) {
    const takes = kinds[k] ?? [];
    if (takes.length) return `${family}-${k}-${takes[Math.min(takes.length - 1, Math.floor(clamp01(u) * takes.length))]}`;
  }
  return null;
}

export function blastFiles(name, level, root = BLAST_ROOT) {
  const tile = BIG.has(level) ? TILE_BIG : TILE_SMALL;
  return { pos: `${root}/${name}-pos-${tile}.webp`, neg: `${root}/${name}-neg-${tile}.webp`, mv: `${root}/${name}-mv-${tile}.webp`, meta: `${root}/${name}.json` };
}

export function blastFrame(meta, t, rate = 1) {
  const last = meta.frames - 1;
  const f = Math.max(0, t * meta.fps * rate);
  const a = Math.min(Math.floor(f), last - 1);
  return { a, b: a + 1, k: Math.min(1, f - a), done: f >= last };
}

export function tileOf(meta, i) {
  return [i % meta.cols, Math.floor(i / meta.cols)];
}

export function sixWay([x, y, z], spin = 0) {
  // (the bake's frame is the card's, turned back by its spin)
  const c = Math.cos(spin);
  const s = Math.sin(spin);
  const bx = x * c + y * s;
  const by = -x * s + y * c;
  return { pos: [pos0(bx), pos0(by), pos0(z)], neg: [pos0(-bx), pos0(-by), pos0(-z)] };
}

export function blackbody(u) {
  const k = KELVIN_FROM + clamp01(u) * KELVIN_SPAN;
  if (k <= BLACKBODY[0][0]) return [...BLACKBODY[0][1]];
  for (let i = 1; i < BLACKBODY.length; i++) {
    const [k1, c1] = BLACKBODY[i];
    if (k <= k1) {
      const [k0, c0] = BLACKBODY[i - 1];
      const w = (k - k0) / (k1 - k0);
      return [c0[0] + (c1[0] - c0[0]) * w, c0[1] + (c1[1] - c0[1]) * w, c0[2] + (c1[2] - c0[2]) * w];
    }
  }
  return [...BLACKBODY[BLACKBODY.length - 1][1]];
}

// a frame's value of a per-frame curve, between frames
function curveAt(curve, meta, t, rate = 1) {
  if (!curve?.length) return 0;
  const { a, b, k } = blastFrame(meta, t, rate);
  return (curve[a] ?? 0) * (1 - k) + (curve[b] ?? 0) * k;
}

export function blastLight(meta, t, rate = 1) {
  const heat = curveAt(meta.curve?.heat, meta, t, rate);
  const temp = curveAt(meta.curve?.temp, meta, t, rate);
  // the flash as it goes up: the fuel's first burn, brightest at once, gone in a tenth of a second, whiter
  const flash = t < 10 * FLASH_TIME ? FLASH * Math.exp(-Math.max(0, t) / FLASH_TIME) : 0;
  const fire = GLOW * heat;
  const w = flash / (flash + fire + 1e-9);
  const c = blackbody(temp);
  const hot = blackbody(1);
  return { strength: fire + flash, colour: [c[0] + (hot[0] - c[0]) * w, c[1] + (hot[1] - c[1]) * w, c[2] + (hot[2] - c[2]) * w], heat };
}

export function sparkPlan(size, family, rand, count) {
  const fast = family === 'vacuum' ? 1 : 0.7;
  return Array.from({ length: count }, () => {
    const z = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const k = Math.sqrt(1 - z * z);
    return {
      dir: [Math.cos(a) * k, z, Math.sin(a) * k],
      speed: size * fast * (1.6 + rand() * 3.4),
      heat: 0.6 + rand() * 0.8,
      width: size * (0.004 + rand() * 0.005),
      life: 0.6 + rand() * 0.9,
    };
  });
}

const DRAG = 2.4; // in air, a second's
const FALL = 1.5; // in air, sizes a second squared

function flight(s, t, family) {
  if (t <= 0) return [0, 0, 0];
  if (family === 'vacuum') return [s.dir[0] * s.speed * t, s.dir[1] * s.speed * t, s.dir[2] * s.speed * t];
  const d = (s.speed * (1 - Math.exp(-DRAG * t))) / DRAG;
  const drop = 0.5 * FALL * (s.speed / 3) * t * t;
  return [s.dir[0] * d, s.dir[1] * d - drop, s.dir[2] * d];
}

export function sparkAt(s, at, t, family) {
  const h = flight(s, t, family);
  const tl = flight(s, Math.max(0, t - SHUTTER), family);
  return {
    head: [at[0] + h[0], at[1] + h[1], at[2] + h[2]],
    tail: [at[0] + tl[0], at[1] + tl[1], at[2] + tl[2]],
    // (cooling as it flies: a glowing bit of hull radiating its heat away)
    heat: s.heat * Math.exp(-t / (0.5 * s.life)) * (t < s.life ? 1 : 0),
    width: s.width,
  };
}

// How big a ship's death is, in metres, and how long it lasts: the table on #3307. The fireball's final radius for
// a ship `metres` long (its row in data/hulls.js) runs log to log between three rows: a TIE (60 kg burning), a GR-75
// (30 t) and one section of a Star Destroyer (1,000 t), each sized by the CCPS fireball law; past them, in proportion.
export const FIREBALLS = [
  [7.24, 11.4],
  [90, 90],
  [200, 290],
];
export function fireballRadius(metres) {
  const rows = FIREBALLS;
  if (metres <= rows[0][0]) return (rows[0][1] * metres) / rows[0][0];
  const last = rows[rows.length - 1];
  if (metres >= last[0]) return (last[1] * metres) / last[0];
  let i = 0;
  while (metres > rows[i + 1][0]) i++;
  const [[l0, r0], [l1, r1]] = [rows[i], rows[i + 1]];
  return r0 * Math.exp((Math.log(metres / l0) / Math.log(l1 / l0)) * Math.log(r1 / r0));
}

// its time to dark, in seconds, for a fireball `radius` metres: the CCPS law (diameter 5.8 M^(1/3) m; duration
// 0.45 M^(1/3) s below 30 t, 2.6 M^(1/6) s above), its burning mass M worked back from its size
export function darkSeconds(radius) {
  const mass = ((2 * radius) / 5.8) ** 3;
  return mass < 30000 ? 0.45 * Math.cbrt(mass) : 2.6 * mass ** (1 / 6);
}

// a take baked at one size, played for a ship `metres` long: { half: the card's half width in metres (the take's
// whole extent), s: the size played over the size baked, rate: how much faster than baked it plays } (slower, for a bigger one); null for a take with no stated size
export function blastScale(meta, metres) {
  if (!(meta?.extentMetres?.[0] > 0 && meta.radiusMetres > 0)) return null;
  const radius = fireballRadius(metres);
  const s = radius / meta.radiusMetres;
  return { half: (meta.extentMetres[0] / 2) * s, s, rate: darkSeconds(meta.radiusMetres) / darkSeconds(radius) };
}

// the card for frames a and b blended: { half: its half width in metres (times s, the size played over the size
// baked), sa, sb: how much wider it is than each frame's tile }. A take framed frame by frame (frameMetres, each
// frame's tile over its own gas) gives a card as wide as the wider of the two; one framed once, its whole extent.
export function blastCard(meta, a, b, s = 1) {
  const w = meta.frameMetres;
  if (!w?.length) return { half: ((meta.extentMetres?.[0] ?? 0) / 2) * s, sa: 1, sb: 1 };
  const wa = w[Math.min(a, w.length - 1)];
  const wb = w[Math.min(b, w.length - 1)];
  const card = Math.max(wa, wb);
  return { half: (card / 2) * s, sa: card / wa, sb: card / wb };
}
