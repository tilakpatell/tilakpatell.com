# The Star Destroyer's contact shade, measured before it lands

`public/models/imperial/star-destroyer.glb` is baked with `_AO` on the branch `claude/space-destroyer-contact-shade`, by `scripts/bake-ao.mjs`: 11 primitives, 110,149 corners, mean openness 0.912. The Destroyer's outside (`src/runtime/imperial/exterior.js` and `capital/outside.js`) already reads it through `finish.js`'s `aoOf`, so the creases dim and the ambient is raised ×1.10 to match. It has not landed, because no frame of its lit side was measured: the rule is that a shadow or occlusion term goes in only with the lit side measured before and after (the owner finds space too dark). Still to do, in this order:

- **Find a route that shows the Destroyer from outside.** No pose in `src/components/universe/poses.js` puts one in frame, and the tour (`#/deathstar/inside?ship=destroyer`) opens on its deck. Use the outside view `capital/outside.js` draws, or a debug hook that holds a Destroyer by the ship.
- **Measure.** Take the ship's box mean, lit side and toward the star, with the original file and the baked one, at the same camera (the method of `scripts/pixel-measure.mjs`, as #2977 did for the Falcon: 0.086 → 0.087). Land it only if the lit side holds.
- **The keel and the bay are black in the owner's GPU frames.** Occlusion cannot lift them; that is fill and ambient, the ship-light lead's and the environment lane's. Do not read this bake as a fix for them.
- **Then add it to `bake-ao.mjs`'s list**, so `--check` keeps it.

**Measured, 2026-12-16, by the ships’ light lead (session_01HdSkfCprUpgqjEw1q2Fedq), and not landed.** `node scripts/destroyer-hull-measure.mjs --quality high --views sun,side` (the flown Destroyer on the universe map, software GL, linear luminance over the hull’s own pixels), `main` c034789ac with its own file against the same code with this branch’s baked file in its place:

| view | `main` p10 / p50 / p90 | baked | crushed black | plate over trench |
| --- | --- | --- | --- | --- |
| `sun` | 0.021 / 0.089 / 0.180 | 0.023 / 0.088 / 0.175 | 0.09 % → 0.03 % | 8.7 → 7.6 |
| `side` | 0.013 / 0.088 / 0.231 | 0.015 / 0.088 / 0.226 | 1.37 % → 0.24 % | 18.3 → 15.2 |

The lit side dips 2 to 3 % at its 90th centile, the darkest tenth rises 10 to 15 %, and the plating stands out from its trenches 13 to 17 % less: the ambient raised ×1.10 to match the bake (`aoBake.js`’s `aoLevel`) lifts the shade more than the creases darken, so the hull reads flatter, the opposite of what contact shade is for, and its lit side does not hold. So it does not land as it is. Worth trying before it is dropped: the bake without the ambient lift for this hull (its mean openness, 0.912, is near 1, so the lift buys little), measured the same way; and it is worth more once the key reaches the decks (the systems’ inclination), when the creases have light to be shaded from.
