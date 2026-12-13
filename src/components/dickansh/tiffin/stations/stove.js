// The stove: upma, pongal, the meals’ pappu, curd rice, the Hyderabadi
// biryani and the Andhra and Telangana curries, made as you like. Out on
// its worktop: a bin of each thing the dishes open put in the pot (and a
// few they don’t), the chopping board and its knife, the ladle, the lid
// and, when the biryani’s open, the dough to seal it. Drop a thing into the
// pot, or a raw one onto the board first (the tomatoes chopped, the
// chillies slit, the okra into rounds, the brinjals slit and stuffed, the
// chicken, the mutton and the fish cut, the prawns cleaned: PREP): the
// knife sweeps to and fro over it on its own and comes down where it is
// when you click, and the board’s tipped into the pot when you like. Stir
// it round with the ladle: while there’s something in the pot and the lid’s
// off, bits catch on its bottom one after another, darkening as they heat,
// and the ladle coming round over one scrapes it off (left, it burns on).
// Put the lid on and it simmers by itself (half a minute or more, longer
// for meat, quick for prawns), then catches if it’s left; seal the
// biryani’s lid with dough (circle it) for its dum. Take it off onto your
// tray whenever you like. The fish isn’t stirred, or it breaks; the
// brinjals aren’t, or they fall apart. Nothing is asked: what it is is
// judged when it’s served.
//
// RECIPES: dish id → the ingredient ids in order. INGREDIENTS: id → { name,
//   colour, level (how far it fills the pot) }. PREP: dish id → its board
//   work, [{ kind: 'cut' | 'count', what (the board’s: 'brinjal', 'mutton',
//   'chicken', 'fish', 'okra', 'tomato', 'chilli', 'prawn'), … }]. BOARD:
//   ingredient id → what it is on the board, for those that want its work.
// create({ open, seed }) → a station (./free.js’s). `open`: the dish ids
//   open. Its tools: 'add:<ingredient>' (a bin: dropped into the pot, or
//   with value 'board' onto the board, for those in BOARD), 'cut' (click:
//   the knife comes down, or the next one stuffed or cleaned), 'board'
//   (dropped: tipped into the pot), 'stir' (circle), 'lid' (drop or click:
//   on, or off), 'seal' (circle, the lid on), 'take'.
// judge(facts, dish) → { total, parts, notes }.
// facts() → { added ([ids] in the order they went in), prepped ({ id: the
//   board’s work on it, 0–1 }), prepNotes ({ id: what was wrong with it, or
//   null }), uncut ([ids] put in without the board’s work), turns (stirred),
//   even (0–1, stirred at an even pace), fast, caught (bits burnt on),
//   scraped, seal (0–1, over the dum), cookT (seconds under the lid) }.
// view() → { pot ('kadai' | 'handi'), added, level (0–1), stir (radians
//   turned), spots ([angle, heat 0–1] of each bit caught on the bottom),
//   cooked (0–1, done [0.6, 0.8]), lid, seal (0–1, the biryani’s dough),
//   board (while it holds something: { what, knife (0–1 along it), cuts,
//   marks, done (how many stuffed or cleaned), of }, else null) }.

import { TURN, clamp01, mean, rng, shuffle } from './kit';
import { bestOf, cookScore, cooked, dishesAt, foodOf, pacer, scored } from './free';

