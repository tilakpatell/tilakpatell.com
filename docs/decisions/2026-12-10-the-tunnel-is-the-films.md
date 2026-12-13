# Hyperspace’s tunnel is drawn in the films’ shades: ultramarine cloud, streaked wisps, a small white heart

## Context

The owner, 2026-12-10: “Improve the actual tunnel research how it looks and the shades of color etc”. The tunnel is the one every jump rides and the Star Wars gates’ crossings ride inside (`hyperspace3d/scene.js`).

It was mottled grey-blue cloud with long thin filaments running straight down it: rendered alone, a starburst of hard white lines round a big white ball over a flat mid blue.

How the films draw it, from the fan film-makers’ recipes that copy them (theforce.net’s Animaster pages) and starwars.com:

- *A New Hope*: a tube of ridged cellular noise stretched six times along it, “blue tin foil”, cool blue (119, 147, 255) on black, big dark gaps.
- *Return of the Jedi*: soft cloud in deep ultramarine (85, 85, 255 and 65, 65, 255), a full turn in three seconds.
- *Attack of the Clones*: a lavender-mauve wall (194, 167, 209), near-white streaks (238, 230, 242) glowing through it.
- All of them: “an endless tunnel of swirling blues”.

## Decision

- **Its own module**, `hyperspace3d/tunnel.js` (tested): its look, `TUNNEL_LOOK`, its shader, `TUNNEL_FRAG`, and its uniforms.
- **Its shades**: near-black navy between the light, an ultramarine body, azure wisps, pale blue at their brightest, the odd lavender one, and a white heart.
- **Its picture**: big soft cloud for the body; wisps through it stretched long down it and ridged, so they are streaks of light with dark between; the tin foil as a soft crinkle in the light; fewer, finer filaments; bands of light coming on toward you; a slow turn, 0.3 rad/s; and a small white heart in a blue-lavender glow at the far end.
- **Tried and dropped**: the foil drawn as facets. Outlined where they met, they read as a honeycomb; lit flat, as shards of glass.

## Consequences

- Every jump’s tunnel and the gates’ crossings change together; the 2D version is as it was.
- The shader does a little more each pixel: one more noise and a nine-cell cellular pass. Seen only in software GL; its cost on a tablet’s chip is owed.
- The turn is a seventh of *Jedi*’s: a full turn in three seconds was dizzying on a screen.

## Revisit when

- It costs too much on a tablet, or the owner wants one film’s tunnel and not the blend.
