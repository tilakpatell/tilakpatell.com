// The deal kind (the spec's "choose n of m, each with a hidden flag a look
// reveals"): Needful Things' game, and Pluto's (P10, with its own words and
// its lies as ids). Each thing for sale carries a curse or none, unseen. A thing's
// first use looks it over, and a look says which (`looks` of them, then
// the rest are a gamble, 'blind'); its second use takes it. Take `need`
// with no curse and it's won; take a cursed one and it's lost, as caught is.
// A thing seen cursed, used again, is left be. Pure and import-free,
// stepped by the place's stage (../dimensions/stage.js) inside its own
// update; tested in Node.
//
//   newDeal({ items, bad, need, looks, perks }) → game
//   stepDeal(game, { use }) → game   use: a thing's id, or null
//     events: look { id, saw: 'good' | 'bad' | 'blind' } | take { id } | won | lost { id }
//   curse(items, n, rand) → n of the things, drawn by rand (never all of them)
//   dealNews(game, { done, fading }) → 'done' | 'caught' | null   what the place says
//   dealReadout(snapshot, words) → { on, vitals, line }   for the HUD's meter
//
// `perks` (../../adventure/perks.js's perksOf): a spare heart a tier
// (withHits), each forgiving a cursed take (it's put back, seen cursed, and
// the deal goes on: a `spared` event); none, or none owned, and it's as it
// always was.
//
// `push` (seconds: a replay's, ../dimensions/stage.js): the need taken isn't
// the end but a window to push your luck (`more`): each clean thing taken in
// it is one `extra` and opens the window again; a curse taken in it loses the
// extras, not the run (`bust`); the window shut, or nothing clean left, banks
// them (`banked`) and it's won. With none, as ever.
//   stepDeal(game, { use }, dt) → game   dt: the time since the last step (the window's)
//     events, more: more | extra { id } | bust { id } | banked { extra }

import { withHits } from '../../adventure/perks';

export const TUNING = Object.freeze({
  need: 1, // clean things to take
  looks: 3, // things looked over before the rest are a gamble
});

// what the HUD's line says after a look, or a take (a place may have its own)
export const WORDS = Object.freeze({
  good: 'No curse on that one: once more to take it',
  bad: 'That one’s cursed: leave it be',
  blind: 'No looks left: once more to chance it',
  taken: (n, need) => `Taken ${n} of ${need}`,
  more: (extra, s) => `${extra ? `${extra} more taken. ` : ''}One more, in ${Math.ceil(s)} s? A curse loses the extras`,
});

export function newDeal({ items, bad = [], need = TUNING.need, looks = TUNING.looks, perks = null, push = 0 } = {}) {
  const spare = withHits(0, perks);
  return { phase: 'idle', items, bad, need, looks, left: looks, seen: {}, taken: [], last: null, told: false, events: [], ...(spare && { spare }), ...(push > 0 && { push, extra: 0 }) };
}

// (in the window: anything clean left to take, not taken and not seen cursed)
const cleanLeft = (g) => g.items.some((id) => !g.taken.includes(id) && g.seen[id] !== 'bad');

export function stepDeal(prev, { use = null } = {}, dt = 0) {
  const g = { ...prev, events: [] };
  // (the window: shut by time, or by nothing clean left, the extras banked)
  if (g.phase === 'more' && !use) {
    g.window -= Math.min(Math.max(dt, 0), 0.1);
    if (g.window <= 0 || !cleanLeft(g)) {
      g.phase = 'won';
      g.events.push({ type: 'banked', extra: g.extra }, { type: 'won' });
    }
    return g;
  }
  if (g.phase === 'won' || g.phase === 'lost' || !g.items.includes(use) || g.taken.includes(use)) return g;
  const saw = g.seen[use];
  // a first use: a look, while there are looks
  if (!saw) {
    const now = g.left > 0 ? (g.bad.includes(use) ? 'bad' : 'good') : 'blind';
    Object.assign(g, { phase: g.phase === 'more' ? 'more' : 'run', seen: { ...g.seen, [use]: now }, left: g.left - (now === 'blind' ? 0 : 1), last: now });
    g.events.push({ type: 'look', id: use, saw: now });
    return g;
  }
  // (seen cursed: left be, and the HUD says so again)
  if (saw === 'bad') {
    g.last = 'bad';
    return g;
  }
  // (pushing your luck: a curse loses the extras, and the deal's won as it stood)
  if (g.phase === 'more' && g.bad.includes(use)) {
    Object.assign(g, { phase: 'won', extra: 0, last: 'bad' });
    g.events.push({ type: 'bust', id: use }, { type: 'won' });
    return g;
  }
  // taken: a curse unseen is the end of it
  if (g.bad.includes(use)) {
    // (a spare heart: put back, known cursed now, and on with the deal)
    if (g.spare > 0) {
      Object.assign(g, { spare: g.spare - 1, seen: { ...g.seen, [use]: 'bad' }, last: 'bad' });
      g.events.push({ type: 'spared', id: use });
      return g;
    }
    g.phase = 'lost';
    g.events.push({ type: 'lost', id: use });
    return g;
  }
  Object.assign(g, { taken: [...g.taken, use], last: 'taken' });
  g.events.push({ type: 'take', id: use });
  if (g.phase === 'more') {
    Object.assign(g, { extra: g.extra + 1, window: g.push });
    g.events.push({ type: 'extra', id: use });
  } else if (g.taken.length >= g.need) {
    // (a replay's push: a window for more; else the win)
    if (g.push) {
      Object.assign(g, { phase: 'more', window: g.push });
      g.events.push({ type: 'more' });
    } else {
      g.phase = 'won';
      g.events.push({ type: 'won' });
    }
  }
  return g;
}

// n of the things, drawn by `rand` (a Fisher–Yates draw), and always one left clean
export function curse(items, n, rand) {
  const pool = [...items];
  const k = Math.max(0, Math.min(n, items.length - 1));
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rand() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, k);
}

// won: say so every frame till the task's kept (a frame in a fade is lost);
// lost: once, and not while Morty's fading
export function dealNews(g, { done, fading }) {
  if (g.phase === 'won') return done ? null : 'done';
  if (g.phase === 'lost' && !fading && !g.told) return 'caught';
  return null;
}

export function dealReadout(g, words = WORDS) {
  if (g?.phase === 'more') return { on: true, vitals: { value: Math.round((100 * Math.max(0, g.window)) / g.push), max: 100, low: g.window < g.push / 3 }, line: (words.more ?? WORDS.more)(g.extra, Math.max(0, g.window)) };
  if (!g || g.phase !== 'run') return { on: false, vitals: null, line: '' };
  return { on: true, vitals: { value: g.left, max: g.looks, low: g.left === 0 }, line: g.last === 'taken' ? words.taken(g.taken.length, g.need) : words[g.last] };
}
