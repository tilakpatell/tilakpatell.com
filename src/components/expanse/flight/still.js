// The flight held still under its menu (the 3D side's design, lane E, task
// 2, 2026-12-13): with Esc's menu up and nobody else over the planet, the
// world went on stepping and drawing every frame behind it (102 draws a
// frame over Hoth). Held, it draws one frame and asks for no more; let go,
// it draws the present one and flies on from where it was. Online it is
// never held: the others fly on, and so do you. Albuquerque's town does the
// same under the same menu.
//
//   holdsStill({ menu, online }) → boolean   the page's: the menu every world has is up, and you are
//     not online (the planet's map stays live: its markers are read from the world as it flies)
//   createStill() → { on, set(on) → changed, stale(), draws(), drawn(), wants({ pad }) }
//     set: the page's answer; stale: what is shown under the menu changed (a
//       resize, the view turned from the menu), so one more frame is drawn
//     draws(): whether this frame is drawn; drawn(): it was
//     wants({ pad }): whether another frame is asked for: never while held and drawn, but with a
//       controller connected, whose Start shuts the menu through the world's step
// Pure: nothing of three or the page.

export const holdsStill = ({ menu = false, online = false } = {}) => Boolean(menu) && !online;

export function createStill() {
  let on = false;
  let fresh = false; // held, and the frame on the canvas is the present one
  return {
    get on() {
      return on;
    },
    set(next) {
      const to = Boolean(next);
      if (to === on) return false;
      on = to;
      fresh = false;
      return true;
    },
    stale() {
      fresh = false;
    },
    draws: () => !(on && fresh),
    drawn() {
      if (on) fresh = true;
    },
    wants: ({ pad = false } = {}) => !(on && fresh) || Boolean(pad),
  };
}
