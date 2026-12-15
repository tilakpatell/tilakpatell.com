import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiArrowLeftLine, RiArrowRightLine, RiCloseLine, RiEyeLine, RiFlashlightFill, RiLinkM, RiListUnordered, RiRadarLine, RiRocket2Fill, RiRouteLine, RiSearchLine, RiSpeedUpFill } from 'react-icons/ri';
import { CHART_VIEWS, DESTINATIONS, DRIVES, KINDS, destinationById, distanceTo, driveById, formatDistance, formatTime, goalOf, legOf, parkFor, speedWord } from './nav';
import { mapSectorOf } from './layout';
import { sectorAt, sectorKey } from '../../lib/space/address';
import { familyOf } from '../../lib/space/families';
import { LENGTH } from './scale';
import { STAGE, solarFrame } from './chart/stage';
import { levelOf } from './chart/projection';
import { areaView } from './chart/areaMarks';
import { HAND_MARKS, SOLAR_ORDER, fanMarks, liveMarks, navOpen, presetOf, presetView, shipView } from './chart/marks';
import { chartRow, generatedMarks, mergeMarks } from './chart/generated';
import { wakeMark } from './chart/wake';
import { cameraGoes, dimOf, familyView, firstPick, groupsOf, holderLine, lawLines, listOf, markFor, pickedOf, timesFor } from './chart/navList';
import { useCharted } from './chart/useCharted';
import { useWide } from './chart/useWide';
import { canonicalPlace, isPlaceId } from './places/ids';
import { spotNear, spotPick, spotRow } from './chart/spot';
import { chartKey } from './chart/input';
import { useChartView } from './chart/useChartView';
import { useStageFrame } from './chart/useStageFrame';
import { useHelm } from './chart/useHelm';
import { KEPT_KEY, keptTurn, withTurn } from './chart/kept';
import { berthsOf } from './chart/helm';
import { whereKey } from './chart/whereKey';
import { regionOf } from './regionOf';
import { SHIP_KEY, parseShip } from './crews';
import { local, useMediaQuery } from '../../lib/hooks';
import NavChart from './chart/NavChart';
import HomeOffer from './chart/HomeOffer';
import { CHART_WORDS, FLY_PAST, JAMMED, NAV, PICK_A_SHIP, jumpState } from './words';
import './navmap.css';

// The nav map: the whole universe from straight above, the way the galaxy's
// holotable shows the galaxy (galaxy/HoloMap.jsx). Every station, world and
// wonder, where you are and which way you're pointing, the other pilots
// online, and the course to wherever's picked. Pick a place (on the chart,
// or from the list: filter it, or search it by name), then a drive, each
// with how long it'd take from here, run on the ship's own physics (nav.js):
//   Hyperspeed   a jump to lightspeed, out parked at it
//   Super speed  the autopilot on 3× the pulse drive
//   Cruise       the pulse drive as it comes
// and go. The drive picked is kept, and it's how picking a place anywhere
// on the map goes too. A world or a station can be gone straight into, too.
// With no ship, the camera takes you to a station or a world (the trip
// times need a ship). The whole universe on a root scale (the home system
// opens up, the far worlds still fit), or the home system alone; or
// the Rick and Morty sector, round its own middle (it opens on the sector the
// ship's in). A place in the other sector is gone to through the portal
// between them, and its course is drawn to that portal.
//
// The ship is driven on it too (chart/helm.js, chart/useHelm.js): W A S D or
// the arrows take it across the chart, a click on the open chart sends it
// there, and where it comes to rest the scene puts it (`onHelm`, scene.js's
// moveTo), parked at a place when it stopped beside one, whose card comes up.
// It's the jump drive worked by hand, so it's held when the jump is.
//
// Drawn into <body> over everything, as a dialog. The chart is
// chart/NavChart.jsx, and it's the dialog's whole ground: a star chart seen
// through a camera (chart/camera.js), the sectors a grid on a plane running
// off into the dark, the header, the filters and the side panel floating
// over it on glass (chart/useStageFrame.js measures what they leave clear).
// The dialog fills the window, and the chart's last tool puts the side panel
// away so the chart has all of it (`wide`), till a place is picked or searched
// for, a kind chosen or the list shown (chart/useWide.js). The ship
// on it is the one you fly, in its paint (`fit`: its loadout, the page's), the real model on a
// canvas of its own (chart/ShipModel.jsx, chart/shipView.js); its flat outline, chart/shipShapes.js, with no WebGL.
// It's centred on the ship wherever it is, zoomed from a
// system out to everything (the wheel, a pinch, + − 0, its buttons), moved
// by a drag, tilted and turned by a Shift- or right-drag or two fingers,
// every place on a stem from the ship's level, with a button per place
// (Tab through, Enter to pick, Enter again to go). Each name sits on
// whichever side of its dot is clear (chartLabels.js); one with no room
// shows on a hover or a pick. `where()` is the scene's (scene.js), read a
// few times a second while it's open.
// On a phone it opens on the list, the places by kind, with the chart a tap
// away: a chart a phone wide has no room for every name or every finger.
// Flying, it's the flight menu's Map tab instead (`embedded`: drawn in
// place, the tab's whole body, the menu's frame its frame): no dialog of its
// own, so no cross, no focus taken and no Escape, which are the menu's.
//
// The generated places, out in the endless universe, are the scene's: the
// map asks its chart (the handle's `chart`, chart/useCharted.js) for those
// in view and the ones you know, at most once a second and again on a real
// move or a search, and has light rows back (chart/generated.js), never a
// sector. They're drawn under the hand-made places, listed after them (the
// nearest first, then the ones you know, then the planets round the ship:
// chart/navList.js), searched by name, type or id, and picked and gone to
// like any other place. One the scene hasn't found yet shows its name and
// type, plotting a course, while its sector is fetched once (`fetchPlace`);
// while the search box holds a query and the scene is still finding places
// you know, the list says so. Every time and distance goes through the
// scene's lookup (`look`, which never fetches), and a long trip is timed by
// lane 3's formula, never flown; a place the lookup hasn't got is timed "—".
// With no scene there are none.
// The generated planets round the ship come with where() too (`generated`,
// places/genMarks.js, through chart/marks.js's liveMarks), each in its own
// look's colour with its traits' tags: a planet the chart's answer has as
// well is one mark, where()'s, which gives way to the core as every
// generated place does.
// The Expanse goes on for ever, so only its major areas have names on the
// chart (chart/areaMarks.js: a few in sight at any zoom) and the open plane
// is what's picked. A click on no place picks the star system of the sector
// under the hand (chart/spot.js), a card and a sight like any place's, its
// course plotted while the scene finds it. A major area's name opens a
// closer chart of the area and its systems.

