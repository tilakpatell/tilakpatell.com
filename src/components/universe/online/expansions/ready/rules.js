// A ready check, or a vote on where to go next: the leader asks the party,
// each mate here answers once, and the leader says how it came out. Pure:
// ../link.js carries it, ../define.js says what a step is.
//
// The wire (scope `party`: only a mate of your party is heard):
//   ask { p: party, n: this ask's id, k: 'ready' }                the leader's, to everyone
//   ask { p, n, k: 'vote', w: [two to four places] }
//   ans { n, a }       a mate's answer: 1 ready or 0 not yet; or the index of a place
//   res { n, r }       the leader's result: for a ready check [ready, asked];
//                      for a vote, [the place's index, its votes, how many voted]
//
// An ask is believed only from the pilot your party names as leader, and it
// takes the place of any before it. An answer counts once a pilot. It closes
// when everyone here has answered or ASK_MS is up: the leader works out the
// result and says it, so the whole party reads the same one (a mate who
// hears none by GRACE_MS past the end works it out from the answers it
// heard). A vote is won by the most votes, the earlier place on a tie; with
// no votes at all nothing is chosen. The result stays up RESULT_MS.
//
// State: { ask: { n, k, w, from, name, ends, answers: { [id]: a } } | null,
// last: { n, k, w, r, at, seen } | null }.
// Acts: ask('ready') or ask('vote', [places]) (the leader), answer(a),
// dismiss() (the result, seen).

import { still } from '../define';
import { placeTitle, readPlaces } from '../places';
import { placeName } from '../../where';

export const ASK_MS = 30000;
export const GRACE_MS = 4000;
export const RESULT_MS = 20000;
export const CHOICES = [2, 4]; // places in a vote, least and most
const ID_MAX = 0x7fffffff;
const IDLE = { ask: null, last: null };

export const init = () => IDLE;

const idOf = (v) => (Number.isInteger(v) && v > 0 && v <= ID_MAX ? v : null);
const count = (v, most) => (Number.isInteger(v) && v >= 0 && v <= most ? v : null);

export function read(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const n = idOf(data.n);
  if (!n) return null;
  if (data.t === 'ask') {
    if (typeof data.p !== 'string' || !data.p || data.p.length > 64) return null;
    if (data.k === 'ready') return { t: 'ask', p: data.p, n, k: 'ready', w: null };
    const w = data.k === 'vote' ? readPlaces(data.w, ...CHOICES) : null;
    return w ? { t: 'ask', p: data.p, n, k: 'vote', w } : null;
  }
  if (data.t === 'ans') {
    const a = count(data.a, CHOICES[1] - 1);
    return a === null ? null : { t: 'ans', n, a };
  }
  if (data.t === 'res') {
    if (!Array.isArray(data.r) || data.r.length < 2 || data.r.length > 3) return null;
    const r = data.r.map((v) => count(v, 64));
    return r.includes(null) ? null : { t: 'res', n, r };
  }
  return null;
}

const leads = (ctx) => Boolean(ctx.party) && ctx.party.leader === ctx.me.id;
// the mates here, you among them
const here = (ctx) => (ctx.party?.members ?? []).filter((m) => m.present || m.you);
const fits = (ask, a) => (ask.k === 'ready' ? a === 0 || a === 1 : Number.isInteger(a) && a >= 0 && a < ask.w.length);

// how an ask came out, from the answers heard
export function result(ask, asked) {
  const given = Object.values(ask.answers);
  if (ask.k === 'ready') return [given.filter((a) => a === 1).length, Math.max(asked, given.length)];
  const votes = ask.w.map((_, i) => given.filter((a) => a === i).length);
  const most = Math.max(...votes);
  return [votes.indexOf(most), most, given.length];
}

const close = (state, r, ctx) => ({ ask: null, last: { n: state.ask.n, k: state.ask.k, w: state.ask.w, r, at: ctx.now, seen: false } });

