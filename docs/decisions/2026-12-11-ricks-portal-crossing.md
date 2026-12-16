# Rick’s portals draw the ship in and finish the encounter

## Context

A player who charted a trip to the Curve Rift could park facing it and feel no pull. The earlier draw waited for forward throttle. On the way back, the pilot had to fly the last few units through the portal they had just opened. Inside the tunnel, a warm destination could be ready and the ride’s timer expire while the Gromflomites were still firing. [The original draw](2026-12-11-a-ship-come-to-a-great-portal-is-drawn-in.md) and [the crossing’s fire](2026-12-11-a-crossing-is-shot-at-and-parried.md) describe the earlier behaviour.

## Decision

Choosing the Rift as a destination starts its draw once the ship arrives facing it. Inside the Curve, opening the portal home starts a gentle approach once its mouth opens ahead of the cruiser. The pilot can steer away or reverse during either approach.

On both Rick crossings the next page loads behind the tunnel. Its readiness and the finish of the current Gromflomite wave together determine when the tunnel opens. The wave runs on the encounter’s animation clock, through the last shield hit or returned bolt. The destination holds its arrival shot until the reveal, including on slow frames. If the overlay stops drawing, the 30-second fallback releases the shot.

Use the universe map’s Rift as the artwork for Rick’s portals at every scale. The projected mouth of a crossing samples that same face. The tunnel behind it keeps its own depth and movement. A transparent bake carries the face into the fallbacks. [Drawing a Rick portal](../architecture/rick-portal.md#drawing-a-rick-portal).

## Consequences

A ship placed inside the Rift’s reach can deliberately fly back at the opening. Coasting past it still leaves the pilot in control. A pilot may let every bolt hit the shields and still finish the crossing.

## Revisit when

The time from the last bolt to the hand-over feels too long on a supported tablet or the mouth draws in a cruiser whose pilot meant to fly past.
