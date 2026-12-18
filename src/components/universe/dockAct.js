// The place card's one act (UniversePanel.jsx), as the arriving design has it (J2: one act, one name, one key, one
// prompt): at a home station it is “Dock”, and it does what E does. Parked there, it runs the dock; anywhere else it
// flies the ship there, and the prompt then offers the dock. It never opens the classic page while a ship flies the
// map: that is “Open the page”, an act of its own. A world keeps its own verb, and with no ship (or the 3D off) the
// card goes to the page as it always did, there being no dock to run.
import { STATION_ACTS } from './words';

const station = (place) => place?.kind === 'core';

// 'dock' (the scene's dockAt), 'fly' (the page's travel), 'page' (the old way in, go) or 'land' (a world's own)
export function dockAct(place, { crew, live, at }) {
  if (!station(place)) return 'land';
  if (!crew || !live) return 'page';
  return at === place.id ? 'dock' : 'fly';
}

export function enterLabel(place, { crew }) {
  if (!crew) return `Go to ${place.place}`;
  if (station(place)) return STATION_ACTS.dock;
  return `${place.go ?? 'Land on'} ${place.place}`;
}
