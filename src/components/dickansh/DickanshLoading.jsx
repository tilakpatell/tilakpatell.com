import { useEffect, useMemo, useRef, useState } from 'react';
import { nameOf } from './names';
import { gopuram, garland, kolam } from './loadart';
import { PARTY_STAGES, STAGES, TIFFIN_STAGES, kolamFills, place, rise, stageOf, tipsFor, worldAt } from './loadplan';
import './dickansh-loading.css';

// The world's front door while it loads: its name over the gopuram at dusk,
// a marigold garland across the top, diyas either side, and a kolam drawn in
// light over the tower a stroke at a time as the load goes on, with a line in the world's
// voice for each stage and a bar that never goes back (./loadplan.js says
// which stage is which; ./loadart.js draws the pictures). The stages are
// real: the hook's status and prepare progress (lib/three/useScene) and what
// the scene tells the page as it builds (./scene.js, `load`). It stays until
// the first frame is drawn (status 'on'), then fades (at once, under less
// motion) and says so (`onGone`). Tips from what the world offers turn
// over meanwhile, in a finger's words on touch.
//
// <DickanshLoading status boot progress touch reduced onGone />
// <PartyLoading of step value done pill reduced onGone />: the same look, lighter, over the
//   party's first build (`of` 'party') or the Tiffin House's ('tiffin'): over the whole
//   screen, or (`pill`: the hero's countdown is on, or you're walking) a card at the top

const TIP_MS = 5200;
const FADE_MS = 650;
const STROKES = 6;

function Kolam({ value, small = false }) {
  const art = useMemo(kolam, []);
  const fills = kolamFills(STROKES, value);
  return (
    <svg className={`dkl-kolam${small ? ' dkl-kolam-small' : ''}`} viewBox="-104 -104 208 208" aria-hidden="true" focusable="false">
      <g className="dkl-dots">
        {art.dots.map((d) => (
          <circle key={`${d.x},${d.y}`} cx={d.x} cy={d.y} r="2.6" />
        ))}
      </g>
      <g className="dkl-strokes">
        {art.strokes.map((d, i) => (
          <path key={d.slice(0, 24)} d={d} pathLength="1" strokeDasharray="1 1" strokeDashoffset={1 - (fills[i] ?? 0)} data-n={i} />
        ))}
      </g>
    </svg>
  );
}

function Diya({ delay = 0 }) {
  return (
    <svg className="dkl-diya" viewBox="-30 -64 60 76" aria-hidden="true" focusable="false" style={{ '--dkl-delay': `${delay}s` }}>
      <ellipse className="dkl-diya-glow" cx="0" cy="-26" rx="26" ry="30" />
      <path className="dkl-diya-flame" d="M0 -58 C6 -44 9 -34 6 -26 C4 -21 -4 -21 -6 -26 C-9 -34 -6 -44 0 -58 Z" />
      <path className="dkl-diya-core" d="M0 -40 C3 -34 3.5 -29 2.4 -26 C1.4 -24 -1.4 -24 -2.4 -26 C-3.5 -29 -3 -34 0 -40 Z" />
      <path className="dkl-diya-bowl" d="M-26 -18 C-22 -2 -10 6 0 6 C10 6 22 -2 26 -18 C14 -12 -14 -12 -26 -18 Z" />
      <path className="dkl-diya-rim" d="M-26 -18 C-14 -12 14 -12 26 -18" />
    </svg>
  );
}

function Garland() {
  const g = useMemo(() => garland(), []);
  return (
    <svg className="dkl-garland" viewBox="0 0 1200 120" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      {g.leaves.map((l) => (
        <path key={`l${l.x}`} className="dkl-leaf" d={`M${l.x} ${l.y - 6} c7 6 7 16 0 24 c-7 -8 -7 -18 0 -24 Z`} />
      ))}
      {g.flowers.map((m, i) => (
        // (index keys: the garland is drawn once and never reordered)
        <g key={i} className={m.tone ? 'dkl-marigold dkl-marigold-yellow' : 'dkl-marigold'}>
          <circle cx={m.x} cy={m.y} r={m.r} />
          <circle className="dkl-marigold-heart" cx={m.x} cy={m.y} r={m.r * 0.42} />
        </g>
      ))}
    </svg>
  );
}

