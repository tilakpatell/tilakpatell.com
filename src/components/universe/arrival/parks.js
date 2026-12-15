// The arrival: where a new pilot's ship is parked on their first visit, and
// what the chase camera sees from there. Pure (no three.js, no React), so
// the start (arrival/start.js) and its tests run in Node.
//
// The composition: the home system low in the frame, its sun a good part of
// it and the six stations of the site's own pages whole across it on their
// ring; Tempest, the supergiant placed by hand in the core
// (expanse/gen/arrivalGiant.js), rising above and behind them, both on the
// nose's line. The ship is level and faces the sun and the stations, as
// ship.js's startAt faces them.
//
// Why in the Core: spec C parked a new visitor on the day side of a chosen
// world. The owner's later design (specs/2026-11-18-universe-neighbourhoods-
// design.md) starts every new pilot at the site's own pages, in the Core,
// with the worlds out in their neighbourhoods a jump away; so the arrival
// is the home system's.
//
// Why the park is made for the open part: the scene centres its view in
// the part of the canvas the bar, the panel, the phone's sheet and the
// thumbs' grid leave open (scene.js's measure, flight.js's cover: a lens
// shift), and that part is all the visitor sees. A park made for the bare
// canvas would put a phone's home system under its sheet. So every share
// here is of the open part: the sun's disc is `fill` of its height, its
// middle `low` of the way down it. An open part under `open` of the
// canvas's height parks as for that much, so no park leaves the home
// system's keep-out.
//
// Why the giant's place on screen isn't the park's to choose: it is 54,000
// away and the park about a thousand off the sun, so where the ship parks
// moves it by a degree at most. Its middle is 3.7° under the disc, and the
// chase camera looks CHASE.tilt (12°) down from a level ship, so it sits
// about 8° above the view's axis wherever the ship is. On a phone held
// upright the open part is half the canvas's height, about 9.4° either side
// of the axis, so the giant's middle is in its top sixth and its disc,
// bigger than half the open part, reaches up past the bar.
//
// Why the ship sits 14° to 17° above the sun's middle as it sees it: the
// camera looks 12° down, and the sun's middle is put `low` in the open part,
// a few degrees under the axis. So the ship's line to the sun is turned down
// from its line to the giant by `sep` (worked out for each screen), and then
// turned round the sun-to-giant line by up to `turn` and moved `near` nearer
// or further, so pilots arriving together seldom share a spot.
//
// ARRIVAL_VIEW = { fill, narrow, low, open, turn, near: [lo, hi], lane }: the sun's share of the open part's
//   height (less by its width over `narrow` of its height, where narrower), where its middle sits down it, the least share of the canvas's height a park is made for, the jitter
//   round the sun-to-giant line (radians) and of the distance; `lane` is the crossing's (traffic's column
//   in front of the home system: { at, span, lift, speed })
// ARRIVAL_FRAME = { w, h, rect }: a desktop at 1280 × 720 under the site's 76 px bar, for a park made
//   before the scene has measured its canvas, and universe-check's `arrival` pose (poses.js). Not a flying
//   desktop's under main's quiet HUD, whose bar is the flight's 56 px (menu.css's --nav-h): the first minute
//   makes the park again for that open part once the canvas is measured (firstMinute.js)
// View = { w, h, rect }: the canvas in CSS px and cover()'s open part, as scene.js's measure makes
//   state.rect. One with no rect, or under 2 px either way (not measured yet), is ARRIVAL_FRAME
// ARRIVAL_ID: the giant's place id, the core's w4 ('E:0,0:w4', lane 4a's arrival list)
// STATIONS: the six stations' ids, in the map's order
// arrivalPark({ turn = 0, near = 1, view = ARRIVAL_FRAME }) → { world, r, dist, sep, toWorld, ship }:
//   `world` the sun's middle and `r` its radius; `dist` the ship's distance from it; `sep` the radians
//   the ship's line to the sun is turned down from the sun's line to the giant; `toWorld` the unit from
//   the ship to the sun; `ship` = { x, y, z, heading }, level, facing it (spawn()'s start)
// arrivalAt(rand = Math.random, view = ARRIVAL_FRAME) → { ...arrivalPark, giant: ARRIVAL_ID, turn, near }:
//   two draws of rand, the turn and then the nearness, carried so the same park can be made again for
//   another view (arrival/firstMinute.js: the canvas measured after the spawn)
// isMeasured(view) → boolean: a View the scene has measured; one that isn't parks as ARRIVAL_FRAME
// arrivalShot(park, view = ARRIVAL_FRAME) → { world, giant, stations: [{ id, x, y, r }], open }:
//   where the chase camera at the ship sees the sun, the giant and each station (radius its reach), in
//   CSS px on the whole canvas (y down), and the open part they're read against
// arrivalLane(park, view = ARRIVAL_FRAME) → [p0, p1, p2] | null: the crossing's lane (traffic.js's
//   cross), for the view the park was made for: its middle on the line to the sun, `lane.at` of the
//   way there and raised `lane.lift` of the sun's radius as seen, so it passes in front of the home
//   system's upper half; its ends level across the camera's view, `lane.span` of the open part's
//   half-width either side of its middle, so the column comes from out of sight and goes out of it;
//   bowed BOW along the nose. Null when it comes within 2 of anything solid (the sun and the six
//   stations among them)

