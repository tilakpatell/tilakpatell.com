# Two station cuts and the raw ship files

The Death Star’s two cuts still lack a metal-roughness map. `scripts/ship-audit.test.mjs` checks those and twelve galaxy files that rely on the [shared plate maps](../../../assets/fleet-panels.md). Keep a ship on the raw file list until the GLB alone passes. The second check holds the twelve hulls to the material bindings that supply their missing layers in the galaxy.

The next mesh work is a higher-detail Lambda with the wing mechanisms, and sharper native artwork for the painted surfaces such as the Delta-7’s original 512 px markings. The B-wing, gunboat and TIE striker already have their own mapped cuts. A complete lit and shaded comparison sheet of the fleet is still open. Use `scripts/ship-shot.mjs` in the galaxy so the pictures include runtime layers.