const ICONS = { hyper: RiFlashlightFill, super: RiSpeedUpFill, cruise: RiRocket2Fill };
// a phone's width (the stylesheet's own): the list first, the chart a tap away
const NARROW = '(max-width: 820px)';
const narrowNow = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.(NARROW).matches);
const WHY = { interdicted: JAMMED.short, charging: 'Charging' };
// where the ship is, under the chart: its sector and how far above or below the disc
const readoutOf = (ship) => (ship ? `${CHART_WORDS.sector(sectorAt(ship.x, ship.y ?? 0, ship.z))} · ${CHART_WORDS.height(formatDistance(Math.abs(ship.y ?? 0)), Math.abs(ship.y ?? 0) < LENGTH ? 0 : Math.sign(ship.y))}` : null);
const sectorOfShip = (ship) => (ship ? mapSectorOf(ship.x, ship.y ?? 0, ship.z) : 'main');
const NO_LOOK = Object.freeze({}); // (no scene: the hand-made places alone)
const NO_MARKS = Object.freeze([]);
// what the helm can stop beside and park at: every hand-made place but a star system (they sit at the gate) and
// a portal (its berth is its middle, and through it: that's a trip, not a stop)
const BERTHS = DESTINATIONS.filter((d) => d.kind !== 'system' && d.type !== 'Portal');

