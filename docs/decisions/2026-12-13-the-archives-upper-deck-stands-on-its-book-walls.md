# The archive’s upper deck stands on its book walls, and its wings open off that deck

## Context

Résumé’s inside was to be a library two decks tall, with stacks, a vault and a print room off it ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part E), the walk from the ship to the screen no longer than it was. In the rooms library a room’s floors are solid from the ground up (`src/lib/rooms/walker.js`: a stair, a ramp or a landing is a block to walk round from below and to stand on from above), and `floorAt` gives the highest floor at a place, so nobody walks under a gallery in the same room. A door stands on the floor at its place, so a door in a wall a gallery runs along opens at the gallery’s height. Three ways to have two decks were looked at:

1. A second room over the first, nested (`inside`). The library takes it, but the kit would line the upper room’s walls in mid-air, and the lower room’s ceiling would hide the height the hall was made for.
2. Galleries cut where a wing’s door is, so each wing opens at the ground through a gap in the book wall. Four separate corner galleries, four stairs, and the book walls broken in the middle of each side.
3. Galleries whole along both sides, on solid book walls, and the wings on the upper deck.

## Decision

The third. The reading room keeps its 20 m depth and grows sideways to 36 m; a gallery 5 m deep runs the length of each side with returns over the north and south walls, open for 8 m over the nave; what is under a gallery is a wall of bookcases facing the room. Two stairs flank the way in. The stacks, the vault and the print room are rooms at the gallery’s height, entered from it. The paths (`src/lib/rooms/nav.js`) leave out a solid that stands on another deck than the floor at its place, so furniture under a gallery does not turn a way that goes along the gallery.

## Consequences

- The library’s own shape does the work: the nave is clear and straight, the height is seen from the door, and climbing to the stacks is part of the visit. The page stays as near as it was: the wings are never on the way to it.
- The ground under the galleries is not floor: 344 of the hall’s 720 m² is walked on the upper deck, 376 on the ground.
- The station’s wall units stand under the galleries unseen, and show above them only as a low band behind the bookcases, which a lining of the scene’s covers.
- Everything on the upper deck gives its height: a prop’s `y`, a solid’s `y0` and `y1`. A solid with no height still turns every way, as before.
- The dock’s `put` and its jump now stand you on the floor at the place, not the room’s own.

## Revisit when

The rooms library learns a floor that can be walked under (a deck with a clear height below it): the book walls could then be arcades, and the wings could open at the ground.
