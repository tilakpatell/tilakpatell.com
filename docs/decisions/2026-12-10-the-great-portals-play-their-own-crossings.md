# The great portals play crossings of their own, the ship lit as the map lights it and ships coming out the other way

## Context

The owner, 2026-12-10: “The portal animation isnt that good for star wars galaxy and rick and morty. It does the hyperspace animation instead of the poratl sucking us thrtough and then having a really nice animation”, asking for previews, a crossing unique to each way in and each way out; then “the ship going through should be in the same art style as the universe … it shouldnt look different and forced and it should be seamless”, and “when in the portal the star destoryers exit and ships come out of it and same with rick and morty”.

Since [the great portals picked their crossing](2026-12-09-the-great-portals-pick-their-crossing.md) the gate played the films’ hyperspace tunnel and the Curve Rift a green copy of it; the ways home (the galaxy’s gate home, Rick’s portal home from the Curve) played the crew’s own jump. The ship riding through was lit by the tunnel’s colours (a hemisphere in its blue or green, a key and a rim from the far end), so it read as a different ship from the one just flown.

## Decision

- **Four crossings, each its own** (`src/components/hyperspace3d/crossing.js`): `gate` (into the galaxy far, far away: the gate’s burning mouth swells and sucks you in, out into the dark between galaxies, the galaxy ahead growing, and a dive into its heart), `gatehome` (the gold gate home: the galaxy’s disc falling away below, the map’s blue gate growing ahead, out through its burning edge), `rift` (the show’s goo swells over the view with cartoon suction lines and gulps you down a flume through the Curve, its realities and hoops rushing past, and spits you out) and `rifthome` (out through the Curve’s wall of realities thinning into the plain black, Rick’s portal home coming on, splat through it). Each is one full-screen shader (`crossingGate.js`, in the films’ light; `crossingRift.js`, flat colour and ink as the Curve draws), on the jump’s own timeline: the pull to `T.jump`, the inside held while the next page is made, the way out over `OUT` (1.1 s, not hyperspace’s 0.5 s).
- **The ship is the map’s, seamlessly.** Through a crossing it is lit as the map lights it (its key, fill and ambient, the same colours and strengths, tone-mapped as the map’s are, its metal kept), with only a rim of the portal’s light; where the map framed it going in, the crossing takes up the mouth where the map’s shot leaves it and as big (`MOUTH`, measured in the map at 16:9: the gate’s swirl 0.46 of the half-height, a little below the middle; the Rift’s goo 0.66), its eye coming into the middle as the pull gathers, and the ship is caught up with from a spark in that eye to its ride place by the flash (`eyeAt`, `chaseAt`). The ways home take up what their page leaves the same way: the galaxy’s gate home at 0.6; Rick’s portal home as the Curve hands it over, where it shows and as it shows (its middle and its own axes on the screen, an ellipse at a slant and mirrored seen from behind: `portalDraw.js`’s `onScreen`, `crossing.js`’s `frameOf`), drawn as the Curve draws it (its flat greens, lip and eye) and swirling on from its clock, so the mouth that takes it up is the same portal (the Curve places it by the shot, so no measured mouth could: filmed, its eye was 0.05 below the middle one time and 0.22 above it the next; `MOUTH`’s 1.5 stays for a Curve that hands none over); there the ship is still before the chase camera, so it comes from where and as big as the page has it to its ride place (`MOUTH`’s `ship`, `shipFrom`; a spark, `spark`, only going in). The ships coming out are a little less metal than the map’s (`TRAFFIC_METAL`), so their undersides take the map’s fill, not the dark.
- **Ships come out of the portal.** A Star Destroyer, a corvette and X-wings or TIE interceptors through the gates, Rick’s saucers through the Rift and home, each from the eye past the camera (`TRAFFIC`, `crossingTraffic.js`), clear of the ship and the lens; the map’s own model files, warmed ahead by each page, and left out (never popped in) if they have not come.
- **The ways home ride them too**, held inside till the map has come up under them (`pages/Universe.jsx` lets the hold go).

## Consequences

- Every way through a great portal plays its own crossing; the films’ tunnel stays for every other jump, and the Rift’s green tunnel is gone.
- A crossing draws more than hyperspace did while it covers the page: a full-screen shader, the ship and up to four ship copies (the Star Destroyer is 11k triangles). It draws only while the page under it is covered, as before.
- The way in from the galaxy and the Curve loads the crossing’s models once (the Star Destroyer and the corvette, 600 KB, on the galaxy, which flies its own), a few seconds after the page opens.
- The pull’s, the chase’s and the traffic’s maths is proved in `proofs/Proofs/Crossing.lean`.

## Revisit when

- The owner asks for a crossing changed, or for one at another portal.
- The overlay draws in WebGPU: the ship copies would no longer need classic materials.
- The map’s portals or its shot change size, or the galaxy’s or the Curve’s way home theirs: `MOUTH` is measured from them, not computed.
