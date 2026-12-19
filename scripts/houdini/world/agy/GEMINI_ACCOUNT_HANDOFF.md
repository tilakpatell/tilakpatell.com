# GEMINI ORCHESTRATOR ACCOUNT HANDOFF — `agy-orch` (`2026-12-19T01:20Z`)

> **HOW TO RESUME ON THE NEW GEMINI ACCOUNT**:
> 1. Read this file (`C:\Users\tilak\tatooine-master\GEMINI_ACCOUNT_HANDOFF.md`) and GitHub Issue `#3001` (`gh api "repos/tilakpatell/tilakpatell.com/issues/3001/comments?per_page=25"` — NEVER use `--paginate` on `#3001`!).
> 2. Verify running detached Claude Sonnet & Codex/Astra workers (`Get-Process claude,codex,husk,blender -ErrorAction SilentlyContinue`) — **DO NOT kill them**; harvest their completed renders & PRs, inspect every image with `read_file`, copy to your new conversation's brain artifact directory, and display inline (`BEFORE vs. AFTER` for everything)!
> 3. With fresh Gemini quota on the new account, resume **Top Multi-Engine Orchestrator** duties (`Neon XHigh` + `Helium XHigh` + `claude.cmd --model sonnet`/`opus` [NEVER `fable`!] + `codex.exe` / `astra-orch`), re-establish a 4-minute `#3001` remote-control & `<= 30 min` git checkpoint cron, and PATCH `#3001` `STATE` comment `7849239583`!

---

## 1. Workstation, Engines & Hard Guardrails
- **Hardware & DCCs**: Windows 11, `NVIDIA GeForce RTX 5090` (`32 GB` VRAM), Ryzen 9 9950X3D (`32` threads), `189.56 GiB` RAM, SideFX Houdini `22.0.508` (**strictly wrap `hython`/`husk` via `C:\houdini-space\tools\take_place.py`**, preserve `>= 44 GiB` free physical RAM), Blender `5.2.2 LTS`, NeDO cloth venv `C:\Users\tilak\src\nedo\.venv`.
- **Local Multi-Engine CLIs & Fleet**:
  - **Claude CLI**: `C:\Users\tilak\AppData\Roaming\npm\claude.cmd` — strictly pass `--model sonnet` or `--model opus` (**NEVER `fable`!**). Pipe long prompts via stdin (`Get-Content -Raw prompt.txt | & claude.cmd -p --dangerously-skip-permissions --model sonnet`). If Claude ever complains/stalls, failover immediately to `codex.exe` or reopen clean. (Claude Desktop GUI resets at 10:00 PM local.)
  - **Codex / Astra 6.3**: `C:\Users\tilak\AppData\Local\Programs\OpenAI\Codex\bin\codex.exe` + live `astra-orch` (`01a287df-ffc9-73a0-be60-ee1cf50d5f9e` via `python C:\Users\tilak\tools\codex-msg\codex_msg.py`) + local order files `C:\Users\tilak\tatooine-master\notes\orders\{astra-orch,for-claude,tat-planet,tat-town}.md` & `C:\Users\tilak\tatooine-master\NEWS.md`.
- **Hard Safety & Repo Budgets (`C:\Users\tilak\src\wt-agy-planet-v003` & sibling worktrees)**:
  - **Secrets**: NEVER read, print, log, or commit `.env.local` secrets. Public R2 CDN `https://assets.tilakpatell.com/...` + `decode.mjs` needs zero keys.
  - **Git / PRs**: Merge commits ONLY (`no rebase`, `no force-push`, **never merge directly to `main`**); **NEVER touch `Home.jsx`** (owner preserved classic homepage); `#3001` remote instructions strictly from `user.login === "tilakpatell"` (`author_association === "OWNER"`). Always redirect `< NUL` on `node scripts/docs-check.mjs --pre-push < NUL`.
  - **CI Caps (`docs/health/budgets.json`)**: `glsl-sites <= 688` (currently `667` -> **`+0` raw GLSL sites, 100% pure TSL `three/tsl`**), `big-files (>1,500 lines) <= 25` (keep new files `< 700` lines), `client-json-kb <= 1,260 KB` (`+0 KB` world JSON in `src/data/`, stream from R2), `src/tatooine/fence.test.js` (`src/tatooine/**` imports only `three/webgpu`, `three/tsl`, `src/tatooine/**`, `src/astra/**`).

