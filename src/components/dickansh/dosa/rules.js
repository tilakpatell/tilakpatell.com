// Live dosa: the stall at the party at Granby Ct, as a game, as it was before
// the Tiffin House (./tiffin/) took its place. Nothing plays a shift now; its
// BATTERS feed ./tiffin/food.js. One shift at
// the tawa: six to eight guests come to the counter one at a time, each
// with an order, and the last of them is the King himself (his name
// ../names.js's, read when it's shown), wanting a family-size dosa and
// everything on it. The rules only, with no drawing in them: the tests play
// them.
//
// A dosa goes through four stations:
//   1. the ticket: the order, read off the guest. Scored by how long they
//      stood at the counter for it (`waited` against their `patience`);
//   2. the tawa: the right batter, poured and spread (as wide as the order
//      wants and as even as you swirled it), cooked to a doneness band
//      (pale, golden, crisp; raw and burnt are wrong for everyone) and the
//      right spoons of ghee;
//   3. fill and fold: the fillings asked for and no others, then the fold;
//   4. the plate: the sides asked for, each in its portion.
//
// shift(seed) → { seed, guests: [{ guest, order }] }, the same for a seed.
//   An order is { dish, batter, size, fillings, ghee, doneness, fold,
//   sides: { side: portion 1–3 }, patience (s), vip }.
// score(order, made, waited) → { stations: { order, tawa, fill, plate }
//   (0–100 each), total, stars (0–5), tip (₹) }. `made` is what the player
//   put on the plate: { batter, spread: { size, even }, cook, ghee,
//   fillings, fold, sides }.
// grade(results) → { grade (S–D), average, stars, of, tips, best, served }.
// spreadStep, cookStep: the tawa, a step at a time (the screen's timer
//   calls them); band(cook): the doneness a cook has reached.

import { nameOf } from '../names';

// ── the menu ──
export const BATTERS = {
  rice: { te: 'దోశ పిండి', en: 'Dosa batter', color: '#f4e6c1' },
  pesara: { te: 'పెసర పిండి', en: 'Green gram batter', color: '#b8c86a' },
  rava: { te: 'రవ్వ పిండి', en: 'Rava batter', color: '#f1e2b0' },
};

export const FILLINGS = {
  masala: { te: 'మసాలా', en: 'Masala (potato)', color: '#f2c12e' },
  onion: { te: 'ఉల్లిపాయ', en: 'Onion', color: '#c98ab8' },
  upma: { te: 'ఉప్మా', en: 'Upma', color: '#efe2b2' },
  karam: { te: 'కారం', en: 'Karam', color: '#c7261a' },
  podi: { te: 'పొడి', en: 'Podi', color: '#93522a' },
  cheese: { te: 'చీజ్', en: 'Cheese', color: '#ffd84d' },
  paneer: { te: 'పనీర్', en: 'Paneer', color: '#fff4d6' },
  ginger: { te: 'అల్లం పచ్చిమిర్చి', en: 'Ginger-chilli', color: '#6fae3c' },
};

// ghee goes on at the tawa, by the spoon
export const GHEE = { te: 'నెయ్యి', en: 'Ghee', color: '#ffe08a' };

export const FOLDS = {
  roll: { te: 'చుట్ట', en: 'Roll' },
  cone: { te: 'త్రికోణం', en: 'Cone' },
  half: { te: 'అర్ధచంద్రం', en: 'Half-moon' },
  open: { te: 'తెరిచిన', en: 'Open' },
};

export const SIDES = {
  coconut: { te: 'కొబ్బరి చట్నీ', en: 'Coconut chutney', color: '#f4f1e4' },
  gongura: { te: 'గోంగూర', en: 'Gongura', color: '#2f4a1e' },
  tomato: { te: 'టమాటా చట్నీ', en: 'Tomato chutney', color: '#c8321e' },
  avakaya: { te: 'ఆవకాయ', en: 'Avakaya', color: '#a9280f' },
  sambar: { te: 'సాంబార్', en: 'Sambar', color: '#d9781c' },
  peanut: { te: 'పల్లీ చట్నీ', en: 'Peanut chutney', color: '#c9a36a' },
};

// a side's portion: 0 none, 1 small, 2 regular, 3 extra
export const PORTIONS = [
  { te: 'వద్దు', en: 'None' },
  { te: 'కొంచెం', en: 'Small' },
  { te: 'మామూలు', en: 'Regular' },
  { te: 'ఎక్కువ', en: 'Extra' },
];

