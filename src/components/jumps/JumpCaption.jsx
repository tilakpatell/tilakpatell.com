import { createPortal } from 'react-dom';
import { captionTimes } from '../hyperspace3d/timeline';

// Where a jump across a flight map is going, and how long it is: a card
// low over the jump's tunnel, in as the flash goes over, its bar running
// the length of the jump (the tunnel's own and the seconds held for how far
// it goes, lib/flight/jump.js's lengthOf) and gone as the tunnel opens.
// Played on CSS's clock from the times timeline.js's captionTimes gives, so
// it needs no frame loop; App.jsx draws it over any crew's jump that names
// where it's going, never under reduced motion (the jump is a crossfade).
export default function JumpCaption({ to, seconds = 0, from = 0 }) {
  const { at, run, total } = captionTimes(from, seconds);
  return createPortal(
    <div className="jump-caption" role="status" style={{ '--cap-at': `${at}ms`, '--cap-run': `${run}ms` }}>
      <span className="jump-caption-row">
        <span className="jump-caption-over">Jumping to</span>
        <span className="jump-caption-time">{total} s</span>
      </span>
      <span className="jump-caption-to">{to}</span>
      <span className="jump-caption-bar" aria-hidden="true">
        <span />
      </span>
    </div>,
    document.body,
  );
}
