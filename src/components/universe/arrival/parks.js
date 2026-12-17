// The arrival: where a new pilot's ship is parked on their first visit, and
// what the chase camera sees from there. Pure (no three.js, no React), so
// the start (arrival/start.js) and its tests run in Node.
//
// Since 2026-12-17 the arrival is the start (the stations manager's ruling,
// 7800787589 on #3001): one place and one framing for both, ship.js's
// homeStart. Home is the subject, a quarter of the frame's height, over the
// hull in the lower middle, Earth's disc beside it and clear of it; the Sun
// over the ship, out of shot (at the ecliptic's real tilt to the galactic
// plane, it lights them from above: the orchestrator's ruling, 16 Dec). We
// choose the ship's position and heading, leaving the bodies at their real
// bearings and angular sizes. Each share uses the part of the canvas left
// open by the HUD, including the controls on a tablet held upright. (Till
// then it framed Earth and the six stations from past the home system's edge.)
//
// ARRIVAL_VIEW: the variation in turn and distance between pilots (the
// start's), where Home's middle is in the open part, and the traffic
// crossing's depth, span and lift.
// ARRIVAL_FRAME = { w, h, rect }: a desktop at 1280 × 720 under the site's 76 px bar, for a park made
//   before the scene has measured its canvas, and universe-check's `arrival` pose (poses.js). Not a flying
//   desktop's under main's quiet HUD, whose bar is the flight's 56 px (menu.css's --nav-h): the first minute
//   makes the park again for that open part once the canvas is measured (firstMinute.js)
// View = { w, h, rect }: the canvas in CSS px and cover()'s open part, as scene.js's measure makes
//   state.rect. One with no rect, or under 2 px either way (not measured yet), is ARRIVAL_FRAME
// ARRIVAL_ID: the giant's place id, the core's w4 ('E:0,0:w4', lane 4a's arrival list)
// STATIONS: the six stations' ids, in the map's order
// arrivalPark({ turn = 0, near = 1, view = ARRIVAL_FRAME }) → { world, r, dist, sep, toWorld, ship }:
//   `world` Home's centre and `r` its radius, `dist` the ship's distance from it, `sep` its elevation
//   above the orbital plane and `toWorld` the unit direction to it (Earth's, till 2026-12-17).
// arrivalAt(rand = Math.random, view = ARRIVAL_FRAME) → { ...arrivalPark, giant: ARRIVAL_ID, turn, near }:
//   two draws of rand, the turn and then the nearness, carried so the same park can be made again for
//   another view (arrival/firstMinute.js: the canvas measured after the spawn)
// isMeasured(view) → boolean: a View the scene has measured; one that isn't parks as ARRIVAL_FRAME
// arrivalShot(park, view = ARRIVAL_FRAME) → { world, sun, giant, stations: [{ id, x, y, r }], open }:
//   where the chase camera at the ship sees Home (`world`), the Sun, the giant and each station (radius its reach), in
//   CSS px on the whole canvas (y down), and the open part they're read against
// arrivalLane(park, view = ARRIVAL_FRAME) → [p0, p1, p2] | null: the crossing's lane (traffic.js's
//   cross), for the view the park was made for: its middle on the line to Home, `lane.at` of the
//   way there and raised `lane.lift` of Home's radius as seen, so it passes in front of the home
//   system's upper half; its ends level across the camera's view, `lane.span` of the open part's
//   half-width either side of its middle, so the column comes from out of sight and goes out of it;
//   bowed BOW along the nose. Null when it comes within 2 of anything solid (Earth and the six
//   stations among them)

import { spaceId } from '../../../lib/space/address';
import { ARRIVAL_BASE, ARRIVAL_GIANT } from '../../expanse/shared/arrival';
import { CHASE, FOV, cover, project } from '../flight';
import { clearance } from '../lanes';
import { ORDER, POSITIONS, REACH, SUN } from '../layout';
import { byId } from '../universes';
import { HOME_START, STARTS, homeStart } from '../ship';

