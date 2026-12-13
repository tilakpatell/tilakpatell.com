// Things to do in a home station (the design’s part C): what each station
// asks of a visitor, what happening does each, what is done, the save and
// the prize. A station says its list in its own file (home/<id>.js); this
// counts it. Pure, but for the one store at the foot, which keeps it.
//
// A station’s part of its shape (home/index.js), the last property of its
// object:
//   todo(tools) → [row]   homePlan.js’s tools, as `things` has them, with `usable` to stand a use spot,
//     where E is the station’s own to answer:
//       usable(id, room, [x, z], [px, pz], { verb = 'Use', sign, sheet = null, reach })
//         you stand at x, z and face px, pz; the prompt says “E <verb> · <sign>”; `sheet` names a sheet
//         of the station’s (home/<id>Sheets.jsx) that E opens there. (`things` may call it as well.)
//     row: { id, name, where?, blurb?, by, of, need?, prize?, via? }
//       by:    how it is done, one of KINDS:
//                'read'  an exhibit’s card opened         of: its slot (homeWords.js)
//                'use'   a thing used                     of: a use spot’s id, or what its sheet or the
//                                                             station’s scene reports
//                'talk'  someone talked to                of: who (homeCast.js)
//                'find'  a thing of a set found           of: the set’s things
//                'win'   a game won in a sheet            of: the game
//       of:    one id or a list; need: how many of them do it (all of them, unless said)
//       prize: how many of the wallet’s PRIZE it pays, once (1, unless said)
//       via:   for a thing a sheet reports, the use spot that opens the sheet
// What happens is { by, id }. Anyone may report it: scene.js for E at an exhibit or a use spot, a
// station’s scene (createScene’s `doing`), a sheet (its `doing`), the visitors (homeFolk.js), through
// homeDo.at(station).happen({ by, id }).
//
//   KINDS, DONE_KEY ('tp-home-done'), PRIZE (the wallet’s deed, economy.js’s EARN), EMPTY (nothing done)
//   checkRows(rows) → [what is wrong, a sentence each]; rowsOf(raw) → the good rows, frozen
//   happen(state, station, rows, { by, id }) → { state, fresh, done: [rows this finished], whole }
//     fresh: it had not happened before; whole: it finished the station’s last row
//   undo(state, station, { by, id }) → state without it (a switch thrown back: what is done stays paid)
//   progressOf(state, station, row) → { n, need, done }; countOf(state, station, rows) → { done, all }
//   listOf(state, station, rows) → { quests, next }: the HUD kit’s QuestList rows, and the first not done
//   owed(state, station, rows) → [{ id, prize }] done and not yet paid; paid(state, station, ids) → state
//   readDone(raw) → the save made good
//   createHomeDo({ store, rowsFor }) → { state(), at(station), settle(station) → prizes now owed, marked
//     paid as they are handed over, on(fn) → off }
//     at(station) → { rows, seen(by, id), done(rowId), happen(e), undo(e), list(), count() }
//     on(fn): fn({ station, by, id, done, whole }) after each fresh thing; undone: true for one taken back
//   homeDo: the one kept in this browser (localStorage), every station’s rows from its file

import { homeThingsOf } from './homePlan';

export const KINDS = Object.freeze(['read', 'use', 'talk', 'find', 'win']);
export const DONE_KEY = 'tp-home-done';
export const PRIZE = 'homeDone';
export const EMPTY = Object.freeze({ v: 1, seen: Object.freeze({}), paid: Object.freeze({}) });

const text = (v) => typeof v === 'string' && v.length > 0;
const listed = (v) => (Array.isArray(v) ? v : [v]);
const key = (by, id) => `${by}:${id}`;

export function checkRows(rows) {
  if (!Array.isArray(rows)) return ['a station’s things to do are a list'];
  const wrong = [];
  const ids = new Set();
  for (const [i, r] of rows.entries()) {
    const at = text(r?.id) ? r.id : `row ${i}`;
    if (!r || typeof r !== 'object') wrong.push(`${at}: not a row`);
    else if (!text(r.id)) wrong.push(`${at}: no id`);
    else if (ids.has(r.id)) wrong.push(`${at}: its id twice`);
    else if (!text(r.name)) wrong.push(`${at}: no name`);
    else if (!KINDS.includes(r.by)) wrong.push(`${at}: by is not one of ${KINDS.join(', ')}`);
    else if (!listed(r.of).length || !listed(r.of).every(text) || new Set(listed(r.of)).size !== listed(r.of).length) wrong.push(`${at}: of is an id or a list of them, each once`);
    else if (r.need !== undefined && !(Number.isInteger(r.need) && r.need >= 1 && r.need <= listed(r.of).length)) wrong.push(`${at}: need is from 1 to as many as of`);
    else if (r.prize !== undefined && !(Number.isInteger(r.prize) && r.prize >= 1)) wrong.push(`${at}: prize is a whole number, 1 or more`);
    if (text(r?.id)) ids.add(r.id);
  }
  return wrong;
}

export function rowsOf(raw) {
  if (!Array.isArray(raw)) return Object.freeze([]);
  const out = [];
  for (const r of raw) {
    if (checkRows([...out, r]).length) continue;
    const of = Object.freeze([...listed(r.of)]);
    out.push(Object.freeze({ id: r.id, name: r.name, where: r.where ?? '', blurb: r.blurb ?? '', by: r.by, of, need: r.need ?? of.length, prize: r.prize ?? 1, ...(text(r.via) ? { via: r.via } : {}) }));
  }
  return Object.freeze(out);
}

