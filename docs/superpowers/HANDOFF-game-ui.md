# Hand-off: game UI

Every interface of the game that is not a fight and not the world itself: the way in, loading and the ways between places, the menu and its tabs, the settings, the guide, notices, flying when nothing is after you, the map, on foot outside a fight, talking, things to do, and each world’s own HUD and menus; by keys and a mouse, a controller and a supported tablet’s touch. Today the lane has its design, its frames, and two audits of what is there (every screen shot and counted; every screen used by each hand alone); nothing of the design is built. A fight’s screen is the combat UI’s (`HANDOFF-combat-ui.md`); what a station shows and asks is the space stations lane’s; no rule of any game is this lane’s.

## The designs

- `docs/superpowers/specs/2026-12-17-game-ux-and-ui-design.md`: the design (on change or asked for; the calm screen’s places; `where`, the second word beside presence; a sheet’s material, type, colour and focus; nine verbs for every hand, back one level, the legend; the parts; one menu everywhere; the calm screen; the map; prompts and teaching; talk, the wheel and the tracker; the ways between; every world; the budget; the order of work; the five changes the owner may undo).
- `docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md`, section 3: the language this lane speaks, with its amendments.
- `docs/superpowers/specs/2026-12-13-ux-ui-audit.md`: the site’s audit of 13 December; what it left open in the game’s shell is this lane’s.
- `docs/superpowers/specs/2026-11-18-quiet-hud-design.md`: the quiet HUD, which the calm screen finishes.
- `docs/decisions/2026-12-07-the-universe-wears-a-character.md` and `docs/decisions/2026-12-07-corners-by-character.md`: the character a ship and a world give the interface, kept on the sheet (the design’s §3.8).
- `docs/decisions/2026-12-03-the-nav-map-is-the-menus-map-tab.md` and `docs/decisions/2026-12-13-a-controller-moves-about-the-flight-menu.md`: the map as a tab of the menu; a controller’s walk about a dialog.
- `docs/health/RULES.md`, “UI” and “The worlds’ HUDs”; `docs/health/GRAPHICS.md`, “The HUD”.

## Landed

What has landed here is recorded in [`landed/game-ui/`](landed/), a file an entry: search it for a file or a name rather than read it whole. A session that lands work here takes its line out of “Left” and adds its entry there as a new file (`node scripts/docs-entries.mjs new landed game-ui "<its name>"`), in the same pull request.

## Left

The design’s order (§15), a pull request a piece, most wanted first:

- **`Esc` in one press wherever the pointer is held** (§4.3): on foot with the pointer held it takes three presses today.
- **The sheet’s kit** (§5): the parts and the one way through as pure, tested rules and one sheet, new files in a folder of their own, menu, under `src/runtime/hud/`, with `where` beside presence.
- **The menu on the kit** (§6.1 to §6.3), then the settings (§6.5), then each other tab (§6.4, §6.6).
- **The calm screen** (§7): the way out and the site’s switch, the one prompt, the line of news, the voice; what leaves.
- **Prompts and teaching in every place** (§9).
- **The map** (§8).
- **Talk, the gestures’ wheel and the tracker** (§10).
- **The ways in and between** (§11).
- **The worlds, one at a time** (§12): the one menu, then each world’s own instruments.
- **The two checks’ gates**: `--check` on the count and on the walk, holding §3.11 and §4, once the design’s budgets are measured.
- A new line is a file of its own, `left/game-ui/<slug>.md` (`node scripts/docs-entries.mjs new left game-ui "<what is left>"`), not a line added here: read the folder with this section.

## Checks

- `node scripts/game-ui-shots.mjs` (with `npx vite --port 5173`): every screen that is not a fight, in each state, shot with its plate and counted by the combat lane’s census; its evidence is `docs/superpowers/evidence/game-ui/README.md`.
- `node scripts/game-ui-walk.mjs`: the same screens used by keys alone, a controller alone and touch alone: what opens, what is reached, where focus is and whether it can be seen, what confirms and backs out, dead ends, what is kept, the cap a prompt wears.
- `node scripts/game-ui-frames.mjs`: the design’s frames, every screen as the design draws it over a plate, beside today’s; fails a frame over the clutter budget (§3.11).
- Every hand: keys, a controller and a supported tablet by touch at 1180 × 820 and 820 × 1180. Phones stay on the Classic site, and nothing in this lane opens a way in.
- The look is judged on the owner’s RTX 5090 at Ultra and Low, at 3,840 × 2,160 and 1,920 × 1,080 (the repository’s skill `desktop-jobs`); software GL here shows layout and behaviour, never a look or a frame time.

## The owner’s rules

- 2026-12-17, of this lane: “Okay spawn another session for general game ui and stuff too to make it like this and AAA and good UX and Ui the current UX ui sucks sitewide anyways”. And of every lane: “everything must be photorealistic and AAA style”.
- 2026-12-17, of the combat UI, which “like this” names: “a UX and UI that's highly performant and combat looks like a modern game not form 2000s and isn't cluttered”.
- 2026-12-13, of the whole site: “Audit the entire site for UX/UI weaknesses in terms of spacing and dialog boxes and style / art”.
- 2026-12-11, of the home stations’ landings: “Make sure text spacing and ui spacing and Ui UX is perfect as well and animations are flawless without lag”.
- 2026-12-07, of the HUD’s character: “make sure the things within the GUI like radar and stuff follow the theme, also make it better and more unique instead of a basic squared rectangle … put more thought to the designs.”
