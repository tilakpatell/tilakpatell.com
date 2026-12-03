import { useLayoutEffect, useRef, useState } from 'react';
import { destinationById } from '../nav';
import { levelOf, project, toFrame } from './projection';
import { placeMarks, placeShip, ringOn } from './place';
import { REGIONS, REGION_OF, isLive } from './marks';
import { parseSpaceId } from '../../../lib/space/address';
import { STAGE, gridSteps, horizonAt, lightAt, northOf, stageDust, stageFrame, stageGrid } from './stage';
import { bodyReach, paintStage } from './paint';
import { planeAngle, shipShape } from './shipShapes';
import { SHIP_RING, clearOf, glyphsOf, nameText, shipReach } from './clear';
import { shipLength } from './helm';
import ShipModel from './ShipModel';
import { spotAt } from './spot';
import { areaMarks } from './areaMarks';
import ChartTools from './ChartTools';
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
// of the sector there; a major area's name hands back its middle). Along the
// stage's foot, a bar: where the ship is (its sector and height), how it's
// driven across the chart (`helmNote`), what a square of the grid is, and the
// tools.
// Pure placing: what's drawn where is projection.js's (camera.js's lens),
// stage.js's and place.js's; `frame` is the stage as NavMap.jsx measured it
// (stage.js's stageFrame), `covers` the boxes of what floats over it, which
// no name goes under.

const NAME_REM = 0.7; // (navmap.css's .navmap-place: the names are measured at it)
const NAME_H = 18; // (.navmap-name's height, and NAME_PAD its padding either side)
const NAME_PAD = 10;
const REGION_REM = 0.6; // (.navmap-region-btn .navmap-name's size, and its 0.08em letter spacing)
const REGION_SPACING = 0.08;
const DEFAULT_FRAME = stageFrame();
// (the ship's own size is helm.js's shipLength: by the map's scale, a piece on the board where the map opens, a marker far out.
// shipShapes.js's outlines are HULL long; its ring is SHIP_RING at that size)
const HULL = 46;
const DOT = 6; // (chartLabels.js's dot: the least a name stands off its place's middle)
const RIDE = 0.2; // (how far over the chart's plane the 3D ship rides, of its length: its shadow lies under it)
const OUT_UP = 70; // (navmap.css's .navmap-out: how far up from the stage's foot the way out sits, over the bar)

const pct = (frame, x, y) => ({ left: `${(x / frame.w) * 100}%`, top: `${(y / frame.h) * 100}%` });
const at = (view, frame, p) => toFrame(frame, [project(view, p).u, project(view, p).v]);
// the live marks named on the chart but no place to pick: a label each, in its own colour (navmap.css)
const LABELS = { fight: 'navmap-fightname', event: 'navmap-eventname', came: 'navmap-eventname' };
const labelOnly = (mark) => Object.hasOwn(LABELS, mark.kind) && !mark.pickable;
// (the generated places give way to the hand-made core, hidden under its names and dots and every live
// mark's name, never under the dot of what moves: `over` speaks for the dots, `cover` for the names; what
// moves is marks.js's isLive. A major area of the Expanse hides none: its wash and its name are the mark,
// and the places you know stay on among them)
const yields = (mark) => mark.generated === true;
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
const FAINT = 0.7;
const LABEL = new Set(['area', 'region']);
function quietOf(placed, keep, lightOf, first) {
  const named = [];
  const quiet = new Set();
  const heap = new Set();
  const rank = (p) => (keep.has(p.id) ? Infinity : p.mark.priority);
  const after = (p) => (yields(p.mark) && !first.has(p.id) ? 1 : 0);
  const thins = (q, p) => isLive(q.mark) === isLive(p.mark) && Math.hypot(q.x - p.x, q.y - p.y) < THIN;
  for (const p of placed.filter((q) => q.mark.name && !q.under).sort((a, b) => after(a) - after(b) || rank(b) - rank(a) || (a.id < b.id ? -1 : 1))) {
    if (keep.has(p.id)) named.push(p);
    else if (lightOf(p) < FAINT) {
      quiet.add(p.id);
      heap.add(p.id);
    } else if (named.some((q) => thins(q, p))) {
      quiet.add(p.id);
      if (named.some((q) => !LABEL.has(q.mark.kind) && thins(q, p))) heap.add(p.id);
    } else named.push(p);
  }
  return { quiet, heap };
}

