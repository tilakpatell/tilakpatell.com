# `proofs/Proofs/DoorStop.lean`

the Tiffin House’s doors meeting their stops (`src/components/dickansh/tiffin/doorway.js`’s `settle`, `untilShut`). A leaf eases at its rate but never slower than `STOP_SPEED`; the time left to its stop and the gap undo each other (`gapIn_until`, `until_gapIn`), so no time moves nothing (`settle_zero`) and two steps land where one of their sum does (`settle_add`); past `untilShut` it is at its stop, exactly (`settle_done`); above the last of its swing it is `follow`’s ease (`settle_ease`); never a gap or a time below nought (`settle_nonneg`, `until_nonneg`).
