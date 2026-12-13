# The universe’s HUD wears a character: the ship’s, or the world’s you’re near

## Context

The owner, 2026-12-07, after [corners by character](2026-12-07-corners-by-character.md): “Can you expand this to the GUI system in the universe as well and make that thematic and also simplified further and with better animations and spacing.” Asked what decides the theme: “the ship you fly BUT if we enter a specific region it shifts (glitches like matrix) and shifts it to be like the theme of the world/region it’s near (for custom worlds) this is for gui and menus and stuff.” Then, seeing the first pass: “make sure the things within the GUI like radar and stuff follow the theme, also make it better and more unique instead of a basic squared rectangle … put more thought to the designs. Also the GUI in general and also the Charting the universe page.”

Before this, only the Esc menu had a look of its own, and only the four ships’ (`menu/dresses.css`). The rest of the universe’s HUD was one blue glass everywhere: the chip, the view switch, the cluster and its radar, the hold, the comms, the prompts, the labels, the nav map and the loading page. A world’s colours, type and shapes stopped at its door.

## Decision

**Which skin.** The HUD wears the ship you fly (its dress: the cruiser, the X-wing, the Falcon, the RV; the house look with no ship), until the ship comes within `regions.js`’s `LINK` of a hand-made world’s reach. Then it wears that world’s skin, the nearest world’s, until the ship is a quarter further out again; it moves to another world only once that one is clearly nearer. At your own crew’s world your ship’s dress stays. Another crew’s world wears that crew’s ship. The Curve’s pocket is Rick and Morty’s all through. With no ship, the place the camera is at decides. `universe/hudSkin.js` is the rule, pure and tested in Node. `useHudSkin.js` asks it twice a second.

**The shift.** `HudShift.jsx` puts the skin on `<html>` as `data-hud-skin`, along with its corners as `data-hud-corners` (over the map’s look, `src/index.css`). As the skin changes, the HUD glitches for 640 ms and a column of code rains over it. The glitch is slices of each part cut by `clip-path`, their colours split by `filter`, held in steps. The new skin is there as it clears. Nothing moves its box, so nothing under a finger shifts. With reduced motion, the parts dim for a moment and the colours ease over, with no glitch and no rain. A skin’s faces load the first time it’s worn (`theme/themeFonts.js`, shared with `ThemeProvider.jsx`).

**What a skin is.** Ten world skins: the shire, Hogwarts, Stark, Invincible, Cybertron, the office, Tortuga, Earth, the stage and the arcade. The four ships’ dresses are skins too. Each skin has three parts:

- **A palette and type** (`universe/skins.css`, `--skin-*`), mapped onto the kit’s `--hud-*`, the cluster’s and the Esc menu’s `--pause-*` tokens.
- **A shape language** (`universe/frames.css`, `--fr-*`): a frame that every panel takes in one shared rule, built from its background, clip, mask, border image and shadow. Some examples: the X-wing’s targeting brackets, the Falcon’s cut and riveted plates, the shire’s gilt double rule, Hogwarts’ notched plaque, Stark’s two cut corners, the comic’s inked panel with its hard shadow, Cybertron’s chamfers, the office memo’s folded corner, Tortuga’s rope, the stamp’s perforations, the stage’s gold dots and the handheld’s stepped pixels. Under a world’s skin, the mark under the menu’s open tab is in the same stuff.
- **A face for the radar.** `runtime/hud/flight/radarDraw.js` draws one of thirteen faces: rings, a reticle, a compass, a hexagon, a grid, a spiral, a globe, petals, a clock, an astrolabe, a reactor, a molecule or a comic’s. It reads them from `--radar-*` tokens on `<html>` and reads them again when `<html>`’s attributes change. A contact keeps its colour in every face: red is a hostile wherever you fly.

**Where it reaches.** It reaches the whole universe HUD:

- The chip and the view switch.
- The cluster, its radar and the shields’ bar.
- The hold, the comms and the prompts.
- The places’ labels.
- The Esc menu: a world’s skin dresses it (`.fm-skinned`), and a ship’s dress still draws its own.
- The nav map: in the menu its side panel and bar take the frame, and with no ship its chrome takes the skin’s glass and accent for navigation’s blue. The chart keeps space’s dark and its places’ colours.
- The loading page, “Charting the universe”: a card in the skin’s frame over a chart’s rings.

**Simpler, and moving better.** A world’s menu tabs are words over the panel, not folders, with the skin’s mark drawn out under the open one. A choice made in Settings and a page picked are tinted in the accent, not filled with it. The menu’s panel rises in with its tabs after it, one by one. A new tab’s body fades up in place. A button gives a little as it’s pressed. This motion is in the kit (`runtime/hud/pause.css`, `PauseMenu.jsx`), so every world’s menu has it. It runs only without reduced motion.

## Consequences

- The universe tells you where you are before a word does, and flying into a world’s region is an event.
- Every skin is tokens, so a new world’s skin is one block in each sheet: a palette in `skins.css`, and a frame and radar face in `frames.css`. The tests in `hudSkin.test.js` check that each skin it names has both.
- The frames are drawn with `clip-path` and `mask`, so a part’s outer shadow is clipped wherever a skin cuts its corners. Those skins draw their edge inside instead.
- The arcade’s pixel face is too wide for a list of places and their distances. Only its title and tabs use it. Its numbers and headings are in its mono.
- A ship’s dress keeps its own Esc menu (`menu/dresses.css`). In the HUD over the 3D, it takes its frame like any other skin.

## Revisit when

- The owner wants a skin for a world that isn’t hand-made (a galaxy system, a generated planet), or a region’s skin to beat your own crew’s at home.
- The glitch costs a frame on a supported tablet.
- A world’s own HUD is wanted to wear its universe skin as you land.