export default function NavChart({ view, marks, frame = DEFAULT_FRAME, covers = [], ship = null, shipKind = null, course = null, front = null, onFront = null, frontTitle = '', frontOff = false, pick = null, here = null, hover = null, dim = null, onChoose, onGo, onRegion, onSpot = null, out = null, tools = null, readout = null, handlers = {}, boxRef = null, dragging = false, shipLook = null, driving = false, helmNote = null }) {
  const own = useRef(null);
  const box = boxRef ?? own;
  const canvas = useRef(null);
  const ruler = useRef(null);
  const [flatShip, setFlatShip] = useState(false); // (no WebGL for the ship's own canvas: its outline instead)
  const shipMesh = Boolean(shipLook) && !flatShip; // (the ship is drawn in 3D, by ShipModel.jsx)
  const [, setFonts] = useState(0); // (bumped once the page's fonts are in: the names' widths change)

  useLayoutEffect(() => {
    let on = true;
    document.fonts?.ready.then(() => on && setFonts((n) => n + 1));
    return () => {
      on = false;
    };
  }, []);

  const level = levelOf(view.range);
  const pitched = view.pitch > 0 || view.yaw !== 0;
  const flat = Math.max(0.3, Math.cos(view.pitch));
  const shipAt = ship ? placeShip(view, ship, frame) : null;
  const hull = shipShape(shipKind);
  const shipLong = shipLength(view.range, frame.r);
  const shipScale = shipLong / HULL;
  const ring = Math.max(18, SHIP_RING * shipScale);
  const turn = ship ? planeAngle(ship.heading, view.yaw) : 0;
  // (the box round the ship that names keep off and the plane's writing goes round: its ring, or its hull where that's longer)
  const shipBox = shipAt ? { x: shipAt.x, y: shipAt.y, r: Math.max(ring, shipReach(shipScale) * (shipMesh ? 0.8 : 1)) } : null;
  const [fx, , fz] = view.focus;
  // (how bright a place is for how far across it is from the focus: the plane's own light there)
  const lightOf = (p) => lightAt(Math.hypot(p.mark.at[0] - fx, p.mark.at[2] - fz) / view.range);
  // what the chart never lets go of: the place picked or lit from the list, Home, and lane 6b's pinned
  const kept = new Set([pick, hover, level !== 'system' || Math.hypot(fx, fz) > view.range ? 'chart:home' : null, ...marks.filter((m) => m.kind === 'came' || m.pinned === true).map((m) => m.id)].filter(Boolean));
  // There's no rim to hold a place at: space goes on, and a place is on the
  // chart where it's drawn on the stage, in the part the panels leave clear,
  // or it isn't on it (but for the kept, held at the edge).
  const onStage = (m) => {
    if (kept.has(m.id)) return true;
    const p = project(view, m.at);
    return p.inside && !toFrame(frame, [p.u, p.v]).edge;
  };
  // (the Expanse's major areas in sight, a few at any zoom: areaMarks.js; a hundred hashes, the blocks' picks kept)
  const shown = [...marks, ...areaMarks(view)].filter(onStage);
  const measure = (() => {
    const el = box.current;
    const g = el ? (ruler.current ??= document.createElement('canvas').getContext('2d')) : null;
    // (the home system's, the Curve's, the neighbourhoods' and the major areas' names are mono capitals,
    // letter-spaced: navmap.css's .navmap-region-btn)
    const regions = new Set(shown.filter((m) => REGION_OF[m.id] || m.kind === 'area').map((m) => m.name));
    if (!g) return (t) => (regions.has(t) ? t.length * 7.2 : t.length * 6.3) + NAME_PAD;
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const body = `${NAME_REM * root}px ${getComputedStyle(el).fontFamily}`;
    const mono = `${REGION_REM * root}px ${getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace'}`;
    return (t) => {
      if (!regions.has(t)) {
        g.font = body;
        return Math.ceil(g.measureText(t).width) + NAME_PAD;
      }
      g.font = mono;
      return Math.ceil(g.measureText(t.toUpperCase()).width + t.length * REGION_SPACING * REGION_REM * root) + NAME_PAD;
    };
  })();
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
    measure,
    height: NAME_H,
    // (a station or a world drawn at its own size, close in: its name stands off its edge, not on it)
    radius: (p) => Math.max(DOT, bodyReach(p.mark, p.size)),
    avoid: shipBox ? [shipBox] : [],
    obstacles: [...covers, ...(out ? [{ x0: frame.cx - 95, y0: frame.h - OUT_UP - 34, x1: frame.cx + 95, y1: frame.h - OUT_UP }] : [])],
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
  let { quiet, heap } = quietOf(all, kept, lightOf, first);
  const again = () => new Map(placeMarks(view, shown, frame, { ...options, quiet }).map((p) => [p.id, p]));
  let named = again();
  if (all.some((p) => named.get(p.id).under !== p.under)) {
    ({ quiet, heap } = quietOf(all.map((p) => ({ ...p, under: named.get(p.id).under })), kept, lightOf, first));
    named = again();
  }
  // A generated place in a crowd isn't drawn at all till the chart is close
  // enough for it to stand apart: a system's planets are a few thousand
  // units from one another, and on a true scale a sector across they'd be a
  // heap of lights on one spot. So from far out the chart shows the few with
  // room, far apart, and the rest come in one by one as it closes on them.
  // (A hand-made place in a crowd keeps a small light: it's one of the portfolio's. And a generated one
  // thinned only by a part of space's name is no crowd: it keeps its light, as the core's worlds do.)
  const crowded = (p) => heap.has(p.id) && (p.mark.generated === true || parseSpaceId(p.mark.id) !== null);
  // (one unnamed keeps the side the first placing gave it, where a hover shows its name)
  const placed = all.filter((p) => !crowded(p)).map((p) => (quiet.has(p.id) ? { ...p, side: null, under: named.get(p.id).under } : named.get(p.id)));
  const listed = placed.filter((p) => p.mark.pickable || REGION_OF[p.id] || labelOnly(p.mark) || p.mark.kind === 'area');
  // the rings round the home system, the belt and the Curve, where the plane's light reaches them
  const regions = REGIONS.filter((r) => r.levels.includes(level) && Math.hypot(r.centre[0] - fx, r.centre[2] - fz) + r.radius < STAGE.far * 0.6 * view.range).map((r) => ({ id: r.id, points: ringOn(view, r.centre, r.radius).map(([u, v]) => [frame.cx + u * frame.r, frame.cy + v * frame.r]) }));
  const courseAt = course && shipAt ? toFrame(frame, (({ u, v }) => [u, v])(project(view, course.to)), { pin: true }) : null;
  const frontAt = front ? at(view, frame, front.at) : null;
  const picked = pick ? placed.find((p) => p.id === pick) : null;

  // the stage, painted again whenever anything on it has moved (never on a frame of its own: what moves by itself is the SVG's)
  useLayoutEffect(() => {
    // (the names' boxes, as wide as they show, and the ship's: what's written on the plane keeps clear of them)
    const clear = clearOf(placed, shipBox, { measure, height: NAME_H });
    // (a major area lies on the plane as a wash of its colour, as wide as it is: areaMarks.js's reach, through placed.size)
    paintStage(canvas.current, { frame, view, grid: stageGrid(view, frame), dust: stageDust(view, frame), level, minor: quiet, regions, placed, dim, clear, horizon: horizonAt(view, frame), north: northOf(view), lightOf, sectorName });
  });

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

  return (
    <div className="navmap-stage">
      {/* (data-focus: where the focus is drawn, in the stage's pixels: the browser checks measure the ship from it;
          data-range: how far a hand's width reaches, which they wait on a zoom by) */}
      <div ref={box} className="navmap-chart" data-level={level} data-pitched={pitched || undefined} data-dragging={dragging || undefined} data-focus={`${+frame.cx.toFixed(1)},${+frame.cy.toFixed(1)}`} data-range={Math.round(view.range)} data-driving={driving || undefined} data-spot={onSpot ? '' : undefined} {...handlers} onClick={onSpot ? spotClick : undefined}>
        <canvas ref={canvas} className="navmap-canvas" aria-hidden="true" />
        <svg className="navmap-svg" viewBox={`0 0 ${frame.w} ${frame.h}`} preserveAspectRatio="none" aria-hidden="true">
          {/* the crew's war (front.js): its sectors in a line, each in the colour of the side that holds it, and the front */}
          {front && (
            <g className="navmap-war">
              <polyline points={front.sectors.map((sec) => { const a = at(view, frame, sec.at); return `${a.x},${a.y}`; }).join(' ')} className="navmap-war-line" />
              {front.sectors.map((sec, i) => {
                const a = at(view, frame, sec.at);
                return <circle key={sec.id} cx={a.x} cy={a.y} r={i === front.contested ? 7 : 4.5} fill={front.colours[sec.owner]} className="navmap-war-sector" />;
              })}
              <circle cx={frontAt.x} cy={frontAt.y} r="14" className="navmap-war-front" />
            </g>
          )}
          {courseAt && <line x1={shipAt.x} y1={shipAt.y} x2={courseAt.x} y2={courseAt.y} className="navmap-course" data-drive={course.drive ?? 'plot'} />}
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
                {shipMesh && <ellipse rx={+(shipLong * 0.42).toFixed(1)} ry={+(shipLong * 0.3).toFixed(1)} className="navmap-ship-shadow" />}
              </g>
              {/* (the ship lies on it too, turning in the plane's own turn; it flattens by half as much as the plane does, so it still reads as itself seen from low over it) */}
              <g transform={`scale(1 ${+Math.sqrt(flat).toFixed(3)})`}>
                <g transform={`rotate(${+turn.toFixed(2)}) scale(${+shipScale.toFixed(3)})`}>
                  <path d="M12 0 L62 -17 A64 64 0 0 1 62 17 Z" className="navmap-ship-beam" />
                  {/* (under way across the chart: its wake, back along the way it came) */}
                  {driving && <path d="M-14 -5 L-74 0 L-14 5 Z" className="navmap-ship-wake" />}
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
        <ul className="navmap-places" aria-label="Places">
          {listed.map((p) => {
            const { mark } = p;
            const off = p.side === null || undefined;
            // (a generated place under the core's names or dots, or a live mark's name, gives way, hidden: its li
            // stays, empty, till the list lights it, which keeps it on the chart and so never under; the dots
            // of what moves hide none)
            const hidden = p.under;
            const name = hidden ? null : (
              <span className="navmap-name" style={{ '--lx': `${p.dx}px`, '--ly': `${p.dy}px` }} data-off={off}>
                {mark.name}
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
              <li key={mark.id} style={{ ...pct(frame, p.x, p.y), '--c': mark.color }} data-id={mark.id} data-kind={mark.kind === 'moon' ? 'world' : mark.kind} data-side={p.side ?? undefined} data-stem={stem} data-quiet={off} data-under={p.under || undefined} data-dim={dim?.has(mark.id) || undefined} data-hover={hover === mark.id || undefined} data-pick={pick === mark.id || undefined}>
                {hidden ? null : labelOnly(mark) ? (
                  <span className={`navmap-place ${LABELS[mark.kind]}`}>{name}</span>
                ) : mark.kind === 'area' ? (
                  // (a major area of the Expanse: its name is somewhere to go, the star system at its middle)
                  onSpot ? (
                    <button type="button" className="navmap-place navmap-region-btn navmap-area" onClick={() => onSpot(mark.at)}>
                      {name}
                    </button>
                  ) : (
                    <span className="navmap-place navmap-region-btn navmap-area">{name}</span>
                  )
                ) : REGION_OF[mark.id] ? (
                  <button type="button" className="navmap-place navmap-region-btn" onClick={() => onRegion?.(REGION_OF[mark.id])}>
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
          {front && (
            <li style={{ ...pct(frame, frontAt.x, frontAt.y), '--c': '#ffb347' }} data-kind="front">
              <button type="button" className="navmap-place navmap-frontbtn" disabled={frontOff} onClick={onFront ?? undefined} title={frontTitle}>
                <span className="navmap-name">{front.name}</span>
              </button>
            </li>
          )}
        </ul>
        {out && (
          <button type="button" className="navmap-out" style={{ left: `${frame.cx}px` }} onClick={out.onClick}>
            {out.icon} {out.label}
          </button>
        )}
      </div>
      {(readout || tools) && (
        <div className="navmap-bar">
          {readout && <p className="navmap-readout">{readout}</p>}
          {/* the helm: how the ship is driven on the chart, or why it can't be */}
          {helmNote && (
            <p className="navmap-readout navmap-helm" data-driving={driving || undefined}>
              {driving ? CHART_WORDS.helm.under : helmNote}
            </p>
          )}
          {/* the chart's scale: what one of its squares is */}
          <p className="navmap-readout navmap-scale">{CHART_WORDS.squares(gridSteps(view.range, frame.r).sectors)}</p>
          {tools && <ChartTools {...tools} />}
        </div>
      )}
    </div>
  );
}
