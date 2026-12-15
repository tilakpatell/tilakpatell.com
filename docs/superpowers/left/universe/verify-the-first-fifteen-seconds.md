# Verify the first fifteen seconds on a GPU

2026-12-15, `codex/smooth-reveal` (#2700). See the [runs, charts and commands](../../evidence/smooth-reveal/README.md).

- With `main` merged in, `CHECK=1 node scripts/reveal-check.mjs` passed the Universe and the galaxy on desktop and the Universe on the 9 Mbit/s tablet: no scene request in the first five seconds, none after the reveal, no loader timeout, no interval over the limit. These are SwiftShader runs, where a steady frame takes 1.2–3.5 s; they prove the order of loading, not smoothness.
- Measure on a GPU with the production asset host reachable. This worker has neither. Record loader time, the first 15 s, the steady and worst frame, upload time and the two reserve ships. Repeat on a supported touch tablet at 9 Mbit/s and fly it. A single material upload can still outlast its idle slice; check for collector pauses with a browser trace.
- Run the other public journeys with `CHECK=1` (the worlds in `scripts/lib/reveal-worlds.mjs`), including Invincible and Minecraft on their new loading paths.
- The Classic phone scroll still fails: [the phone recolours the feed twice](the-phone-recolours-the-feed-twice.md).
