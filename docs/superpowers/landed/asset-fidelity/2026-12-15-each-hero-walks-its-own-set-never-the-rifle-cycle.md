# Each hero walks its own set, never the rifle cycle

**Each hero walks its own set, never the rifle cycle** (2026-12-15, `claude/hero-r2-anims`, carrying `claude/hero-locomotion`'s unarmed stances). The owner, 15 Dec: "darth vader is holding a gun". The humanoid pack's walk and run are the game's rifle cycles (`C_HM_Rifle_*`), and its jump is a pistol jump. Every figure that had no clips of its own walked like that, and so did a hero's other cuts.

- `src/lib/three/walrusSets/stance.js`: the unarmed stances (`UNARMED`: `u`, `u-f`, `u-han`, `u-iden`, `u-luke`, from the game's `Loco_Unarmed_*`, `HanSolo_Unarmed_*`, `Iden_Unarmed_*` and `C_Luke_Stand_Unarmed_*`). Also `locomotionFor(kind, weaponClass, pack)`, which matches a hero's other cuts by their pack, so Luke on Hoth or the second Obi-Wan walk as the hero does. Also `borrowsOf` (the game made one unarmed jump on this rig, `Iden_Unarmed_Jump`, and every empty-handed stance borrows it from `clips-stance-u-iden.glb`), and the hand check `holdOf(source)` / `holdsFor(key)`.
- `src/lib/three/walrusStance.js`: `withStance(fig, { rest })`. A figure takes its rest stance as it lands, at every level (a few hundred KB). A request for `'humanoid'` (a gun put away, or `gunplay.js`'s saber, which has no weapon class) goes back to the rest stance, never the rifle cycle. `'own'` keeps a hero's own pack.
- `src/components/universe/footFigures.js`: passes `rest: locomotionFor(spec.id ?? spec.pack, null, spec.pack)`. This is one line in the on-foot lane's file, and the lane was told on #2686. `gunplay.js` is unchanged, because its `'humanoid'` now lands on the rest stance.
- `scripts/hero-clips.mjs` (`--check`, `--json`): the hand check on the published packs. It reads the public bucket by `galaxyAssets.json`'s hashes. For each of the 56 walrus figures in `lib/cast/bodies.js`, it lists the game clip behind idle, walk, run and jump, and what that clip's hands hold.

**Measured** (`node scripts/hero-clips.mjs`, the packs as published on 2026-12-15):

| | before (main) | after |
| --- | --- | --- |
| idle, walk or run holding a gun the hands don't carry (empty-handed) | 43 of 56 figures (the rifle walk and run) | 0 |
| hero cuts walking the generic set under their hero's idle (lukehoth, lukefarmboy, lukeyavin, obiwan2, obiwan3, anakin2, anakin3, maullegs, dooku2, dooku3) | 10 | 0 (their hero's own) |
| jump with a pistol in empty hands | 48 | 0 (`Iden_Unarmed_Jump`) |

The seven heroes whose packs carry their own idle, walk, run and jump play the game's `L_/C_/A_<Hero>_*` clips. Vader's are `L_Vader_Stand_IdleLoop_01`, `C_Vader_Stand_Walk_Fwd_01`, `C_Vader_Stand_Run_Fwd_03` and `A_Vader_Jump_Fwd_01`. The others are Luke, Anakin, Obi-Wan, Dooku, Maul and Palpatine, with Palpatine's walk his `TinySteps`. Han walks his own unarmed set, Iden hers, Leia and the other women the woman's (`Loco_Unarmed_Hannah_*`), and everyone else the man's (`Loco_Unarmed_Pac_*`).

**The mannequin.** All 56 walrus bodies were checked: 55 are in `galaxyAssets.json` and answer 200 on `assets.tilakpatell.com` (a HEAD by hash), and Iden's plain cut ships in the repo. The on-foot lane's mannequin was its own dev server with no `VITE_ASSET_BASE`, where the git-ignored crew bodies return 404. There is nothing to fix on the site.

**Proof is by numbers, not pictures.** The proof is the table above and the tests (`walrusStance.test.js`, `walrusSets/stance.test.js`). This session rendered no picture of the cast. The re-shot cast sheet is left: `docs/superpowers/left/asset-fidelity/hero-clips-cast-sheet.md`.
