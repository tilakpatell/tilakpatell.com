# The sky names what the nose is on, in one small chip beside it

## Context

The owner, 2026-12-08: “The labeling and targeting of the sky is not good and is weird … when in the universe our ship points to a world etc. its too large and sometimes weird and just needs a improvement and cleaner.”

Seen in software GL at 1280 × 720 on `main` (6fd09f9b), the ship pointed at worlds, stars and wonders from the home system and from beside Middle-earth and the Caribbean:

- **Too large.** A hand-made world’s name was a button 36 px tall with a 28 px plate, in 13 px type. A generated place’s tag was two lines, 34 to 36 px tall.
- **Weird.** The plate wore the skin’s frame (`frames.css`). On a plate that small, the Falcon’s rivets and notches stood over the name: “Marvel(”, “Rick and Morty.”, “Invincible.”. A world’s name and a tag beside it had two looks, in two faces, with different sides tried first.
- **In the way.** In flight a world’s name went below it first (`sceneLabels.js`’s `FLIGHT_SIDES`). The star the nose is on is always within a few degrees of the reticle, so its name fell onto the reticle (Star Wars, Selanastae). Nothing kept a name off the reticle.
- **Crowded.** Every star within 8° of the nose was named as well as the one aimed at (`aim.js`’s `NAME_CONE`). The Lord of the Rings sat between the reticle and the Veil, which J was going to; Marvel and Invincible were stacked over the planet. A secondary name could take the aimed one’s room.

## Decision

- **One small chip.** Every name on the sky is one line 20 px tall: a hand-made world’s in 11 px type with its colour in a 5 px dot, a tag in the pilots’ 11 px mono with its distance on the same line (`places/placeTags.js`’s `TAG`, `hud.css`). A world’s name keeps the skin’s ink, face, glass and line, but not its frame. Its button stays 28 px tall to press (44 on a touch screen).
- **The aim is marked.** The one the nose is on, or a jump is coming round to, is edged in its colour (`data-aim`), and its name stands clear of the highlight’s ring (`sky/twinkle.js`’s `RING_CLEAR`).
- **Beside, not below.** In flight a name goes right of its place, then left, as a tag does (`FLIGHT_SIDES` is `chartLabels.js`’s `SIDES`). No name or tag covers the nose’s reticle (`sceneLabels.js`’s `noseClear`).
- **One name at a time.** While the nose is on one, no other star is named for being near the nose (`aim.js`’s `nameShows`, `aimed`; `scenePlaces.js` asks `tagsFor` for no cone). A place near enough to be itself, or one picked, hovered or gone to, is still named.

## Consequences

- When the ship points at something, the sky names that thing and nothing else, beside it and clear of the reticle. J and the name agree.
- A star beside the aimed one is unnamed until the nose leaves the aim (`AIM_HOLD`). The nav map and a hover still name it.
- A world’s name no longer wears the skin’s shape, only its colours and type. Every other panel of the HUD keeps its frame ([the universe wears a character](2026-12-07-the-universe-wears-a-character.md)).
- A tag is wider for a short name and less than two-thirds as tall: “Ostra” and its distance went from 55.5 × 34 px to 65.2 × 20.
- The flight’s names leading right is a test changed on purpose (`sceneLabels.test.js`: with no room on the left, right, where it was down).

## Revisit when

The owner wants a frame back on a name, the stars beside the aim named too, or names below their places again.
