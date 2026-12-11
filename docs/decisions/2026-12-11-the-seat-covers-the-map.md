# From the pilot’s seat, the map is shaded only where the cockpit leaves it showing

## Context

The owner, 2026-12-11: “First person mode in the ships is super laggy.” In the seat (V) the universe map was drawn whole, every planet, the sky, the traffic and the post, and then the cockpit over it as an overlay with fresh depth (`post.overlay`), so every pixel behind the dash, the frame and the consoles was shaded twice and seen once. The Falcon covers about half the screen. In software GL at 960×540 on high its frame took 150 to 160 ms.

Three ways were weighed: drawing the map smaller behind the cockpit (a stencil of the glass), which needs each cockpit’s glass drawn as a shape and breaks where a hand or a droid crosses it; lowering the map’s quality in the seat, which the owner would see; and a depth pre-pass of the cockpit at the near plane before the map, which needs nothing of the cockpits and is exact.

## Decision

Before the map, the universe’s `post.js` draws the cockpit’s solid parts depth-only at the near plane (`src/lib/three/depthMask.js`), so the map behind them fails the depth test and is not shaded; the overlay masks the cockpit’s own hidden faces the same way before it draws. What a shader of the site’s own moves, what is see-through, and what is too small for its distance are left out. It is on by default (`post.cover.on`).

## Consequences

In software GL the Falcon’s frame fell to about 120 ms, the X-wing’s and the RV’s by about 15 to 50 ms ([the numbers](../superpowers/evidence/crewed-ships/README.md#the-seat-in-flight)). It costs 28 to 86 draws a frame: the cockpit is drawn twice more, depth only. A part that came late is found again every 30 draws; one that moves its vertices in a shader without saying so (`userData.maskSafe`) is left out, so it can never cut a hole in the map.

## Revisit when

A real GPU shows the extra draws cost more than the shading saved (then by tier), or a cockpit’s glass becomes a shape of its own that a stencil could use.
