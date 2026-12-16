# Astra's depth for the site's things: evidence

What shows that the site's things drawn into Astra's frame are hidden by Astra's own ground, with Astra's `host-depth` switch (`src/astra/depthplanes.js`, #3141).

## Buried posts

- `2026-12-16-buried-posts.jpg`: the direct route `/#/fly/e:1,0:0:3` (vite, Chromium with SwiftShader, 960 x 540, Low, every switch main has on), 15 s after the planet is drawn, three posts set into the scene ahead of the camera at 0.9, 1.4 and 2.2 km, each standing on the ground the ship touches (`__FLIGHT__.heightAt`): red from the ground up, 2% of its distance tall, and green the same length below the ground. Left with `host-depth` on, right without (main as it is, the leaves drawn to depth).
- Counted on the full frames: with it on, the red above the ground 111 pixels and the green under it none; without it, the red 114 pixels and the green 104, seen through the ground. Two posts are in the frame; the one dead ahead is behind the ship.
- Software drawing in the container: not a GPU frame. The pair on the owner's RTX 5090, Ultra and Low, is asked for before the switch is turned on.
