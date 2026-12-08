import { CHART, chartedAt, reachAt } from './loadingChart';
import './loadingChart.css';

// The chart behind the loading card, “Charting the universe” (LoadingVeil's
// backdrop, UniverseMap.jsx): the universe from above, charted out from the
// home system as it loads (loadingChart.js says where everything is and how
// far is charted at each step). A ring marks how far it reaches, and a sweep
// turns inside it; each world it has charted lights as the sweep passes. As
// the reach takes in a neighbourhood, its worlds and its name come up. The
// count under it says how many.
//
// Every move is a transform or an opacity, so the browser runs it on its own
// while the page is busy sending the world to the graphics chip. The sweep
// starts with the chart, and each world's light waits for its own bearing,
// so the two meet. With reduced motion there's no sweep and no lights, and
// the reach steps out.
//
// <LoadingChart k={0.4} />   k: the load's progress, 0…1

const SWEEP_S = 6; // a turn of the sweep (loadingChart.css's --lchart-turn)

const at = (x, y) => ({ '--x': x, '--y': y });
const NBSP = '\u00a0'; // (a world's name, and the dot after it, kept on one line)

export default function LoadingChart({ k = 0 }) {
  const reach = reachAt(k);
  const { worlds, regions, total } = chartedAt(k);
  return (
    <div className="lchart" aria-hidden="true" style={{ '--lchart-turn': `${SWEEP_S}s` }}>
      <div className="lchart-stage">
        <div className="lchart-disc">
          <svg className="lchart-grid" viewBox="-1.2 -1.2 2.4 2.4">
            <g className="lchart-stars">
              {CHART.stars.map((s, i) => (
                <circle key={i} cx={s.x} cy={s.y} r={s.s * 0.0028} opacity={s.a} />
              ))}
            </g>
            <g className="lchart-lines">
              {CHART.spokes.map((b) => (
                <line key={b} x1="0" y1="0" x2={Math.sin((b * Math.PI) / 180)} y2={-Math.cos((b * Math.PI) / 180)} />
              ))}
              {CHART.rings.map((r) => (
                <circle key={r.label} r={r.r} />
              ))}
              <circle className="lchart-rim" r="1" />
            </g>
            <g className="lchart-ticks">
              {Array.from({ length: 72 }, (_, i) => i * 5).map((b) => {
                const a = (b * Math.PI) / 180;
                const long = b % 30 === 0;
                return <line key={b} x1={Math.sin(a)} y1={-Math.cos(a)} x2={Math.sin(a) * (long ? 1.04 : 1.02)} y2={-Math.cos(a) * (long ? 1.04 : 1.02)} />;
              })}
            </g>
            <g className="lchart-bearings">
              {CHART.spokes.filter((b) => b % 90 === 0).map((b) => (
                <text key={b} x={Math.sin((b * Math.PI) / 180) * 1.1} y={-Math.cos((b * Math.PI) / 180) * 1.1}>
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
          <div className="lchart-home">
            <span className="lchart-sun" />
            {CHART.home.map((s) => (
              <span key={s.id} className="lchart-station" style={{ ...at(s.x, s.y), '--c': s.swatch }} />
            ))}
            <span className="lchart-home-name">Home system</span>
          </div>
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
        <p className="lchart-count">
          <span className="lchart-count-n">
            {worlds}
            <span> / {total.worlds}</span>
          </span>
          <span className="lchart-count-words">
            worlds charted
            <br />
            {regions} of {total.regions} regions
          </span>
        </p>
      </div>
    </div>
  );
}
