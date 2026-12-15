# Hyperspace joins the picture

**Hyperspace joins the picture** (2026-12-15, `claude/one-picture-hyperspace`; [the pictures](../../evidence/one-picture-hyperspace/README.md)).

A ship riding a jump, and a crossing's traffic, are drawn in the one picture. `src/components/hyperspace3d/ridePicture.js` joins the jump's scene with `joinPicture({ space: true })`: through the film, with one key that casts the ship's shadow on itself, and nothing in the shade but the light round it.

What lights it:
- **In the tunnel:** the tunnel's own colours, as they show, are the dome. Each dome is a picture worked out a direction at a time (`tunnelAt`, `portalAt`) on a basic material, with no shader of its own, keeping `glsl-sites` at its budget. The key is its white heart ahead, the light the ship flies into, with the flicker the old rim had.
- **Through a great portal:** the map's key, with the dark of space and the portal's light ahead as the dome.

What went:
- `rideShip.js`'s tunnel hemisphere (1.6), its key from behind the camera (1.2) and its rim (2.5);
- `mapLights`' fill (0.36), ambient (0.31) and portal rim (1.1).

The tunnel's key is aimed at a mark of its own, since the picture moves its key's target with the shadow's square. `shipCopy.js` copies every lit material as a standard one:
- a Lambert one rough;
- a Phong one as rough as it was shiny;
- a toon one stepped by its own gradient, through `lib/three/picture.js`'s `rampOn`, now exported with its node twin's.

The overlay's own shaders are marked `toneMapped: false`, so the kept stage's programs aren't relinked when the film turns on. Before and after on High and Low, the ship from behind and turned about, in `docs/superpowers/evidence/one-picture-hyperspace/`.
