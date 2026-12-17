// The place's card is asked for (the arriving design, J1 and J5, comment 7800143205 on #3001). Flying at a station
// or walking in one, the side panel (UniversePanel.jsx) no longer opens by itself: parked at Home it stood over 18.8%
// of the screen, and on foot over 18.4% of every room. It opens on its key and on a tap or click of its mark at the
// frame's edge, and shuts when you dock, leave or press Esc. What it holds (the page's summary, the Market, the
// refinery, the contracts) is unchanged, one key away. Arriving shows one line for ARRIVE_MS instead: the station's
// name and its page's own line from the site's data (universes.js's `sign`), nothing newly written.

export const ARRIVE_MS = 4000;
// the card's key, flying and on foot: free on both today (`I` and `O` are the flight menu's, `C` and `H` the Hangar's);
// proposed to the combat UI lane's table of actions, which gives the keys (7800319083 on #3001)
// The keys this lane's parts name, in one table till the combat UI lane's table of actions (src/lib/input/actions.js,
// #3346) gives them: then each reads its row there, a one-line change here. `R` clashes with the next weapon in flight
// (7800619105), so in flight “Open the page” is the card's button only.
export const STATION_KEYS = Object.freeze({ act: 'e', card: 'n', page: 'r' });
export const CARD_KEY = STATION_KEYS.card;
// Where you are (the space stations manager's seven, 7800653111; the game UX and UI lane's list once posted), and the
// states each part of arriving shows in: nothing else decides for itself
export const WHERE = Object.freeze(['cruise', 'bound', 'parked', 'docking', 'afoot', 'sheet', 'page']);
export const SHOWS_IN = Object.freeze({
  prompt: ['cruise', 'bound', 'parked', 'afoot'], // (the one prompt: “Fly to …”, “Dock”, a refusal's line)
  arriveLine: ['parked'],
  cardMark: ['cruise', 'bound', 'parked', 'afoot'],
  card: ['sheet'],
  names: ['cruise', 'bound'], // (only what the owner's rule names: homeMarks.js)
});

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
