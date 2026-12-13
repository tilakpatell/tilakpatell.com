export default function Panel({ view, act }) {
  return (
    <>
      {view.status && <p className="play-status" role="status">{view.status}</p>}
      {view.board && (
        <div className="play-grid-board" role="group" aria-label={`Board against ${view.opponent}`}>
          {view.board.map((mark, i) => (
            <button key={i} type="button" className="btn btn-ghost" aria-label={`Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}${mark ? `, ${mark}` : ''}`} disabled={Boolean(mark) || !view.myTurn} onClick={() => act('mark', i)}>
              {mark}
            </button>
          ))}
        </div>
      )}
      {view.need && <p className="party-fine">{view.need}</p>}
      {!view.need && (
        <div className="party-buttons">
          {view.others.map((p) => (
            <button key={p.id} type="button" className="btn btn-ghost btn-sm" onClick={() => act('challenge', p.id)}>Challenge {p.name}</button>
          ))}
          {view.phase === 'offered' && <button type="button" className="btn btn-primary btn-sm" onClick={() => act('accept')}>Accept</button>}
          {view.phase && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('leave')}>
              {view.done ? 'Close board' : view.phase === 'offered' ? 'Decline' : view.phase === 'asking' ? 'Cancel invitation' : 'Leave game'}
            </button>
          )}
        </div>
      )}
    </>
  );
}