export const INGREDIENTS = {
  oil: { name: 'Oil', colour: 0xe6c35a, level: 0.03 },
  ghee: { name: 'Ghee', colour: 0xffe08a, level: 0.03 },
  mustard: { name: 'Mustard seeds', colour: 0x3a2414, level: 0.01 },
  curry_leaves: { name: 'Curry leaves', colour: 0x2f6b22, level: 0.01 },
  onion: { name: 'Onion', colour: 0xc98ab8, level: 0.06 },
  rava: { name: 'Rava', colour: 0xf1e2b0, level: 0.15 },
  water: { name: 'Water', colour: 0xcfe3ee, level: 0.35 },
  pepper: { name: 'Pepper', colour: 0x2a2018, level: 0.01 },
  cumin: { name: 'Cumin', colour: 0x8a6a3a, level: 0.01 },
  rice_dal: { name: 'Rice and moong dal', colour: 0xf3e8c8, level: 0.3 },
  toor_dal: { name: 'Toor dal', colour: 0xf0c23a, level: 0.4 },
  tomato: { name: 'Tomato', colour: 0xd23a22, level: 0.1 },
  tamarind: { name: 'Tamarind', colour: 0x5a2e14, level: 0.06 },
  tempering: { name: 'Tempering', colour: 0x6a4a1a, level: 0.02 },
  rice: { name: 'Rice', colour: 0xfaf6ea, level: 0.35 },
  curd: { name: 'Curd', colour: 0xfbf8ef, level: 0.3 },
  chicken: { name: 'Marinated chicken', colour: 0xb4482a, level: 0.25 },
  fried_onion: { name: 'Fried onions', colour: 0x8a4a1a, level: 0.04 },
  saffron_milk: { name: 'Saffron milk', colour: 0xf2a33a, level: 0.04 },
  sugar: { name: 'Sugar', colour: 0xffffff, level: 0.02 },
  jaggery: { name: 'Jaggery', colour: 0x9a5a1a, level: 0.04 },
  coconut: { name: 'Grated coconut', colour: 0xf7f3e6, level: 0.05 },
  chilli_powder: { name: 'Chilli powder', colour: 0xb81e12, level: 0.01 },
  milk: { name: 'Milk', colour: 0xfdfbf4, level: 0.25 },
  brinjal: { name: 'Stuffed brinjals', colour: 0x4a2050, level: 0.3 },
  peanuts: { name: 'Peanuts', colour: 0xc08a50, level: 0.03 },
  turmeric: { name: 'Turmeric', colour: 0xe8a81a, level: 0.01 },
  ginger_garlic: { name: 'Ginger-garlic paste', colour: 0xd8c08a, level: 0.02 },
  green_chilli: { name: 'Green chillies', colour: 0x3a7a1a, level: 0.02 },
  mutton: { name: 'Mutton', colour: 0x8a2a1e, level: 0.3 },
  gongura: { name: 'Gongura leaves', colour: 0x2f4a1e, level: 0.08 },
  kodi: { name: 'Chicken', colour: 0xe8b8a0, level: 0.3 },
  fish: { name: 'Fish', colour: 0xd8d8d0, level: 0.25 },
  prawns: { name: 'Prawns', colour: 0xe88a5a, level: 0.22 },
  okra: { name: 'Okra', colour: 0x5a8a2a, level: 0.25 },
};
for (const [id, it] of Object.entries(INGREDIENTS)) it.id = id;

export const RECIPES = {
  upma: ['oil', 'mustard', 'curry_leaves', 'onion', 'rava', 'water'],
  pongal: ['ghee', 'pepper', 'cumin', 'rice_dal', 'water'],
  andhra_meals: ['toor_dal', 'tomato', 'tamarind', 'tempering'],
  curd_rice: ['rice', 'curd', 'tempering'],
  biryani: ['rice', 'chicken', 'fried_onion', 'saffron_milk'],
  tomato_pappu: ['toor_dal', 'tomato', 'turmeric', 'water', 'tempering'],
  pulihora: ['oil', 'mustard', 'peanuts', 'green_chilli', 'tamarind', 'rice'],
  bendakaya_fry: ['oil', 'mustard', 'okra', 'chilli_powder', 'peanuts'],
  gutti_vankaya: ['oil', 'mustard', 'onion', 'brinjal', 'tamarind'],
  kodi_kura: ['oil', 'onion', 'ginger_garlic', 'kodi', 'chilli_powder', 'water'],
  chepala_pulusu: ['oil', 'mustard', 'onion', 'tamarind', 'chilli_powder', 'fish'],
  gongura_mutton: ['oil', 'onion', 'ginger_garlic', 'mutton', 'chilli_powder', 'gongura'],
  royyala_iguru: ['oil', 'onion', 'prawns', 'chilli_powder', 'curry_leaves'],
};

