import { farText } from '../../galaxy/surface/finds';
import { payOf } from './rows';

// The cruiser's board of odd jobs (./jobs.js), under a planet's things to do
// in the list M opens (J opens it too): each with how far it is and which
// way, what it pays, and a button to take it. While a quest or a job is on,
// none can be taken (`busy`: what's on, by name).
export default function JobRows({ jobs, busy = null, onTake }) {
  if (!jobs.length) return null;
  return (
    <>
      <p className="hud-list-side">Odd jobs · paid every time</p>
      <ul className="rm-jobs">
        {jobs.map((j) => (
          <li key={j.id} data-open="" data-side="" data-job={j.job}>
            <span className="hud-seal" aria-hidden="true" />
            <div>
              <p className="hud-list-name">{j.name}</p>
              <p className="hud-list-sub">
                {j.about} {j.far != null && `${farText(j.far)} ${j.toward}. `}
                Pays {payOf(j)} Schmeckles.
              </p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onTake(j.id)} disabled={Boolean(busy)} title={busy ? `Finish ${busy} first` : undefined}>
              Take it
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
