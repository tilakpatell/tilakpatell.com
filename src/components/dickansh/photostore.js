// His photos as they are for the visit, for the world's places: set by the
// page as it opens them (./photos.js usePhotos), read as the names are
// (./names.js), not handed down, so a place built long after (the party's
// mansion, the Tiffin House) still hangs them. Kept apart from ./photos.js so
// a scene's module doesn't take React or the sealed value with it.
//
// worldPhotos() → the list as it is now ([] until they've opened)
// onPhotos(fn) → stop(): fn(list) each time the list changes
// publish(list) — the page's alone

let opened = [];
const listeners = new Set();

export const worldPhotos = () => opened;

export function onPhotos(fn) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function publish(list) {
  const next = Array.isArray(list) ? list : [];
  if (next === opened) return;
  opened = next;
  for (const fn of [...listeners]) fn(next);
}
