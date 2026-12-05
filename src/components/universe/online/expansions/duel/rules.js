// A duel between two students at Hogwarts (docs/superpowers/specs/2026-12-03-
// hogwarts-spellbook-and-duels-design.md §2): one challenges another who
// stands near, the other accepts or declines, and nothing happens to anyone
// who hasn’t accepted. Then three rounds at most on the duelling club’s own
// rules (hogwarts/shared/duel.js: rules/arts.js and rules/duel.js), each side
// casting the wheel’s three or a spell it carries, first to two. Pure:
// ../link.js carries it, and the Hogwarts world draws it (play/duelists.js),
// telling it when one of the other’s bolts reaches you (`arrive`).
//
// No server, so no one is trusted. Each browser keeps a ledger of both sides
// by the shared rules and checks every word the other sends against it: a
// cast must be one they may make (a spell they declared, off cooldown, not
// bound, not behind their own ward, once-a-duel kept), in order (its count one
// past the last: a repeat is dropped), stamped no further from now than the
// lag allows. How one of your bolts met them is theirs to say, as being
// caught is in tag, and is checked too: the shared rules, run on their own
// ledger at the moment they name, must give what they say (a shield claimed
// that wasn’t up is a lie). A bolt they never answer is a lie by silence.
// Each lie is a strike, and a duellist with STRIKES of them is out: the duel
// is off, with no result. Two can be hit at nearly the same moment, each
// admitting their own; so a round taken waits SETTLE_MS for a hit the other
// way, and the earlier of the two (by the times each named) takes it, which
// both browsers work out the same. So a cheat can at worst refuse to lose; they can
// never make you lose, nor touch anything outside the duel.
//
// The wire (scope `place`: only someone whose hello names where you are):
//   ask { n, to, k, h }   a challenge to `to`, n the duel’s id, k what I carry, h my house
//   yes { n, k, h } / no { n }   the answer
// (a house is one of the four or nothing, and what it changes in a duel is
// read from the shared rules' table, modsOf: never a number off the wire)
//   go { n, s, night } from the challenger: the seed, and whether it’s night
//                      (Nocticula’s): both start START_MS after
//   c { n, i, s, r, ms }  the i-th cast, spell s, round r, at ms of my clock
//   m { n, b, h, s, r, ms }  how bolt b met me (h: hit, back, blocked, broken;
//                      s: the bolt’s spell going back, a Larvaris made real)
//   hb { n }           still here; bye { n } gone
//   ti { title }       the title over me (Duellist, Champion), now and then
//
// A bolt’s key: the side that cast it ('a' the challenger, 'b' the other),
// the cast’s count, and how many times it has been thrown back: a3.0, a3.1.
//
// State: { kit: { k, night, title } | null (the world says: without one
// there’s no duelling here), invite, duel, titles: { [id]: title }, titleAt,
// result }. Acts: kit({ k, night, title }), ask(id), answer(yes), cast(spell),
// arrive(key), stop(), again().

import { still } from '../define';
import { CARRY, DUEL, artOf, backfires, castArt, foundById, lands, modsOf, reach, side as freshSide, why } from '../../../../hogwarts/shared/duel';

export const HOGWARTS = '/hogwarts';
export const ASK_REACH = 12; // metres: this near to challenge
export const ANSWER_MS = 20000;
export const START_MS = 3000;
export const PAUSE_MS = DUEL.between * 1000;
export const QUIET_MS = 15000;
export const BEACON_MS = 4000;
export const LAG_MS = 2500; // how far a stamp may be from now
export const ANSWER_BY_MS = 6000; // a bolt unanswered past its flight and this is a lie by silence
export const STRIKES = 4;
export const SETTLE_MS = 3000; // a round taken waits this long for a hit the other way, which may have come first (two relays' lag and some)
export const TITLE_MS = 20000;
export const TITLES = ['Duellist', 'Champion'];
const MAX_I = 500;
const MAX_T = 3600000;
const PILOT = /^[a-z0-9]{1,64}$/i;
const HOUSES = ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'];
const house = (h) => (HOUSES.includes(h) ? h : null);
const KEY = /^[ab]\d{1,3}\.\d{1,2}$/;
const HOWS = ['hit', 'back', 'blocked', 'broken'];

