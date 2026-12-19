// Traffic: everyone else out here. Which traffic depends on who you fly
// with (the crew's side, sides.js; Albuquerque's for Walt and Jesse's RV:
// DEA SUVs, the cartel's lowriders, Pollos trucks, Madrigal freighters and
// the pest van, fleetBreakingbad.js): Star Wars for Luke's X-wing and Han's Falcon (ordinary freighters,
// Rebel transports and Corellian corvettes going about their business, TIE
// fighters in twos and threes, interceptors, X-wings in formation, an
// Imperial shuttle, Boba Fett's Slave I, and now and then a Star Destroyer
// high over the whole map), Rick and Morty for the cruiser (families in
// their saucers, junk haulers, Gear People in their gear, Galactic
// Federation patrols and a Federation cruiser, Gromflomite bugs, Mr.
// Meeseeks floating by, Birdperson); with no ship picked, a quieter mix of
// every side's.
// fleetStarwars.js and fleetRickmorty.js build the ordinary ships.
// trafficModels.js builds most of them; the X-wings, Slave I, the TIE
// interceptors, the Star Destroyers and the corvettes are models
// (glbFleet.js), loaded the first time they're wanted.
//
// Everyday traffic keeps to where you are: round the place you're at and
// leaving it (lanes.js), well above or below the disc, so it never meets a
// planet or you; and the ordinary ships come in to land there and launch
// from it (laneDock: in from the open, down on to the body high on one
// side, shrinking into it as they land, and the other way out), where it's
// somewhere to land; in the home system, at the station you're by. Out in deep space between places it crosses the space
// round you. With no ship picked it's the home system's.
// In generated systems passing traffic takes a local shipping route or crosses
// open space ahead. Among the hand-made places it still flies the close passes
// the crew comments on; a wing of fighters rolls apart after passing you. A
// shot that hits one ends it, with a pop. The director (director.js) can
// also send a convoy past you (a column of freighters under escort) or
// a distress call from a civilian already in flight, with pirates on its tail.
// While hunters are on you (`fight`), nearby civilian ships speed up and weave.
//
// The ordinary ships also run from a pilot they fear (`feared`: standing.js,
// you've shot too many of them), fight or no; and a patrol of the law going
// past a pilot the law wants (`wanted`) reports them: a `spotted` event, once
// a group, for the scene to send the law after you.
//
// createTraffic(parent, { small, engines, wells }) → { setCrew(id), update(dt, t, ship, { fight, feared, wanted, here, solids }) → events,
//   hit(from, to) → hit or null ({ kind, at, size, glance?, civil, outlaw, on?, normal? }: with `hulls`, `at` is
//   where a big ship's plating was met, `on` the ship's drawn group and `normal` the way the plating faces),
//   near(p, r) → ships, bodies(p, r) → shipHits.js's bodies (the small
//   ships), solids(p, r) → ship.js's solids (the big ones), shapes(p, r, out) → those as their hulls (keepOut.js's), convoy(ship, side, { ports, solids }) → boolean,
//   convoyAt() → [x, y, z] | null, distress(ship, side, { passingOnly, solids }) → the civilian (an Object3D) or null,
//   pulled(path, speed, side) → its group's id or false (one dragged in by a black hole's tide, or a rift), clear(), dispose(),
//   chart → [{ id, kind, x, y, z }] (each group by its lead, for the nav map),
//   cross(pts, { kinds, speed, event }) → group id | null (a column on the lane it's given: the arrival's),
//   progress(id) → 0 to 1 | null (how far a group is: its run in, its lane and its run out), end(id) → boolean }
// A convoy out in the generated universe flies between two of a system's
// ports (events/life.js's, each { at, reach }) on lanes.js's portLane, from
// the point of it nearest you; with no two whose lane comes near you, past
// you as among the hand-made places (convoyLane, then laneNear), clear of
// `solids` (the map's, unless it's given the frame's), its runs in and out
// too, and wide enough for the escorts at its sides. It always has room,
// whatever else is flying. convoyAt is where the newest one still flying is.
// Out among the generated systems the scene hands update the traffic of the
// system round you (`here`: events/life.js's trafficHere, the scene's
// events.life(); null among the hand-made places, where all of the above
// holds as it always has) and the frame's `solids`. Then the new groups are
// the system's side's (`here.side`: the nearer system's between two, whoever
// you fly with), their models asked for once a side; they come as often as
// the system is busy (`here.gap`); LIFE.portShare of them fly between two of
// its ports (`here.ports`, on portLane), fading in where you see the lane and
// out beside the far port, never more than `here.cap` of them at once, and
// the rest cross the space round you, clear of `solids`; and a patrol reports
// a wanted pilot to the law in force there (`here.law`), to nobody where
// there's none. Groups already flying finish their journeys across changes of system.
// Points are in `parent`'s space (the map's). `engines` (engines.js), when
// given, lights each ship's engines, brighter as it runs from a fight.
// `wells` (wellFall.js's pullFrom, the black holes' pulls), when given, carries a
// group near one off its way and in, as it does the hunters: past the point of no
// return it falls, its ships drawn in round where it falls, out along their noses
// and fading (fallShape), and at the horizon it's gone.
//
// The everyday traffic is a population, after GTA V's (lib/ai/population.js;
// the research: docs/research/2026-12-05-ambient-population-and-spawning.md).
// Given the frame's `camera` (and `px`, the view's height in pixels), nothing
// everyday comes into being or goes where you can see it: a group whose way
// in starts in sight starts further back along it, out of sight, where
// there's room (else fades in), and one at the end of its way still in sight
// flies on until it isn't (a while at most, then shrinks away). What happens
// out here is a shock (`shock(kind, at, size)`: shots, a blast, the wreck it
// leaves), felt round it for a while: each everyday group has a temperament
// (nerve, curiosity, skill: seeded by its number), and its civilians run from
// a shock past what their nerve takes, veering away from it (off their way,
// never into anything solid, and back on once it's over), or slow to look at
// a wreck if they're curious; while it lasts, no new civilian comes near it.
// A ship shot down is a blast by itself; the scene adds every other (its
// burn) and your shots. A convoy, one in distress, one you see to, one in a
// black hole's tide and the arrival's column are someone's script, not the
// population's: none of that touches them. And what comes up is thinned by
// what's already about, so one kind seldom comes twice running.

import * as THREE from 'three';
import { createFleet } from './glbFleet';
import { HYPER, fadeIn as lightIn, hyperIn, hyperOut } from './arrive';
import { createJumpFlashes } from './arriveFx';
import { grazeHit } from '../../lib/combat/hulls';
import { grazeRadius } from '../../lib/combat/contact';
import { drawnPose } from '../../lib/three/drawnHull';
import { MOVERS } from './systems';
import { ride, unride } from './worldsNow';
import { bezier, convoyLane, dockScale, dockable, flybyLane, laneDepart, laneDock, laneLength, laneLocal, laneNear, laneRiders, portLane, tangent } from './lanes';
import { DEEP, PLACES, nearestPlace, openness } from './deep';
import { HOME_RADIUS } from './layout';
import { SOLIDS, pacedAll, PACE } from './ship';
import { SIDES, factionsOf, sideFor } from './sides';
import { LIFE } from './events/life';
import { createShocks, dodge, hideAlong, react, temperament, unseen, varied } from '../../lib/ai/population';
import { seeded } from '../../lib/seeded';
import { viewOf } from '../../lib/three/viewOf';
import { fallShape, wellStep } from './wellFall';
import { MAP_METRE, sized, solidHull } from '../../data/hulls';
import { createFlier, seat as seatFlier, steer, throttleOf } from '../../lib/flight/npcFlight';