// the board’s work before the pot, for the dishes that want it
export const PREP = {
  tomato_pappu: [{ kind: 'cut', id: 'cut', what: 'tomato', label: 'Chop the tomatoes', marks: 4 }],
  pulihora: [{ kind: 'cut', id: 'cut', what: 'chilli', label: 'Slit the green chillies', marks: 3 }],
  bendakaya_fry: [{ kind: 'cut', id: 'cut', what: 'okra', label: 'Cut the okra into rounds', marks: 6, speed: 0.45 }],
  gutti_vankaya: [
    { kind: 'cut', id: 'cut', what: 'brinjal', label: 'Slit each brinjal', marks: 4 },
    { kind: 'count', id: 'stuff', what: 'brinjal', label: 'Stuff each brinjal with the peanut masala', option: 'Stuff', want: 4 },
  ],
  kodi_kura: [{ kind: 'cut', id: 'cut', what: 'chicken', label: 'Cut the chicken into pieces', marks: 5 }],
  chepala_pulusu: [{ kind: 'cut', id: 'cut', what: 'fish', label: 'Cut the fish into steaks', marks: 4 }],
  gongura_mutton: [{ kind: 'cut', id: 'cut', what: 'mutton', label: 'Cut the mutton', marks: 5, speed: 0.65 }],
  royyala_iguru: [{ kind: 'count', id: 'clean', what: 'prawn', label: 'Clean each prawn', option: 'Clean', want: 6 }],
};
// what each raw thing is on the board, and what’s said when it went in without its work
export const BOARD = { tomato: 'tomato', green_chilli: 'chilli', okra: 'okra', brinjal: 'brinjal', kodi: 'chicken', fish: 'fish', mutton: 'mutton', prawns: 'prawn' };
const NOT_DONE = {
  tomato: 'Tomatoes not chopped',
  chilli: 'Chillies not slit',
  okra: 'Okra not cut',
  brinjal: 'Brinjals not slit',
  chicken: 'Chicken not cut',
  fish: 'Fish not cut',
  mutton: 'Mutton not cut',
  prawn: 'Prawns not cleaned',
};
// (the board’s work on each thing, whichever dish asks it: a cut, a count, or both)
const WORK = {};
for (const list of Object.values(PREP)) for (const p of list) (WORK[p.what] ??= {})[p.kind] = p;

// how a dish goes in the pot, past the defaults (stirred, then simmered)
export const COOK = {
  curd_rice: { rate: 0.18, low: 'Raw tempering', high: 'Burnt tempering' },
  pulihora: { rate: 0.18, low: 'Raw tempering', high: 'Burnt tempering' },
  biryani: { seal: true, rate: 0.12, low: 'Rice undercooked', high: 'Caught at the bottom' },
  gutti_vankaya: { stir: false, broke: 'The brinjals fell apart' },
  chepala_pulusu: { stir: false, high: 'The fish broke up', broke: 'The fish broke up' },
  gongura_mutton: { rate: 0.1, low: 'Tough mutton' },
  kodi_kura: { rate: 0.12, low: 'Chicken undercooked' },
  royyala_iguru: { rate: 0.2, high: 'Rubbery prawns' },
  bendakaya_fry: { rate: 0.16, low: 'Slimy okra', high: 'Burnt okra' },
};

const DISTRACTORS = ['sugar', 'jaggery', 'coconut', 'chilli_powder', 'milk', 'tamarind', 'rava', 'curd', 'water', 'peanuts', 'turmeric', 'gongura'];
const EXTRA_BINS = 4;
const DONE = [0.6, 0.8];
const COOK_RATE = 0.14; // the simmer’s pace: done after 4.5 / rate seconds (32 s), slower for meat
export const STIR_TURNS = 3; // a stirred dish’s stirring
const STIR_PACE = [0.5, 1.8]; // turns a second it’s stirred evenly at
const LOOSE = 1; // turns an unstirred dish takes before it breaks up
const SEAL_TURNS = 1.5;

// the stirring as a game: bits catch on the pot’s bottom one after another
// (somewhere ahead of the ladle), darkening as they heat; the ladle coming
// round over one scrapes it off, and one left too long burns on. Leave it,
// or stir too slowly, and they catch; the lid on, none do.
export const STICK = { every: 0.9, burn: 2.6, reach: 0.3 };

// a dish’s cook under the lid: done after secs, `band` seconds done, `burn` more to burnt
export function curveOf(dishId) {
  const rate = COOK[dishId]?.rate ?? COOK_RATE;
  const secs = Math.max(24, Math.round(4.5 / rate));
  return { secs, band: Math.round(secs * 0.3), burn: Math.round(secs * 0.5) };
}

