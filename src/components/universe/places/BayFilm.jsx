import { HOME_WORDS } from '../words';
import './home.css';

// A home station's bay as the ship comes in and goes out (dockStates.js's
// bayAt, told by scene.js's 'homeBay'): the station's bay named, what its
// doors and air are doing now in a word, its three steps (in: doors, air,
// docked; out: air, doors, clear) and its pressure on a gauge. Amber while
// its alarm sounds (doors moving on a bay without air), the station's own
// colour once it is safe. Only the word is spoken; the gauge is a meter.
//
//   <BayFilm stage air alarm name colour landing />
//     stage: bayAt's ('shutting' … 'open'); air: 0 to 1; landing: how it came in or went out, when not
//     gently (bayEntry.js's 'fast', 'hot', or 'burst'), said under the stage

const IN = ['shutting', 'pressurising', 'pressurised'];
const OUT = ['venting', 'opening', 'open'];
const KPA = 101.3; // (a sea-level atmosphere)

export default function BayFilm({ stage, air = 0, alarm = false, name, colour, landing = null }) {
  const out = OUT.includes(stage);
  const steps = out ? OUT : IN;
  const at = steps.indexOf(stage);
  const k = Math.min(1, Math.max(0, air));
  const kpa = Math.round(k * KPA);
  return (
    <div className="bay-film" style={{ '--look': colour }} data-alarm={alarm || undefined} data-way={out ? 'out' : 'in'}>
      <p className="bay-film-kicker">
        <span className="bay-film-lamp" aria-hidden="true" />
        {HOME_WORDS.bay(name)}
      </p>
      <p className="bay-film-stage" role="status">
        {HOME_WORDS.stage[stage]}
      </p>
      {HOME_WORDS.rough[landing] && <p className="bay-film-landing">{HOME_WORDS.rough[landing]}</p>}
      <ol className="bay-film-steps" aria-hidden="true">
        {HOME_WORDS.steps[out ? 'out' : 'in'].map((w, i) => (
          <li key={w} data-state={i < at ? 'done' : i === at ? 'now' : 'next'}>
            {w}
          </li>
        ))}
      </ol>
      <div className="bay-film-gauge" role="meter" aria-label={HOME_WORDS.air} aria-valuemin={0} aria-valuemax={Math.round(KPA)} aria-valuenow={kpa} aria-valuetext={HOME_WORDS.kpa(kpa)}>
        <span className="bay-film-track">
          <span className="bay-film-fill" style={{ transform: `scaleX(${k})` }} />
        </span>
        <span className="bay-film-read">{HOME_WORDS.kpa(kpa)}</span>
      </div>
    </div>
  );
}
