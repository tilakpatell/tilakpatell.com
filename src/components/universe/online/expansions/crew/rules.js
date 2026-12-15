// Two to a ship (docs/superpowers/specs/2026-12-09-ship-interiors-and-
// crewed-ships-design.md, B2): a pilot offers a mate the gunner’s seat, or a
// mate asks to come aboard, and the one asked says yes or no. Seated, the
// pilot flies and says so every few seconds (its beacon: who the gunner is,
// the ship, whether it is in a jump), and the gunner says where the turret
// points and whether the trigger is held. Pure: ../link.js carries it, and
// the universe scene rides it (universe/ride/).
//
// No server, so no one is trusted. Only the pilot seats anyone: a `seat`
// naming you counts only from the pilot you said yes to (or asked) under that
// seating’s number, so no one can put you in a ship you didn’t choose, and an
// `aim` counts only from the gunner seated under it. A seating is the two of
// them: anyone else’s word about it is a label, nothing more. Nothing here
// moves a ship or lands a hit: the gunner’s ship is the pilot’s pose, which
// the pilot signs, and the gunner’s hits pass the room’s own guards
// (protocol.js’s hitCounts, hunterHitCounts).
//
// The wire (scope `mates`: a party mate or an ally):
//   offer { n, to, k, w } the pilot offers `to` the gunner’s seat in ship kind k
//   ask { n, to, w }     a mate asks the pilot `to` to come aboard
//   yes { n, w } / no { n } the answer, from whoever was asked
//   seat { n, g, k, j, w } the pilot’s beacon, to everyone: gunner g, ship k, j 1 in a jump
//   aim { n, y, p, f, x, w } the gunner’s: the turret’s yaw and pitch in hundredths of a
//                        radian, f 1 while the trigger is held, x the target it has
//                        taken (the scene’s target key), if any, so the pilot sees it
//   w, on any of these   who the one saying it is in a cruiser of their own:
//                        'rick' or 'morty', whoever they played on foot when they
//                        boarded (left out by anyone else, and by clients from before
//                        it: ../../../ride/pairs.js’s crewOf guesses for them). The
//                        pilot’s names the one at the wheel; the gunner’s, the one at
//                        the gun, so each side’s HUD, and the pilot’s cockpit, seat the
//                        two the other played. A label: it moves and hits nothing
//   swap { n }           either asks the other to change seats; the other’s swap back
//                        is a yes (a gunner’s yes to its pilot’s ask)
//   hand { n, m }        the pilot hands over: the gunner, who asked or said yes, flies
//                        its own ship where this one is and seats the pilot as its
//                        gunner under m (the trust is the seat’s, as ever: m counts
//                        only from the one the pilot handed to)
//   bye { n }            either leaves
//
// State: { kit: { flying, kind, jump, who } | null (the scene says: no kit,
// no seat; who, whoever you played on foot in the ship you fly), invite: { n,
// from, role, k, w, at } | null (role: what you’d be; w, the asker’s who),
// pending: { n, pilot, at } | null (you said yes, or asked: waiting for the
// seat), seat: { n, role, pilot, gunner, kind, jump, pw, gw, aim, since,
// heard, said, aimSaid } | null (pw and gw: the pilot’s and the gunner’s who), swap: { n, mine, at } | null (a change of seats asked:
// mine, by me), crews: { [pilot id]: { g, at } } (others’ seatings, for their
// labels), result } . Acts: kit({ flying, kind, jump, who }), offer(id), ask(id),
// answer(yes), aim({ y, p, f, x }), swap() (ask) or swap(yes) (answer one),
// leave(). The view's seat says swap: 'asking' (you asked), 'asked' (the
// other has) or null.

import { still } from '../define';
import { isFlight } from '../../where';
import { parseShip } from '../../../crews';
import { NO_SEAT, crewOf, crewWho, hasGunSeat, pairFor } from '../../../ride/pairs';

