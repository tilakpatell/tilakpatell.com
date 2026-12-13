// The others riding the Road, to the room: where you are for them, and
// which of them to draw. Pure (./riders.js draws them, ./module.js sends the
// step each frame, pages/TheRoad.jsx holds the room: towns/useTravellers.js).
//
// The Road is one line, walked a stage at a time in the stage's own frame
// (./line.js: `local` metres along it, +z), so a stage is an area of the
// room: only those in the stage you're in are listed, each `local` metres
// along it. Everyone rides the same file of walkers, so a rider isn't sent
// where the company walks but SIDE metres off it, on the verge, and each is
// drawn in a lane of their own by their id, so two at the same mark don't
// stand in each other.
//
// Riding together: whoever is within NEAR of you along the road rides with
// you, and is named on the page; a hail (H) raises your staff to everyone
// in the stage, heard by those within HAIL.reach, and a deed done is cheered
// the same way. Both go out as the site's own emotes on the step
// (lib/emote.js: a wave, a cheer), so an older client passes them over.
//
//   ROOM: the room's options (the longest stage is 290 m, over the link's 200)
//   stepOf(here, speed, { emote, t }) → [h, flags] for the link's pose(h, flags);
//     `emote` { id, at } on the clock `t` (seconds), while it lasts
//   ridersOf(list, local, most, drawn) → the rows to draw: the nearest along
//     the road, `most` at most, each in its lane; `drawn` (the ids drawn last
//     time) are kept until another is nearer by more than KEEP
//   companyOf(list, local, near) → the names riding with you, the nearest first
//   companyLine(names) → the page's line for them, or ''
//   hailsOf(list, local, heard) → { said: the names hailing you now, heard }:
//     each hail said once (`heard`: id → when theirs began, kept by the caller)

import { emotePacket } from '../../../lib/emote';

export const ROOM = Object.freeze({ bound: 320 });
export const SIDE = 1.6; // metres off the road's middle: clear of the company's two files
export const LANE = 0.5; // and up to this much either way of it, by id
export const MOST = 6; // riders drawn at once: four draws each, inside the stage's budget
// m: one drawn is held this much nearer than they stand. Without it, two at the cut, MOST-th
// and next, traded places as you walked between them, each fading out and in again: a flicker
export const KEEP = 6;
export const NEAR = 14; // m along the road: near enough to be riding with you
// a hail: the wave, a staff held up `seconds` (the wire keeps a wave longer: lib/emote.js), heard `reach`
// metres along the road by anyone it reaches within `fresh` seconds of its start, and not raised again for `again`
export const HAIL = Object.freeze({ id: 'wave', seconds: 2.4, reach: 80, fresh: 2, again: 3 });
export const CHEER = Object.freeze({ id: 'cheer' }); // a deed done, for the others to see

// (a figure turned by `face` looks along (sin, cos): 0 is on down the road, π back up it)
export function stepOf(here, speed = 0, { emote = null, t = 0 } = {}) {
  const e = emotePacket(emote, t);
  return [{ x: SIDE, z: here.local, face: speed < 0 ? Math.PI : 0, speed: Math.abs(speed) }, { area: here.stage, ...(e ? { emote: e } : {}) }];
}

// an id as a number from −1 to 1, the same every visit
function lane(id) {
  let h = 0x811c9dc5;
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

export function ridersOf(list, local, most = MOST, drawn = null) {
  const off = (p) => Math.abs(p.z - local) - (drawn?.has(p.id) ? KEEP : 0);
  return [...list]
    .sort((a, b) => off(a) - off(b) || (a.id < b.id ? -1 : 1))
    .slice(0, most)
    .map((p) => ({ ...p, x: SIDE + lane(p.id) * LANE }));
}

export function companyOf(list, local, near = NEAR) {
  return list
    .filter((p) => !p.inside && Math.abs(p.z - local) <= near)
    .sort((a, b) => Math.abs(a.z - local) - Math.abs(b.z - local) || (a.id < b.id ? -1 : 1))
    .map((p) => p.name);
}

export function companyLine(names) {
  if (!names.length) return '';
  if (names.length === 1) return `Riding with ${names[0]}`;
  if (names.length === 2) return `Riding with ${names[0]} and ${names[1]}`;
  return `Riding with ${names[0]} and ${names.length - 1} others`;
}

// (a row's emote is { id, age } as it came in, at the row's `at`, ms: its start is the one less the other,
// the same for every packet of one hail, give or take the wire's tenth of a second)
export function hailsOf(list, local, heard) {
  const next = new Map();
  const said = [];
  for (const p of list) {
    const was = heard.get(p.id);
    if (p.emote?.id !== HAIL.id) {
      if (was != null) next.set(p.id, was);
      continue;
    }
    const start = p.at / 1000 - p.emote.age;
    const fresh = was == null || Math.abs(start - was) > 1;
    next.set(p.id, fresh ? start : was);
    if (fresh && p.emote.age <= HAIL.fresh && Math.abs(p.z - local) <= HAIL.reach) said.push(p.name);
  }
  return { said, heard: next };
}
