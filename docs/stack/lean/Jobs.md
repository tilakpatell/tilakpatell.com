# `proofs/Proofs/Jobs.lean`

the Rick and Morty planets’ odd jobs’ pay (`src/components/rickmorty/useRmEarn.js`’s `earnInto`, `planets/rows.js`’s `payOf`). A job pays at least one unit whatever it is told (`units_ge_one`), no more than it is told when told one or more (`units_le`), and more units never pay less (`units_mono`, `pay_mono`).
