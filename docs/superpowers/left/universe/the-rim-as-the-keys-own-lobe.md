# The backlit rim as the key's own lobe

#2960 made the livery's back rim a thin edge in the hull's own colour. It is still an emissive term added on top of the key: lit or not, shadowed or not, it adds light. The physical form is the key's own Lambert on a face, leaning forward at grazing, inside three's `RE_Direct` for the material's model:

`1 + BACK·(1 − n·v)⁴·(max(0, −l·v) − max(0, l·v))`

What an edge gains looking toward the star, it loses looking away from it. So the lobe moves the key's light and makes none. It carries the face's albedo, shadow and occlusion, and a face the star doesn't reach gets nothing.

Built and tested on `claude/ship-rim-physical`, at #2994 (closed as superseded by #2960):
- `livery.js`'s `BACK_LOBE` and its wrap of each model's `RE_Direct` by name;
- `livery.test.js`;
- `proofs/Proofs/Shadow.lean`'s `lean_nonneg` and `lean_moves`.

Take it up with the ships' level and fill work, so the side away from the star reads dark with form and colour and never black (the owner, 16 Dec: "the ships are super dark"). Measure it at `far-rim`, `falcon-sun` and `station`, before and after, by the source-off method in `docs/superpowers/evidence/ship-shadow/README.md`. Give `liveryNodes.js` the same lobe too: it still draws the glow. The space-flight shadow lane, 2026-12-16.
