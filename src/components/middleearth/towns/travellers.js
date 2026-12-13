// Other travellers in a walkable town: everyone online (the site's own
// switch, ../../universe/online/useOnline.js) who's walking the same town
// shows in yours as a ghost from another world, and you in theirs. Nothing
// passes between you but where each of you is: no one bumps into anyone,
// the Nazgûl don't see them, and your story's your own.
//
// Each town is a room of its own on the public Nostr relays the universe
// uses (../../universe/online/nostr.js). A traveller says who they are now
// and then, and where they are a few times a second while walking (once a
// second standing still); anyone not heard from in a while is gone.
//
// createTravellers({ town, name, bound, motion, hidden, ally, quip }) → { status, list(),
// pose(h, { inside, ring, ride, area, emote, move }, { force }), near(id), rename(name), leave() };
// near(id) is how far off a traveller stands from where you last said you
// were, in metres, for a game played between you (the site's expansions, tag:
// universe/online/expansions/): Infinity for anyone not placed, indoors,
// hidden or in another area, and before you've said where you are.
// list() gives [{ id, name, x, z, face, moving, inside, ring, ride, area, emote,
// motion, at, ally, quip }] (and speed and y, with `motion`). `bound` is how far from the
// middle a town reaches, in metres; `force` sends a pose now (going indoors,
// say), whatever the pace. A world that draws you on the animation layer says
// what you're doing and how you move (lib/emote.js): `emote` its
// emotePacket ([id, seconds on]) and `move` { speed, side, turn } (metres and
// radians a second); the others' come back as `emote` ({ id, age }, its age
// when it came in: ghosts.js times it from there) and `motion`, null from
// anyone whose world doesn't say (or whose client is older).
// A world with areas of its own ground (rooms, zones, interiors, each with
// its own coordinates) says which one you're in with the pose's `area`, and
// list() gives only those in the same one (a world without areas: everyone).
// `hidden(id)` is true of anyone not to be shown (the site's roster has them
// blocked: a traveller's id is their id there too, nostr.js's visitKeys),
// and it's asked before anyone's given a place, so the blocked don't take
// any of a town's MAX (one blocked after they came gives theirs up as soon
// as they're next heard). `ally(id)` is true of an ally of yours (the
// roster's, allies.js: the same key here), and each of list()'s rows says
// so as `ally`, so a world can draw your allies apart from strangers and
// count them on its chip; nothing else about an ally differs. `quip(id)` is
// the quick-chat line over them now (the site's, client.quip: one of its set
// lines, said to the whole site's room, or null once it's old), asked as
// `ally` is and carried as `quip`, for a world to show over their head;
// nothing of it goes through the town's own room.

import { createLimiter } from '../../universe/online/protocol';
import { cleanName } from '../../universe/online/names';
import { motionPacket, readEmoteWire, readMotion } from '../../../lib/emote';

export const APP_ID = 'tilakpatel-portfolio-towns';
const ROOM = (town) => `${town}-v1`;
const MOVING_MS = 200; // a pose this often while walking
const STILL_MS = 1000; // and this often standing still
const HELLO_MS = 8000; // who you are, again
export const QUIET_MS = 12000; // nothing heard this long: gone
export const MAX = 24; // travellers kept, at most
const RATES = { p: [8, 12], hi: [0.5, 3] };
const LATEST = new Set(['p']);
const CHEAP = new Set(['p']);
const loadRoom = () => import('../../universe/online/nostr').then((m) => m.joinAsVisitor);

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
const r2 = (v) => Math.round(v * 100) / 100;
const lineOf = (v) => (typeof v === 'string' && v ? v : null); // (a quick-chat line, or none)

