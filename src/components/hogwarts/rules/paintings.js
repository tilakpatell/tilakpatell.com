// The castle’s pictures (rooms/paintings/): what there is to hang, and where
// each goes. Pure, so a room and its tests read the same answers.
//
// The catalogue is invented, every picture of it: sitters put together from
// a seed (a skin, an age, a hair and a hat, a coat and a collar, a ground, a
// thing held), the staircase’s named few given by hand (rules/portraits.js
// says who they are), and the other kinds a school like this collects:
// landscapes, still lifes, hunts and feasts, maps, star charts, plates of
// plants and of beasts, tapestries. No copy of any real painting, and no one’s
// likeness.
//
//   KINDS: the kinds there are; PAPER: those painted on paper (never hung mirrored: they have writing)
//   CATALOGUE: [{ id, kind, aspect (w / h), seed, … what its painter reads }]
//   subjectOf(id) → the subject or null
//   salon(rect, rnd, { min, gap, max }) → [{ x, y, w, h }]: a wall’s rectangle cut into pieces for a crowded hang
//   hang(spots, { seed, apart, kinds }) → [{ …spot, subject, w, h, flip }]
//     spot: { id, at: [x, y, z], w, h (the room it has), kinds?, subject? }: each given the subject that fits
//     its shape best and isn’t hung within `apart` metres already, and sized to it inside its room
//   frameFor(subject, rnd) → 'gilt' | 'oak' | 'oval' | 'ebony' | 'rod'
//   plan(frames, { per, coarsePer }) → { atlases: [{ fine, ids }], where: { frameId: atlas index } }
//   cellRect(i, { grid, size, aspect, gutter }) → { x, y, w, h, uv }: a subject’s place in an atlas

export const KINDS = ['portrait', 'landscape', 'stilllife', 'hunt', 'feast', 'map', 'stars', 'botany', 'creature', 'tapestry'];
export const PAPER = new Set(['map', 'stars', 'botany', 'creature']);

// a seeded random (mulberry32), so a catalogue is the same every visit
export function rand(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rnd, list) => list[Math.floor(rnd() * list.length) % list.length];

// ── sitters
const SKINS = ['fair', 'fair', 'rosy', 'rosy', 'olive', 'brown', 'dark', 'pale'];
const HAIR = ['#2a1a10', '#4a2e1a', '#6a4426', '#8a5a2a', '#b88a4a', '#a04a22', '#d8d0c0', '#9a9a94', '#1a1210'];
const DRESS = ['#1e1a20', '#2a1a14', '#5a1a1e', '#1e2e4a', '#24402a', '#4a2a5a', '#6a4a1e', '#2e2e34', '#7a2a20', '#1a3a3a'];
const TONES = ['#3a2a1c', '#2e2a20', '#3a3024', '#24201c', '#2a3028', '#3a2622'];
const ACCENTS = ['#6a1a20', '#2a4a2a', '#5a3a14', '#2a2a5a', '#5a1a3a'];
const IRIS = ['#3a2a1a', '#4a6a7a', '#5a4a2a', '#2a3a4a', '#4a5a3a'];

export function sitterOf(seed) {
  const r = rand(seed);
  const sex = r() < 0.5 ? 'f' : 'm';
  const age = r();
  const grey = age > 0.72;
  const hair = grey ? pick(r, ['#d8d0c0', '#9a9a94', '#c8c0b0']) : pick(r, HAIR.slice(0, 6));
  const style = sex === 'f' ? pick(r, ['long', 'bun', 'curls', 'long', 'bun']) : pick(r, age > 0.6 ? ['bald', 'short', 'short', 'curls'] : ['short', 'short', 'curls', 'long']);
  const beard = sex === 'm' ? pick(r, age > 0.5 ? ['full', 'full', 'goatee', 'moustache', 'none'] : ['none', 'none', 'moustache', 'goatee', 'stubble']) : 'none';
  const hat = pick(r, sex === 'f' ? ['none', 'none', 'coif', 'tall', 'turban'] : ['none', 'none', 'cap', 'tall', 'brim', 'turban']);
  return {
    sex,
    age,
    skin: pick(r, SKINS),
    hair,
    style: hat === 'coif' ? 'bun' : style,
    beard,
    hat,
    hatColour: pick(r, DRESS),
    turn: (r() - 0.5) * 0.5,
    eyes: pick(r, IRIS),
  };
}