function Temple() {
  const g = useMemo(() => gopuram(), []);
  const wall = 300;
  return (
    <svg className="dkl-temple" viewBox={`${-wall - 20} ${-g.height} ${2 * wall + 40} ${g.height + 6}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="dkl-stone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b100c" />
          <stop offset="1" stopColor="#120605" />
        </linearGradient>
      </defs>
      {/* the compound wall, either side, its top in a row of merlons */}
      <path className="dkl-wall" d={`M${-wall} 0 L${-wall} -44 ${Array.from({ length: 14 }, (_, i) => `L${-wall + i * 22} -44 L${-wall + i * 22 + 6} -50 L${-wall + i * 22 + 16} -50 L${-wall + i * 22 + 22} -44`).join(' ')} L${wall} -44 ${Array.from({ length: 14 }, (_, i) => `L${wall - i * 22} -44 L${wall - i * 22 - 6} -50 L${wall - i * 22 - 16} -50 L${wall - i * 22 - 22} -44`).join(' ')} L${wall} 0 Z`} />
      <path className="dkl-tower" d={g.d} fill="url(#dkl-stone)" />
      <g className="dkl-niches">
        {g.niches.map((n) => (
          <rect key={`${n.x},${n.y}`} x={n.x - n.w / 2} y={n.y - n.h / 2} width={n.w} height={n.h} rx={n.w / 2} />
        ))}
      </g>
      <g className="dkl-kalasams">
        {g.kalasams.map((k) => (
          <path key={k.x} d={`M${k.x} ${k.y - k.h} C${k.x + 4} ${k.y - k.h * 0.6} ${k.x + 6} ${k.y - k.h * 0.3} ${k.x + 3} ${k.y} L${k.x - 3} ${k.y} C${k.x - 6} ${k.y - k.h * 0.3} ${k.x - 4} ${k.y - k.h * 0.6} ${k.x} ${k.y - k.h} Z`} />
        ))}
      </g>
      <path className="dkl-door" d={`M${-g.door.w / 2} 0 L${-g.door.w / 2} ${-g.door.h * 0.7} Q0 ${-g.door.h * 1.2} ${g.door.w / 2} ${-g.door.h * 0.7} L${g.door.w / 2} 0 Z`} />
    </svg>
  );
}

// the tips, turning over; the first one picked by the visit, so a second load isn't the same
function useTip(touch, on) {
  const tips = tipsFor(touch);
  const [n, setN] = useState(() => Math.floor((Date.now() / TIP_MS) % tips.length));
  useEffect(() => {
    if (!on) return undefined;
    const t = setInterval(() => setN((k) => (k + 1) % tips.length), TIP_MS);
    return () => clearInterval(t);
  }, [on, tips.length]);
  return { tip: tips[n % tips.length], n };
}

// the bar's value, held from going back; and when the screen is done, its fade
function useBar(value, done, reduced, onGone) {
  const top = useRef(0);
  top.current = rise(top.current, done ? 1 : value);
  const [leaving, setLeaving] = useState(false);
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (!done) {
      setLeaving(false);
      return undefined;
    }
    setLeaving(true);
    const t = setTimeout(() => gone.current?.(), reduced ? 0 : FADE_MS);
    return () => clearTimeout(t);
  }, [done, reduced]);
  return { bar: top.current, leaving };
}

export default function DickanshLoading({ status, boot = null, progress = null, touch = false, reduced = false, onGone }) {
  // (the module's own download has no count: how long it's been, for the bar's creep)
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  const fetching = !boot && (status === 'idle' || status === 'loading');
  useEffect(() => {
    if (!fetching) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [fetching]);
  const at = worldAt({ status, boot, progress, waited: now - since });
  const done = status === 'on';
  const { bar, leaving } = useBar(at.value, done, reduced, onGone);
  const stage = stageOf(STAGES, Math.max(bar, place(STAGES, at.step, 0)));
  const { tip, n } = useTip(touch, !done);
  const pct = Math.round(bar * 100);

  return (
    <div className="dkl" data-leaving={leaving ? '' : undefined} data-touch={touch ? '' : undefined}>
      <div className="dkl-sky" aria-hidden="true">
        <span className="dkl-sun" />
        <span className="dkl-stars" />
      </div>
      <Garland />
      <div className="dkl-diyas" aria-hidden="true">
        <Diya delay={0} />
        <Diya delay={0.37} />
        <Diya delay={0.81} />
      </div>
      <div className="dkl-diyas dkl-diyas-right" aria-hidden="true">
        <Diya delay={0.55} />
        <Diya delay={0.12} />
        <Diya delay={0.93} />
      </div>
      <div className="dkl-door-light" aria-hidden="true" />

      <div className="dkl-front">
        <p className="dkl-welcome">
          <span lang="te">స్వాగతం</span> · Welcome to
        </p>
        <h1 className="dkl-title">
          Dickansh <span className="dkl-amp">&amp;</span> Deekbeggers <span className="dkl-universe">Universe</span>
        </h1>
        <p className="dkl-honour">The museum of {nameOf('king')}</p>

        <div className="dkl-progress" role="progressbar" aria-label="Loading the world" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${stage.words}, ${pct}%`}>
          <div className="dkl-track">
            <span className="dkl-fill" style={{ transform: `scaleX(${bar})` }} />
          </div>
        </div>
        <p className="dkl-stage" role="status" aria-live="polite">
          <span key={stage.id} className="dkl-stage-words">
            {done ? 'The gates are open' : `${stage.words}…`}
          </span>
          <span className="dkl-pct">{pct}%</span>
        </p>
        <p className="dkl-tip" aria-live="off">
          <span key={n} className="dkl-tip-words">
            {tip}
          </span>
        </p>
        {/* (drawn in light over the gopuram's kalasams, which stand right under it) */}
        <Kolam value={bar} />
      </div>
      <Temple />
    </div>
  );
}

