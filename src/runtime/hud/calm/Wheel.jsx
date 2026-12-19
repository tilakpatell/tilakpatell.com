// The gestures' wheel (the game UI's design, §10.3): held, up to eight round the middle, the first at the top, each a
// glyph and a word; the one leaned to is at full ink with its glyph in the accent and the lean drawn to it from the
// middle; let go in the middle and nothing happens. Marks in the sight's line with the casing under, no box. Takes
// wheel.js's slots and pick.
//   Wheel({ items: [{ word, glyph? }], lean: { x, y } })   glyph: a path's d in a box of 18 about its middle
import { placeOf, styleOf } from './places.js';
import { pick, slots } from './wheel.js';
import Word from './Word.jsx';

const R = 150; // the gestures' circle, in u
const IN = 104; // the lean's circle, in u

export default function Wheel({ items, lean = { x: 0, y: 0 } }) {
  const n = items.length;
  const on = pick({ n, ...lean });
  const ring = slots(n);
  const to = on == null ? null : ring[on];
  return (
    <div className="hc-wheel" style={styleOf(placeOf('wheel'))}>
      <svg className="hc-mark hc-wheel-in" viewBox={`${-IN - 8} ${-IN - 8} ${2 * IN + 16} ${2 * IN + 16}`} aria-hidden="true">
        <circle className="hc-k" r={IN} />
        <circle className="hc-l" r={IN} />
        {to && <path className="hc-k" d={`M0 0L${(to.x * IN).toFixed(1)} ${(to.y * IN).toFixed(1)}`} />}
        {to && <path className="hc-acc" d={`M0 0L${(to.x * IN).toFixed(1)} ${(to.y * IN).toFixed(1)}`} />}
        <circle className="hc-dot" r="3" />
      </svg>
      {ring.map((s) => {
        const it = items[s.i];
        const picked = s.i === on;
        return (
          <span key={it.word} className="hc-gesture" data-on={picked || undefined} style={{ left: `calc(var(--hm-u) * ${(s.x * R).toFixed(1)})`, top: `calc(var(--hm-u) * ${(s.y * R).toFixed(1)})` }}>
            <svg className="hc-mark hc-glyph" viewBox="-12 -12 24 24" aria-hidden="true">
              <circle className="hc-k" r="9" />
              <circle className={picked ? 'hc-acc' : 'hc-l'} r="9" />
              {it.glyph ? <path className={picked ? 'hc-acc' : 'hc-l'} d={it.glyph} /> : picked && <circle className="hc-dot" r="3" />}
            </svg>
            <Word role={picked ? 'name' : null}>{it.word}</Word>
          </span>
        );
      })}
    </div>
  );
}
