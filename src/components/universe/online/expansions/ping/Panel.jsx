import { useState } from 'react';
import { PINGS } from './rules';

// The pings' panel (../PlayTab.jsx): the set calls, any of them to your
// allies and party. The status says what went, or that one didn't (the next
// may go a few seconds after the last), each time afresh.

export default function Panel({ view, act }) {
  const [said, setSaid] = useState(null); // { text, n }: text null when it didn't go
  if (view.need) return <p className="party-fine">{view.need}</p>;
  const ping = (k) => {
    const went = act('ping', k);
    setSaid((was) => ({ text: went ? PINGS[k] : null, n: (was?.n ?? 0) + 1 }));
  };
  return (
    <>
      <div className="party-buttons" role="group" aria-label="Pings">
        {PINGS.map((p, k) => (
          <button key={p} type="button" className="btn btn-ghost btn-sm" onClick={() => ping(k)}>
            {p}
          </button>
        ))}
      </div>
      <p className="party-fine" role="status">
        {said && <span key={said.n}>{said.text ? `You called “${said.text}”` : 'Wait a moment before the next call'}</span>}
      </p>
    </>
  );
}