// size: its length in map units, nose to tail, from the hulls' table
// (src/data/hulls.js: its true metres; a traveller who isn't a ship is his
// biggest side: Birdperson's wingspan, Meeseeks' height; shipFit.js);
// speed: map units a second; crew: how many
// fly together; weight: how often it comes up; big: high over the map, one
// at a time; flyby: whether it comes to you; civil: an ordinary ship (a
// convoy's, or one in distress)
export const TYPES = sized(pacedAll({
  freighter: { speed: 7.5, crew: [1, 2], weight: 3, flyby: true, civil: true },
  transport: { speed: 4.2, crew: [1, 2], weight: 2, civil: true },
  corvette: { speed: 5, crew: [1, 1], weight: 1.2, civil: true },
  saucer: { speed: 5.5, crew: [1, 3], weight: 3, flyby: true, civil: true },
  hauler: { speed: 4.2, crew: [1, 1], weight: 2.2, civil: true },
  gearship: { speed: 3.2, crew: [1, 1], weight: 1.2, civil: true },
  tie: { speed: 9, crew: [2, 3], weight: 3, flyby: true },
  interceptor: { speed: 10.5, crew: [1, 2], weight: 2, flyby: true },
  xwing: { speed: 8.7, crew: [2, 4], weight: 2, flyby: true },
  shuttle: { speed: 4.5, crew: [1, 1], weight: 1.4 },
  destroyer: { speed: 1.6, crew: [1, 1], weight: 0.5, big: true },
  patrol: { speed: 9.5, crew: [2, 3], weight: 3, flyby: true },
  federation: { speed: 2, crew: [1, 1], weight: 0.6, big: true },
  gromflomite: { speed: 7.3, crew: [2, 4], weight: 2, flyby: true },
  meeseeks: { speed: 1.8, crew: [1, 3], weight: 1.4, flyby: true },
  birdperson: { speed: 5.9, crew: [1, 1], weight: 0.6, flyby: true },
  slave1: { speed: 8.4, crew: [1, 1], weight: 0.9, flyby: true },
  // Albuquerque's (fleetBreakingbad.js)
  suv: { speed: 9, crew: [2, 3], weight: 3, flyby: true },
  lowrider: { speed: 10, crew: [1, 2], weight: 2, flyby: true },
  pollostruck: { speed: 5, crew: [1, 2], weight: 2.4, flyby: true, civil: true },
  madrigal: { speed: 3.8, crew: [1, 1], weight: 1.6, civil: true },
  pestvan: { speed: 5.5, crew: [1, 1], weight: 1.6, flyby: true, civil: true },
  mikesedan: { speed: 8, crew: [1, 1], weight: 0, flyby: false },
  beater: { speed: 7, crew: [1, 1], weight: 1.2, flyby: true },
  gusvolvo: { speed: 7.5, crew: [1, 1], weight: 0.6, flyby: true },
  // a balloon from the fiesta, high and slow, one at a time
  balloon: { speed: 1.2, crew: [1, 1], weight: 0.7, civil: true, big: true },
  // the rest of the Star Wars and Rick and Morty fighters (sides.js's traffic)
  tiebomber: { speed: 7.5, crew: [2, 3], weight: 1.4, flyby: true },
  ywing: { speed: 7.5, crew: [2, 3], weight: 1.4, flyby: true },
  awing: { speed: 12, crew: [2, 3], weight: 1.2, flyby: true },
  gunship: { speed: 7, crew: [1, 2], weight: 1.4, flyby: true },
  mortyfighter: { speed: 10, crew: [3, 5], weight: 1.4, flyby: true },
  squanchship: { speed: 8, crew: [1, 1], weight: 0.8, flyby: true },
  poopyship: { speed: 9, crew: [1, 1], weight: 0.6, flyby: true },
  // other Ricks out in their cruisers, a few together, and a Zigerion ship or two
  councilship: { speed: 8.5, crew: [1, 3], weight: 1.6, flyby: true },
  zigerion: { speed: 6.5, crew: [1, 2], weight: 0.9, flyby: true },
})); // (at the ship's pace: ship.js's PACE; each as long as hulls.js says)
// whose traffic each crew meets (sides.js: the side's everyday ships and
// its civilians, who guards a convoy, who calls for help); with no ship
// picked, every side's
export const kindsFor = (side) => (side ? [...side.traffic, ...side.civil] : Object.values(SIDES).flatMap((s) => [...s.traffic, ...s.civil]));
const ALL = [...new Set(kindsFor(null))];
const FACTIONS = factionsOf(null); // (every side's: the law in force out there needn't be your side's)
// how far a group flies straight in before its lane begins, and straight on
// after it ends (ten seconds' worth, 30 to 90 map units): it comes from, and
// goes to, well out of sight, so nobody pops into being or vanishes in front
// of you
const runOf = (speed) => Math.min(90, Math.max(30, speed * 10));
const DOCKING = 0.32; // how much of the everyday traffic at a place is coming in to land, or launching
const FLEE = { near: 70, faster: 0.9, ease: 1.2 }; // how near you a civil ship runs from a fight, how much faster it goes, how quickly it gets going
export const SPOT = 32; // how near a patrol of the law must pass a wanted pilot to report them
const PEEL = { from: 0.52, to: 0.88 }; // where along its lane a wing peels apart (past you): each flies to its own slot, banked into the turn it takes
const JINK = { under: 30 * MAP_METRE, wide: 0.6 }; // a ship running from a fight jinks side to side in its slot (lengths, at full fright), if it's small enough to
// a lane's quadratic curve walked by its length: its parameter at each of ARC
// even steps along it (so a pace along it is the same pace all the way)
const ARC = 32;
function arcTable(pts) {
  const lens = [0];
  let prev = bezier(pts, 0);
  for (let i = 1; i <= ARC; i++) {
    const p = bezier(pts, i / ARC);
    lens.push(lens[i - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]));
    prev = p;
  }
  return lens.map((l) => l / (lens[ARC] || 1));
}
// the curve's parameter at a share `u` (0 to 1) of its length
function kAlong(arc, u) {
  if (!(u > 0)) return 0;
  if (u >= 1) return 1;
  let i = 1;
  while (i < ARC && arc[i] < u) i++;
  const a = arc[i - 1];
  const b = arc[i];
  return (i - 1 + (b > a ? (u - a) / (b - a) : 0)) / ARC;
}
const COLUMN = { out: 2.4, up: 0.6, weave: 0.5 }; // a convoy's escorts: how far out to the side of the column and up, and room for their weave
const COLUMN_WIDE = Math.hypot(COLUMN.out, COLUMN.up) + COLUMN.weave; // (so how much further its runs keep off what's solid)

// How far a straight run from `p` along the unit direction `u` can go, up to
// `run`, before it would meet anything solid (and a unit short of it), kept
// `wide` further off (a convoy's escorts fly to its sides): the runs before
// and after a lane aren't checked when the lane is, and from beside a planet
// one could go straight through it
function clearRun(p, u, run, solids = SOLIDS, wide = 0) {
  let most = run;
  for (const o of solids) {
    const mx = p[0] - o.at[0];
    const my = p[1] - o.at[1];
    const mz = p[2] - o.at[2];
    const R = o.r + 1 + wide;
    const b = mx * u[0] + my * u[1] + mz * u[2];
    const c = mx * mx + my * my + mz * mz - R * R;
    if (c < 0) return 0; // (it starts inside one's margin)
    if (b > 0) continue; // (going away from it)
    const disc = b * b - c;
    if (disc < 0) continue;
    const t = -b - Math.sqrt(disc);
    if (t < most) most = Math.max(0, t - 1);
  }
  return most;
}
const HIDDEN = 0.3; // a ship drawn smaller than this (landing, launching, fading) can't be hit
// The population's numbers (lib/ai/population.js). px: how few pixels across
// a ship may be when it comes or goes in view; farther: how much further back
// along its way in a group may start, of its run, to start out of sight;
// linger: the seconds one at its end flies on while it's in sight; gone: the
// seconds it shrinks away over after that; veer: how far off its way a
// civilian veers from a shock (map units), sidestepping at most `aside` of
// its own speed; slow: how quickly a gawker slows and picks up again
export const CROWD = Object.freeze({ px: 2, farther: 2, linger: 12, gone: 1.2, veer: 18, aside: 0.5, slow: 0.8 });
const smoothstep = (a, b, x) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

const between = (rand, a, b) => a + rand() * (b - a);
const HOME = { id: 'home', at: [0, 0, 0], reach: HOME_RADIUS }; // the home system, as a place to fly round
const STATIONS = PLACES.filter((p) => p.kind === 'station');
// in the home system, the station you're by (ships come in to it and go), if you're by one
const stationBy = (ship) => {
  let best = null;
  let gap = Infinity;
  for (const p of STATIONS) {
    const g = Math.hypot(ship.x - p.at[0], ship.y - p.at[1], ship.z - p.at[2]) - p.reach;
    if (g < gap) {
      gap = g;
      best = p;
    }
  }
  return gap < DEEP.near ? best : null;
};