export const DONENESS = {
  raw: { te: 'పచ్చి', en: 'Raw', from: 0, to: 0.15 },
  pale: { te: 'లేత', en: 'Soft and pale', from: 0.15, to: 0.35 },
  golden: { te: 'బంగారు రంగు', en: 'Golden', from: 0.35, to: 0.62 },
  crisp: { te: 'కరకర', en: 'Crisp', from: 0.62, to: 0.82 },
  burnt: { te: 'మాడిపోయింది', en: 'Burnt', from: 0.82, to: Infinity },
};

export const DOSAS = {
  plain: { te: 'సాదా దోశ', en: 'Plain dosa', batter: 'rice', fillings: [], ghee: 0, fold: 'cone' },
  masala: { te: 'మసాలా దోశ', en: 'Masala dosa', batter: 'rice', fillings: ['masala'], ghee: 0, fold: 'roll' },
  podi: { te: 'పొడి దోశ', en: 'Podi dosa', batter: 'rice', fillings: ['podi'], ghee: 1, fold: 'open' },
  pesarattu: { te: 'పెసరట్టు', en: 'Pesarattu', batter: 'pesara', fillings: ['onion', 'ginger'], ghee: 0, fold: 'half' },
  gheekaram: { te: 'నెయ్యి కారం దోశ', en: 'Ghee karam dosa', batter: 'rice', fillings: ['karam'], ghee: 2, fold: 'half' },
  cheese: { te: 'చీజ్ దోశ', en: 'Cheese dosa', batter: 'rice', fillings: ['cheese'], ghee: 0, fold: 'cone' },
  onionrava: { te: 'ఉల్లి రవ్వ దోశ', en: 'Onion rava dosa', batter: 'rava', fillings: ['onion', 'ginger'], ghee: 1, fold: 'half' },
  mla: { te: 'ఎమ్మెల్యే పెసరట్టు', en: 'MLA pesarattu', batter: 'pesara', fillings: ['upma', 'onion', 'ginger'], ghee: 1, fold: 'half' },
  paneer: { te: 'పనీర్ దోశ', en: 'Paneer dosa', batter: 'rice', fillings: ['paneer', 'onion'], ghee: 0, fold: 'roll' },
};

export const MENU = { dosas: DOSAS, batters: BATTERS, fillings: FILLINGS, ghee: GHEE, folds: FOLDS, sides: SIDES, portions: PORTIONS, doneness: DONENESS };

// the dishes a guest picks from, early, mid-shift and late
const TIERS = [
  ['plain', 'masala', 'podi'],
  ['pesarattu', 'gheekaram', 'cheese', 'onionrava'],
  ['mla', 'paneer', 'gheekaram', 'onionrava'],
];
const tierOf = (dish) => (TIERS[0].includes(dish) ? 0 : TIERS[1].includes(dish) ? 1 : 2);
const EXTRAS = ['onion', 'ginger', 'cheese', 'karam', 'podi', 'paneer'];

// how wide the batter should go, as a share of the tawa
export const SPREAD = { regular: 0.7, family: 0.9 };
export const MAX_GHEE = 3;

