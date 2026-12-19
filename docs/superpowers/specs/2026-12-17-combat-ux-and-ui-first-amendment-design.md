# Combat UX and UI: what the first frames changed

2026-12-17. An amendment to [the combat UX and UI design](2026-12-17-combat-ux-and-ui-design.md) of the same day, which landed as written before its frames were drawn. The frames (`scripts/combat-ui-frames.mjs`, through `scripts/preview/combat-ui/`) drew every fight’s screen as that design asks, over real frames of each fight, and were judged in two rounds on the coordination issue (#3001: 7798939909 and 7799377891). Where this page and the design differ, this page is the design. Everything the design says that is not named here stands.

The owner’s words are the design’s: a UX and UI “that's highly performant and combat looks like a modern game not form 2000s and isn't cluttered”.

## What was wrong, once drawn

- **A word with only a keel is lost on a bright picture.** At the Star Destroyer’s helm the control being taught lay over lit keys and half of it could not be read.
- **A mark with a keel on one side is lost too.** Over a bright planet the pick’s corners, and in a lit room every mark of a duel, were thin light lines on light ground, and the room’s own highlights looked like them.
- **A meter drawn as thin as a mark is not caught by a glance**, and health is the one thing a glance must catch.
- **The first frames gave each ship a new accent.** Each skin has its own on `main`, and they are the owner’s.
- **Dashes on a stroke 26 units long read as two dots.** The colour carried a hurt system’s state and the shape did not.
- **Flanks placed by the view’s width** drift away from the ship on a wide screen, and from the seat they lie over the cockpit’s own dash.

## The changes, by the design’s section

**§3.3 The clutter budget.** The way out in a fight is a pause mark of two strokes, 16 u tall, ink at 0.5, top right, with a hit area of 44 px; it is not a key cap, so the one cap a screen may show is free for what is being taught. The voice line comes and goes and is counted neither as a corner nor as words. A power’s cap on its first uses (§4.4) is beside the budget’s one.

**§3.4 Line, casing and words.**
- A mark’s dark edge is a **casing**: an under-stroke of the keel’s dark (0.7) one unit wider than the line on each side, round-ended, so the mark holds on a sunlit planet, a lit room and the black alike. In the scene’s layer it is the line’s own edge, in the same draw.
- A word over the picture takes the shadow UI rule 5 itself allows, the one the nav map gives its names: `text-shadow: 0 0 6px rgb(3 4 10 / 0.9), 0 1px 2px rgb(3 4 10 / 0.9)`. It is a text shadow, never a `filter`. A name is set at full ink and a figure at 0.86; no word in a fight is fainter.
- A key cap is the house cap, filled: a cap is glass by nature.
- **A meter is heavier than a mark.** A meter’s stroke is from 2 u to 4 u by how much hangs on it, on a track of ink at 0.25, with the casing.

**§3.5 Type, and §3.7 the character.** A skin in a fight is four things, each its own on `main` (`src/components/universe/skins.css`): its accent (`--skin-accent`), its text face (`--skin-face`, never its title or number face), the cut of its sight and its radar’s face. With no skin the accent is `--hot` and the face the house sans. So one family is on screen at a time, the skin’s. Where a skin’s accent sits near the warning’s red or amber or the friend’s green (the Star Destroyer’s red, the Falcon’s amber, the cruiser’s green), shape carries the difference, as the sight’s marks already do. Its frames stay on the calm panels and the menu. This is O1, wider than it was put.

**§3.1 and §4.9 The flanks.** The two instruments stand at the middle of the view ± 0.53 of its height, 86% down: the same place at 16:9, and by the ship on a wider screen. From the seat, until the cockpit’s own screens are fed, they ride at 66% down, on the side glass and clear of the dash, with the hull and its shields only: the cockpit’s own scope is the radar.

**§4.1 The sight.** The pick’s range is the map’s own figure with no unit: on the map a size is true and a distance is compressed, so a unit would not be.

**§4.3 The plot.** The disc is 44 u in radius, the shields’ ring 20 u, the hull 26 u across, each ship’s hull the site’s own plan of five strokes. A system’s state is told by its stroke: whole and in ink when sound; **half its length, in amber,** under 0.6; a cross in red at its place under 0.25; nothing when the part is lost.

**§4.4 The powers.** A refused press nudges the glyph three units once and its ring shows its share in amber; the why is said in the caution line, where the eye is, and not under the glyph.

**§4.6 On your tail.** The mark stands 12 u under the lowest point of your ship on the screen, never on the hull.

**§4.11 A battle’s lines.** The objective’s mark in the world, the pick’s corners at a part’s size, is drawn in the accent.

**§5 You are lost.** The one prompt to fly again stands at the foot’s middle, 86% down, clear of the wreck. Who did it is marked and named in the warning’s colour.

**§7 Sabers.** At the opponent you face: the lock’s corners 18 u across and 2 u thick; its guard a line 64 u wide and 3 u thick that shortens toward its middle; under it, its health at 1.5 u. A strike that cannot be blocked replaces the lock’s corners with the warning’s diamond, 24 u across, for the length of its tell. At you: health 4 u thick and 120 u long, the Force 3 u and ticked at a push’s cost, the guard and stamina 2 u.

## What is tested, and how it is checked

The frames’ script holds each frame to the clutter budget and lists every word whose plate is bright under it (the brightest tenth of the pixels under its box above half), so each is looked at. The sheet test of the design’s §15 holds the casing, the words’ shadow and the two faces of a figure. The frames are made again over plates from the owner’s RTX 5090 when its run has gone, and judged there.

## Not in this amendment

The tablet’s grid of controls, the battery’s seat and the bay’s three rings were not yet judged when this was written; what they change comes in a page of its own.
