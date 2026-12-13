import { useEffect, useMemo, useRef, useState } from 'react';
import { BUBBLE_PALETTES, bubbles } from './bubbles';
import { CHART, chartOf, pickNext } from './chart';
import { CURVE_EDGE } from './places';

// The Curve's chart (piece 3 of its design), as a Citadel console shows it:
// the round plan of the Curve from above (chart.js), its wall the dial's
// glowing rim strung with the walled-off realities, the Citadel at the
// middle, the worlds in their colours, you as an arrow the way your nose
// points and the Gazorpians in red when they're on you. Beside it, the
// places a portal can open on, each with how far it is and which way
// ("2 o'clock", 12 dead ahead). A pick (an arrow key, a hover or a press)
// draws the portal's course from you to it on the plan; choosing one opens
// the portal. Where you are is read from the scene four times a second
// while it's open (`where`: the scene's where()).
//
// <CurveChart places here where onJump onHome /> (Esc, which shuts it, is the page's)

const LOOK = 250; // ms between reads of where you are
// the wall's bubbles, each at its angle round the rim (from above), in its reality's rim colour
const RIM = bubbles().map((b, i) => {
  const a = Math.atan2(b.dir[0], -b.dir[2]);
  const pal = typeof b.palette === 'number' ? BUBBLE_PALETTES[b.palette] : b.palette;
  // (drawn a third of its true size: whole, they'd hide the rim)
  return { key: i, x: Math.sin(a) * CHART.r, y: -Math.cos(a) * CHART.r, r: ((b.size / CURVE_EDGE) * CHART.r) / 3, colour: pal?.rim ?? '#9bff59' };
});
const far = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);

export default function CurveChart({ places, here = null, where = () => null, onJump, onHome }) {
  const [at, setAt] = useState(() => where());
  useEffect(() => {
    const t = setInterval(() => setAt(where()), LOOK);
    return () => clearInterval(t);
  }, [where]);
  const chart = useMemo(() => chartOf(places, at, CURVE_EDGE), [places, at]);
  const open = chart.places.filter((p) => p.id !== here);
  const [pick, setPick] = useState(null);
  const list = useRef(null);
  // (the list takes the keys: the first place is focused as it opens, the arrows move round it)
  useEffect(() => {
    list.current?.querySelector('button[data-place]')?.focus();
  }, []);
  const onKeyDown = (e) => {
    const ids = open.map((p) => p.id);
    const next = pickNext(ids, pick, e.key);
    if (next === pick || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    setPick(next);
    list.current?.querySelector(`button[data-place="${next}"]`)?.focus();
  };
  const picked = chart.places.find((p) => p.id === pick);
  const you = chart.you;
  return (
    <div className="curve-picker curve-console" role="dialog" aria-label="Where the portal opens" data-pad-menu>
      <header className="curve-console-head">
        <h2 className="curve-picker-title">Open a portal</h2>
        <span className="curve-console-tag">Citadel of Ricks · navigation</span>
      </header>
      <div className="curve-console-body">
        <svg className="curve-chart" viewBox="-112 -112 224 224" role="img" aria-label="The Central Finite Curve from above: the Citadel at the middle, the worlds round it, the wall at the edge">
          <defs>
            <radialGradient id="curve-chart-screen">
              <stop offset="0%" stopColor="#123b3f" />
              <stop offset="100%" stopColor="#0a1d24" />
            </radialGradient>
          </defs>
          <circle r={CHART.r} className="curve-chart-screen" fill="url(#curve-chart-screen)" />
          {[0.25, 0.5, 0.75].map((k) => (
            <circle key={k} r={CHART.r * k} className="curve-chart-ring" />
          ))}
          <path d={`M${-CHART.r} 0H${CHART.r}M0 ${-CHART.r}V${CHART.r}`} className="curve-chart-ring" />
          <circle r={CHART.r} className="curve-chart-wall" />
          {RIM.map((b) => (
            <circle key={b.key} cx={b.x} cy={b.y} r={b.r} fill={b.colour} className="curve-chart-bubble" />
          ))}
          {you && picked && <line x1={you.at[0]} y1={you.at[1]} x2={picked.at[0]} y2={picked.at[1]} className="curve-chart-course" />}
          {chart.places.map((p) => (
            <g key={p.id} transform={`translate(${p.at[0]} ${p.at[1]})`} className="curve-chart-place" data-picked={p.id === pick ? '' : undefined} data-here={p.id === here ? '' : undefined}>
              <circle r={p.dot} fill={p.colour}>
                <title>{p.label}</title>
              </circle>
              {p.id === pick && (
                <>
                  <circle r={p.dot + 2.5} className="curve-chart-pick" />
                  {/* (only the pick's name on the plan: the list names them all, and nine names would crowd it) */}
                  <text x={p.at[0] > 40 ? -(p.dot + 3) : p.dot + 3} y={2.6} textAnchor={p.at[0] > 40 ? 'end' : 'start'} className="curve-chart-label">
                    {p.label}
                  </text>
                </>
              )}
            </g>
          ))}
          {chart.hunters.map(([x, y], i) => (
            <path key={i} d="M0 -2.4L2.4 0L0 2.4L-2.4 0Z" transform={`translate(${x} ${y})`} className="curve-chart-hunter" />
          ))}
          {you && <path d="M0 -5L3.6 4L0 2L-3.6 4Z" transform={`translate(${you.at[0]} ${you.at[1]}) rotate(${you.turn})`} className="curve-chart-you" />}
        </svg>
        <div className="curve-console-list" ref={list} onKeyDown={onKeyDown}>
          <section aria-label="Space routes">
            <h3>Space routes</h3>
            <ul>
              <li>
                <button className="curve-place" onClick={onHome}>
                  Universe map <small>Out by Rick and Morty’s world</small>
                </button>
              </li>
              {open
                .filter((p) => p.id === 'citadel')
                .map((p) => (
                  <Place key={p.id} p={p} note="Space station" onPick={setPick} onJump={onJump} />
                ))}
            </ul>
          </section>
          <section aria-label="World surfaces">
            <h3>World surfaces</h3>
            <ul>
              {open
                .filter((p) => p.id !== 'citadel')
                .map((p) => (
                  <Place key={p.id} p={p} onPick={setPick} onJump={onJump} />
                ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function Place({ p, note, onPick, onJump }) {
  const how = p.dist === null ? note : `${far(p.dist)} away · ${p.clock} o’clock`;
  return (
    <li>
      <button className="curve-place" data-place={p.id} onClick={() => onJump(p.id)} onFocus={() => onPick(p.id)} onMouseEnter={() => onPick(p.id)}>
        <span className="curve-place-dot" style={{ background: p.colour }} aria-hidden="true" />
        {p.label} {how && <small>{note && p.dist !== null ? `${note} · ${how}` : how}</small>}
      </button>
    </li>
  );
}
