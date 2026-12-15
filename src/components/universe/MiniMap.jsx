import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { byId } from './universes';
import { FRAMES } from './chart/projection';
import { HAND_MARKS, REGIONS } from './chart/marks';
import { miniView, placeMarks, placeShip, ringOn } from './chart/place';
import { useChartView } from './chart/useChartView';
import { chartKey, ringStep } from './chart/input';
import ChartTools from './chart/ChartTools';
import { showWorldsAt } from './worldsNow';
import { spaceTime } from '../expanse/shared/orbits';
import './universe.css';

// The universe map drawn flat: the nav map's own chart (chart/projection.js
// and chart/place.js, on the same marks, chart/marks.js), seen from the 3D
// overview's tilt, round the sun, with the asteroid belt and a dot per place
// in its colour, the wonders and the Curve's worlds among them. It's Home's
// teaser (just the fandoms, each dot a link into the map) and the map itself
// when 3D is off (every place, each a button in one focus group: the arrow
// keys step through them, Home and End jump to the ends; `interactive`, it
// zooms and pans as the nav map's chart does, with + − 0 and its buttons).
const F = FRAMES.mini;
const W = F.w;
const H = F.h;
const pts = (list) => list.map(([u, v]) => `${(F.cx + u * F.r).toFixed(1)},${(F.cy + v * F.r).toFixed(1)}`).join(' ');
// Keep nearby places distinguishable at the overview's scale.
const dot = (mark) => (mark.kind === 'wonder' ? 3.5 : 4 + Math.min(3.5, (byId(mark.id)?.size ?? 0) * 0.065));
function dotHitRadius(place, items, scale) {
  let radius = dot(place.mark) * scale;
  for (const other of items) {
    const distance = Math.hypot(place.x - other.x, place.y - other.y) * scale;
    // Dots within one CSS pixel share a pointer position and follow the SVG's draw order.
    if (distance >= 1) radius = Math.min(radius, distance / 2);
  }
  return radius;
}
const SUN = HAND_MARKS.find((m) => m.shape === 'sun');
const BELT = REGIONS.find((r) => r.id === 'belt');
// The label's line height and total inline padding, in CSS pixels (.minimap-name).
const NAME_HEIGHT = 20;
const NAME_PADDING = 12;
const NAME_SIDES = ['right', 'left', 'up', 'down', 'upright', 'downright', 'upleft', 'downleft'];
const sunRadius = (p) => Math.max(3, p.size * 0.35);
// (a world goes by its fandom's name here, as it always has: Marvel, not Avengers HQ)
const labelOf = (mark) => byId(mark.id)?.label ?? mark.name;
const marksFor = (kind) => [
  ...HAND_MARKS.filter((m) => m.pickable && (!kind || byId(m.id)?.kind === kind)).map((m) => ({
    ...m,
    name: labelOf(m),
    priority: m.id === 'home' ? 90 : m.kind === 'station' ? 70 : m.priority,
  })),
  // Home's teaser only links to portfolio worlds, but keeps the Sun as a landmark.
  ...(kind ? [{ ...SUN, name: '', pickable: false }] : []),
];
const within = (offset, position, limit, extent) => Math.max(-position, Math.min(offset, limit - position - extent));

