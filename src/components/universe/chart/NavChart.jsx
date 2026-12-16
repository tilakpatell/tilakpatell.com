import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { destinationById } from '../nav';
import { levelOf, project, toFrame } from './projection';
import { placeMarks, placeShip, ringOn } from './place';
import { wakeDiscs } from './wake';
import { REGIONS, REGION_OF, isLive, presetOf } from './marks';
import { parseSpaceId } from '../../../lib/space/address';
import { STAGE, horizonAt, lightAt, northOf, scaleBar, shipRings, stageDust, stageFrame, stageGrid } from './stage';
import { bodyReach, paintStage } from './paint';
import { planeAngle, shipShape } from './shipShapes';
import { SHIP_RING, clearOf, glyphsOf, nameText, shipReach } from './clear';
import { shipLength } from './helm';
import ShipModel from './ShipModel';
import { useChartInk } from './useChartInk';
import { spotAt } from './spot';
import { areaMarks } from './areaMarks';
import { GROUPS, groupStates } from './groups';
import { classOf, widthOf } from './names';
import ChartTools from './ChartTools';
import { SOLAR_BODIES, SOLAR_MINOR, SOLAR_PLANETS, minorOrbitPath, solarOrbitPath } from '../solarSystem';
import { eclipticAt, longitudeOnMap, onMap, sampleBelt, sampleTrojans } from '../mainBelt';
import { heliosphereShape, sampleKuiper, sampleScattered } from '../outerSystem';
import { SUN } from '../layout';
import { CHART_WORDS } from '../words';

// The nav map's chart (NavMap.jsx keeps the header, the filters and the side
// panel, which float over it): the stage. A canvas (paint.js) of deep space
// and the plane of sectors under the focus, which has no edge: it runs on
// toward its horizon in every direction, its grid and the places on it
// fading with the distance, because the universe goes on. Every place is a
// light on its stem (up for above the ship, dashed down for below); over the
// canvas an SVG of what moves or is yours (the crew's war, the course and
// the sight on the place picked, the other pilots, the traffic close in, the
// far fights, the events going on and the ship, always: its ring and its
// shadow lying on the plane, pinned to the edge when it's off the chart);
// over that the ship itself, the one you fly as you've fitted it, in 3D on a
// canvas of its own (ShipModel.jsx; with no WebGL, or no fit to go by, its
// outline seen from above, shipShapes.js's), sized by the map's scale
// (helm.js's shipLength) with its nose the way it's heading; a click on the
// open chart sends it there (`onSail`); over that a button per place, its name on
// whichever side is clear (place.js, through chartLabels.js), and a far
// fight's, an event's and the way back's name. Names thin where places
// crowd and where the light gives out, so the chart is never a pile of
// words. The way back, Home and the places you know past the stage are
// pinned to its edge however far off; a generated place gives way to the
// hand-made ones, named after them and hidden under their names and dots
// (data-under: no light, no stem, no button till the list lights it), so
// the portfolio's places read first; only under what's drawn, a name the
// thinning leaves on or the light of a place it thinned. A live mark's name
// hides one too (a far fight's, an event's, the way back's), so no light is
// drawn on its words; an event that moves (a migration, by its lead; a
// storm front, by its middle) hides those its name passes over and shows
// them again behind it (lane 6b's evidence, "After the merge"). A live
// mark's dot hides none: a pilot, the traffic, a fight, an event or the way
// back on one only keeps its name off them. Of the Expanse only the major
// areas are named (areaMarks.js: a few in sight at any zoom, never a page of
// titles), each a wash of its colour on the plane and a name that hides no
// place; and the open plane is somewhere to go (`onSpot`: a click on it, not
// on a place and not a drag's, hands back the point under the hand, and
// NavMap.jsx sends the ship there where it's near, or picks the star system
// of the sector there. A major area's name brings its nearby systems into
// view.) Along the
// stage's foot, a bar: one strip of instruments, framed once as the HUD's
// cluster is (where the ship is, its sector and height; the chart's scale, a
// rule of a round length; how it's driven across the chart, `helmNote`,
// which a narrow stage keeps only while it says something: under way, or why
// the helm is held, `helmHeld`), and the tools beside it, one group.
// The course to the place picked carries its trip on it (`course.tag`: the
// time by the drive and the distance), where the line has room for it.
// The canvas and the ship's ring wear the HUD's skin (navmap.css's
// --nm-chart-*, read as each painting begins: paint.js's inkOf), so the chart
// is the same instrument as the cluster and the radar round it.
// Names by groups, in classes, on leaders (docs/decisions/2026-12-05-the-nav-map-names-by-groups.md):
// every hand-made place belongs to a part of space (groups.js), which is its
// name and what's in it while it's small on the page (its members lights
// with no names) and every member's name once it's big enough, never some of
// them; a name is set in its class's type (names.js: a part of space in
// spaced capitals, a place of the portfolio's on a plate with its colour at
// its edge, a generated place small and plain, an area of the Expanse wide
// and faint), so the chart reads by weight before it's read by words; and a
// hand-made place with no side free beside it is set off on a leader
// (chartLabels.js), not left off. The ship has its reach round it on the
// plane (stage.js's shipRings), and the bar a rule of a round length.
// Pure placing: what's drawn where is projection.js's (camera.js's lens),
// stage.js's and place.js's; `frame` is the stage as NavMap.jsx measured it
// (stage.js's stageFrame), `covers` the boxes of what floats over it, which
// no name goes under.

