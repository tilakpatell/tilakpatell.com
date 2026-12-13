# Corners are the place’s character, and a thing floats where its kind does

## Context

The owner, 2026-12-07: “For all the GUIs in the game and the menus (for the universe, galaxies, games etc) figure out cohesively for the themes whether it should be round corners or edges … make it cohesive and make it so we have proper placement for dialog boxes.” A first answer let the visitor’s colour decide (AWS is pill buttons, RTX square), and the owner, seeing it: “the circles look so bad, like for Star Wars and some themes. Rick and Morty makes sense. But the others also cohesiveness throughout the site based on character.” And: look at the UI’s spacing, how it fits, and whether the images are aligned.

A count on the day (`border-radius` in `src/**/*.css`): the universe map 206 corners, 73 hard-coded and 62 pills; the galaxy 147, one token among them; the worlds’ HUD kit 43, none reading anything (`--hud-radius: 8px` everywhere, the Esc menu 12 px, the prompt a pill). Each colour has four corner tokens (`--r-card`, `--r-panel`, `--r-btn`, `--r-chip`), but a game’s look is its own story, not the visitor’s colour: under AWS the Star Wars galaxy wore pills, and Cybertron’s chamfered page sat over a 12 px HUD.

Where things float had drifted the same way: full-page places inside worlds at bare depths 58, 70 and 80; a dozen centred cards with no height to them, which run under the top row and the guide’s ? on a short window; the map’s covers without the side safe areas; the world gate’s card dropped in the middle of the page’s foot.

## Decision

**Corners by character.** A game’s address names its look (`src/theme/themes.js`’s `ROUTE_CORNERS`, on `<html>` as `data-corners`), and the look sets the four corner tokens over the colour’s (`src/index.css`, `:root[data-corners]`):

| look | card, panel, button, tag | where |
| --- | --- | --- |
| round | 22, 16, pill, pill | C-137: a cartoon’s, the only pills |
| soft | 16, 12, 10, 6 | Middle-earth (a hobbit-hole’s), Earth (postcards) |
| tight | 6, 4, 4, 2 | the universe map and the planet flight (a ship’s instruments), Hogwarts, Albuquerque, Avengers HQ, Scranton, the Caribbean |
| hairline | 2 | the Star Wars galaxy, the Death Star, Battlefront, Mordor |
| square | 0 | Cybertron (forged), Invincible (a comic’s panels), Dot Matrix and its games (the hardware’s) |

The classic pages keep their colour’s corners. In a game the nav’s bar and links take the look too.

**Roles.** Every corner is one of five roles, so a look reaches all of it: `--r-card` a surface alone (a dialog, a sheet, the Esc menu’s panel); `--r-panel` a block (a notice, a toast, a hint, a popover, a HUD chip); `--r-row` a row in it (two thirds of the panel’s); `--r-btn` a control (a button, a prompt, the Menu chip, a track); `--r-chip` a tag (a key cap `min(4–6px, --r-chip)`). A world’s HUD reads them through the kit: `--hud-radius` is `--r-panel` and `--hud-pill` `--r-btn` (on `:root`, `runtime/hud/hud.css`), every kit part derived from them. A button drawn as a card (a ship to pick, a tour, a way on) takes a block’s corner.

Three exceptions, each written where it is made:

1. **Round by nature**: a dot, an avatar, a swatch, a stick and its thumb, a touch button, a disc map or radar, a reticle’s ring, a planet.
2. **A ship’s dress**: flying, the Esc menu is the ship’s (`universe/menu/dresses.css`), its buttons and tags the dress’s (`--pause-btn-radius`, `--pause-tag-radius`): the cruiser’s pills are Rick and Morty’s.
3. **The tributes**: Dot Matrix’s Game Boy and the block game set the kit’s corners to 0; the N64 and its castle game keep their own; Dickansh’s picture hall keeps the round HUD it set for itself.

**Placement.** A floating thing is one of four kinds, and its kind says where it goes:

- **A cover** takes the whole screen (the nav map, the holomap, the cockpit, a world’s place): fixed, inset 0, padded by all four safe areas, at a named depth (`--z-cover` on the map, `--z-place` in a world).
- **A dialog** is centred in the room the HUD leaves, never taller than that room (`--hud-under`, `--guide-clear`; its body scrolls), clear of an open panel.
- **A sheet** sits on the right under the top row, down to the guide’s corner.
- **A notice** takes a corner, never the middle: the world gate’s card opens where its pill folds, beside the ?.

Heights are `dvh` or `svh`, never `vh`.

## Consequences

Under any colour, the galaxy is square-edged, the map’s HUD and Esc menu tight, Cybertron and Invincible square, C-137 round. The worlds’ own sheets moved to the roles with this change, but Rick and Morty’s (round already), the music room’s and the tributes’; what is left is in `superpowers/HANDOFF-worlds.md`. `src/styles/corners.test.js` holds the kit’s, the map’s and the galaxy’s sheets to the roles (no pill, no bare number over 3 px) and lets no world set the kit’s corners but the tributes and Dickansh’s hall; `src/theme/themes.test.js` holds `ROUTE_CORNERS` to round only for C-137. The quiet flight strip’s corners are set from `runtime/hud/cluster.css` until pull request #1753, which holds `flight/quiet.css`, lands; then they move there.

## Revisit when

The owner names a place whose look should change, or a new world lands (it takes a look in `ROUTE_CORNERS` as it does a colour in `ROUTE_THEMES`).
