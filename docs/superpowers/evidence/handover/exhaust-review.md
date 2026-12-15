# Review: the Star Destroyer exhaust, PR #2677 (2026-12-15)

The orchestrator looked at `docs/superpowers/evidence/sd-exhaust/sheet.jpg` on `claude/sd-exhaust` before the owner saw it. **Not accepted as the look.** The PR may merge, because it removes the flame, the wake and the round disc and adds tested nozzle lights. But the picture is not done.

## What the sheet shows

- **Close on the stern (High and Low):** each bell is still a large white disc that spills over the stern. It reads almost the same as main. The owner asked for a glow deep in the nozzle, hottest at the centre, with a darker lip. Here the whole mouth is blown out.
- **The hull:** sunlit, it is blown to flat white; against the sun, it is a black silhouette. There is no metal, no panel depth and no mid-tones. This is exposure and material, not only the engines.
- **Far views:** the engines are fine at a distance, but the views are too small to judge.
- **Missing views:** side, below and in air. There is no heat shimmer.
- **In flight, the site's places carry large labels** (Contact, Résumé, Terminal, Home, Experience, Projects). The owner’s rule is that names show only on approach, aim, pick or the map. Check that this is already fixed on main by #2656/#2657. If not, fix it.

## What the next session does

1. **Expose the engines, measured.**
   - A peak at the nozzle throat, falling to its rim, and a darker lip.
   - Bloom radius under one bell’s width.
   - Measure luminance across a bell: centre, mid and rim. Prove the falloff, and prove that nothing past the lip goes over white.
2. **Expose the hull together with the ship-material work.**
   - Its PBR from the ship audit, so the sun reads as metal with mid-tones and no clipping.
   - Check with a histogram: under 2% of hull pixels clipped.
3. **Check on a real GPU, or say plainly where it can't be.** The session put the white bell middles down to software GL. Prove that, or fix it.
4. **Add the missing views:** side, below, and in air with heat shimmer.
5. **Fix the sun's grey ring:** `docs/superpowers/left/universe-flight/the-suns-grey-ring.md`, in #2677.
