import { Link } from 'react-router-dom';
import { jumpTo } from '../../../lib/anchors';
import { separation, spoken } from '../clock/rules';
import { HQ_HOME } from '../world/links';
import ClockFace from './ClockFace';
import { FILM } from './files';
import Sky from './Sky';

// The page's top: the night, the two Earths, the clock over the place they
// would meet, and the title. The clock moves only by what the visitor has
// done: `state` is ../clock/rules.js's reading of the fronts held.
export default function Masthead({ state, reduced }) {
  const all = state.total > 0 && state.held === state.total;
  return (
    <header className="dd-mast">
      <Sky sep={separation(state)} reduced={reduced} />
      <div className="dd-mast-clock">
        <ClockFace state={state} />
      </div>
      <div className="shell dd-mast-inner">
        <p className="eyebrow dd-eyebrow">Marvel · a fan’s page</p>
        <h1 className="dd-title" data-page-title aria-label={FILM.title}>
          <span>Avengers</span>
          <span className="dd-title-doom">Doomsday</span>
        </h1>
        <p className="dd-time" aria-live="polite">
          {spoken(state)}
        </p>
        <p className="dd-held">
          {all ? `All ${state.total} fronts are held.` : `${state.held} of ${state.total} fronts held.`} The hand moves only by what you do.
        </p>
        <div className="dd-mast-acts">
          <Link to={HQ_HOME} className="btn btn-primary">
            {all ? 'Back to the compound' : 'Hold a front'}
          </Link>
          <a href="#dd-premise" className="btn btn-ghost" onClick={(e) => jumpTo(e, 'dd-premise')}>
            Three universes
          </a>
        </div>
        <p className="dd-opens">In cinemas from {FILM.opens}.</p>
      </div>
    </header>
  );
}