function portraitOf(i) {
  const seed = 9001 + i * 131;
  const r = rand(seed + 7);
  const sitter = sitterOf(seed);
  const pose = pick(r, ['bust', 'bust', 'bust', 'half', 'half', 'standing', 'pair']);
  const aspect = { bust: 0.8, half: 0.76, standing: 0.62, pair: 1.25 }[pose];
  return {
    id: `p${i}`,
    kind: 'portrait',
    pose,
    aspect,
    seed,
    sitter,
    second: pose === 'pair' ? sitterOf(seed + 3) : undefined,
    dress: pick(r, DRESS),
    dress2: pick(r, DRESS),
    collar: pick(r, sitter.sex === 'f' ? ['lace', 'ruff', 'none', 'chain', 'lace'] : ['ruff', 'band', 'lace', 'chain', 'stock', 'none']),
    ground: pick(r, ['dark', 'dark', 'curtain', 'window', 'column']),
    tone: pick(r, TONES),
    accent: pick(r, ACCENTS),
    holds: pose === 'half' ? pick(r, ['book', 'letter', 'skull', 'orb', 'flower', 'quill']) : pose === 'standing' ? pick(r, ['staff', 'none']) : 'none',
    open: r() < 0.4,
  };
}

// the staircase’s named sitters (rules/portraits.js), each as their own picture
const NAMED = [
  { id: 'cadogan', pose: 'rider', aspect: 1.2, dress: '#8a8f96', accent: '#b02a2a', coat: '#9a9c9e', tone: '#3a4a3a', light: '#e8d8a8' },
  { id: 'violet', pose: 'bust', aspect: 0.8, sitter: { sex: 'f', age: 0.5, skin: 'rosy', hair: '#5a3a5a', style: 'curls', hat: 'none', turn: 0.15, eyes: '#4a3a5a' }, dress: '#5a2a6a', collar: 'lace', ground: 'curtain', tone: '#4a2a3a', accent: '#7a3a8a' },
  { id: 'monks', kind: 'feast', aspect: 1.7, monks: true, tone: '#2a1e14', dress: '#5a4030' },
  { id: 'quill', pose: 'half', aspect: 0.76, sitter: { sex: 'f', age: 0.8, skin: 'pale', hair: '#c8c0b0', style: 'bun', hat: 'none', turn: -0.18, eyes: '#4a6a7a' }, dress: '#2a4a6a', collar: 'band', ground: 'dark', tone: '#2a2a3a', holds: 'book' },
  { id: 'thwaite', pose: 'standing', aspect: 0.62, sitter: { sex: 'm', age: 0.45, skin: 'olive', hair: '#2a1a10', style: 'short', beard: 'goatee', hat: 'none', turn: 0.2 }, dress: '#4a5a7a', collar: 'ruff', tone: '#2e3a3a', holds: 'staff' },
  { id: 'teague', pose: 'half', aspect: 0.76, sitter: { sex: 'f', age: 0.85, skin: 'rosy', hair: '#d8d0c0', style: 'bun', hat: 'coif', turn: -0.12, eyes: '#5a4a2a' }, dress: '#4a6a3a', collar: 'none', ground: 'window', tone: '#3a2a1a', holds: 'goblet' },
  { id: 'ash', pose: 'bust', aspect: 0.8, sitter: { sex: 'f', age: 0.6, skin: 'brown', hair: '#1a1210', style: 'long', hat: 'tall', hatColour: '#1a1a3e', turn: 0.2, eyes: '#2a1a10' }, dress: '#3a2a5a', collar: 'chain', ground: 'dark', tone: '#1a1a2e', light: '#a898c8' },
  { id: 'gorse', pose: 'half', aspect: 0.76, sitter: { sex: 'f', age: 0.35, skin: 'fair', hair: '#a04a22', style: 'long', hat: 'none', turn: -0.25, eyes: '#4a5a3a' }, dress: '#3a6a4a', collar: 'lace', ground: 'column', tone: '#4a3a2a', holds: 'flower' },
  { id: 'tufts', pose: 'pair', aspect: 1.25, sitter: { sex: 'm', age: 0.6, skin: 'rosy', hair: '#8a5a2a', style: 'short', beard: 'full', hat: 'none', turn: 0 }, second: { sex: 'm', age: 0.62, skin: 'rosy', hair: '#8a5a2a', style: 'bald', beard: 'full', hat: 'none', turn: 0 }, dress: '#8a5a2a', dress2: '#5a3a1a', collar: 'ruff', ground: 'dark', tone: '#2a3a2a' },
  { id: 'spaniel', pose: 'beast', aspect: 0.85, coat: '#8a5a30', accent: '#6a1a2a', tone: '#3a2a2a', light: '#c8a070' },
  { id: 'sleeper', pose: 'sleeper', aspect: 1.2, sitter: { sex: 'm', age: 0.05, skin: 'fair', hair: '#6a4426', style: 'short', hat: 'none' }, dress: '#2a3a6a', tone: '#2a2a3a' },
  { id: 'fenwick', pose: 'standing', aspect: 0.62, sitter: { sex: 'm', age: 0.75, skin: 'fair', hair: '#d8d0c0', style: 'short', beard: 'full', hat: 'tall', hatColour: '#4a1a4a', turn: -0.15 }, dress: '#6a2a6a', collar: 'chain', tone: '#3a2a22' },
  { id: 'fatlady', pose: 'lady', aspect: 0.65, sitter: { sex: 'f', age: 0.5, skin: 'rosy', hair: '#6a3a22', style: 'curls', hat: 'none', turn: 0.1, eyes: '#3a2a1a' }, dress: '#e07a9a', ground: 'curtain', tone: '#3a1e2a', accent: '#8a2a4a' },
  { id: 'fatladyBack', pose: 'lady', aspect: 0.65, back: true, sitter: { sex: 'f', hair: '#6a3a22', skin: 'rosy' }, dress: '#e07a9a', ground: 'curtain', tone: '#3a1e2a', accent: '#8a2a4a' },
  { id: 'empty', pose: 'empty', aspect: 1.2, tone: '#2e2a22', dress: '#3a5a3a' },
].map((s, i) => ({ kind: 'portrait', seed: 701 + i * 37, collar: 'none', holds: 'none', ...s, sitter: s.sitter ? { beard: 'none', hat: 'none', style: 'short', ...s.sitter } : undefined }));