// [x, z, face, moving, flags], and back (flags: 1 indoors, 2 wearing the Ring,
// 4 riding something: a world's own vehicle, drawn instead of the walker).
// A world whose people run and jump (the Avengers compound) adds how fast
// and how high, [… speed, y], with `motion`; a town that doesn't never sees
// them. An area (a short id: letters, digits and dashes) comes after those
// (naught for a world without motion). Last of all, from a world that
// says them, { e: emote, m: motion }: an object, which an older reader
// passes over (it's never a string where the area goes, nor at 5 or 6
// unless the speed's there too).
const AREA = /^[a-z0-9-]{1,24}$/i;
const extraOf = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const HERO = /^[a-z]{1,12}$/;
export const writeStep = (h, { inside = false, ring = false, ride = false, motion = false, area = null, emote = null, move = null, hero = null } = {}) => {
  const step = [r2(h.x), r2(h.z), r2(h.face), (h.speed ?? 0) > 0.4 ? 1 : 0, (inside ? 1 : 0) | (ring ? 2 : 0) | (ride ? 4 : 0)];
  if (motion) step.push(Math.round((h.speed ?? 0) * 10) / 10, r2(h.y ?? 0));
  else if (area) step.push(0, 0);
  if (area) step.push(area);
  // (what goes out checked as what comes in is)
  const e = readEmoteWire(emote);
  const m = motionPacket(move);
  // (and who they fly as, a world with heroes: a short id, `h`)
  const hh = typeof hero === 'string' && HERO.test(hero) ? hero : null;
  if (e || m || hh) step.push({ ...(e ? { e: [e.id, e.age] } : {}), ...(m ? { m } : {}), ...(hh ? { h: hh } : {}) });
  return step;
};
export function readStep(data, bound = 200) {
  if (!Array.isArray(data) || data.length < 3) return null;
  const x = num(data[0], -bound, bound);
  const z = num(data[1], -bound, bound);
  const face = num(data[2], -10, 10);
  if (x == null || z == null || face == null) return null;
  const flags = Number.isInteger(data[4]) ? data[4] : 0;
  const step = { x, z, face, moving: data[3] === 1, inside: Boolean(flags & 1), ring: Boolean(flags & 2), ride: Boolean(flags & 4) };
  if (data.length >= 7) {
    // (Spider-Man swings at up to 40 m/s, and as high as the roofs and more)
    step.speed = num(data[5], 0, 45) ?? 0;
    step.y = num(data[6], 0, 80) ?? 0;
  }
  if (typeof data[7] === 'string' && AREA.test(data[7])) step.area = data[7];
  const more = extraOf(data[data.length - 1]);
  if (more && data.length > 5) {
    const e = readEmoteWire(more.e);
    const m = readMotion(more.m);
    if (e) step.emote = e;
    if (m) step.motion = m;
    if (typeof more.h === 'string' && HERO.test(more.h)) step.hero = more.h;
  }
  return step;
}