export const ANSWER_MS = 20000; // an offer or an ask lapses
export const QUIET_MS = 8000; // a seating with nothing heard this long is off
export const BEACON_MS = 2000; // the pilot’s seat, and the gunner’s aim when it hasn’t moved
export const AIM_MS = 250; // the aim, at most this often
export const AIM_MOVED = 0.01; // radians: less than this isn’t worth saying
export const LABEL_MS = 8000; // someone else’s seating, kept for its labels
export const BOARD_REACH = 2000; // map units: no further apart to take a seat (they see each other)
const PILOT = /^[a-z0-9]{1,64}$/i;
const TARGET = /^[a-z0-9:_-]{1,80}$/i;
const N = (v) => (Number.isInteger(v) && v >= 1 && v <= 2 ** 31 ? v : null);
const hundredths = (v, lim) => (Number.isInteger(v) && Math.abs(v) <= lim ? v / 100 : null);

export const init = () => ({ kit: null, invite: null, pending: null, seat: null, swap: null, crews: {}, result: null });

export function read(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const n = N(data.n);
  if (!n) return null;
  // (who they are in a cruiser, where they say: anything but the two is no one)
  const w = crewWho(data.w);
  const wo = w ? { w } : {};
  switch (data.t) {
    case 'offer': {
      const k = parseShip(data.k);
      return typeof data.to === 'string' && PILOT.test(data.to) && k ? { t: 'offer', n, to: data.to, k, ...wo } : null;
    }
    case 'ask':
      return typeof data.to === 'string' && PILOT.test(data.to) ? { t: 'ask', n, to: data.to, ...wo } : null;
    case 'yes':
      return { t: 'yes', n, ...wo };
    case 'no':
    case 'bye':
      return { t: data.t, n };
    case 'seat': {
      const k = parseShip(data.k);
      return typeof data.g === 'string' && PILOT.test(data.g) && k ? { t: 'seat', n, g: data.g, k, j: data.j === 1, ...wo } : null;
    }
    case 'aim': {
      const y = hundredths(data.y, 315);
      const p = hundredths(data.p, 158);
      if (y === null || p === null) return null;
      return { t: 'aim', n, y, p, f: data.f === 1, x: typeof data.x === 'string' && TARGET.test(data.x) ? data.x : null, ...wo };
    }
    case 'swap':
      return { t: 'swap', n };
    case 'hand': {
      const m = N(data.m);
      return m && m !== n ? { t: 'hand', n, m } : null;
    }
    default:
      return null;
  }
}

const peerOf = (ctx, id) => ctx.peers.find((p) => p.id === id) ?? null;
const isMateRow = (p) => Boolean(p && (p.mate || p.ally));
// within reach to board: where the scene can say (a sensor), close enough; where it can’t, taken on trust
const inReach = (ctx, id) => {
  const d = ctx.near(id);
  return d === null || d === undefined || d <= BOARD_REACH;
};
const flying = (state) => Boolean(state.kit?.flying && state.kit.kind);
const fresh = (ctx) => 1 + Math.floor(ctx.rand() * (2 ** 31 - 1));
const who = (p) => ({ id: p.id, name: p.name });
// who you are in a cruiser of your own (Rick, unless the scene says you boarded as Morty); no one in any other ship
const ownWho = (kit) => (kit?.kind === 'cruiser' ? (kit.who === 'morty' ? 'morty' : 'rick') : null);
const wOf = (v) => (v ? { w: v } : {});
// the two as a ship of `kind` has them: the pilot’s who at the wheel, the gunner’s at the gun
const pairOfSeat = (kind, pw, gw) => pairFor(kind, crewOf(kind, { pilot: pw, gunner: gw }));

// the pilot’s beacon: to everyone, so the mates about see who’s crewed with whom
const beacon = (seat) => ({ data: { t: 'seat', n: seat.n, g: seat.gunner.id, k: seat.kind, ...(seat.jump ? { j: 1 } : {}), ...wOf(seat.pw) } });