// ── the other kinds, each a few variants from a seed and a theme
const LANDSCAPES = [
  { theme: 'loch', sky: 'dusk' },
  { theme: 'moor', sky: 'grey' },
  { theme: 'valley', sky: 'day' },
  { theme: 'sea', sky: 'storm' },
  { theme: 'winter', sky: 'grey' },
  { theme: 'forest', sky: 'day' },
  { theme: 'loch', sky: 'day' },
  { theme: 'ruin', sky: 'dusk' },
  { theme: 'mountains', sky: 'day' },
  { theme: 'river', sky: 'dusk' },
  { theme: 'sea', sky: 'day' },
  { theme: 'moor', sky: 'night' },
];
const STILLS = ['fruit', 'game', 'vanitas', 'flowers', 'kitchen', 'books', 'potions', 'flowers'];
const MAPS = ['isles', 'coast', 'lake', 'isles', 'estate'];
const STARS = ['north', 'south', 'planets'];
const PLANTS = ['bulb', 'climber', 'tree', 'fern', 'thistle', 'pod', 'lily', 'mushroom', 'vine', 'cactus'];
const BEASTS = ['hare', 'serpent', 'lizard', 'moth', 'owl', 'toad', 'crab', 'drake'];
const TAPESTRIES = ['hunt', 'garden', 'heraldic', 'unicorn', 'feast'];

