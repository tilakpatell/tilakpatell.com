# Verify the first fifteen seconds on hardware and finish phone scroll

2026-12-15, `codex/smooth-reveal`. See the [runs, charts and commands](../../evidence/smooth-reveal/README.md).

- The first instrumented flights had zero scene requests starting in the first five seconds. The 9 Mbit/s tablet had no loader timeout. Both Universe runs still failed the frame budget on SwiftShader. The longest gap was 21.91 s on desktop and 7.40 s on tablet. Neither produced a steady interval. The galaxy’s 1.04× used only one steady interval. Confirm these again on a complete build, including a front that opens during loading.
- Measure on a GPU with the production asset host available. The worker had neither. Confirm loader duration, first 15 s, steady and maximum frame, time spent on uploads and the two reserve ships on the chosen hardware. Repeat on a supported touch tablet at 9 Mbit/s and exercise the flight controls. A single material upload can still outlast its idle slice. Check for collector pauses with a browser trace.
- Run `CHECK=1 node scripts/reveal-check.mjs` across every public journey. Investigate any loading timeout, late file or slow interval. Verify the new Galaxy instrument mount and the per-file station progress observer on a repeat build.
- The Classic phone run reached the footer with zero requests in the first five seconds. Its 81 intervals over 50 ms (down from 117) still fail. Trace the repeated long tasks during the idle part of Home and the cost of mounting each page on scroll. Recheck through the footer, including paint CLS and every frame in the first 15 s.
- Once #2649 releases `docs/architecture/universe.md`, reconcile the old fixed 45 s entry with [the runtime page](../../../architecture/runtime.md) and the [decision](../../../decisions/2026-12-15-the-map-loads-the-first-view-before-its-reserve.md).
- Pass the repository checks and the browser gates before merging with a merge commit.