// the recipe: each thing in its place (among the recipe’s own) full marks,
// the right thing out of place half; a thing it doesn’t want costs one
function addScore(added, want) {
  const ours = added.filter((id) => want.includes(id));
  const extra = added.length - ours.length;
  const marks = want.map((w, i) => (ours[i] === w ? 1 : ours.includes(w) ? 0.5 : 0));
  const v = marks.reduce((a, b) => a + b, 0) / (want.length + extra);
  return { v, note: marks.includes(0) ? 'Missed an ingredient' : extra ? 'Wrong ingredient' : 'Wrong order' };
}

export function judge(f, dish) {
  const want = RECIPES[dish.id];
  if (!want) return scored([{ id: 'add', weight: 1, v: 0, note: 'Not from the stove' }]);
  const how = COOK[dish.id] ?? {};
  const parts = [{ id: 'add', weight: 35, ...addScore(f.added, want) }];
  // the board’s work, on each thing the dish wants it on
  const whats = [...new Set((PREP[dish.id] ?? []).map((p) => p.what))];
  if (whats.length) {
    const each = whats.map((what) => {
      const id = want.find((w) => BOARD[w] === what);
      const v = f.prepped[id] ?? 0;
      return { v, note: v >= 0.95 ? null : f.prepped[id] == null ? NOT_DONE[what] : f.prepNotes?.[id] ?? 'Uneven cuts' };
    });
    parts.push({ id: 'prep', weight: 20, v: mean(each.map((e) => e.v)), note: each.find((e) => e.note)?.note ?? null });
  }
  if (how.seal) parts.push({ id: 'seal', weight: 15, v: f.seal, note: 'Steam escaping' });
  else if (how.stir === false) parts.push({ id: 'stir', weight: 20, v: f.turns <= LOOSE ? 1 : clamp01(1 - (f.turns - LOOSE) / 2), note: how.broke ?? 'Broke it up' });
  else {
    const k = clamp01(f.turns / STIR_TURNS);
    const all = f.caught + f.scraped;
    const share = all ? f.caught / all : 0;
    const note = k < 0.9 ? 'Lumpy' : f.caught ? 'Caught at the bottom' : f.even < 0.75 ? (f.fast ? 'Splashed it: stir slower' : 'Stirred too slowly') : null;
    parts.push({ id: 'stir', weight: 20, v: k * (1 - 0.6 * share) * (0.7 + 0.3 * f.even), note });
  }
  const c = cookScore(f.cookT, curveOf(dish.id), how.low ?? 'Undercooked', how.high ?? 'Stuck to the pot');
  parts.push({ id: 'cook', weight: 45, v: c.v, note: c.note });
  return scored(parts);
}

// the board’s work on what it holds, 0–1, and what was wrong with it (null: none done)
function boardScore(b) {
  const w = WORK[b.what] ?? {};
  const scores = [];
  if (w.cut) {
    const slack = 0.09;
    const near = b.marks.map((m) => {
      const d = b.cuts.reduce((best, c) => Math.min(best, Math.abs(c - m)), Infinity);
      return d > slack ? 0 : clamp01(1 - (d / slack) * 0.6);
    });
    const extra = Math.max(0, b.cuts.length - b.marks.length);
    const v = clamp01(mean(near) - extra * 0.1);
    scores.push({ v, note: v >= 0.9 ? null : !b.cuts.length ? NOT_DONE[b.what] : extra ? 'Cut it twice' : 'Uneven cuts' });
  }
  if (w.count) {
    const v = clamp01(b.done / w.count.want);
    scores.push({ v, note: v >= 1 ? null : b.what === 'prawn' ? 'Prawns not cleaned' : 'Brinjals not stuffed' });
  }
  if (!b.cuts.length && !b.done) return null;
  return { v: mean(scores.map((x) => x.v)), note: scores.find((x) => x.note)?.note ?? null };
}

