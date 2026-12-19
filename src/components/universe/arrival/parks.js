// The arrival: where a new pilot's ship is parked on their first visit, and
// what the chase camera sees from there. Pure (no three.js, no React), so
// the start (arrival/start.js) and its tests run in Node.
//
// Earth and the station ring sit left of the ship, the Sun over it, out of
// shot (at the ecliptic's real tilt to the galactic plane, it lights them from
// above: the orchestrator's ruling, 16 Dec). We choose the ship's position and heading, leaving the bodies at
// their real bearings and angular sizes. Tempest remains a charted place,
// outside this sightline. Each share uses the part of the canvas left
// open by the HUD, including the controls on a tablet held upright.
//
// ARRIVAL_VIEW: Earth's fill by height or width (whichever limits the ring),
// the least share of the height to frame for, the variation in heading and
// distance between pilots, and the traffic crossing's depth, span and lift.
// ARRIVAL_FRAME = { w, h, rect }: a desktop at 1280 × 720 under the site's 76 px bar, for a park made
//   before the scene has measured its canvas, and universe-check's `arrival` pose (poses.js). Not a flying
//   desktop's under main's quiet HUD, whose bar is the flight's 56 px (menu.css's --nav-h): the first minute
//   makes the park again for that open part once the canvas is measured (firstMinute.js)
// View = { w, h, rect }: the canvas in CSS px and cover()'s open part, as scene.js's measure makes
//   state.rect. One with no rect, or under 2 px either way (not measured yet), is ARRIVAL_FRAME
// ARRIVAL_ID: the giant's place id, the core's w4 ('E:0,0:w4', lane 4a's arrival list)
// STATIONS: the six stations' ids, in the map's order
// arrivalPark({ turn = 0, near = 1, view = ARRIVAL_FRAME }) → { world, r, dist, sep, toWorld, ship }:
//   `world` Earth's centre and `r` its radius, `dist` the ship's distance from Earth, `sep` its
//   elevation above the orbital plane and `toWorld` the unit direction to Earth.
// arrivalAt(rand = Math.random, view = ARRIVAL_FRAME) → { ...arrivalPark, giant: ARRIVAL_ID, turn, near }:
//   two draws of rand, the turn and then the nearness, carried so the same park can be made again for
//   another view (arrival/firstMinute.js: the canvas measured after the spawn)
// isMeasured(view) → boolean: a View the scene has measured; one that isn't parks as ARRIVAL_FRAME
// arrivalShot(park, view = ARRIVAL_FRAME) → { world, sun, giant, stations: [{ id, x, y, r }], open }:
//   where the chase camera at the ship sees Earth, the Sun, the giant and each station (radius its reach), in
//   CSS px on the whole canvas (y down), and the open part they're read against
// arrivalLane(park, view = ARRIVAL_FRAME) → [p0, p1, p2] | null: the crossing's lane (traffic.js's
//   cross), for the view the park was made for: its middle on the line to Earth, `lane.at` of the
//   way there and raised `lane.lift` of Earth's radius as seen, so it passes in front of the home
//   system's upper half; its ends level across the camera's view, `lane.span` of the open part's
//   half-width either side of its middle, so the column comes from out of sight and goes out of it;
//   bowed BOW along the nose. Null when it comes within 2 of anything solid (Earth and the six
//   stations among them)

import { spaceId } from '../../../lib/space/address';
import { ARRIVAL_BASE, ARRIVAL_GIANT } from '../../expanse/shared/arrival';
import { CHASE, FOV, cover, overviewPitch, overviewYaw, project } from '../flight';
import { clearance } from '../lanes';
import { EARTH, HOME_AT, ORDER, POSITIONS, REACH, SUN } from '../layout';
import { byId } from '../universes';

export const ARRIVAL_VIEW = Object.freeze({
  fill: 0.24,
  width: 0.145,
  open: 0.5,
  turn: 0.018, // about a degree either side of the overview
  near: Object.freeze([0.92, 1.08]),
  // The lane still crosses Earth. With Earth to one side it needs more span
  // to leave the far edge of the view, and comes closer to keep its duration.
  lane: Object.freeze({ at: 0.057, span: 1.5, lift: 0.5, speed: 6 }),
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
  const world = [...HOME_AT];
  const r = byId(EARTH).size;
  const height = Math.min(1, Math.max(ARRIVAL_VIEW.open, v.rect.h / v.h));
  const width = v.rect.w / v.h;
  const fill = Math.min(ARRIVAL_VIEW.fill * height, ARRIVAL_VIEW.width * Math.max(0.4, width));
  const dist = (near * r) / Math.sin(Math.atan(fill * TAN));

  // The chase looks down from the ship's nose. Lift the nose only where
  // that would put the horizon above the open frame. On a narrow screen
  // Earth also goes higher, away from the hull in the lower middle.
  const heading = -overviewYaw(v, v.rect) + turn;
  const pitch = Math.max(0, CHASE.tilt - overviewPitch(v, v.rect));
  const down = Math.max(0.32, Math.min(0.6, 0.36 * width));
  const sep = Math.max(0.015, CHASE.tilt - pitch + Math.atan((2 * down - 1) * height * TAN));
  const bearing = heading + Math.atan(0.38 * width * TAN);
  const toWorld = [-Math.sin(bearing) * Math.cos(sep), -Math.sin(sep), -Math.cos(bearing) * Math.cos(sep)];
  const ship = {
    x: world[0] - toWorld[0] * dist,
    y: world[1] - toWorld[1] * dist,
    z: world[2] - toWorld[2] * dist,
    heading,
    pitch,
  };
  return { world, r, dist, sep, toWorld, ship };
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
