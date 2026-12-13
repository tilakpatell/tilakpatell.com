// A small 3D view kept for the page, not made at every opening: a canvas
// with its renderer, its scene and its linked programs, put in a box as the
// box comes up and taken out again as it goes. Made at every opening, the
// Hangar's Shipyard made a WebGL context and linked its programs again each
// time (four openings, four contexts). The nav map's ship
// (universe/chart/shipView.js's keptShipView) was the first; the
// Shipyard's showroom and the wardrobe's turntable are kept with this.
//
// keptView(make, { page }) → { adopt(host, opts) → { view, canvas, release() } | null, letGo() }
//   make(canvas, opts) → a view with park(), wake(opts), lost() and dispose(), or null (no WebGL)
//   adopt: the kept view woken in `host` (made the first time, and again
//     only if its context was lost); a second box while the first still
//     has it gets a view of its own, let go of when it is released
//   release(): the view parked and its canvas taken out of the box; let go
//     of altogether if the page has gone (`page()`, the route's first part,
//     is no longer what it was at adopt), so a kept view never outlives the
//     page that showed it
//   letGo(): the kept view disposed, now

// the route's first part: '#/universe?x' → 'universe' (the site's HashRouter)
export const pageOf = (hash = globalThis.location?.hash ?? '') => hash.replace(/^#\/?/, '').split(/[/?#]/)[0];

export function keptView(make, { page = () => pageOf(), later = (fn) => setTimeout(fn, 0), doc = globalThis.document } = {}) {
  let kept = null; // { canvas, view }
  let busy = false;
  const letGo = () => {
    if (!kept) return;
    const { canvas, view } = kept;
    kept = null;
    busy = false;
    canvas.remove?.();
    view.dispose();
  };
  return {
    adopt(host, opts = {}) {
      if (!host) return null;
      const at = page();
      if (busy) {
        // (a second box at once: one of its own, as before)
        const canvas = doc.createElement('canvas');
        const view = make(canvas, opts);
        if (!view) return null;
        host.append(canvas);
        return {
          view,
          canvas,
          release() {
            canvas.remove();
            view.dispose();
          },
        };
      }
      if (kept?.view.lost()) letGo();
      if (!kept) {
        const canvas = doc.createElement('canvas');
        const view = make(canvas, opts);
        if (!view) return null;
        kept = { canvas, view };
        host.append(canvas);
      } else {
        // (in its box first, so it wakes at the box's size: no frame drawn at the last one's)
        host.append(kept.canvas);
        kept.view.wake(opts);
      }
      busy = true;
      const mine = kept;
      let released = false;
      return {
        view: mine.view,
        canvas: mine.canvas,
        release() {
          if (released || kept !== mine) return;
          released = true;
          busy = false;
          mine.view.park();
          mine.canvas.remove();
          later(() => {
            if (kept === mine && !busy && page() !== at) letGo();
          });
        },
      };
    },
    letGo,
  };
}
