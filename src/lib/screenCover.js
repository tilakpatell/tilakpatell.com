// Whether something drawn over the whole page hides it now: the jump to
// hyperspace's dark (hyperspace3d/timeline.js's coveredAt) says so frame by
// frame, and the world runtime lets the frames drawn under it go by unjudged
// (runtime.js), since a jump's arrival, made in its dark, is work nobody sees:
// judged, it stepped the picture softer as each jump landed. The universe
// map says so too through its own long jumps and the seconds after one lands
// (universe/arrivalHold.js).
//
// setScreenCover(owner, on): an owner's say (any object; off again when it
// goes); screenCovered() → whether any owner covers the page

const owners = new Set();

export function setScreenCover(owner, on) {
  if (on) owners.add(owner);
  else owners.delete(owner);
}

export const screenCovered = () => owners.size > 0;
