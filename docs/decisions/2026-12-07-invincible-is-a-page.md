# Invincible is a page, not a 3D city

## Context

`/invincible` was a 3D city to fly about as Mark (three parts of design, from 2026-10-05 on), with Think, Mark! (a four-chapter fight game) and a turntable of the cast on the same page: about 29,000 lines under `src/components/invincible/`, 17 MB downloaded, and a lane of its own still open (`docs/superpowers/HANDOFF-invincible-world.md`, tasks 2 and 11 to 14 of part 3). On 2026-12-07 the owner judged it plainly: it looked like a 2D game, and they wanted it scrapped and the world made “more like a webpage”, Invincible themed and as wild as a page can be, a game to come later if one is wanted. Then three more words the same day: reflect the comics, the source material; not basic, with the characters on it, and fun; and keep the models from Meshy.

## Decision

The city, Think, Mark!, the cast viewer, their scripts, their designs and their plan are deleted, and `/invincible` is a comic-book page (`src/components/invincible/`, `src/pages/Invincible.jsx`): a title that takes a punch until it breaks, the set-up in five panels, the files on ten of the comic’s people with a fight between any two, the run from #1 to #144 trade by trade, a quiz on it, and the first season’s cards. The people on it are the site’s own Meshy models, photographed once in three poses each (`scripts/inv-figures.mjs`) so the page shows them without three.js: no 3D on the page and nothing downloaded but its chunks, the Bebas lettering and about 500 kB of figures. The facts are the comic’s, checked against its sources; every line about them is the site’s own.

## Consequences

- The route stays a world in the universe’s sense: on the map, gated on a phone like every other (`docs/decisions/2026-12-05-phones-stay-on-the-classic-site.md`), and its `WORLD_MB` falls from 17 to 1.
- Twenty achievements earned in the city go (`thinkmark`, `regent`, `soundbarrier`, `karman`, `moonwalk`, `redplanet` and fourteen more); a visitor’s saved ones are dropped on read, as any unknown id is (`Achievements.jsx`). The page brings three, `cracked`, `matchup` and `fullrun`, and the hangar’s universe key takes them in the old ones’ place.
- The city’s seven cars (Sketchfab’s) go with their credits and their script: a credited model must have a page that uses it (`src/data/modelCredits.test.js`), and only the city drove them. The Meshy cast and props under `public/models/invincible/` stay, by the owner’s word, with their script (`scripts/meshy-invincible.mjs`): ten of them are the page’s figures, Mark stands on the universe’s landing, and all are there for a game, should one come. Being the site’s own, they are credited in their folder’s `credits.json` and in a line at the page’s foot.
- The city’s voice lines go, but for Mark’s two on the universe’s landing (“Think, Mark!” and “I’d still have you, Dad.”), which keep their recordings and his voice’s source (`scripts/voices/sources/misc.json`).
- The HQ stage (`avengers/hq/`) loses its second user; HQFrame stays, for HQGame.
- Pull request #1605 (the suburb’s landmarks for the city) has nothing left to land on.
- The lane’s hand-off is rewritten for the page; the city’s history is its record, `docs/superpowers/landed/invincible-world.md`, and the hand-off’s history before this day.

## Revisit when

The owner asks for an Invincible game again: it is a new design from nothing, on the runtime and the house HUD, not the city brought back.
