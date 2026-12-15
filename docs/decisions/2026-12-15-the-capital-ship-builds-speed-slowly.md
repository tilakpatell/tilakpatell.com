# The capital ship builds speed slowly

## Context

The owner wants the Star Destroyer to fly much more slowly than the small ships. It is 1,600 metres long, about 195 times the RV’s length. Its [hull profile](2026-12-15-every-hull-at-its-true-length.md) already made it slow near a station, but the shared pulse drive let it reach a fighter’s acceleration in open space. Releasing the throttle slowed the Destroyer faster than applying the brakes. The flight effects and speed gauge also used reference speeds that the hull could never reach in local flight.

## Decision

Use the hull and engine settings of the active flight controls to set the cruise and boost thresholds. Keep the [steady lens](2026-12-15-the-ship-keeps-its-framing-at-speed.md) and the Destroyer’s closer view. Cap the extra chase distance in map units so it stays under a metre on this ship. Scale camera movement in turns with the ship’s lean. A crew change to or from a capital ship clears the previous hull’s momentum.

On the map, the galaxy and the Curve, give a piloted capital ship 40% of the speed available above its local boost and 6% of the pulse thrust, building with the opening of the drive. In manual flight, give it a fifth of the map’s coasting and assisted braking rates. Its autopilot reserves the map’s stopping power and aims to stop outside the hull clearance around stations. Scripted jumps and a fighter assigned for a mission keep their own handling. For direct flight above a planet the Destroyer reads its own speed, turn and thrust limits from the hull table.

## Consequences

In open space with stock engines and no overdrive, the Destroyer reaches about 109 map units per second in 16.4 seconds. Previously it reached 270 in 2.5 seconds. The smaller craft keep their drive settings. The [measurements](../superpowers/evidence/boost-look/2026-12-15-steady-flight.md) cover all five hulls.

## Revisit when

Check station approaches again if the parking clearance, pulse drive or the ship’s length changes. Retest the speed cues when a new engine upgrade changes local cruise or boost.
