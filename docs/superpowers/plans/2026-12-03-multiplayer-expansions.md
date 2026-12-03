# Multiplayer expansions: the plan

The design: `docs/superpowers/specs/2026-12-03-multiplayer-expansions-design.md`.
Each task is a test first, then the code, then `npx vitest run` on its folder.
Everything is under `src/components/universe/online/expansions/` unless a path says otherwise.

## Pull request 1: the system and its four packs

1. **Places.** `places.js` (`PLACES`, `isPlace`, `pickPlaces`) and its test.
2. **The registry.** `registry.js` (`defineExpansion`, `EXPANSIONS`, `byId`) and its test, with no packs yet.
3. **The link.** `link.js` and its test: the gates, `step` carried out, `tick`, `peer`, `gone`, `self`, `sense`, `poke`, `labelOf`, `snapshot`, `act`, `dispose`.
4. **Into the client.** `protocol.js` gains `RATES.x`; `client.js` makes the link, wires it, ticks it once a second, tells it of hellos and goings, and offers `client.x`; `quip(id)` falls back to `labelOf(id)`. `client.test.js` gains the cases.
5. **Ready check and votes.** `ready/rules.js`, test, manifest.
6. **Pings.** `ping/rules.js`, test, manifest.
7. **Scavenger hunt.** `hunt/rules.js`, test, manifest.
8. **Tag.** `tag/rules.js`, test, manifest; `towns/travellers.js` gains `near(id)`; `useTravellers` hands the sensor in and pokes.
9. **The simulation.** `sim.test.js`: three links on one bus play each pack.
10. **The page’s state.** `useOnline.js` keeps `x` and offers `xAct`.
11. **The Play tab.** `PlayTab.jsx`, each pack’s `Panel.jsx`, `play.css`; `PartyDialog.jsx` gains the tab; `WORDS.play`; tests.
12. **Calls.** `PartyHost.jsx` shows a pack’s call in its live region.
13. **The chip.** `src/lib/playNote.js` and its test; `OnlineProvider` writes it; `runtime/hud/PlayersChip.jsx` reads it; the online corner says it.
14. **⌘K.** One entry a pack in `CommandPalette.jsx`.
15. **The record.** `docs/architecture.md`, `docs/stack/multiplayer-nostr.md`, the universe’s hand-off; the four checks in `CLAUDE.md`; two browsers on a local relay.

## Pull request 2: reach

16. The Road: `useTravellers` and the players chip.
17. Hogwarts: the others through its module’s `online()`, a room an area, and the chip.
