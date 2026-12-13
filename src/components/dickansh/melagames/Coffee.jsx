import { useRef, useState } from 'react';
import { useFrameLoop } from '../../../lib/hooks';
import { PULLS, REACH, gapAt, metre, pull, rankOf, start, trembleAt } from './coffee';
import { useKeys } from './useKeys';

// Metre coffee, drawn (./coffee.js has its rules): the tumbler in one hand
// and the davara in the other, the pour between them drawn out for as long
// as the button (or Space) is held. The stream reddens and shakes as it
// nears where it'll break; held past that, it's on the floor.
//
// <Coffee onDone(total, { metre }) />

const TALL = 220; // px the longest pour is drawn

export default function Coffee({ onDone }) {
  const [s, setS] = useState(() => start(Date.now() % 100000));
  const [holding, setHolding] = useState(false);
  const [last, setLast] = useState(null);
  const from = useRef(0);
  const stage = useRef(null);
  const limit = s.limits[s.pulls.length];

  const show = (gap, tremble, now = 0) => {
    const el = stage.current;
    if (!el) return;
    el.style.setProperty('--gap', `${(Math.min(gap, REACH) / REACH) * TALL}px`);
    el.style.setProperty('--tremble', tremble.toFixed(3));
    el.style.setProperty('--shake', `${(Math.sin(now * 0.06) * tremble * 5).toFixed(2)}px`);
  };
  const bank = (held) => {
    if (!from.current) return; // (banked already, by the break or by the hand)
    from.current = 0;
    setHolding(false);
    const next = pull(s, held);
    const p = next.pulls.at(-1);
    setLast(p);
    setS(next);
    show(0, 0);
    if (next.over) onDone?.(Number(next.total.toFixed(2)), { metre: metre(next) });
  };
  const press = () => {
    if (s.over || holding) return;
    from.current = performance.now();
    setLast(null);
    setHolding(true);
  };
  const release = () => {
    if (holding) bank((performance.now() - from.current) / 1000);
  };
  useFrameLoop((dt, now) => {
    const held = (now - from.current) / 1000;
    const gap = gapAt(held);
    if (gap > limit) bank(held); // (held too long: it breaks there and then)
    else show(gap, trembleAt(gap, limit), now);
  }, holding);
  useKeys({ down: (code) => code === 'Space' && press(), up: (code) => code === 'Space' && release() }, !s.over);

  const again = () => {
    setS(start(Date.now() % 100000));
    setLast(null);
  };
  const rank = s.over ? rankOf(s.total) : null;

  return (
    <div className="mg-game mg-coffee">
      <div ref={stage} className="mg-coffee-stage" data-holding={holding || undefined} data-spilt={last?.spilt || undefined} aria-hidden="true">
        <span className="mg-tumbler" />
        <span className="mg-stream" />
        <span className="mg-davara" />
        <span className="mg-rule">
          <i>1 m</i>
        </span>
      </div>
      <div className="mg-side">
        <ol className="mg-pours" aria-label="Your pours">
          {Array.from({ length: PULLS }, (_, i) => {
            const p = s.pulls[i];
            return (
              <li key={i} data-state={!p ? 'todo' : p.spilt ? 'spilt' : 'kept'}>
                {!p ? '·' : p.spilt ? 'Spilt' : `${p.gap.toFixed(2)} m`}
              </li>
            );
          })}
        </ol>
        <p className="mg-total">
          <span>Kept</span> <strong>{s.total.toFixed(2)} m</strong>
        </p>
        <p className="mg-say" role="status">
          {rank ? `${rank.name}.` : last ? (last.spilt ? 'On the floor. The master looks away.' : last.gap >= 1 ? 'A full metre. The stall claps.' : 'Kept. Longer next time.') : holding ? 'Watch it shake…' : 'Hold to pull the pour out. Let go to keep it.'}
        </p>
        {s.over ? (
          <button type="button" className="px-cta" onClick={again}>
            Another round
          </button>
        ) : (
          <button type="button" className="px-cta mg-hold" onPointerDown={press} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} onContextMenu={(e) => e.preventDefault()}>
            Hold to pull
          </button>
        )}
      </div>
    </div>
  );
}
