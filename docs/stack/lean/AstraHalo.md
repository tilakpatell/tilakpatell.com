# `proofs/Proofs/AstraHalo.lean`

Astra's ice halos (`src/astra/halo.js`'s `haloAngle` and its twin `airHalo`, behind the `clouds` switch). It proves that through faces meeting at `A`, a larger index turns the light further (`deviation_lt`). So where ice bends blue more than red, the blue ring stands outside the red one, and the halo is red inside. For any index over 1 the light is turned at all, so the ring stands off the sun (`deviation_pos`).

Diamond dust's sundogs (`halo.js`'s `bravais`, `parhelion` and `airPlates`): a ray inclined to a level plate's faces crosses its 60° prism as a level ray would through Bravais's index, n'² = (n² − sin² e) / (1 − sin² e). It is never less than the index (`bravais_ge`) and grows as the sun climbs (`bravais_lt`), so the sundogs stand at the 22° ring or outside it and move out with the sun (`parhelion_lt`). A ray leaves the prism exactly while sin² e < (4 − n²) / 3 (`bravais_lt_four`): for ice, a sun under 60.75°.

<!-- astra clouds -->
