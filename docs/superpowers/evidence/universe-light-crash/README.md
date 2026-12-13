# A world’s shadow on the key, the star’s light round a backlit ship, and a crash you can read

2026-12-11, `claude/charming-ramanujan-d7mzjx` (pull request #1969). Every picture and number here is headless software GL’s (SwiftShader), 1280 × 720, on high, the Falcon flown. The befores are `main` at `52d4319c`, whose crash and lights are those this branch starts from; the afters are this branch.

## How they were made

With the dev server up (`npx vite --port 5173`), two throwaway Playwright scripts, kept out of the tree:

- **The crash.** It dives into the music planet at the boost (`__universeDebug.diveAt('music', 20)`, W and Shift held, so the ship is too fast to land and the step crashes it). It then holds the page’s clock: `performance.now` and the frame’s time step 1/60 s a frame, and none while a picture is taken. So each picture is at the same moment of the crash on both sides, however slowly software GL draws: 0.36 s is just after the impact at 0.32 s.
- **The shadow and the rim.** Each spot teleports the ship (`__universeDebug.teleport`), waits 6 s, and reads `__universeDebug.shade()` and the renderer’s calls.

## The pictures

[crash-before-after.jpg](crash-before-after.jpg): `main` above, this branch below, at 0.36, 0.60, 0.85 and 1.20 s.

- **`main`.** The frame is a peach white-out. Sixteen fireball puffs and the dust were all light added over the bloom, and the crater’s glow is several units across on a big planet. On top of that the bloom’s flare doubles. Nothing in the frame has a shape.
- **This branch.** A fireball the size of the impact, with the hull’s plates and the planet’s brass notes thrown out of it. The sparks streak. Then a cloud of smoke rises over a crater glowing as embers do, lit by the planet’s star, with the debris still flying.

[shadow.jpg](shadow.jpg): behind breakingbad, lit by Halcyon. On `main` the Falcon is lit blue-white in the world’s umbra. Here it goes into the place’s dark shade, and in the penumbra it is half lit.

[rim.jpg](rim.jpg): with its star ahead of it, the backlit ship shows a warm line of that star’s light round its edges.

## The numbers

**The shadow** (`__universeDebug.shade()`):

| spot | k | gain | key |
| --- | --- | --- | --- |
| umbra | 1 | 0.06 | 0.14 (colour [1, 0.25, 0.08], breakingbad’s sunset) |
| penumbra | 0.80 | 0.24 | |
| out | 0 | | 2.35 |

**The renderer’s calls**, the frame read:

- At the shadow spots: 36, 23 and 23, the same as `main`.
- Through the crash, 47 before the impact and then 50, the same as `main`. The smoke mesh takes the dust’s draw.
- The triangles through the crash are within 0.1 % of `main`’s (154,4xx; the plunge’s first frame 126,2xx).

**Twin parity** (`node scripts/twin-parity.mjs universe-crash`): all seven cases ok, 56.5 to 65.5 dB, 0.00 % of pixels off. The late hit’s picture shows the same soot column and dust on both renderers.
