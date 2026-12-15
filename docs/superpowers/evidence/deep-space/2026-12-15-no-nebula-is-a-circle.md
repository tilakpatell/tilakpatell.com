# Deep space: no nebula is a circle in the sky (2026-12-15)

The owner: “Some of the nebulas look weird bc it looks like a circle in the sky and not natural gas”. `before` is `claude/deep-space-nebula-faults` at `e5ee520c`, `after` the branch `claude/deep-space-nebula-round`, by `node scripts/nebula-look.mjs --quality <high|low> --nebula <cradle|veil> --radii 10,4 --inside no --frames 1`. Each picture is four in one, 1280 × 720: far (10 radii) on the top row, mid (4 radii) below, before on the left, after on the right.

| nebula | High | Low | what to look at |
| --- | --- | --- | --- |
| the Veil, a remnant | `nebula-round-veil.jpg` | `nebula-round-veil-low.jpg` | before, a white disc with a pink rim from every distance; after, arcs of a broken, frayed shell with a third of it open, its outline its own |
| the Cradle, a nursery | `nebula-round-cradle.jpg` | `nebula-round-cradle-low.jpg` | before, a ball whose edge is noisy but round; after, lobes and bays |

Real ones, as an eye would see them: the Orion Nebula (ESA/Hubble, `esahubble.org/images/heic0601a`), the Lagoon (ESO, `eso.org/public/images/eso0936a`), Carina (ESA/Hubble, `esahubble.org/images/heic0707a`), the Veil’s filaments (ESA/Hubble, `esahubble.org/images/heic1520a`). Linked, not copied: their pictures are theirs.

What was found, flying the map’s nebulae far, mid and near on High and Low: the gas fell off with its distance from the middle alone (an ellipsoid), so however broken inside, every cloud’s edge was a sphere’s, and the Veil’s shell, thick and lit as brightly face on as at its limb, was a white disc. No hand-over line: the ionised forms are the volume at every distance (the far painting is the spirals’ alone). Now `outline.js`’s reach gives each its own outline, inside the marched sphere; a remnant’s shell is thin (a blast wave’s swept gas lies in a twelfth of its radius), broken into arcs and frayed by the gas it ran into; the spirals’ discs take the same reach in their plane.

How far an outline is from an ellipse (`outlineDeviation`; a disc or an ellipse reads under 0.03): `outline.test.js` projects each form from three sides for four seeds, every view over 0.035 and the mean over 0.07, the old ellipsoid under 0.03. In the browser, `nebula-check.mjs`’s `round` on Low: after, the Veil 0.176 and the Cradle 0.073 (passes); before, the Veil 0.020, a disc (fails), and the Cradle 0.059, its edge already noisy but its body a ball (passes: the measure is for discs and ellipses, the eye’s judgement of the rest is the pictures’). Every other measure passes after (edge: the most a step changed 20.5 of 255 against a middle of 18.1).

Still open (the hand-off): the Veil reads pale where its Hα red and [O III] teal want to be apart; the sky’s gas bodies took the same outline untested by a measure of their own.
