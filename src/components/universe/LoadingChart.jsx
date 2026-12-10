import { memo } from 'react';
import { CHART, chartedAt, reachAt } from './loadingChart';
import './loadingChart.css';

// The chart behind the progress, “Charting the universe” (LoadingVeil's
// backdrop, UniverseMap.jsx): the universe from above, charted out from the
// home system as it loads (loadingChart.js says where everything is and how
// far is charted at each step). A ring marks how far it reaches, and a sweep
// turns inside it; each world it has charted lights as the sweep passes. As
// the reach takes in a neighbourhood, its worlds and its name come up. How
// many is ChartedCount's, the line under the bar.
//
// Every move is a transform or an opacity, so the browser runs it on its own
// while the page is busy sending the world to the graphics chip. The sweep
// starts with the chart, and each world's light waits for its own bearing,
// so the two meet. With reduced motion there's no sweep and no lights, and
// the reach steps out. The paper (the stars, the rings, the bearings) and
// the home system never change, so a step of the load renders only what it
// moves: the reach and what it has taken in.
//
// <LoadingChart k={0.4} />   k: the load's progress, 0…1
// <ChartedCount k={0.4} />   “6 of 13 worlds charted · 3 of 7 regions”
// <ShipBrief ship="xwing" flier={crewById('xwing')} />   the brief beside it

const SWEEP_S = 6; // a turn of the sweep (loadingChart.css's --lchart-turn)

const at = (x, y) => ({ '--x': x, '--y': y });
const NBSP = ' '; // (a world's name, and the dot after it, kept on one line)
const rad = (b) => (b * Math.PI) / 180;

// the bearings round the rim, every 5°, longer every 30°: one path
const TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = rad(i * 5);
  const out = i % 6 === 0 ? 1.04 : 1.02;
  const f = (v) => Math.round(v * 10000) / 10000;
  return `M${f(Math.sin(a))} ${f(-Math.cos(a))}L${f(Math.sin(a) * out)} ${f(-Math.cos(a) * out)}`;
}).join('');

const Paper = memo(function Paper() {
  return (
    <>
      <g className="lchart-stars">
        {CHART.stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s * 0.0028} opacity={s.a} />
        ))}
      </g>
      <g className="lchart-lines">
        {CHART.spokes.map((b) => (
          <line key={b} x1="0" y1="0" x2={Math.sin(rad(b))} y2={-Math.cos(rad(b))} />
        ))}
        {CHART.rings.map((r) => (
          <circle key={r.label} r={r.r} />
        ))}
        <circle className="lchart-rim" r="1" />
      </g>
      <path className="lchart-ticks" d={TICKS} />
      <g className="lchart-bearings">
        {CHART.spokes.filter((b) => b % 90 === 0).map((b) => (
          <text key={b} x={Math.sin(rad(b)) * 1.1} y={-Math.cos(rad(b)) * 1.1}>
            {String(b).padStart(3, '0')}
          </text>
        ))}
      </g>
      {/* (up the 000 spoke, where no neighbourhood lies) */}
      <g className="lchart-ranges">
        {CHART.rings.map((r) => (
          <text key={r.label} x="0.014" y={-r.r - 0.014}>
            {r.label}
          </text>
        ))}
      </g>
    </>
  );
});

const Home = memo(function Home() {
  return (
    <div className="lchart-home">
      <span className="lchart-sun" />
      {CHART.home.map((s) => (
        <span key={s.id} className="lchart-station" style={{ ...at(s.x, s.y), '--c': s.swatch }} />
      ))}
      <span className="lchart-home-name">Home system</span>
    </div>
  );
});

export default function LoadingChart({ k = 0 }) {
  const reach = reachAt(k);
  return (
    <div className="lchart" aria-hidden="true" style={{ '--lchart-turn': `${SWEEP_S}s` }}>
      <div className="lchart-stage">
        <div className="lchart-disc">
          <svg className="lchart-grid" viewBox="-1.2 -1.2 2.4 2.4">
            <Paper />
            <g className="lchart-courses">
              {CHART.regions.map((r) => (
                <line key={r.id} x1="0" y1="0" x2={r.x} y2={r.y} data-on={r.r <= reach || undefined} />
              ))}
            </g>
          </svg>
          {/* how far it's charted: the ring, and the sweep turning inside it */}
          <div className="lchart-reach" style={{ '--reach': reach }}>
            <div className="lchart-sweep" />
          </div>
          <Home />
          {CHART.regions.map((r) => (
            <div key={r.id} className="lchart-region" data-on={r.worlds.some((w) => w.r <= reach) || undefined} data-side={r.side} style={{ ...at(r.x, r.y), '--e': r.extent }}>
              {r.worlds.map((w) => (
                <span key={w.id} className="lchart-world" data-on={w.r <= reach || undefined} style={{ ...at(w.x - r.x, w.y - r.y), '--c': w.swatch, '--b': w.bearing }}>
                  <i className="lchart-ping" />
                </span>
              ))}
              <span className="lchart-name">
                {r.name}
                <small>{r.worlds.map((w) => w.world.replaceAll(' ', NBSP)).join(`${NBSP}· `)}</small>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// How much of it is charted, for the line under the bar (the chart is for
// the eye, and so is this: the bar's own words say how far along it is)
export function ChartedCount({ k = 0 }) {
  const { worlds, regions, total } = chartedAt(k);
  return (
    <span className="lchart-count" aria-hidden="true">
      <b>{worlds}</b> of {total.worlds} worlds charted · <b>{regions}</b> of {total.regions} regions
    </span>
  );
}

// The brief beside the chart, with a ship (LoadingVeil's `brief`): the ship
// you fly, pictured (the flight menu's portrait, on black: universe.css), who
// flies it, and the keys for the first minute, read while there's nothing
// else to do; on a touch screen, the words for the thumbs instead. Every map
// a ship flies wears it (the galaxy's and the Curve's veils too), each with
// its own keys after the throttle and the stick (`keys`: [[caps], what], the
// map's by default) and its own words for the thumbs (`touch`).
const MAP_KEYS = [
  [['M'], 'Nav map'],
  [['Esc'], 'Menu'],
];
const MAP_TOUCH = 'Drag to fly · the map and the rest are in the menu, top left';
export function ShipBrief({ ship, flier, keys = MAP_KEYS, touch = MAP_TOUCH }) {
  return (
    <>
      <p className="universe-brief-kicker">Your ship</p>
      <img className="universe-loading-ship" src={`/menu/ships/${ship}.webp`} alt="" width="480" height="260" decoding="async" />
      <p className="universe-brief-name">{flier.ship}</p>
      <p className="universe-brief-crew">{flier.label}</p>
      <ul className="universe-loading-keys">
        <li>
          <span><kbd className="hud-cap">W</kbd><kbd className="hud-cap">S</kbd></span>Throttle
        </li>
        <li>
          <span><kbd className="hud-cap">←</kbd><kbd className="hud-cap">→</kbd><kbd className="hud-cap">↑</kbd><kbd className="hud-cap">↓</kbd></span>Steer
        </li>
        {keys.map(([caps, what]) => (
          <li key={what}>
            <span>
              {caps.map((c) => (
                <kbd key={c} className="hud-cap">{c}</kbd>
              ))}
            </span>
            {what}
          </li>
        ))}
      </ul>
      <p className="universe-loading-touch">{touch}</p>
    </>
  );
}