import { spaceId } from '../../../lib/space/address';
import { ARRIVAL_BASE, ARRIVAL_GIANT } from '../../expanse/shared/arrival';
import { CHASE, FOV, cover, project } from '../flight';
import { clearance } from '../lanes';
import { HOME_AT, ORDER, POSITIONS, REACH } from '../layout';
import { headingTo } from '../ship';
import { SUN_SCALE } from '../scale';
import { byId } from '../universes';

export const ARRIVAL_VIEW = Object.freeze({
  fill: 0.3, // (the sun's disc across 0.3 of the open part's height: about 1,350 off on a desktop, 2,230 on a phone held upright; 920 and 1,520 under the old sun)
  narrow: 0.9, // (an open part narrower than this across its height takes the sun smaller by as much)
  low: 0.66,
  open: 0.5, // (a phone held upright with its sheet up leaves 0.54)
  turn: 0.3491, // (20°)
  near: Object.freeze([0.92, 1.08]),
  // (at 0.12 of the way to the sun it crossed in 15 to 40 s at 6 × PACE, a freighter 7 px long on a desktop; at 0.2 a desktop's
  // took a minute. The sun grew by SUN_SCALE, 2026-12-09, and the park went back with it: the lane keeps the same way off the
  // ship, so the freighter is as big and as quick as it was, the home system further behind it)
  lane: Object.freeze({ at: 0.12 / SUN_SCALE, span: 1.1, lift: 0.5, speed: 6 }),
});

export const ARRIVAL_FRAME = Object.freeze({ w: 1280, h: 720, rect: Object.freeze(cover({ w: 1280, h: 720, top: 76 })) });

export const ARRIVAL_ID = spaceId([0, 0, 0], { wonder: ARRIVAL_BASE });

export const STATIONS = Object.freeze(ORDER.filter((id) => byId(id).kind === 'core'));