export const CATALOGUE = [
  ...NAMED,
  ...Array.from({ length: 64 }, (_, i) => portraitOf(i)),
  ...LANDSCAPES.map((v, i) => ({ id: `l${i}`, kind: 'landscape', aspect: i % 3 === 2 ? 1.25 : 1.5, seed: 3001 + i * 53, ...v })),
  ...STILLS.map((theme, i) => ({ id: `s${i}`, kind: 'stilllife', aspect: i % 2 ? 1.25 : 0.82, seed: 4001 + i * 59, theme })),
  ...[0, 1, 2, 3].map((i) => ({ id: `h${i}`, kind: 'hunt', aspect: 1.6, seed: 5001 + i * 61, sky: ['day', 'dusk', 'grey', 'day'][i] })),
  ...[0, 1, 2].map((i) => ({ id: `f${i}`, kind: 'feast', aspect: 1.7, seed: 5501 + i * 67 })),
  ...MAPS.map((theme, i) => ({ id: `m${i}`, kind: 'map', aspect: 1.35, seed: 6001 + i * 71, theme })),
  ...STARS.map((theme, i) => ({ id: `c${i}`, kind: 'stars', aspect: theme === 'planets' ? 1.3 : 1, seed: 6501 + i * 73, theme })),
  ...PLANTS.map((theme, i) => ({ id: `b${i}`, kind: 'botany', aspect: 0.72, seed: 7001 + i * 79, theme })),
  ...BEASTS.map((theme, i) => ({ id: `k${i}`, kind: 'creature', aspect: 0.76, seed: 7501 + i * 83, theme })),
  ...TAPESTRIES.map((theme, i) => ({ id: `t${i}`, kind: 'tapestry', aspect: i % 2 ? 0.66 : 1.5, seed: 8001 + i * 89, theme })),
];
const BY_ID = new Map(CATALOGUE.map((s) => [s.id, s]));
// (a sitter looking one way or the other: 'violet@-1' is Violet with her eyes to the left, for eyes that follow you)
export function subjectOf(id) {
  if (BY_ID.has(id)) return BY_ID.get(id);
  const [base, look] = String(id).split('@');
  const s = BY_ID.get(base);
  if (!s || look == null || !Number.isFinite(Number(look))) return null;
  return { ...s, id, look: Number(look), seed: s.seed };
}

// ── atlases: the frames’ subjects put into atlases of `per` cells each, a group’s together
// (a frame that changes what it shows names the others in `also`, and they land in its atlas)
export function plan(frames, { per = 16, coarsePer = 64 } = {}) {
  const groups = new Map();
  for (const f of frames) {
    const key = f.group ?? (f.fine ? 'fine' : 'coarse');
    if (!groups.has(key)) groups.set(key, { key, fine: Boolean(f.fine), ids: [] });
    const g = groups.get(key);
    for (const id of [...(f.also ?? []), f.subject]) if (id && !g.ids.includes(id)) g.ids.push(id);
  }
  const atlases = [];
  const where = {}; // frame id → atlas index
  for (const g of groups.values()) {
    const cap = g.fine ? per : coarsePer;
    const first = atlases.length;
    for (let i = 0; i < g.ids.length; i += cap) atlases.push({ fine: g.fine, ids: g.ids.slice(i, i + cap) });
    for (const f of frames) if ((f.group ?? (f.fine ? 'fine' : 'coarse')) === g.key) where[f.id] = first + Math.floor(g.ids.indexOf(f.subject) / cap);
  }
  return { atlases, where };
}

