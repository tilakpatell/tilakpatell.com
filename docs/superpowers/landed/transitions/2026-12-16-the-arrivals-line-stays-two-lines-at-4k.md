# The arrival's line stays two lines at 4K

**The arrival's line stays two lines at 4K** (2026-12-16, `claude/transitions-note-4k`). From the owner's GPU run (main 76efe0a052, 3840 × 2160): “My pages orbit Earth in the home system…” wrapped one letter to a line in a tall column down the middle of the frame, through the ship, as the Universe opened, for all five ships.

- The note's room (`universe/hud.css`, `.universe-prompt[data-note]`) was a percentage of its own box less the gauges' edges. The prompt is zoomed with the HUD (`runtime/hud/flight/flight.css`'s `--hud-zoom`, 2 at 2160p), so at 3840 wide the room came to 51 px. It is now the screen's width in page pixels, less the gauges at the HUD's scale, divided back by the zoom.
- `scripts/hud-note-check.mjs` lays the site's own stylesheets on a bare page and measures the arrival's line at seven sizes. On main: 3840 × 2160 and 5120 × 2880 fail (51 px, 14 lines). On the branch every size passes: 406 px at 1080p and below (unchanged), 542 at 1440p, 814 at 2160p and 5K, two lines each. `hudNote.test.js` holds the rule.
