# The way through today’s menu

**The way through today’s menu** (2026-12-17, `claude/game-ui-way-through`; [the map’s entry](../../../architecture/game-ui.md#the-way-through-the-esc-menu)). The Esc menu (`src/runtime/hud/PauseMenu.jsx`) has one way through, by every hand, and is drawn as it was. The rules are pure and tested, beside the files that use them:
- `src/runtime/look.js`: `lostUnasked`, and the tracker a document keeps (`onLost`, `letGo`, `heldBack`, `regain`).
- `src/runtime/hud/pause.js`: `menuKey` with its `level` and `onPages`, `levelOf`, `escHeld`, `tabRing` and `createFocusMemory`.

Measured by `scripts/game-ui-walk.mjs` (#3368) at 1920 × 1080 in software GL. The walk’s `Esc` spy (`surfaces/esc-lock.mjs`) now stands in for the browser’s own press under pointer lock: it ends the lock from the page, so `pointerlockchange` fires with no keydown.
- **On foot on a galaxy world (Dagobah), the pointer held:** 2 presses of `Esc` to an open menu before, 1 after. The menu opens about 0.9 s after the loss in software GL.
- **Shutting it:** a click on “Back to flying” gives the pointer back. `Esc` does not, because a browser refuses the ask after `Esc` (no user activation in HTML), so the place’s own “click to look” line shows. Enter on the button is a click, so it asks as a click does.
- **Flying in the galaxy:** `Esc` opens the menu in 1 press, whether the ship is flying herself or not. It no longer stops her; the sticks and the flying keys still do (`galaxy/scene.js`’s `takeover`).
- **The menu on the universe map (`esc-map`), by keys:** 70 ok / 13 findings before (#3001, 7801217456), 71 / 8 after. These no longer show as findings:
  - → on the Ship tab’s page strip now turns the page (Crew to Arms).
  - `Esc` on Ship › Crew goes back to Overview.
  - `Esc` with a Help question open shuts the question, not the menu.
  - Tab from the last control goes round to the open tab: Cargo’s, Online’s and Site’s reading order are now clean. Settings and Help keep other steps out of order, but not that one.
- **The remaining “kept” row is the walk’s own:** it shuts the menu by `Esc` from Crew, which now goes back to Overview first. The focus is kept on Overview, where it was left.
- **By an Xbox pad:** 24 ok / 8 findings, as before.
- **By touch, nothing changed** (the base commit walked the same day): 18 ok / 14 at 1180 × 820 and 19 / 13 at 820 × 1180, before and after. “A tap on Crew left the page at Overview” is there on the base too.

What is left, outside this piece:
- The other places that hold the pointer by hand. The Cybertron game now opens its menu on the browser’s `Esc` (`GameWorld.jsx`, `onLost`). The others are listed in the hand-over on #3001.
- The design `docs/superpowers/specs/2026-12-17-game-ux-and-ui-design.md` was not on `claude/game-ui-frames` when this was built. The brief’s six behaviours were followed.