// where a subject sits in its atlas: its cell, the picture fitted to its shape inside it, a gutter round
// (x, y, w, h in pixels down from the top left; uv: [u0, v0, du, dv] the same as fractions)
export function cellRect(i, { grid, size, aspect = 1, gutter = 3 }) {
  const cell = size / grid;
  const room = cell - gutter * 2;
  const w = aspect >= 1 ? room : room * aspect;
  const h = aspect >= 1 ? room / aspect : room;
  const x = (i % grid) * cell + (cell - w) / 2;
  const y = Math.floor(i / grid) * cell + (cell - h) / 2;
  const inset = 1;
  return { x, y, w, h, uv: [(x + inset) / size, (y + inset) / size, (w - inset * 2) / size, (h - inset * 2) / size] };
}

// ── a crowded hang: a wall’s rectangle cut into pieces, the cuts never too near an edge
export function salon(rect, rnd, { min = 0.55, gap = 0.12, max = 1.8 } = {}) {
  const out = [];
  const cut = (x, y, w, h, depth) => {
    const big = Math.max(w, h);
    const canSplit = big > min * 2 + gap;
    const stop = !canSplit || (big < max && rnd() < 0.35 + depth * 0.08);
    if (stop) {
      if (w - gap > min * 0.7 && h - gap > min * 0.7) out.push({ x: x + gap / 2, y: y + gap / 2, w: w - gap, h: h - gap });
      return;
    }
    const k = 0.32 + rnd() * 0.36;
    if (w >= h) {
      const a = Math.max(min + gap, Math.min(w - min - gap, w * k));
      cut(x, y, a, h, depth + 1);
      cut(x + a, y, w - a, h, depth + 1);
    } else {
      const a = Math.max(min + gap, Math.min(h - min - gap, h * k));
      cut(x, y, w, a, depth + 1);
      cut(x, y + a, w, h - a, depth + 1);
    }
  };
  cut(rect.x, rect.y, rect.w, rect.h, 0);
  return out;
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// the subject that fits each spot: its kinds, its shape nearest the spot’s, nothing hung within `apart` already
export function hang(spots, { seed = 1, apart = 8, kinds = ['portrait'], pool = CATALOGUE } = {}) {
  const r = rand(seed);
  const placed = new Map(); // subject id → [at] where it hangs already
  const nearest = (id, at) => (placed.get(id) ?? []).reduce((m, p) => Math.min(m, dist(p, at)), Infinity);
  return spots.map((spot) => {
    let subject = spot.subject ? subjectOf(spot.subject) : null;
    if (!subject) {
      const want = spot.kinds ?? kinds;
      const shape = spot.w / spot.h;
      // (each judged by how far its shape is from the spot’s, and how near the nearest of it already hung)
      let bestScore = Infinity;
      for (const s of pool) {
        if (!want.includes(s.kind) || NAMED_IDS.has(s.id)) continue;
        const near = nearest(s.id, spot.at);
        const fit = Math.abs(Math.log(s.aspect / shape));
        const score = fit * 3 + (near < apart ? 10 + (apart - near) : 0) - Math.min(near, apart * 3) * 0.01 + r() * 0.4;
        if (score < bestScore) {
          bestScore = score;
          subject = s;
        }
      }
    }
    if (!subject) return { ...spot, subject: null };
    if (!placed.has(subject.id)) placed.set(subject.id, []);
    placed.get(subject.id).push(spot.at);
    // (sized to the subject’s shape inside the room the spot has)
    const a = subject.aspect;
    const w = Math.min(spot.w, spot.h * a);
    const h = w / a;
    return { ...spot, subject: subject.id, w, h, flip: !PAPER.has(subject.kind) && subject.kind !== 'tapestry' && r() < 0.5 && !spot.subject };
  });
}
const NAMED_IDS = new Set(NAMED.map((s) => s.id));

export function frameFor(subject, rnd) {
  if (!subject) return 'gilt';
  if (subject.kind === 'tapestry') return 'rod';
  if (PAPER.has(subject.kind)) return subject.kind === 'map' ? 'oak' : 'ebony';
  if (subject.kind === 'portrait' && (subject.pose === 'bust' || subject.pose === 'beast') && rnd() < 0.3) return 'oval';
  return rnd() < 0.72 ? 'gilt' : rnd() < 0.6 ? 'oak' : 'ebony';
}