const at = (where) => typeof where === 'string' && (where === HOGWARTS || where.startsWith(`${HOGWARTS}/`));
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const kit = (k) => (Array.isArray(k) ? [...new Set(k.filter((id) => typeof id === 'string' && foundById(id)))].slice(0, CARRY) : []);
const other = (s) => (s === 'a' ? 'b' : 'a');
const who = (s) => (s === 'a' ? 'you' : 'foe'); // (backfires’ side: the challenger’s is the first)
const flight = (spell) => ((DUEL.gap - 2 * DUEL.reach) / (artOf(spell)?.bolt?.speed ?? 15)) * 1000;

export const init = () => ({ kit: null, invite: null, duel: null, titles: {}, titleAt: -Infinity, result: null, seen: [] });

// Anyone else standing where a duel is sees its bolts fly: a cast goes to the
// whole place (one message, as before, so no more is said than was), naming
// who it is cast at (`w`); the foe takes it as ever, and the others keep it a
// moment as something seen (`seen`: who cast what at whom, and when), which
// the world draws between the two of them. Nothing a bystander keeps counts
// in the duel.
const SEEN_MS = 4000; // how long a bolt seen is kept (a bolt's longest flight and more)
const SEEN_MOST = 12;

export function read(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (data.t === 'ti') return TITLES.includes(data.title) ? { t: 'ti', title: data.title } : null;
  const n = int(data.n, 1, 2 ** 31);
  if (!n) return null;
  switch (data.t) {
    case 'ask':
      return typeof data.to === 'string' && PILOT.test(data.to) ? { t: 'ask', n, to: data.to, k: kit(data.k), h: house(data.h) } : null;
    case 'yes':
      return { t: 'yes', n, k: kit(data.k), h: house(data.h) };
    case 'no':
    case 'hb':
    case 'bye':
      return { t: data.t, n };
    case 'go': {
      const s = int(data.s, 0, 2 ** 31);
      return s === null ? null : { t: 'go', n, s, night: data.night === true || data.night === 1 };
    }
    case 'c': {
      const i = int(data.i, 1, MAX_I);
      const r = int(data.r, 1, 5);
      const ms = Number.isFinite(data.ms) && data.ms >= 0 && data.ms <= MAX_T ? Math.round(data.ms) : null;
      if (!i || !r || ms === null || typeof data.s !== 'string' || !artOf(data.s)) return null;
      // (who it is cast at, for those watching: an older wand says nothing of it)
      const w = typeof data.w === 'string' && PILOT.test(data.w) ? { w: data.w } : {};
      return { t: 'c', n, i, s: data.s, r, ms, ...w };
    }
    case 'm': {
      const r = int(data.r, 1, 5);
      const ms = Number.isFinite(data.ms) && data.ms >= 0 && data.ms <= MAX_T ? Math.round(data.ms) : null;
      if (!r || ms === null || typeof data.b !== 'string' || !KEY.test(data.b) || !HOWS.includes(data.h)) return null;
      const s = typeof data.s === 'string' && artOf(data.s) ? data.s : null;
      return { t: 'm', n, b: data.b, h: data.h, s, r, ms };
    }
    default:
      return null;
  }
}

// the others standing near enough to challenge, nearest first
export function nearby(ctx) {
  if (!at(ctx.me.where)) return [];
  const out = [];
  for (const p of ctx.peers) {
    if (p.where !== ctx.me.where) continue;
    const d = ctx.near(p.id);
    if (d !== null && d <= ASK_REACH) out.push({ id: p.id, name: p.name, d: Math.round(d * 10) / 10 });
  }
  return out.sort((a, b) => a.d - b.d);
}

