// The flight menu's rules (FlightMenu.jsx; the frame is the HUD kit's
// PauseMenu): its seven tabs, the map's keys that open it on one, the tab
// kept between visits, and the dress it wears, the crew's (dresses.css). And
// the same menu's tabs on the ground of a galaxy world (GroundMenu.jsx): the
// World in place of the Ship, the Cargo and the Map, then the four every
// menu has. Pure, tested.
// The design: docs/superpowers/specs/2026-11-18-quiet-hud-design.md.

import { crewById } from '../crews';
import { PICK_A_SHIP } from '../words';
import { readTab } from '../../../runtime/hud/pause.js';

// (`mark`: the lab's element tile for each, the RV's dress)
export const MENU_TABS = [
  { id: 'ship', label: 'Ship', mark: 'Sh' },
  { id: 'cargo', label: 'Cargo', mark: 'Ca' },
  { id: 'map', label: 'Map', mark: 'Ma' },
  { id: 'online', label: 'Online', mark: 'On' }, // (multiplayer: going online, and who's there. A word a phone's tab bar has room for)
  { id: 'settings', label: 'Settings', mark: 'Se' },
  { id: 'help', label: 'Help', mark: 'He' },
  { id: 'site', label: 'Site', mark: 'Si' },
];
const IDS = MENU_TABS.map((t) => t.id);

// I for the cargo (a game's inventory key) and O for the settings (the flight settings' own, as it was); H and ? keep their doors
export const MENU_KEYS = { i: 'cargo', o: 'settings' };
// with the menu open on a page whose Map tab is the nav map (the universe's): M to it, and M again back to flying.
// (Shut, M is still the scene's: from the whole map in 3D it's the way back to the ship, and the page opens the menu for it.)
export const MENU_OPEN_KEYS = { ...MENU_KEYS, m: 'map' };
export const MENU_TAB_KEY = 'tp-flight-menu-tab'; // (the visitor's own convenience: the tab last open, in this browser)

export const readMenuTab = (raw) => readTab(raw, IDS);

// on the ground: the World, then your crew (how they look, their powers and
// skills: the Hangar's pages) and the Cargo (the purse and the hold), which
// are yours in every world, then the same last four, by the same names and
// marks, so a tab is where it was in the air
const EVERYWHERE = ['cargo', 'online', 'settings', 'help', 'site'];
export const GROUND_TABS = [{ id: 'world', label: 'World', mark: 'Wo' }, { id: 'crew', label: 'Crew', mark: 'Cr' }, ...MENU_TABS.filter((t) => EVERYWHERE.includes(t.id))];
export const readGroundTab = (raw) => readTab(raw, GROUND_TABS.map((t) => t.id));

// Whether a map's page is quiet (the nav, the side panel and the corner put
// away, the flight menu the way to all of it): while its 3D draws and from
// its loading on, so what goes as the map comes isn't up over the loading
// first; with a ship or without one (the owner's ask: the camera looking
// round has the same menu, not the panel's boxes). Never with no 3D to look
// round in ('flat'), where the panel and the nav are the page.
// `state`: 'loading' | 'live' | 'flat' (the map's onLive).
export const flightQuiet = (state) => state === 'live' || state === 'loading';

// The camera's line at the foot, quiet with no ship (LookPrompt.jsx draws
// it, in the HUD kit's Prompt): what the side panel's boxes were for, one
// pill a thing, the key first. Nothing picked: how to look round, the map
// (M: the nav map, or the galaxy's) and a ship to fly (H: the menu's Ship
// tab, its picker). A place picked (`picked`: { name, goIn }): Enter goes in
// where there's a way in with no ship, else a ship is what takes you; Esc
// lets it go either way. The rest of the panel is the menu's Map tab.
//   lookActs({ where: 'universe' | 'galaxy', picked }) → { sub, acts: [{ id, k, verb, thing? }] }
//   id: 'map' | 'ship' | 'enter' | 'back' (what the page does for each)
export function lookActs({ where = 'universe', picked = null } = {}) {
  const ship = { id: 'ship', k: 'H', verb: 'Pick a ship' };
  const back = { id: 'back', k: 'Esc', verb: 'Back' };
  if (picked?.goIn) return { sub: null, acts: [{ id: 'enter', k: 'Enter', verb: 'Go in', thing: picked.name }, back] };
  if (picked) return { sub: `${picked.name}: ${PICK_A_SHIP[0].toLowerCase()}${PICK_A_SHIP.slice(1)}`, acts: [ship, back] };
  if (where === 'galaxy') return { sub: null, acts: [{ id: 'map', k: 'M', verb: 'Plot a course' }, ship] };
  return { sub: 'Pick a place and the camera takes you there', acts: [{ id: 'map', k: 'M', verb: 'Nav map' }, ship] };
}

export const DRESSES = ['xwing', 'falcon', 'cruiser', 'rv', 'destroyer', 'house'];
export const dressFor = (ship) => (crewById(ship) && DRESSES.includes(ship) ? ship : 'house');
