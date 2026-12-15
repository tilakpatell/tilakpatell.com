# `proofs/Proofs/WallsNear.lean`

Hogwarts’ walls near you, kept a few metres (`src/components/hogwarts/play/solids.js`’s `keptNear`). A look made with `reach + keep` from where you stood holds every circle a fresh look with `reach` would take from anywhere within `keep` metres of it (`kept_holds`), so the kept list’s circles within reach of you are exactly the fresh look’s (`fresh_of_kept`) and the walk meets the same walls. Built clean on 2026-12-13 (`lake build`; the one warning is `Proofs/Home.lean`’s long line, not this file’s).
