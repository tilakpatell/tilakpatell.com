# Hyperspace is a tunnel you are inside, not streaks from a point

## Context

The owner, 2026-12-13: “The hyperspace tunnel doesn't look like the movies just a bunch of streaks make it better”.

The tunnel had the films’ shades ([the tunnel is the films’](2026-12-10-the-tunnel-is-the-films.md)), but drawn alone it still read as a starburst. Every feature on its walls was stretched along the tube, the wisps about twelve times and the filaments well over a hundred, so they ran out from the middle as lines. Most of the screen sees only about one tube-radius of wall, so the stretch put each feature from the middle to the edge. Over it, the stars’ streaks stayed whole the whole time inside, and in the gate’s crossing they covered it.

In the films, once the jump is made it is the tunnel’s walls that go by: cloud rushing on in a turning tube toward a bright far end. The stars’ streaks belong to the jump itself.

## Decision

- **Walls with depth.** The cloud is about twice as long as it is wide, and the wisps about three times, so they come on as masses on a wall.
- **Motion.** The walls wind in a slow helix (`TUNNEL_LOOK.wind` 0.05 → 0.16). A veil of pale vapour on a thinner tube inside comes on faster, and the walls are seen through it.
- **Light.** Six ribbons of light wind down the walls, broken up along their length. Most 1.7 s slots, a burst of light flashes down one side and comes on toward the eye (the newer films’ and the shows’). The far end is a blue glow toward the light, not a darkening.
- **The streaks give way.** They are whole through the jump’s stretch, then ease to a fifth from 0.35 s to 1.4 s after the flash (`timeline.js`’s `streaksIn`). This runs on the tunnel’s own clock, so a hold, such as the gate’s TIE wave, keeps them few. The drop out of hyperspace brings them back as it snaps them to points.
- **Cost.** About the same each pixel as before: four octaves for the walls, three each for the wisps and the veil, two single noises, and the foil’s nine-cell pass.

## Consequences

- Every jump’s tunnel changes with the gate’s crossings, as before; the 2D version does not.
- Seen only in still frames in software GL. The flow’s speed, the bursts and the ribbons in motion are judged at 60 frames on a real chip, and the cost on a tablet’s chip is owed.

## Revisit when

- The bursts or the ribbons read as busy on a real screen, or the walls rush too fast or too slow.