const TAN = Math.tan((FOV * Math.PI) / 360);
const UP = [0, 1, 0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => {
  const l = len(a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
// v turned `a` radians round the unit axis k (Rodrigues' formula)
const turnRound = (v, k, a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const kv = cross(k, v);
  const d = dot(k, v) * (1 - c);
  return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d];
};
export const isMeasured = (v) => Boolean(v?.rect && v.w >= 2 && v.h >= 2 && v.rect.h > 0 && Number.isFinite(v.rect.h));
const viewOf = (view) => (isMeasured(view) ? view : ARRIVAL_FRAME);

// (the sun to the giant, from the sun's middle: the giant is fixed, so this is too)
// The shot opens on home: what stands at the middle of the stations' ring. It was the home sun (radius 110, the ring's
// unit); it is Earth now, and the shot keeps the framing it was made with, the body at home's middle sized as before
// so the stations and the giant fall where they did. (The Sun is an orbit off: layout.js.)
const HOME_BODY = Object.freeze({ at: HOME_AT, r: 75 * SUN_SCALE });
const G = unit(sub(ARRIVAL_GIANT.at, HOME_BODY.at));
const SIDE = unit(cross(G, UP));

export function arrivalPark({ turn = 0, near = 1, view = ARRIVAL_FRAME } = {}) {
  const v = viewOf(view);
  // the open part's share of the canvas's height: centred on the camera's axis (cover's lens shift), it
  // spans k of the half-height either way
  const k = Math.min(1, Math.max(ARRIVAL_VIEW.open, v.rect.h / v.h));
  // (an open part narrower than `narrow` across its height, a phone held upright, takes the sun that much smaller,
  // so the ring of stations round it, 2.6 of its radius out since 2026-12-12, is whole across it)
  const fill = ARRIVAL_VIEW.fill * Math.min(1, v.rect.w / v.rect.h / ARRIVAL_VIEW.narrow);
  const dist = (near * HOME_BODY.r) / Math.sin(Math.atan(fill * k * TAN));
  // from the giant's height over the axis, which no park changes, down to where the sun's middle goes
  const sep = Math.asin(G[1]) + CHASE.tilt - Math.atan(k * (1 - 2 * ARRIVAL_VIEW.low) * TAN);
  const toWorld = turnRound(turnRound(G, SIDE, -sep), G, turn);
  const world = [...HOME_BODY.at];
  const ship = {
    x: world[0] - toWorld[0] * dist,
    y: world[1] - toWorld[1] * dist,
    z: world[2] - toWorld[2] * dist,
    heading: headingTo(toWorld[0], toWorld[2]),
  };
  return { world, r: HOME_BODY.r, dist, sep, toWorld, ship };
}

export function arrivalAt(rand = Math.random, view = ARRIVAL_FRAME) {
  const turn = (2 * rand() - 1) * ARRIVAL_VIEW.turn;
  const [lo, hi] = ARRIVAL_VIEW.near;
  const near = lo + (hi - lo) * rand();
  return { ...arrivalPark({ turn, near, view }), giant: ARRIVAL_ID, turn, near };
}

// The chase camera at the ship (its real place, CHASE.dist behind, is under two parts in a thousand of
// the park's distance), turned to the heading and looking CHASE.tilt down: flight.js's project, with
// the world turned by −heading round the ship so the camera looks down −z as project's poses do.
export function arrivalShot(park, view = ARRIVAL_FRAME) {
  const v = viewOf(view);
  const eye = [park.ship.x, park.ship.y, park.ship.z];
  const pose = { target: [eye[0], eye[1] - Math.sin(CHASE.tilt), eye[2] - Math.cos(CHASE.tilt)], dist: 1, pitch: CHASE.tilt };
  const c = Math.cos(-park.ship.heading);
  const s = Math.sin(-park.ship.heading);
  const shift = { sx: v.rect.sx, sy: v.rect.sy };
  const disc = (at, radius) => {
    const d = sub(at, eye);
    const [x, y] = project([eye[0] + d[0] * c + d[2] * s, eye[1] + d[1], eye[2] - d[0] * s + d[2] * c], pose, v, shift);
    return { x, y, r: ((v.h / 2) * Math.tan(Math.asin(Math.min(1, radius / len(d))))) / TAN };
  };
  return {
    world: disc(park.world, park.r),
    giant: disc(ARRIVAL_GIANT.at, ARRIVAL_GIANT.size),
    stations: STATIONS.map((id) => ({ id, ...disc(POSITIONS[id], REACH[id]) })),
    open: v.rect,
  };
}

// The crossing's middle, its depth z in front of the chase camera, and its ends where the open part's half-width
// times `span` is at that depth (project's nx is the canvas's half-width, so the open part's is rect.w / w of it)
const BOW = 10; // (how far its middle control point is pushed along the nose: it bows a little away)
export function arrivalLane(park, view = ARRIVAL_FRAME) {
  const v = viewOf(view);
  const { at, span, lift } = ARRIVAL_VIEW.lane;
  const eye = [park.ship.x, park.ship.y, park.ship.z];
  const h = park.ship.heading;
  const nose = [-Math.sin(h), 0, -Math.cos(h)];
  const right = [Math.cos(h), 0, -Math.sin(h)];
  const look = [nose[0] * Math.cos(CHASE.tilt), -Math.sin(CHASE.tilt), nose[2] * Math.cos(CHASE.tilt)];
  const k = at * park.dist;
  const q = [eye[0] + park.toWorld[0] * k, eye[1] + park.toWorld[1] * k + lift * park.r * at, eye[2] + park.toWorld[2] * k];
  const half = span * (v.rect.w / v.h) * TAN * dot(sub(q, eye), look);
  const pts = [q.map((c, i) => c - right[i] * half), q.map((c, i) => c + nose[i] * BOW), q.map((c, i) => c + right[i] * half)];
  return clearance(pts) > 2 ? pts : null;
}
