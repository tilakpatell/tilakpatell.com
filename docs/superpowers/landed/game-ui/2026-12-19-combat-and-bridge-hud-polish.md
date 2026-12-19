# Combat and bridge HUD visual polish (2026-12-19)

Live Chromium visual audit on merged `main` caught three HUD readability and clutter edges, each resolved without adding blur or per-frame work:

- **World labels in space combat** (`src/runtime/hud/flight/fightDeck.css`): added `.universe-place-label` alongside `.universe-place-tag` and `.universe-place-mark` under `.universe-map[data-fight-kit]` so hand-made world badges (such as `Star Wars`) do not float beside the combat reticle during dogfights.
- **Frameless planetary power sight** (`src/components/universe/hud.css`): restyled `.universe-sight-card` from an opaque mid-left rounded box (which overlapped off-screen target edge chevrons) into a frameless hairline-accented whisper-scrimmed strip docked cleanly at top-left, clear of both the bottom-left radar and mid-left target edge chevrons.
- **Bridge overhead lighting legibility** (`src/runtime/imperial/tour.css`): strengthened `.imperial-tour[data-hud='thin'] .imperial-hint` with a crisp dark halo shadow and soft fade scrim so control hints stay readable across the Star Destroyer bridge’s bright overhead ceiling lights.