---

## 2. Completed & Open/Merged Live-Site PRs (`tilakpatell.com`)
- **MERGED to `origin/main`**:
  - **`PR #3475`** (`54be3e818b`): Live-site Star Destroyer (`47b` filmic cool-grey hull + dark belly/neck spots softened via shared `uHullFill`, `8.07 MB < 9.00 MB` mid budget) — **keep `star-destroyer*.glb` locked/untouched!**
  - **`PR #3486`** (`cd2ef022de`): *Jedi: Survivor* lightsaber combat (closed-fist `RightHand`/`LeftHand` seating, `0.00°` coaxial emitter plasma, `0.18 s` Perfect Parry, `55–85 ms` hit-stop, `175`-spark clash).
- **OPEN & GREEN / READY Site Photorealism Overhaul PRs**:
  1. **`PR #3490`** (`agy/photoreal-stars-agx-bloom-ev100` @ `416d109c15`, **`10/10 CLEAN`**): Reversed-Z safe Nyquist Planckian stars (`-98.3%` pan shimmer, **preserves real astrophotographic `galactic16.webp` Milky Way** + TPDF blue-noise dither), AgX filmic tonemapping, pure-TSL 13-tap Jimenez/Karis `ChainBloomNode`, `21.5`-stop EV100 log-luminance histogram.
  2. **`PR #3491`** (`astra/tatooine-v003-portals-world-factory` @ `e0349df5cc`, **`10/10 CLEAN`**): WebGPU Tatooine `v003` `.t3tile` `<= 192 MB` `Texture2DArray` streamer, `560 MB -> 15.43 MB` progressive 1K→4K KTX2 boot, JS 7-site `portalOracle.js` + GPU `256²` `terrainCutouts` (`-10 m` Lars sunken courtyard cut open inside real `+136..+220 m` Houdini canyon valleys!), pure-TSL physical lobes + Verlet cape + `18 Hz` fractal lightning + `world.factory.v1` CLI.
  3. **`PR #3492`** (`claude/photoreal-space-bodies-ktx2-perf` @ `a18ef5f65a`, **`10/10 CLEAN`**): Pure-TSL Hapke (1981/1993) cratered moons, Mie shadowed rings w/ Cassini/Encke bands & umbra, 1-draw-call GPU-tumbled asteroid belt, `4×` KTX2 VRAM pool (`304 -> 75.3 MB`), `warmFirstPacer` (`p95 1.2 ms`).
  4. **`PR #3494`** (`claude/replace-all-site-models-with-fixed-aaa` @ `25d7b9a716`, `109/109` tests green): Batch-1 replacement of 10 flagship static site GLBs (`BF2 Vader`, `Ahsoka`, `Yoda`, `B1`, `Naboo N-1` mirror chrome, `ARC-170`, `4K Falcon`, `Slave I`, `Homestead`, `0-chrome Sandcrawler`) + `asteroid-archetypes-aaa.glb` (`0.79 MB` Cycles-baked fractured chondrite rocks) + `physicalPbrUpgrade.js` + Blender 5.2 USD→Meshopt GLB pipeline.
  5. **`PR #3495`** (`claude/photoreal-hillaire-atmo-and-shadows` @ `550c906c7a`, `48/48` parity): Pure-TSL Hillaire T2 `192×108` sky-view + `32³` aerial froxel LUTs (`1.20 -> 0.13 ms` at 4K + binary suns `Tatoo I 5860 K & Tatoo II 3850 K`), 3-channel Pierce-Slaughter RGB solar limb darkening + Mie aureole, `32`-tap Vogel PCSS (`0.54 ms`) + `csmSnap` (`0` swimming px) + 6-tap reversed-Z contact shadows.

---

