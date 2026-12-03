// Tag, in any world you walk with someone else in it: one of you is it, and
// gets close to someone to pass it on. Pure: ../link.js carries it, and the
// world says how far off the others stand (ctx.near: the world's own room of
// travellers, through the link's sensor).
//
// The wire (scope `place`: only someone whose hello names where you are is heard):
//   it  { n }        "I'm it", in game step n: said to start (n 1), to take it
//                    when tagged (n one past the tag's), and again every
//                    BEACON_MS as long as you are
//   tag { n, to }    from whoever is it: "I've caught `to`"
//   end { n }        from whoever is it: the game's over
//
// Being it is yours to admit, never anyone's to pin on you: a tag for you
// counts only from the pilot you hold as it, in the step you hold, not just
// after you tagged them (SAFE_MS: no tag-backs), and only if they're within
// ADMIT metres by your own world's measure (or no world can say). Then you
// say `it`, one step on. And it can't be taken: someone else's `it` is
// believed only if whoever was it had just tagged them (CLAIM_MS), or the one
// you held as it has gone quiet (LAPSE_MS: you missed the tag, as a relay
// drops things), or it's the very start and two began at once (the lower id
// keeps it). The two words come from two pilots, so they can cross on the way:
// an `it` that comes before its tag is kept (`claim`) and believed when the
// tag follows. So a stranger's client can start a game, as anyone can, and can
// refuse to be caught, but can't make anyone it nor take it from them.
//
// The game ends for you when whoever is it says so, leaves the place or goes
// offline, or isn't heard for QUIET_MS; and when you leave the place yourself.
//
// State: { game: { n, it, name, where, heard, beacon, tagAt, pending: { to, at }
// | null, claim: { id, name, n, at } | null, safe: { id, until } | null } | null }.
// Acts: start(), stop() (yours while you're it).

import { still } from '../define';

export const REACH = 2.5; // metres: this close and you've caught them
export const ADMIT = 4; // and this close by their measure, for them to agree (each sees the other a moment late)
export const TAG_GAP = 1000;
export const SAFE_MS = 3000;
export const CLAIM_MS = 3000;
export const LAPSE_MS = 7000;
export const BEACON_MS = 5000;
export const QUIET_MS = 15000;
const STEP_MAX = 1e6;
const PILOT = /^[a-z0-9]{1,64}$/i;

export const init = () => ({ game: null });

export function read(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const n = Number.isInteger(data.n) && data.n >= 1 && data.n <= STEP_MAX ? data.n : null;
  if (!n) return null;
  if (data.t === 'it' || data.t === 'end') return { t: data.t, n };
  if (data.t === 'tag') return typeof data.to === 'string' && PILOT.test(data.to) ? { t: 'tag', n, to: data.to } : null;
  return null;
}

const others = (ctx) => (ctx.me.where ? ctx.peers.filter((p) => p.where === ctx.me.where) : []);
const over = (why) => ({ state: { game: null }, feed: [{ text: why ? `Tag’s over: ${why}` : 'Tag’s over', tone: 'info' }] });
const mine = (ctx, n, from = null) => ({ n, it: ctx.me.id, name: ctx.me.name, where: ctx.me.where, heard: ctx.now, beacon: ctx.now, tagAt: ctx.now, pending: null, claim: null, safe: from ? { id: from, until: ctx.now + SAFE_MS } : null });
const theirs = (ctx, n, from, was = null) => ({ n, it: from.id, name: from.name, where: ctx.me.where, heard: ctx.now, beacon: -Infinity, tagAt: -Infinity, pending: null, claim: null, safe: was ? { id: was, until: ctx.now + SAFE_MS } : null });
const said = (name) => [{ text: `${name} is it`, tone: 'info' }];