function seatAsPilot(state, n, gunner, ctx, gw = null) {
  const seat = { n, role: 'pilot', pilot: { id: ctx.me.id, name: ctx.me.name }, gunner, kind: state.kit.kind, jump: Boolean(state.kit.jump), pw: ownWho(state.kit), gw: crewWho(gw), aim: null, since: ctx.now, heard: ctx.now, said: ctx.now, aimSaid: -Infinity };
  return { state: { ...state, invite: null, pending: null, seat, swap: null, result: null }, send: [beacon(seat)], feed: [{ text: `${gunner.name} is on your guns as ${pairOfSeat(seat.kind, seat.pw, seat.gw)?.gunner ?? 'the gunner'}`, tone: 'ally' }] };
}

function seatAsGunner(state, n, pilot, kind, jump, ctx, pw = null) {
  const seat = { n, role: 'gunner', pilot, gunner: { id: ctx.me.id, name: ctx.me.name }, kind, jump, pw: crewWho(pw), gw: ownWho(state.kit), aim: { y: 0, p: 0, f: false }, since: ctx.now, heard: ctx.now, said: ctx.now, aimSaid: -Infinity };
  return { state: { ...state, invite: null, pending: null, seat, swap: null, result: null }, feed: [{ text: `You’re ${pairOfSeat(kind, seat.pw, seat.gw)?.gunner ?? 'the gunner'}, on ${pilot.name}’s guns`, tone: 'ally' }] };
}

// the seating off, with why (null: no line), and a bye to the other if they should hear one
function end(state, why, ctx, sayBye = true) {
  const s = state.seat;
  const other = s && (s.role === 'pilot' ? s.gunner : s.pilot);
  return { state: { ...state, seat: null, swap: null, result: s ? { n: s.n, role: s.role, why: why ?? null, at: ctx.now } : state.result }, send: s && sayBye ? [{ data: { t: 'bye', n: s.n }, to: other.id }] : [], feed: why ? [{ text: why, tone: 'info' }] : [] };
}

// the gunner’s aim as the wire has it
const aimData = (seat) => {
  const a = seat.aim ?? { y: 0, p: 0, f: false, x: null };
  return { t: 'aim', n: seat.n, y: Math.round(a.y * 100), p: Math.round(a.p * 100), f: a.f ? 1 : 0, ...(a.x ? { x: a.x } : {}), ...wOf(seat.gw) };
};

// the pilot hands over: out of the pilot’s seat, waiting to be seated by the one it handed to
function handOver(state, ctx) {
  const s = state.seat;
  let m = fresh(ctx);
  if (m === s.n) m = (m % (2 ** 31)) + 1; // (a new seating, never the old one's number)
  return { state: { ...state, seat: null, swap: null, pending: { n: m, pilot: s.gunner, at: ctx.now, swap: true }, result: { n: s.n, role: 'pilot', why: 'swap', at: ctx.now } }, send: [{ data: { t: 'hand', n: s.n, m }, to: s.gunner.id }], feed: [{ text: `${s.gunner.name} has the controls: you’re on their guns`, tone: 'ally' }] };
}

// an ask to change seats, answered: a pilot’s yes hands over at once; a gunner’s says yes with a swap of its own
function answerSwap(state, yes, ctx) {
  const s = state.seat;
  const other = s.role === 'pilot' ? s.gunner : s.pilot;
  if (!yes) return { state: { ...state, swap: null }, send: [{ data: { t: 'no', n: s.n }, to: other.id }] };
  if (s.role === 'pilot') return handOver(state, ctx);
  return { state: { ...state, swap: { n: s.n, mine: true, at: ctx.now } }, send: [{ data: { t: 'swap', n: s.n }, to: other.id }] };
}