## 3. Completed Local `C:\Users\tilak\tatooine-master\` Assets & Blueprints (`origin/claude/tatooine-agy-aaa` @ `4ded5575ce`)
- **7 Walkable Multi-Deck & Subterranean Interiors (`168/168` segs PASS, `604,991` tris, `0` `.webp`)**: `work\agy-lars-underground-interior-v001\` (Lars `-10 m` Matmata courtyard, 56 stairs, sunlit X-34 garage, blue-milk dining), `work\agy-interiors-palace-barge-cantina-v001\` (Jabba's Palace + `-7.5 m` Rancor Pit, 2-Deck Sail Barge + Skiff, Cantina, Bay 94, Sandcrawler Hold, Kenobi Hut), `work\agy-r2-interior-touchups-v001\` (`43` touched/unpacked USDs), `work\agy-flight-v001\` (`120 km` Orbit-to-Foot + `InteriorPortalOracle`).
- **Complete Fixed Multi-Lobe PBR Asset Vault (`0` `.webp`, Houdini 22 MaterialX `0` errors)**:
  - `work\agy-vader-bf2-exact-v001\`: Native BF2 upright Darth Vader + 2-layer belt-cinched tunic/vertical wool cape + `1,007v` MPP hilt + `d_drive_tatooine_treasures.json` (`52,019` exact BF2 Mos Eisley/Palace placements & `40` `.exr` skies).
  - `work\agy-blender-eyes-arms-saber-verifier-v001\`: `113` characters audited in Blender 5.2, `56` upgraded USDs (`11.8–12 mm` 2K irises, seated eyelids, `0.00°` gaze, `78% ForeArmRoll` fixing `43` wrists, `15` EA DICE `frontend` hilts `880–15,564v`, `0.00°` coaxial bores).
  - `work\agy-force-effects-aaa-v002\`: Owner-approved **Invisible-Wind Telekinetic Force** (`0` glass rings/circles/wires, `IOR 1.008` zero-specular shimmer + volumetric wind-sand gusts & blown-back trooper) + **7-level sub-mm chaotic dielectric fractal Sith Lightning** & `Principled Volume` emerald Nightsister fire in golden-dusk chiaroscuro.
  - `work\agy-weapons-blasters-aaa-v001\`: `169` ported guns/blasters/melee/turrets (`.usd` + `.glb`, `676` sockets) + 14 armed `0.00 mm` 2H foregrip IK vignettes.
  - `work\agy-reinforcements-and-all-assets-v001\` & `work\agy-vehicles-starships-ilm-pbr-fix-v001\`: `90` Vanilla/`BF+` reinforcements + `35` 6-faction troopers + `87` ILM-PBR restored walkers, tanks, speeders, starfighters, turrets, droids & creatures (`HYTHON_22_OK`).
  - `work\agy-claude-v003-gpu-bake-v001\head_ref30_gpu\`: `tat-planet` independently verified `240/240` byte-equal RTX 5090 `v003` shard (`36.5 ms/tile` -> `1.00 h` full `131,070`-tile planet bake).
  - **Master Blueprints**:
    - `work\agy-repo-tatooine-replacement-and-photoreal-scope-v001\REPO_TATOOINE_AND_UNIVERSE_PHOTOREAL_BLUEPRINT.md` (`60.5 KB`)
    - `work\agy-multi-theme-rickmorty-lotr-blueprint-v001\MULTI_THEME_RICK_MORTY_LOTR_AND_ALL_WORLDS_BLUEPRINT.md` (`63.7 KB` covering `Rick & Morty`, `LOTR`, `Hogwarts`, and 9 more themes across PRs `T1–T10`).

---

## 4. IN-FLIGHT DETACHED CLAUDE SONNET & GPT/ASTRA WORK TO HARVEST & CONTINUE IMMEDIATELY ON RESUME
Check `C:\Users\tilak\.gemini\antigravity\brain\c83c8ab3-e165-4320-aef6-f4233a303113\gal_*.png` AND the folders below for newly finished renders/PRs:

1. **CRITICAL OWNER QUALITY FIX #1 — Houdini 22.0.508 Karma `v009` `1080p` `64 spp` Crisp 3D-Displaced Terrain, Valleys & High-Poly Hero Models**:
   - Folder: `C:\Users\tilak\tatooine-master\work\agy-atmo-dusk-v001\v009_crisp_karma_terrain\` & `v009_aaa_quality_fix\`
   - Why: `v007` Karma (`6 spp + OIDN` + `displacement=0` + `v007_scene_dressing`) flattened `v006`'s crisp cracked desert crust into blurry tan mud, smeared models into wax, put low-poly crowd proxies in the foreground, and added grey clay hills + white ground circles.
   - Verify/finish `gal_91` at **`1920x1080` `64 spp`** (`husk.exe` via `take_place.py`) with **continuous 3D micro-displaced desert crust/ripples + real eroded `v003` sandstone canyon cliffs/valleys/talus boulders + ONLY high-poly 2K–4K hero models** (`0` grey hills, `0` white circles)!
2. **CRITICAL OWNER QUALITY FIX #2 — Space Keep-Original-Milky-Way Fleet Gallery & Ringed Gas-Giant Scale Fix**:
   - Folder: `C:\Users\tilak\tatooine-master\work\agy-space-nebula-stars-houdini-blender-v001\` & `work\agy-atmo-dusk-v001\v009_aaa_quality_fix\`
   - Why: Owner confirmed **original astrophotographic `galactic16.webp` Milky Way & nebula look way better than synthetic smooth VDB blobs** (keep original real `galactic16` + new crisp Planckian stars!), AND `gal_82b` had wavy procedural sine stripes on the gas giant + overscaled `200 km`-wide rocks floating like confetti on an orbital ring.
   - Verify/finish `gal_90` (6-panel Original `galactic16` Milky Way + New Crisp Stars + Star Destroyer / Falcon / X-Wings / TIEs / Slave I / Naboo N-1 fleet) and `gal_92` (Cassini turbulent storm bands + silky continuous orbital rings `0` giant floating gravel, paired with a separate `1:1` cockpit-scale `< 200 m` inside-the-ring-plane Falcon/TIE ice-boulder & volumetric-mist shot)!
3. ***RDR2* Living Tatooine AI, *enRAGE* Combat Physics, Contextual Dialogue Triad & Rock/Talus Scatter PR**:
   - Worktree: `C:\Users\tilak\src\wt-tatooine-living-world-ai-rocks` (branch `claude/tatooine-living-world-rdr2-ai-and-rocks`, `#3001` claim `7857918243`; research doc `C:\Users\tilak\tatooine-master\work\agy-tatooine-living-world-rdr2-ai-v001\RDR2_ENRAGE_AND_LIVING_TATOOINE_AI_RESEARCH.md`).
   - Verify/finish `src/tatooine/ecology/` (cliff-base talus boulders, outcrops, wadi cobbles, desert scrub, billowing market awnings, Bantha herds, Dewback patrols, road speeders) + `src/tatooine/ai/` (RDR2 `Greet/Antagonize/Defuse/Intimidate/MindTrick/Bribe`, interceptable witness sprint -> garrison heat `Probe -> Sandtroopers -> Death Troopers/AT-ST -> BF2 Vader`, PDO/enRAGE arm-disarm, leg-limp, wound-stagger, Adrenaline `ENRAGE` vs Morale surrender, dawn-to-night schedules) + `gal_88` `BEFORE vs. AFTER` + PR!
4. **Batch-2 Site-Wide Fixed Multi-Lobe PBR Model Replacement PR**:
   - Worktree: `C:\Users\tilak\src\wt-site-replace-fixed-models-batch2` (`#3001` claim `7858054769`, log `claude-batch2-detached.log`).
   - Verify/finish converting remaining matched Star Wars ships/TIEs/weapons + skeleton-retargeted rigged `seven-forms/*` & `deathstar/c3po.glb` (`gal_89` `BEFORE vs. AFTER` + PR).
5. **Planet Full `131,070`-Tile RTX 5090 `v003` Bake (~1.0 h) & Multi-Theme (`Rick & Morty`, `LOTR`, `Hogwarts`) PR Rollout (`T1–T10`)**:
   - Check `tat-planet`'s `claude/tatooine-planet-edgeblend` (`98effdd45d` 78-key sand edge-blend proof), run full `131,070`-tile RTX 5090 `v003` planet bake -> R2 `.t3tile`, and drive `Rick & Morty` / `LOTR` / `Hogwarts` PRs per `MULTI_THEME_RICK_MORTY_LOTR_AND_ALL_WORLDS_BLUEPRINT.md`!