export const ARRIVAL_VIEW = Object.freeze({
  turn: HOME_START.turn, // (the start's spread: up to 0.25 rad further round Home, about five degrees round Earth, and its range in or out)
  home: Object.freeze({ x: 0.58, y: 0.4 }), // (where Home's middle is in the open part, across and down)
  near: Object.freeze([1 - HOME_START.range / STARTS[0].d, 1 + HOME_START.range / STARTS[0].d]),
  // The lane crosses Home. With Home to one side it needs more span
  // to leave the far edge of the view, and comes closer to keep its duration.
  // (its depth `at` of the way to Home: 0.057 of the way to Earth till 2026-12-17, a little deeper in front of the camera now, so it is long enough on a narrow view)
  lane: Object.freeze({ at: 0.105, span: 1.5, lift: 0.3, speed: 6.5 }),
});

export const ARRIVAL_FRAME = Object.freeze({ w: 1280, h: 720, rect: Object.freeze(cover({ w: 1280, h: 720, top: 76 })) });

export const ARRIVAL_ID = spaceId([0, 0, 0], { wonder: ARRIVAL_BASE });

export const STATIONS = Object.freeze(ORDER.filter((id) => byId(id).kind === 'core'));

const TAN = Math.tan((FOV * Math.PI) / 360);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const isMeasured = (v) => Boolean(v?.rect && v.w >= 2 && v.h >= 2 && v.rect.h > 0 && Number.isFinite(v.rect.h));
const viewOf = (view) => (isMeasured(view) ? view : ARRIVAL_FRAME);

export function arrivalPark({ turn = 0, near = 1, view = ARRIVAL_FRAME } = {}) {
  const v = viewOf(view);
  // The start's point (ship.js's homeStart): Home a quarter of the frame's height, Earth's disc clear beside it,
  // `turn` further round Earth and `near` of the start's distance from Home
  const world = [...POSITIONS[HOME_START.id]];
  const r = byId(HOME_START.id).size;
  const at = homeStart(turn, (near - 1) * STARTS[0].d);
  const width = v.rect.w / v.h;
  // The chase looks down from the ship's nose, the hull in the lower middle. The nose is pitched so Home's middle is
  // ARRIVAL_VIEW.home.y of the way down the open part, over the hull, and turned so it is ARRIVAL_VIEW.home.x of the
  // way across, Earth on its other side from the hull's line (homeStart turned it round Earth that way)
  const d = sub(world, [at.x, at.y, at.z]);
  const dist = len(d);
  const toWorld = d.map((c) => c / dist);
  const sep = Math.asin(-toWorld[1]);
  const over = (v.h / 2 - (v.rect.y + ARRIVAL_VIEW.home.y * v.rect.h)) / (v.h / 2);
  const pitch = CHASE.tilt - sep - Math.atan(over * TAN);
  const heading = at.heading + Math.atan((2 * ARRIVAL_VIEW.home.x - 1) * width * TAN);
  return { world, r, dist, sep, toWorld, ship: { x: at.x, y: at.y, z: at.z, heading, pitch } };
}

export function arrivalAt(rand = Math.random, view = ARRIVAL_FRAME) {
  const turn = rand() * ARRIVAL_VIEW.turn;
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
  const tilt = CHASE.tilt - park.ship.pitch;
  const pose = { target: [eye[0], eye[1] - Math.sin(tilt), eye[2] - Math.cos(tilt)], dist: 1, pitch: tilt };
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
    sun: disc(SUN.at, SUN.r),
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
  const tilt = CHASE.tilt - park.ship.pitch;
  const look = [nose[0] * Math.cos(tilt), -Math.sin(tilt), nose[2] * Math.cos(tilt)];
  const k = at * park.dist;
  const q = [eye[0] + park.toWorld[0] * k, eye[1] + park.toWorld[1] * k + lift * park.r * at, eye[2] + park.toWorld[2] * k];
  const half = span * (v.rect.w / v.h) * TAN * dot(sub(q, eye), look);
  const pts = [q.map((c, i) => c - right[i] * half), q.map((c, i) => c + nose[i] * BOW), q.map((c, i) => c + right[i] * half)];
  return clearance(pts) > 2 ? pts : null;
}
