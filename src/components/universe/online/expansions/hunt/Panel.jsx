import { clock, secondsTo, useNow } from '../useNow';

// The scavenger hunt's panel (../PlayTab.jsx): its view (./rules.js) drawn.
// Before one: the sizes to start (the leader), or what's needed. While one's
// on: the time, the places (yours ticked, Go to each of the rest), the
// scoreboard and the leader's Stop. After: how it came out. HuntView is the
// drawing, given the time; the panel reads the clock for it.

const placesText = (n) => `${n} places`;

function Board({ rows, total }) {
  return (
    <ol className="party-list" aria-label="Scores">
      {rows.map((r, i) => (
        <li key={r.id} className="party-row" data-you={r.you || undefined}>
          <span className="party-who">
            <span className="party-name">
              <b>{r.name}</b>
              {r.you && <span className="party-you">you</span>}
            </span>
          </span>
          {i === 0 && r.count > 0 && <span className="play-done">In front</span>}
          <span className="play-score">{`${r.count}/${total}`}</span>
        </li>
      ))}
    </ol>
  );
}

export default function Panel(props) {
  return <HuntView {...props} now={useNow()} />;
}

export function HuntView({ view, act, go, now }) {
  const { hunt, last } = view;
  if (hunt) {
    const total = hunt.places.length;
    return (
      <>
        <p className="play-status" role="status">
          {hunt.on ? 'The hunt is on' : `Starts in ${secondsTo(hunt.start, now)}`}
          {hunt.on && <span className="party-count">{`${clock(secondsTo(hunt.ends, now))} left`}</span>}
        </p>
        <ol className="party-list" aria-label="Places to find">
          {hunt.places.map((p) => (
            <li key={p.where} className="party-row" data-found={p.found || undefined}>
              <span className="party-who">
                <span className="party-name">
                  <b>{p.name}</b>
                </span>
              </span>
              {p.found ? (
                <span className="play-done">Found</span>
              ) : p.here ? (
                <span className="party-sub">{hunt.on ? 'You’re here' : 'Wait for the start'}</span>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(p.where)}>
                  Go
                </button>
              )}
            </li>
          ))}
        </ol>
        <p className="play-label">Scores</p>
        <Board rows={hunt.board} total={total} />
        {view.lead && (
          <div className="party-buttons">
            <button type="button" className="btn btn-ghost btn-sm party-remove" onClick={() => act('stop')}>
              Stop the hunt
            </button>
          </div>
        )}
      </>
    );
  }
  const winner = last?.board.find((r) => r.id === last.winner);
  return (
    <>
      {last && (
        <>
          <p className="play-status">{last.stopped ? 'The last hunt was stopped' : winner ? (winner.you ? 'You won the last hunt' : `${winner.name} won the last hunt`) : 'The last hunt ended with nothing found'}</p>
          <Board rows={last.board} total={last.total} />
        </>
      )}
      {view.need ? (
        <p className="party-fine">{view.need}</p>
      ) : (
        <div className="party-buttons" role="group" aria-label="Start a hunt">
          {view.sizes.map((n) => (
            <button key={n} type="button" className="btn btn-primary btn-sm" onClick={() => act('start', n)}>
              {placesText(n)}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
