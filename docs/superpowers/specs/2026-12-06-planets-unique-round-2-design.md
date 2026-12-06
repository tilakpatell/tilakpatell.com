# No two generated planets alike: told apart from space

Lane P1’s second round, 2026-12-06. It follows [the first round’s design](2026-12-05-planets-unique-design.md), which left night lights and a rock world’s face from orbit open.

## What was asked

What the coordinator asked, from the owner’s “each their own”: rock worlds and rocky moons each a face of their own from orbit, in the shader, not in triangles; night lights on living worlds that have people, gated by a spec field. The galaxy’s canon worlds stay exactly as they are; the node twin gets the same.

## The design

- **The face.** The moon family (`galaxy/bodyFamilyShaders.js`’s MOON) reads five params it had spare: `size`, which scales the craters’ frequency by `2^-size`; `rays`, four young craters with bright rays, thin streaks fading along the great circle from each centre, none wider than a fifth of the disc; `bands`, strata or terraces about an axis of its own, warped, their spacing wandering; `tint`, regions turned toward rust and ochre or slate and blue-grey, never green (and the face’s four colours held to the same mineral hues, `MINERAL`); and `albedo`, regions brighter or darker. `planetLook.js` fills them for a generated rock world or moon from a stream of its own (`faceOf`), so the rest of its look stands. On a canon look they are absent, so 0, and each term at 0 is exactly the old shader.
- **The towns.** `variety.js` gains `settled`, from a stream of its own (`SETTLED`, 0.4 of the forest and ocean worlds), also on a generated spec. A settled world’s look carries `LIGHTS`, a lush variant in `FLAG_SETS`: warm, pale towns in its settled countries, clustered thicker along the coasts, up close a scatter of lit points at two sizes that fade to their mean as they get finer than the pixel; coming on across the terminator (`gNight` squared), none on the sea or the caps. The universe compiles it off the frame before the body shows (`near.js`’s `prepare`), as every other variant.
- **The node twin** (`galaxy/nodes/bodyFamilies.js`) carries both, line for line. `scripts/twin-parity.mjs` has a case for each.

## Checked

Checked: `galaxy/planetFace.test.js`; the canon worlds byte for byte and the parity table in `evidence/planets-unique/round-2/`. Not in scope: the ground’s slopes and sea, the flight, ground cover packs, cargo, materials and handling.