export function step(state, event, ctx) {
  const { game } = state;
  const me = ctx.me.id;
  if (event.type === 'act') {
    if (event.name === 'start') {
      if (game || !ctx.sensed || !others(ctx).length) return still(state);
      return { state: { game: mine(ctx, 1) }, send: [{ data: { t: 'it', n: 1 } }], feed: [{ text: 'You’re it', tone: 'ally' }] };
    }
    if (event.name === 'stop') {
      if (!game || game.it !== me) return still(state);
      return { ...over(), send: [{ data: { t: 'end', n: game.n } }] };
    }
    return still(state);
  }
  if (event.type === 'msg') {
    const { msg, from } = event;
    if (msg.t === 'it') {
      if (!game) return { state: { game: theirs(ctx, msg.n, from) }, feed: said(from.name) };
      // (still it: heard, and at whatever step they hold)
      if (from.id === game.it) return { state: { game: { ...game, heard: ctx.now, n: Math.max(game.n, msg.n) } } };
      const tagged = game.pending?.to === from.id && ctx.now - game.pending.at <= CLAIM_MS && msg.n > game.n;
      const lapsed = game.it !== me && ctx.now - game.heard > LAPSE_MS && msg.n > game.n;
      const both = game.n === 1 && msg.n === 1 && from.id < game.it; // (two started at once: one game, the lower id's)
      if (tagged || lapsed || both) return { state: { game: theirs(ctx, msg.n, from, game.it) }, feed: said(from.name) };
      // (not believed yet: kept a moment, in case the tag that makes it true is still on its way)
      return msg.n > game.n ? { state: { game: { ...game, claim: { id: from.id, name: from.name, n: msg.n, at: ctx.now } } } } : still(state);
    }
    if (!game || from.id !== game.it || msg.n !== game.n) return still(state);
    if (msg.t === 'end') return over();
    // a tag: yours to admit, or someone else's to be seen (their `it` is believed after it)
    if (msg.to !== me) {
      const claim = game.claim?.id === msg.to && ctx.now - game.claim.at <= CLAIM_MS ? game.claim : null;
      if (claim) return { state: { game: theirs(ctx, claim.n, claim, game.it) }, feed: said(claim.name) };
      return { state: { game: { ...game, pending: { to: msg.to, at: ctx.now } } } };
    }
    if (game.safe?.id === from.id && ctx.now < game.safe.until) return still(state);
    const d = ctx.near(from.id);
    if (d !== null && d > ADMIT) return still(state);
    return { state: { game: mine(ctx, game.n + 1, from.id) }, send: [{ data: { t: 'it', n: game.n + 1 } }], feed: [{ text: 'You’re it', tone: 'ally' }] };
  }
  if (!game) return still(state);
  // gone from where it's played: out of it (the others see whoever was it leave, by their hello)
  if (ctx.me.where !== game.where) return { state: { game: null } };
  if (game.it !== me) {
    const it = ctx.peers.find((p) => p.id === game.it);
    if ((event.type === 'gone' && event.id === game.it) || !it || it.where !== game.where) return over(`${game.name} left`);
    return event.type === 'tick' && ctx.now - game.heard > QUIET_MS ? over() : still(state);
  }
  if (event.type !== 'tick') return still(state);
  // you're it: still someone to chase, the beacon, and anyone within reach
  const here = others(ctx);
  if (!here.length) return over('no one else is here');
  let next = game;
  const send = [];
  if (ctx.now - next.beacon >= BEACON_MS) {
    send.push({ data: { t: 'it', n: next.n } });
    next = { ...next, beacon: ctx.now };
  }
  if (ctx.now - next.tagAt >= TAG_GAP) {
    let caught = null;
    for (const p of here) {
      if (next.safe?.id === p.id && ctx.now < next.safe.until) continue;
      const d = ctx.near(p.id);
      if (d !== null && d <= REACH && (!caught || d < caught.d)) caught = { id: p.id, d };
    }
    if (caught) {
      send.push({ data: { t: 'tag', n: next.n, to: caught.id } });
      next = { ...next, tagAt: ctx.now, pending: { to: caught.id, at: ctx.now } };
    }
  }
  return next === game ? still(state) : { state: { game: next }, send };
}

export function view(state, ctx) {
  const { game } = state;
  const you = Boolean(game) && game.it === ctx.me.id;
  const need = !ctx.sensed ? 'Only in a world you’re walking' : !others(ctx).length ? 'No one else is here' : null;
  return {
    active: Boolean(game),
    chip: game ? (you ? 'You’re it' : `${game.name} is it`) : null,
    call: null,
    labels: game ? { [game.it]: 'It' } : null,
    need,
    game: game && { you, name: game.name },
  };
}
