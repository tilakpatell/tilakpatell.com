// The place's card is asked for (the arriving design, J1 and J5, comment 7800143205 on #3001). Flying at a station
// or walking in one, the side panel (UniversePanel.jsx) no longer opens by itself: parked at Home it stood over 18.8%
// of the screen, and on foot over 18.4% of every room. It opens on its key and on a tap or click of its mark at the
// frame's edge, and shuts when you dock, leave or press Esc. What it holds (the page's summary, the Market, the
// refinery, the contracts) is unchanged, one key away. Arriving shows one line for ARRIVE_MS instead: the station's
// name and its page's own line from the site's data (universes.js's `sign`), nothing newly written.

export const ARRIVE_MS = 4000;
// the card's key, flying and on foot: free on both today (`I` and `O` are the flight menu's, `C` and `H` the Hangar's);
// proposed to the combat UI lane's table of actions, which gives the keys (7800319083 on #3001)
export const CARD_KEY = 'n';

// what a thing that happens does to the card: open (true) or shut (false). Only a press opens it
const OPENS = new Set(['key', 'mark']);
const SHUTS = new Set(['berth', 'depart', 'esc', 'close']);
export function cardAfter(open, what) {
  if (what === 'key') return !open;
  if (OPENS.has(what)) return true;
  if (SHUTS.has(what)) return false;
  return open;
}

// flying: the map's quiet flight (on foot in a station too); place: where the card would be of
export const cardMarkShown = ({ flying, ship, open, leaving, place }) => Boolean(flying && ship && !open && !leaving && place);

export function arriveLine(place) {
  const about = place?.sign?.[1];
  return about ? { name: place.label, about } : null;
}
