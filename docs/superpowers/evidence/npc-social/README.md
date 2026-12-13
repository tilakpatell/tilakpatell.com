# Deliberate NPC conversations

Checked 2026-12-11 for PR #1954. Design: [social gameplay](../../specs/2026-12-11-npc-social-gameplay-design.md). Research: [RDR2/enRage social systems](../../../research/2026-12-11-npc-social-gameplay.md).

## Rendered gameplay

`node scripts/npc-social-check.mjs` passed **40/40** checks in **235.589 seconds** against the reconciled surface runtime in commit `8505dd482`. All 17 recorded source hashes remained unchanged during the run. There were zero browser exceptions, failed requests or HTTP errors, and zero pending requests at teardown. Full local reports, source hashes and 13 captures are in `lab/npc-social/` (`report.json`, `final-run.log`); the command recreates them in an isolated profile.

| Scope | Checks | What was exercised |
| --- | ---: | --- |
| Rendered actor fixture | 9 | Ordinary travel, bounded attention, occupied work, exact wall occlusion, persistent help credit and partial apology/reload |
| Actual Tatooine, keyboard | 12 | N and real Enter/E events, truthful replies, stale target dismissal, held W, earned apology, actual converters quest completion |
| Actual Tatooine, touch | 6 | Normal taps at 744 × 1133, the same choices and earned apology, unobstructed controls |
| Actual Tatooine, simulated controller | 11 | The real Gamepad API adapter and D-pad/A/B navigation, Y choices, held confirm/trigger isolation and apology |
| Integrity and errors | 2 | Stable sources and no browser/network errors |

The quest check starts Owen’s `converters` quest with E, positions the player at each authored pickup, lets ordinary scene ticks collect all three, then uses E at the vaporator. The successful quest branch calls `helped('owen', 'converters')` exactly once. The other 110 NPCs’ help ledgers remain unchanged; the nearby droid’s complete saved state remains identical. Repeated E grants nothing further. Positioning uses the existing development hook; the check does not skip quest steps or invoke the help API itself.

The controller is simulated, not physical hardware. The controlled actor fixture is distinct from actual quest completion. Desktop/tablet captures were inspected. The first tablet choice capture caught an initial black world frame; the subsequent response and apology captures show the rendered world. The retained tablet image below is that later capture.

![Conversation choices on a supported touch tablet](touch-apology.png)

![The authored converters quest completed through E and ordinary collection](keyboard-quest-complete.png)

## Logic and proof checks

Focused tests cover presence, hidden/stale targets, floor/zone/ray gates, danger preemption, attention expiry and recovery, actual work replies, partial repair, cooldowns across reload and bounded non-evicting quest credit. Sound batches persist new harm and renewed quiet waiting immediately, with one flush per bounded batch. Input tests include lost key releases on blur and a confirm arriving between world frames.

The pinned Lean build completed all 18,443 jobs without warnings. Disposition has 34 checked theorems, including 15 added for apology/help bounds, finite attention and recovery, repair waiting and idempotent capped credit. The axiom audit found no `sorryAx` or custom axioms. These prove the stated scalar rules; actor, persistence and browser tests cover their application.

After the rendered run, an unused `jumpQueued` compatibility name was removed from the input-reset list. Actual jumping already uses `jumpPress.reset()`. The unchanged feel ratchet and input tests pass (21 tests); this cleanup does not alter the exercised control path.

## Integration status

Prepared runtime `2e07836a0` incorporates controller snapshot `7d885c5c7`, the crew rendering work from #1955 and working civilian traffic from #1957. It resolves the overlapping older LT/greeting flow into the single N/Speak/Y choice panel. X/E retains authored quest interaction; LT keeps aim/block.

Final local validation used Node 22 and an isolated LF checkout. All **893 tests across 77 integration/regression files** passed. Both production builds (asset-hosted and default), full lint, documentation tree, existing health budgets, all three built WASM binaries, asset coverage (80,837 rows, zero unowned) and the map audit (44 rows, zero errors) passed. The combined Lean build also passed all 18,443 jobs without warnings.

The preceding full suite on `a1c2363b7` reported 28,946 passes, three timeout failures and eight existing skips. Every affected file then passed serially on `2e07836a0` with original limits and assertions: 54 passes and one existing skip. The separate checker preserves the full logs in `lab/validation/`; no tests were skipped, disabled or relaxed for this work.

The owner required final integration after controller PR #1956 landed. That PR merged as `b4800bfe9`; official `main` was then integrated in `007bec8dc`. Its additional controls are isolated to the tribute party/kitchen, Music and the N64 chooser. The NPC runtime and the shared controller navigation match the validated preparation; the earlier unused jump-reset alias cleanup is documented above. The NPC change keeps its own hosted gates and separate PR #1954 merge. Physical controller pairing and the current official enRage DLL are not claimed as verified.

Official integration `007bec8dc` passed 174/174 tests across 24 relevant controller, NPC, input and quest files, full lint, health and documentation checks, and a fresh production build producing 20 world packs with three valid WASM binaries. Read-only comparison found 16/17 rendered-run source hashes identical; the sole difference is the unused reset alias documented above. No legacy LT conversation panel remains; the guide and the shared controls agree.

The subsequent home landing bays merge (#1958, `52d4319c2`) was integrated in `24254d76f`. Its shared app overlay is confined to home-page routes; the NPC runtime, guide and controller paths are unchanged. That combined tree passed 228 tests across 26 files, full lint, documentation and health checks, a production build with 20 world packs and all three WASM validations. Logs are retained in the checker’s `lab/validation/*24254d-node22.*`.
