# Architecture: drawing a Rick portal

How the one Rick portal face is drawn on every surface that shows it. This was a section of [what every part shares](shared.md), split out when that page reached the 64,000-byte limit. It is one of the map’s parts: [the index](../architecture.md) names them all.

## Drawing a Rick portal

The Curve Rift on the universe map supplies the painted face for Rick’s jumps, world portals and portal gun. Edit the spiral, goo, lip or palette in `src/lib/three/rickPortal.js`. A point one unit from the centre lies on the nominal lip. The surrounding quad extends to `RICK_PORTAL_REACH` lip radii so the glow and splashes fit. A scene chooses where the mouth appears and how far it opens.

| Surface | How to draw the face |
| --- | --- |
| Three.js WebGL mesh | Call `createRickPortalMaterial()` from `src/lib/three/rickPortalMaterial.js`. Give a square plane sides of `2 * lipRadius * RICK_PORTAL_REACH` and set `material.uniforms.uTime.value` in seconds. Scale the mesh as it opens. `src/components/curve/portalDraw.js` shows how to keep the projected lip at the intended physical radius. |
| WebGL jump or custom shader | Include `RICK_PORTAL_GLSL`. Sample `rickPortal(pointInLipRadii, seconds)` for an ordinary mouth or `rickPortalFace` to supply the live seed, spin and surge effects. Its colour is linear and premultiplied. Use `RICK_PORTAL_OUTPUT` for Three’s output transform, or `rickPortalDisplay` when compositing onto a raw display-space canvas. Existing callers of `portal(o, t, open, seed)` in `src/lib/three/swirl.js` already receive display-space colour. |
| A photographed space (the universe map, the Curve) | Draw the same portal as light ([the decision](../decisions/2026-12-14-rick-portals-are-light-in-space.md)): `createRickPortalMaterial({ light: true })`, or include `RICK_PORTAL_LIGHT_GLSL` and sample `rickPortalLightFace` (the cel’s arguments and its lip; linear light, premultiplied, opaque inside the lip and added outside, no output transform). On a raw canvas pass it through `rickPortalLightDisplay` (`RICK_PORTAL_LIGHT_DISPLAY`: the map’s film at its exposure). |
| Three.js node material | Use `swirl(o, t, open, seed)` from `src/lib/three/portalFxNodes.js` in a TSL graph. Keep the same lip coordinates, opening fraction and seconds as the WebGL caller. |
| Canvas or CSS | Use the transparent 512 × 512 bake in `src/lib/three/rick-portal.webp`. Size the lip using the same reach as the shader. The Canvas jump can scale the face with the opening. A static frame gives reduced-motion and fallback views the same silhouette and colours. |

After changing the shader, run `node scripts/rick-portal-nodes.mjs` and `node scripts/bake-rick-portal.mjs` from the repository root. The first regenerates the TSL face. The second renders the reference phase at time zero to a transparent WebP in headless Chromium. Set `CHROMIUM` to the browser executable if it is installed outside Playwright. Compare the classic and node materials with `node scripts/twin-parity.mjs figures:portal`.

The portals in the game are shot by `scripts/ships/portal-shot.mjs` (the dev server’s hooks, the machine’s graphics chip, 3840 × 2160 at a quality level): Rick’s gun fired and flown through, the cruiser’s jump, the Curve Rift’s crossing and the portal home, each a frame at set moments with every frame’s time beside them.

For a hand-over from the map, `src/components/universe/sectorPortals.js` supplies the projected centre, both rim axes, clock, seed, spin and current effects. The axes preserve the face’s angle, proportions and handedness. `src/components/hyperspace3d/crossingScene.js` picks up the clock and `crossingRift.js` samples the light face at that projection. Preserve that state across a cut so the arms meet at the same point. The full-screen tunnel runs its own camera and encounter between the two mouths.

![The shared portal face on the hero, in a jump, in the Curve, on the universe map, in C-137 and at the tunnel hand-over](../superpowers/evidence/great-portals/rick-portal-faces.webp)

The bright eye, three green arms and uneven lip carry through all six views. The map adds haze and particles around its mouth, and the projection makes the same face read as a circle or an oval. [Capture conditions](../superpowers/evidence/great-portals/README.md).