const seenAt = (state, station) => state.seen[station] ?? [];
const paidAt = (state, station) => state.paid[station] ?? [];

export function progressOf(state, station, row) {
  const seen = seenAt(state, station);
  const n = Math.min(row.need, row.of.reduce((sum, id) => sum + (seen.includes(key(row.by, id)) ? 1 : 0), 0));
  // (a row paid stays done, whatever is taken back after)
  const done = n >= row.need || paidAt(state, station).includes(row.id);
  return { n: done ? row.need : n, need: row.need, done };
}

export function countOf(state, station, rows) {
  return { done: rows.filter((r) => progressOf(state, station, r).done).length, all: rows.length };
}

export function happen(state, station, rows, e) {
  const nothing = { state, fresh: false, done: [], whole: false };
  if (!text(station) || !e || !KINDS.includes(e.by) || !text(e.id)) return nothing;
  const k = key(e.by, e.id);
  if (seenAt(state, station).includes(k)) return nothing;
  const next = { ...state, seen: { ...state.seen, [station]: [...seenAt(state, station), k] } };
  const done = rows.filter((r) => !progressOf(state, station, r).done && progressOf(next, station, r).done);
  return { state: next, fresh: true, done, whole: done.length > 0 && rows.every((r) => progressOf(next, station, r).done) };
}

export function undo(state, station, e) {
  const k = e && key(e.by, e.id);
  if (!k || !seenAt(state, station).includes(k)) return state;
  return { ...state, seen: { ...state.seen, [station]: seenAt(state, station).filter((x) => x !== k) } };
}

export function listOf(state, station, rows) {
  const quests = rows.map((r) => {
    const p = progressOf(state, station, r);
    const far = r.need > 1 && !p.done ? `${p.n} of ${p.need}` : '';
    return { id: r.id, name: r.name, where: r.where, blurb: [r.blurb, far].filter(Boolean).join(' · '), done: p.done, open: true };
  });
  return { quests, next: quests.find((q) => !q.done)?.id ?? null };
}

export function owed(state, station, rows) {
  const had = paidAt(state, station);
  return rows.filter((r) => !had.includes(r.id) && progressOf(state, station, r).done).map((r) => ({ id: r.id, prize: r.prize }));
}

export function paid(state, station, ids) {
  const had = paidAt(state, station);
  const more = ids.filter((id) => text(id) && !had.includes(id));
  return more.length ? { ...state, paid: { ...state.paid, [station]: [...had, ...more] } } : state;
}

const good = (raw, each) => {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [station, list] of Object.entries(raw)) {
    const kept = Array.isArray(list) ? [...new Set(list.filter(each))] : [];
    if (kept.length) out[station] = kept;
  }
  return out;
};

export function readDone(raw) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return EMPTY;
  return { v: 1, seen: good(raw.seen, (x) => text(x) && KINDS.includes(x.split(':')[0]) && x.indexOf(':') < x.length - 1), paid: good(raw.paid, text) };
}

export function createHomeDo({ store, rowsFor }) {
  let state = null;
  const listeners = new Set();
  const rows = new Map();
  const rowsAt = (station) => {
    if (!rows.has(station)) rows.set(station, rowsOf(rowsFor(station)));
    return rows.get(station);
  };
  const now = () => {
    if (state) return state;
    try {
      state = readDone(store.get(DONE_KEY, null));
    } catch {
      state = EMPTY;
    }
    return state;
  };
  const keep = (next) => {
    state = next;
    try {
      store.set(DONE_KEY, next);
    } catch {
      /* (not kept: it still counts for this visit) */
    }
  };
  const tell = (e) => {
    for (const fn of [...listeners]) fn(e);
  };
  const at = (station) => ({
    get rows() {
      return rowsAt(station);
    },
    seen: (by, id) => seenAt(now(), station).includes(key(by, id)),
    done: (rowId) => {
      const row = rowsAt(station).find((r) => r.id === rowId);
      return Boolean(row) && progressOf(now(), station, row).done;
    },
    happen(e) {
      const r = happen(now(), station, rowsAt(station), e);
      if (!r.fresh) return r;
      keep(r.state);
      tell({ station, by: e.by, id: e.id, done: r.done, whole: r.whole });
      return r;
    },
    undo(e) {
      const next = undo(now(), station, e);
      if (next === now()) return;
      keep(next);
      tell({ station, by: e.by, id: e.id, done: [], whole: false, undone: true });
    },
    list: () => listOf(now(), station, rowsAt(station)),
    count: () => countOf(now(), station, rowsAt(station)),
  });
  return {
    state: now,
    at,
    settle(station) {
      const due = owed(now(), station, rowsAt(station));
      if (!due.length) return 0;
      keep(paid(now(), station, due.map((d) => d.id)));
      return due.reduce((sum, d) => sum + d.prize, 0);
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// (this browser’s: lib/hooks.js’s `local`, said again here so the pure half knows no React)
const kept = {
  get(k, fallback = null) {
    const v = globalThis.localStorage?.getItem(k);
    return v == null ? fallback : JSON.parse(v);
  },
  set(k, v) {
    globalThis.localStorage?.setItem(k, JSON.stringify(v));
  },
};
export const homeDo = createHomeDo({ store: kept, rowsFor: (id) => homeThingsOf(id).todo });
