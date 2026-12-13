import { useState } from 'react';
import { ACTS, act, start, verdict } from './auto';

// Auto bargaining, drawn (./auto.js has its rules): what the driver's just
// said, what the meter would have said, how much patience he has left, and
// the five things you can say back.
//
// <Auto onDone(stars) />

export default function Auto({ onDone }) {
  const [s, setS] = useState(() => start(Date.now() % 100000));
  const say = (id) => {
    const next = act(s, id);
    setS(next);
    if (next.over) onDone?.(verdict(next).stars);
  };
  const v = verdict(s);

  return (
    <div className="mg-game mg-auto">
      <div className="mg-auto-top">
        <p className="mg-meter">
          <span>To</span> <strong>{s.to}</strong>
        </p>
        <p className="mg-meter">
          <span>By the meter</span> <strong>₹{s.metre}</strong>
        </p>
        <p className="mg-meter">
          <span>He wants</span> <strong>₹{s.over === 'deal' ? s.paid : s.ask}</strong>
        </p>
        <p className="mg-meter" aria-label={`His patience: ${s.patience} of 3`}>
          <span>Patience</span>
          <span className="mg-pips" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <i key={i} data-on={i < s.patience || undefined} />
            ))}
          </span>
        </p>
      </div>
      <blockquote className="mg-line" role="status">
        <p>{s.line}</p>
        <cite>The driver</cite>
      </blockquote>
      {v ? (
        <div className="mg-verdict">
          <p className="mg-stars" aria-label={`${v.stars} of 3 stars`}>
            {'★'.repeat(v.stars)}
            <span>{'★'.repeat(3 - v.stars)}</span>
          </p>
          <p className="mg-say">
            {v.name}
            {s.over === 'deal' ? `: ₹${s.paid}, for a ₹${s.metre} ride.` : '. It is not far. It is quite far.'}
          </p>
          <button type="button" className="px-cta" onClick={() => setS(start(Date.now() % 100000))}>
            Another auto
          </button>
        </div>
      ) : (
        <div className="mg-says">
          {ACTS.map((a) => (
            <button key={a.id} type="button" className="mg-pick" onClick={() => say(a.id)}>
              {a.says}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