export function createTravellers({ town, name, load = loadRoom, now = () => Date.now(), bound = 200, motion = false, hidden = () => false, ally = () => false, quip = () => null }) {
  const peers = new Map();
  const limits = new Map();
  let me = { name: cleanName(name) ?? 'Traveller' };
  let room = null;
  let acts = {};
  let left = false;
  let status = 'connecting';
  let lastStep = -Infinity;
  let lastHello = -Infinity;
  let lastSent = null; // the step last sent, but for an emote's age (it grows)
  let lastEmote = null; // and its emote: { id, start }
  let area = null; // the area you're in (a world with them)
  let mine = null; // where you last said you were: { x, z, y, inside }
  let timer = 0;
  const allow = (id, kind) => {
    if (!limits.has(id)) limits.set(id, createLimiter(RATES));
    return limits.get(id).allow(kind, now());
  };
  const sweep = () => {
    const t = now();
    for (const [id, p] of peers) if (t - p.at > QUIET_MS) peers.delete(id);
  };
  const hello = () => {
    lastHello = now();
    acts.hi?.send(me.name);
  };

  load()
    .then((joinRoom) => {
      if (left) return;
      room = joinRoom({ appId: APP_ID, latest: LATEST, cheap: CHEAP }, ROOM(town));
      acts = { hi: room.makeAction('hi'), p: room.makeAction('p') };
      // (someone not to be shown takes no place)
      const unseen = (id) => {
        if (!hidden(id)) return false;
        peers.delete(id);
        return true;
      };
      acts.hi.onMessage = (data, { peerId }) => {
        if (unseen(peerId) || !allow(peerId, 'hi')) return;
        const p = peers.get(peerId);
        const n = cleanName(typeof data === 'string' ? data : '') ?? 'Traveller';
        if (p) {
          p.name = n;
          p.at = now();
        } else if (peers.size < MAX) peers.set(peerId, { id: peerId, name: n, x: 0, z: 0, face: 0, moving: false, inside: true, ring: false, at: now(), placed: false });
        // someone new: say who you are straight back, so they needn't wait
        if (!p && now() - lastHello > 1000) hello();
      };
      acts.p.onMessage = (data, { peerId }) => {
        if (unseen(peerId) || !allow(peerId, 'p')) return;
        const step = readStep(data, bound);
        if (!step) return;
        let p = peers.get(peerId);
        if (!p) {
          if (peers.size >= MAX) return;
          p = { id: peerId, name: 'Traveller', at: 0 };
          peers.set(peerId, p);
        }
        Object.assign(p, { area: null, emote: null, motion: null }, step, { at: now(), placed: true });
      };
      room.onPeerLeave = (id) => peers.delete(id);
      room.onStatus = (s) => {
        if (left || status === s) return;
        status = s;
        if (s !== 'online') return;
        lastStep = -Infinity;
        hello();
        timer ||= setInterval(() => {
          sweep();
          if (status === 'online' && now() - lastHello >= HELLO_MS) hello();
        }, 1000);
      };
      room.ready.then(() => room.onStatus('online'), () => {
        if (!left) status = 'failed';
      });
    })
    .catch(() => {
      if (!left) status = 'failed';
    });

  return {
    get status() {
      return status;
    },
    // the travellers here now, walking the town (not indoors), each saying
    // whether they're an ally of yours and what they've just said (asked
    // now: an alliance made while you're both here shows at once, and a
    // line goes when it's old)
    list() {
      sweep();
      const out = [];
      for (const p of peers.values()) {
        if (!p.placed || (p.area ?? null) !== area || hidden(p.id)) continue;
        p.ally = Boolean(ally(p.id));
        p.quip = lineOf(quip(p.id));
        out.push(p);
      }
      return out;
    },
    // where you are: sent often while you walk, now and then when you don't
    pose(h, flags = {}, { force = false } = {}) {
      // (an area's yours at once, for who's listed; and goes out at once)
      const moved = (flags.area ?? null) !== area;
      area = flags.area ?? null;
      mine = { x: h.x, z: h.z, y: motion ? (h.y ?? 0) : 0, inside: Boolean(flags.inside) };
      if (status !== 'online' || !acts.p) return;
      const t = now();
      // World loops call pose every frame. Keep near() current above, but only
      // build the wire step once the shortest send interval has elapsed.
      if (!force && !moved && t - lastStep < MOVING_MS) return;
      const step = writeStep(h, { ...flags, motion });
      // (an emote going on isn't a change, its age growing; a new one is)
      const more = extraOf(step[step.length - 1]);
      const e = more?.e ? { id: more.e[0], start: t / 1000 - more.e[1] } : null;
      const key = JSON.stringify(more?.e ? [...step.slice(0, -1), { ...more, e: e.id }] : step);
      const same = e ? lastEmote?.id === e.id && Math.abs(lastEmote.start - e.start) < 0.5 : !lastEmote;
      const changed = key !== lastSent || !same;
      if (!force && !moved && !changed && t - lastStep < STILL_MS) return;
      lastStep = t;
      lastSent = key;
      lastEmote = e;
      acts.p.send(step);
    },
    near(id) {
      const p = peers.get(id);
      if (!mine || mine.inside || !p || !p.placed || p.inside || (p.area ?? null) !== area || hidden(id)) return Infinity;
      return Math.hypot(p.x - mine.x, p.z - mine.z, (p.y ?? 0) - mine.y);
    },
    rename(n) {
      me = { name: cleanName(n) ?? me.name };
      if (status === 'online') hello();
    },
    leave() {
      if (left) return;
      left = true;
      status = 'left';
      clearInterval(timer);
      room?.leave();
      peers.clear();
    },
  };
}