export default function MiniMap({ selected = null, onSelect, linkTo, kind = null, className = '', interactive = false, ship = null }) {
  // (the worlds that go round their stars, where the shared clock has them as the map is first
  // drawn: with no scene there is nothing else to say, worldsNow.js; with one, the scene's time stands)
  useState(() => showWorldsAt(spaceTime(Date.now())));
  const shown = useMemo(() => marksFor(kind), [kind]);
  const box = useRef(null);
  const list = useRef(null);
  const [open] = useState(() => miniView(shown));
  const chart = useChartView(box, { open, frame: F, orbit: false, hands: interactive });
  const [metrics, setMetrics] = useState(null);
  const [focused, setFocused] = useState(null);
  const [hovered, setHovered] = useState(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ctx = document.createElement('canvas').getContext('2d');
    let live = true;
    const size = () => {
      if (!live || !el.clientWidth) return;
      const widths = new Map();
      if (ctx) {
        const { fontSize, fontFamily } = getComputedStyle(list.current);
        ctx.font = `${fontSize} ${fontFamily}`;
        for (const { name } of shown) widths.set(name, Math.ceil(ctx.measureText(name).width));
      }
      setMetrics({ width: el.clientWidth, widths });
    };
    size();
    document.fonts?.ready.then(size);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null;
    ro?.observe(el);
    return () => {
      live = false;
      ro?.disconnect();
    };
  }, [shown]);
  const view = interactive ? chart.view : open;
  const width = metrics?.width ?? W;
  const scale = width / W;
  const active = focused ?? hovered;
  const measure = (name) => Math.min(width, (metrics?.widths.get(name) ?? name.length * 6.8) + NAME_PADDING);
  const shipAt = ship ? placeShip(view, ship, F) : null;
  const placed = placeMarks(view, shown, F, {
    levels: false,
    sides: NAME_SIDES,
    keep: [selected, active],
    scale,
    measure,
    height: NAME_HEIGHT,
    radius: (p) => (p.mark.shape === 'sun' ? sunRadius(p) : dot(p.mark) + (selected === p.id ? 6 : 0)),
    gap: 6,
    avoid: shipAt ? [{ ...shipAt, r: 10 }] : [],
  });
  const items = placed.filter((p) => p.mark.pickable);
  const ids = items.map((p) => p.id);
  const focusable = selected && ids.includes(selected) ? selected : ids[0];
  const sun = placed.find((p) => p.mark.shape === 'sun');

  const onKeyDown = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const act = interactive ? chartKey(e) : null;
    if (act) {
      e.preventDefault();
      ({ zoomIn: chart.zoomIn, zoomOut: chart.zoomOut, back: () => chart.goTo(open) })[act]();
      return;
    }
    if (!onSelect) return;
    const to = ringStep(ids, e.key, e.target.closest('.minimap-hit')?.dataset.id ?? selected);
    if (to === undefined) return;
    e.preventDefault();
    onSelect(to);
    list.current?.querySelector(`.minimap-hit[data-id="${to}"]`)?.focus();
  };

  return (
    <div className={`minimap ${className}`} data-selected={selected || undefined} data-level={interactive ? chart.level : undefined} onKeyDown={interactive ? onKeyDown : undefined}>
      <div ref={box} className="minimap-box" {...chart.handlers}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="minimap-svg">
          {/* the asteroid belt, a dotted band between the stations and the planets */}
          <polyline points={pts(ringOn(view, BELT.centre, BELT.radius))} fill="none" stroke="#9a8f80" strokeOpacity="0.35" strokeWidth="3" strokeDasharray="1 3" />
          {sun && <circle cx={sun.x} cy={sun.y} r={sunRadius(sun)} fill="#ffb347" opacity="0.9" />}
          {items.map((p) => (
            <g key={p.id} className="minimap-planet" data-on={selected === p.id || undefined}>
              {Math.hypot(p.x - p.footX, p.y - p.footY) >= 1.5 && <line x1={p.footX} y1={p.footY} x2={p.x} y2={p.y} className="minimap-stem" />}
              {selected === p.id && <circle cx={p.x} cy={p.y} r={dot(p.mark) + 6} fill="none" stroke={p.mark.color} strokeOpacity="0.6" />}
              {p.mark.shape === 'dot' ? <circle cx={p.x} cy={p.y} r={dot(p.mark)} fill={p.mark.color} /> : <circle cx={p.x} cy={p.y} r={dot(p.mark)} fill="none" stroke={p.mark.color} strokeWidth="1.6" strokeDasharray={p.mark.shape === 'portal' ? '2 1.5' : undefined} />}
            </g>
          ))}
          {shipAt && (
            <g transform={`translate(${+shipAt.x.toFixed(2)} ${+shipAt.y.toFixed(2)}) rotate(${+shipAt.angle.toFixed(2)})`} className="minimap-ship" data-edge={shipAt.edge || undefined}>
              <path d="M9 0 L-6 -5 L-3 0 L-6 5 Z" />
            </g>
          )}
        </svg>
        <ul ref={list} className="minimap-labels" aria-label="Universes" onKeyDown={interactive ? undefined : onKeyDown}>
          {items.map((p) => {
            const style = {
              left: `${(p.x / W) * 100}%`,
              top: `${(p.y / H) * 100}%`,
              '--swatch': p.mark.color,
              '--dot-hit-radius': `${dotHitRadius(p, items, scale)}px`,
            };
            const label = p.mark.name;
            const current = selected === p.id || active === p.id;
            const nameStyle = {
              '--name-x': `${within(p.dx, p.x * scale, width, measure(label))}px`,
              '--name-y': `${within(p.dy, p.y * scale, H * scale, NAME_HEIGHT)}px`,
              maxWidth: width,
            };
            const attention = {
              onFocus: (e) => {
                if (e.currentTarget.matches(':focus-visible')) setFocused(p.id);
              },
              onBlur: () => setFocused(null),
              onPointerEnter: (e) => {
                // A name already on the chart stays under the pointer.
                if (p.side === null && e.pointerType !== 'touch') setHovered(p.id);
              },
              onPointerLeave: () => setHovered(null),
            };
            const inner = (
              <span className="minimap-name" style={nameStyle} data-off={p.side === null && !current ? '' : undefined}>
                {label}
              </span>
            );
            return (
              <li key={p.id} style={style} className="minimap-item" data-id={p.id} data-kind={p.mark.kind} data-current={current || undefined}>
                {linkTo ? (
                  <Link to={linkTo(p.id)} className="minimap-hit" data-id={p.id} aria-label={label} {...attention}>
                    {inner}
                  </Link>
                ) : (
                  <button type="button" className="minimap-hit" data-id={p.id} aria-label={label} aria-pressed={selected === p.id} tabIndex={p.id === focusable ? 0 : -1} onClick={() => onSelect?.(p.id)} {...attention}>
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {interactive && <ChartTools className="minimap-tools" buttonClass="chip" onZoomIn={chart.zoomIn} onZoomOut={chart.zoomOut} onFit={() => chart.goTo(open)} fitted={chart.view === open} />}
    </div>
  );
}