export default function NavMap({ where, drive, onDrive, selected = null, live = false, onTravel, onEnter, onWhole, onTour, onClose, onHelm = null, fit = null, chart: sceneChart = null, look = null, fetchPlace = null, embedded = false }) {
  // (the scene's lookup, for anything that parks or times: it never fetches)
  const lookup = look ?? NO_LOOK;
  const lookRef = useRef(lookup);
  lookRef.current = lookup;
  const [now, setNow] = useState(() => where?.() ?? null);
  // (where() read four times a second, and taken only when it says something the map shows: the same ship in the
  // same place gave a new object every time, and the whole map was laid out and painted again for it)
  const nowKey = useRef(null);
  nowKey.current ??= whereKey(now);
  const readWhere = useCallback(() => {
    if (!where) return;
    const w = where();
    const k = whereKey(w);
    if (k === nowKey.current) return;
    nowKey.current = k;
    setNow(w);
  }, [where]);
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(null); // the Expanse sector opened from an area label
  // (what the page has picked, a hand-made place or a generated one, unless that's where the ship is already)
  const [pick, setPick] = useState(() => firstPick(selected, { look: lookup, now }));
  const [times, setTimes] = useState({});
  const [copied, setCopied] = useState(null); // the place whose link was just copied
  // At home show the planets round the Sun, even on a portrait tablet.
  // Elsewhere show the ship and its surroundings. Keep the last camera turn.
  const [open] = useState(() => withTurn(navOpen(now?.ship, selected), local.get(KEPT_KEY)));
  const [mode, setMode] = useState(() => (narrowNow() && !(open.solar && window.matchMedia('(min-width: 600px)').matches) ? 'list' : 'chart'));
  const coarse = useMediaQuery('(pointer: coarse)'); // (a touch screen: the helm's word says a tap, not keys)
  // the chart given the whole dialog, the side panel put away (a pick, a search, a kind or the list brings it
  // back: they speak only there, and a place you know off the chart's ask lights nothing on it)
  const [wide, setWide] = useWide({ pick, query, kind, mode });
  // (whose ship it is, as the page keeps it: the chart draws that ship; it can't change while the map is up)
  const [shipKind] = useState(() => parseShip(local.get(SHIP_KEY)));
  const [hover, setHover] = useState(null); // the place whose row in the list is under the pointer, lit on the chart
  const box = useRef(null);
  const side = useRef(null);
  const close = useRef(null);
  const search = useRef(null);
  const { frame: stage, covers } = useStageFrame(box, mode, wide);
  // the helm: the ship driven across the chart, put by the scene where it comes to rest (and its card up, parked at a place)
  const viewRef = useRef(open);
  const frameRef = useRef(stage);
  const realSector = sectorOfShip(now?.ship);
  const chartedRows = useRef([]); // (the generated places the chart has, for the helm to stop beside: set below, once they're had)
  const helm = useHelm({
    boxRef: box,
    viewRef,
    frameRef,
    now,
    // (the other sector of the map is the portal's to reach: the helm stops at the Curve's edge)
    fence: (x, z) => mapSectorOf(x, now?.ship?.y ?? 0, z) === realSector,
    // (the hand-made places, and the generated ones the chart has: helm.js's berthsOf, never a system)
    places: () => [...BERTHS.filter((d) => d.sector === realSector), ...berthsOf(chartedRows.current, realSector, mapSectorOf)],
    berth: (id, from) => parkFor(id, from, lookRef.current),
    onMove: (pose, id) => {
      if (!onHelm?.(pose)) return false;
      if (id) setPick(id);
      readWhere();
      return true;
    },
  });
  // (the ship the chart draws and follows: the helm's while it's driven, where()'s otherwise)
  const shipNow = helm.ship ?? now?.ship ?? null;
  const chart = useChartView(box, { open, ship: shipNow, frameRef });
  // (its turn and tilt kept, a moment after they last changed: not each frame of a drag)
  const turnYaw = chart.view.yaw;
  const turnPitch = chart.view.pitch;
  useEffect(() => {
    const t = setTimeout(() => local.set(KEPT_KEY, keptTurn({ yaw: turnYaw, pitch: turnPitch })), 400);
    return () => clearTimeout(t);
  }, [turnYaw, turnPitch]);
  // (and as the map closes, the last of a turn not yet kept with it)
  const turnNow = useRef(null);
  turnNow.current = { yaw: turnYaw, pitch: turnPitch };
  useEffect(() => {
    const latest = turnNow;
    return () => local.set(KEPT_KEY, keptTurn(latest.current));
  }, []);
  viewRef.current = chart.view;
  // (the ship in its paint; none without a scene)
  const fitLoadout = fit?.loadout ?? null;
  const shipLook = useMemo(() => (where && shipKind ? { kind: shipKind, loadout: fitLoadout } : null), [where, shipKind, fitLoadout]);
  const preset = presetOf(chart.view);
  // The gestures, helm, hit tests and drawing all use the same fitted frame.
  const frame = useMemo(() => preset === 'solar' ? solarFrame(stage, turnPitch, covers) : stage, [preset, stage, turnPitch, covers]);
  frameRef.current = frame;
  const [fx, fy, fz] = chart.view.focus;
  const level = levelOf(chart.view.range);
  const focusSector = sectorAt(fx, fy, fz);
  const focusRegion = regionOf(focusSector);
  const focusName = preset === 'all' ? (focusRegion.name ?? CHART_WORDS.sector(focusSector)) : CHART_VIEWS[preset].name;
  const atOverview = preset === 'all' && level === 'universe' && fx === 0 && fz === 0 && !chart.view.follow;
  const lookingDown = chart.view.pitch === 0 && chart.view.yaw === 0; // (the chart's last tool tips it back up then)
  const shipSector = sectorOfShip(now?.ship);
  // the generated places: those in view, the ones you know, the nearest you know past the range
  const searching = query.trim() !== '';
  const charted = useCharted({ chart: sceneChart, view: chart.view, ship: now?.ship ?? null, search: searching, preview });
  chartedRows.current = charted.rows;
  const { more } = charted;
  // (a spot picked on the open plane is a light row of its own till the scene has found its system: chart/spot.js)
  const [spot, setSpot] = useState(null);
  const chartedRow = charted.rowOf;
  const rowOf = useCallback((id) => chartedRow(id) ?? (spot && spot.id === canonicalPlace(id) ? spot : null), [chartedRow, spot]);
  const found = useMemo(() => ({ place: (id) => rowOf(id) ?? lookup.place?.(id) ?? null }), [rowOf, lookup]); // (and what the scene has)
  const dest = (id) => destinationById(id, lookup) ?? rowOf(id);
  const picked = pick ? pickedOf(pick, { look: lookup, rowOf }) : null;
  const family = familyOf(pick);
  const sun = family && destinationById(family.sun);
  const flying = Boolean(now?.ship);
  const looking = searching && charted.left > 0; // (places you know the scene is still finding)

  // under way at the helm: the chart goes with the ship
  const { driving } = helm;
  const following = chart.view.follow;
  const { zoomIn, zoomOut, back, goTo } = chart;
  const toShip = useCallback(() => {
    setPreview(null);
    if (presetOf(viewRef.current) === 'solar' && shipNow) goTo(withTurn(shipView(shipNow), viewRef.current));
    else back();
  }, [back, goTo, shipNow]);
  useEffect(() => {
    if (driving && !following) {
      setPreview(null);
      back();
    }
  }, [driving, following, back]);
  // a place picked: its card is at the top of the side panel, wherever the list was scrolled to
  useEffect(() => {
    side.current?.scrollTo?.({ top: 0 });
  }, [pick]);
  // a generated place picked whose sector the scene hasn't got: fetched, once (lane 3's
  // fetch, kept among its four); when it lands, the next look finds it and the card fills
  useEffect(() => {
    if (!pick || !fetchPlace || !isPlaceId(pick) || lookup.place?.(pick)) return;
    fetchPlace(pick);
  }, [pick, fetchPlace, lookup]);
  // the focus in, and back where it was on the way out; Escape closes (in the menu, both are the menu's)
  useEffect(() => {
    if (embedded) return undefined;
    const was = document.activeElement;
    close.current?.focus();
    return () => {
      if (was instanceof HTMLElement && document.contains(was)) was.focus();
    };
  }, [embedded]);
  // and + − 0 zoom the chart and bring it back to the ship (never while typing in the search)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (embedded) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const act = chartKey(e, { typing: e.target instanceof Element && e.target.matches('input, textarea') });
      if (!act) return;
      e.preventDefault();
      e.stopPropagation();
      ({ zoomIn, zoomOut, back: toShip })[act]();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, zoomIn, zoomOut, toShip, embedded]);
  // the ship, a few times a second
  useEffect(() => {
    if (!where) return undefined;
    const t = setInterval(readWhere, 250);
    return () => clearInterval(t);
  }, [where, readWhere]);

  // how long each drive takes to the place picked, from where the ship is
  // now (run on its physics, or by the formula for a long trip or a
  // generated place: a few milliseconds each), and again every couple of
  // seconds as it moves (a generated place the scene hasn't got: "—")
  const shipRef = useRef(null);
  shipRef.current = now?.ship ?? null;
  useEffect(() => {
    if (!pick) return undefined;
    const time = () => setTimes(timesFor(shipRef.current, pick, lookRef.current));
    time();
    const t = setInterval(time, 2000);
    return () => clearInterval(t);
  }, [pick, flying]);

  // where you are: at a place (within a little of its edge), or nearest one
  // (a generated one round the ship too, by its light row: the chart's while
  // it follows the ship, kept while it looks elsewhere, so a pick far off
  // doesn't move where you are)
  const around = useRef(NO_MARKS);
  if (chart.view.follow) around.current = charted.rows;
  const rows = around.current;
  const near = useMemo(() => {
    const by = new Map(rows.map((r) => [r.id, r]));
    return { place: (id) => by.get(id) ?? null };
  }, [rows]);
  const here = useMemo(() => {
    const s = now?.ship;
    if (!s) return null;
    let best = null;
    for (const d of [...DESTINATIONS, ...rows]) {
      const gap = distanceTo(s, d.id, near);
      if (gap !== null && (!best || gap < best.gap)) best = { d, gap };
    }
    return best;
  }, [now?.ship, rows, near]);
  // Distance is measured from the surface of the destination’s reach.
  // Solar arrivals stop farther out so the entire disc fits the camera.
  const arrivalGap = here?.d.solar ? here.d.park - here.d.reach + 1 : 40;
  const atId = now?.at ?? now?.place ?? (here && here.gap < arrivalGap ? here.d.id : null);
  const atName = atId ? dest(atId)?.name : null;

  const choose = (id) => {
    if (pick === id) go(id);
    else setPick(id);
  };
  const hyper = now?.hyper ?? { ready: true, wait: 0, why: null };
  const fallsBack = drive === 'hyper' && !hyper.ready;
  const canFly = flying && !now?.foot && !now?.crashed;
  const at = (id) => goalOf(id) === atId; // (a star system: at its gate)
  // can the place picked be gone to, and how (with a ship, by its drive;
  // without one, the camera goes to a hand-made station or world; a system
  // at whose gate you already are goes straight in)
  // (nor one the Maw has torn up, till it re-forms: charted.tornOf)
  const goable = (d) => d && !charted.tornOf(d.id) && !(at(d.id) && !d.via) && (canFly || (!flying && cameraGoes(d)));
  const go = (id = pick) => {
    const d = dest(id);
    if (!goable(d)) return;
    helm.flush(); // (driven somewhere at the helm: the trip starts from there)
    if (d.via && at(d.id)) {
      onEnter?.(d.id);
      return;
    }
    onTravel(id, drive);
  };

  // anywhere on the open chart is somewhere to go. Near (the ship's own sector of the plane, or the Core's, which
  // has no system to stand for it) the ship is driven there, by the helm; a sector further off is a jump, so a
  // click picks its star system (chart/spot.js), found by the scene as a place far off is, and a second click
  // there goes. What holds the helm leaves the pick, where there is one.
  const pickSpot = (at) => {
    const id = fetchPlace ? spotPick(at, charted.marks) : null;
    if (!helm.why && (!id || spotNear(at, now?.ship))) return helm.sail([at[0], at[2]]);
    if (!id) return;
    setSpot(spotRow(id));
    setHover(null);
    choose(id);
  };
  const browseArea = (at) => {
    setPick(null);
    setHover(null);
    setSpot(null);
    setPreview(sectorKey(...sectorAt(...at)));
    chart.goTo(areaView(chart.view, at));
  };
  const showPreset = (id) => {
    setPreview(null);
    setHover(null);
    if (id === 'solar') {
      setQuery('');
      setKind('all');
      if (!SOLAR_ORDER.includes(pick)) setPick(null);
    }
    chart.goTo(presetView(id, now?.ship));
  };

  const goingTo = now?.going ? dest(now.going.id) : null;
  const course = picked && !at(picked.id) ? picked : goingTo;
  // (drawn to the place, or to the portal or gate on the way to it)
  const courseTo = course && now?.ship ? (dest(legOf(now.ship, course.id))?.at ?? course.at) : null;
  // (the trip, written on the course: the time by the drive in use and how far, for the place picked; how far is
  // left, for the one being gone to)
  const useDrive = fallsBack ? 'super' : drive;
  // (the helm flying itself to a point clicked on the chart: its course there, over the place picked's while it goes)
  const helmGoal = helm.ship?.goal ?? null;
  const helmCourse = helmGoal ? { to: [helmGoal[0], helm.ship.y, helmGoal[1]], drive: 'helm', tag: null } : null;
  const courseTag = !courseTo ? null : course === picked ? `${formatTime(times[useDrive])} · ${formatDistance(distanceTo(now.ship, course.id, found))}` : formatDistance(distanceTo(now.ship, course.id, found));
  // the marks: the hand-made, the live (the way back before a place in view that's it too; then the
  // planets round the ship, theirs before the chart's own of the same planet), the
  // generated, and a generated pick that's none of them, kept on the chart
  const moving = useMemo(() => liveMarks(now), [now]);
  // (one the Maw has torn up is a hollow ring where it was, no light: chart/paint.js's 'torn')
  const pickTorn = picked ? charted.tornOf(picked.id) : null;
  const pickMark = picked?.generated && !charted.marks.some((m) => m.id === picked.id) ? generatedMarks([chartRow(picked)]).map((m) => (pickTorn ? { ...m, shape: 'torn' } : m)) : NO_MARKS;
  // (and the Maw's wake, one name where its path comes nearest the chart's middle: chart/wake.js)
  const wakeNamed = useMemo(() => {
    const m = wakeMark(now?.wake, [fx, fy, fz]);
    return m ? [m] : NO_MARKS;
  }, [now?.wake, fx, fy, fz]);
  // (and the galaxy's systems fanned round the gate close in, round where it is now: chart/marks.js's fanMarks,
  // laid again as where() is read, with the rest of what moves)
  const marks = useMemo(() => mergeMarks(HAND_MARKS, fanMarks(), moving, wakeNamed, charted.marks, pickMark), [moving, wakeNamed, charted.marks, pickMark]);
  // (the card's kind line: a scanned rich field's says its grade, as its mark does (chart/marks.js's ore marks); the scene's lookup has its kind alone)
  const kindOf = (d) => marks.find((m) => m.id === d.id && m.named === true)?.type ?? d.type;
  // A remote view gets its own local places before the list's generated limit.
  const expanseDetail = preset === 'all' && focusRegion.id.startsWith('R:') && level !== 'universe';
  const nearFocus = useMemo(() => {
    if (kind !== 'all' || searching) return undefined;
    if (preset === 'solar') return new Set(SOLAR_ORDER);
    if (!expanseDetail) return undefined;
    const rows = charted.rows.filter((row) => Math.hypot(row.at[0] - fx, level === 'system' ? row.at[1] - fy : 0, row.at[2] - fz) <= chart.view.range);
    return new Set(rows.map((row) => row.id));
  }, [expanseDetail, charted.rows, chart.view.range, preset, kind, searching, fx, fy, fz, level]);
  // the list: the hand-made, then the generated (the chart's, then where()'s planets round the ship)
  const { list } = useMemo(() => listOf(kind, query, { more, look: lookup, marks, nearby: nearFocus }), [kind, query, more, lookup, marks, nearFocus]);
  // (every place not in the list's filter or search, the generated ones too, where()'s planets among them;
  // what moves never: navList.js's dimOf, which judges as the list does)
  const dim = useMemo(() => dimOf(marks, kind, query, { more, look: lookup }), [marks, kind, query, more, lookup]);
  // to a place picked from the list or the search: the chart goes to it (a station brings the home
  // system in; a place you know far off, by its light row)
  const reveal = (d) => chart.show(markFor(d.via ?? d.id, { merged: marks, rowOf }));
  // The same public star and world ids work in every pocket. A sibling
  // may be in a sector still in flight. Frame its star until the worker
  // supplies the real position, which is the only one we use for travel.
  const chooseOrbit = (id) => {
    setPick(id);
    setHover(null);
    setPreview(family.sector);
    chart.goTo(familyView(chart.view, sun, destinationById(family.world)));
  };
  // the way out of the home system, along the chart's foot
  const out = preset === 'home' ? { label: NAV.out, onClick: () => showPreset('all') } : null;

  const verb = (d) => {
    if (!d) return '';
    if (charted.tornOf(d.id)) return CHART_WORDS.torn(charted.tornOf(d.id).back);
    if (!flying) return !cameraGoes(d) ? PICK_A_SHIP.replace(/\.$/, '') : d.via ? `Show me the gate` : `Show me ${d.name}`;
    if (now?.foot) return 'Back in the ship first (G)';
    if (at(d.id)) return d.via ? `Through the gate to ${d.name}` : `You’re at ${d.name}`;
    if (d.sector !== shipSector) return `${driveById(fallsBack ? 'super' : drive).verb} through the portal to ${d.name}`;
    return d.via ? `${driveById(fallsBack ? 'super' : drive).verb} to the gate, then ${d.name}` : `${driveById(fallsBack ? 'super' : drive).verb} to ${d.name}`;
  };
  // a link to a place (a universe, a wonder) that opens the map there
  const linkTo = (d) => (d.via ? null : `${window.location.origin}${window.location.pathname}#/universe/${d.id}`);
  const copy = (d) => {
    const url = linkTo(d);
    if (!url) return;
    const fail = () => setCopied(`fail:${d.id}`); // (no clipboard here, or no leave to use it: the link shows instead)
    if (!navigator.clipboard?.writeText) return fail();
    navigator.clipboard.writeText(url).then(() => {
      setCopied(d.id);
      setTimeout(() => setCopied(null), 1800);
    }, fail);
  };

  // the charts to pick from: in the header, and on a phone over its chart
  const viewChips = (
    <div className="navmap-views" role="group" aria-label={NAV.view}>
      {Object.values(CHART_VIEWS).map((c) => (
        <button key={c.id} type="button" aria-pressed={c.id === 'all' ? atOverview : preset === c.id} onClick={() => showPreset(c.id)}>
          {c.name}
        </button>
      ))}
    </div>
  );
  const groups = groupsOf(list, nearFocus, preset === 'solar');
  const holder = flying ? holderLine(now.holder) : null;
  const law = flying ? lawLines(now.law) : [];

  // (a dialog over the page, or the menu's tab: a region of it, the menu the dialog)
  const frame_ = embedded ? { role: 'region', 'data-embedded': '' } : { role: 'dialog', 'aria-modal': 'true' };
  const drawn = (
    <div className="navmap dark-scope" {...frame_} aria-labelledby="navmap-title" data-mode={mode} data-wide={wide || undefined} style={{ '--pick': picked?.color ?? '#9fd8ff' }}>
      <div className={embedded ? 'navmap-frame' : 'navmap-frame dialog'}>
        <header className="navmap-head">
          <div>
            <p className="navmap-kicker">{NAV.kicker}</p>
            <h2 id="navmap-title" className="navmap-title">
              Where to?
            </h2>
          </div>
          <div className="navmap-head-tools">
            {viewChips}
            {live && flying && onWhole && (
              <button type="button" className="navmap-tool" onClick={onWhole} title="Pull back over the map in 3D">
                <RiEyeLine className="h-4 w-4" aria-hidden="true" /> <span>{NAV.back}</span>
              </button>
            )}
            {live && canFly && onTour && (
              <button type="button" className="navmap-tool" onClick={onTour} title={FLY_PAST.title} aria-label={FLY_PAST.name}>
                <RiRouteLine className="h-4 w-4" aria-hidden="true" /> <span>{FLY_PAST.short}</span>
              </button>
            )}
            {!embedded && (
              <button ref={close} type="button" className="navmap-close" onClick={onClose} aria-label="Close the nav map">
                <RiCloseLine className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        <div className="navmap-filters">
          <div className="navmap-modes" role="group" aria-label={NAV.mode}>
            <button type="button" aria-pressed={mode === 'list'} onClick={() => setMode('list')}>
              <RiListUnordered className="h-4 w-4" aria-hidden="true" /> {NAV.list}
            </button>
            <button type="button" aria-pressed={mode === 'chart'} onClick={() => setMode('chart')}>
              <RiRadarLine className="h-4 w-4" aria-hidden="true" /> {NAV.chart}
            </button>
          </div>
          {viewChips}
          <label className="navmap-search">
            <RiSearchLine className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Find a place</span>
            <input
              ref={search}
              type="search"
              value={query}
              placeholder="Find a place…"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && list[0]) {
                  e.preventDefault();
                  setPick(list[0].id);
                  reveal(list[0]);
                }
              }}
            />
          </label>
        </div>

        <div className="navmap-body">
          <NavChart
            view={chart.view}
            marks={marks}
            wake={now?.wake ?? null}
            ship={shipNow}
            shipLook={shipLook}
            driving={helm.driving}
            helmNote={flying ? (helm.why ? CHART_WORDS.helm[helm.why] : coarse ? CHART_WORDS.helm.tap : CHART_WORDS.helm.keys) : null}
            helmHeld={Boolean(flying && helm.why)}
            course={helmCourse ?? (courseTo ? { to: courseTo, drive: goingTo && course === goingTo ? now.going.drive : 'plot', tag: courseTag } : null)}
            pick={pick}
            here={atId}
            hover={hover}
            dim={dim}
            onChoose={choose}
            onGo={go}
            onRegion={showPreset}
            onArea={browseArea}
            onSpot={flying && (fetchPlace || !helm.why) ? pickSpot : null}
            out={out && { ...out, icon: <RiArrowLeftLine className="h-3.5 w-3.5" aria-hidden="true" /> }}
            frame={frame}
            covers={covers}
            tools={{ onZoomIn: chart.zoomIn, onZoomOut: chart.zoomOut, onShip: now?.ship ? toShip : null, atShip: chart.view.follow, onFlat: lookingDown ? () => chart.goTo({ ...chart.view, pitch: STAGE.pitch }) : chart.flatten, flatLabel: lookingDown ? CHART_WORDS.tilt : CHART_WORDS.flat, onWide: () => setWide((w) => !w), wide }}
            shipKind={shipKind}
            readout={readoutOf(shipNow)}
            focusName={focusName}
            focusHelp={expanseDetail && !sceneChart ? CHART_WORDS.expanseUnavailable : charted.previewing ? CHART_WORDS.expanseLoading : null}
            handlers={chart.handlers}
            boxRef={box}
          />

          <aside ref={side} className="navmap-side" aria-live="polite">
            {/* the ship */}
            <div className="navmap-status" data-flying={flying || undefined}>
              {flying ? (
                <>
                  <p className="navmap-kicker">Your ship</p>
                  <p className="navmap-where">{atName ? `At ${atName}` : here ? `${formatDistance(here.gap)} from ${here.d.name}` : 'Deep space'}</p>
                  {holder && <p className="navmap-meta navmap-holder">{holder}</p>}
                  {law.map((line, i) => (
                    <p key={line} className="navmap-meta navmap-law" data-warn={i === 0 && (now.law.stars > 0 || now.law.bounty > 0) ? true : undefined}>
                      {line}
                    </p>
                  ))}
                  <p className="navmap-meta navmap-state" data-moving={(!now.foot && Math.abs(now.ship.speed ?? 0) >= 0.3) || undefined}>
                    {now.foot ? 'You’re out on foot' : speedWord(now.ship.speed)}
                    {goingTo && !now.foot ? `, ${now.going.drive === 'hyper' ? 'jumping' : 'on the way'} to ${goingTo.name}` : ''}
                  </p>
                  <p className="navmap-meta navmap-state navmap-jump" data-warn={!hyper.ready || undefined}>
                    {hyper.ready || hyper.why === 'charging' ? jumpState(hyper.ready, hyper.wait) : WHY[hyper.why]}
                  </p>
                </>
              ) : (
                <>
                  <p className="navmap-kicker">No ship</p>
                  <p className="navmap-meta">The camera takes you to a station or a world. Pick a ship to fly yourself, anywhere, by any drive.</p>
                </>
              )}
            </div>
            {/* (Home, lane 4c's, under the status, not in it: on a phone's chart the status has all of a 95 px panel) */}
            {flying && <HomeOffer ship={now.ship} canFly={canFly} hyper={hyper} onHome={() => onTravel('home', 'hyper', { keep: true })} />}

            {/* the drives */}
            <div className="navmap-drives" role="radiogroup" aria-label="Drive">
              {DRIVES.map((d) => {
                const Icon = ICONS[d.id];
                const t = picked && flying && !at(picked.id) ? times[d.id] : undefined;
                return (
                  <button key={d.id} type="button" role="radio" aria-checked={drive === d.id} className="navmap-drive" data-drive={d.id} onClick={() => onDrive(d.id)} title={d.about}>
                    <Icon className="navmap-drive-icon" aria-hidden="true" />
                    <span className="navmap-drive-name">{d.name}</span>
                    <span className="navmap-drive-time">{t === undefined ? (d.id === 'hyper' ? 'instant' : d.id === 'super' ? '3×' : '1×') : t === null ? '—' : formatTime(t)}</span>
                  </button>
                );
              })}
            </div>
            <p className="navmap-drive-about">{driveById(drive).about}</p>
            {fallsBack && flying && <p className="navmap-note">{hyper.why === 'charging' ? `The jump is charging (${Math.ceil(hyper.wait)} s)` : JAMMED.long.replace(/\.[^.]*\.$/, '')}: till it’s ready, you’ll go at super speed.</p>}

            {picked || sun ? (
              <div className="navmap-pick" style={{ '--c': picked?.color ?? sun.color }}>
                <button type="button" className="navmap-back" onClick={() => setPick(null)}>
                  <RiArrowLeftLine className="h-3.5 w-3.5" aria-hidden="true" /> All places
                </button>
                {sun && (
                  <div className="navmap-orbits" role="group" aria-label={`${sun.name} system`}>
                    <button type="button" className="navmap-sun" aria-pressed={pick === sun.id || pick === family.id} onClick={() => chooseOrbit(sun.id)}>
                      <span style={{ color: sun.color }} aria-hidden="true">✦</span> {sun.name}
                    </button>
                    {family.slots.map(({ id, number }) => {
                      const named = id === family.world;
                      const place = dest(id);
                      const label = place?.name ?? `${sun.name} ${number}`;
                      if (!named && !fetchPlace && !place) return null;
                      return (
                        <button key={id} type="button" aria-pressed={pick === id} title={label} aria-label={label} onClick={() => chooseOrbit(id)}>
                          {named ? label : number}
                        </button>
                      );
                    })}
                  </div>
                )}
                {!picked ? <p role="status" className="navmap-about">Finding the planet’s orbit…</p> : (
                  <>
                    <p className="navmap-kicker">{kindOf(picked)}</p>
                    <h3 className="navmap-place-name" style={{ color: picked.color }}>
                      {picked.name}
                    </h3>
                    {pickTorn ? (
                      <p className="navmap-about">{CHART_WORDS.tornAbout}</p>
                    ) : (
                      <p className="navmap-about">{picked.about}</p>
                    )}
                    {flying && (
                      <dl className="navmap-stats">
                        <div>
                          <dt>Distance</dt>
                          <dd>{formatDistance(distanceTo(now.ship, picked.id, found))}</dd>
                        </div>
                        <div>
                          <dt>By {driveById(fallsBack ? 'super' : drive).name.toLowerCase()}</dt>
                          <dd>{at(picked.id) ? 'You’re here' : formatTime(times[fallsBack ? 'super' : drive])}</dd>
                        </div>
                      </dl>
                    )}
                    <button type="button" className="btn btn-primary navmap-go" onClick={() => go()} disabled={!goable(picked)}>
                      {verb(picked)} {goable(picked) && <RiArrowRightLine className="h-4 w-4" aria-hidden="true" />}
                    </button>
                    {picked.to && onEnter && (
                      <button type="button" className="btn btn-ghost navmap-enter" onClick={() => onEnter(picked.id)}>
                        {picked.via ? `Jump straight to ${picked.name}` : at(picked.id) ? 'Go in' : 'Skip the trip: straight in'}
                      </button>
                    )}
                    {linkTo(picked) && (
                      <button type="button" className="navmap-copy" onClick={() => copy(picked)} title={linkTo(picked)}>
                        <RiLinkM className="h-3.5 w-3.5" aria-hidden="true" /> {copied === picked.id ? 'Link copied' : copied === `fail:${picked.id}` ? `Couldn’t copy: ${linkTo(picked)}` : 'Copy a link here'}
                      </button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="navmap-list-box">
                {/* which kinds the list holds (and the chart keeps lit): with the list it sorts, not over the chart */}
                <div className="navmap-kinds" role="group" aria-label="Show">
                  {KINDS.map((k) => (
                    <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                      {k.name}
                    </button>
                  ))}
                </div>
                <p className="navmap-tap">{NAV.tap}</p>
                {(kind !== 'all' || searching) && <p className="navmap-kicker">{`${list.length} ${list.length === 1 ? 'place' : 'places'}`}</p>}
                {looking && <p className="navmap-meta navmap-looking">{CHART_WORDS.looking}</p>}
                {list.length ? (
                  groups.map((g) => (
                    <section key={g.id} className="navmap-group" data-group={g.id} aria-label={groups.length > 1 ? g.name : undefined}>
                      {groups.length > 1 && (
                        <h3 className="navmap-group-name">
                          {g.name} <span>{g.places.length}</span>
                        </h3>
                      )}
                      <ul className="navmap-list">
                        {g.places.map((d) => (
                          <li key={d.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setPick(d.id);
                                setHover(null);
                                reveal(d);
                              }}
                              onPointerEnter={() => setHover(d.id)}
                              onPointerLeave={() => setHover(null)}
                              style={{ '--c': d.color }}
                              data-kind={d.kind}
                              aria-current={at(d.id) ? 'location' : undefined}
                            >
                              <span className="navmap-dot" aria-hidden="true" />
                              <span className="navmap-list-name">
                                {d.name}
                                {d.torn ? <span className="navmap-list-type">{CHART_WORDS.torn(d.torn.back)}</span> : flying && <span className="navmap-list-type">{d.type}</span>}
                              </span>
                              <span className="navmap-list-meta">{at(d.id) ? 'Here' : flying ? formatDistance(distanceTo(now.ship, d.id, found)) : d.type}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))
                ) : looking ? null : (
                  <p className="navmap-meta">Nothing by that name. Try a world (Marvel), a page (Projects) or a kind of thing (nebula).</p>
                )}
              </div>
            )}
            <p className="navmap-keys">
              <kbd className="hud-cap navmap-key">M</kbd> opens and closes the nav map. Flying, <kbd className="hud-cap navmap-key">J</kbd> jumps to the place picked. <kbd className="hud-cap navmap-key">W</kbd> <kbd className="hud-cap navmap-key">A</kbd> <kbd className="hud-cap navmap-key">S</kbd> <kbd className="hud-cap navmap-key">D</kbd> {CHART_WORDS.helm.drive} <kbd className="hud-cap navmap-key">+</kbd> <kbd className="hud-cap navmap-key">−</kbd> {CHART_WORDS.keys}
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
  return embedded ? drawn : createPortal(drawn, document.body);
}

