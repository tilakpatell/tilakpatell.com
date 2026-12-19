# Rick’s portal is one Houdini fluid, wherever it is drawn

## Context

Rick’s portal was drawn by about thirty files in at least six ways. The cel face (`src/lib/three/rickPortal.js`) was flat tones on a square card. Its light face ([the decision](2026-12-14-rick-portals-are-light-in-space.md)) was gas on the same card. The cockpit’s disc and flume were a `CircleGeometry` and a `CylinderGeometry` of sine rings. The Curve’s tunnel, the Council’s arrival, the crash and the rebuild portal each had a `ShaderMaterial` of their own. Each read differently, every face was flat from the side, and the tunnel the cruiser flies through looked nothing like the door it went in by.

The owner asked for one photoreal Houdini fluid for every portal and tunnel: “ZERO flat simple polygons/discs, ZERO inconsistent shaders”. They also asked for the show’s own colours with sharp, bubbling, marbled contrast and no washed-out pastel. They named the six colours, from a deep void-emerald in the bubbles’ cavities to the hot core, and kept the blue door for whoever asks for it.

## Decision

Houdini solves the portal once, offline (`scripts/houdini/ships/portal_v3.py`, Houdini 22, a MacCormack SOP solver). It writes 64 looping frames of a bubbling, marbled, viscous face with a scalloped rim and drops thrown off it. It also writes a tunnel wall that tiles both ways. Both are packed into atlases in `public/portal-swirl-v2/`: relief, silhouette and pigment, beside an optical flow and a glint. Every portal on the site draws them through one module, `src/lib/three/portal/`, on either renderer:

- The face sits on a sculpted funnel, a drain throat level at the rim, never a card. The vertex stage heaves it by the fluid’s relief, eased to nothing past the lip so the drops stay round at a slant. The fragment stage steps the flipbook along the optical flow, bends the normal by the relief for a wet glint, cuts the silhouette from the mask and paints the pigment through the six colours. Round drops of the same goo orbit in front of the rim.
- The tunnel is a tapered tube with the same wall, painted through the same six colours. It rises to the far mouth’s own light where the mouth stands, so no dark ring shows between them.
- Every face and wall passes its light through one shoulder. It eases the brightest channel under 1.45 with the hue kept, so neither bloom nor the film washes the green to cream.
- Until the atlas arrives, a procedural fluid of the same shape is drawn, and fades into Houdini’s in about two thirds of a second.

## Consequences

- One `ShaderMaterial` site draws every face and its drops, and one draws every tunnel. Each has a TSL twin that reaches no GLSL. The other portal shaders go, and `glsl-sites` falls.
- The portal costs downloads: 1.6 MB for a face and 3.4 MB for a tunnel at High and Ultra (4096 and 2048 texel atlases), and about a quarter of that at Low and Mid. Each file is fetched once a page and shared by every portal.
- The cel and light faces (`rickPortal.js`), the baked WebP and the Classic page’s canvas portals stay for the Canvas and CSS surfaces, which draw no three.js. They are no longer the face of any three.js portal this branch moved.
- Not measured on a graphics chip in this branch. The face reads six atlas samples a pixel and the wall four.

## Revisit when

- The face or the tunnel is solved again in Houdini: the atlases’ channels are fixed by `src/lib/three/portal/core.js`, so another solve keeps them or changes both together.
- A device can’t hold the atlases: Low’s files are a quarter of High’s, and a smaller cell would need another solve.
