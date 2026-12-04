// The duel's panel (../PlayTab.jsx): its view (./rules.js) drawn. A
// challenge to answer; a duel on (the score, and Leave); one over (how it
// came out, and Again); else the students near enough to challenge, or what's
// needed (only at Hogwarts, someone within reach).

export default function Panel({ view, act }) {
  const { duel, invite, result, near, need } = view;
  if (invite && !(duel && duel.phase !== 'over'))
    return (
      <>
        <p className="play-status" role="status">{`${invite.name} challenges you to a duel`}</p>
        <div className="party-buttons">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => act('answer', true)}>
            Accept
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('answer', false)}>
            Decline
          </button>
        </div>
      </>
    );
  if (duel && duel.phase !== 'over')
    return (
      <>
        <p className="play-status" role="status">
          {duel.phase === 'on' ? `Round ${duel.round} against ${duel.foe.name}: you ${duel.wins.me}, ${duel.foe.name} ${duel.wins.foe}` : `Waiting for ${duel.foe.name}`}
        </p>
        <p className="party-fine">6 Expelliarmus · 7 Stupefy · 8 Protego · 1, 2 and 3 the spells you carry</p>
        <div className="party-buttons">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('stop')}>
            Leave the duel
          </button>
        </div>
      </>
    );
  return (
    <>
      {result && (
        <p className="play-status" role="status">
          {result.won ? `You beat ${result.foe}, ${result.score}` : `${result.foe} beat you, ${result.score}`}
        </p>
      )}
      {need ? (
        <p className="party-fine">{need}</p>
      ) : (
        <ol className="party-list" aria-label="Near enough to challenge">
          {near.map((p) => (
            <li key={p.id} className="party-row">
              <span className="party-who">
                <span className="party-name">
                  <b>{p.name}</b>
                </span>
                <span className="party-sub">{`${Math.round(p.d)} m off`}</span>
              </span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => act('ask', p.id)}>
                {result && duel?.foe?.id === p.id ? 'Again' : 'Challenge'}
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
