// The flight's one toast (./FlightToast.jsx), pure: the page's own toast,
// the planet's life's news ("Patrol inbound", ./lifeNews.js) and an event
// as it starts (./eventNews.js), the newest of them, in the one place top
// centre, so no second line of glass sits over the picture. A seismogram's
// event is left to ./EventLine.jsx, which reads it out while it runs.
//
//   newestToast({ toast: { key, text, bad } | null, life: { text, at } | null,
//     event: { id, line, at, reading } | null }) → { key, text, bad } | null
//   (a page toast's key is the wall clock's ms it was made at: Date.now())

export function newestToast({ toast = null, life = null, event = null } = {}) {
  const all = [];
  if (toast?.text) all.push({ at: Number(toast.key) || 0, out: toast });
  if (life?.text) all.push({ at: life.at ?? 0, out: { key: `life:${life.at}`, text: life.text } });
  if (event?.line && !event.reading) all.push({ at: event.at ?? 0, out: { key: `event:${event.id}`, text: event.line } });
  if (!all.length) return null;
  return all.reduce((a, b) => (b.at > a.at ? b : a)).out;
}
