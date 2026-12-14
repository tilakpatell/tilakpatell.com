import { useEffect, useState, useSyncExternalStore } from 'react';
import { eventNow, listen } from './eventNews';
import './events.css';

// What is happening on the planet now, under its name on the HUD's glass:
// the event's sentence and the time it has left, counted down once a second
// (./eventNews.js, set by the scene). Nothing while nothing is on.
const left = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export default function EventLine() {
  const ev = useSyncExternalStore(listen, eventNow, () => null);
  const eventId = ev?.id;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!eventId) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [eventId]);
  if (!ev) return null;
  const r = ev.reading;
  if (r?.phase === 'Quiet') return null;
  if (r) return (
    <span className="fly-event fly-seismic">
      <strong>Simulated M{r.magnitude.toFixed(1)} · {r.phase}</strong>
      {r.trace && <svg viewBox="0 0 96 28" preserveAspectRatio="none" aria-hidden="true"><polyline points={r.trace} /></svg>}
      <small>{r.type} · P {r.p.toFixed(1)} s · S {r.s.toFixed(1)} s</small>
    </span>
  );
  return (
    <p className="fly-event" role="status">
      <span>{ev.line}</span> <small>{left(ev.ends - now)}</small>
    </p>
  );
}
