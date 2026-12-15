# The Star Destroyer you fly is lit, not white

**The Star Destroyer you fly is lit, not white** (2026-12-15, `claude/amazing-euler-f6hfua`). The owner: “it doesn’t have a real material feeling, it just looks white.” Read off the live materials on High, the hull (Painted alloy), the service galleries and the drive casings all carried an emissive of white at 0.45, their own colour map as the emissive map. Two causes stacked:

- `lib/three/imperial.js`’s `hullFill` gave each hull material the paint as its emissive map.
- `universe/shipModelsCore.js`’s mount took every material with an emissive map for the model’s own engine glow, and its throttle set those to white at 0.5 × 0.9 at rest, brighter at speed.

The file itself (`public/models/imperial/star-destroyer.glb`) gives these materials no emissive at all; only the engines and the two light materials have one.

The flown Star Destroyer now takes no fill (`lightImperial`’s new `fill: false`), so its hull is no glow. It is `AS_MADE`, so the ship profile no longer forces the galleries to metalness 0 and roughness 0.6: they keep the file’s 0.31 and 0.64, and the drive casings 0.22 and 0.69. Its sky in the hull stays at the scene’s strength (`ENV.destroyer` 1, where the profile gave 1.3). Its engines glow as before (#2677).

`destroyerLook.test.js` mounts a model shaped as the file through the scene’s path (`shipLook.js`’s dressShip, then the mount) with the throttle open. It fails if the hull glows, if it loses a map (colour 8,192, normal, metal-rough, vertex colours), if the file’s paint and steel are overridden, if it stops casting or taking shadow, or if its sky is not 1. It fails in all three cases on the code before this change.

On Ultra the whole frame’s mean grey falls from 32.1 to 16.1 from its star’s side, from 53.7 to 36.0 from the far side and from 93.3 to 39.5 close over the deck: the hull is shaded by its star, not lit evenly ([the evidence](../../evidence/destroyer-lit/README.md)). Low draws its far mesh, which has no maps and so never took the fill, and does not change. Shadows on the flown ship were already on after #2666 (12 of its 14 meshes cast and take shadow; the other two are the exhaust and the stand-in).

The galaxy’s fleet keeps its fill for now (`left/galaxy/the-galaxys-imperial-hulls-still-carry-a-fill.md`). The model is the owner’s own (`public/models/imperial/README.md`), so the Battlefront export cannot supply its missing layers, and swapping in the Battlefront hull would replace the owner’s model; that option was not taken.
