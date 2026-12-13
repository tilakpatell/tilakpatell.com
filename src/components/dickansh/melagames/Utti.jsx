import { useRef, useState } from 'react';
import { useFrameLoop } from '../../../lib/hooks';
import { LOW, REACH, SWINGS, potAt, rankOf, start, swing } from './utti';
import { useKeys } from './useKeys';

// Utti kottu, drawn (./utti.js has its rules): the pot swinging across on
// its rope and hauled up and down, you under the middle with the stick.
// Swing with the button or Space; the band overhead is how near it has to
// be, and it has to be down in it.
//
// <Utti onDone(broken) />

const SAID = { hit: 'Broke it. Buttermilk everywhere.', high: 'Right under it, and they hauled it up.', miss: 'Fresh air. The colony laughs.' };

export default function Utti({ onDone }) {
  const [s, setS] = useState(start);
  const [burst, setBurst] = useState(0);
  const clock = useRef({ t: 0 });
  const pot = useRef(null);
  const rope = useRef(null);

  useFrameLoop((dt) => {
    clock.current.t += dt / 1000;
    const p = potAt(s.level, clock.current.t);
    const x = 50 + p.x * 42;
    const y = 8 + p.h * 38;
    if (pot.current) pot.current.style.transform = `translate(-50%, 0) translate(${(p.x * 42).toFixed(2)}cqw, ${(p.h * 38).toFixed(2)}cqh)`;
    if (rope.current) {
      rope.current.setAttribute('x2', x.toFixed(2));
      rope.current.setAttribute('y2', y.toFixed(2));
    }
  }, !s.over);

  const hit = () => {
    if (s.over) return;
    const next = swing(s, clock.current.t);
    setS(next);
    setBurst((n) => n + 1);
    if (next.over) onDone?.(next.broken);
  };
  useKeys({ down: (code) => code === 'Space' && hit() }, !s.over);
  const again = () => {
    clock.current.t = 0;
    setS(start());
  };
  const rank = s.over ? rankOf(s.broken) : null;

  return (
    <div className="mg-game mg-utti">
      <div className="mg-utti-stage" aria-hidden="true">
        <svg className="mg-utti-rope" viewBox="0 0 100 100" preserveAspectRatio="none">
          <line ref={rope} x1="50" y1="0" x2="50" y2="20" />
        </svg>
        <span className="mg-utti-band" style={{ '--reach': `${REACH * 42 * 2}cqw`, '--low': `${8 + LOW * 38}cqh` }} />
        <span ref={pot} className="mg-pot" />
        <span key={burst} className="mg-stick" data-last={burst ? s.last : undefined} />
        <span className="mg-you" />
      </div>
      <div className="mg-side">
        <p className="mg-total">
          <span>Pots</span> <strong>{s.broken}</strong>
        </p>
        <p className="mg-total">
          <span>Swings left</span> <strong>{s.left}</strong>
        </p>
        <p className="mg-say" role="status">
          {rank ? `${rank.name}.` : s.last ? SAID[s.last] : 'Swing as it comes over your head, low enough to reach.'}
        </p>
        {s.over ? (
          <button type="button" className="px-cta" onClick={again}>
            Another round
          </button>
        ) : (
          <button type="button" className="px-cta mg-hold" onPointerDown={hit} onContextMenu={(e) => e.preventDefault()}>
            Swing
          </button>
        )}
        <p className="mg-note">{SWINGS} swings a round. Each pot broken, the next comes faster.</p>
      </div>
    </div>
  );
}