// ── the guests ──
// `patience`: how long they'll stand at the counter happily, as a share of
// the shift's clock; `lines`: what they say, by how it went
export const GUESTS = [
  {
    id: 'ravi',
    name: 'Ravi uncle',
    patience: 1.05,
    lines: {
      great: ['This is how my mother made it. Don’t tell my wife I said that.', 'Excellent. I’m telling everyone at the next wedding.'],
      fine: ['Good, good. A little more practice and you’ll get there.', 'Not bad. My cousin in Vijayawada does it crispier.'],
      poor: ['Beta, I’ll just have the idli.', 'Hm. Is the cook on a break?'],
    },
  },
  {
    id: 'photographer',
    name: 'The photographer',
    patience: 0.85,
    lines: {
      great: ['Hold it there. One more. One more. Perfect, it’s the cover.', 'This dosa photographs better than the groom.'],
      fine: ['I’ll fix the colour in the edit.', 'Fine. Shoot it from the good side.'],
      poor: ['I’m not putting that in the album.', 'Can we do a retake?'],
    },
  },
  {
    id: 'dj',
    name: 'DJ Bunny',
    patience: 0.8,
    lines: {
      great: ['That dosa just dropped the beat. Back to the decks!', 'Ten out of ten, playing your song next.'],
      fine: ['Solid groove. Needed a bit more bass.', 'Good enough to dance on.'],
      poor: ['Record scratch. What was that?', 'I’ll need a whole remix of this one.'],
    },
  },
  {
    id: 'aunty',
    name: 'Aunty from Hyderabad',
    patience: 1.1,
    lines: {
      great: ['Finally, someone who knows gongura. Who taught you?', 'Ah, now this is Hyderabad standard.'],
      fine: ['Okay okay. Back home we put more love in it.', 'Fine. Next time, more karam.'],
      poor: ['Amma, this is not how it’s done.', 'I’ll be speaking to your manager. Who is your manager?'],
    },
  },
  {
    id: 'drummer',
    name: 'The band’s drummer',
    patience: 0.9,
    lines: {
      great: ['Ba-dum-tss. That’s a perfect dosa.', 'Right on the beat. Like a rimshot.'],
      fine: ['Bit off tempo, but I’ll eat it.', 'Keeps time. Mostly.'],
      poor: ['That was a dropped stick.', 'Even the cymbals winced.'],
    },
  },
  {
    id: 'cousin',
    get name() {
      return `${nameOf('nick')}’s cousin`;
    },
    patience: 1,
    lines: {
      great: ['The King will hear about this. In a good way.', 'You’re hired. Permanently. For every function.'],
      fine: ['Respectable. The King has had worse.', 'Not bad for a stranger.'],
      poor: ['The King will hear about this.', 'I’ll pretend I didn’t see that.'],
    },
  },
  {
    id: 'chintu',
    name: 'Chintu, aged nine',
    patience: 0.7,
    lines: {
      great: ['BEST. DOSA. EVER. Can I have another one?', 'Whoa. Can you teach me?'],
      fine: ['Okay, it’s nice. Is there ice cream after?', 'Mm. I ate the crispy bit first.'],
      poor: ['Ewww.', 'I’m telling my mum.'],
    },
  },
  {
    id: 'neighbour',
    name: 'The neighbour from No. 12',
    patience: 1.2,
    lines: {
      great: ['Worth the noise. I take back the complaint.', 'Lovely. I’ll stay for one more song.'],
      fine: ['Nice enough. Keep the music down.', 'Pleasant. Like the party.'],
      poor: ['I came over about the noise, and now this.', 'I’m going home.'],
    },
  },
  {
    id: 'lakshmi',
    name: 'Lakshmi aunty',
    patience: 1,
    lines: {
      great: ['Chala bagundi! Give me your number for my daughter’s function.', 'Too good. I’m taking a photo for the family group.'],
      fine: ['Bagane undi. A pinch more salt next time.', 'Nice. But not like mine.'],
      poor: ['Ayyo. Who let you near the tawa?', 'Let me show you how. Move.'],
    },
  },
  {
    id: 'caterer',
    name: 'The caterer, checking on you',
    patience: 0.9,
    lines: {
      great: ['That’s my kitchen’s standard. Good work.', 'Keep that up and you’re on the next booking.'],
      fine: ['Passable. Faster next time.', 'Don’t let the queue see you sweat.'],
      poor: ['We do not serve that. Again.', 'Off the tawa, please.'],
    },
  },
];

export const KING = {
  id: 'king',
  get name() {
    return nameOf('king');
  },
  patience: 1,
  lines: {
    great: ['The King is pleased. Thaggedhe le! Write your name on the wall.', 'Royal approval. This stall is now by appointment to the King.'],
    fine: ['The King has tasted better. And worse. Mostly better.', 'Acceptable. The King will allow a second attempt next year.'],
    poor: ['The King is… the King will have the cake.', 'Off with its fold.'],
  },
};

