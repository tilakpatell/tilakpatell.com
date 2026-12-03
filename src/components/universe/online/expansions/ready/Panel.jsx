import { useState } from 'react';
import { PLACES, placeTitle } from '../places';
import { placeName } from '../../where';
import { CHOICES } from './rules';
import { secondsTo, useNow } from '../useNow';

// The ready check's panel (../PlayTab.jsx): its view (./rules.js) drawn.
// Nothing asked: the leader's two asks (ready; a vote on up to four places,
// ticked from the site's list), or what's needed. An ask open: what it is,
// how many have answered, and your answer to give. After: how it came out.
// ReadyView is the drawing, given the time; the panel reads the clock for it.

const NAMED = PLACES.map((where) => ({ where, name: placeTitle(where) })).sort((a, b) => a.name.localeCompare(b.name));
const [LEAST, MOST] = CHOICES;

export function Vote({ act }) {
  const [picked, setPicked] = useState([]);
  const toggle = (where) => setPicked((was) => (was.includes(where) ? was.filter((w) => w !== where) : was.length < MOST ? [...was, where] : was));
  const ready = picked.length >= LEAST;
  return (
    <details className="play-vote">
      <summary>Put where to go next to a vote</summary>
      <div className="play-places" role="group" aria-label={`Places to vote on: ${LEAST} to ${MOST}`}>
        {NAMED.map((p) => (
          <label key={p.where}>
            <input type="checkbox" checked={picked.includes(p.where)} disabled={!picked.includes(p.where) && picked.length >= MOST} onChange={() => toggle(p.where)} />
            <span>{p.name}</span>
          </label>
        ))}
      </div>
      <div className="party-buttons">
        <button type="button" className="btn btn-primary btn-sm" aria-disabled={!ready} onClick={() => ready && act('ask', 'vote', picked) && setPicked([])}>
          Start the vote
        </button>
        <span className="party-count">{`${picked.length}/${MOST} places`}</span>
      </div>
    </details>
  );
}

export default function Panel(props) {
  return <ReadyView {...props} now={useNow()} />;
}

export function ReadyView({ view, act, go, now }) {
  const { ask, last } = view;
  if (ask) {
    const vote = ask.k === 'vote';
    return (
      <>
        <p className="play-status" role="status">
          {ask.yours ? (vote ? 'You asked: where next?' : 'You asked: ready?') : `${ask.name} asks: ${vote ? 'where next?' : 'ready?'}`}
          <span className="party-count">{`${ask.answered} of ${ask.asked} answered · ${secondsTo(ask.ends, now)} s`}</span>
        </p>
        {ask.mine === null ? (
          <div className="party-buttons" role="group" aria-label="Your answer">
            {vote ? (
              ask.places.map((w, i) => (
                <button key={w} type="button" className="btn btn-ghost btn-sm" onClick={() => act('answer', i)}>
                  {placeTitle(w)}
                </button>
              ))
            ) : (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => act('answer', 1)}>
                  Ready
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => act('answer', 0)}>
                  Not yet
                </button>
              </>
            )}
          </div>
        ) : (
          <p className="party-fine">{vote ? `You voted for ${placeName(ask.places[ask.mine])}` : ask.mine ? 'You said you’re ready' : 'You said not yet'}</p>
        )}
      </>
    );
  }
  return (
    <>
      {last && (
        <p className="play-status">
          {last.text}
          {last.where && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(last.where)}>
              Go
            </button>
          )}
        </p>
      )}
      {view.need ? (
        <p className="party-fine">{view.need}</p>
      ) : (
        <>
          <div className="party-buttons">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => act('ask', 'ready')}>
              Ask: ready?
            </button>
          </div>
          <Vote act={act} />
        </>
      )}
    </>
  );
}
