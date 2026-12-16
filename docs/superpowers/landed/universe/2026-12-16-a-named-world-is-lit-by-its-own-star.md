# A named world is lit by its own star

**A named world is lit by its own star** (2026-12-16, `claude/named-worlds-lit-by-their-star`; the Rick and Morty worlds' lane, found while drawing Gazorpazorp with its row on). Drawn by Astra (`?named=1`, or a row whose switch is on), a named world's things (the ship, its places' buildings, the kit's rocks, the walker) were near black against a daylit ground: the fault the named worlds' list had seen on Tatooine. Its cause was two faults in the flight's own sky look, which lights everything the site draws into Astra's frame:

- **No star.** A named world keeps the site's id (`gazorpazorp`), which is not a space id, so `components/expanse/flight/star.js`'s `starOf` found no system and gave none. With no star the look is night: Gazorpazorp's sun on the site's things was 0.27 and its sky light 0.17, where the hand-made world's is 2.2. A named world now goes round its base's star (`namedAstra.js`'s `base`, read through `gen/astraSystems.js`'s `starOf`: Gazorpazorp's is the base's orange dwarf, class K).
- **Its hour.** The look took its hour from the flight's own clock while Astra lit the ground by Astra's star. `skyLook.js`'s `noonUnder(spec, dir)` turns a sun's direction back into the spot under it (`sunOver`'s inverse: its turn is a rotation, so its transpose), and `module.js` asks the sky again from `hosted.light` whenever Astra's star moves, so the site's things are lit at the hour the ground is.

Measured on Gazorpazorp drawn by Astra, at Low in software GL: the sun on the site's things 0.27 before, 1.91 after (the hand-made world's 2.2). Every generated planet already had a star and is unchanged; a hosted planet's look now follows Astra's star, which it was told to by its direction alone before.

Checked by `star.test.js` (a named world Astra draws has its base's star; the hand-made one none) and `skyLook.test.js` (`noonUnder` puts the spot under a sun back under it, through an arrival's turn).