// Project the same orbit the planet follows. A minute of motion is less than
// a pixel at this scale, so a tilt or hover can reuse the samples.
let paths;
let minute;
// The volumes the Solar System is besides its orbits, as clouds of their bodies' points: the main belt and the
// Trojans (mainBelt.js), the Kuiper belt and the scattered disc (outerSystem.js), each a few thousand of its orbits'
// points, seen in three dimensions as the camera tilts; and the heliopause, the bubble's edge, as its loop in the
// ecliptic and its loop through the poles. Made once, the first time the chart shows the Solar System.
let volumes = null;
function solarVolumes() {
  if (volumes) return volumes;
  const sun = SUN.at;
  const jupiter = SOLAR_BODIES.find((b) => b.id === 'jupiter').at;
  const dots = (orbits) => orbits.map((o) => onMap(eclipticAt(o), sun));
  const loop = (dir) => Array.from({ length: 97 }, (_, k) => {
    const d = dir((k / 96) * 2 * Math.PI);
    return onMap(d.map((v) => v * heliosphereShape(d)), sun);
  });
  volumes = {
    clouds: [
      { id: 'cloud', tone: 'belt', points: dots([...sampleBelt(2600, 77), ...sampleTrojans(900, 78, longitudeOnMap(jupiter, sun))]) },
      { id: 'cloud', tone: 'kuiper', points: dots([...sampleKuiper(2400, 79), ...sampleScattered(500, 80)]) },
    ],
    loops: [loop((a) => [Math.cos(a), Math.sin(a), 0]), loop((a) => [Math.cos(a), 0, Math.sin(a)])],
  };
  return volumes;
}

function solarTracks(view, frame) {
  const now = Math.floor(SOLAR_PLANETS[0].epoch / 60);
  if (now !== minute) {
    minute = now;
    paths = [...SOLAR_PLANETS.map(({ id }) => solarOrbitPath(id)), ...SOLAR_MINOR.map(({ id }) => minorOrbitPath(id))];
  }
  // Zooming in can take the camera inside an orbit. Break the line where
  // it passes behind the eye, so no chord cuts across the visible arc.
  const tracks = [];
  for (const path of paths) {
    let arc = null;
    for (const at of path) {
      const p = project(view, at);
      if (!p.seen) {
        arc = null;
        continue;
      }
      if (!arc) tracks.push({ id: 'orbit', points: (arc = []) });
      arc.push([frame.cx + p.u * frame.r, frame.cy + p.v * frame.r]);
    }
  }
  const { clouds, loops } = solarVolumes();
  for (const c of clouds) {
    const points = [];
    for (const at of c.points) {
      const p = project(view, at);
      if (p.seen) points.push([frame.cx + p.u * frame.r, frame.cy + p.v * frame.r]);
    }
    tracks.push({ id: 'cloud', tone: c.tone, points });
  }
  for (const l of loops) {
    let arc = null;
    for (const at of l) {
      const p = project(view, at);
      if (!p.seen) {
        arc = null;
        continue;
      }
      if (!arc) tracks.push({ id: 'heliopause', points: (arc = []) });
      arc.push([frame.cx + p.u * frame.r, frame.cy + p.v * frame.r]);
    }
  }
  return tracks;
}

const NAME_H = 20; // (.navmap-name's height, and NAME_PAD its total horizontal padding)
const DEFAULT_FRAME = stageFrame();
// (the ship's own size is helm.js's shipLength: by the map's scale, a piece on the board where the map opens, a marker far out.
// shipShapes.js's outlines are HULL long; its ring is SHIP_RING at that size)
const HULL = 46;
const DOT = 6; // (chartLabels.js's dot: the least a name stands off its place's middle)
const RIDE = 0.2; // (how far over the chart's plane the 3D ship rides, of its length: its shadow lies under it)
const KNOT = 44; // (a part of space that's one name: its name stands this far off its middle at most, clear of its lights)
const RING_PX = 7; // (a part of space under this many px across the half of it is its light alone: no ring round it)
const CAPTION_SIDES = ['up', 'down']; // (an open part of space's name: over it, or under)
const OUT_UP = 70; // (navmap.css's .navmap-out: how far up from the stage's foot the way out sits, over the bar)
const TAG_ROOM = 150; // (the least length of the course, in px, that its tag is written on: shorter, it would sit on the ship or the sight)
const TAG_AT = 0.4; // (how far along the course from the ship its tag is written)
const TAG_CHAR = 7; // (navmap.css's .navmap-eta: about how wide a character of it is, in px, and its padding and border)
const TAG_PAD = 18;
// the ticks round the ship's ring, a reticle's: one every ten degrees, every third a longer one
const TICKS = Array.from({ length: 36 }, (_, i) => {
  const a = (i / 36) * Math.PI * 2;
  return { i, c: Math.cos(a), s: Math.sin(a), long: i % 3 === 0 };
});

