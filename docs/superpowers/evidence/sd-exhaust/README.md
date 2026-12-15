# The Star Destroyer's engines: the pictures

[`sheet.jpg`](sheet.jpg), one sheet, grouped top to bottom (never side by side):

1. **The reference**: the traits matched, written from the films, since no frame of them can be kept here.
2. **Old**: `main` at `c63dbc42`.
3. **New**: `claude/sd-exhaust`.

Each group shows the stern from behind at cruise (close) and at boost (far, as the chase camera falls back), at High and at Low. The universe map, flown in the Star Destroyer, headless Chromium on software GL, 1280 × 720, one dev server, the four exhaust files checked out from `main` for the old pictures:

```
PORT=5188 node scripts/boost-shots.mjs destroyer <out> high|low
```

**What shows.**
- On main the glow discs spill wide over the stern, and a flame and a wake run out behind.
- On the branch each bell's glow stays in its mouth, nothing runs behind the ship, and the stern takes the nozzles' light (the measured light on the plates is in [the entry](../../landed/universe-flight/2026-12-15-the-star-destroyers-engines-glow-in-their-bells-and-light-its-stern.md)).

**What doesn't hold up yet.**
- On software GL the bells' discs still bloom to white at their middles, most on Low, so the blue rim reads less than it should.
- The hull draws near white on High on main as well (its material, the ship-materials lane's).
- Missing views: the side, the quarter, from below, and in air.
