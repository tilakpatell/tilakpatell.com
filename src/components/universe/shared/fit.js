// The universe's face for a ship's fit, light enough for any page that keeps
// the yard (the Rick and Morty pages, through hangar/useHangarAboard.js):
// the yard's page state, which the universe map and the galaxy keep too, and
// what the ship does (statsOf), and the crew's tiers, Mk I to V, as the wallet
// owns them (ships/tiers.js's tiersOf and coreOf), which the galaxy flies on
// as the map does. (The Shipyard's body is hangar.js's face.)

export { useShipyardPage } from '../shipyard/useShipyardPage';
export { statsOf } from '../outfit';
export { coreOf, tiersOf } from '../ships/tiers';
