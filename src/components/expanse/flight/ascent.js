// The way up out of a generated planet, the flight page's half (pages/Fly.jsx): the map's world is
// made behind the ship's climb, on the runtime's handover, so the ship is never cut away to a cover
// and a loading card. The mirror of the way down (universe/landing/descent.js).
//
// Once the ship has left the air ('leave', landing.js) it climbs on (touchdown.js's climbOn) for as
// long as it is asked. The page asks the map's face for its world (universe/shared/mapWorld.js: the
// map started over this planet's air, `risen`) and hands the canvas over to it, held: the runtime
// makes and prepares the map while the flight draws on, waits for the climb's least (`least`, so a
// map that comes at once still shows the ship going up), keeps the flight's last frame over the map
// and fades it once the universe's page has adopted the world. The page then goes
// (`go`), and the map's ship is the same ship, in the same climb, over the same planet.
//
// Whatever goes wrong gives the way out back to the old one, the cover and the route (`fallback`): a
// device that can't make one world behind another (`can`), a face with no world, a world that can't
// be made behind this one (another renderer), a handover that fails. Less motion and a tablet are
// none of these: the way up is the same one there (docs/decisions/2026-12-15-no-cover-after-the-descent.md).
// No React and no scene here: the page hands it what it needs, so it is tested with fakes.
//
//   createAscent({ runtime, world, host, go, fallback, can }) → { start(), on(), stop() }
//     runtime() → the runtime (handover, canHandOver); world() → { module, props } | null, or a
//     promise of one (the map's, mapWorld.js); host() → the box the canvas is in, or null;
//     go(): the route goes, the map already drawing; fallback(): the cover and the route;
//     can(): whether this device makes one world behind another
//   start(): the ship has left the air (once; again is nothing); on(): a way up is being made;
//   stop(): the page is going another way (the handover's world is dropped, `wanted`)

export const ASCENT = Object.freeze({
  fade: 900, // ms the flight's last frame takes to fade onto the map, once its page has the world
  least: 2500, // ms the climb is flown at the least, the map made or not, so the way up is seen
});

export function createAscent({ runtime, world, host, go, fallback, can = () => true, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let state = 'idle'; // 'idle' → 'making' → 'gone' | 'fell' | 'stopped'
  const wanted = () => state === 'making';

  const fall = () => {
    if (state !== 'making' && state !== 'idle') return;
    state = 'fell';
    fallback();
  };

  function start() {
    if (state !== 'idle') return;
    const box = host?.();
    // (less motion is no reason for a cover: the climb is the ship's own flight, and the fade a fade)
    if (!can() || !box) return fall();
    state = 'making';
    Promise.resolve()
      .then(() => world())
      .then((made) => {
        const rt = runtime();
        if (!wanted() || !made?.module || !rt?.canHandOver?.(made.module)) return false;
        return rt.handover(made.module, made.props, box, { fade: ASCENT.fade, held: true, after: wait(ASCENT.least), wanted });
      })
      .catch(() => false)
      .then((shown) => {
        if (!wanted()) return;
        if (!shown) return fall();
        state = 'gone';
        go();
      });
  }

  return {
    start,
    on: () => state === 'making',
    stop() {
      if (state === 'making' || state === 'idle') state = 'stopped';
    },
  };
}
