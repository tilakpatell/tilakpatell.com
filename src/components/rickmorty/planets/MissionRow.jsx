import { clockOf } from '../../galaxy/surface/missions/chase';
import { bestText, starsOf } from './rows';

// The ground menu's Missions row, beside the World tab: the planet's mission
// with the stars its best run earned (./saves.js's tp-rm-missions), and a
// press to play it (`on`: it's the one being played now).
export default function MissionRow({ mission, best = null, on = false, onPlay }) {
  if (!mission) return null;
  const stars = starsOf(best);
  return (
    <section className="fm-set rm-missions" aria-label="Missions">
      <h3 className="fm-h">Missions</h3>
      <div className="fm-world-acts">
        <button type="button" className="fm-btn" onClick={onPlay} disabled={on}>
          {mission.name}
          <span className="rm-mission-stars" role="img" aria-label={bestText(best)}>
            {[0, 1, 2].map((i) => (
              <b key={i} data-on={i < stars || undefined}>
                ★
              </b>
            ))}
          </span>
          <span className="fm-muted">{on ? 'Playing now' : best ? `Best ${clockOf(best.t)}` : 'Not run yet'}</span>
        </button>
      </div>
    </section>
  );
}
