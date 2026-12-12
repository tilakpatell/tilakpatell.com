import { pairOf } from '../../../ride/pairs';

// The crew’s panel (../PlayTab.jsx): seated, who is where, the swap (Hand
// over the controls, Ask for the controls; Asked once you have) and the way out;
// waiting, who for; otherwise the mates flying near, each with Offer my guns
// (you fly, they shoot) and Ride with them (they fly, you shoot). What the
// buttons may do is the rules’ to say (./rules.js): a press that can’t be
// taken does nothing.

export default function Panel({ view, act }) {
  if (view.seat) {
    const s = view.seat;
    const pair = s.pair ?? pairOf(s.kind);
    const line = s.role === 'pilot' ? `You fly ${pair?.ship ?? 'the ship'} as ${pair?.pilot ?? 'its pilot'}; ${s.gunner.name} is on the guns as ${pair?.gunner ?? 'your gunner'}.` : `You’re ${pair?.gunner ?? 'the gunner'} in ${pair?.station ?? 'the gun seat'}; ${s.pilot.name} flies as ${pair?.pilot ?? 'the pilot'}.`;
    return (
      <>
        <p className="party-fine">{line}</p>
        <div className="party-buttons">
          <button type="button" className="btn btn-ghost btn-sm" disabled={s.swap === 'asking'} onClick={() => act('swap')}>
            {s.swap === 'asking' ? 'Asked' : s.role === 'pilot' ? 'Hand over the controls' : 'Ask for the controls'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('leave')}>
            {s.role === 'pilot' ? 'Let them off the guns' : 'Leave the guns'}
          </button>
        </div>
      </>
    );
  }
  if (view.pending) {
    const p = view.pending;
    return (
      <>
        <p className="party-fine" role="status">
          {p.offered ? `Waiting for ${p.with.name} to take your guns` : `Waiting for ${p.with.name} to let you aboard`}
        </p>
        <div className="party-buttons">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('leave')}>
            Never mind
          </button>
        </div>
      </>
    );
  }
  if (view.need) return <p className="party-fine">{view.need}</p>;
  if (!view.candidates.length) return <p className="party-fine">No mate of yours is flying near you</p>;
  return (
    <ul className="party-list" aria-label="Mates to crew with">
      {view.candidates.map((c) => (
        <li key={c.id} className="party-row">
          <span className="party-name">
            <b>{c.name}</b>
          </span>
          <span className="party-buttons" role="group" aria-label={`Crew with ${c.name}`}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('offer', c.id)}>
              Offer my guns
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('ask', c.id)}>
              Ride with them
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
