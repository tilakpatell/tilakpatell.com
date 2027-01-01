import { Link } from 'react-router-dom';
import { setMode3D } from '../../lib/gpu';
import { IconChip } from '../icons';
import './worldgate.css';

// Shown in place of an eternal 0% loading veil on a full-screen 3D world when
// 3D is turned off, unsupported, or failed to start (Curve, Marvel Citadel,
// The Road, Red Book, Hogwarts). Reuses UnfitCard's quiet notice card on the
// dark star field so every blocked world speaks in one voice.
export default function WorldFallback({ name, status, three, way, onRetry = null }) {
  const failed = status === 'failed' || status === 'lost' || status === 'slow';
  const off = !failed && !three?.on && Boolean(three?.can);
  const title = failed ? `${name} didn’t open in 3D` : off ? '3D is turned off' : `${name} needs 3D`;
  const text = failed
    ? status === 'slow'
      ? 'The graphics chip was too slow to keep this world drawing.'
      : 'The browser couldn’t start the 3D scene right now. Try again, or head back.'
    : off
      ? `${name} is drawn in 3D, and 3D is currently switched off in Settings.`
      : 'This browser doesn’t have WebGL available for this world.';

  return (
    <section className="world-unfit world-unfit-stage dark-scope">
      <div className="world-unfit-sky ds-stars" aria-hidden="true" />
      <div className="notice world-unfit-card" role="alert">
        <h1 className="dialog-title world-unfit-title">
          <IconChip aria-hidden="true" /> {title}
        </h1>
        <p className="world-unfit-text">{text}</p>
        <div className="world-unfit-actions">
          {off && (
            <button type="button" className="btn btn-primary" onClick={() => setMode3D('on')}>
              Turn 3D on
            </button>
          )}
          {failed && onRetry && (
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              Try again
            </button>
          )}
          {way && (
            <Link className={`btn ${off || (failed && onRetry) ? 'btn-ghost' : 'btn-primary'}`} to={way.to}>
              {way.label}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

// Inline 3D-disabled notice used by standalone game/tour pages whose about
// section still sits below the stage (Minecraft, Mario64, DeathStarInside).
export function WorldOffSection({ title, lead, three }) {
  return (
    <section className="shell py-16">
      <h1 className="title">{title}</h1>
      <p className="lead mt-4 max-w-[60ch]">
        {lead} {three.can ? 'switched off' : 'not available'} here.
      </p>
      {three.can && (
        <button type="button" className="btn btn-primary mt-6" onClick={() => three.set('auto')}>
          Turn 3D on
        </button>
      )}
    </section>
  );
}
