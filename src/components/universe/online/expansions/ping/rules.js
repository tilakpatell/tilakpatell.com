// Pings: one of a few set calls to your allies and your party, with where you
// are. A mate somewhere else gets a notice with Go; everyone who draws you
// sees the call over you for a while. Pure: ../link.js carries it.
//
// The wire (scope `mates`: only an ally or a party mate is heard):
//   ping { k }     k: the call's index in PINGS
// Where the pinger is isn't said: it's read from their own hello (ctx.peers),
// which they signed and can't say for anyone else.
//
// You may ping once every PING_GAP; a pilot's newer ping takes the place of
// their last; each shows PING_MS. Only an index goes out, so there's nothing
// free-form to filter.
//
// State: { sentAt, mine: { k, at } | null, pings: [{ from, name, k, at, hush }] }.
// Acts: ping(k), dismiss(fromId) (its notice, not its label).

import { still } from '../define';
import { AWAY, isFlight, placeName } from '../../where';

// (only ever added to at the end: an older build reads an index by its own list)
export const PINGS = Object.freeze(['Look here', 'Meet here', 'Need a hand']);
export const PING_GAP = 5000;
export const PING_MS = 20000;
const KEEP = 8;

export const init = () => ({ sentAt: -Infinity, mine: null, pings: [] });

export function read(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return Number.isInteger(data.k) && data.k >= 0 && data.k < PINGS.length ? { k: data.k } : null;
}

const fresh = (p, now) => now - p.at < PING_MS;

export function step(state, event, ctx) {
  if (event.type === 'act') {
    const [a] = event.args;
    if (event.name === 'ping') {
      const mates = ctx.peers.some((p) => p.mate || p.ally);
      if (!read({ k: a }) || !mates || ctx.now - state.sentAt < PING_GAP) return still(state);
      return { state: { ...state, sentAt: ctx.now, mine: { k: a, at: ctx.now } }, send: [{ data: { k: a } }] };
    }
    if (event.name === 'dismiss') {
      if (!state.pings.some((p) => p.from === a && !p.hush)) return still(state);
      return { state: { ...state, pings: state.pings.map((p) => (p.from === a ? { ...p, hush: true } : p)) } };
    }
    return still(state);
  }
  if (event.type === 'msg') {
    const { msg, from } = event;
    const pings = [...state.pings.filter((p) => p.from !== from.id), { from: from.id, name: from.name, k: msg.k, at: ctx.now, hush: false }].slice(-KEEP);
    const at = from.where && from.where !== AWAY ? ` · ${placeName(from.where)}` : '';
    return { state: { ...state, pings }, feed: [{ text: `${from.name}: ${PINGS[msg.k].toLowerCase()}${at}`, tone: 'ally' }] };
  }
  if (event.type === 'gone') return state.pings.some((p) => p.from === event.id) ? { state: { ...state, pings: state.pings.filter((p) => p.from !== event.id) } } : still(state);
  if (event.type === 'tick') {
    const pings = state.pings.filter((p) => fresh(p, ctx.now));
    const mine = state.mine && fresh(state.mine, ctx.now) ? state.mine : null;
    if (pings.length !== state.pings.length || mine !== state.mine) return { state: { ...state, pings, mine } };
  }
  return still(state);
}

export function view(state, ctx) {
  const labels = {};
  for (const p of state.pings) labels[p.from] = PINGS[p.k];
  if (state.mine && ctx.me.id) labels[ctx.me.id] = PINGS[state.mine.k];
  // the newest call from a mate you could go to: one somewhere else, or (where
  // you both fly) anywhere, since Go is the flight to them
  let call = null;
  for (const p of state.pings) {
    const where = ctx.peers.find((r) => r.id === p.from)?.where ?? null;
    if (p.hush || !where || where === AWAY || (where === ctx.me.where && !isFlight(where))) continue;
    call = { key: `ping:${p.from}:${p.at}`, text: `${p.name}: ${PINGS[p.k].toLowerCase()} · ${placeName(where)}`, acts: [{ label: 'Go', go: where, goId: p.from, name: 'dismiss', args: [p.from], primary: true }, { label: 'Not now', name: 'dismiss', args: [p.from] }] };
  }
  const mates = ctx.peers.some((p) => p.mate || p.ally);
  return {
    active: state.pings.length > 0 || Boolean(state.mine),
    chip: null,
    call,
    labels,
    need: mates ? null : 'No ally or party mate of yours is online',
    wait: Math.max(0, state.sentAt + PING_GAP), // (the clock's time the next may go)
    mine: state.mine ? PINGS[state.mine.k] : null,
  };
}
