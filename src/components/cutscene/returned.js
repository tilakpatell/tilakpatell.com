// Whether a scene has come back to where it started: the address left the page the scene was
// played from (the map), then is there again. Back, pressed before the world went up, is the way it
// happens: the overlay's own rule (Scene.jsx) learns the page it began on only once its file is in
// and it mounts, which can be after the Back, so the host (Cutscene.jsx, always mounted) keeps this
// from the moment the scene is played, and ends it here.
// Pure.
//
//   returned(track, { id, from, pathname }) → { track, end }
//     track: what is kept between calls ({ id, from, left }), null at first; id: the scene playing
//     (null: none); from: the page it was played from (the store's), else the first address seen
//     with it; end: the scene is back where it started, after leaving it, and should end now

export function returned(track, { id = null, from = null, pathname }) {
  if (id == null) return { track: null, end: false };
  // (a new scene: it starts on the page it is played from)
  if (!track || track.id !== id) {
    const start = from ?? pathname;
    return { track: { id, from: start, left: pathname !== start }, end: false };
  }
  if (pathname !== track.from) return { track: track.left ? track : { ...track, left: true }, end: false };
  return { track, end: track.left };
}
