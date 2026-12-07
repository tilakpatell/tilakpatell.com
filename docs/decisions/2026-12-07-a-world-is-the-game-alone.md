# A world is the game alone, with the view switch in the corner

## Context

The universe map had put the site’s bar away (its Esc Menu chip and the view switch, “Universe · Classic site”, in a row in the top left), but every other world still drew the whole bar over its stage: Middle-earth, Avengers HQ, Scranton and the rest showed the name, the page links, search, the colours and the Résumé above the game, and each stage started under the bar’s 76 px. The owner: “The universe no longer shows the entire top bar / nav bar so remove it for the other worlds like LOTR where they show it. Just make it fully the game with the switch mechanic. Do this for all worlds.” Every world already had a menu behind Esc whose Site tab holds the pages, the Résumé, the classic site and search ([the menu in every world](../superpowers/specs/2026-12-06-menu-in-every-world-design.md)).

## Decision

On a bigger screen, a world’s page (every address a phone is kept from but the map: `components/handheld/rules.js`’s `worldPage`) has no bar. The shell marks `html[data-world]`, `Nav.jsx` draws the view switch alone in the top left on the HUD’s glass (the map’s face of it), and the room under the bar (`--nav-h`) goes to the world while it draws, so its stage is the whole screen. Where a world has its own Esc chip in that corner (the galaxy, a galaxy world’s ground, the Rick and Morty planets, Dickansh’s museum) the switch sits beside the chip, as on the map. A phone keeps the bar, over the card that says the world needs a bigger screen.

## Consequences

A world’s title starts under the switch (`--world-row`): the HUD kit’s brand and the towns’ are moved for every world that wears them, and a world with a top of its own moves its own (the music room, C-137, Earth, the Middle-earth chapters’ bar, which starts where the switch ends, `--world-switch-r`, and over a town in 3D floats on the stage in the switch’s line, so the chapter’s town is the screen too). A world’s page of cards (the 3D held, or kept light) keeps the switch’s room at its top, so nothing reads under it. The pages, search, the colours and the Résumé are a press further away in a world: the menu’s Site tab and ⌘K have them. A new world that draws its own title in the top left moves it under the switch itself.

## Revisit when

The owner wants something more of the bar back in the worlds, or a world needs the top-left corner for its game.
