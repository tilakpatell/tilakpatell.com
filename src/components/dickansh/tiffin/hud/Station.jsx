import { useRef } from 'react';
import { RiCheckLine, RiCloseLine, RiKnifeLine, RiLoopRightLine, RiStarFill, RiStarLine } from 'react-icons/ri';
import { TOPPINGS } from '../menu';
import { INGREDIENTS } from '../stations/stove';
import { gauge, onShelf, pictured, stepWord, tier } from '../cues';
import { onWorktop } from '../tools';
import { hasFoodIcon } from './foodart';
import FoodIcon from './foodicons';
import { BaseIcon, FoldIcon } from './icons';

// A station as Papa's games run one: no sentences. Along the foot, the
// dish's steps in a word each (done, now, to come) and the one control the
// step wants: a big Hold, the pad to circle, a choice to tap, or the
// button that ends it, or the board to cut on. What's cooked with (the
// stove's ingredients, the tawa's toppings) isn't here but out on the
// worktop in 3D, dragged there or taken by its number (../bins.js, ../cues.js onShelf), and so is
// every pour, count and choice (../worktop.js, ../tools.js): here only the
// word to drag it and its key. Beside the work, a tall gauge drawn as what it
// measures (a level filling, a browning from pale to burnt, a time running
// on) with the band to stop in and its star, lit when you're in it. A step
// with a skill to it says how you're doing it: the pad's ring steady or not,
// the moment's button lit while it's time, each piece in the oil its own
// browning to take, the beat to pull on. When
// the dish is done, a stamp over the work: its tier, its stars and each
// step's mark.

const TURN = Math.PI * 2;
// (an option's word: a fold's, a base's or a topping's short name)
const SHORT = {
  chilli: 'Chilli',
  masala: 'Masala',
  roll: 'Roll',
  triangle: 'Triangle',
  half: 'Half',
  plate: 'Plate',
  leaf: 'Leaf',
  tumbler: 'Tumbler',
};
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

function Gauge({ g, label }) {
  return (
    <div className="tf-gauge" data-kind={g.kind} data-in={g.inBand || undefined} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(g.value * 100)}>
      <span className="tf-gauge-track">
        {g.target && (
          <span
            className="tf-gauge-band"
            style={{
              bottom: `${g.target[0] * 100}%`,
              height: `${(g.target[1] - g.target[0]) * 100}%`,
            }}
          >
            <RiStarFill aria-hidden="true" />
          </span>
        )}
        <span className="tf-gauge-fill" style={{ height: `${g.value * 100}%` }} />
      </span>
    </div>
  );
}

// how fast you're going against an even pace: its word, or none while you're not turning
const paceOf = (p) => (!p || p.rate < 0.05 ? null : p.rate > p.band[1] ? 'fast' : p.rate < p.band[0] ? 'slow' : 'in');
const PACE_WORD = { fast: 'Slower', slow: 'Quicker', in: 'Steady' };

// the stirring pad: round and round with a finger or the mouse (or hold Space);
// with a pace, the ring says whether you're going steady, too fast or too slow
function CirclePad({ onTurn, pace }) {
  const at = paceOf(pace);
  const last = useRef(null);
  const angle = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  };
  return (
    <div
      className="tf-pad"
      data-pace={at ?? undefined}
      role="button"
      tabIndex={-1}
      aria-label="Circle here (or hold Space)"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        last.current = angle(e);
      }}
      onPointerMove={(e) => {
        if (last.current == null) return;
        const a = angle(e);
        let d = a - last.current;
        if (d > Math.PI) d -= TURN;
        if (d < -Math.PI) d += TURN;
        last.current = a;
        if (Math.abs(d) > 0.001) onTurn(Math.abs(d));
      }}
      onPointerUp={() => (last.current = null)}
      onPointerCancel={() => (last.current = null)}
    >
      <span className="tf-pad-ring" aria-hidden="true" />
      <RiLoopRightLine className="tf-pad-arrow" aria-hidden="true" />
      <kbd>Space</kbd>
      {at && (
        <b className="tf-pad-pace" role="status">
          {PACE_WORD[at]}
        </b>
      )}
    </div>
  );
}

// the one thing to do while it cooks, at the right moment: lit while it's time
function Moment({ m, act }) {
  return (
    <button type="button" className="tf-btn tf-big tf-moment" data-now={m.now || undefined} disabled={m.done} onClick={() => act('tap', m.id)}>
      {m.done ? <RiCheckLine aria-hidden="true" /> : null} {m.label} <kbd>Space</kbd>
    </button>
  );
}

// a browning, pale to golden to burnt, as a colour
const RAMP = [
  [0, [246, 226, 178]],
  [0.5, [222, 150, 52]],
  [0.7, [176, 96, 26]],
  [1, [52, 28, 12]],
];
function brownHex(v) {
  const k = RAMP.findIndex(([at]) => at >= v);
  if (k <= 0) return `rgb(${RAMP[0][1].join(',')})`;
  const [a, ca] = RAMP[k - 1];
  const [b, cb] = RAMP[k];
  const t = (v - a) / (b - a);
  return `rgb(${ca.map((x, i) => Math.round(x + (cb[i] - x) * t)).join(',')})`;
}

