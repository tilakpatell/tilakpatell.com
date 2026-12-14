# A single Astra elevation field serves flight, collision and orbit

## Context

Changing the orbital image alone would leave a pilot aiming at a different coast from the one under the ship. Replacing saved addresses or reordering the old random stream would also move existing destinations. The owner requested high resolution materials on generated worlds and one authored destination in each of twelve systems, including the seeded universes.

## Decision

Keep the address, seed, landmark anchors and authored game layers. Sample the new generated relief in the shared sphere field, including when baking the orbit map. Give the inserted systems their own number range. Reserve fine normal, weather and heat detail for shading. Move the optional 4096 × 2048 pass into cancellable strip workers and prepare the bytes for upload there.

## Consequences

- A far map can show less detail than the landing site. Both sample the same elevation. The authored worlds and the thirteen old roster entries retain their established geography.
- Version 5 tells saved structures to take their height from the new terrain. Coastlines can move outside the protected approach areas.
- Generated temperatures, winds and rock strata are models. The nearby Galactic survey is observational and fades into the seeded sky outside the local region.
- A close map pair occupies 64 MiB before mipmaps. High and Ultra defer the request until the planet is large in view. The smaller map remains available if the worker fails or the scene closes early.
- The classic shader renderer gets the new atmospheric and material effects. The node renderer receives the same map data. Its shader stack differs.

## Revisit when

Re-measure frame times, peak GPU memory and cancellation on a device that cannot keep a close map and a streamed flight resident. A new renderer or a new terrain version must pass the shared surface tests and the saved landing checks before replacing either path.
