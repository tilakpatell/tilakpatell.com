# The Star Destroyer's contact shade, measured before it lands

`public/models/imperial/star-destroyer.glb` is baked with `_AO` on the branch `claude/space-destroyer-contact-shade`, by `scripts/bake-ao.mjs`: 11 primitives, 110,149 corners, mean openness 0.912. The Destroyer's outside (`src/runtime/imperial/exterior.js` and `capital/outside.js`) already reads it through `finish.js`'s `aoOf`, so the creases dim and the ambient is raised ×1.10 to match. It has not landed, because no frame of its lit side was measured: the rule is that a shadow or occlusion term goes in only with the lit side measured before and after (the owner finds space too dark). Still to do, in this order:

- **Find a route that shows the Destroyer from outside.** No pose in `src/components/universe/poses.js` puts one in frame, and the tour (`#/deathstar/inside?ship=destroyer`) opens on its deck. Use the outside view `capital/outside.js` draws, or a debug hook that holds a Destroyer by the ship.
- **Measure.** Take the ship's box mean, lit side and toward the star, with the original file and the baked one, at the same camera (the method of `scripts/pixel-measure.mjs`, as #2977 did for the Falcon: 0.086 → 0.087). Land it only if the lit side holds.
- **The keel and the bay are black in the owner's GPU frames.** Occlusion cannot lift them; that is fill and ambient, the ship-light lead's and the environment lane's. Do not read this bake as a fix for them.
- **Then add it to `bake-ao.mjs`'s list**, so `--check` keeps it.
