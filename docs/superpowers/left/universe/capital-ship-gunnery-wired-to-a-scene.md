# Capital-ship gunnery wired to a scene

2026-12-15, `src/lib/capital/` (`batteries.js`, `bolts.js`, `orders.js`; the map’s entry is in `docs/architecture/universe-fight.md`). The rules are in and tested; nothing reads them yet.

- Every control and every crew member goes through `orders.js`’s `order`: the player’s keys, pad and touch at a station, and the bridge officer’s choices (the deck session’s crew, #2684), so the two drive one ship; the scene steps it with `stepShip` once a frame.
- From the gunnery station, the battery taken by hand is laid from its own mount and arc (`inArc`), fires when `canFire` says so and shows its reload and heat in the world where it can; the lead’s mark (`lead`) is the gunner’s only help.
- The ship’s other batteries fire on the command station’s chosen target under their own control, a few batteries a frame (time-sliced), and point-defence only at fighters.
- Bolts are drawn together, one instanced draw a kind, and each carries a light from the pool the flight already has.
- A hull’s own battery table from its model takes over from `layoutFor` where the model gives one.
- Touch on a supported tablet; phones stay on the Classic site. Multiplayer: what a remote pilot sees of another’s bolts goes through the existing shot messages.

## Started, not finished (2026-12-15, branch `claude/epic-planck-qi89fm`)

Stopped by the owner before its first browser check; committed so the work is not lost. Not merged, no pull request.

- **Written and tested:** `src/components/universe/capitalGuns.js` (pure; `capitalGuns.test.js`, 7 tests). `layoutFor` at the hull's true length, mounts scaled by `MAP_METRE`; a quarter of the batteries crewed a frame in turn (`GUNS.share`), every one cooled every frame; the nearest foe in a battery's arc and in reach (`GUNS.reach`, 3 s of a bolt's flight); point-defence only at fighters (`GUNS.small`, 1.6 map units); `lead` from the mount with the hull's velocity; ion guns hold fire (the map's hunters have no shields to strip). `glows(now, into)` gives each bolt in flight as a light candidate in `lib/three/explosions`' glow shape.
- **Wired, never run in a browser:** `src/components/universe/scene.js`. A bolt pool of the batteries' own (`gunBolts`, galaxy/fx.js's `createBolts`, 96, the Empire's green); `shootBatteries` in the fight step after `powers.frame`; a bolt lands with `hunters.damage` and scores as a power (`powerScored`, `by: 'batteries'`) only if its target is within `shotRadius` of where the lead put it; the bolts' glows appended to the blasts' in `createSpaceLight`'s `blasts.glows` adapter; `gunBolts.update` beside `powerBolts.update`; disposed with it; `__universeDebug.guns()` reads fired, hits, flying and each battery's heat. Nothing goes to other pilots.
- **Next:**
  1. Run `node scripts/capital-guns-shots.mjs <dir> high` and `low` against a dev server. Check that the batteries fire and land, there are no page errors, and the Multiplayer jobs' checks pass.
  2. Ask PBR whether the bolts should go through the film with an HDR emissive strength instead of `toneMapped: false` (galaxy/fx.js's pool is unfilmed).
  3. The frame chart, with and without the batteries.
  4. Docs: a line in `docs/architecture/universe-fight.md` and a landed entry.
  5. Recheck open PRs on `universe/scene.js` before the push.
