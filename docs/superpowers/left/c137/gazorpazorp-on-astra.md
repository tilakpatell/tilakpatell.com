# Gazorpazorp on Astra: what is left

Gazorpazorp is the Rick and Morty lane's one pilot world (the owner, 2026-12-16: "perfect one world fully with fully generating world that has dynamic stuff like the other generated worlds with everything BUT is also AAA photorealistic and not cartoony (it's like the hangar and star destroyer hull)"). The other nine stay off until it is right. Its bar is the owner's graphics standard (GRAPHICS.md, on branch claude/intelligent-albattani-dzvnwq until it lands).

## The recipe so far, in order

1. **A row on Astra's ground**, its base the nearest world in Astra's catalogue, its spot where its places stand on gentle dry land (#2827).
2. **Lit by its own star** (#2958): a named world's id is not a space id, so without the base's star everything standing on it is lit as night.
3. **Its places dressed with its own things**, never generic kit or another world's (#2961): the owner's models by their file (`landmarkTables.js`'s `glb` rows), the walkable site's rocks and plants.
4. **The judge on it** (#2986): a styled world's colour is listed as `style`, not counted high (the owner's ruling); every other measure holds it to the photographs.
5. **The ground layered by cause**, as any of Astra's worlds of its kind: the style sets the mineral colour, the air and the haze, never a simplified three-material table.
6. **Every model a photograph of itself**: a model with a colour map alone (one roughness, no relief) and flat cartoon colours is retextured from its own mesh and UVs by Meshy (the meshy-rm-worlds script of branch claude/rm-gazorpazorp-maps, 10 credits each), its colours kept as faded paint on real stone and metal; the owner's file is kept beside it. Baking maps from a cartoon colour map only outlines its patches: it is not enough.

## What is left

Gazorpazorp is drawn by Astra since 2026-12-16 ([the record](../../landed/c137/2026-12-16-gazorpazorp-is-drawn-by-astra.md)). What its row's `needs` said before it went on, and what its first pictures showed, in order:

- **The red-brown giant in its sky.** Atlas entry 20 has a dark red-brown banded giant filling a corner of the sky (the walkable site draws it: `rickmorty/planets/sites/gazorpazorp.js`'s `bodies`). Its base has no companion; a named world's own moons and neighbours in its row (the named worlds' design, `host` and `moons`) or the sky lane's.
- **The women's walls and towers.** The walkable site builds them in code (`womenswall`, `womenstower`); the flight stands the gate alone. A wall length and a tower as models (Sketchfab first, else Meshy to the atlas's reference), stood either side of the gate as the site does.
- **The mesas.** The atlas's level dust plain has red-orange mesas; Astra's ground at the spot is low dunes. A relief a style can set (the named worlds' list, "relief as a number a style sets"), or a spot nearer the base's own tablelands.
- **The people.** Mar-Sha, Morty Jr. and the men are the map's landing's (`universe/landings/landings.js`), not the flight's places: the living cast's lane brings figures to Astra's ground.
- **Violet as the flight opens.** Until Astra's star first stands (`hosted.light`, after Astra's first frame: about 100 s in software GL, seen on Kelvane by the Atlas worlds lane), the site's things take the look the flight made at its own seeded hour, and read violet. The look should open at a daylit hour, or wait for Astra's star before the site is shown (`module.js`'s relook).
- **The rosettes.** The walkable site's dark spiky rosettes (its `flora`, the dry kit's scrub recoloured) are not carried; Astra's cover stands in.
- **The owner's picture.** Seen in software GL at Low only; one Ultra set at 3,840 px on his desktop.