// A convoy's run between two of a system's ports: the pairs whose straight
// line passes nearest the ship tried first, the lane cut to start at its
// point nearest the ship (portLane's k0), so it comes by where you are; null
// when no pair's lane comes near enough to see
const CONVOY_PAIRS = 4;
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function segmentGap(a, b, p) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
  const k = Math.min(1, Math.max(0, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2));
  const q = lerp3(a, b, k);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
function portRun(ports, ship, rand, solids) {
  if (!ports || ports.length < 2) return null;
  const at = [ship.x, ship.y ?? 0, ship.z];
  const pairs = [];
  for (let i = 0; i < ports.length; i++) for (let j = i + 1; j < ports.length; j++) pairs.push({ a: ports[i], b: ports[j], gap: segmentGap(ports[i].at, ports[j].at, at) });
  pairs.sort((p, q) => p.gap - q.gap);
  for (const { a, b } of pairs.slice(0, CONVOY_PAIRS)) {
    const [from, to] = rand() < 0.5 ? [a, b] : [b, a];
    const lane = portLane(from, to, ship, rand, solids);
    if (!lane || lane.k0 === null || lane.k0 === 1) continue; // no onward leg at the destination
    // (the quadratic from k0 on: de Casteljau's split)
    const [p0, p1, p2] = lane.pts;
    const q0 = lerp3(p0, p1, lane.k0);
    const q1 = lerp3(p1, p2, lane.k0);
    return [lerp3(q0, q1, lane.k0), q1, p2];
  }
  return null;
}

