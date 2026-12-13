# The universe’s sky draws every galaxy out there, and draws them in detail

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/universe/sky/{deep,deepField,galaxyField,galaxies,shaders}.js`, `src/components/universe/{mapSky,poses}.js`, `src/lib/space/galaxies.js`, `scripts/universe-check.mjs`

It builds on [every light on the sky is a place](2026-12-05-every-light-on-the-sky-is-a-place.md) and [a galaxy reads bigger than a star](2026-12-08-a-galaxy-reads-bigger-than-a-star.md).

## Context

The owner, 2026-12-08: make the universe’s sky “even better”, “more detailed and beautiful”, and the background of the infinite universe with it.

Read from the code: the sky drew 48 galaxies on high (32 on mid, 20 on low), the biggest of those in the 343 cells round the ship. Out to ten cells there are about 1,500 more as big on the sky as the rule draws (`GALAXY_SKY.least`), so out between the galaxies the dark was nearly empty, and a galaxy could be missing while a smaller one was drawn. The galaxies drawn were smooth arms of one colour, no clusters, no dust across an edge-on one, and they shone through the band. The band’s light was a fog: its dust ran in unbroken threads, and from close to its clouds had no grain of stars.

The painted far galaxies this sky once had (the band shader’s `deepField`, specks with no place) went on 2026-12-05 and stay gone.

## Decision

- **The deep field: every galaxy within reach is drawn** (`sky/deep.js`, pure and tested; `sky/deepField.js`). The cells round the ship’s, 9 each way on high (about 2,600 galaxies), 7 on mid, 5 on low or a small screen, each galaxy `lib/space/galaxies.js` puts there, where it lies, by the near field’s own size and light rules (`galaxyDrawn`, `galaxyLight`), as a small ellipse turned as it is turned, its heart’s light in the middle. Every smudge is a real galaxy you can fly to; the faintest are not aimed at, as a faint star is not.
- **The chip does the moving.** Each galaxy is written once, about the place its rows were made from; where it is, how big and how bright are worked out in the vertex shader from the ship’s place (`DEEP_GLSL`, the JS rules’ twin, its numbers held equal by tests). The rows are made again only when a cell (240 sectors) is crossed: a slab of cells a frame on a cruise (about 0.5 ms), all at once behind a jump’s tunnel (4 to 11 ms on high).
- **No galaxy drawn twice.** The near field’s are hidden in the deep field (`hide`), by id.
- **A soft edge, not a cube.** It fades from 0.7 of its reach to nothing at it (`deepFade`), so the cube of cells walked never shows.
- **Our own galaxy hides what is behind it.** Both fields are dimmed behind the band’s plane, to a twentieth at its middle (`avoidance`, astronomy’s zone of avoidance), and the deep field is half as bright from inside a galaxy (`deepInside`), its own glow over them.
- **The near galaxies in detail** (`sky/galaxyField.js`). Arms in clumps that come and go, fraying into spurs, grainy close to; blue-white clusters of two sizes on their crests, never a grid; red knots; their dust broken up; a faint light between the arms; an edge-on galaxy’s dust a ragged lane across its heart; a cloud of old stars redder in. The finest of it shows only where a pixel is a small part of the galaxy (`fwidth`), so a small one never shimmers.
- **The band in detail** (`sky/shaders.js`). A third, finer layer of its own unresolved stars, a count of them a few pixels across over its clouds (`crowd`), and its dust threads broken along their length. Its shapes, colours and heart are as they were.
- **Two poses** for the check: `between` (out between the galaxies) and `galaxy-near` (four reaches off a spiral).

## Consequences

- One more draw call (the deep field); its vertices are a quad a galaxy and its pixels a few hundred a galaxy. The numbers, software GL at 1280 × 720, are in the pull request and [the record](../superpowers/landed/universe.md).
- The galaxy cache in `lib/space/galaxies.js` holds 8,000 cells, not 4,000, so the high tier’s walk does not empty it.
- Every far galaxy is still a place: the aim, the jump and the names are unchanged.
- The shots were taken in software GL; a real chip is still to look at them.

## Revisit when

- A real chip shows the deep field’s frame cost, or a hitch at a cell crossed on a cruise.
- The owner wants the far ones brighter or fewer, or the band’s dimming of them less.
- The map’s sky gets its node twin: `DEEP_GLSL` and the galaxies’ shader move with it.
