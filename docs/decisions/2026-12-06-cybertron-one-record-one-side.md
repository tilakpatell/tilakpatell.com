# Cybertron keeps one record, and one side, for the page and the world

## Context

`/cybertron` is a world at the top of a page ([the audit](../research/2026-12-06-cybertron-audit.md)). Each kept its own state. The page’s side (its theme, city, motto and leader) was React state in `src/pages/Cybertron.jsx`, lost on a reload; the world’s side was the area it was in, kept in `tp-cybertron-world` and read by `game/GameWorld.jsx` alone, with the page’s `side` read once as the world was first made. So Megatron picked on the world’s card left the page Autobot red, and “Join the Decepticons” left the visitor Optimus in Iacon. Nothing on the page knew what was done in the world; the relics and Roll out’s bests were kept under four more keys, each read by its own component.

Three ways were open:

1. **Lift the state into the page** (React state or a context in `pages/Cybertron.jsx`, handed down). The world’s frame loop would write React state on every save, the rules of what is kept would live in a component, and nothing could be tested without a renderer.
2. **A custom event on `window`** each time a key is written, each reader parsing storage again. No one owner of the shape; every reader repeats the reading and its guards.
3. **A store**: one plain module that owns the reading, the writing and the telling.

## Decision

A store, `src/components/cybertron/record.js`, with no React and no three in it, tested in Node (`record.test.js`). It reads every key Cybertron keeps into one frozen snapshot, hands out the same object until something changes (so `useSyncExternalStore` reads it: `useRecord.js`), and tells its listeners once a change, in the same tab at once and of another tab’s through the storage event.

- **One side.** `side` is in the record. The page’s button and the world’s start card both call `setSide`; an area crossed to in the world sets it too (Kaon is the Decepticons’, the rest the Autobots’: `AREA_SIDE`, held to the areas’ own data by a test). `at` remembers where each side was, so changing sides and back returns to the base, not to Iacon’s gate. The world follows the page’s side through its `side` prop, crossing to `record.get().area`.
- **It only adds.** `world({ area, done, met, energon })` unites what it is given with what is kept, so two tabs or a stale caller cannot take a mission back.
- **Every key stays where it was.** `tp-cybertron-world` grows from `{ done, area }` to `{ side, area, at, done, met, energon }` and both shapes are read; the vaults (`tp-iacon`, `tp-iacon-dcp`) and Roll out’s keys (`tp-rollout-best`, `tp-rollout-best-dcp`, `tp-rollout-reached`, `tp-rollout-reached-dcp`) are read and written under their own names; `tp-achievements` is read only (the shell’s `Achievements.jsx` keeps it).
- **Roll out’s seam** is two calls, `record.rolloutBest(side, level, score)` and `record.rolloutReached(side, index)`, and `record.get().rollout[side]` to read.

## Consequences

- The page and the world cannot disagree about the side, and it is kept between visits.
- What the page shows of the world (a campaign, the planet, the roster, the relics) is a pure function of the snapshot, tested without a browser, and changes in the frame a mission ends.
- A visitor’s old saves read as they were; nothing is migrated or lost.
- The world’s energon count is now kept between visits (it started from nought on every load), and who was met is kept for the first time.
- The record is a second reader of `tp-achievements`: if the shell changes that key’s shape, `record.js` reads an empty list rather than failing.
- `GameWorld.jsx` reads and writes through the record at three seams (what is kept as it starts, `save()`, the card’s side buttons and the `side` prop); the rest of it knows nothing of the store.

## Revisit when

- Cybertron’s world moves onto the runtime (the engine floor’s FL2), if the runtime brings a save of its own for worlds.
- A third thing wants the side (the universe map’s Cybertron, say): then the record moves down to `src/lib/`.
- The record is wanted across devices: then it is the Worker’s to keep, and this is its local copy.
