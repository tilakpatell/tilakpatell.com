import { useLayoutEffect, useRef } from 'react';
import { runtime } from '../../../runtime';

// Keep the flight view as it was when the menu opened. The chart can move
// the ship and an online flight can carry on behind this single frame.
export default function FlightBackdrop() {
  const host = useRef(null);
  useLayoutEffect(() => runtime().snapshotTo(host.current), []);
  return <div ref={host} className="flight-backdrop" aria-hidden="true" />;
}