// (`hulls`: the ships' hit shapes, hitHulls.js's: with them a shot meets the
// ship drawn, where it's drawn, and says where on it and which way the
// plating faces there; without, a ball round its middle)
export function createTraffic(parent, { small = false, fleet = createFleet(), engines = null, hulls = null, wells = null } = {}) {
  const POSE = { at0: [0, 0, 0], at1: [0, 0, 0], basis: new Float32Array(9), scale: 1 };
  // the size a ship's hull is drawn at now (its group's scale, less the model's own fit)
  const drawnSize = (m) => m.model.group.scale.x / (m.model.fit || 1);
  const rand = Math.random;
  const MAX = small ? 8 : 18; // groups at once
  const pool = {}; // kind → models not in use
  const live = []; // groups in flight
  let crew = null;
  let clock = 0;
  let nextGroup = 1; // each group's own number (for checking)
  let nextAt = 1.5;
  let nextFlyby = 14;
  let forced = null; // a kind asked for by soon()
  let forcedCross; // and how it should come
  let wantedFor; // (out there: whose models were last asked for)
  // the population's: what's happened out here, and this frame's view (in
  // the parent's space, from the camera the scene gives; null without one)
  const shocks = createShocks();
  const FELT = { fear: 0, gawk: 0, from: null, kind: null };
  const VIEW = { at: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 1 }, tan: 1, aspect: 1, px: 1 };
  let view = null;

  let flashes = null;
  const getFlashes = () => (flashes ??= createJumpFlashes(parent, { most: small ? 6 : 12 }));
  const POSE_J = { k: 1, width: 1, length: 1, back: 0, ahead: 0, flash: 0, gone: false };
  const modelPending = (m) => Boolean(m?.waiting || m?.group?.children?.[0]?.userData?.preparing);
  const usesHyperIn = (g) => Boolean(g.fadeIn && g.dock !== 'out');
  const usesHyperOut = (g) => g.dock !== 'in' && (g.fadeOut || g.port || g.event === 'convoy' || g.event === 'distress' || g.event === 'escort' || g.event === 'arrival');
  const ready = (kind) => fleet.has(kind);
  const kinds = () => kindsFor(sideFor(crew)).filter(ready);
  // out there: the system's side's, their models asked for once a side
  const kindsHere = (here) => kindsFor(here.side).filter(ready);
  const wantHere = (side) => {
    if ((side?.id ?? null) === wantedFor) return;
    wantedFor = side?.id ?? null;
    if (side) fleet.want(kindsFor(side));
  };
  const pick = (list) => {
    const total = list.reduce((s, k) => s + TYPES[k].weight, 0);
    let r = rand() * total;
    for (const k of list) if ((r -= TYPES[k].weight) <= 0) return k;
    return list[list.length - 1];
  };
  // out among the generated systems, by weight, each kind thinned for every
  // group of it already flying, so one kind seldom comes twice running (GTA
  // V's model variety); among the hand-made places they come as they always
  // have (traffic.test.js holds them to it)
  const about = {};
  const pickHere = (list) => {
    for (const k in about) delete about[k];
    for (const g of live) about[g.kind] = (about[g.kind] ?? 0) + 1;
    return varied(list, (k) => TYPES[k].weight, about, rand);
  };
  const at3 = (a) => ({ x: a[0], y: a[1], z: a[2] });
  // whether an everyday civilian's whole way (its run in, its lane, its run
  // out) keeps clear of everywhere a shock blocks while it lasts: nobody new
  // comes near one (sampled every tenth of the lane and at the runs' ends and
  // middles: a gap of at most half a run, under a blast's block)
  const SAMPLE = { x: 0, y: 0, z: 0 };
  const ON = [0, 0, 0];
  const clearOfShocks = (pts, dirIn, runIn, dirOut, runOut) => {
    if (!shocks.list.length) return true;
    const near = (p, u = null, d = 0) => {
      SAMPLE.x = p[0] + (u ? u[0] * d : 0);
      SAMPLE.y = p[1] + (u ? u[1] * d : 0);
      SAMPLE.z = p[2] + (u ? u[2] * d : 0);
      return shocks.blocked(SAMPLE, clock);
    };
    if (near(pts[0], dirIn, -runIn) || near(pts[0], dirIn, -runIn / 2) || near(pts[2], dirOut, runOut / 2) || near(pts[2], dirOut, runOut)) return false;
    for (let i = 0; i <= 10; i++) if (near(bezier(pts, i / 10, ON))) return false;
    return true;
  };
  const take = (kind) => {
    // a built stand-in waiting in the pool gives way once the model is here
    if (fleet.loaded(kind) && pool[kind]?.length && !pool[kind][pool[kind].length - 1].model) for (const m of pool[kind].splice(0)) drop(m);
    const model = pool[kind]?.pop() ?? fleet.make(kind);
    hulls?.want([kind]);
    model.fit ??= 1 / Math.max(model.size?.x ?? 1, model.size?.y ?? 1, model.size?.z ?? 1); // (the fleet's says how it's fitted, shipFit.js; a model with none, to its biggest dimension)
    // (its engines, once: lit while it's out, nothing while it's in the pool)
    if (engines && !model.engine) model.engine = engines.add(kind, model.group, { list: model.jets?.length ? model.jets : null, size: model.size });
    return model;
  };
  const drop = (model) => {
    engines?.remove(model.engine);
    model.dispose();
  };
  const give = (kind, model) => {
    model.group.visible = true;
    model.group.removeFromParent();
    (pool[kind] ??= []).push(model);
  };
  // one shot down (or rammed): gone, its model back in the pool
  const down = (m) => {
    m.alive = false;
    shocks.add('blast', m.model.group.position, { t: clock, size: m.size });
    give(m.kind, m.model);
  };
  // the kinds of the law and the police of the side you fly with
  const lawKindsNow = () => {
    const side = sideFor(crew);
    return side ? [side.law, side.police?.faction].flatMap((f) => side.factions[f]?.kinds.map(([k]) => side.kinds[k]?.model ?? k) ?? []) : [];
  };

  // a group on a lane: in a loose wedge behind its leader, or (a convoy) in
  // a column, each one its own kind; `speed` for one that's slower than its
  // kind (limping, in distress); `port`, one between two of a system's ports,
  // fading in where its lane starts and out at its end, with no run in or
  // out; its runs clear of `solids`. Null for an everyday civilian whose way
  // passes near a shock (nobody new comes there while it lasts). `by`: the
  // world its lane was laid round, when that goes round its star (worldsNow.js)
  function spawn(kind, pts, flyby = false, { kinds, column = false, speed, event, dock = null, port = false, solids = SOLIDS, by = null, noRuns = false, fadeIn: forceFadeIn, fadeOut: forceFadeOut, waitingSince = null, outlaw = false } = {}) {
    const type = TYPES[kind];
    // the way it's heading where the lane starts and where it ends, and the
    // straight runs in and out, as far as they're clear (one coming in to
    // land stops on the body, one launching starts on it); one cut short
    // drops out of hyperspace there, or jumps away
    const dirIn = [0, 0, 0];
    const dirOut = [0, 0, 0];
    tangent(pts, 0, dirIn);
    tangent(pts, 1, dirOut);
    for (const v of [dirIn, dirOut]) {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      for (let i = 0; i < 3; i++) v[i] /= l;
    }
    const run = runOf(speed ?? type.speed);
    const wide = column ? COLUMN_WIDE : 0;
    const wayBack = [-dirIn[0], -dirIn[1], -dirIn[2]];
    let runIn = noRuns || port || dock === 'out' ? 0 : clearRun(pts[0], wayBack, run, solids, wide);
    const runOut = noRuns || port || dock === 'in' ? 0 : clearRun(pts[2], dirOut, run, solids, wide);
    // everyday traffic doesn't come into being where you can see it: a way
    // in that starts in sight starts further back along it where that's
    // clear and out of sight, or jumps in (someone's script keeps its time)
    let sighted = false;
    const throughTraffic = !event || event === 'convoy';
    if (view && throughTraffic && !noRuns && !port && dock !== 'out' && runIn >= run) {
      const from = at3(pts[0]);
      const way = at3(wayBack);
      const most = clearRun(pts[0], wayBack, Math.max(run * CROWD.farther, type.size * 30), solids, wide);
      const r = type.size * 0.5;
      const hid = most > run ? hideAlong(from, way, [run, most], r, view, { px: CROWD.px }) : unseen({ x: from.x + way.x * run, y: from.y + way.y * run, z: from.z + way.z * run }, r, view, { px: CROWD.px }) ? run : null;
      if (hid === null) sighted = true;
      else runIn = hid;
    }
    // (an event's ship keeps its script's time and place, so one that would
    // start in sight jumps in there instead: nothing pops in)
    if (view && !throughTraffic && !noRuns && !port && dock !== 'out') {
      const from = at3(pts[0]);
      const r = type.size * 0.5;
      sighted = !unseen({ x: from.x - dirIn[0] * runIn, y: from.y - dirIn[1] * runIn, z: from.z - dirIn[2] * runIn }, r, view, { px: CROWD.px });
    }
    // (an everyday civilian whose way passes near a shock doesn't come at all)
    if (!event && type.civil && !clearOfShocks(pts, dirIn, runIn, dirOut, runOut)) return null;
    const fadeIn = forceFadeIn ?? (port || sighted || (dock !== 'out' && runIn < run));
    const fadeOut = forceFadeOut ?? (port || (dock !== 'in' && runOut < run) || Boolean(view && (event === 'convoy' || event === 'distress')));
    // (one landing, launching or fading in by a planet comes alone: a wedge
    // behind it would be inside the planet; a port lane's ends are beside its
    // ports, clear of them)
    const alone = !noRuns && !port && (dock || fadeIn || fadeOut) && !kinds;
    const n = kinds?.length ?? (alone ? 1 : Math.round(between(rand, type.crew[0], type.crew[1] + 0.49)));
    // a wing of fighters come past you peels apart behind you
    const peel = flyby && !port && !column && !type.civil && !type.big && n >= 2;
    let back = 0;
    let escorts = 0;
    const members = Array.from({ length: n }, (_, i) => {
      const k = kinds?.[i] ?? kind;
      const model = take(k);
      model.group.visible = false;
      parent.add(model.group);
      let offset;
      let peelTo = null;
      if (peel) {
        // each away to its own side, up or down, and rolled into it
        const row = Math.ceil(i / 2) + 1;
        const sign = i % 2 ? 1 : -1;
        peelTo = [sign * (3 + row * 2.5 + rand() * 1.5), (i % 3 === 1 ? -1 : 1) * (0.8 + row * 0.6), -row * 1.4 - 1];
        rand(); // (once its roll's: a peel's roll is flown now, banked into its turn, and the draws after keep their order)
      }
      if (column) {
        // single file, a ship's length and a half apart, the escorts out to
        // the sides (each the other side from the last) where they are in it:
        // at the front, in the middle and at the back
        const escort = !TYPES[k].civil;
        offset = escort ? [(escorts++ % 2 ? 1 : -1) * COLUMN.out, COLUMN.up, -Math.max(0, back - 0.6)] : [0, 0, -back];
        if (!escort) back += TYPES[k].size * 1.6 + 0.6;
      } else {
        // a loose wedge behind the leader: back, out to alternate sides, a little up or down
        const row = Math.ceil(i / 2);
        offset = i === 0 ? [0, 0, 0] : [(i % 2 ? 1 : -1) * row * type.size * 2.2, (rand() - 0.5) * type.size, -row * type.size * 2.6];
      }
      return { kind: k, size: TYPES[k].size, model, offset, peelTo, phase: rand() * 10, alive: true, inAge: 0, revealAge: waitingSince == null ? null : 0, fly: createFlier({ metres: TYPES[k].size / MAP_METRE, metre: MAP_METRE }) };
    });
    const len = laneLength(pts);
    const arc = arcTable(pts);
    for (const r of by ?? []) ride(r.id, r.at, { turn: r.turn }); // (its lane goes with the world from here; end() lets it go)
    const id = nextGroup++;
    // (its nature from its own number, not the shared rand: what flies is as it was)
    const temper = temperament(seeded(id * 7919 + 17));
    const g = { id, kind, type, members, pts, len, arc, runIn, runOut, total: noRuns ? len : len + runIn + runOut, t: 0, flyby, said: false, speed: speed ?? type.speed, event, dock, port, fadeIn, fadeOut, waitingSince, outlaw, peel, flee: 0, weave: 0, k: 0, in: dirIn, out: dirOut, temper, solids, off: { x: 0, y: 0, z: 0 }, veerFrom: null, veerRun: 0, slow: 0, mode: 'hold', over: 0, outAge: null, gone: 1, by, drag: { x: 0, y: 0, z: 0 }, fell: null, swallowed: false };
    live.push(g);
    place(g, clock, 0);
    return g;
  }

  const P = [0, 0, 0];
  const T = [0, 0, 0];
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(0, 0, 1);
  const lift = new THREE.Vector3();
  const side = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const BODY = { pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } }; // (a group's lead as wellFall.js moves it)

  const LANE = { x: 0, y: 0, z: 0 };
  const SLOT = new THREE.Vector3();
  const VEL = new THREE.Vector3();
  const NOSE = new THREE.Vector3();
  const TOP = new THREE.Vector3();
  const AT = [0, 0, 0];
  const V = [0, 0, 0];
  const BACK = [0, 0, 0];
  const FWD_ARR = [0, 0, 0];
  function place(g, t, dt = 0) {
    // in straight, along the lane, and on out straight
    const along = g.t * g.total;
    if (along < g.runIn) {
      g.k = 0;
      for (let i = 0; i < 3; i++) {
        P[i] = g.pts[0][i] - g.in[i] * (g.runIn - along);
        T[i] = g.in[i];
      }
    } else if (along > g.runIn + g.len) {
      g.k = 1;
      for (let i = 0; i < 3; i++) {
        P[i] = g.pts[2][i] + g.out[i] * (along - g.runIn - g.len);
        T[i] = g.out[i];
      }
    } else {
      g.k = kAlong(g.arc, (along - g.runIn) / g.len); // (walked by its length, not the curve's parameter: an even pace)
      bezier(g.pts, g.k, P);
      tangent(g.pts, g.k, T);
    }
    // veered off its way, away from a shock (and back on once it's over)
    const off = g.off;
    if (g.veerRun > 0 || off.x || off.y || off.z) {
      LANE.x = P[0];
      LANE.y = P[1];
      LANE.z = P[2];
      dodge(off, LANE, g.veerFrom, g.veerRun, dt, { reach: CROWD.veer, solids: g.solids, most: g.speed * CROWD.aside * (0.6 + 0.4 * g.temper.skill) });
      if (!g.veerRun && Math.abs(off.x) + Math.abs(off.y) + Math.abs(off.z) < 1e-3) off.x = off.y = off.z = 0;
      P[0] += off.x;
      P[1] += off.y;
      P[2] += off.z;
    }
    // carried off its way by a black hole's pull, and past the point of no return falling in (wellFall.js)
    if (wells) pullOn(g, dt);
    const fall = g.fell ? fallShape(g.fell.falling) : null;
    if (g.fell) {
      const at = g.fell.pos;
      const v = g.fell.vel;
      P[0] = at.x;
      P[1] = at.y;
      P[2] = at.z;
      if (v.x * v.x + v.y * v.y + v.z * v.z > 1e-9) {
        T[0] = v.x;
        T[1] = v.y;
        T[2] = v.z;
      }
    } else {
      P[0] += g.drag.x;
      P[1] += g.drag.y;
      P[2] += g.drag.z;
    }
    const spread = fall ? fall.shrink : 1; // (its ships drawn in together as it goes)
    fwd.set(T[0], T[1], T[2]).normalize();
    right.crossVectors(fwd, Math.abs(fwd.y) > 0.99 ? altUp : up).normalize();
    lift.crossVectors(right, fwd).normalize();
    // (the lane's own way, level: the frame its formation's slots are in)
    const hyperInGroup = usesHyperIn(g);
    const dockK = dockScale(g.dock, g.k);
    const pace = g.speed * (1 + FLEE.faster * g.flee) * (1 - g.slow);
    const apart = g.peel ? smoothstep(PEEL.from, PEEL.to, g.k) : 0;
    let groupGrow = 0;
    for (const m of g.members) {
      if (!m.alive) continue;
      // A long pass can outlast a full hull’s download. Hand over once
      // the fleet has prepared it, without restarting the pass.
      if (!m.model.model && fleet.loaded(m.kind)) {
        m.model.group.removeFromParent();
        drop(m.model);
        m.model = take(m.kind);
        m.model.group.visible = false;
        parent.add(m.model.group);
        m.inAge = 0;
        if (g.waitingSince != null) m.revealAge = 0;
      }
      const o = m.offset;
      const gr = m.model.group;
      const pending = modelPending(m.model);
      if (!pending && dt > 0) {
        if (hyperInGroup && m.inAge < HYPER.time) m.inAge += dt;
        if (g.waitingSince != null && m.revealAge < 2) m.revealAge += dt;
      }
      const reveal = g.waitingSince == null ? 1 : pending ? 0 : lightIn(m.revealAge ?? 0, 2);
      // its slot: the lane's point, its place in the formation, the peel's and the jink's
      SLOT.set(P[0], P[1], P[2]).addScaledVector(right, o[0] * spread).addScaledVector(lift, o[1] * spread).addScaledVector(fwd, o[2] * spread);
      if (apart > 0 && m.peelTo) SLOT.addScaledVector(right, (m.peelTo[0] - o[0]) * apart).addScaledVector(lift, (m.peelTo[1] - o[1]) * apart).addScaledVector(fwd, (m.peelTo[2] - o[2]) * apart);
      if (g.flee > 0 && m.size < JINK.under) SLOT.addScaledVector(right, Math.sin(g.weave + m.phase) * m.size * JINK.wide * g.flee);
      const jinkRate = g.flee > 0 && m.size < JINK.under ? Math.cos(g.weave + m.phase) * (1.3 + g.flee * 2) * m.size * JINK.wide * g.flee : 0;
      // flown there (lib/flight/npcFlight.js): along its nose, turned and rolled as its size allows
      const f = m.fly;
      if (fall) seatFlier(f, SLOT.toArray(AT), VEL.set(T[0], T[1], T[2]).normalize().multiplyScalar(g.speed).toArray(V)); // (a black hole's, not its own: wellFall.js)
      else if (!f.seated) seatFlier(f, SLOT.toArray(AT), VEL.copy(fwd).multiplyScalar(pace).addScaledVector(right, jinkRate).toArray(V));
      else if (dt > 0) steer(f, SLOT.toArray(AT), VEL.copy(fwd).multiplyScalar(pace).addScaledVector(right, jinkRate).toArray(V), dt);
      m.at = (m.at ?? new THREE.Vector3()).copy(SLOT);
      gr.position.set(f.p[0], f.p[1], f.p[2]);
      NOSE.set(f.nose[0], f.nose[1], f.nose[2]);
      TOP.set(f.top[0], f.top[1], f.top[2]);
      gr.quaternion.setFromRotationMatrix(basis.makeBasis(side.crossVectors(TOP, NOSE), TOP, NOSE));
      const base = m.size * m.model.fit;
      let mGrow = reveal * dockK * g.gone;
      let sx = 1;
      let sz = 1;
      if (pending) {
        mGrow = 0;
        gr.visible = false;
        gr.scale.setScalar(0);
      } else {
        let flash = 0;
        if (g.outAge !== null) {
          hyperOut(g.outAge, POSE_J);
          sx *= POSE_J.width;
          sz *= POSE_J.length;
          mGrow = reveal * dockK * POSE_J.k;
          if (POSE_J.ahead > 0) {
            FWD_ARR[0] = f.nose[0];
            FWD_ARR[1] = f.nose[1];
            FWD_ARR[2] = f.nose[2];
            const ahead = Math.min(POSE_J.ahead * m.size, clearRun(f.p, FWD_ARR, POSE_J.ahead * m.size, g.solids));
            gr.position.addScaledVector(NOSE, ahead);
          }
          flash = Math.max(flash, POSE_J.flash);
        } else if (hyperInGroup && m.inAge < HYPER.time) {
          hyperIn(m.inAge, POSE_J);
          sx *= POSE_J.width;
          sz *= POSE_J.length;
          mGrow *= POSE_J.k;
          if (POSE_J.back > 0) {
            BACK[0] = -f.nose[0];
            BACK[1] = -f.nose[1];
            BACK[2] = -f.nose[2];
            const shift = Math.min(POSE_J.back * m.size, clearRun(f.p, BACK, POSE_J.back * m.size, g.solids));
            gr.position.addScaledVector(NOSE, -shift);
          }
          flash = Math.max(flash, POSE_J.flash);
        }
        const scale = base * Math.max(1e-3, reveal * dockK * (g.outAge !== null ? 1 : g.gone));
        gr.scale.set(scale * sx, scale * sx, scale * sz);
        if (fall) {
          gr.scale.multiplyScalar(fall.shrink);
          gr.scale.z *= fall.stretch;
        }
        gr.visible = true;
        if (flash > 0.01) getFlashes().show(m, gr.position, m.size * 2.2, flash);
      }
      if (mGrow > groupGrow) groupGrow = mGrow;
      // its engines as hard as it's flown: holding its pace, harder speeding up or running, easing off to slow or land
      if (m.model.engine) {
        const ratio = g.speed > 0 ? f.speed / g.speed : 0;
        engines.set(m.model.engine, { throttle: g.speed === 0 ? 0 : throttleOf(f, (g.dock ? 0.3 : 0.45) * Math.min(1, ratio) + 0.45 * g.flee), boost: Math.max(0, Math.min(1, (ratio - 1.2) * 2)) });
      }
      m.model.update(t + m.phase);
    }
    g.grow = groupGrow;
  }

  // a black hole's pull on a group: its lead carried in (g.drag, on its way), and once it's
  // past the point of no return, its fall (g.fell, wellFall.js's body); swallowed at the horizon
  function pullOn(g, dt) {
    if (g.fell) {
      if (wellStep(g.fell, wells, dt) === 'gone') g.swallowed = true;
      return;
    }
    const b = BODY.pos;
    b.x = P[0] + g.drag.x;
    b.y = P[1] + g.drag.y;
    b.z = P[2] + g.drag.z;
    const x0 = b.x;
    const y0 = b.y;
    const z0 = b.z;
    BODY.falling = null;
    const fate = wellStep(BODY, wells, dt);
    if (!fate) return;
    g.drag.x += b.x - x0;
    g.drag.y += b.y - y0;
    g.drag.z += b.z - z0;
    if (fate === 'falling') g.fell = { pos: { x: b.x, y: b.y, z: b.z }, vel: { x: T[0] * g.speed, y: T[1] * g.speed, z: T[2] * g.speed }, falling: BODY.falling };
  }

  // whether a group at the end of its way may fly on while it's in sight:
  // everyday traffic at full size (not fading out, not landing), with a view
  const lingers = (g) => Boolean(view) && !g.event && !g.fadeOut && g.dock !== 'in';
  const inSight = (g) => g.members.some((m) => m.alive && !unseen(m.model.group.position, m.size * 0.5, view, { px: CROWD.px }));

  function end(g) {
    for (const m of g.members) if (m.alive) give(m.kind, m.model);
    if (g.by?.length) g.pts.forEach(unride);
    live.splice(live.indexOf(g), 1);
  }

  // the next everyday group out among the generated systems: see the top
  function spawnHere(here, ship, solids, bigs) {
    nextAt = clock + between(rand, here.gap[0], here.gap[1]);
    const list = kindsHere(here);
    if (!list.length || !ship) return;
    let kind = pickHere(list);
    if (TYPES[kind].big && bigs > 0) kind = pickHere(list.filter((k) => !TYPES[k].big));
    const ports = live.filter((g) => g.port).length;
    const pts = rand() < LIFE.portShare && ports < here.cap ? portRun(here.ports, ship, rand, solids) : null;
    if (pts) spawn(kind, pts, false, { port: true, solids });
    else {
      const near = laneNear(ship, rand, solids);
      if (near) spawn(kind, near, false, { solids });
    }
  }

  return {
    // the crew picked (or null): changes what flies, from now
    setCrew(id) {
      // any ship's traffic is worth its models (looking round without one isn't)
      if (id) fleet.want(sideFor(id) ? kindsFor(sideFor(id)) : ALL);
      if ((sideFor(id)?.id ?? null) === (sideFor(crew)?.id ?? null)) {
        crew = id;
        return;
      }
      crew = id;
      while (live.length) end(live[0]);
      nextAt = clock + 1;
      nextFlyby = clock + 14;
    },

    // ship: the player's ship ({ x, y, z, heading, speed }) or null. Returns
    // what happened: [{ type: 'traffic', kind }] as a group goes past you.
    // here: the system round you (out there), else null; solids: the frame's
    // camera, px: the frame's camera and the view's height in pixels (the
    // population's: nothing everyday comes or goes in sight)
    update(dt, t, ship, { fight = false, feared = false, wanted = false, here = null, solids = SOLIDS, camera = null, px = 0 } = {}) {
      clock += dt;
      const events = [];
      view = viewOf(camera, parent, px, VIEW);
      if (view) getFlashes();
      shocks.step(clock);
      const shaken = shocks.list.length > 0;
      if (here) wantHere(here.side);
      // the law's own ships, in passing (the side's `law` faction's kinds;
      // out there, the law in force's, or nobody's)
      const side = sideFor(crew);
      const lawId = here ? here.law : side?.law;
      const law = wanted && lawId ? (here ? FACTIONS[lawId] : side.factions[lawId]) : null;
      const bigs = live.filter((g) => g.type.big).length;
      if (here) {
        if (clock >= nextAt && live.length < MAX) spawnHere(here, ship, solids, bigs);
      } else if (clock >= nextAt && live.length < MAX) {
        nextAt = clock + between(rand, small ? 2.5 : 1, small ? 6 : 3);
        let kind = pick(kinds());
        if (TYPES[kind].big && bigs > 0) kind = pick(kinds().filter((k) => !TYPES[k].big));
        // round the place you're at (or the home system), leaving it now and
        // then, and the ordinary ships coming in to land there and launching;
        // out in the open between places it crosses the space round you
        let pts = null;
        let dock = null;
        let by = null;
        if (ship && openness(ship.x, ship.y, ship.z) > 0.5) pts = laneNear(ship, rand);
        else {
          const near = ship ? nearestPlace(ship.x, ship.y, ship.z) : { place: null, gap: 0 };
          const place = near.gap < DEEP.near + 40 ? (near.place ?? HOME) : null;
          const port = place === HOME ? ship && stationBy(ship) : place;
          if (port && TYPES[kind].civil && dockable(port) && rand() < DOCKING) {
            dock = rand() < 0.5 ? 'in' : 'out';
            pts = laneDock(port, rand, { out: dock === 'out' });
            if (!pts) dock = null;
          }
          if (place && !pts) pts = TYPES[kind].big || rand() < 0.7 ? laneLocal(place, rand, { high: TYPES[kind].big }) : laneDepart(place, rand);
          // (a lane laid round a world that goes round its star goes with it while it is flown: worldsNow.js;
          // round the home system, with the stations: lanes.js's laneRiders)
          if (pts) by = laneRiders(pts, port ?? place, MOVERS);
        }
        if (pts) spawn(kind, pts, false, { dock, by });
      }
      // A passing wing has a destination. A forced flyby still flies the close pass a check asked for.
      if (ship && clock >= nextFlyby) {
        nextFlyby = clock + between(rand, 10, 20);
        const kind = forced ?? (here ? pickHere : pick)((here ? kindsHere(here) : kinds()).filter((k) => TYPES[k].flyby));
        const closePass = !here || forced !== null || forcedCross !== undefined;
        const route = !closePass && live.filter((g) => g.port).length < here.cap && portRun(here.ports, ship, rand, solids);
        const obstacles = here ? solids : SOLIDS;
        const pts = route || (closePass ? flybyLane(ship, rand, { cross: forcedCross }, obstacles) : laneNear(ship, rand, solids));
        forced = null;
        forcedCross = undefined;
        if (pts && kind) spawn(kind, pts, true, { port: Boolean(route), solids: obstacles });
      }
      for (const g of [...live]) {
        // the ordinary ships near you run from a fight (and settle once it's
        // over), and from a pilot they fear, fight or no
        let run = 0;
        if ((fight || feared) && ship && g.type.civil && !g.type.big && !g.dock) {
          const p = g.members.find((m) => m.alive)?.model.group.position;
          if (p && (p.x - ship.x) ** 2 + (p.y - ship.y) ** 2 + (p.z - ship.z) ** 2 < FLEE.near * FLEE.near) run = 1;
        }
        // a patrol of the law passing a wanted pilot reports them, once
        if (law && ship && !g.spotted && !g.type.civil && !g.type.big && law.kinds.some(([k]) => k === g.kind)) {
          const p = g.members.find((m) => m.alive)?.model.group.position;
          if (p && (p.x - ship.x) ** 2 + (p.y - ship.y) ** 2 + (p.z - ship.z) ** 2 < SPOT * SPOT) {
            g.spotted = true;
            events.push({ type: 'spotted', kind: g.kind, faction: lawId });
          }
        }
        // what the everyday traffic feels of what's happened near it, and
        // what each does about it by its nature: runs (veering away from it),
        // slows to look, or flies on (someone's script feels nothing)
        let shy = 0;
        let slow = 0;
        g.mode = 'hold';
        if (shaken && !g.event && !g.dock && !g.type.big) {
          const p = g.members.find((m) => m.alive)?.model.group.position;
          if (p) {
            const r = react(g.temper, shocks.fear(p, clock, FELT), { civil: g.type.civil });
            g.mode = r.mode;
            shy = r.run;
            slow = r.slow;
          }
        }
        const fright = Math.max(run, shy);
        if (run) g.mode = 'flee';
        g.flee += (fright - g.flee) * Math.min(1, dt * FLEE.ease);
        g.slow += (slow - g.slow) * Math.min(1, dt * CROWD.slow);
        // (away from the shock it fled, or from you when it's you it runs from)
        g.veerFrom = g.event || g.dock || g.type.big || !fright ? null : shy >= run ? FELT.from : ship;
        g.veerRun = g.veerFrom ? fright : 0;
        g.weave += dt * (1.3 + g.flee * 2); // (its own phase, run on at its own rate: a rate times the clock would jump)
        if (!g.fell) g.t += (g.speed * (1 + FLEE.faster * g.flee) * (1 - g.slow) * dt) / g.total; // (one falling is the hole's, not its way's)
        if (g.members.every((m) => !m.alive)) {
          end(g);
          continue;
        }
        // at the end of its way: gone, unless it's everyday traffic still in
        // sight, which flies on until it isn't (or a while, then shrinks away)
        if (g.t >= 1 && !g.fell) {
          g.over += dt;
          if (g.outAge !== null) {
            g.outAge += dt;
            hyperOut(g.outAge, POSE_J);
            g.gone = POSE_J.k;
            if (POSE_J.gone) {
              end(g);
              continue;
            }
          } else if (lingers(g)) {
            if (!inSight(g)) {
              end(g);
              continue;
            }
            if (g.over >= CROWD.linger) {
              g.outAge = 0;
              hyperOut(0, POSE_J);
              g.gone = POSE_J.k;
            }
          } else if (view && usesHyperOut(g) && inSight(g)) {
            g.outAge = 0;
            hyperOut(0, POSE_J);
            g.gone = POSE_J.k;
          } else {
            end(g);
            continue;
          }
        }
        place(g, t, dt);
        if (g.swallowed) {
          end(g);
          continue;
        }
        if (g.flyby && !g.said && ship) {
          const lead = g.members.find((m) => m.alive)?.model.group.position;
          if (lead && (lead.x - ship.x) ** 2 + (lead.y - ship.y) ** 2 + (lead.z - ship.z) ** 2 < 64) {
            g.said = true;
            events.push({ type: 'traffic', kind: g.kind, event: g.event });
          }
        }
      }
      flashes?.sweep();
      return events;
    },

    // a shot that went from `from` to `to` this frame (a shot covers more
    // ground in a frame than a fighter is wide, so it's the whole stretch that
    // counts): the ship it hit, if any ({ kind, at, size }), which is gone.
    // A little forgiving: a near miss counts
    // the ships within `r` of `p` ({ x, y, z }): the witnesses to what you
    // just did (wanted.js), [{ ref (the ship: the same one frame to frame,
    // gone from the list once it's shot down or flown off), kind, civil,
    // law (one of the law's or the police's own) }]
    near(p, r) {
      const out = [];
      const lawKinds = lawKindsNow();
      for (const g of live) {
        if ((g.grow ?? 1) < HIDDEN) continue;
        for (const m of g.members) {
          if (!m.alive) continue;
          const q = m.model.group.position;
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > r * r) continue;
          out.push({ ref: m, kind: m.kind, civil: Boolean(TYPES[m.kind]?.civil) && !g.outlaw, law: lawKinds.includes(m.kind) });
        }
      }
      return out;
    },

    // the small ships within `r` of `p`, as shipHits.js's bodies (one too
    // big to bring down is a solid), each civil, the law's or a foe as near
    // tells them; a ram brings one down as a shot does
    bodies(p, r) {
      const out = [];
      const lawKinds = lawKindsNow();
      for (const g of live) {
        if ((g.grow ?? 1) < HIDDEN) continue;
        g.members.forEach((m, i) => {
          const type = TYPES[m.kind];
          if (!m.alive || type.big || solidHull(m.kind)) return;
          const q = m.model.group.position;
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > r * r) return;
          const civil = Boolean(type.civil) && !g.outlaw;
          const side = civil ? 'civil' : lawKinds.includes(m.kind) && !g.outlaw ? 'law' : 'foe';
          const hit = () => {
            if (!m.alive) return null;
            const at = q.clone();
            down(m);
            return { down: true, at, size: m.size, kind: m.kind, civil, outlaw: Boolean(g.outlaw) };
          };
          out.push({ key: `t:${g.id}:${i}`, id: `${g.id}:${i}`, kind: m.kind, at: q, size: m.size, side, hit });
        });
      }
      return out;
    },

    // the ships too big to bring down within `r` of `p` (a Star Destroyer, a
    // corvette), as ship.js's solids: flying into one is a planet's bump or crash
    solids(p, r) {
      const out = [];
      for (const g of live) {
        if ((g.grow ?? 1) < HIDDEN) continue;
        g.members.forEach((m, i) => {
          if (!m.alive || !(TYPES[m.kind].big || solidHull(m.kind))) return;
          const q = m.model.group.position;
          const rr = m.size * 0.3;
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > (r + rr) ** 2) return;
          out.push({ id: `t:${g.id}:${i}`, at: [q.x, q.y, q.z], r: rr, reach: rr, ship: true });
        });
      }
      return out;
    },

    // those big ships as their own shapes, where each is drawn, for the ship
    // to be kept out of (lib/combat/keepOut.js): added to `out`, each
    // { id (its solid's), hull, pose, reach }; none for a kind with no hull yet
    shapes(p, r, out = []) {
      if (!hulls) return out;
      for (const g of live) {
        if ((g.grow ?? 1) < HIDDEN) continue;
        g.members.forEach((m, i) => {
          if (!m.alive || !(TYPES[m.kind].big || solidHull(m.kind))) return;
          const hull = hulls.get(m.kind);
          if (!hull) return;
          const q = m.model.group.position;
          const size = drawnSize(m);
          const reach = hull.radius * size;
          if ((q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > (r + reach) ** 2) return;
          out.push({ id: `t:${g.id}:${i}`, hull, pose: drawnPose(m.model.group, size), reach });
        });
      }
      return out;
    },

    hit(from, to) {
      const sx = to.x - from.x;
      const sy = to.y - from.y;
      const sz = to.z - from.z;
      const ss = sx * sx + sy * sy + sz * sz || 1;
      for (const g of live) {
        if ((g.grow ?? 1) < HIDDEN) continue; // (landing, launching or fading: not there to hit)
        for (const m of g.members) {
          if (!m.alive) continue;
          const p = m.model.group.position;
          const type = TYPES[m.kind];
          const hull = hulls?.get(m.kind) ?? null;
          // (its ball, the broad phase where it has a hull: wide enough to hold all of it)
          // (a small one is forgiven a bolt a hair off its plating: lib/combat/contact.js's grazeRadius)
          const reach = type.big || solidHull(m.kind) ? 0 : grazeRadius(m.size);
          const r = hull ? hull.radius * m.size + 0.12 + reach : m.size * (type.big ? 0.3 : 0.6) + 0.12;
          const k = Math.min(1, Math.max(0, ((p.x - from.x) * sx + (p.y - from.y) * sy + (p.z - from.z) * sz) / ss));
          // (squares, not Math.hypot: every bolt, every ship, every frame)
          const ex = p.x - (from.x + sx * k);
          const ey = p.y - (from.y + sy * k);
          const ez = p.z - (from.z + sz * k);
          if (ex * ex + ey * ey + ez * ez < r * r) {
            // its own shapes, where it's drawn: past a wing is a miss
            const on = hull ? grazeHit(hull, drawnPose(m.model.group, drawnSize(m), POSE), from, to, reach) : null;
            if (hull && !on) continue;
            const where = on ? { on: m.model.group, normal: new THREE.Vector3(on.normal[0], on.normal[1], on.normal[2]) } : null;
            // too big to bring down (a Star Destroyer, a corvette): the shot lands on its plating
            const civil = Boolean(type.civil) && !g.outlaw;
            if (type.big || solidHull(m.kind)) return { kind: m.kind, at: on ? new THREE.Vector3(on.point[0], on.point[1], on.point[2]) : new THREE.Vector3(from.x + sx * k, from.y + sy * k, from.z + sz * k), size: m.size, glance: true, civil, outlaw: Boolean(g.outlaw), ...where };
            down(m);
            return { kind: m.kind, at: p.clone(), size: m.size, civil, outlaw: Boolean(g.outlaw), ...where };
          }
        }
      }
      return null;
    },

    // a convoy past you: a column of the ordinary ships of your universe
    // (or of `family`'s) with an escort to either side; out there, between
    // two of the system's `ports`. False when there's no clear way past
    convoy(ship, side = sideFor(crew), { ports = null, solids = SOLIDS } = {}) {
      if (!side || !ship) return false;
      const routePorts = ports ?? (stationBy(ship) ? STATIONS : null);
      const pts = portRun(routePorts, ship, rand, solids) ?? convoyLane(ship, rand, solids) ?? laneNear(ship, rand, solids);
      if (!pts) return false;
      const civil = side.civil;
      const n = 4 + Math.floor(rand() * 4);
      const freight = Array.from({ length: n }, () => civil[Math.floor(rand() * civil.length)]);
      // (a long one has an escort in the middle too)
      if (n >= 6) freight.splice(3, 0, side.convoy.escort);
      const kinds = [side.convoy.escort, ...freight, side.convoy.escort];
      spawn(kinds[1], pts, true, { kinds, column: true, speed: 3.6 * PACE, event: 'convoy', solids }); // (its runs in and out clear of them too: a port lane ends just past its port)
      return true;
    },

    // a column on the lane it's given (lane 4c's crossing in front of the home
    // system at the arrival: arrival/parks.js's arrivalLane), at `speed` a
    // second: `kinds` in that order, or three of the crew's side's ordinary
    // ships with its convoy's escort among them; with no side (no crew yet, or
    // a ship of no side) four of every side's, so it never waits on the crew.
    // It always has room, as a convoy does. Its id, or null with no lane
    cross(pts, { kinds = null, speed, event = 'arrival' } = {}) {
      if (!pts) return null;
      const side = sideFor(crew);
      const civil = side ? side.civil : Object.values(SIDES).flatMap((s) => s.civil);
      const any = () => civil[Math.floor(rand() * civil.length)];
      const list = kinds ?? (side ? [any(), any(), side.convoy.escort, any()] : [any(), any(), any(), any()]);
      return spawn(list[0], pts, false, { kinds: list, column: true, speed, event }).id;
    },

    // where the newest convoy still flying is: its lead, or where it comes in from
    convoyAt() {
      const g = live.findLast((x) => x.event === 'convoy');
      if (!g) return null;
      const lead = g.members.find((m) => m.alive);
      if (lead && g.grow !== undefined) return lead.model.group.position.toArray();
      return [0, 1, 2].map((i) => g.pts[0][i] - g.in[i] * g.runIn);
    },

    // The call comes from a nearby civilian at full size with time left on its route.
    // A forced encounter can stage a lone casualty when the neighbourhood is empty.
    distress(ship, side = sideFor(crew), { passingOnly = false, solids = SOLIDS } = {}) {
      if (!ship || !side) return null;
      let victim = null;
      let nearest = 160 ** 2;
      for (const g of live) {
        if (g.event || g.dock || g.grow !== 1 || !side.civil.includes(g.kind) || (1 - g.t) * g.total < 8 * g.speed) continue;
        const lead = g.members.find((m) => m.alive);
        if (!lead || solidHull(lead.kind)) continue;
        const distance = lead.model.group.position.distanceToSquared(ship);
        if (distance < nearest) {
          victim = g;
          nearest = distance;
        }
      }
      if (victim) {
        victim.event = 'distress';
        victim.said = true;
        victim.fadeOut = true;
        return victim.members.find((m) => m.alive).model.group;
      }
      if (passingOnly) return null;
      const pts = laneNear(ship, rand, solids) ?? flybyLane(ship, rand, { cross: true }, solids);
      if (!pts) return null;
      const g = spawn(side.distress.civil, pts, true, { kinds: [side.distress.civil], speed: 2.6 * PACE, event: 'distress', solids });
      return g.members[0].model.group;
    },

    // one of your universe's ordinary ships to see to the next place
    // (escort.js): on `path` from where it drops in (fading in there) to
    // where it jumps, no run in or out, at `speed` (quicker running from a
    // fight, as any).
    // At zero speed, wait at the beginning with the engines idle until depart().
    // { id, ship: what the pirates are after, present, arrived (it got to the end),
    // kill() → where it went up, or null }; or null. An `outlaw` (a runner
    // with the law after it: events/playFights.js's smuggler) is no ordinary
    // ship to shoot down: its hit says so (civil false, outlaw true)
    escort(path, speed, side = sideFor(crew), { outlaw = false } = {}) {
      if (!side) return null;
      const g = spawn(side.distress.civil, path, false, { kinds: [side.distress.civil], speed, event: 'escort', noRuns: true, fadeIn: speed > 0, fadeOut: speed === 0, waitingSince: speed === 0 ? clock : null, outlaw });
      const m = g.members[0];
      return {
        id: g.id,
        ship: m.model.group,
        get present() {
          return m.alive && live.includes(g);
        },
        depart() {
          g.speed = g.type.speed;
        },
        get arrived() {
          return g.t >= 1 && m.alive;
        },
        kill() {
          if (!m.alive || !m.model.group.parent) return null;
          const at = m.model.group.position.clone();
          down(m);
          return at;
        },
      };
    },

    // one of your universe's ordinary ships dragged in along `path` at
    // `speed` (a black hole's tide: events/playSweeps.js), fading into sight
    // where it starts and shrinking away at its end, as one landing does;
    // its group's id (progress(id), end(id)), false with no side
    pulled(path, speed, side = sideFor(crew)) {
      if (!side) return false;
      const g = spawn(side.distress.civil, path, false, { kinds: [side.distress.civil], speed, event: 'tidal', dock: 'in', noRuns: true, fadeIn: true, fadeOut: false });
      return g.id;
    },

    clear() {
      while (live.length) end(live[0]);
      flashes?.sweep();
    },

    // something happened out here (lib/ai/population.js's SHOCK: 'shots',
    // 'blast'; a blast leaves a 'wreck'), at `at` (the parent's space: a
    // Vector3 or [x, y, z]), `size` the size of what went up
    shock(kind, at, size) {
      shocks.add(kind, at, { t: clock, size });
    },

    // what's been happening, for checking from a browser
    get shocks() {
      return shocks.list.map((s) => ({ kind: s.kind, at: [s.at.x, s.at.y, s.at.z].map((v) => +v.toFixed(2)), age: +(clock - s.t).toFixed(2) }));
    },

    // bring the next flyby (and the next everyday traffic) forward: for
    // checking from a browser
    soon(kind, cross) {
      nextFlyby = clock;
      nextAt = clock;
      forced = kind ?? null;
      forcedCross = cross;
    },

    // what's flying, for checking from a browser
    get groups() {
      return live.map((g) => ({ id: g.id, kind: g.kind, event: g.event, flyby: g.flyby, dock: g.dock, port: g.port, fade: g.fadeIn || g.fadeOut, peel: g.peel, flee: +g.flee.toFixed(2), mode: g.mode, veer: +Math.hypot(g.off.x, g.off.y, g.off.z).toFixed(2), drag: +Math.hypot(g.drag.x, g.drag.y, g.drag.z).toFixed(2), fell: Boolean(g.fell), slow: +g.slow.toFixed(2), over: +g.over.toFixed(2), runIn: +g.runIn.toFixed(1), t: +g.t.toFixed(3), alive: g.members.filter((m) => m.alive).length, offsets: g.members.map((m) => m.offset), peels: g.members.map((m) => m.peelTo), ships: g.members.filter((m) => m.alive).map((m) => m.model.group.position.toArray()), lead: g.members.find((m) => m.alive)?.model.group.position.toArray().map((v) => +v.toFixed(2)) }));
    },

    // how far the group with this id is along its flight (0 to 1: its run in,
    // its lane and its run out, so half is the lane's middle when both runs are
    // clear), or null when none flies (ended, flown its course, or cleared by a
    // change of crew); one group, not the list `groups` makes
    progress(id) {
      const g = live.find((x) => x.id === id);
      return g ? g.t : null;
    },

    // end the group with this id, its ships back in the pool (the file's own
    // end(g), as clear() does to every group); false when none flies
    end(id) {
      const g = live.find((x) => x.id === id);
      if (!g) return false;
      end(g);
      return true;
    },

    // what's flying, for the nav map: each group by its first ship still
    // flying, in the map's frame (light: no arrays, four times a second)
    get chart() {
      const out = [];
      for (const g of live) {
        const lead = g.members.find((m) => m.alive)?.model.group.position;
        if (lead) out.push({ id: g.id, kind: g.kind, x: lead.x, y: lead.y, z: lead.z });
      }
      return out;
    },

    get count() {
      return live.reduce((n, g) => n + g.members.filter((m) => m.alive).length, 0);
    },

    dispose() {
      while (live.length) end(live[0]);
      for (const list of Object.values(pool)) for (const m of list) drop(m);
      flashes?.dispose();
    },
  };
}
