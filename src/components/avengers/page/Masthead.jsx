import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { jumpTo } from '../../../lib/anchors';
import { separation, spoken } from '../clock/rules';
import Incursion from '../incursion/Incursion';
import { HQ_HOME } from '../world/links';
import ClockFace from './ClockFace';
import { FILM } from './files';

// The page's top: two Earths meeting in the night, in 3D (../incursion/), as
// near each other as the clock says; the clock beside the title. The clock
// moves only by what the visitor has done: `state` is ../clock/rules.js's
// reading of the fronts held. “Watch midnight” plays the collision through
// to its end and comes back to the reading; it changes nothing.
export default function Masthead({ state, reduced }) {
  const all = state.total > 0 && state.held === state.total;
  const [midnight, setMidnight] = useState(0);
  const [show, setShow] = useState({ on: false, still: false });
  const onShowing = useCallback((e) => setShow({ on: Boolean(e.on), still: Boolean(e.still) }), []);
  const playing = show.on && !show.still;
  return (
    <header className="dd-mast" data-showing={show.on ? '' : undefined}>
      <Incursion sep={separation(state)} reduced={reduced} midnight={midnight} onShowing={onShowing} />
      <div className="shell dd-mast-inner">
        <div className="dd-mast-text">
          <p className="eyebrow dd-eyebrow">Marvel · a fan’s page</p>
          <h1 className="dd-title" data-page-title aria-label={FILM.title}>
            <span>Avengers</span>
            <span className="dd-title-doom">Doomsday</span>
          </h1>
          <div className="dd-mast-reading">
            <div className="dd-mast-clock">
              <ClockFace state={state} />
            </div>
            <div>
              <p className="dd-time" aria-live="polite">
                {spoken(state)}
              </p>
              <p className="dd-held">
                {all ? `All ${state.total} fronts are held.` : `${state.held} of ${state.total} fronts held.`} The hand moves only by what you do.
              </p>
            </div>
          </div>
          <div className="dd-mast-acts">
            <Link to={HQ_HOME} className="btn btn-primary">
              {all ? 'Back to the compound' : 'Hold a front'}
            </Link>
            <a href="#dd-premise" className="btn btn-ghost" onClick={(e) => jumpTo(e, 'dd-premise')}>
              Three universes
            </a>
            <button type="button" className="btn btn-ghost dd-midnight" aria-pressed={show.on} disabled={playing} onClick={() => setMidnight((n) => n + 1)}>
              {show.on && show.still ? 'Back to the reading' : playing ? 'Midnight…' : 'Watch midnight'}
            </button>
          </div>
          <p className="dd-opens">In cinemas from {FILM.opens}.</p>
          <p className="dd-mast-note" aria-live="polite">
            {show.on ? 'This is only a showing: the clock stands where you left it.' : ''}
          </p>
        </div>
      </div>
    </header>
  );
}
