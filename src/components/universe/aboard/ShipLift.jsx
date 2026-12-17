// Leave the map and the walking body parked by the lift while the pilot
// explores the other decks. A native modal keeps the map's controls inert.
// The scene tells the windows where she is as the lift is taken
// (ships/whereSheIs.js); the tour lets it go as it is disposed.
import { useLayoutEffect, useRef } from 'react';
import Interior from '../../../runtime/imperial/Interior';
import { letGo } from '../../../runtime/look';

export default function ShipLift({ onLeave }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    letGo(document); // (asked: no menu opens for it, runtime/look.js)
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={dialog} className="imperial-lift" aria-label="Star Destroyer" aria-modal="true" onCancel={onLeave}>
      <Interior start="hangar" aboard onLeave={onLeave} />
    </dialog>
  );
}