const pct = (frame, x, y) => ({ left: `${(x / frame.w) * 100}%`, top: `${(y / frame.h) * 100}%` });
// the live marks named on the chart but no place to pick: a label each, in its own colour (navmap.css)
const LABELS = { fight: 'navmap-fightname', event: 'navmap-eventname', came: 'navmap-eventname', pod: 'navmap-eventname', wake: 'navmap-eventname' }; // (your cargo pod: marks.js's podMarks; the Maw's wake: wake.js)
const labelOnly = (mark) => Object.hasOwn(LABELS, mark.kind) && !mark.pickable;
// (the generated places give way to the hand-made core, hidden under its names and dots and every live
// mark's name, never under the dot of what moves: `over` speaks for the dots, `cover` for the names; what
// moves is marks.js's isLive. A major area of the Expanse hides none: its wash and its name are the mark,
// and the places you know stay on among them)
// (a scanned rich field, `named` (marks.js's ore marks, at most a dozen), is named as a place of the core's is:
// it's why the chart has it at all)
const yields = (mark) => mark.generated === true && mark.named !== true;
const over = (mark) => !isLive(mark) && mark.kind !== 'area';
const cover = (mark) => mark.kind !== 'area';
const minus = (n) => String(n).replace('-', '−');
const sectorName = (sector, here) => (here ? CHART_WORDS.sector(sector) : sector.map(minus).join(', '));
// Names thin out where places crowd: one within THIN px of a place already
// named (the more important first, a part of space's name before its worlds)
// keeps its light and loses its name till it's hovered, picked or lit from
// the list. So a neighbourhood seen from far off is its name and its lights,
// and its worlds' names come in as the chart closes on it.
// And one far off, where the plane's light is giving out, is a faint light
// with no name: the chart reads from the focus outward.
// The generated places give way here too (lane 6b's): every one is weighed
// after every place of the core's, however rich it is (one pinned at the
// edge too: it's named, but it thins none of the core's); one hidden under
// the core (place.js's `under`) thins nothing; and what moves (isLive: a far
// fight's name, an event's, the way back's) and the places thin only their
// own: a fight or a storm front passing a place never takes it off the
// chart, and a flare on the system picked keeps its name beside the pick's.
// quietOf(placed, keep, lightOf, first) → { quiet, heap }: the ids of the
//   places left unnamed, and of those among them that are faint or in a
//   crowd of lights (thinned by a place, not by a part of space's name: a
//   major area of the Expanse, a neighbourhood, the home system or the Curve);
//   `first` the pick and the place lit from the list, weighed before all
const THIN = 54;
const TIGHT = 12;
const ANCHOR_GAP = 30;
const AREA_GAP = 72;
const FAINT = 0.7;
const LABEL = new Set(['area', 'region']);
const GEN_MOST = 16; // (the most generated places named at once: the rest are lights till the chart closes on them, or a hover)
// (a hand-made place of the portfolio's: never thinned by a neighbour, it's set off on a leader instead)
const free = (mark) => mark.pickable === true && !yields(mark) && !isLive(mark) && parseSpaceId(mark.id) === null;
// quietOf(placed, keep, lightOf, first, { mute, captions }) → { quiet, heap }
//   mute: the members of the parts of space that are closed (their name stands for them: a light each, no name);
//   captions: the names of those that are open, over their members, which thin nothing
function quietOf(placed, keep, lightOf, first, { mute = new Set(), captions = new Set() } = {}) {
  const named = [];
  const quiet = new Set();
  const heap = new Set();
  const rank = (p) => (keep.has(p.id) ? Infinity : p.mark.priority);
  const after = (p) => (yields(p.mark) && !first.has(p.id) ? 1 : 0);
  const thins = (q, p) => {
    if (captions.has(q.id) || captions.has(p.id)) return false;
    // (a hand-made place gives way only to a name on the very spot it stands on: any further off, it's set off on a leader)
    const gap = free(p.mark) ? TIGHT : p.mark.kind === 'area' ? AREA_GAP : p.mark.kind === 'region' && q.mark.kind === 'region' ? ANCHOR_GAP : THIN;
    return isLive(q.mark) === isLive(p.mark) && Math.hypot(q.x - p.x, q.y - p.y) < gap;
  };
  let made = 0;
  for (const p of placed.filter((q) => q.mark.name && !q.under).sort((a, b) => after(a) - after(b) || rank(b) - rank(a) || (a.id < b.id ? -1 : 1))) {
    if (keep.has(p.id)) named.push(p);
    else if (mute.has(p.id)) quiet.add(p.id);
    // (the Expanse's own, past its share of names: a light with no name, never a page of them)
    else if (yields(p.mark) && !isLive(p.mark) && made >= GEN_MOST) quiet.add(p.id);
    else if (lightOf(p) < FAINT) {
      quiet.add(p.id);
      heap.add(p.id);
    } else if (named.some((q) => thins(q, p))) {
      quiet.add(p.id);
      if (named.some((q) => !LABEL.has(q.mark.kind) && thins(q, p))) heap.add(p.id);
    } else {
      named.push(p);
      if (yields(p.mark)) made += 1;
    }
  }
  return { quiet, heap };
}

