# Use one Astra address from the map to the first playable frame

## Context

An [earlier decision](2026-12-15-generated-worlds-are-astras-behind-one-switch.md) kept the generator switch off until the map and flight could change together. A saved address could lead from a rocky planet on the map to a giant in flight. A second mismatch occurred at entry. The camera could finish its move before the ground or the renderer was ready.

## Decision

The map and flight resolve generated systems through the site's copy of Astra. Keep the site's sector coordinates, named systems, rogues and authored worlds. Retain the original route and saved identity, and carry the resolved Astra address into the orbit map, terrain worker and flight. Rebuild generated terrain under a new version.

Prepare a flight behind the map's entry shots. Only a successful first draw releases the camera. Require local terrain for collision and use Astra for the distant horizon. Skipping the shots keeps this requirement. If preparation fails, the runtime discards that flight. The route can retry, and an unsuccessful direct load offers another try or a return to the map.

## Consequences

- The generator switch and the need for a preview query are gone. A saved index beyond the new system's last planet or moon wraps onto one that exists. Multiple old addresses can lead to the same body.
- Generated names and orbital envelopes change. The ten [shared-link sectors](../../src/components/expanse/shared/links.test.js) retain their system and station counts and the same wonders. Old rocks and field sites inside new orbits can disappear. The lattice keeps its slot numbers, so removing a rock does not renumber its neighbours.
- Orbital charts sample Astra heights and colours. The flight uses Astra's surface renderer. The map scales orbital separations for travel and clearance.
- A slow fetch can hold the final camera shot. Reduced motion and low-memory tablets can load the same flight directly.
- A capital ship asks for a dry, level site large enough for its hull. A failed search leaves the ship aloft where it can launch a fighter.

## Revisit when

Astra has addresses for the site's rogue worlds or measurements on supported GPUs justify changing the work done before the first playable frame.