// the pieces in the oil, each its own browning: take each (tap it, or its number) as it goes golden
function Pieces({ c, act }) {
  return (
    <ol className="tf-pieces" aria-label="Each piece">
      {c.pieces.map((p, i) => (
        <li key={p.id}>
          <button
            type="button"
            className="tf-piece"
            style={{ '--b': brownHex(p.value) }}
            data-in={(!p.done && c.target && p.value >= c.target[0] && p.value <= c.target[1]) || undefined}
            disabled={p.done}
            aria-label={`Piece ${i + 1}`}
            onClick={() => act('tap', p.id)}
          >
            {p.done ? <RiCheckLine aria-hidden="true" /> : <kbd>{i + 1}</kbd>}
          </button>
        </li>
      ))}
    </ol>
  );
}

// the pull on the beat: a ring that closes on each beat, and the pull
function Beat({ c, act }) {
  const b = c.beat;
  const near = Math.min(b.phase, 1 - b.phase) <= b.slack;
  return (
    <div className="tf-beat">
      <span className="tf-beat-ring" style={{ '--p': b.phase }} data-on={near || undefined} aria-hidden="true" />
      <button type="button" className="tf-btn tf-big" onClick={() => act('tap', 'pull')}>
        Pull <kbd>Space</kbd>
      </button>
      <span className="tf-beat-count" aria-label={`${b.hits} on the beat, ${b.misses} off it`}>
        {'●'.repeat(b.hits)}
        <i>{'●'.repeat(b.misses)}</i>
      </span>
    </div>
  );
}

// an option's face: a fold's or a base's picture, an ingredient's, a
// topping's or a side's (./foodicons.jsx); with one, no word beside it
const drawn = (o) => pictured(o.id) || hasFoodIcon(o.id);
function Face({ o, step }) {
  if (pictured(o.id)) return step === 'fold' ? <FoldIcon id={o.id} /> : <BaseIcon id={o.id} />;
  if (hasFoodIcon(o.id)) return <FoodIcon id={o.id} size={40} />;
  const c = TOPPINGS[o.id]?.colour ?? (step === 'add' ? INGREDIENTS[o.id]?.colour : null);
  return c != null ? <i className="tf-swatch" style={{ '--c': hex(c) }} aria-hidden="true" /> : null;
}
const short = (o) => SHORT[o.id] ?? o.label;

function Options({ c, step, act }) {
  // a count: one button, and a dot for each asked for
  if (c.type === 'tap' && c.options.length === 1 && c.want) {
    const o = c.options[0];
    return (
      <div className="tf-count">
        <button type="button" className="tf-btn tf-big" onClick={() => act('tap', o.id)}>
          <kbd>1</kbd> {o.label}
        </button>
        <ol className="tf-count-dots" aria-label={`${c.got} of ${c.want}`}>
          {Array.from({ length: Math.max(c.want, c.got) }, (_, i) => (
            <li key={i} data-on={i < c.got || undefined} data-over={i >= c.want || undefined} />
          ))}
        </ol>
      </div>
    );
  }
  return (
    <div className="tf-options" data-step={step}>
      {c.options.map((o, i) => (
        <button
          key={o.id}
          type="button"
          className="tf-opt"
          data-drawn={drawn(o) || undefined}
          aria-label={drawn(o) ? o.label : undefined}
          title={drawn(o) ? o.label : undefined}
          aria-pressed={c.picked?.includes(o.id) || undefined}
          onClick={() => act('tap', o.id)}
        >
          <Face o={o} step={step} />
          {!drawn(o) && <span>{short(o)}</span>}
          {i < 9 &&
            (drawn(o) ? (
              <span className="tf-opt-key">
                <kbd>{i + 1}</kbd>
              </span>
            ) : (
              <kbd>{i + 1}</kbd>
            ))}
        </button>
      ))}
    </div>
  );
}