const clock = (d, ctx) => Math.max(0, ctx.now - d.start);
const fresh = (n, role, foe, ctx, extra = {}) => ({ n, role, foe: { id: foe.id, name: foe.name }, phase: role === 'a' ? 'asking' : 'waiting', at: ctx.now, start: 0, seed: 0, night: false, carry: { a: [], b: [] }, round: 1, wins: { a: 0, b: 0 }, roundAt: 0, houses: { a: null, b: null }, ledger: { a: freshSide(), b: freshSide() }, last: { a: 0, b: 0 }, lastMs: { a: 0, b: 0 }, bolts: {}, log: [], heard: ctx.now, said: ctx.now, strikes: 0, dark: false, struck: false, winner: null, ending: null, answered: [], ...extra });

// a word to the other (they’re the only one who hears it), and the time it was said
const say = (d, ctx, data) => ({ d: { ...d, said: ctx.now }, send: [{ data: { ...data, n: d.n }, to: d.foe.id }] });

// the duel over: who won, the line in the feed, and the result kept for the world (the save, the achievements)
function finish(state, d, winner, ctx) {
  const won = winner === d.role;
  const score = `${d.wins[d.role]}–${d.wins[other(d.role)]}`;
  const result = { n: d.n, won, foe: d.foe.name, score, dark: d.dark, unbroken: !d.struck };
  return { state: { ...state, duel: { ...d, phase: 'over', winner, overAt: ctx.now }, result }, feed: [{ text: won ? `You beat ${d.foe.name} at a duel, ${score}` : `${d.foe.name} beat you at a duel, ${score}`, tone: won ? 'ally' : 'info' }] };
}
// off, with no result
const off = (state, why_) => ({ state: { ...state, duel: null }, feed: why_ ? [{ text: why_, tone: 'info' }] : [] });

// a round lost by `side` at ms (its own clock): kept while the round settles
function loss(d, side, ms, ctx) {
  const e = d.ending ?? { r: d.round, losses: [], until: ctx.now + SETTLE_MS };
  if (e.losses.some((l) => l.side === side)) return d;
  return { ...d, ending: { ...e, losses: [...e.losses, { side, ms }] } };
}
// the round settled: the earliest loss takes it (a tie goes against the challenger), and the next round
// begins a pause after it, as each clock has it
function settle(state, d, ctx) {
  const [first] = [...d.ending.losses].sort((x, y) => x.ms - y.ms || (x.side < y.side ? -1 : 1));
  const side = other(first.side);
  const wins = { ...d.wins, [side]: d.wins[side] + 1 };
  const next = { ...d, wins, bolts: {}, ending: null };
  if (wins[side] >= DUEL.toWin) return finish(state, next, side, ctx);
  return { state: { ...state, duel: { ...next, round: d.round + 1, roundAt: first.ms + SETTLE_MS + PAUSE_MS, ledger: { a: freshSide(), b: freshSide() } } } };
}

// a cast checked against the caster’s ledger and taken: → { d, took, backfire } (took false: not allowed)
function take(d, side, spell, i, ms, slack = 0) {
  const s = d.ledger[side];
  const t = ms / 1000;
  if (ms < d.roundAt - slack || why(s, spell, t, { carry: d.carry[side] })) return { d, took: false };
  const r = castArt(s, spell, t, { night: d.night, mods: modsOf(d.houses?.[side]) });
  const bf = r.bolt && backfires(d.seed, who(side), i, spell);
  const bolts = r.bolt && !bf ? { ...d.bolts, [`${side}${i}.0`]: { spell, ms, r: d.round, owner: side } } : d.bolts;
  const dark = d.dark || (side === d.role && foundById(spell)?.school === 'dark');
  return { d: { ...d, ledger: { ...d.ledger, [side]: r.side }, last: { ...d.last, [side]: i }, lastMs: { ...d.lastMs, [side]: ms }, bolts, dark, log: [...d.log.slice(-40), { side, i, spell, ms, r: d.round, ...(bf ? { backfire: true } : {}) }] }, took: true, backfire: bf };
}

