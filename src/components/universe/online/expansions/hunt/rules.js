// A scavenger hunt: the party's leader starts one, a list of places round the
// site, and everyone in the party races to visit them. Pure: ../link.js
// carries it, ../define.js says what a step is.
//
// The wire (scope `party`: only a mate of your party is heard):
//   go  { p: party, n: this hunt's id, w: [places], s: seconds till it starts }
//   st  { p, n, w, a: seconds since it started (under 0 before), f: { [pilot]: found bits } }
//   end { p, n, r: [[pilot, how many found], …] in finishing order, x: 1 if it was stopped }
// All three are believed only from the pilot your party names as leader.
//
// A find is never claimed: it's read from where a member's own hello says
// they are (ctx.peers, and ctx.me for yours), by everyone watching, once the
// hunt is on. So no one finds a place they aren't in. The leader's `st` goes
// out every BEACON_MS, which brings in a mate who came late and anyone a relay
// let down: its finds are taken as a union with yours (a find is never
// unsaid). The first to find every place wins; at DURATION, whoever found
// most, then whoever found their last soonest. The leader says how it ended,
// so the whole party reads one result; a mate who hears none by GRACE_MS past
// the end works it out. Whoever leads carries it on, so a hunt outlives its
// first leader. An `st` for a hunt already ended is passed over (it may have
// been on its way), by its id.
//
// State: { hunt: { n, p, w, by, start, ends, on, found: { [id]: { bits, at } },
// beacon, seen } | null, last: { n, total, board, winner, stopped, at, seen }
// | null, over: [ids of hunts ended] }.
// Acts: start(size) and stop() (the leader), seen() (its notice).

import { still } from '../define';
import { pickPlaces, placeTitle, readPlaces } from '../places';
import { AWAY, placeName } from '../../where';

export const SIZES = Object.freeze([3, 5, 8]);
export const COUNTDOWN = 5000;
export const DURATION = 600000;
export const BEACON_MS = 5000;
export const GRACE_MS = 15000;
export const RESULT_MS = 60000;
const ID_MAX = 0x7fffffff;
const MEMBERS = 8; // (a party's most: partyLimits.js's PARTY_MAX)
const PILOT = /^[a-z0-9]{1,64}$/i;
const [LEAST, MOST] = [SIZES[0], SIZES.at(-1)];

export const init = () => ({ hunt: null, last: null, over: [] });

const whole = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const all = (total) => (1 << total) - 1;
export const countOf = (bits) => {
  let n = 0;
  for (let b = bits; b; b >>= 1) n += b & 1;
  return n;
};