export function step(state, event, ctx) {
  const s = state.seat;
  if (event.type === 'act') {
    const [a0] = event.args ?? [];
    switch (event.name) {
      case 'kit': {
        const kit = { flying: Boolean(a0?.flying), kind: parseShip(a0?.kind), jump: Boolean(a0?.jump), who: crewWho(a0?.who) };
        const was = state.kit;
        if (was && was.flying === kit.flying && was.kind === kit.kind && was.jump === kit.jump && was.who === kit.who) return still(state);
        const next = { ...state, kit };
        if (!s) return { state: next };
        if (!kit.flying || !kit.kind) return end(next, s.role === 'pilot' ? 'You left the flight: your gunner’s back in their ship' : null, ctx);
        // (the gunner’s who goes with its next aim)
        if (s.role !== 'pilot') return { state: { ...next, seat: { ...s, gw: ownWho(kit) } } };
        // (the pilot’s ship, its jump or who flies it changed: said at once)
        const seat = { ...s, kind: kit.kind, jump: kit.jump, pw: ownWho(kit), said: ctx.now };
        return { state: { ...next, seat }, send: [beacon(seat)] };
      }
      case 'offer': {
        const p = peerOf(ctx, a0);
        if (!flying(state) || s || !isMateRow(p) || !isFlight(p.where) || !inReach(ctx, p.id)) return still(state);
        // (a ship with no gunner's seat built, the Star Destroyer: nothing offered, and the pilot told why)
        if (!hasGunSeat(state.kit.kind)) return { state, feed: [{ text: NO_SEAT, tone: 'info' }] };
        const n = fresh(ctx);
        return { state: { ...state, invite: null, pending: { n, pilot: { id: ctx.me.id, name: ctx.me.name }, gunner: who(p), at: ctx.now, offered: true } }, send: [{ data: { t: 'offer', n, to: p.id, k: state.kit.kind, ...wOf(ownWho(state.kit)) }, to: p.id }], feed: [{ text: `You offered ${p.name} your guns`, tone: 'info' }] };
      }
      case 'ask': {
        const p = peerOf(ctx, a0);
        if (!flying(state) || s || !isMateRow(p) || !isFlight(p.where) || !inReach(ctx, p.id)) return still(state);
        const n = fresh(ctx);
        return { state: { ...state, invite: null, pending: { n, pilot: who(p), at: ctx.now } }, send: [{ data: { t: 'ask', n, to: p.id, ...wOf(ownWho(state.kit)) }, to: p.id }], feed: [{ text: `You asked to ride with ${p.name}`, tone: 'info' }] };
      }
      case 'answer': {
        const inv = state.invite;
        if (!inv) return still(state);
        const no = { state: { ...state, invite: null }, send: [{ data: { t: 'no', n: inv.n }, to: inv.from.id }] };
        if (!a0 || !flying(state) || s) return no;
        // an ask answered yes: you’re the pilot, seated at once
        if (inv.role === 'pilot') return seatAsPilot(state, inv.n, inv.from, ctx, inv.w);
        // an offer taken: the pilot seats you when they hear it
        return { state: { ...state, invite: null, pending: { n: inv.n, pilot: inv.from, at: ctx.now } }, send: [{ data: { t: 'yes', n: inv.n, ...wOf(ownWho(state.kit)) }, to: inv.from.id }] };
      }
      case 'aim': {
        if (!s || s.role !== 'gunner' || !a0) return still(state);
        const y = Math.round(Math.max(-3.15, Math.min(3.15, Number(a0.y) || 0)) * 100);
        const p = Math.round(Math.max(-1.58, Math.min(1.58, Number(a0.p) || 0)) * 100);
        const f = Boolean(a0.f);
        const x = typeof a0.x === 'string' && TARGET.test(a0.x) ? a0.x : null;
        const took = x !== (s.aim?.x ?? null);
        const moved = !s.aim || Math.abs(y / 100 - s.aim.y) >= AIM_MOVED || Math.abs(p / 100 - s.aim.p) >= AIM_MOVED || f !== s.aim.f || took;
        const due = ctx.now - s.aimSaid >= (moved ? (f !== s.aim?.f || took ? 0 : AIM_MS) : BEACON_MS);
        if (!due) return still(state);
        const seat = { ...s, aim: { y: y / 100, p: p / 100, f, x }, aimSaid: ctx.now, said: ctx.now };
        return { state: { ...state, seat }, send: [{ data: aimData(seat), to: s.pilot.id }] };
      }
      case 'swap': {
        if (!s || !flying(state)) return still(state);
        const other = s.role === 'pilot' ? s.gunner : s.pilot;
        const asked = state.swap && !state.swap.mine ? state.swap : null;
        // (no answer to give: an ask of my own, once)
        if (a0 === undefined || a0 === null) {
          if (state.swap?.mine) return still(state);
          if (asked) return answerSwap(state, true, ctx);
          return { state: { ...state, swap: { n: s.n, mine: true, at: ctx.now } }, send: [{ data: { t: 'swap', n: s.n }, to: other.id }], feed: [{ text: s.role === 'pilot' ? `You offered ${other.name} the controls` : `You asked ${other.name} for the controls`, tone: 'info' }] };
        }
        if (!asked) return still(state);
        return answerSwap(state, Boolean(a0), ctx);
      }
      case 'leave': {
        if (state.invite && !s) return { state: { ...state, invite: null }, send: [{ data: { t: 'no', n: state.invite.n }, to: state.invite.from.id }] };
        if (state.pending && !s) return { state: { ...state, pending: null }, send: [{ data: { t: 'bye', n: state.pending.n }, to: (state.pending.offered ? state.pending.gunner : state.pending.pilot).id }] };
        if (!s) return still(state);
        return end(state, s.role === 'pilot' ? `${s.gunner.name} is off your guns` : `You left ${s.pilot.name}’s guns`, ctx);
      }
      default:
        return still(state);
    }
  }

  if (event.type === 'msg') {
    const { msg, from } = event;
    switch (msg.t) {
      case 'offer':
      case 'ask': {
        // (to me, while I fly and sit nowhere: the latest kept, one at a time)
        // (nor an ask to ride in a ship of mine that has no gunner's seat: no, as to any ask I can't take)
        if (msg.to !== ctx.me.id || !flying(state) || s || state.pending || (msg.t === 'ask' && !hasGunSeat(state.kit.kind))) return { state, send: [{ data: { t: 'no', n: msg.n }, to: from.id }] };
        return { state: { ...state, invite: { n: msg.n, from: who(from), role: msg.t === 'offer' ? 'gunner' : 'pilot', k: msg.t === 'offer' ? msg.k : state.kit.kind, w: msg.w ?? null, at: ctx.now } } };
      }
      case 'yes': {
        const p = state.pending;
        // (my offer, taken by the one I offered it to)
        if (!p?.offered || p.n !== msg.n || p.gunner.id !== from.id || s || !flying(state)) return still(state);
        return seatAsPilot(state, msg.n, who(from), ctx, msg.w);
      }
      case 'no': {
        if (s && state.swap?.mine && msg.n === s.n && from.id === (s.role === 'pilot' ? s.gunner.id : s.pilot.id)) return { state: { ...state, swap: null }, feed: [{ text: `${from.name} would rather stay where they are`, tone: 'info' }] };
        const p = state.pending;
        if (p && p.n === msg.n && (p.offered ? p.gunner.id : p.pilot.id) === from.id) return { state: { ...state, pending: null }, feed: [{ text: `${from.name} said no`, tone: 'info' }] };
        if (state.invite && state.invite.n === msg.n && state.invite.from.id === from.id) return { state: { ...state, invite: null } };
        return still(state);
      }
      case 'seat': {
        const p = state.pending;
        // the seat I said yes to (or asked for), from its pilot, naming me: I’m aboard
        if (!s && p && !p.offered && p.n === msg.n && p.pilot.id === from.id && msg.g === ctx.me.id) {
          if (!flying(state)) return { state: { ...state, pending: null }, send: [{ data: { t: 'bye', n: msg.n }, to: from.id }] };
          return seatAsGunner(state, msg.n, who(from), msg.k, msg.j, ctx, msg.w);
        }
        if (s && s.role === 'gunner' && s.n === msg.n && s.pilot.id === from.id) {
          if (msg.g !== ctx.me.id) return end(state, `${s.pilot.name} took another gunner`, ctx, false);
          return { state: { ...state, seat: { ...s, kind: msg.k, jump: msg.j, pw: msg.w ?? null, heard: ctx.now } } };
        }
        // someone else’s seating: a label, nothing more
        if (from.id === ctx.me.id || msg.g === ctx.me.id) return still(state);
        return { state: { ...state, crews: { ...state.crews, [from.id]: { g: msg.g, at: ctx.now } } } };
      }
      case 'aim': {
        if (!s || s.role !== 'pilot' || s.n !== msg.n || s.gunner.id !== from.id) return still(state);
        return { state: { ...state, seat: { ...s, aim: { y: msg.y, p: msg.p, f: msg.f, x: msg.x ?? null, at: ctx.now }, gw: msg.w ?? null, heard: ctx.now } } };
      }
      case 'swap': {
        // (from the other of my seating, under it)
        if (!s || s.n !== msg.n || from.id !== (s.role === 'pilot' ? s.gunner.id : s.pilot.id)) return still(state);
        // my own ask, answered yes by my gunner: the pilot hands over
        if (state.swap?.mine && s.role === 'pilot') return handOver(state, ctx);
        if (state.swap?.mine) return still(state);
        return { state: { ...state, swap: { n: s.n, mine: false, at: ctx.now } } };
      }
      case 'hand': {
        // my pilot, handing me the controls I asked for or said yes to: I fly my own ship where theirs is, and seat them
        if (!s || s.role !== 'gunner' || s.n !== msg.n || s.pilot.id !== from.id || !state.swap?.mine || !flying(state)) return still(state);
        // (the one who flew it, at the gun now, as whoever they said they were)
        const r = seatAsPilot({ ...state, seat: null }, msg.m, s.pilot, ctx, s.pw);
        const now = r.state.seat;
        return { ...r, state: { ...r.state, result: { n: s.n, role: 'gunner', why: 'swap', at: ctx.now } }, feed: [{ text: `You’ve the controls: ${s.pilot.name} is on your guns as ${pairOfSeat(now.kind, now.pw, now.gw)?.gunner ?? 'the gunner'}`, tone: 'ally' }] };
      }
      case 'bye': {
        if (state.invite && state.invite.n === msg.n && state.invite.from.id === from.id) return { state: { ...state, invite: null } };
        const p = state.pending;
        if (p && p.n === msg.n && (p.offered ? p.gunner.id : p.pilot.id) === from.id) return { state: { ...state, pending: null } };
        if (!s || s.n !== msg.n) return still(state);
        if (from.id !== (s.role === 'pilot' ? s.gunner.id : s.pilot.id)) return still(state);
        return end(state, s.role === 'pilot' ? `${s.gunner.name} is off your guns` : `${s.pilot.name} let you off their guns: you’re back in your ship`, ctx, false);
      }
      default:
        return still(state);
    }
  }

  // the clock, a pilot gone, a hello read, my own place changed
  let next = state;
  if (next.invite && (ctx.now - next.invite.at > ANSWER_MS || (event.type === 'gone' && event.id === next.invite.from.id))) next = { ...next, invite: null };
  const p = next.pending;
  if (p && (ctx.now - p.at > ANSWER_MS || (event.type === 'gone' && event.id === (p.offered ? p.gunner.id : p.pilot.id)))) next = { ...next, pending: null };
  if (next.swap && ctx.now - next.swap.at > ANSWER_MS) next = { ...next, swap: null };
  if (Object.values(next.crews).some((c) => ctx.now - c.at > LABEL_MS) || (event.type === 'gone' && next.crews[event.id])) {
    next = { ...next, crews: Object.fromEntries(Object.entries(next.crews).filter(([id, c]) => ctx.now - c.at <= LABEL_MS && !(event.type === 'gone' && id === event.id))) };
  }
  if (!s) return next === state ? still(state) : { state: next };
  const otherId = s.role === 'pilot' ? s.gunner.id : s.pilot.id;
  const other = peerOf(ctx, otherId);
  if (event.type === 'gone' && event.id === otherId) return end(next, s.role === 'pilot' ? `${s.gunner.name} has gone: your guns are your own` : `${s.pilot.name} has gone: you’re back in your ship`, ctx, false);
  if (other && !isMateRow(other)) return end(next, null, ctx);
  if (ctx.now - s.heard > QUIET_MS) return end(next, s.role === 'pilot' ? `${s.gunner.name} has gone quiet: your guns are your own` : `${s.pilot.name} has gone quiet: you’re back in your ship`, ctx);
  if (event.type === 'tick' && ctx.now - s.said >= BEACON_MS) {
    if (s.role === 'pilot') {
      const seat = { ...s, said: ctx.now };
      return { state: { ...next, seat }, send: [beacon(seat)] };
    }
    const seat = { ...s, said: ctx.now, aimSaid: ctx.now };
    return { state: { ...next, seat }, send: [{ data: aimData(seat), to: s.pilot.id }] };
  }
  return next === state ? still(state) : { state: next };
}

