// The one-shot way down onto a generated planet, the page's half (pages/Universe.jsx): the planet
// flight's world is made behind the map's dive, on the runtime's handover, so the ship is never put
// behind a loading card (docs/decisions/2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md).
//
// As the air takes the ship the scene says the dive began, with its route (sceneLanding.js). The page
// holds the dive (it stays in its cloud past its hand-off, the map still drawing), asks the flight's
// face for the world of that route, and hands the canvas over to it: the runtime makes and prepares
// it while the dive plays. Once it is ready the dive is let go, its view goes whole, the scene says
// so, and the runtime changes the world under that one colour, keeps the last frame over the new
// world, and the route goes; the flight's page adopts the world already drawing, and the frame fades
// onto the ship coming out of the cloud.
//
// Whatever goes wrong gives the dive back to its own hand-off, the route and the flight's page making
// its world itself: a world that can't be made behind this one (another renderer), a face with no
// world for the route, a handover that fails. A dive the scene gives up (a ground that never came)
// drops the world being made, and the map flies on.
// No React and no scene here: the page hands it what it needs, so it is tested with fakes.
//
//   createDescent({ runtime, handle, go, ahead, reduced, can }) → { heard(e), on(), stop() }
//     runtime() → the runtime (handover, canHandOver); handle() → the map's handle (host, landHold,
//     landRelease, landFree, landWorld), or null; go(to, state): the route goes; ahead(to): the
//     flight's page fetched ahead; reduced(): less motion (the dive's view holds still, and the world is
//     made with less motion: never a cover, docs/decisions/2026-12-15-no-cover-after-the-descent.md);
//     can(): whether this device makes one world behind another (a low-memory tablet keeps the route's way)
//   (the map's handle's landKeep(id), told at each word of the world's progress, keeps the hold: it lasts as
//   long as the ground is still coming and is given up only on a stall)
//   heard(e): the scene's word of a landing; on(): a descent is being made; stop(): the page is going

export const DESCENT = Object.freeze({
  fade: 900, // ms the dive's last frame takes to fade onto the flight, once its page has the world
});

export function createDescent({ runtime, handle, go, ahead = () => {}, reduced = () => false, can = () => true, active = () => {} } = {}) {
  let now = null;

  const end = (d) => {
    d.on = false;
    d.off();
    d.whole();
    if (now === d) {
      now = null;
      active(null);
    }
  };

  function begin(e) {
    const h = handle?.();
    const host = h?.host?.();
    if (now || !can() || typeof e.to !== 'string' || !host) return;
    if (!h.landHold?.(e.id)) return;
    let whole = () => {};
    const after = new Promise((r) => (whole = r));
    let off = () => {};
    const d = { id: e.id, on: true, whole: () => whole(), off: () => off() };
    now = d;
    active(d.id);
    ahead(e.to);
    // (back to the dive's own hand-off: the route, and the flight's page making its world)
    const give = () => {
      if (!d.on) return;
      end(d);
      handle?.()?.landFree?.(e.id);
    };
    Promise.resolve()
      .then(() => h.landWorld(e.to, e.state ?? null, { reduced: reduced() }))
      .then((made) => {
        const rt = runtime();
        if (!made || !d.on || !rt?.canHandOver?.(made.module)) return false;
        off = rt.events?.on?.('prepare', (p) => p?.module === made.module.id && handle?.()?.landKeep?.(e.id)) ?? (() => {});
        return rt.handover(made.module, made.props, host, {
          fade: DESCENT.fade,
          held: true,
          after,
          wanted: () => d.on,
          // (made and prepared: the dive is let go, and says when its view has gone whole; a dive
          // that is no longer there to say so is not waited on)
          onBuilt: () => {
            if (!handle?.()?.landRelease?.(e.id)) whole();
          },
        });
      })
      .catch(() => false)
      .then((shown) => {
        if (!d.on) return;
        if (!shown) return give();
        end(d);
        go(e.to, e.state ?? null);
      });
  }

  return {
    heard(e) {
      if (e?.type !== 'land') return;
      if (e.what === 'begin') return begin(e);
      const d = now;
      if (!d || d.id !== e.id) return;
      if (e.what === 'whole') d.whole();
      // (the scene gave the dive up: the world being made is dropped, runtime.js's `wanted`)
      else if (e.what === 'cancel' || e.what === 'crash') end(d);
    },
    skip: () => Boolean(now && handle?.()?.landSkip?.(now.id)),
    on: () => Boolean(now),
    stop() {
      if (now) end(now);
    },
  };
}
