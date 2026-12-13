// The map under the menu's still: while the flight menu or the nav map is up,
// the page lays an opaque picture of the map over the whole of it
// (menu/FlightBackdrop.jsx, the page's `covered`), and the map goes on
// stepping under it (online, the others fly on; the chart moves the ship)
// but is not drawn, for nobody can see it. Drawn all the same: the first beat
// under the still, which the still is copied from (the runtime takes its copy
// after that frame's draw), and a beat whose drawing buffer was sized again
// (a resize clears it, and a cleared canvas must never be what the still
// lifts off). Frozen (the page's menu offline, the Shipyard, a stall's
// dialog) the scene draws its one frame and rests, as before; that is not
// this rule's. And once the cover is said off, the next beat is drawn and
// says so (`lifted`), and only then does the page take the still away
// (pages/Universe.jsx), so the map it lifts off is the present one, never
// the frame it was copied from.
//
// createUnderStill() → { beat({ covered, frozen, resized }) → { draw, lifted } }

export function createUnderStill() {
  let under = false; // the last beat was under the still
  return {
    beat({ covered = false, frozen = false, resized = false } = {}) {
      if (!covered) {
        const lifted = under;
        under = false;
        return { draw: true, lifted };
      }
      const first = !under;
      under = true;
      if (frozen || first || resized) return { draw: true, lifted: false };
      return { draw: false, lifted: false };
    },
  };
}