// the stove's recipe, in its order: what's gone in ticked, the next one lit
function Recipe({ ids, picked = [] }) {
  return (
    <ol className="tf-recipe" aria-label="The recipe, in order">
      {ids.map((id, i) => {
        const it = INGREDIENTS[id];
        return (
          <li key={i} data-on={picked[i] === id || undefined} data-next={picked.length === i || undefined} title={it?.name ?? id}>
            <FoodIcon id={id} size={28} colour={it?.colour} title={`${i + 1}. ${it?.name ?? id}`} />
            {picked[i] === id && <RiCheckLine className="tf-recipe-tick" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

function Stamp({ st }) {
  const t = tier(st.result.total);
  const parts = Object.entries(st.result.parts ?? {});
  // (the first note, unless it only says the tier's word again)
  const note = st.result.notes.find((n) => !n.toLowerCase().startsWith(t.word.toLowerCase()));
  return (
    <div className="tf-stamp" data-tone={t.tone} role="status">
      <strong className="tf-stamp-word">{t.word}</strong>
      <span className="tf-stars" aria-label={`${t.stars} of 5 stars`}>
        {Array.from({ length: 5 }, (_, i) => (i < t.stars ? <RiStarFill key={i} aria-hidden="true" /> : <RiStarLine key={i} aria-hidden="true" />))}
      </span>
      <span className="tf-stamp-score">{Math.round(st.result.total)}</span>
      {parts.length > 1 && (
        <ol className="tf-parts">
          {parts.map(([id, v]) => (
            <li key={id} data-tone={tier(v).tone}>
              {stepWord(id)}
            </li>
          ))}
        </ol>
      )}
      {note && <p className="tf-stamp-note">{note}</p>}
    </div>
  );
}

// the board as a strip: where to cut (dashed), where you have, and the
// knife going to and fro; cut with the button, Space or a tap on the strip
function CutBar({ c, act }) {
  const cut = (e) => {
    e.preventDefault();
    act('cut');
  };
  return (
    <div className="tf-cut">
      <div className="tf-cut-board" role="img" aria-label={`Cut ${c.got} of ${c.want}`} onPointerDown={cut}>
        {c.marks.map((m) => (
          <i key={`m${m}`} className="tf-cut-mark" data-hit={c.cuts.some((x) => Math.abs(x - m) < 0.09) || undefined} style={{ left: `${m * 100}%` }} />
        ))}
        {c.cuts.map((x, i) => (
          <b key={`c${i}`} className="tf-cut-at" style={{ left: `${x * 100}%` }} />
        ))}
        <span className="tf-cut-knife" style={{ left: `${c.value * 100}%` }}>
          <RiKnifeLine aria-hidden="true" />
        </span>
      </div>
      <button type="button" className="tf-btn tf-big" onPointerDown={cut}>
        Cut <kbd>Space</kbd>
      </button>
    </div>
  );
}

// over the work: the gauge while a step wants one, the stamp when the dish is done
export function Over({ st }) {
  if (st.result) return <Stamp st={st} />;
  const g = gauge(st.controls, st.step);
  return g ? <Gauge g={g} label={stepWord(st.step)} /> : null;
}

// what's on the worktop to drag: what to do in a word, its key, and for a count a dot for each asked for
function Drag({ c }) {
  const hold = c.type === 'hold';
  const n = c.options?.length ?? 0;
  return (
    <div className="tf-count tf-drag">
      <p className="tf-btn tf-big" role="note">
        {hold ? 'Drag it on and hold it there' : n > 1 ? 'Drag the one you want on' : 'Drag one on'}{' '}
        <kbd>{hold ? 'Space' : n > 1 ? `1–${Math.min(9, n)}` : '1'}</kbd>
      </p>
      {c.want != null && n === 1 && (
        <ol className="tf-count-dots" aria-label={`${c.got} of ${c.want}`}>
          {Array.from({ length: Math.max(c.want, c.got) }, (_, i) => (
            <li key={i} data-on={i < c.got || undefined} data-over={i >= c.want || undefined} />
          ))}
        </ol>
      )}
    </div>
  );
}

// the panel at the foot: the steps, and the step's control
export default function Station({ st, act }) {
  if (st.result) return null;
  const c = st.controls;
  const at = st.steps.indexOf(st.step);
  return (
    <div className="tf-card tf-station" aria-label={`${st.dish} at ${st.name}`}>
      <ol className="tf-track" aria-label="Steps">
        {st.steps.map((s, i) => (
          <li key={s} data-on={i === at || undefined} data-done={i < at || st.step === 'done' || undefined}>
            {i < at ? <RiCheckLine aria-hidden="true" /> : <b>{i + 1}</b>}
            {stepWord(s)}
          </li>
        ))}
      </ol>
      {st.note && <p className="tf-tag">{st.note}</p>}
      {st.step === 'add' && st.recipe.length > 0 && <Recipe ids={st.recipe} picked={c.picked} />}
      <div className="tf-act">
        {onWorktop(c) && <Drag c={c} />}
        {c.type === 'hold' && !onWorktop(c) && (
          <button
            type="button"
            className="tf-btn tf-hold"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              act('hold-start');
            }}
            onPointerUp={() => act('hold-end')}
            onPointerCancel={() => act('hold-end')}
            onContextMenu={(e) => e.preventDefault()}
          >
            Hold <kbd>Space</kbd>
          </button>
        )}
        {c.type === 'circle' && <CirclePad onTurn={(d) => act('circle', d)} pace={c.pace} />}
        {c.moment && <Moment m={c.moment} act={act} />}
        {c.pieces?.length > 0 && <Pieces c={c} act={act} />}
        {c.type === 'beat' && <Beat c={c} act={act} />}
        {c.type === 'cut' && <CutBar c={c} act={act} />}
        {(c.type === 'tap' || c.type === 'choose') && c.options?.length > 0 && !onShelf(c) && !onWorktop(c) && <Options c={c} step={st.step} act={act} />}
        {c.next && (
          <button type="button" className="tf-btn tf-next" onClick={() => act('next')}>
            {c.next} <kbd>Enter</kbd>
          </button>
        )}
      </div>
      <button type="button" className="tf-icon tf-close" aria-label="Step away from the station (Esc)" onClick={() => act('leave')}>
        <RiCloseLine aria-hidden="true" />
      </button>
    </div>
  );
}
