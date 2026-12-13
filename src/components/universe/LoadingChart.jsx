import { memo } from 'react';
import { CHART, chartedAt, litBands, reachAt } from './loadingChart';
import { LOADING_WORDS } from './words';
import './loadingChart.css';

// The chart behind the progress, “Charting the universe” (LoadingVeil's
// backdrop, UniverseLoading.jsx): the place the ship is going from above,
// charted out from its middle as it loads (loadingChart.js says where
// everything is, which chart, and how far is charted at each step). A ring
// marks how far it reaches, and a sweep turns inside it; each world it has
// charted lights as the sweep passes. As the reach takes in a neighbourhood,
// its worlds and its name come up, and a universe's generated systems a band
// of reach at a time. Where the ship is bound has its mark (`mark`, from
// loadingChart.js's markOn), a course drawn out to it with the reach, and lit
// once the reach is there; past the rim, the mark is on it, pointing out.
// How many is ChartedCount's, the line under the bar.
//
// Every move is a transform or an opacity, so the browser runs it on its own
// while the page is busy sending the world to the graphics chip: nothing
// that changes is in the paper's SVG, whose every change was a repaint of all
// of it (the courses fading in were, a frame at a time). The sweep starts
// with the chart, and each world's light waits for its own bearing, so the
// two meet. With reduced motion there's no sweep and no lights, and the reach
// steps out. The paper (the stars, the rings, the bearings), the middle and
// the bands of systems never change but to light, so a step of the load
// renders only what it moves: the reach and what it has taken in.
//
// <LoadingChart k={0.4} chart={chartFor('universe', seed)} mark={{ ...markOn(chart, at), tag: 'Your ship' }} />
//   k: the load's progress, 0…1
// <ChartedCount k={0.4} chart={chart} />   “6 of 13 worlds charted · 3 of 7 regions · 120 systems”

const SWEEP_S = 6; // a turn of the sweep (loadingChart.css's --lchart-turn)
const COURSE_MIN = 0.12; // a mark nearer the middle than this has no course drawn to it

const at = (x, y) => ({ '--x': x, '--y': y });
const NBSP = ' '; // (a world's name, and the dot after it, kept on one line)
const rad = (b) => (b * Math.PI) / 180;

// the bearings round the rim, every 5°, longer every 30°: one path
const TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = rad(i * 5);
  const out = i % 6 === 0 ? 1.04 : 1.02;
  const f = (v) => Math.round(v * 10000) / 10000;
  return `M${f(Math.sin(a))} ${f(-Math.cos(a))}L${f(Math.sin(a) * out)} ${f(-Math.cos(a) * out)}`;
}).join('');

const Paper = memo(function Paper({ chart }) {
  return (
    <svg className="lchart-grid" viewBox="-1.2 -1.2 2.4 2.4">
      <g className="lchart-stars">
        {chart.stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.s * 0.0028} opacity={s.a} />
        ))}
      </g>
      <g className="lchart-lines">
        {chart.spokes.map((b) => (
          <line key={b} x1="0" y1="0" x2={Math.sin(rad(b))} y2={-Math.cos(rad(b))} />
        ))}
        {chart.rings.map((r) => (
          <circle key={r.label} r={r.r} />
        ))}
        <circle className="lchart-rim" r="1" />
      </g>
      <path className="lchart-ticks" d={TICKS} />
      <g className="lchart-bearings">
        {chart.spokes.filter((b) => b % 90 === 0).map((b) => (
          <text key={b} x={Math.sin(rad(b)) * 1.1} y={-Math.cos(rad(b)) * 1.1}>
            {String(b).padStart(3, '0')}
          </text>
        ))}
      </g>
      {/* (up the 000 spoke, where no neighbourhood lies) */}
      <g className="lchart-ranges">
        {chart.rings.map((r) => (
          <text key={r.label} x="0.014" y={-r.r - 0.014}>
            {r.label}
          </text>
        ))}
      </g>
    </svg>
  );
});