export function create({ open, seed = 1 } = {}) {
  const dishes = dishesAt('stove', open);
  const r = rng(seed);
  const wanted = [...new Set(dishes.flatMap((id) => RECIPES[id] ?? []))];
  const bins = [...wanted, ...shuffle(r, DISTRACTORS.filter((d) => !wanted.includes(d))).slice(0, EXTRA_BINS)];
  const sealing = dishes.some((id) => COOK[id]?.seal);
  let s;
  let board = null; // (the board stays as it is when the pot’s taken off)
  let pace;
  let like = { key: null, as: null };
  const reset = () => {
    s = { added: [], prepped: {}, prepNotes: {}, uncut: [], stir: 0, turns: 0, spots: [], caught: 0, scraped: 0, next: 0, lid: false, seal: 0, sealT: 0, cookT: 0 };
    pace = pacer(STIR_PACE);
  };
  reset();
  const full = () => s.added.length > 0;
  const facts = () => ({
    added: [...s.added],
    prepped: { ...s.prepped },
    prepNotes: { ...s.prepNotes },
    uncut: [...s.uncut],
    turns: s.turns,
    even: pace.even(),
    fast: pace.fast(),
    caught: s.caught,
    scraped: s.scraped,
    seal: s.cookT > 0 ? s.sealT / s.cookT : s.seal,
    cookT: s.cookT,
  });
  // the dish the pot is most like now (kept till what’s in it changes)
  const likeNow = () => {
    const key = `${s.added.join()}|${s.uncut.join()}|${s.seal > 0}`;
    if (like.key !== key) like = { key, as: full() ? bestOf('stove', facts(), judge, open).as : null };
    return like.as;
  };
  const clock = () => cooked(s.cookT, curveOf(likeNow()));
  const sealed = () => s.seal > 0 || s.sealT > 0;
  const into = (id) => {
    if (!full()) s.next = STICK.every * 0.6;
    s.added.push(id);
  };
  // the next of the board’s work: a cut, or one stuffed or cleaned
  const boardNext = () => {
    const w = WORK[board.what] ?? {};
    if (!w.cut) return 'count';
    if (!w.count) return 'cut';
    const open = board.marks.filter((m) => !board.cuts.some((c) => Math.abs(c - m) <= 0.09));
    return open.length && board.cuts.length < board.marks.length + 3 ? 'cut' : 'count';
  };

  const api = {
    kind: 'stove',
    get phase() {
      if (!full()) return 'empty';
      const c = clock();
      return c.burning ? 'burning' : c.ready ? 'ready' : 'cooking';
    },
    // (drawn as the biryani’s handi, or a kadai)
    get look() {
      return full() && (sealed() || likeNow() === 'biryani') ? 'biryani' : 'upma';
    },
    tools() {
      const list = bins.map((id) => ({ id: `add:${id}`, look: id, how: 'drop', to: 'work', bin: true, name: INGREDIENTS[id].name, ...(BOARD[id] ? { board: true } : {}) }));
      if (board) {
        const w = WORK[board.what] ?? {};
        const next = boardNext();
        list.push({ id: 'cut', look: 'board', how: 'click', to: 'board', name: (next === 'cut' ? w.cut : w.count)?.label ?? 'Cut' });
        list.push({ id: 'board', look: `board:${board.what}`, how: 'drop', to: 'work', name: INGREDIENTS[board.id].name });
      }
      list.push({ id: 'stir', look: 'ladle', how: 'circle', to: 'work', name: 'Stir' });
      list.push({ id: 'lid', look: 'lid', how: 'drop', to: 'work', name: s.lid ? 'Lift the lid' : 'Put the lid on' });
      if (sealing) list.push({ id: 'seal', look: 'dough', how: 'circle', to: 'work', name: 'Seal the lid with dough' });
      if (full()) list.push({ id: 'take', look: 'take:stove', how: 'take', to: 'tray', name: 'Take it off' });
      return list;
    },
    act(id, type, value) {
      if (id.startsWith('add:')) {
        const what = id.slice(4);
        if (type !== 'drop' || !bins.includes(what) || s.added.includes(what)) return false;
        if (value === 'board') {
          if (board || !BOARD[what]) return false;
          const w = WORK[BOARD[what]] ?? {};
          const n = w.cut?.marks ?? w.count?.want ?? 4;
          board = { id: what, what: BOARD[what], knife: 0, dir: 1, speed: w.cut?.speed ?? 0.55, cuts: [], marks: Array.from({ length: n }, (_, i) => 0.15 + (0.7 * (i + 0.5)) / n), done: 0 };
          return true;
        }
        if (s.lid) return false;
        into(what);
        if (BOARD[what]) s.uncut.push(what);
        return true;
      }
      if (id === 'cut') {
        if (!board || (type !== 'click' && type !== 'cut')) return false;
        if (boardNext() === 'cut') board.cuts.push(board.knife);
        else if (board.done < (WORK[board.what]?.count?.want ?? 0)) board.done += 1;
        else return false;
        return true;
      }
      if (id === 'board') {
        if (!board || type !== 'drop' || s.lid || s.added.includes(board.id)) return false;
        const done = boardScore(board);
        into(board.id);
        if (done) {
          s.prepped[board.id] = done.v;
          s.prepNotes[board.id] = done.note;
        } else s.uncut.push(board.id);
        board = null;
        return true;
      }
      if (id === 'lid') {
        if (type !== 'drop' && type !== 'click') return false;
        s.lid = !s.lid;
        // (the lid on, nothing catches; lifted, the dough’s seal breaks)
        if (s.lid) s.spots = [];
        else s.seal = 0;
        return true;
      }
      if (type !== 'circle') return false;
      const d = Math.abs(Number(value) || 0) / TURN;
      if (id === 'seal') {
        if (!sealing || !s.lid || !full()) return false;
        s.seal = Math.min(1, s.seal + d / SEAL_TURNS);
        return true;
      }
      if (id === 'stir') {
        if (!full() || s.lid) return false;
        const from = s.stir;
        s.stir += d * TURN;
        s.turns += d;
        pace.turn(d);
        const swept = s.stir - from;
        s.spots = s.spots.filter((p) => {
          const ahead = (((p.a - from) % TURN) + TURN) % TURN;
          const hit = ahead <= swept + STICK.reach || ahead >= TURN - STICK.reach;
          if (hit) s.scraped += 1;
          return !hit;
        });
        return true;
      }
      return false;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      pace.tick(dt);
      if (board && WORK[board.what]?.cut) {
        let k = board.knife + board.dir * board.speed * dt;
        if (k > 1) [k, board.dir] = [2 - k, -1];
        if (k < 0) [k, board.dir] = [-k, 1];
        board.knife = clamp01(k);
      }
      if (!full()) return;
      if (s.lid) {
        s.cookT += dt;
        s.sealT += dt * s.seal;
        return;
      }
      // (bits catching on the bottom, ahead of the ladle, never right under it)
      if ((s.next -= dt) <= 0) {
        s.next = STICK.every * (0.75 + r() * 0.5);
        s.spots.push({ a: s.stir + Math.PI * (0.5 + r()), heat: 0 });
      }
      s.spots = s.spots.filter((p) => {
        p.heat += dt / STICK.burn;
        if (p.heat < 1) return true;
        s.caught += 1;
        return false;
      });
    },
    view() {
      const base = Math.min(
        1,
        s.added.reduce((a, id) => a + INGREDIENTS[id].level, 0),
      );
      const { secs, band, burn } = curveOf(full() ? likeNow() : null);
      const t = s.cookT;
      const half = secs + band / 2;
      const done = (DONE[0] + DONE[1]) / 2;
      const c = t <= half ? (t / half) * done : done + Math.min(1, (t - half) / (band / 2 + burn)) * (1 - done);
      const n = board ? WORK[board.what]?.count?.want ?? 0 : 0;
      return {
        pot: api.look === 'biryani' ? 'handi' : 'kadai',
        added: [...s.added],
        // (a simmer cooks down a little)
        level: Math.max(0, base - 0.15 * c),
        stir: s.stir,
        spots: s.spots.map((p) => [p.a, p.heat]),
        cooked: c,
        lid: s.lid,
        seal: s.seal,
        // (the stuffing or cleaning shows once the knife’s work is done)
        board: board ? { what: board.what, knife: board.knife, cuts: [...board.cuts], marks: [...board.marks], done: board.done, of: n && boardNext() === 'count' ? n : 0 } : null,
      };
    },
    gauge() {
      if (!full()) return null;
      const c = clock();
      return { kind: 'time', value: c.value, target: c.target, inBand: c.ready && !c.burning };
    },
    get canTake() {
      return full();
    },
    facts,
    take() {
      if (!api.canTake) return null;
      const food = foodOf('stove', facts(), judge, open);
      reset();
      return food;
    },
  };
  return api;
}
