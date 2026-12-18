# The map’s shimmer is held by a temporal resolve

## Context

The owner, 17 December, on the Star Destroyer hull’s shimmer on the universe map: “Leave to anti aliasing we can start a cloud or local session for thst”. The shimmer survey (`scripts/shimmer-survey.mjs`) measured the hull’s `sun` view at High at 39.6% against its 25% line, and 33.7% with the ports and the galleries hidden: the fault is the hull’s own mesh, its long edges, the terraces’ lips and the trench lines, thinner than a pixel at that distance. In software GL, 2, 4 and 8 samples all read 39.9% (SwiftShader runs every multisampled target at its one count), and 0 read 59.9%.

The levers, weighed:

- **More samples.** Multisampling covers a triangle’s edge inside one frame. A lip thinner than a pixel still lands on other pixels as the camera turns, so it still crawls; and on the half-float target four samples already cost more than the rest of a sharp frame (`lib/three/finish.js`’s `samplesAt`).
- **Supersampling** (a drawn ratio of 2 on High and Ultra): four times the pixels of a 1× frame, and still one frame’s sampling.
- **Specular anti-aliasing** on the hull’s material, or a **geometric LOD**: the survey’s `geometry` row (the bare mesh, no maps, no light) carries most of the number, so neither reaches the cause.
- **A temporal resolve**: the scene drawn a sub-pixel apart each frame and averaged over the frames, reprojected by depth and motion, the way the node worlds’ TRAA works. One full-screen pass and a history the scene’s size.

## Decision

The universe map’s classic chain (`src/components/universe/post.js`) takes a temporal resolve, `src/lib/three/temporalResolve.js`, asked for with `createPost`’s `temporal` and off by default, so the galaxy, the Curve and Cybertron, which draw through the same file, are as they were. It runs at every level with the visitor’s anti-aliasing on (`lib/three/finish.js`’s `temporalOn`), as the owner’s rule has it (a level cuts cost, never the feature); on Mid, Low and a small screen its history is read in one bilinear read rather than a Catmull-Rom’s five (`temporalCheap`). A camera turned more than 20° in one frame (a cut, a jump’s arrival) drops the history. Inside the flown ship’s bounds it reprojects in that ship’s own frame (`post.follow`), so a hull flying under a following camera keeps its history. The scene keeps the samples it had.

## Consequences

- One more full-screen pass at the scene’s drawn size, a copy, and two half-float targets of that size. Its cost on the RTX 5090 at Ultra is measured by the desktop proof before the pull request is called ready.
- What moves on its own (another ship, a bolt) is reprojected by the camera alone and clipped to this frame’s neighbourhood: it is taken as drawn rather than ghosted, and anti-aliased by its samples alone while it moves.
- A check that swaps materials between shots drops the history first (`post.resetHistory()`), as the survey does.
- Whether High and Ultra can take fewer samples under the resolve, to pay for it, is a measure left for the desktop.

## Revisit when

The map moves to the node renderer (its TRAA then replaces this), or the desktop’s frame times show the resolve over the budget at Ultra.
