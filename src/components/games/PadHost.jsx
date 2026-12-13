import { Suspense, lazy, useEffect, useState } from 'react';
import ErrorBoundary from '../ErrorBoundary';

// The shell's controller navigation (./PadNavigation.jsx), fetched once a
// pad is: on the first `gamepadconnected`, or at once if the browser already
// holds one. It reads nothing before a pad starts it (its own
// `gamepadconnected` and readPad()), so a visit with no pad, every phone's,
// never takes its code; once here it stays, as it did, with the props the
// shell hands it.
const PadNavigation = lazy(() => import('./PadNavigation.jsx'));

const padHeld = () => [...(navigator.getGamepads?.() ?? [])].some(Boolean);

export default function PadHost(props) {
  const [pad, setPad] = useState(padHeld);
  useEffect(() => {
    if (pad) return undefined;
    const on = () => setPad(true);
    window.addEventListener('gamepadconnected', on);
    return () => window.removeEventListener('gamepadconnected', on);
  }, [pad]);
  if (!pad) return null;
  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <PadNavigation {...props} />
      </Suspense>
    </ErrorBoundary>
  );
}
