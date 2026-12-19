# `proofs/Proofs/StreamPower.lean`

the bake's erosion step (`src/astra/bake/erode.js`'s `step`). The implicit stream-power update lies between the lifted height and the receiver's whatever the step's length, so it never overshoots; a texel lifted above its receiver stays above it and still drains there; a texel keeps its height exactly at the stream-power law's steady state, slope `U / (K·√A)`; after the fall to the angle of repose no slope is steeper than it, and no texel drops under its receiver. <!-- astra -->
