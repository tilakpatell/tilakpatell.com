# The Sun centres the chart and Earth keeps the stations

## Context

Earth anchors the home stations and saved ships. The Sun lies one scaled astronomical unit away, outside the camera’s usual depth range. A camera looking straight through the station ring can miss it entirely. Moving the Sun for the picture would put its light, eclipses and flight target in different places.

## Decision

Use the Sun as the centre of the Solar System chart. For flight, express the same system in a frame that rotates with the Sun–Earth line. The ecliptic points up. Divide heliocentric distances by the instantaneous Sun–Earth distance before applying the existing radial power law. Earth remains at the station origin and the Sun stays 150,000 map units along negative X. The Moon’s geocentric distance uses the satellite law.

Astra’s JPL elements give the Keplerian orbits at the shared UTC time. Subtract Earth’s share of the Moon’s geocentric vector from the Earth–Moon barycentre. Use the same time for the bodies’ axes, Greenwich, the Moon’s libration, the ship’s position relative to a moving body, and each orbit on the chart. Reduced motion holds the worlds at their opening time.

Turn the camera to include the Sun. Match the sky and the lens with `stellarImage.js`’s apparent radius. At home the diameter is 0.533°. Below one pixel the sky supplies a single point. When the photosphere would be clipped, scale it and the corona together about the eye. This preserves angular size and leaves the physical position available for lighting and navigation. The [projection and distance properties](../stack/lean/SolarView.md) are proved in Lean.

## Consequences

The planets move in real time. A few seconds of flight show very little orbital motion. The chart shows the current orbital paths after distance compression. The game retains its own radii, distances and travel speeds. The existing Earth mesh is 85.68 units in radius, which rounds to the 86 units used by the orbit law. Keeping the original mesh preserves clearances and travel lanes. The JPL approximation covers 1800–2050 and omits detailed gravitational perturbations. Venus, Saturn, Uranus and Neptune use modelled cloud patterns. Earth’s cloud cover is a composite.

## Revisit when

Astra adopts another ephemeris, the game changes its system scale, or stations and saved ships can move with Earth in a fixed heliocentric frame.
