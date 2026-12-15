# Distant stars lose their flight scale

## Context

The owner asked for a photorealistic night sky where space feels vast. Removing the [minimum angular size](2026-12-14-landmarks-at-their-true-size.md) still left large discs because flight compresses the distances between systems. At 1280 × 720 the opening view had a striped planet about 233 pixels wide. From home the Maw spanned about 140 pixels along its disc.

## Decision

Keep the measured sky and the local meshes. Once a sun is beyond the range of its mesh, ease its projected radius down to one ninety-sixth over the next approach distance. At 1080p through the 34° lens a radius of 220 at a distance of 16,000 then spans about 0.51 pixels. The Sun has its own measured ratio of solar radius to astronomical unit, or 0.533° across from Earth.

Use the same profile for both named and generated suns. Disc light passes to a catalogue point as the image shrinks from 5.2 to 0.68 pixels across. Below the existing light threshold the point disappears. Keep the visible radius for the Sun’s flare and its coverage by intervening bodies.

Draw the Maw once. Keep its local meshes and the close trace, fading the meshes beyond the trace from 60 to 90 shadow radii. Let Tempest and other giant structures fade from 42,000 to 50,400 units. Beyond the last detailed march of a gas cloud, reduce the coverage of its filaments and dust by the square of the angular scale. This keeps bright, unresolved samples from looking like clusters of stars.

## Consequences

The chart still locates every destination. The scale affects the image alone. Addresses, orbits, lighting of nearby worlds, gravity and collisions stay the same. The transition for generated stars starts outside the range where a system can keep its detailed mesh. A proof of the radius bound and monotonicity lives in [DistantSky](../stack/lean/DistantSky.md).

## Revisit when

A change to the flight scale, camera range or stellar catalogue gives the generated systems physical distances and radii in the same units.
