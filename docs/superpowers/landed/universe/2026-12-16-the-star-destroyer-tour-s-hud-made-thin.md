# The Star Destroyer tour's HUD made thin

On 2026-12-16, `claude/capital-hud-thin` (from `main`) restyled the tour's own rows to the owner's graphics standard (`docs/health/GRAPHICS.md`, "The HUD": the screen about 95% picture; thin lines, small monospaced type, low opacity, no boxes or rounded glass), asked for by the owner as a from-scratch look compared with the current one.

- `src/runtime/imperial/tour.css`: under `.imperial-tour[data-hud='thin']`, the rooms, the stations, the key line, the Force bar's label and the foot's spots, attacks and the helm's status lose their boxes, glass and shadows: 11 px monospaced capitals at 62% opacity, a hairline under what is pressed. Touch buttons keep their size.
- `src/runtime/imperial/Interior.jsx`: the tour is thin by default; `&hud=boxed` in the address keeps the old rows, so the two are drawn side by side.
- Not changed: the shared kit's own buttons (the way back, Leave, Menu, the prompt), which are `src/runtime/hud/`'s; the heading, target and damage are still words, not shown in the world.
- Seen in software drawing at Low, 1920x1080 only: the boxed rows and the thin ones at the bridge. Not seen on a real graphics card.
