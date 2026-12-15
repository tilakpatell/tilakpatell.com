# `proofs/Proofs/PhotoFit.lean`

his photos in Dickansh’s world’s frames (`src/components/dickansh/photofit.js`’s `coverCrop`). Along each side the part shown starts and ends inside the photo (`start_nonneg`, `start_end`), the focus (his face), wherever it is in the photo, lies inside it (`focus_in`) and is its middle where there is room (`start_centred`); the part is the frame’s shape, inside the photo, and fills it across or down (`cover_pos`, `cover_le`, `cover_aspect`, `cover_full`).
