# Hand-off: combat UI

Everything a player sees, hears and feels in a fight that is not the world itself: ship against ship on the universe map and in the galaxy, capital ships and their stations, a ship being hurt and lost, and sabers on foot. That is the HUD and its parts, the reticle, prompts, menus and pause, the camera in a fight, feedback (flashes, vignettes, rumble, sound cues), input (keys and mouse, a controller, a supported tablet by touch) and accessibility. The lane’s language and presence (`src/runtime/hud/presence.js`), its single-canvas fight instrument kit (`src/runtime/hud/fight/`), the hands’ table (`src/lib/input/`), the feel’s loss table (`src/lib/feel/`) and the live flight wiring (`src/runtime/hud/flight/fightDeck.js` and `fightDeck.css`, driving the plot, powers, hit ring, throttle arc and priority caution line across both maps) are built on `main`. No rule of any fight is this lane’s.

## The designs

- `docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md`: the design, one quiet instrument for every fight (the language, presence, the clutter budget, flight, being hit, capital ships, sabers, the camera, input, accessibility, the cost’s budget, the order of work).
- `docs/superpowers/specs/2026-12-17-combat-ux-and-ui-first-amendment-design.md`: what the design’s frames changed in it (rule 5’s shadow on words, a casing on marks, a skin’s text face, the flanks by the view’s height, a meter’s weight, the way out as a pause mark), with the frames’ rounds of judgement.
- `docs/superpowers/specs/2026-12-17-combat-ux-and-ui-second-amendment-design.md`: what round three changed (the battery’s ring in ink until it closes, Fire’s glyph a bolt, a place for each verb in every touch layout, the stick in the lower left with the plot above it, a station’s view by touch, the plot’s wings swept no more than 15°, a cap from the hands’ table).
- `docs/superpowers/specs/2026-12-15-lock-on-and-flight-sight-design.md`: the flight sight, whose language the design makes the whole interface’s; built in `src/runtime/hud/flight/` (`flight.css`, `FlightHud.jsx`).
- `docs/superpowers/specs/2026-11-18-quiet-hud-design.md`: the quiet HUD, whose coming and going the design finishes.
- `docs/decisions/2026-12-07-the-universe-wears-a-character.md`: the skins, which keep their accent, their sight’s cut and their radar’s face in a fight (design §3.7).
- `docs/research/2026-12-15-space-combat-genre.md`: the genre note, whose limit (principles only, nothing copied) the design keeps.

## Landed

What has landed here is recorded in [`landed/combat-ui/`](landed/), a file an entry: search it for a file or a name rather than read it whole. A session that lands work here takes its line out of “Left” and adds its entry there as a new file (`node scripts/docs-entries.mjs new landed combat-ui "<its name>"`), in the same pull request.

## Left

The design’s order (§13), a pull request a piece, most wanted first:

- **The language’s tokens and presence.** `src/runtime/hud/fight/` and `src/runtime/hud/presence.js` (`STATES`, `SHOWS`, `AWAY`) are landed; the two benches’ live budgets remain owed (`scripts/combat-ui-shots.mjs --check`, `scripts/combat-ui-cost.mjs --check`).
- **Flight on both maps.** Live flight wiring (`src/runtime/hud/flight/fightDeck.js`, `fightDeck.css`) now connects `src/runtime/hud/fight/` to `FlightHud.jsx` and `flightHud.js` on both maps; remaining are feeding `frame.seat` from cockpit views, GPU screenshots on the RTX 5090, and aligning touch buttons onto the `touchArc.js` ring geometry.
- **What is felt.** One table in a new folder, `feel`, under `src/lib/` (pure and tested, with a proof for its caps) from an event’s kind and weight to the shake, the kick, the pause, the rumble and the film’s answer; the red wash of a hit goes, and both scenes’ hand-set shakes become calls on the table (§5, §8).
- **A battle’s lines and the tablet’s grid.** One caption, top centre, for the galaxy’s war and a capital engagement; at most eight controls under the right thumb (§4.11, §4.12).
- **The Destroyer’s stations**, after each of the capital lane’s three splits: the helm’s arc and telegraph, the heavy attacks as the powers’ row, a battery’s seat in the sight’s family, the bay’s three rings in the world (§6).
- **Sabers**, as #3282 and #3285 land: the lock, the opponent’s guard line, your three lines and the stance, the tells, the camera and the hands (§7).
- **From the seat.** The cockpit’s own screens carry the plot and the powers (§4.9).
- **Input and accessibility.** One table of actions a fight read by the prompts, the guide and the settings, with remapping; one page of the menu for sight, hearing and hands (§9, §10).
- **The menu over a fight.**
- A new line is a file of its own, `left/combat-ui/<slug>.md` (`node scripts/docs-entries.mjs new left combat-ui "<what is left>"`), not a line added here: read the folder with this section.

## Checks

- `node scripts/combat-ui-frames.mjs` (with `npx vite --port 5173`): the design’s frames, every fight’s screen as the design draws it over a plate, through the preview page `scripts/preview/combat-ui/` (`frames.mjs`, tested, is the table of what each frame shows and the clutter count); each fight’s pair beside today’s; fails a frame over the clutter budget. `--plates flight,tour,bright` shoots the plates from the site with the HUD hidden (software GL here; on the owner’s RTX 5090 with `LEVEL=ultra`). The bay’s three rings are owed a plate of a fighter coming home.
- `node scripts/combat-ui-shots.mjs --check` (owed by #3305): shoots every fight’s screen and counts what is on it, failing a `fight` frame over the clutter budget (design §3.3).
- `node scripts/combat-ui-cost.mjs --check` (owed by #3306): measures what the HUD costs a frame in a steady fight, failing over the budget (design §11).
- Every hand: keys, a controller and a supported tablet by touch at 1180 × 820 and 820 × 1180. Phones stay on the Classic site, and nothing in this lane opens a way in.
- The look is judged on the owner’s RTX 5090 at Ultra and Low, at 3,840 × 2,160 and 1,920 × 1,080 (the repository’s skill `desktop-jobs`); software GL here shows layout and behaviour, never a look or a frame time.

## The owner’s rules

- 2026-12-17, of the lanes that build the fights: “Whoever is working on destruction and fighting and whatever make sure they have a cloud session in depth with fable to make a UX and UI that's highly performant and combat looks like a modern game not form 2000s and isn't cluttered.” And of every lane: “everything must be photorealistic and AAA style”.
- 2026-12-15, of the lock-on: “I really dont like the lock on gui and visuals and stuff improve all aspects of it”, “not like a 50 year old game”.
- 2026-12-07, of the HUD’s character: “make sure the things within the GUI like radar and stuff follow the theme, also make it better and more unique instead of a basic squared rectangle … put more thought to the designs.”
- 2026-11-18, recorded by the quiet HUD’s design: a HUD that is clean and minimal, with things that go away and come back, the same on both maps.