// how a bolt met `side` at ms, by the shared rules on its ledger: → { d, how, back (the new key), spell }
function meet(d, key, side, ms, spell0) {
  const b = d.bolts[key];
  const t = ms / 1000;
  const r = reach(d.ledger[side], { spell: b.spell, dir: 1, owner: b.owner }, t, side);
  const bolts = { ...d.bolts };
  delete bolts[key];
  let next = { ...d, ledger: { ...d.ledger, [side]: r.side }, bolts, answered: [...d.answered.slice(-200), key] };
  let landed = null;
  let backKey = null;
  if (r.how === 'back') {
    const [head, g] = key.split('.');
    backKey = `${head}.${Number(g) + 1}`;
    next.bolts[backKey] = { spell: r.bolt.spell ?? spell0 ?? b.spell, ms, r: d.round, owner: side };
  } else if (r.how === 'hit') {
    landed = lands(next.ledger[side], b.spell, t);
    if (landed.side) next = { ...next, ledger: { ...next.ledger, [side]: landed.side } };
  }
  return { d: next, how: r.how, back: backKey, spell: backKey ? next.bolts[backKey].spell : b.spell, round: Boolean(landed?.round) };
}

const strike = (state, d) => {
  const strikes = d.strikes + 1;
  if (strikes >= STRIKES) return off(state, `The duel’s off: ${d.foe.name}’s wand isn’t playing fair`);
  return { state: { ...state, duel: { ...d, strikes } } };
};

