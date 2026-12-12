# The intro’s launch flies on while the map is made, and its cabins reflect a cube of their own

## Context

The owner, 2026-12-11: going through the portal or into hyperspace “just makes it so the loading screen spawns instead make a cooler animation and where in the background it loads it”; and the ships’ lighting wanted reflections, physically based rendering, global illumination and real-time reflections, as the Battlefront II port has them. Measured in software GL: under the cockpit, the map’s prepare stepped only on its 500 ms idle timeout, sat at 0 until the cockpit closed, and the map mounted at 18 s. The cabins reflected `cabin.js`’s painted sphere, the same whatever was out there.

The PBR session’s rule for the map (its spec, `docs/superpowers/specs/2026-12-11-space-light-design.md` on its branch): one live environment on the map, and interiors keep theirs on their own scene.

## Decision

A launch that reaches its `cruise` with the map unmade flies on in its tunnel or the cruiser’s flume, for as long as the map takes and 20 s at the most, the button a bar of the map’s progress. Under it, the map steps its prepare every frame while it is waited on (`html[data-arriving]`). The loading card stays for every other way to the map.

From mid up, the Falcon’s, the X-wing’s and the RV’s cabins reflect a cube taken from the seat (`cockpit/liveProbe.js`): the cockpit’s own outside pass and the cabin, a face a frame, filtered by PMREM, read through the cabin’s box as Battlefront II’s local reflection volumes are, and set on the cockpit’s own scene, never the map’s. The cruiser’s toon materials take none.

## Consequences

The jump is never cut short by a card on a slow machine, and the map is made sooner under it. A frame of the cruise costs the cockpit’s draw and a slice of the map’s. The cabins pick up the tunnel’s blue, the planet’s glow and the desert at dusk, at two more scene draws a frame and a filtering every six to twenty frames, and 13 more programs for the Falcon, compiled behind the black. The box projection is maths the owner’s rule wants proved in Lean; the PBR session moves it to `lib/three/light/` with its proof.

## Revisit when

A real GPU shows the probe’s faces costing a dropped frame at high; the map is made before the cruise on most machines, so the cruise never shows; or the sky session’s live cube comes to cover the cockpit’s outside, which would let the cube take only the cabin’s pass.
