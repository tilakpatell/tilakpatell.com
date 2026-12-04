// An expansion: one thing to do together, whole in one object, so the link
// (./link.js) can carry any of them and the GUI can show any of them without
// knowing which. A pack's folder holds its rules (rules.js, pure and tested),
// this manifest (index.js) and its panel; ./registry.js lists them.
//
// defineExpansion({
//   id        two to eight lower-case letters: its action on the room is `x-<id>`
//   name      what the Play tab calls it
//   blurb     one sentence under that
//   scope     whose words it hears: 'party' (a mate of your party who's here),
//             'mates' (those and your allies), 'place' (anyone whose hello
//             names where you are) or 'room' (anyone online)
//   rate      [a second, at most at once]: what one pilot may send of it
//   actions   the names act() takes
//   init()    → its state
//   read(data) → a message from the wire, checked and clamped, or null
//   step(state, event, ctx) → { state, send, feed }: the next state (the same
//             object: nothing changed), what to say ([{ data, to }], `to` for
//             one pilot) and lines for the feed ([{ text, tone }])
//   view(state, ctx) → { active, chip, call, labels, … }: what the GUI may
//             show (below), and whatever its own panel reads
//   panel     () → import('./Panel.jsx'), loaded with the Play tab
// }) → the same, checked and frozen
//
// An event is { type: 'act', name, args } (you pressed something), { type:
// 'msg', msg, from } (a pilot's word, already let in: `from` is a row of
// ctx.peers), { type: 'tick' } (a second on, or a poke), { type: 'peer', id }
// (a hello read: they came, moved or changed party), { type: 'gone', id },
// or { type: 'self' } (your own place or party changed).
//
// ctx: { now, me: { id, name, where }, peers: [{ id, name, where, mate, ally }]
// (everyone here with a name, not blocked), party (partyLink.js's snapshot's,
// or null), rand(), near(id) (metres to them in the world you're both
// walking: Infinity out of reach, null where no world says), sensed (whether
// a world says) }.
//
// A view's shared parts: `active` (something's going on), `chip` (a few words
// for the players chip, or null), `call` (a notice top centre, or null: { key,
// text, acts: [{ label, primary, name, args, go, goId, open }] }, where `name`
// with `args` is an act() of this pack's, `go` a place to go to (after `goId`
// where you fly) and `open` the Play tab), `labels` ({ [pilot id]: a line over
// them wherever they're drawn }).

export const SCOPES = Object.freeze(['party', 'mates', 'place', 'room']);
const ID = /^[a-z]{2,8}$/;
const FNS = ['init', 'read', 'step', 'view', 'panel'];
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const count = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function defineExpansion(spec) {
  const fail = (why) => {
    throw new Error(`expansion ${spec?.id ?? '?'}: ${why}`);
  };
  if (!spec || typeof spec !== 'object') fail('not an object');
  if (!ID.test(spec.id ?? '')) fail('an id is two to eight lower-case letters');
  if (!text(spec.name) || !text(spec.blurb)) fail('a name and a blurb');
  if (!SCOPES.includes(spec.scope)) fail(`a scope is one of ${SCOPES.join(', ')}`);
  if (!Array.isArray(spec.rate) || spec.rate.length !== 2 || !spec.rate.every(count) || spec.rate[1] < 1) fail('a rate is [a second, at most at once]');
  if (!Array.isArray(spec.actions) || !spec.actions.length || !spec.actions.every(text)) fail('its actions, by name');
  for (const fn of FNS) if (typeof spec[fn] !== 'function') fail(`${fn}() is missing`);
  return Object.freeze({ ...spec, rate: Object.freeze([...spec.rate]), actions: Object.freeze([...spec.actions]) });
}

// what a step answers when nothing changed
export const still = (state) => ({ state });
