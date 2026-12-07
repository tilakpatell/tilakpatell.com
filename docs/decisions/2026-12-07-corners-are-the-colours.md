# Corners are the colour’s, and a thing floats where its kind does

## Context

The owner, 2026-12-07: “For all the GUIs in the game and the menus (for the universe, galaxies, games etc) figure out cohesively for the themes whether it should be round corners or edges … make it cohesive and make it so we have proper placement for dialog boxes.”

Each colour already says how round it is, in four tokens (`src/index.css`, `styles/extras.css`, `styles/caribbean-themes.css`, `styles/middleearth-themes.css`): `--r-card`, `--r-panel`, `--r-btn`, `--r-chip`. AWS is soft with pill buttons (16, 12, 999, 6), RTX engineered square (4, 2, 2, 2), the arcade and the Transformers sharp (0), the Shire soft as a hobbit-hole, Mordor forged square. The classic pages read them; very little else did. A count on the day (`border-radius` in `src/**/*.css`): the universe map 206 corners, 73 hard-coded and 62 pills; the galaxy 147, one token among them; the worlds’ HUD kit 43, none reading the colour (`--hud-radius: 8px` whatever the colour, the Esc menu 12 px, the prompt a pill). Seen in a browser under RTX: the view switch and the place tags square, the Esc Menu chip beside them a pill, the prompts pills, and the whole Esc menu the same as under AWS. Cybertron’s page is chamfered square (its colour, Optimus) and its HUD 12 px round; C-137’s is round (Portal, 16 and pills) and its HUD 8 px.

Where things float had drifted the same way: full-page places inside worlds at depths 58, 70 and 80 written bare; a dozen centred cards with no height to them, which run under the top row and the guide’s ? on a short window; the map’s covers without the side safe areas; the world gate’s card dropped in the middle of the page’s foot.

## Decision

**Corners.** Every corner the site draws is one of five roles, and the colour in force sets each:

| role | token | what |
| --- | --- | --- |
| a surface alone | `--r-card` | a dialog, a sheet, a card, the Esc menu’s panel, a panel over the map |
| a block | `--r-panel` | a notice, a toast, a hint on glass, a popover, a HUD chip or line, a well |
| a row inside one | `--r-row` (two thirds of `--r-panel`) | a list’s row, a menu’s item, a field |
| a control | `--r-btn` | a button, a prompt, the Menu chip, a segmented track |
| a tag | `--r-chip` | a label, a badge, a place’s name; a key cap is `min(4–6px, --r-chip)` |

A world’s HUD reads the same through the kit: `--hud-radius` is the colour’s `--r-panel` and `--hud-pill` its `--r-btn` (on `:root`, `runtime/hud/hud.css`), and every kit part derives from them (a sheet four thirds, a row two thirds), so a square colour squares every part and a round one rounds them. A world with a colour of its own (Cybertron, C-137, the Shire, Albuquerque, Earth …) gets its colour’s corners on its HUD as on its page; one without wears the visitor’s.

Three exceptions, each written where it is made:

1. **Round by nature**: a dot, a stick and its thumb, a touch button, a disc map, a reticle’s ring, an avatar stay circles in every colour.
2. **A ship’s dress**: flying, the Esc menu is the ship’s (the Falcon’s plates, the X-wing’s readout, the cruiser’s garage, the RV’s lab: `universe/menu/dresses.css`), and its chip, its buttons and its tags take the dress’s corners (`--pause-btn-radius`, `--pause-tag-radius`). With no ship the menu is the colour’s.
3. **The tributes to hardware** (Dot Matrix’s Game Boy, the block game) draw square as their hardware did, as the house style already lets them; they set the kit’s two corners to 0. Dickansh’s picture hall keeps the round HUD it set for itself, as the rest of Dickansh’s pages keep their own look.

**Placement.** A floating thing is one of four kinds, and its kind says where it goes:

- **A cover** takes the whole screen (the nav map, the holomap, the cockpit, a world’s place): fixed, inset 0, padded by all four safe areas, at a named depth (`--z-cover` on the map, `--z-place` in a world).
- **A dialog** asks for the whole of the visitor’s attention: centred in the room the HUD leaves, under the top row and clear of the guide’s corner (`--hud-under`, `--guide-clear`), never taller than that room (its body scrolls), and clear of an open panel (`--panel-w`).
- **A sheet** is worked beside the game (a list of things to do, a passport): on the right under the top row, down to the guide’s corner, as the kit’s list is.
- **A notice** asks for nothing (a toast, the tour’s offer, the world gate): a corner, never the middle of the page; the world gate’s card opens in the corner its pill folds into, beside the guide’s ?.

Heights are `dvh` or `svh`, never `vh`, so a tablet’s browser bars never cut a card’s foot.

## Consequences

One colour now reads the same on the classic pages, the map, the galaxy, the Esc menu and a world’s HUD: a pick in the colours panel squares or rounds all of it. The kit’s skins lose their own radius where a world has a colour (Cybertron, Earth, Albuquerque, Avengers, the Shire’s towns, the galaxy’s ground), and a world without one (Hogwarts, Invincible) follows the visitor’s colour instead of a number of its own. Under AWS the Esc menu’s buttons become pills and its panel 16 px, as the pages’ are; under RTX all of it is 2 to 4 px. A world’s own sheet still draws some of its corners in numbers of its own (`superpowers/HANDOFF-worlds.md` lists them); each moves to the kit’s tokens as that world is next worked on. `src/styles/corners.test.js` holds the kit’s, the map’s and the galaxy’s shared sheets to the roles (no pill and no bare radius over 3 px in them, each exception noted where it is made) and lets no world set the kit’s corners but the two tributes and Dickansh’s hall.

## Revisit when

The owner names a world whose corners should be its own whatever the colour, or a colour is added whose four corners don’t keep a card about four thirds of its panel.
