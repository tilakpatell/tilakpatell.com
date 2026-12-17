// Leave the map and the walking body parked by the lift while the pilot
// explores the other decks. A native modal keeps the map's controls inert.
// The scene tells the windows where she is as the lift is taken
// (ships/whereSheIs.js); leaving, the decks' outside is let go, so the
// next way aboard starts from the tour's own standing orbit.
import { useLayoutEffect, useRef } from 'react';
import Interior from '../../../runtime/imperial/Interior';
import { setOutside } from '../../../runtime/imperial/outsideState';

export default function ShipLift({ onLeave }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (document.pointerLockElement) document.exitPointerLock();
    el.showModal();
    return () => {
      el.close();
      setOutside(null);
    };
  }, []);
  return (
    <dialog ref={dialog} className="imperial-lift" aria-label="Star Destroyer" aria-modal="true" onCancel={onLeave}>
      <Interior start="hangar" aboard onLeave={onLeave} />
    </dialog>
  );
}
