// What is happening on the planet now, for the HUD (./FlightToast.jsx's toast, ./EventLine.jsx's quake reading):
// the scene sets it as an event starts and ends, the HUD reads it. A tiny
// store, as ./lifeNews.js is, since the scene lives outside React.
//
//   setEvent(ev | null); eventNow() → { id, line, kind, ends, at } | null; listen(fn) → unlisten
//   (`at`: the wall clock's ms it was set, for the one toast: ./flightToast.js)

let now = null;
const ears = new Set();

// `ends`: the wall clock's ms when it's over
export function setEvent(ev) {
  if ((ev?.id ?? null) === (now?.id ?? null)) return;
  const next = ev ? { id: ev.id, line: ev.line, kind: ev.kind, ends: (ev.t0 + ev.ttl) * 1000, at: Date.now() } : null;
  now = next;
  for (const fn of ears) fn();
}

export const eventNow = () => now;

export function setSeismogram(id, reading) {
  if (now?.id !== id) return;
  now = { ...now, reading };
  for (const fn of ears) fn();
}

export function listen(fn) {
  ears.add(fn);
  return () => ears.delete(fn);
}