export function read(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const n = whole(data.n, 1, ID_MAX);
  if (!n || typeof data.p !== 'string' || !data.p || data.p.length > 64) return null;
  if (data.t === 'go' || data.t === 'st') {
    const w = readPlaces(data.w, LEAST, MOST);
    if (!w) return null;
    if (data.t === 'go') {
      const s = whole(data.s, 0, 30);
      return s === null ? null : { t: 'go', p: data.p, n, w, s };
    }
    const a = whole(data.a, -30, DURATION / 1000 + 60);
    const raw = data.f && typeof data.f === 'object' && !Array.isArray(data.f) ? Object.entries(data.f) : null;
    if (a === null || !raw || raw.length > MEMBERS) return null;
    const f = {};
    for (const [id, bits] of raw) {
      if (!PILOT.test(id) || whole(bits, 0, all(w.length)) === null) return null;
      f[id] = bits;
    }
    return { t: 'st', p: data.p, n, w, a, f };
  }
  if (data.t === 'end') {
    if (!Array.isArray(data.r) || data.r.length > MEMBERS) return null;
    const r = [];
    for (const row of data.r) {
      if (!Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string' || !PILOT.test(row[0]) || whole(row[1], 0, MOST) === null) return null;
      r.push([row[0], row[1]]);
    }
    return { t: 'end', p: data.p, n, r, x: data.x === 1 };
  }
  return null;
}

const leads = (ctx) => Boolean(ctx.party) && ctx.party.leader === ctx.me.id;
const here = (ctx) => (ctx.party?.members ?? []).filter((m) => m.present || m.you);
const nameOf = (ctx, id) => (id === ctx.me.id ? ctx.me.name : (ctx.party?.members.find((m) => m.id === id)?.name ?? ctx.peers.find((p) => p.id === id)?.name ?? 'Someone'));

// everyone in the party in finishing order: most found, then whose last find came soonest
export function ranking(hunt, ctx) {
  const rows = (ctx.party?.members ?? []).map((m) => ({ id: m.id, count: countOf(hunt.found[m.id]?.bits ?? 0), at: hunt.found[m.id]?.at ?? Infinity }));
  return rows.sort((a, b) => b.count - a.count || a.at - b.at).map((r) => [r.id, r.count]);
}

const begin = ({ n, p, w, by, start, found = {}, seen = false, now }) => ({ n, p, w, by, start, ends: start + DURATION, on: now >= start, found, beacon: now, seen });
const marked = (found, id, bits, now) => {
  const had = found[id]?.bits ?? 0;
  return (had | bits) === had ? found : { ...found, [id]: { bits: had | bits, at: now } };
};
const closed = (state, r, stopped, ctx) => {
  const { hunt } = state;
  const board = r.map(([id, count]) => ({ id, name: nameOf(ctx, id), count }));
  const winner = !stopped && board[0]?.count > 0 ? board[0].id : null;
  return { hunt: null, last: { n: hunt.n, total: hunt.w.length, board, winner, stopped, at: ctx.now, seen: false }, over: [...state.over, hunt.n].slice(-8) };
};

// where everyone is, read into the hunt: yours and each mate's, once it's on
function scan(hunt, ctx) {
  if (!hunt.on) return { hunt, feed: [] };
  let found = hunt.found;
  const feed = [];
  const at = (id, where) => {
    const i = where ? hunt.w.indexOf(where) : -1;
    if (i < 0) return;
    const next = marked(found, id, 1 << i, ctx.now);
    if (next !== found && id === ctx.me.id) feed.push({ text: `Found ${placeName(where)}: ${countOf(next[id].bits)} of ${hunt.w.length}`, tone: 'ally' });
    found = next;
  };
  at(ctx.me.id, ctx.me.where);
  for (const m of ctx.party?.members ?? []) if (!m.you && m.id !== ctx.me.id) at(m.id, ctx.peers.find((p) => p.id === m.id)?.where ?? null);
  return { hunt: found === hunt.found ? hunt : { ...hunt, found }, feed };
}

export function step(state, event, ctx) {
  const { hunt } = state;
  if (event.type === 'act') {
    if (event.name === 'start') {
      const size = event.args[0];
      if (!leads(ctx) || hunt || !SIZES.includes(size) || here(ctx).length < 2) return still(state);
      // (no one starts with a place under them)
      const taken = [ctx.me.where, ...ctx.peers.filter((p) => p.mate).map((p) => p.where)].filter(Boolean);
      const w = pickPlaces(size, ctx.rand, taken);
      if (w.length < size) return still(state);
      const n = 1 + Math.floor(ctx.rand() * (ID_MAX - 1));
      return {
        state: { ...state, last: null, hunt: begin({ n, p: ctx.party.id, w, by: ctx.me.name, start: ctx.now + COUNTDOWN, seen: true, now: ctx.now }) },
        send: [{ data: { t: 'go', p: ctx.party.id, n, w, s: COUNTDOWN / 1000 } }],
        feed: [{ text: `Scavenger hunt: ${size} places, in ${COUNTDOWN / 1000} seconds`, tone: 'info' }],
      };
    }
    if (event.name === 'stop') {
      if (!hunt || !leads(ctx)) return still(state);
      const r = ranking(hunt, ctx);
      return { state: closed(state, r, true, ctx), send: [{ data: { t: 'end', p: hunt.p, n: hunt.n, r, x: 1 } }] };
    }
    if (event.name === 'seen') {
      if (hunt && !hunt.seen) return { state: { ...state, hunt: { ...hunt, seen: true } } };
      if (state.last && !state.last.seen) return { state: { ...state, last: { ...state.last, seen: true } } };
    }
    return still(state);
  }
  if (event.type === 'msg') {
    const { msg, from } = event;
    if (!ctx.party || msg.p !== ctx.party.id || from.id !== ctx.party.leader) return still(state);
    if (msg.t === 'end') {
      if (hunt?.n === msg.n) return { state: closed(state, msg.r, msg.x, ctx) };
      return state.over.includes(msg.n) ? still(state) : { state: { ...state, over: [...state.over, msg.n].slice(-8) } };
    }
    if (state.over.includes(msg.n)) return still(state);
    if (msg.t === 'go') {
      if (hunt?.n === msg.n) return still(state);
      return { state: { ...state, last: null, hunt: begin({ n: msg.n, p: msg.p, w: msg.w, by: from.name, start: ctx.now + msg.s * 1000, now: ctx.now }) } };
    }
    // the leader's beacon: a hunt you didn't know of is yours now; one you did gains its finds
    const mine = hunt?.n === msg.n ? hunt : begin({ n: msg.n, p: msg.p, w: msg.w, by: from.name, start: ctx.now - msg.a * 1000, now: ctx.now });
    let found = mine.found;
    for (const [id, bits] of Object.entries(msg.f)) found = marked(found, id, bits & all(mine.w.length), ctx.now);
    if (mine === hunt && found === hunt.found) return still(state);
    return { state: { ...state, last: mine === hunt ? state.last : null, hunt: { ...mine, found } } };
  }
  // out of the party it was in: it's theirs to finish
  if (hunt && ctx.party?.id !== hunt.p) return { state: { ...state, hunt: null } };
  if (!hunt) {
    if (event.type === 'tick' && state.last && ctx.now - state.last.at >= RESULT_MS) return { state: { ...state, last: null } };
    return still(state);
  }
  // a tick, a hello, a going or a move of your own: the clock, then where everyone is
  const feed = [];
  let next = hunt;
  if (!next.on && ctx.now >= next.start) {
    next = { ...next, on: true };
    feed.push({ text: 'The hunt is on', tone: 'info' });
  }
  const read_ = scan(next, ctx);
  next = read_.hunt;
  feed.push(...read_.feed);
  const send = [];
  if (leads(ctx)) {
    const won = Object.values(next.found).some((f) => f.bits === all(next.w.length));
    if (won || ctx.now >= next.ends) {
      const r = ranking(next, ctx);
      return { state: closed({ ...state, hunt: next }, r, false, ctx), send: [{ data: { t: 'end', p: next.p, n: next.n, r } }], feed };
    }
    if (ctx.now - next.beacon >= BEACON_MS) {
      const f = Object.fromEntries(Object.entries(next.found).map(([id, v]) => [id, v.bits]));
      send.push({ data: { t: 'st', p: next.p, n: next.n, w: next.w, a: Math.round((ctx.now - next.start) / 1000), f } });
      next = { ...next, beacon: ctx.now };
    }
  } else if (ctx.now >= next.ends + GRACE_MS) {
    // (no leader said how it ended: what was seen from here will do)
    return { state: closed({ ...state, hunt: next }, ranking(next, ctx), false, ctx), feed };
  }
  return next === hunt && !send.length ? still(state) : { state: { ...state, hunt: next }, send, feed };
}

export function view(state, ctx) {
  const { hunt, last } = state;
  const lead = leads(ctx);
  const need = !ctx.party ? 'Start a party to play' : !lead ? 'Only the leader starts one' : here(ctx).length < 2 ? 'No one else in your party is online' : null;
  const mine = hunt ? (hunt.found[ctx.me.id]?.bits ?? 0) : 0;
  let call = null;
  if (hunt && !hunt.seen) {
    call = { key: `hunt:${hunt.n}`, text: `${hunt.by} started a scavenger hunt: ${hunt.w.length} places`, acts: [{ label: 'Open', open: true, name: 'seen', args: [], primary: true }, { label: 'Not now', name: 'seen', args: [] }] };
  } else if (last && !last.seen) {
    const who = last.winner === ctx.me.id ? 'You' : last.board.find((b) => b.id === last.winner)?.name;
    const text = last.stopped ? 'The hunt was stopped' : last.winner ? `${who} won the hunt` : 'The hunt ended with nothing found';
    call = { key: `hunt-end:${last.n}`, text, acts: [{ label: 'Scores', open: true, name: 'seen', args: [], primary: true }, { label: 'OK', name: 'seen', args: [] }] };
  }
  const row = ([id, count]) => ({ id, name: nameOf(ctx, id), count, you: id === ctx.me.id });
  return {
    active: Boolean(hunt),
    chip: hunt ? (hunt.on ? `Hunt ${countOf(mine)}/${hunt.w.length}` : 'Hunt starting') : null,
    call,
    labels: null,
    need,
    lead,
    sizes: SIZES,
    hunt: hunt && {
      by: hunt.by,
      on: hunt.on,
      start: hunt.start,
      ends: hunt.ends,
      places: hunt.w.map((where, i) => ({ where, name: placeTitle(where), found: Boolean(mine & (1 << i)), here: where === ctx.me.where, reachable: where !== AWAY })),
      board: ranking(hunt, ctx).map(row),
    },
    last: last && { total: last.total, stopped: last.stopped, winner: last.winner, board: last.board.map((b) => ({ ...b, you: b.id === ctx.me.id })) },
  };
}