export function step(state0, event, ctx) {
  // (a round whose settling is done is taken first, whatever this event is)
  const due = state0.duel?.ending && ctx.now >= state0.duel.ending.until;
  if (due) {
    const out = settle(state0, state0.duel, ctx);
    const then = step(out.state, event, ctx);
    return { state: then.state ?? out.state, send: then.send, feed: [...(out.feed ?? []), ...(then.feed ?? [])] };
  }
  const state = state0;
  const d = state.duel;
  const me = ctx.me;

  if (event.type === 'act') {
    const [a0] = event.args ?? [];
    switch (event.name) {
      case 'kit': {
        const k = { k: kit(a0?.k), night: Boolean(a0?.night), title: TITLES.includes(a0?.title) ? a0.title : null, h: house(a0?.house) };
        const was = state.kit;
        if (was && was.night === k.night && was.title === k.title && was.h === k.h && was.k.join() === k.k.join()) return still(state);
        const out = { state: { ...state, kit: k } };
        // (a title new to you: said at once, to everyone here)
        if (k.title && k.title !== was?.title) return { state: { ...out.state, titleAt: ctx.now }, send: [{ data: { t: 'ti', title: k.title } }] };
        return out;
      }
      case 'ask':
      case 'again': {
        const id = event.name === 'again' ? state.result && d?.foe.id : a0;
        if (!state.kit || (d && d.phase !== 'over')) return still(state);
        const foe = nearby(ctx).find((p) => p.id === id);
        if (!foe) return still(state);
        const n = 1 + Math.floor(ctx.rand() * (2 ** 31 - 1));
        const duel = fresh(n, 'a', foe, ctx, { carry: { a: state.kit.k, b: [] }, houses: { a: state.kit.h, b: null } });
        return { state: { ...state, duel, invite: null }, send: [{ data: { t: 'ask', n, to: foe.id, k: state.kit.k, h: state.kit.h }, to: foe.id }], feed: [{ text: `You challenged ${foe.name} to a duel`, tone: 'info' }] };
      }
      case 'answer': {
        const inv = state.invite;
        if (!inv) return still(state);
        if (!a0 || !state.kit || (d && d.phase !== 'over')) return { state: { ...state, invite: null }, send: [{ data: { t: 'no', n: inv.n }, to: inv.from.id }] };
        const duel = fresh(inv.n, 'b', inv.from, ctx, { carry: { a: inv.k, b: state.kit.k }, houses: { a: inv.h, b: state.kit.h } });
        return { state: { ...state, invite: null, duel }, send: [{ data: { t: 'yes', n: inv.n, k: state.kit.k, h: state.kit.h }, to: inv.from.id }] };
      }
      case 'cast': {
        if (!d || d.phase !== 'on' || d.ending || ctx.now < d.start || typeof a0 !== 'string' || !artOf(a0)) return still(state);
        const ms = clock(d, ctx);
        const r = take(d, d.role, a0, d.last[d.role] + 1, ms);
        if (!r.took) return still(state);
        const s = say(r.d, ctx, { t: 'c', i: r.d.last[d.role], s: a0, r: d.round, ms, w: d.foe.id });
        // (said to the whole place, not to the foe alone: the others there see it fly)
        const send = s.send.map(({ data }) => ({ data }));
        return { state: { ...state, duel: r.backfire ? loss(s.d, d.role, ms, ctx) : s.d }, send };
      }
      case 'arrive': {
        // (one of theirs has reached you, by your world: how it met you is yours to say, by the rules)
        if (!d || d.phase !== 'on' || typeof a0 !== 'string' || !d.bolts[a0] || d.bolts[a0].owner === d.role) return still(state);
        const ms = clock(d, ctx);
        const m = meet(d, a0, d.role, ms);
        const struck = d.struck || m.how === 'hit' || m.how === 'broken';
        const s = say({ ...m.d, struck }, ctx, { t: 'm', b: a0, h: m.how, ...(m.back ? { s: m.spell } : {}), r: d.round, ms });
        return { state: { ...state, duel: m.round ? loss(s.d, d.role, ms, ctx) : s.d }, send: s.send };
      }
      case 'stop': {
        if (state.invite && !d) return { state: { ...state, invite: null }, send: [{ data: { t: 'no', n: state.invite.n }, to: state.invite.from.id }] };
        if (!d) return still(state);
        if (d.phase === 'over') return { state: { ...state, duel: null } };
        return { ...off(state, 'You left the duel'), send: [{ data: { t: 'bye', n: d.n }, to: d.foe.id }] };
      }
      default:
        return still(state);
    }
  }

  if (event.type === 'msg') {
    const { msg, from } = event;
    if (msg.t === 'ti') return { state: { ...state, titles: { ...state.titles, [from.id]: msg.title } } };
    if (msg.t === 'ask') {
      // (to me, here, and not while I’m in one: one challenge kept at a time, the latest)
      if (msg.to !== me.id || !at(me.where) || from.where !== me.where) return still(state);
      if (d && d.phase !== 'over') return { state, send: [{ data: { t: 'no', n: msg.n }, to: from.id }] };
      return { state: { ...state, invite: { n: msg.n, from: { id: from.id, name: from.name }, k: msg.k, h: msg.h, at: ctx.now } } };
    }
    if (state.invite && msg.n === state.invite.n && from.id === state.invite.from.id && msg.t === 'bye') return { state: { ...state, invite: null } };
    // (a duel of two others, where you stand: its bolt seen, nothing more)
    if (msg.t === 'c' && msg.w && msg.w !== me.id && from.id !== d?.foe?.id && from.where === me.where) {
      const key = `${from.id}:${msg.n}:${msg.i}`;
      if (state.seen.some((x) => x.key === key)) return still(state);
      const seen = [...state.seen.filter((x) => ctx.now - x.at < SEEN_MS), { key, from: from.id, to: msg.w, spell: msg.s, at: ctx.now }].slice(-SEEN_MOST);
      return { state: { ...state, seen } };
    }
    if (!d || msg.n !== d.n || from.id !== d.foe.id) return still(state);
    const heard = { ...d, heard: ctx.now };
    switch (msg.t) {
      case 'yes': {
        if (d.role !== 'a' || d.phase !== 'asking') return still(state);
        const seed = 1 + Math.floor(ctx.rand() * (2 ** 31 - 2));
        const night = Boolean(state.kit?.night);
        const duel = { ...heard, phase: 'on', seed, night, start: ctx.now + START_MS, carry: { a: d.carry.a, b: msg.k }, houses: { ...d.houses, b: msg.h } };
        return { state: { ...state, duel }, send: [{ data: { t: 'go', n: d.n, s: seed, night }, to: d.foe.id }], feed: [{ text: `${d.foe.name} accepted: wands up`, tone: 'ally' }] };
      }
      case 'no':
        return d.phase === 'asking' ? off(state, `${d.foe.name} declined`) : still(state);
      case 'go':
        if (d.role !== 'b' || d.phase !== 'waiting') return still(state);
        return { state: { ...state, duel: { ...heard, phase: 'on', seed: msg.s, night: msg.night, start: ctx.now + START_MS } } };
      case 'hb':
        return { state: { ...state, duel: heard } };
      case 'bye':
        return d.phase === 'over' ? still(state) : off(state, `${d.foe.name} left the duel`);
      case 'c': {
        if (d.phase !== 'on') return still(state);
        const side = other(d.role);
        if (msg.i <= d.last[side]) return still(state); // (a repeat, or one a relay sent twice)
        if (msg.r !== d.round) return { state: { ...state, duel: heard } }; // (a round that’s over, or not begun for me)
        const now = clock(d, ctx);
        if (msg.ms > now + LAG_MS || msg.ms < now - LAG_MS - 1000 || msg.ms < d.lastMs[side]) return strike(state, heard);
        const r = take(heard, side, msg.s, msg.i, msg.ms, LAG_MS);
        if (!r.took) return strike(state, { ...heard, last: { ...heard.last, [side]: msg.i } });
        return { state: { ...state, duel: r.backfire ? loss(r.d, side, msg.ms, ctx) : r.d } };
      }
      case 'm': {
        if (d.phase !== 'on') return still(state);
        if (msg.r !== d.round) return { state: { ...state, duel: heard } };
        const b = d.bolts[msg.b];
        // (one answered already: said twice; only a bolt of mine on its way to them is theirs to answer for)
        if (d.answered.includes(msg.b)) return { state: { ...state, duel: heard } };
        if (!b || b.owner !== d.role) return strike(state, heard);
        const due = b.ms + flight(b.spell);
        if (Math.abs(msg.ms - due) > LAG_MS + 1000) return strike(state, heard);
        const side = other(d.role);
        const m = meet(heard, msg.b, side, msg.ms, msg.s);
        // (what they say must be what the rules give, on their own ledger at the moment they name)
        if (m.how !== msg.h) return strike(state, heard);
        return { state: { ...state, duel: m.round ? loss(m.d, side, msg.ms, ctx) : m.d } };
      }
      default:
        return still(state);
    }
  }

  // the clock, a pilot gone, a hello read, my own place changed
  let next = state;
  const send = [];
  if (state.invite && (ctx.now - state.invite.at > ANSWER_MS || (event.type === 'gone' && event.id === state.invite.from.id))) next = { ...next, invite: null };
  // (bolts seen long enough ago, or cast by one who has gone, let go)
  if (next.seen?.length && next.seen.some((x) => ctx.now - x.at >= SEEN_MS || (event.type === 'gone' && (x.from === event.id || x.to === event.id)))) next = { ...next, seen: next.seen.filter((x) => ctx.now - x.at < SEEN_MS && !(event.type === 'gone' && (x.from === event.id || x.to === event.id))) };
  // (a title, said now and then for anyone come since)
  if (next.kit?.title && event.type === 'tick' && ctx.now - next.titleAt >= TITLE_MS) {
    send.push({ data: { t: 'ti', title: next.kit.title } });
    next = { ...next, titleAt: ctx.now };
  }
  if (event.type === 'gone' && next.titles[event.id]) {
    const titles = { ...next.titles };
    delete titles[event.id];
    next = { ...next, titles };
  }
  if (!d) return next === state ? still(state) : { state: next, send };
  if (d.phase === 'over') return next === state ? still(state) : { state: next, send };
  const foe = ctx.peers.find((p) => p.id === d.foe.id);
  if ((event.type === 'gone' && event.id === d.foe.id) || !at(me.where) || (foe && foe.where !== me.where)) {
    return { ...off(next, d.phase === 'asking' || d.phase === 'waiting' ? null : `${d.foe.name} left the duel`), send: [...send, { data: { t: 'bye', n: d.n }, to: d.foe.id }] };
  }
  if (ctx.now - d.heard > (d.phase === 'on' ? QUIET_MS : ANSWER_MS)) return { ...off(next, d.phase === 'on' ? `${d.foe.name} has gone quiet: the duel’s off` : null), send };
  if (d.phase !== 'on') return next === state ? still(state) : { state: next, send };
  let duel = d;
  // a bolt of mine they never answered for: a lie by silence
  const ms = clock(d, ctx);
  for (const [key, b] of Object.entries(d.bolts)) {
    if (b.owner !== d.role || ms - (b.ms + flight(b.spell)) < ANSWER_BY_MS) continue;
    const bolts = { ...duel.bolts };
    delete bolts[key];
    duel = { ...duel, bolts, strikes: duel.strikes + 1 };
  }
  if (duel.strikes >= STRIKES) return { ...off(next, `The duel’s off: ${d.foe.name}’s wand isn’t answering`), send };
  if (ctx.now - duel.said >= BEACON_MS) {
    send.push({ data: { t: 'hb', n: d.n }, to: d.foe.id });
    duel = { ...duel, said: ctx.now };
  }
  return duel === d && next === state ? still(state) : { state: { ...next, duel }, send };
}