export function step(state, event, ctx) {
  const ask = state.ask;
  if (event.type === 'act') {
    const [a, b] = event.args;
    if (event.name === 'ask') {
      if (!leads(ctx) || ask || here(ctx).length < 2) return still(state);
      const w = a === 'vote' ? readPlaces(b, ...CHOICES) : null;
      if (a !== 'ready' && !w) return still(state);
      const n = 1 + Math.floor(ctx.rand() * (ID_MAX - 1));
      const k = w ? 'vote' : 'ready';
      // (asking is being ready: the leader's own answer to a ready check)
      const answers = k === 'ready' ? { [ctx.me.id]: 1 } : {};
      return { state: { ask: { n, k, w, from: ctx.me.id, name: ctx.me.name, ends: ctx.now + ASK_MS, answers }, last: null }, send: [{ data: { t: 'ask', p: ctx.party.id, n, k, ...(w ? { w } : {}) } }] };
    }
    if (event.name === 'answer') {
      if (!ask || ask.answers[ctx.me.id] !== undefined || !fits(ask, a)) return still(state);
      return { state: { ...state, ask: { ...ask, answers: { ...ask.answers, [ctx.me.id]: a } } }, send: [{ data: { t: 'ans', n: ask.n, a } }] };
    }
    if (event.name === 'dismiss') return state.last && !state.last.seen ? { state: { ...state, last: { ...state.last, seen: true } } } : still(state);
    return still(state);
  }
  if (event.type === 'msg') {
    const { msg, from } = event;
    if (msg.t === 'ask') {
      if (!ctx.party || msg.p !== ctx.party.id || from.id !== ctx.party.leader) return still(state);
      const answers = msg.k === 'ready' ? { [from.id]: 1 } : {};
      return { state: { ask: { n: msg.n, k: msg.k, w: msg.w, from: from.id, name: from.name, ends: ctx.now + ASK_MS, answers }, last: null } };
    }
    if (msg.t === 'ans') {
      if (!ask || msg.n !== ask.n || ask.answers[from.id] !== undefined || !fits(ask, msg.a)) return still(state);
      return { state: { ...state, ask: { ...ask, answers: { ...ask.answers, [from.id]: msg.a } } } };
    }
    if (msg.t === 'res') {
      if (!ask || msg.n !== ask.n || from.id !== ask.from || from.id !== ctx.party?.leader) return still(state);
      if (ask.k === 'vote' ? msg.r.length !== 3 || msg.r[0] >= ask.w.length : msg.r.length !== 2) return still(state);
      return { state: close(state, msg.r, ctx) };
    }
    return still(state);
  }
  // out of the party, or it's another now: what was asked in it is over
  if (ask && !ctx.party) return { state: { ...state, ask: null } };
  if (event.type === 'tick') {
    if (ask) {
      const present = here(ctx);
      const all = present.length > 0 && present.every((m) => ask.answers[m.id] !== undefined);
      if (ask.from === ctx.me.id && leads(ctx) && (all || ctx.now >= ask.ends)) {
        const r = result(ask, present.length);
        return { state: close(state, r, ctx), send: [{ data: { t: 'res', n: ask.n, r } }] };
      }
      // (the leader's gone quiet, or isn't the leader any more: the answers heard here will do)
      if (ctx.now >= ask.ends + GRACE_MS) return { state: close(state, result(ask, present.length), ctx) };
    }
    if (state.last && ctx.now - state.last.at >= RESULT_MS) return { state: { ...state, last: null } };
  }
  return still(state);
}

// a result in words, and the place a vote chose (or null)
export function outcome(last) {
  if (last.k === 'ready') {
    const [ready, asked] = last.r;
    return { text: ready >= asked ? 'Everyone’s ready' : `${ready} of ${asked} ready`, where: null };
  }
  const [i, votes] = last.r;
  return votes > 0 ? { text: `The party chose ${placeName(last.w[i])}`, where: last.w[i] } : { text: 'No one voted', where: null };
}

export function view(state, ctx) {
  const { ask, last } = state;
  const lead = leads(ctx);
  const mates = here(ctx).length;
  const need = !ctx.party ? 'Start a party to play' : !lead ? 'Only the leader asks' : mates < 2 ? 'No one else in your party is online' : null;
  const mine = ask ? ask.answers[ctx.me.id] : undefined;
  let call = null;
  if (ask && mine === undefined) {
    const acts = ask.k === 'ready' ? [{ label: 'Ready', name: 'answer', args: [1], primary: true }, { label: 'Not yet', name: 'answer', args: [0] }] : ask.w.map((w, i) => ({ label: placeTitle(w), name: 'answer', args: [i] }));
    call = { key: `ask:${ask.n}`, text: ask.k === 'ready' ? `${ask.name} asks: ready?` : `${ask.name} asks: where next?`, acts };
  } else if (last && !last.seen) {
    const { text, where } = outcome(last);
    const go = where && where !== ctx.me.where ? [{ label: 'Go', go: where, name: 'dismiss', args: [], primary: true }] : [];
    call = { key: `res:${last.n}`, text, acts: [...go, { label: go.length ? 'Not now' : 'OK', name: 'dismiss', args: [] }] };
  }
  return {
    active: Boolean(ask),
    chip: ask ? (ask.k === 'ready' ? 'Ready check' : 'Vote') : null,
    call,
    labels: null,
    need,
    ask: ask && { k: ask.k, places: ask.w, name: ask.name, ends: ask.ends, mine: mine ?? null, answered: Object.keys(ask.answers).length, asked: Math.max(mates, Object.keys(ask.answers).length), yours: ask.from === ctx.me.id },
    last: last && { ...outcome(last), k: last.k },
  };
}