export default function NavChart({ view, marks, wake = null, frame = DEFAULT_FRAME, covers = [], ship = null, shipKind = null, course = null, pick = null, here = null, hover = null, dim = null, onChoose, onGo, onRegion, onArea, onSpot = null, out = null, tools = null, readout = null, focusName = null, focusHelp = null, handlers = {}, boxRef = null, dragging = false, shipLook = null, driving = false, helmNote = null, helmHeld = false }) {
  const own = useRef(null);
  const box = boxRef ?? own;
  const canvas = useRef(null);
  const ruler = useRef(null);
  const sides = useRef(new Map()); // (the side each name had at the last painting: tried first, so a name doesn't hop as the chart moves)
  const [flatShip, setFlatShip] = useState(false); // (no WebGL for the ship's own canvas: its outline instead)
  const [fonts, setFonts] = useState(0); // (bumped once the page's fonts are in: the names' widths change)

  useLayoutEffect(() => {
    let on = true;
    document.fonts?.ready.then(() => on && setFonts((n) => n + 1));
    return () => {
      on = false;
    };
  }, []);

  // What's drawn where, worked out only when something it's worked from has changed: the map draws itself again
  // for a pick's times, a copied link, a drive chosen, and none of those moves the chart (a layout is two or three
  // placings of every name, measured in the browser's own type, and the stage painted again after it). The ship
  // by where it is and the way it points, the course by where it goes, how and what's written on it, and the way
  // out by whether there is one: all the layout reads of them, where NavMap.jsx hands over new ones each render.
  const solar = presetOf(view) === 'solar';
  const hasOut = Boolean(out);
  const hasShip = Boolean(ship);
  const [sx, sy, sz, sh] = ship ? [ship.x, ship.y, ship.z, ship.heading] : [];
  const pose = useMemo(() => (hasShip ? { x: sx, y: sy, z: sz, heading: sh } : null), [hasShip, sx, sy, sz, sh]);
  const hasCourse = Boolean(course);
  const [cx, cy, cz] = course?.to ?? [];
  const [cDrive, cTag] = course ? [course.drive, course.tag] : [];
  const way = useMemo(() => (hasCourse ? { to: [cx, cy, cz], drive: cDrive, tag: cTag } : null), [hasCourse, cx, cy, cz, cDrive, cTag]);
  const ink = useChartInk(box);
  const laid = useMemo(() => {
    const ship = pose;
    const course = way;
    const level = levelOf(view.range);
    const pitched = view.pitch > 0 || view.yaw !== 0;
    const flat = Math.max(0.3, Math.cos(view.pitch));
    const shipAt = ship ? placeShip(view, ship, frame) : null;
    const edgeShip = shipAt?.edge === true;
    const shipMesh = Boolean(shipLook) && !flatShip && !edgeShip;
    const hull = shipShape(shipKind);
    const shipLong = edgeShip || solar ? 16 : shipLength(view.range, frame.r);
    const shipScale = shipLong / HULL;
    const ring = edgeShip || solar ? 12 : Math.max(18, SHIP_RING * shipScale);
    const turn = ship ? planeAngle(ship.heading, view.yaw) : 0;
    // (the box round the ship that names keep off and the plane's writing goes round: its ring, or its hull where that's longer)
    const shipBox = shipAt ? { x: shipAt.x, y: shipAt.y, r: edgeShip ? ring : Math.max(ring, shipReach(shipScale) * (shipMesh ? 0.8 : 1)) } : null;
    const [fx, , fz] = view.focus;
    // (how bright a place is for how far across it is from the focus: the plane's own light there)
    const lightOf = (p) => lightAt(Math.hypot(p.mark.at[0] - fx, p.mark.at[2] - fz) / view.range);
    // the parts of space, each open or closed by its size on the page (groups.js)
    const states = groupStates(view, frame);
    const openOf = (id) => states.get(id)?.open === true;
    // (the way home, from anywhere: the Home system's name where the Core is open round it, the Core's where it's
    // one name; close in on the Home system itself, the sun and the stations say it)
    const wayHome = openOf('chart:home') && Math.hypot(fx, fz) <= view.range ? null : openOf('chart:core') ? 'chart:home' : 'chart:core';
    // what the chart never lets go of: the place picked or lit from the list, Home, and lane 6b's pinned
    const kept = new Set([pick, hover].filter(Boolean));
    if (!solar) {
      if (wayHome) kept.add(wayHome);
      for (const m of marks) if (m.kind === 'came' || m.pinned === true) kept.add(m.id);
    }
    // (a part of space's name is on the chart while its group says so; one that's open is a caption over its members)
    const grouped = (m) => m.kind !== 'region' || !states.has(m.id) || states.get(m.id).shown || kept.has(m.id);
    // (over them, so only where its middle is on the stage: held at the edge, far off, it's a name and the way to it)
    const inSight = (m) => {
      const p = project(view, m.at);
      return p.inside && !toFrame(frame, [p.u, p.v]).edge;
    };
    const captions = new Set(marks.filter((m) => m.kind === 'region' && openOf(m.id) && inSight(m)).map((m) => m.id));
    // (and the members of one that's closed are its lights: no names, till one is picked or lit from the list)
    const mute = solar ? new Set() : new Set(marks.filter((m) => m.kind !== 'region' && m.group && !openOf(m.group) && !kept.has(m.id)).map((m) => m.id));
    // There's no rim to hold a place at: space goes on, and a place is on the
    // chart where it's drawn on the stage, in the part the panels leave clear,
    // or it isn't on it (but for the kept, held at the edge).
    const onStage = (m) => kept.has(m.id) || inSight(m);
    // (the Expanse's major areas in sight, a few at any zoom: areaMarks.js; a hundred hashes, the blocks' picks kept)
    // A specific orbital view. Keep the eight names legible even during conjunctions.
    // The Moon resolves in the Earth view or when picked from the list.
    const shown = solar ? marks.filter((m) => kept.has(m.id) || (m.solar && m.id !== 'moon' && inSight(m))) : [...marks, ...areaMarks(view)].filter((m) => grouped(m) && onStage(m));
    if (solar) for (const m of shown) kept.add(m.id);
    // (a part of space held at the stage's edge, far off: an arrow beside its name says which way it lies)
    const towards = (mark, p) => mark.kind === 'region' && p?.edge === true;
    // how wide each name is, set in its class's type (names.js): the browser's own measure, a guess with no canvas
    const width = (() => {
      const el = box.current;
      const g = el ? (ruler.current ??= document.createElement('canvas').getContext('2d')) : null;
      const root = g ? parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 : 16;
      const family = g ? getComputedStyle(el).fontFamily : '';
      const text = g
        ? (t, type) => {
            g.font = `${type.weight} ${type.rem * root}px ${family}`;
            return g.measureText(t).width;
          }
        : null;
      return (mark, p) => widthOf(mark, { caption: captions.has(mark.id), toward: towards(mark, p), root, text });
    })();
    const courseAt = course && shipAt ? toFrame(frame, (({ u, v }) => [u, v])(project(view, course.to)), { pin: true }) : null;
    // (the trip, written on the course two fifths of the way from the ship, nearer it than the crowd round the place:
    // only where the line is long enough that it sits clear of both ends; the names keep off it as off a panel)
    const tagAt = courseAt && course.tag && Math.hypot(courseAt.x - shipAt.x, courseAt.y - shipAt.y) >= TAG_ROOM ? { x: shipAt.x + (courseAt.x - shipAt.x) * TAG_AT, y: shipAt.y + (courseAt.y - shipAt.y) * TAG_AT } : null;
    const tagHalf = tagAt ? (course.tag.length * TAG_CHAR + TAG_PAD) / 2 : 0;
    const tagBox = tagAt ? { x0: tagAt.x - tagHalf, y0: tagAt.y - NAME_H / 2, x1: tagAt.x + tagHalf, y1: tagAt.y + NAME_H / 2 } : null;
    const options = {
      level,
      // (home is always on the chart: at the edge, the way back, when it's far; close in on it, the sun says it)
      keep: [pick, hover, kept.has('chart:home') ? 'chart:home' : null],
      // (the way back after a wormhole's throw, and the nearest places you know, at the edge however far off)
      pin: [...kept].filter((id) => id !== pick && id !== hover && id !== 'chart:home'),
      yields,
      over,
      cover,
      text: nameText,
      width,
      height: NAME_H,
      // (a hand-made place with no side free is set off on a leader; a part of space's name too, which the ship may be on)
      lead: (mark) => free(mark) || (mark.kind === 'region' && !captions.has(mark.id)),
      prefer: sides.current,
      quiet: mute,
      // (a station or a world drawn at its own size, close in: its name stands off its edge, not on it)
      // (and the caption of a part of space that's open stands over all of it, or under it)
      // (a part of space that's one name stands clear of its lights, as far as its ring where that's small)
      radius: (p) => (p.mark.kind === 'area' || captions.has(p.id) ? 0 : p.mark.kind === 'region' && states.has(p.id) ? Math.max(DOT, Math.min(states.get(p.id).px, KNOT) + 2) : Math.max(DOT, bodyReach(p.mark, p.size))),
      reach: (p) => (captions.has(p.id) ? Math.max(DOT, states.get(p.id).px * flat + 10) : null),
      sidesFor: (mark) => (captions.has(mark.id) ? CAPTION_SIDES : null),
      avoid: shipBox ? [shipBox] : [],
      obstacles: [...covers, ...(hasOut ? [{ x0: frame.cx - 95, y0: frame.h - OUT_UP - 34, x1: frame.cx + 95, y1: frame.h - OUT_UP }] : []), ...(tagBox ? [tagBox] : [])],
    };
    // Placed twice: once for where everything is, which says whose names thin
    // out; then with those names left off, so a part of space's name has its
    // sides free of the worlds it stands for (their lights are the canvas's,
    // drawn under it), and a generated place is under only a name that shows
    // or a light (place.js's `quiet`). One the first found under a name that's
    // thinned or has moved to its other side is back on the chart, so it's
    // weighed again with the rest, and placed again: once at most, since whose
    // names show is the core's and what moves' alone, which no generated place
    // thins.
    const first = new Set([pick, hover].filter(Boolean));
    const all = placeMarks(view, shown, frame, options);
    let { quiet, heap } = quietOf(all, kept, lightOf, first, { mute, captions });
    const again = () => new Map(placeMarks(view, shown, frame, { ...options, quiet }).map((p) => [p.id, p]));
    let named = again();
    if (all.some((p) => named.get(p.id).under !== p.under)) {
      ({ quiet, heap } = quietOf(all.map((p) => ({ ...p, under: named.get(p.id).under })), kept, lightOf, first, { mute, captions }));
      named = again();
    }
    // A generated place in a crowd isn't drawn at all till the chart is close
    // enough for it to stand apart: a system's planets are a few thousand
    // units from one another, and on a true scale a sector across they'd be a
    // heap of lights on one spot. So from far out the chart shows the few with
    // room, far apart, and the rest come in one by one as it closes on them.
    // (A hand-made place in a crowd keeps a small light: it's one of the portfolio's. And a generated one
    // thinned only by a part of space's name is no crowd: it keeps its light, as the core's worlds do.)
    const crowded = (p) => heap.has(p.id) && p.mark.named !== true && (p.mark.generated === true || parseSpaceId(p.mark.id) !== null);
    // (one unnamed keeps the side the first placing gave it, where a hover shows its name)
    const placed = all.filter((p) => !crowded(p)).map((p) => (quiet.has(p.id) ? { ...p, side: null, under: named.get(p.id).under } : named.get(p.id)));
    const listed = placed.filter((p) => p.mark.pickable || REGION_OF[p.id] || labelOnly(p.mark) || p.mark.kind === 'area');
    // the rings round the home system, the belt and the Curve, where the plane's light reaches them
    // (and round each part of space that's one name, as far as it reaches: what the name stands for)
    const lit = (centre, radius) => Math.hypot(centre[0] - fx, centre[2] - fz) + radius < STAGE.far * 0.6 * view.range;
    const ringAt = (id, centre, radius) => ({ id, points: ringOn(view, centre, radius).map(([u, v]) => [frame.cx + u * frame.r, frame.cy + v * frame.r]) });
    const regions = solar ? solarTracks(view, frame) : [
      ...REGIONS.filter((r) => r.id === 'belt' && r.levels.includes(level) && lit(r.centre, r.radius)).map((r) => ringAt(r.id, r.centre, r.radius)),
      ...GROUPS.filter((g) => states.get(g.id).shown && !openOf(g.id) && states.get(g.id).px >= RING_PX && lit(g.at, g.radius)).map((g) => ringAt(g.id === 'chart:home' ? 'home' : 'group', g.at, g.radius)),
    ];
    // (the Maw's wake: its discs where any of one is in the light, filled as one shape: wake.js)
    const near = solar ? [] : wakeDiscs(wake).filter((c) => Math.hypot(c[0] - fx, c[2] - fz) - wake.r < STAGE.far * 0.6 * view.range);
    if (near.length) regions.push({ id: 'wake', discs: near.map((c) => ringOn(view, c, wake.r, 24).map(([u, v]) => [frame.cx + u * frame.r, frame.cy + v * frame.r])) });
    // the ship's reach on the plane: a ring or two round it at round distances, each saying how far
    const rings = !solar && shipAt && !edgeShip && ship ? shipRings(view, frame, ship).map((r) => ({ ...r, text: CHART_WORDS.scale(r) })) : [];
    const rule = scaleBar(view.range, frame.r);
    // (and which of the page's fonts the names were measured in: none yet, or all of them)
    return { level, pitched, flat, shipAt, edgeShip, shipMesh, hull, shipLong, shipScale, ring, turn, shipBox, lightOf, captions, towards, width, courseAt, tagAt, tagBox, quiet, placed, listed, regions, rings, rule, fonts };
  }, [box, view, solar, marks, wake, frame, covers, pose, way, shipKind, shipLook, flatShip, pick, hover, hasOut, fonts]);
  const { level, pitched, flat, shipAt, edgeShip, shipMesh, hull, shipLong, shipScale, ring, turn, captions, towards, courseAt, tagAt, placed, listed, rule } = laid;
  const picked = pick ? placed.find((p) => p.id === pick) : null;

  // the stage, painted again whenever anything on it has moved (never on a frame of its own: what moves by itself is
  // the SVG's), and only then: a layout the same as the last, in the same ink, is the same picture
  useLayoutEffect(() => {
    if (!ink) return; // (till the skin's ink is read: useChartInk.js, a moment later in the same commit)
    const { level, quiet, regions, rings, captions, placed, shipBox, width, lightOf, tagBox } = laid;
    // (the names' boxes, as wide as they show, the ship's, and what floats over the stage: what's written on the plane keeps clear of them)
    const clear = [...clearOf(placed, shipBox, { width, height: NAME_H }), ...covers, ...(tagBox ? [tagBox] : [])];
    sides.current = new Map(placed.filter((p) => p.side).map((p) => [p.id, p.side]));
    // (a major area lies on the plane as a wash of its colour, as wide as it is: areaMarks.js's reach, through placed.size)
    // (in the chart's ink, the HUD's skin's where it wears one: useChartInk.js, which reads it again as the skin changes)
    paintStage(canvas.current, { frame, view, grid: solar ? { cells: [], lines: [] } : stageGrid(view, frame), dust: stageDust(view, frame), level, minor: quiet, regions, rings, captions, placed, dim, clear, horizon: horizonAt(view, frame), north: northOf(view), lightOf, sectorName, ink });
  }, [laid, frame, view, solar, covers, dim, ink]);

  // a click on the open plane, on no place, tool or way out (a drag's click never gets here: useChartView.js
  // swallows it; nor a keyboard's, which has no point under it): the spot under the hand, for NavMap.jsx to send
  // the ship to or to pick the sector of
  const spotClick = (e) => {
    if (e.detail === 0 || (e.target instanceof Element && e.target.closest('button, a, .navmap-place'))) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (!(r.width > 0) || !(r.height > 0)) return;
    const spot = spotAt(view, frame, [((e.clientX - r.left) / r.width) * frame.w, ((e.clientY - r.top) / r.height) * frame.h]);
    if (spot) onSpot(spot);
  };
  const openRegion = (e, open, target) => {
    if (e.detail === 0) box.current?.focus({ preventScroll: true });
    open?.(target);
  };

  return (
    <div className="navmap-stage">
      {/* (data-focus: where the focus is drawn, in the stage's pixels: the browser checks measure the ship from it;
          data-range: how far a hand's width reaches, which they wait on a zoom by) */}
      <div ref={box} className="navmap-chart" role="region" aria-label={CHART_WORDS.tools} tabIndex={-1} data-level={level} data-solar={solar || undefined} data-pitched={pitched || undefined} data-dragging={dragging || undefined} data-focus={`${+frame.cx.toFixed(1)},${+frame.cy.toFixed(1)}`} data-range={Math.round(view.range)} data-driving={driving || undefined} data-spot={onSpot ? '' : undefined} {...handlers} onClick={onSpot ? spotClick : undefined}>
        <canvas ref={canvas} className="navmap-canvas" aria-hidden="true" />
        <svg className="navmap-svg" viewBox={`0 0 ${frame.w} ${frame.h}`} preserveAspectRatio="none" aria-hidden="true">
          {courseAt && <line x1={shipAt.x} y1={shipAt.y} x2={courseAt.x} y2={courseAt.y} className="navmap-course" data-drive={course.drive ?? 'plot'} />}
          {/* (the point the helm is flying itself to, clicked on the open chart: a ring where its course ends) */}
          {courseAt && course.drive === 'helm' && <circle cx={courseAt.x} cy={courseAt.y} r="6" className="navmap-helm-goal" />}
          {/* a name set off from a crowd: its leader, from its place to it, in the place's colour */}
          {placed
            .filter((p) => p.lead && p.side === 'lead' && !p.under)
            .map((p) => (
              <line key={`lead:${p.id}`} className="navmap-leader" x1={+(p.x + p.lead.x0).toFixed(1)} y1={+(p.y + p.lead.y0).toFixed(1)} x2={+(p.x + p.lead.x1).toFixed(1)} y2={+(p.y + p.lead.y1).toFixed(1)} style={{ stroke: p.mark.color }} data-dim={dim?.has(p.id) || undefined} />
            ))}
          {/* the sight on the place picked */}
          {picked && (
            <g transform={`translate(${+picked.x.toFixed(2)} ${+picked.y.toFixed(2)})`} className="navmap-sight">
              <path d="M-15 -8 V-15 H-8 M8 -15 H15 V-8 M15 8 V15 H8 M-8 15 H-15 V8" />
            </g>
          )}
          {placed
            .filter((p) => p.mark.kind === 'pilot')
            .map((p) => (
              <rect key={p.id} x={p.x - 4} y={p.y - 4} width="8" height="8" className="navmap-pilot" transform={`rotate(45 ${p.x} ${p.y})`} />
            ))}
          {placed
            .filter((p) => p.mark.shape === 'traffic')
            .map((p) => (
              <circle key={p.id} cx={p.x} cy={p.y} r="2.5" className="navmap-traffic" />
            ))}
          {/* the hunters after you: a small chevron each, pointed down at where it is */}
          {placed
            .filter((p) => p.mark.shape === 'hunter')
            .map((p) => (
              <path key={p.id} d={`M${+(p.x - 5).toFixed(1)} ${+(p.y - 4).toFixed(1)} L${+p.x.toFixed(1)} ${+(p.y + 3).toFixed(1)} L${+(p.x + 5).toFixed(1)} ${+(p.y - 4).toFixed(1)}`} className="navmap-hunter" />
            ))}
          {placed
            .filter((p) => p.mark.kind === 'fight')
            .map((p) => (
              <g key={p.id} transform={`translate(${p.x} ${p.y})`} className="navmap-fight">
                <circle r="9" className="navmap-fight-ring" />
                <path d="M-4 -4 L4 4 M4 -4 L-4 4" />
              </g>
            ))}
          {placed
            .filter((p) => p.mark.shape === 'event')
            .map((p) => (
              <g key={p.id} transform={`translate(${p.x} ${p.y})`} className="navmap-event">
                <circle r="10" className="navmap-event-ring" />
                <circle r="3" />
              </g>
            ))}
          {shipAt && (
            <g transform={`translate(${+shipAt.x.toFixed(2)} ${+shipAt.y.toFixed(2)})`} className="navmap-ship" data-ship={shipKind ?? 'plain'} data-edge={shipAt.edge || undefined} data-model={shipMesh ? '3d' : undefined} data-driving={driving || undefined}>
              {/* (its ring lies on the plane, so it flattens as the chart tips; with it, under the 3D ship, its shadow) */}
              <g transform={`scale(1 ${+flat.toFixed(3)})`}>
                <circle r={+ring.toFixed(1)} className="navmap-ship-halo" />
                <circle r={+ring.toFixed(1)} className="navmap-ship-ring" />
                {/* (a reticle round it, the HUD radar's: ticks every ten degrees, lying on the plane with the ring) */}
                {!edgeShip && !solar && (
                  <path
                    className="navmap-ship-ticks"
                    d={TICKS.map(({ c, s: n, long }) => {
                      const a = ring + 2;
                      const b = ring + (long ? 7 : 4);
                      return `M${+(c * a).toFixed(1)} ${+(n * a).toFixed(1)}L${+(c * b).toFixed(1)} ${+(n * b).toFixed(1)}`;
                    }).join('')}
                  />
                )}
                {shipMesh && <ellipse rx={+(shipLong * 0.42).toFixed(1)} ry={+(shipLong * 0.3).toFixed(1)} className="navmap-ship-shadow" />}
              </g>
              {/* (the ship lies on it too, turning in the plane's own turn; it flattens by half as much as the plane does, so it still reads as itself seen from low over it) */}
              <g transform={`scale(1 ${+Math.sqrt(flat).toFixed(3)})`}>
                <g transform={`rotate(${+turn.toFixed(2)}) scale(${+shipScale.toFixed(3)})`}>
                  {!edgeShip && !solar && <path d="M12 0 L62 -17 A64 64 0 0 1 62 17 Z" className="navmap-ship-beam" />}
                  {/* (under way across the chart: its wake, back along the way it came) */}
                  {driving && !edgeShip && <path d="M-14 -5 L-74 0 L-14 5 Z" className="navmap-ship-wake" />}
                  {!shipMesh && (
                    <>
                      {hull.engines.map(([x, y]) => (
                        <circle key={`${x},${y}`} cx={x} cy={y} r="3.2" className="navmap-ship-engine" />
                      ))}
                      <path d={hull.hull} className="navmap-ship-hull" />
                      <path d={hull.trim} className="navmap-ship-trim" />
                    </>
                  )}
                </g>
              </g>
            </g>
          )}
        </svg>
        {/* the ship itself, the one you fly as you've fitted it (ShipModel.jsx), riding a little over its shadow */}
        {shipAt && shipMesh && <ShipModel look={shipLook} x={shipAt.x} y={shipAt.y - shipLong * RIDE * Math.sin(view.pitch)} length={shipLong} angle={turn} pitch={view.pitch} bank={ship.bank ?? 0} driving={driving} onFail={() => setFlatShip(true)} />}
        {tagAt && (
          <span className="navmap-eta" style={pct(frame, tagAt.x, tagAt.y)} data-drive={course.drive ?? 'plot'} aria-hidden="true">
            {course.tag}
          </span>
        )}
        <ul className="navmap-places" aria-label="Places">
          {listed.map((p) => {
            const { mark } = p;
            const off = p.side === null || undefined;
            const region = REGION_OF[mark.id];
            const area = mark.kind === 'area';
            // (a generated place under the core's names or dots, or a live mark's name, gives way, hidden: its li
            // stays, empty, till the list lights it, which keeps it on the chart and so never under; the dots
            // of what moves hide none. Regions and areas are picked by their labels, so need no hidden hit area.)
            const hidden = p.under || (off && (Boolean(region) || area));
            const caption = captions.has(mark.id);
            const name = hidden ? null : (
              <span className="navmap-name" data-off={off}>
                {towards(mark, p) ? <i className="navmap-toward" aria-hidden="true" style={{ rotate: `${Math.round((Math.atan2(p.y - frame.cy, p.x - frame.cx) * 180) / Math.PI)}deg` }} /> : null}
                {mark.name}
                {/* (a part of space that's one name: what's in it, beside it) */}
                {region && !caption && mark.sub && !p.edge ? <small className="navmap-sub">{mark.sub}</small> : null}
                {mark.tags?.length ? (
                  <small className="navmap-tags" aria-hidden="true">
                    {' '}
                    {glyphsOf(mark)}
                  </small>
                ) : null}
              </span>
            );
            const d = destinationById(mark.id);
            // (a generated place's type is its own: nav.js has no destination for it; the way back's is its name alone)
            const type = d?.type ?? mark.type ?? (mark.kind === 'came' ? '' : mark.kind);
            const stem = Math.hypot(p.x - p.footX, p.y - p.footY) >= 1.5 ? (p.y < p.footY ? 'up' : 'down') : undefined;
            return (
              <li key={mark.id} data-id={mark.id} style={{ ...pct(frame, p.x, p.y), '--c': mark.color, '--lx': `${p.dx}px`, '--ly': `${p.dy}px` }} data-kind={mark.kind === 'moon' ? 'world' : mark.kind} data-class={classOf(mark)} data-ore={mark.named === true || undefined} data-caption={caption || undefined} data-side={p.side ?? undefined} data-stem={stem} data-quiet={off} data-under={p.under || undefined} data-dim={dim?.has(mark.id) || undefined} data-hover={hover === mark.id || undefined} data-pick={pick === mark.id || undefined} aria-hidden={hidden || undefined}>
                {hidden ? null : labelOnly(mark) ? (
                  <span className={`navmap-place ${LABELS[mark.kind]}`}>{name}</span>
                ) : area ? (
                  onArea ? (
                    <button type="button" className="navmap-place navmap-region-btn navmap-area" title={CHART_WORDS.exploreArea} onClick={(e) => openRegion(e, onArea, mark.at)}>
                      {name}
                    </button>
                  ) : (
                    <span className="navmap-place navmap-region-btn navmap-area">{name}</span>
                  )
                ) : region ? (
                  <button type="button" className="navmap-place navmap-region-btn" onClick={(e) => openRegion(e, onRegion, region)}>
                    {name}
                  </button>
                ) : (
                  <button type="button" className="navmap-place" aria-pressed={pick === mark.id} aria-current={here === mark.id ? 'location' : undefined} aria-label={`${mark.name}${type ? `, ${type}` : ''}${mark.tags?.length ? `, ${mark.tags.map((t) => CHART_WORDS.tags[t] ?? t).join(', ')}` : ''}${here === mark.id ? ', you’re here' : ''}`} onClick={() => onChoose?.(mark.id)} onDoubleClick={() => onGo?.(mark.id)}>
                    <span className="navmap-dot" aria-hidden="true" />
                    {name}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {out && (
          <button type="button" className="navmap-out" style={{ left: `${frame.cx}px` }} onClick={out.onClick}>
            {out.icon} {out.label}
          </button>
        )}
      </div>
      {(readout || tools) && (
        <div className="navmap-bar">
          {/* one strip of instruments: where the ship is, the chart's scale, and how the ship is driven on it */}
          <div className="navmap-strip">
            {readout && <p className="navmap-readout">{readout}</p>}
            <p className="navmap-readout navmap-scale">
              <strong>{solar ? focusName : CHART_WORDS.levels[level]}</strong>
              {!solar && focusName && <span> · {focusName}</span>}
              {/* the chart's scale: a rule of a round length, as long on the page as that is at the focus */}
              <span className="navmap-rule" data-px={Math.round(rule.px)}>
                <i aria-hidden="true" style={{ width: `${Math.round(rule.px)}px` }} />
                {CHART_WORDS.scale(rule)}
              </span>
              {focusHelp && <small className="navmap-focus-help">{focusHelp}</small>}
            </p>
            {/* the helm: how the ship is driven on the chart, or why it can't be */}
            {helmNote && (
              <p className="navmap-readout navmap-helm" data-driving={driving || undefined} data-held={(!driving && helmHeld) || undefined}>
                {driving ? CHART_WORDS.helm.under : helmNote}
              </p>
            )}
          </div>
          {tools && <ChartTools {...tools} />}
        </div>
      )}
    </div>
  );
}
