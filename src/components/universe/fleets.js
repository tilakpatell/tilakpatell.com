// The universe map's own capital fleets, standing at its systems (the capital engagement's design,
// §5c), in src/lib/capital/deploy.js's one shape: the map's own places (src/components/universe/
// universes.js's ids), as the galaxy keeps its systems' rows in src/components/galaxy/fleets.js.
// A row's every kind stands on the ruler with a model that loads (src/data/fleetTris.json); the map's
// fandoms' fleets cannot stand yet, their kinds built in code or without a model:
// docs/superpowers/left/universe/capital-fleets-without-a-model.md.
//
//   FLEETS: [row]   each { system, fleet, ships, stance, standOff? }
//   fleetsAt(system) → [row]

const r = (system, fleet, stance, ships, extra = {}) => Object.freeze({ system, fleet, stance, ships: Object.freeze(ships.map(([kind, count]) => Object.freeze({ kind, count }))), ...extra });

export const FLEETS = Object.freeze([
  // the Empire holding the way into its galaxy at the map's Star Wars gate
  r('starwars', 'empire', 'blockade', [['destroyer', 2], ['interdictor', 1]]),
]);

export const fleetsAt = (system) => FLEETS.filter((f) => f.system === system);
