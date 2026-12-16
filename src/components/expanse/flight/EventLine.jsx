import { useSyncExternalStore } from 'react';
import { eventNow, listen } from './eventNews';
import './events.css';

// A simulated quake's reading, top left on the kit's glass, while one you
// asked for runs (Y, or the Menu's Simulate earthquake): its magnitude and
// phase, the seismogram, the P and S waves' times. Nothing otherwise: any
// other event is said once, in the one toast (./FlightToast.jsx), and never
// sits over the picture (./eventNews.js, set by the scene).
export default function EventLine() {
  const ev = useSyncExternalStore(listen, eventNow, () => null);
  const r = ev?.reading;
  if (!r || r.phase === 'Quiet') return null;
  return (
    <p className="hud-chip fly-seismic" role="status">
      <strong>Simulated M{r.magnitude.toFixed(1)} · {r.phase}</strong>
      {r.trace && <svg viewBox="0 0 96 28" preserveAspectRatio="none" aria-hidden="true"><polyline points={r.trace} /></svg>}
      <small>{r.type} · P {r.p.toFixed(1)} s · S {r.s.toFixed(1)} s</small>
    </p>
  );
}