// ── a shift ──
// a small, fast, seeded generator (mulberry32): the same seed, the same shift
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const shuffle = (r, list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// d: how far into the shift, 0 for the first guest to 1 for the last before the King
function orderFor(r, d, temper) {
  const dish = pick(r, TIERS[d < 0.34 ? 0 : d < 0.67 ? 1 : 2]);
  const base = DOSAS[dish];
  const fillings = [...base.fillings];
  const more = d >= 0.75 ? 2 : d >= 0.4 ? 1 : 0;
  for (const f of shuffle(r, EXTRAS)) {
    if (fillings.length >= base.fillings.length + more) break;
    if (!fillings.includes(f)) fillings.push(f);
  }
  const doneness = d < 0.3 ? 'golden' : pick(r, ['golden', 'crisp', 'crisp', 'pale']);
  const others = Object.keys(FOLDS).filter((f) => f !== base.fold);
  const fold = d >= 0.5 && r() < 0.5 ? pick(r, others) : base.fold;
  const ghee = Math.min(MAX_GHEE, base.ghee + (d >= 0.35 && r() < 0.5 ? 1 : 0));
  const n = Math.min(4, 1 + Math.floor(d * 3.2));
  const sides = {};
  for (const s of shuffle(r, Object.keys(SIDES)).slice(0, n)) sides[s] = d < 0.3 ? 2 : pick(r, [1, 2, 3]);
  const patience = Math.round((95 - 25 * d) * temper);
  return { dish, batter: base.batter, size: 'regular', fillings, ghee, doneness, fold, sides, patience, vip: false };
}

// the King's: a family-size MLA pesarattu with everything, rolled, crisp,
// three spoons of ghee and five sides
function kingOrder(r) {
  const sides = {};
  const five = shuffle(r, Object.keys(SIDES)).slice(0, 5);
  five.forEach((s, i) => (sides[s] = i < 2 ? 3 : pick(r, [1, 2, 3])));
  return {
    dish: 'mla',
    batter: 'pesara',
    size: 'family',
    fillings: ['upma', 'onion', 'ginger', 'cheese', 'paneer'],
    ghee: 3,
    doneness: 'crisp',
    fold: 'roll',
    sides,
    patience: 170,
    vip: true,
  };
}

export function shift(seed = 1) {
  const r = rng(seed);
  const count = 6 + Math.floor(r() * 3);
  const crowd = shuffle(r, GUESTS).slice(0, count - 1);
  const guests = crowd.map((guest, i) => ({ guest, order: orderFor(r, i / (count - 2), guest.patience) }));
  guests.push({ guest: KING, order: kingOrder(r) });
  return { seed, guests };
}

// how much an order asks of you (the tests hold the shift to growing it)
export function hardness(o) {
  const amounts = Object.values(o.sides).reduce((a, n) => a + Math.abs(n - 2) * 0.5, 0);
  return o.fillings.length + o.ghee * 0.5 + Object.keys(o.sides).length + amounts + (o.doneness !== 'golden' ? 1 : 0) + (o.fold !== DOSAS[o.dish].fold ? 1 : 0) + (o.size === 'family' ? 2 : 0) + tierOf(o.dish);
}

// ── the tawa ──
const SPREAD_RATE = 0.22; // of the tawa's radius a second, while held
const SWIRL = 0.22; // evenness for each full turn of the ladle
const AUTO_SWIRL = 0.2; // evenness a second, spreading by key (the ladle swirls itself)
const COOK_RATE = 0.085; // a second, on a regular dosa

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// spread held for dt seconds, the ladle turned `turn` radians meanwhile
export function spreadStep(s, dt, turn = 0, auto = false) {
  return {
    size: clamp01(s.size + dt * SPREAD_RATE),
    even: clamp01(s.even + (Math.abs(turn) / (Math.PI * 2)) * SWIRL + (auto ? dt * AUTO_SWIRL : 0)),
  };
}

// a family-size dosa cooks a little slower
export const cookStep = (cook, dt, size = 'regular') => Math.min(1.2, cook + dt * COOK_RATE * (size === 'family' ? 0.8 : 1));

export function band(cook) {
  for (const [id, b] of Object.entries(DONENESS)) if (cook < b.to) return id;
  return 'burnt';
}

function doneScore(target, cook) {
  const b = band(cook);
  if (b === target) return 1;
  if (b === 'burnt') return 0;
  if (b === 'raw') return 0.1;
  const { from, to } = DONENESS[target];
  const off = cook < from ? from - cook : cook - to;
  return Math.max(0.2, 1 - off * 3);
}

// ── scoring ──
const WEIGHTS = { order: 0.15, tawa: 0.35, fill: 0.25, plate: 0.25 };
const STARS = [95, 82, 65, 50, 30]; // the least total for 5, 4, 3, 2 and 1 stars
const TIPS = [0, 0, 10, 20, 40, 60]; // ₹, by stars

export const stars = (total) => {
  const i = STARS.findIndex((least) => total >= least);
  return i < 0 ? 0 : 5 - i;
};

// the ticket's station: served within 60% of their patience is full marks,
// none left by 140%
function waitScore(waited, patience) {
  const w = waited / patience;
  return w <= 0.6 ? 100 : Math.max(0, Math.round(100 - (w - 0.6) * 125));
}

function tawaScore(o, m) {
  const target = SPREAD[o.size];
  const err = Math.abs((m.spread?.size ?? 0) - target);
  const wide = err <= 0.05 ? 1 : Math.max(0, 1 - (err - 0.05) * 4);
  const spread = 30 * wide * (0.4 + 0.6 * clamp01(m.spread?.even ?? 0));
  const ghee = 10 * Math.max(0, 1 - Math.abs((m.ghee ?? 0) - o.ghee) * 0.5);
  return (m.batter === o.batter ? 20 : 0) + spread + 40 * doneScore(o.doneness, m.cook ?? 0) + ghee;
}

function fillScore(o, m) {
  const got = new Set(m.fillings ?? []);
  const want = new Set(o.fillings);
  const hit = [...want].filter((f) => got.has(f)).length;
  const extra = [...got].filter((f) => !want.has(f)).length;
  const ratio = want.size + extra === 0 ? 1 : hit / (want.size + extra);
  return 70 * ratio + (m.fold === o.fold ? 30 : 0);
}

function plateScore(o, m) {
  const got = m.sides ?? {};
  const want = Object.entries(o.sides);
  let sum = 0;
  for (const [s, n] of want) {
    const has = got[s] ?? 0;
    sum += has === n ? 1 : has > 0 && Math.abs(has - n) === 1 ? 0.5 : 0;
  }
  const extra = Object.entries(got).filter(([s, n]) => n > 0 && !(s in o.sides)).length;
  return want.length ? (100 * Math.max(0, sum - extra * 0.25)) / want.length : extra ? 75 : 100;
}

export function score(order, made, waited = 0) {
  const stations = {
    order: waitScore(waited, order.patience),
    tawa: Math.round(tawaScore(order, made)),
    fill: Math.round(fillScore(order, made)),
    plate: Math.round(plateScore(order, made)),
  };
  const total = Math.round(Object.entries(WEIGHTS).reduce((a, [k, w]) => a + stations[k] * w, 0));
  const s = stars(total);
  const quick = waited <= order.patience * 0.5 && s >= 4 ? 10 : 0;
  const tip = (TIPS[s] + quick) * (order.vip ? 3 : 1);
  return { stations, total, stars: s, tip };
}

// the dosa the order asks for, made exactly (the tests' yardstick, and the
// screen's picture of what's wanted)
export function perfect(o) {
  const { from, to } = DONENESS[o.doneness];
  return {
    batter: o.batter,
    spread: { size: SPREAD[o.size], even: 1 },
    cook: (from + to) / 2,
    ghee: o.ghee,
    fillings: [...o.fillings],
    fold: o.fold,
    sides: { ...o.sides },
  };
}

// what the guest says: a line from their great, fine or poor ones
export function line(guest, s, salt = 0) {
  const pool = guest.lines[s >= 4 ? 'great' : s >= 2 ? 'fine' : 'poor'];
  return pool[Math.abs(Math.floor(salt)) % pool.length];
}

// ── the shift's grade ──
export const GRADES = ['S', 'A', 'B', 'C', 'D'];
const GRADE_AT = [92, 80, 65, 50]; // the least average for S, A, B and C

export function grade(results) {
  const n = results.length;
  const mean = n ? results.reduce((a, r) => a + r.total, 0) / n : 0;
  const i = GRADE_AT.findIndex((least) => mean >= least);
  let best = -1;
  results.forEach((r, k) => {
    if (best < 0 || r.total > results[best].total) best = k;
  });
  return {
    grade: i < 0 ? 'D' : GRADES[i],
    average: Math.round(mean),
    stars: results.reduce((a, r) => a + r.stars, 0),
    of: n * 5,
    tips: results.reduce((a, r) => a + r.tip, 0),
    best,
    served: n,
  };
}

// the best shift kept on this device: the better grade, or more stars at the same grade
export function keepBest(prev, g) {
  const next = { best: g.grade, stars: g.stars };
  const was = GRADES.indexOf(prev?.best);
  if (was < 0) return next;
  const now = GRADES.indexOf(g.grade);
  if (now < was || (now === was && g.stars > (prev.stars ?? 0))) return next;
  return { best: prev.best, stars: prev.stars ?? 0 };
}
