// A world kept under a page that does not show it (the universe map under a
// classic page: docs/decisions/2026-12-13-the-map-is-kept-under-a-classic-page.md).
// Parked, a world is whole on the graphics chip and still: its canvas out of
// the page, its loop, its clocks and its sound stopped (runtime.js's park();
// the world's own `park(on)` stops what is its own). The page that shows it
// again adopts it (rt.adopt) and it draws on its next frame. This file says
// which worlds are parked and when a parked one is let go; pure, tested.
//
//   parks(module, status) → whether the world is parked as its page goes
//     (a module that says `park: true`, and only once it is drawing)
//   letGoWhy({ parkedMs, hiddenMs, heap, deviceGb, unseen }) → null | 'unseen' | 'hidden' | 'memory'
//     `unseen`: the while itself, for the QA scripts (?park=<seconds>, readPark)
//     `heap`: { used, limit } bytes where the browser says (Chromium's performance.memory), else null
//     `deviceGb`: navigator.deviceMemory where the browser says
//   PARK: the times, ms
//
// Another world that needs the one renderer takes it at its mount, which
// lets go of whatever is up, parked or not: no rule here.

export const PARK = Object.freeze({
  unseen: 10 * 60_000, // let go after this long unseen
  unseenSmall: 2 * 60_000, // on a device with 2 GB or less
  hidden: 3 * 60_000, // or once the tab has been hidden this long
  heap: 0.85, // or with this much of the page's memory spent
  smallGb: 2,
  look: 15_000, // how often the keeper looks (runtime/index.js)
});

export const parks = (module, status) => Boolean(module?.park) && status === 'on';

export function letGoWhy({ parkedMs = 0, hiddenMs = 0, heap = null, deviceGb, unseen = null } = {}) {
  if (heap && heap.limit > 0 && heap.used / heap.limit >= PARK.heap) return 'memory';
  if (hiddenMs >= PARK.hidden) return 'hidden';
  const most = unseen ?? (typeof deviceGb === 'number' && deviceGb <= PARK.smallGb ? PARK.unseenSmall : PARK.unseen);
  return parkedMs >= most ? 'unseen' : null;
}

// ?park=<seconds> in the address (its query or its hash): the while unseen, for
// the QA scripts (scripts/view-way-check.mjs lets a parked map go in seconds); null without
export function readPark(search = '', hash = '') {
  const m = /[?&]park=(\d+(?:\.\d+)?)\b/.exec(`${search}&${hash}`);
  return m ? Number(m[1]) * 1000 : null;
}
