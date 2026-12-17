# The home stations' ring is laid by what the eye reads, a ship parks a true distance off a station, and the first frame is Home's

## Context

On 2026-12-17 the owner said of the stations: “The big thing I saw was scale these are not in scale at all they are so small”, and “Grow stations now”. The six home stations' true sizes were already in `src/data/stationSizes.js` ([the decision](2026-12-17-a-station-is-the-size-of-who-it-holds.md)): 4,281 to 4,940 m, 3.6 times as drawn. Grown on the ring of 286, the Moon passed 31° wide past a ship parked at a station. A park at the station's reach plus a gap left a grown station looking the same size it had before. The first frame was the Falcon against the galaxy, with no station in it. The stations manager ruled on #3001 (7799935884, 7800787589) after a spike shot three starts.

## Decision

- **The ring follows a rule about the sky.** From anywhere a ship parks at a home station, no body is wider than 10°, a fist at arm's length. The ring is the least that holds this, rounded up to ten: 1,600, set by the Moon. Anything laid off the ring (the system's edge, the belt's band, the overview's edge) keeps its distance from it, measured in the stations' widths.
- **A parked ship stands 800 m clear of the station's body, nose on its mouth.** This is a true distance, never a multiple of the radius.
- **The first frame is Home's, and the arrival is the start.** Home's body takes a quarter of the frame's height through the flight's lens. Earth's disc sits beside it, clear of it.
- **The hop keeps its time, not its speed.** `HOME_PULSE` is whatever speed holds the next station at 18 to 20 s.
- **The Vault keeps its gap of 2,924 past the home system's edge.**

## Consequences

- **The grown station fills the frame when you arrive.** Its mouth is in the middle of the frame, Earth is 5.7 to 6.7° wide from a parked ship, and the Moon is 10° at most.
- **Everything laid by the home system's size moved out with it.** That covers the home beacons and the express ramps facing them (shared online by id; the ids are kept), the expanse's sector 0,0, the chart's ranges, the far stars' reach and the arrival's lane. The fixtures that pin them were taken again.
- **Parts built as shares of a station's size were stretched**, until the next piece makes them true: the windows, the hung bays and their masts, the lamps. The list is `docs/superpowers/left/space-exteriors/the-home-bodies-true-parts.md`.
- **The Citadel and the Vault's phone are now about as big as Home.** Their own true sizes are their holders' to rule.

## Revisit when

- A body is laid near home.
- The flight's lens changes.
- The stations' true sizes change.
