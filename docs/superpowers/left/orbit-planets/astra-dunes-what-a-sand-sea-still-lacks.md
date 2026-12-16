# Astra's dunes: what a sand sea still lacks

The `dunes` switch lays two trains of dunes on a dry world's flat ground (`src/astra/relief.js`, `src/astra/dunes.js`). Left, in the order a picture would show them:

- **The sand itself.** With `cover` on, a slip face is steeper than the default arid table's scree band (slope 0.47 to 0.8), so it is drawn as scree. The cover's rules need a sand field to read (the dune share at the pixel), for Astra's own table and for a world's (`coverMaterials`'s rule fields).
- **Rocks on dunes.** The ground's loose rocks are scattered over sand as over any ground; they should thin with the dune share. The same for the lava lane's note of rocks lying on active flows.
- **Ripples** a hand wide across the wind on the backs, and avalanche tongues on the slip faces: shading in the sand layer, since no height sample is that fine.
- **Dune kinds.** Every field is transverse ridges. Barchans where sand is thin, stars where winds turn, linear dunes hundreds of kilometres long: by the share and by a wind that turns with latitude and season (Astra's own `climateAt`), not the parallels alone.
- **Deserts on worlds with a water cycle** (kind 1, Pelara's desert): they have the moisture field to say where, which the height function is not handed today.
- **Its pictures**: the `dunes` subject of `scripts/astra-cover-proof.mjs` on the desktop, old and new, with the dusk frames.
- **On by default**: with `relief`, at every level together (`levels.test.js` holds that), once relief's own frame time is known.
