# `proofs/Proofs/Cast.lean`

the living cast’s caps and catch-up (`src/lib/npc/ledger.js`, `offline.js`). The loop that evicts one while a count is over its cap (a universe’s 64 people, the save’s 8 universes, a record’s 12 events) ends at `min n cap`, never over the cap and never taking one it need not (`evict_eq`, `evict_le_cap`, `evict_keeps`); `stepsFor` runs no more than six steps however long the gap (`steps_le`), none for a clock gone backwards (`steps_backwards`), and never fewer for a longer gap (`steps_mono`).
