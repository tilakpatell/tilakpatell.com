# Astra’s orbital and surface detail follows the established universe

## Context

The first Astra release supplied the near-Galactic strip, shared planet elevation, textures and an orbital-map worker. The sky beyond the local strip and the assets around a pilot still had separate treatments. The second pass imports further pieces from the standalone renderer and generator.

## Decision

Use Astra’s aperture and stellar populations for resolved galaxies and its dust and emission for stellar nurseries. Present the all-sky Gaia image with the high-resolution midplane and use nearby HYG stars and OpenNGC galaxies as separate, position-aware visual layers. Keep navigable systems tied to their Expanse addresses. Use Astra’s Kepler solver for an elliptical path inside the established reserved space for eligible generated planets.

Give gas giants the same four-cell weather generator and cloud materials as Astra in the classic orbital renderer. Use the Saturn ring strip as a basis for each generated ring. Lay the same plate boundaries and five volcanic morphologies into the shared field for the map, surface and collision. Stream Astra’s tree and ground-cover geometries, textures and simpler variants into the existing flight renderer.

## Consequences

- The observer’s bearing turns the whole sky. Position changes the foreground star field and fades the near survey at distance. The catalog contains background sources and the map’s selectable places come from the saved universe.
- The old orbit position acts as apoapsis. The shared clock retains its cycle, and the clearance of the preceding planet limits the inward excursion. System parking and belt limits reserve the full band from periapsis to apoapsis. The inner orbit and old flight roster have established clearances.
- Terrain version 6 allows previously saved structures to settle to the new terrain. Each new basin meets the existing lava level, and established pads still take their original elevations.
- The aperture and the asset streamer use the device tier and projected footprint. Coarse trees and procedural fallbacks cover the distances where a scan adds little. Each nursery sky cube uses one noise field across all faces and refreshes when the volume worker finishes.

## Revisit when

Check the native 4K motion and serial loading stalls after any change to the sky buffers. An update to geology must preserve the same heights for the geometry, surface chart, orbit bake and collision.