// the party's first build, or the Tiffin House's, in the same look and lighter. `value` is
// how far its stage has got, or a ref to it, read a few times a second into the card's own
// state: the page then commits on a new stage only, not on every word of the build's slices
const READ_MS = 120;
export function PartyLoading({ of = 'party', step, value = 0, done = false, pill = false, reduced = false, onGone }) {
  const stages = of === 'tiffin' ? TIFFIN_STAGES : PARTY_STAGES;
  const known = stages.some((s) => s.id === step);
  const live = typeof value === 'object' && value !== null;
  const [read, setRead] = useState(() => (live ? value.current : value));
  useEffect(() => {
    if (!live) return undefined;
    setRead(value.current);
    const id = setInterval(() => setRead(value.current), READ_MS);
    return () => clearInterval(id);
  }, [live, value, step]);
  const k = live ? read : value;
  const { bar, leaving } = useBar(known ? place(stages, step, k) : 0, done, reduced, onGone);
  const stage = stageOf(stages, bar);
  const pct = Math.round(bar * 100);
  return (
    <div className={`dkl-party dkl-party-${pill ? 'pill' : 'full'}`} data-leaving={leaving ? '' : undefined}>
      <div className="dkl-party-card">
        <Kolam value={bar} small />
        <div className="dkl-party-words">
          <p className="dkl-party-where">{of === 'tiffin' ? 'The Tiffin House' : 'The party at Granby Ct'}</p>
          <p className="dkl-stage" role="status" aria-live="polite">
            <span className="dkl-stage-words">{done ? 'Ready' : `${stage.words}…`}</span>
          </p>
          <div className="dkl-progress" role="progressbar" aria-label={of === 'tiffin' ? 'Loading the Tiffin House' : 'Loading the party'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="dkl-track">
              <span className="dkl-fill" style={{ transform: `scaleX(${bar})` }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