export function view(state, ctx) {
  const d = state.duel;
  const inv = state.invite;
  const near = nearby(ctx);
  const need = !state.kit || !at(ctx.me.where) ? 'Only at Hogwarts, among the other students' : !near.length ? `No one near enough: stand within ${ASK_REACH} m of someone` : null;
  const labels = { ...state.titles };
  if (d && d.phase === 'on') labels[d.foe.id] = 'Duelling';
  const score = d ? `${d.wins[d.role]}–${d.wins[other(d.role)]}` : null;
  return {
    active: Boolean(inv || (d && d.phase !== 'over')),
    chip: d && d.phase === 'on' ? `Duel ${score} · ${d.foe.name}` : d && d.phase === 'asking' ? `Challenged ${d.foe.name}` : inv ? 'A challenge' : null,
    call: inv && !(d && d.phase !== 'over')
      ? {
          key: `duel-${inv.n}`,
          text: `${inv.from.name} challenges you to a duel`,
          acts: [
            { label: 'Accept', primary: true, name: 'answer', args: [true] },
            { label: 'Decline', name: 'answer', args: [false] },
          ],
        }
      : null,
    labels: Object.keys(labels).length ? labels : null,
    need,
    near,
    invite: inv ? { name: inv.from.name } : null,
    result: state.result,
    // the bolts of others' duels where you stand: who cast what at whom, and when (ctx.now's clock)
    seen: state.seen ?? [],
    // what the world draws: the line, both sides’ bolts, the round and the score
    duel: d && {
      n: d.n,
      me: d.role,
      foe: d.foe,
      phase: d.phase,
      start: d.start,
      round: d.round,
      roundAt: d.roundAt,
      wins: { me: d.wins[d.role], foe: d.wins[other(d.role)] },
      winner: d.winner ? (d.winner === d.role ? 'me' : 'foe') : null,
      night: d.night,
      carry: d.carry[d.role],
      bolts: Object.entries(d.bolts).map(([key, b]) => ({ key, spell: b.spell, ms: b.ms, mine: b.owner === d.role })),
      log: d.log.slice(-12),
      ledger: d.ledger[d.role],
      foeLedger: d.ledger[other(d.role)],
    },
  };
}

// a bolt's flight down the stage, in ms (for the world, and the tests)
export const flightMs = flight;
