# Gazorpazorp on Astra: what is left

Gazorpazorp is the Rick and Morty lane's one pilot world (the owner, 2026-12-16: "perfect one world fully with fully generating world that has dynamic stuff like the other generated worlds with everything BUT is also AAA photorealistic and not cartoony (it's like the hangar and star destroyer hull)"). The other nine stay off until it is right. Its bar is the owner's graphics standard (GRAPHICS.md, on branch claude/intelligent-albattani-dzvnwq until it lands).

## The recipe so far, in order

1. **A row on Astra's ground**, its base the nearest world in Astra's catalogue, its spot where its places stand on gentle dry land (#2827).
2. **Lit by its own star** (#2958): a named world's id is not a space id, so without the base's star everything standing on it is lit as night.
3. **Its places dressed with its own things**, never generic kit or another world's (#2961): the owner's models by their file (`landmarkTables.js`'s `glb` rows), the walkable site's rocks and plants.
4. **The judge on it** (#2986): a styled world's colour is listed as `style`, not counted high (the owner's ruling); every other measure holds it to the photographs.
5. **The ground layered by cause**, as any of Astra's worlds of its kind: the style sets the mineral colour, the air and the haze, never a simplified three-material table.
6. **Every model a photograph of itself**: a model with a colour map alone (one roughness, no relief) and flat cartoon colours is retextured from its own mesh and UVs by Meshy (the meshy-rm-worlds script of branch claude/rm-gazorpazorp-maps, 10 credits each), its colours kept as faded paint on real stone and metal; the owner's file is kept beside it. Baking maps from a cartoon colour map only outlines its patches: it is not enough.

## What the show establishes, and how the world is mapped from it

Researched 2026-12-16 (the owner: "research the actual universe … to understand how to structure it and map it"). The source is the lane's atlas entry 20 (`docs/superpowers/evidence/rm-atlas/worlds/20-gazorpazorp.txt` on branch `claude/wizardly-heisenberg-pmemhp`, two screenshots of S01E07 "Raising Gazorpazorp" read and checked by a second reader). The fan wiki refused automated reads (HTTP 402), and nothing was filled in from memory.

- **The surface, the men's wasteland:** a nearly level plain of orange dust and desert pavement (`#dc9030`), paler dry-lake flats (`#eb9e32`), tilted sandstone shelves with banded cliffs and low mesas 10 to 40 m high (`#bd5c27`), buttes on the horizon, boulder fields with maroon undersides (`#632010`), about a dozen dark agave-like rosettes per view, some with a thin flowering stalk (`#453732`), and one dark olive alkaline seep (`#7f6028`). **No dunes and no channels.** Astra's ground at the spot today is low dunes: the spot or the relief should be moved to a level plain with shelves.
- **The sky:** one hue family, amber at the zenith (`#e7b02f`), a pale yellow band (`#e9e37e`) where the low sun hides in haze, orange at the horizon (`#e98e1c`), thin streak clouds, no blue and no sun disc. A very large dark red-brown banded body with crimson streaks (`#a44211`, `#dd5346`) fills a corner: the world is its moon or its close twin. The text places it "in the Andromeda system".
- **The landmark:** a giant carved stone head floating over the desert, flat underneath, with long wavy locks, open mouth and pointed teeth, a chin beard, grey-tan (`#c1a492`). It drops machines and hides the women's technology. It should be made as weathered carved stone with tool marks and soot-dark ports, casting a real shadow.
- **The women's city is underground**, in an ochre cavern lit by shafts: floors of mint and aqua nested ovals in cream paving, a cream monument with a tall fin and peach shell reliefs, a lime glass colonnade, a giant salmon mushroom canopy, a domed shop. The walkable site stands its gate on the surface as the city's way in, which the flight keeps.
- **People:** tall Gazorpian women with a second pair of arms raised from the head; the men, brutish, outside. Mar-Sha and Morty Jr. are the named ones.

How the pilot is mapped from this, in order: the gate on a level flat (not a dune crest); a tilted shelf and a mesa near it; boulder fields (3dhdscan's 4K “Red Big Stone” scan since 2026-12-16, in place of the 1K Namaqualand boulders; it reads grey-pink granite on the orange dust, where its stone should be the ground's: a red sandstone scan, or the biomes lane's rock taken from the ground) and rosettes (PlantCatalog's beaked yucca round the gate and the pit, 2026-12-16; a dark, dry one with a flowering stalk still to find); the seep; an original landmark of the site's own over the plain, in place of the show's floating head (a model copied from it was taken out, 2026-12-16); the giant in the sky (done, 2026-12-16: its base is a desert moon of a ringed giant, `u1:mw:4772:4:0`, the giant 20.7° across and fixed by the lock, drawn by Astra's physics in the show's red-brown, the coordinator's ruling R21; the spot moved to lat 12, lon -25, 51° from the point under the locked giant at lat 0, lon 25, so it stands about 39° up. Not yet seen in a frame: the flight's chase camera shows about 20° above the horizon, so the picture is a look up from the landing toward longitude 25°). The cavern city is a second look, after the surface is right.

## What is left

Gazorpazorp is drawn by Astra since 2026-12-16 ([the record](../../landed/c137/2026-12-16-gazorpazorp-is-drawn-by-astra.md)). What its row's `needs` said before it went on, and what its first pictures showed, in order:

- **The women's walls and towers.** The walkable site builds them in code (`womenswall`, `womenstower`); the flight stands the gate alone. A wall length and a tower as models (Sketchfab first, else Meshy to the atlas's reference), stood either side of the gate as the site does.
- **The mesas.** The atlas's level dust plain has red-orange mesas; Astra's ground at the spot is low dunes. A relief a style can set (the named worlds' list, "relief as a number a style sets"), or a spot nearer the base's own tablelands.
- **The people.** Mar-Sha, Morty Jr. and the men are the map's landing's (`universe/landings/landings.js`), not the flight's places: the living cast's lane brings figures to Astra's ground.
- **Violet as the flight opens.** Until Astra's star first stands (`hosted.light`, after Astra's first frame: about 100 s in software GL, seen on Kelvane by the Atlas worlds lane), the site's things take the look the flight made at its own seeded hour, and read violet. The look should open at a daylit hour, or wait for Astra's star before the site is shown (`module.js`'s relook).
- **The rosettes.** The walkable site's dark spiky rosettes (its `flora`, the dry kit's scrub recoloured) are not carried; Astra's cover stands in.
- **The owner's picture.** Seen in software GL at Low only; one Ultra set at 3,840 px on his desktop.