// a universe's generated systems, a band of reach an SVG of its own, so a
// band lighting fades one small layer and repaints nothing
const Bands = memo(function Bands({ bands, lit }) {
  return bands.map((b, i) =>
    b.systems.length ? (
      <svg key={b.r} className="lchart-band" viewBox="-1.2 -1.2 2.4 2.4" data-on={i < lit || undefined}>
        {b.systems.map((s) => (
          <circle key={s.id} cx={s.x} cy={s.y} r="0.0042" fill={s.c} />
        ))}
      </svg>
    ) : null,
  );
});

const Home = memo(function Home({ chart }) {
  return (
    <div className="lchart-home" data-chart={chart.kind}>
      <span className="lchart-sun" />
      {chart.home.map((s) => (
        <span key={s.id} className="lchart-station" style={{ ...at(s.x, s.y), '--c': s.swatch }} />
      ))}
      <span className="lchart-home-name">{chart.centre}</span>
    </div>
  );
});

function Mark({ mark, reach }) {
  const there = mark.out ? reach >= 1 : mark.r <= reach;
  return (
    <>
      {mark.r > COURSE_MIN && <i className="lchart-way" style={{ '--d': mark.r, '--b': mark.bearing, '--k': Math.min(1, reach / mark.r) }} />}
      <div className="lchart-mark" data-on={there || undefined} data-out={mark.out ? '' : undefined} style={{ ...at(mark.x, mark.y), '--b': mark.bearing }}>
        <i className="lchart-mark-ring" />
        <span className="lchart-mark-tag">
          {mark.tag}
          {mark.out ? <small>{LOADING_WORDS.out(mark.out)}</small> : null}
        </span>
      </div>
    </>
  );
}

export default function LoadingChart({ k = 0, chart = CHART, mark = null }) {
  const reach = reachAt(k);
  return (
    <div className="lchart" aria-hidden="true" data-chart={chart.kind} style={{ '--lchart-turn': `${SWEEP_S}s` }}>
      <div className="lchart-stage">
        <div className="lchart-disc">
          <Paper chart={chart} />
          <Bands bands={chart.bands} lit={litBands(k)} />
          {/* the course out to each neighbourhood it has charted */}
          {chart.regions.map((r) => (
            <i key={r.id} className="lchart-course" data-on={r.r <= reach || undefined} style={{ '--d': r.r, '--b': r.bearing }} />
          ))}
          {/* how far it's charted: the ring, and the sweep turning inside it */}
          <div className="lchart-reach" style={{ '--reach': reach }}>
            <div className="lchart-sweep" />
          </div>
          <Home chart={chart} />
          {chart.regions.map((r) => (
            <div key={r.id} className="lchart-region" data-on={r.worlds.some((w) => w.r <= reach) || undefined} data-side={r.side} style={{ ...at(r.x, r.y), '--e': r.extent }}>
              {r.worlds.map((w) => (
                <span key={w.id} className="lchart-world" data-on={w.r <= reach || undefined} style={{ ...at(w.x - r.x, w.y - r.y), '--c': w.swatch, '--b': w.bearing }}>
                  <i className="lchart-ping" />
                </span>
              ))}
              <span className="lchart-name">
                {r.name}
                {(r.worlds.length > 1 || r.worlds[0].world !== r.name) && <small>{r.worlds.map((w) => w.world.replaceAll(' ', NBSP)).join(`${NBSP}· `)}</small>}
              </span>
            </div>
          ))}
          {mark && <Mark mark={mark} reach={reach} />}
        </div>
      </div>
    </div>
  );
}

// How much of it is charted, for the line under the bar (the chart is for
// the eye, and so is this: the bar's own words say how far along it is)
export function ChartedCount({ k = 0, chart = CHART }) {
  const { worlds, regions, systems, total } = chartedAt(k, chart);
  const many = total.regions > total.worlds - 1 ? null : total.regions; // (a chart whose worlds are each a region of its own: no count of them)
  return (
    <span className="lchart-count" aria-hidden="true">
      <b>{worlds}</b> of {total.worlds} worlds charted
      {many ? (
        <>
          {' '}· <b>{regions}</b> of {many} regions
        </>
      ) : null}
      {total.systems ? (
        <>
          {' '}· <b>{systems}</b> systems
        </>
      ) : null}
    </span>
  );
}