// the mates you could crew with: flying where a seat can be had, nearest first where the scene can say
export function crewmates(state, ctx) {
  if (!flying(state)) return [];
  return ctx.peers
    .filter((p) => isMateRow(p) && isFlight(p.where))
    .map((p) => ({ id: p.id, name: p.name, d: ctx.near(p.id) ?? null }))
    .filter((p) => p.d === null || p.d <= BOARD_REACH)
    .sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
}

export function view(state, ctx) {
  const s = state.seat;
  const inv = state.invite;
  const labels = {};
  for (const [pilot, c] of Object.entries(state.crews)) {
    labels[pilot] = 'Pilot';
    labels[c.g] = 'Gunner';
  }
  if (s) {
    labels[s.pilot.id] = 'Pilot';
    labels[s.gunner.id] = 'Gunner';
  }
  let call = null;
  if (inv) {
    // (an offer: they fly it, you’d be at its gun; an ask: you fly it, they would)
    const mine = inv.k === state.kit?.kind ? ownWho(state.kit) : null;
    const pair = inv.role === 'gunner' ? pairOfSeat(inv.k, inv.w, ownWho(state.kit)) : pairOfSeat(inv.k, mine, inv.w);
    const text = inv.role === 'gunner' ? `${inv.from.name} offers you ${pair?.gunner ?? 'the gunner'}’s seat in ${pair?.ship ?? 'their ship'}` : `${inv.from.name} asks to ride with you as ${pair?.gunner ?? 'your gunner'}`;
    call = { key: `crew:${inv.n}`, text, acts: [{ label: inv.role === 'gunner' ? 'Take it' : 'Yes', name: 'answer', args: [true], primary: true }, { label: 'No', name: 'answer', args: [false] }] };
  }
  // an ask to change seats, from the other of my seating
  const sw = s && state.swap && !state.swap.mine ? state.swap : null;
  if (sw && !call) {
    const other = s.role === 'pilot' ? s.gunner : s.pilot;
    const text = s.role === 'pilot' ? `${other.name} asks to take the controls` : `${other.name} offers you the controls`;
    call = { key: `crew-swap:${sw.n}:${sw.at}`, text, acts: [{ label: s.role === 'pilot' ? 'Hand over' : 'Take them', name: 'swap', args: [true], primary: true }, { label: 'No', name: 'swap', args: [false] }] };
  }
  const pair = s ? pairOfSeat(s.kind, s.pw, s.gw) : null;
  const mates = ctx.peers.some(isMateRow);
  return {
    active: Boolean(inv || s || state.pending),
    chip: s ? (s.role === 'pilot' ? `Gunner: ${s.gunner.name}` : `On ${s.pilot.name}’s guns`) : null,
    call,
    labels,
    seat: s ? { role: s.role, n: s.n, pilot: s.pilot, gunner: s.gunner, kind: s.kind, jump: s.jump, pw: s.pw ?? null, gw: s.gw ?? null, aim: s.aim, pair, swap: state.swap ? (state.swap.mine ? 'asking' : 'asked') : null } : null,
    pending: state.pending ? { n: state.pending.n, with: state.pending.offered ? state.pending.gunner : state.pending.pilot, offered: Boolean(state.pending.offered) } : null,
    candidates: crewmates(state, ctx),
    result: state.result,
    need: !flying(state) ? 'Only while you fly a ship on the universe map' : !mates ? 'No ally or party mate of yours is online' : null,
  };
}
