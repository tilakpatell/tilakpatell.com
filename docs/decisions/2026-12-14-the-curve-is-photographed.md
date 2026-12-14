# The Curve is photographed, not drawn

## Context

The Central Finite Curve was drawn as the show draws space ([its design](../superpowers/specs/2026-12-09-the-curve-its-own-universe-design.md); `curve/look.js` said “flat colour, crisp stars, no glow past their own, so the renderer maps no tone and nothing blooms”): a painted aurora in cel shelves with ink lines, a cel sun with a drawn corona, a wall that glowed pale green, a hemisphere light holding up every shaded side, and the picture sent straight to the screen. [The universe is photoreal](2026-12-14-the-universe-is-photoreal.md) made a photograph the site’s direction on 2026-12-14 and superseded looks that say otherwise, and the owner asked the same day for the pocket universes to be worked on with the universe map (“work on universe and pocket dimensions and the exterior first”). The map itself is being rebuilt to draw space as Astra does: one film curve at one exposure, stars as points, a sun at Astra’s strength, night sides near black.

There were two ways to take the Curve there. One was a second picture of its own, tuned by eye. The other was the map’s picture, with the Curve’s subject and its colours of light.

## Decision

The Curve takes the universe map’s picture and keeps its own subject. It is drawn through the map’s lens (`universe/post.js`, lent as `universe/shared/lens.js`: the bloom chain, one exposure, the tone map in the last pass), lit by its sun alone at the map’s key (`curve/look.js`’s `KEY`, 2.35) and held at Astra’s exposure on that key (`EXPOSURE`, 0.84 on a white face), with the shaded side lit by an environment made from its own sky. Its sun is the photosphere every star on the site wears (`lib/three/astraFusion.js`) in its own star’s colour. Its stars are points through the shared star look (`lib/three/starLook.js`), made from one seed as a sky is made, a class at a distance each (`curve/skyStars.js`), since the Curve is a universe of its own and no catalogue has its sky. Its band is baked gas and dust in the two lights a real nebula shines by, doubly ionised oxygen’s blue-green and hydrogen’s red, which are the Curve’s teal and mulberry. Its wall is a thin film that mirrors the sky and the sun and gives no light of its own. Every level draws all of it: a level scales the cube’s face, the octaves and the count of stars.

## Consequences

- The Curve no longer reads as a cartoon set in a universe that is photographed everywhere else, and the film curve, the star points and the sun’s strength reach it as they land on `main`: its stars become Astra’s points with `starLook.js`, and its lens takes the film with `createPost`’s `film`.
- Until the film curve is on `main` the Curve goes through the lens’s present shoulder, at the exposure the film will ask for.
- What is still drawn: the 42 windows on the wall and Rick’s portals (next in this lane), and the ten worlds’ and the Citadel’s own surfaces, which are the map’s hand-made planets and models. The worlds are now lit from their own way to the sun (`lib/three/bodyLight.js`), but their cel bands keep a night side at about half its day; the owner has held the hand-made planets back for now.
- The band’s cube is 8 bits in sRGB with its mipmaps: about 100 MB on the card at Ultra’s 2,048 a face, 57 MB at High’s 1,536, 25 MB at Mid and 6 MB at Low. It is baked once a visit, before the first frame.
- Not measured on a graphics chip: these containers have none. Frame times on a real card are owed.

## Revisit when

The owner names the Curve as a place that keeps a drawn look, or a frame time measured on a real chip shows the lens costs the Curve more than it holds.
