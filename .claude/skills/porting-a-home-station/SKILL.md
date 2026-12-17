---
name: porting-a-home-station
description: Use when bringing one of the owner's home stations (Résumé, Contact, the Terminal, or any station on branch claude/hangar-source) onto the built kit in tilakpatell.com, replacing a station that still stands on the shared spine, or when a ported station's bay, words, cast or things to do look wrong in the dock.
---

# Porting a home station onto the kit

## What it is

The owner built six home stations himself (branch `claude/hangar-source` at commit `7cff4296`, never merged). Home, Projects and Experience are ported; Résumé, Contact and the Terminal are not. A port moves his code onto the site's kit **one for one**: his numbers, order and names kept, every change from his said in a comment beside it, his bay grown to a ship's true size, the station's existing people and things to do carried into his rooms, nothing a visitor could do lost. Experience is the closest model to copy: `src/components/universe/places/home/station/experience/`, `home/experience.js`, `home/experienceScene.js` (pull request #3333). The long recipe is `docs/architecture/universe-home-stations.md`, “Porting a station onto the kit”.

## Read first (about 15 minutes)

1. His files: `git show 7cff4296:hangar-source/app/js/stations/<id>.js` (and `<id>_plan.js`, his wings), `git show 7cff4296:hangar-source/<id>/README.md` (his plan in prose: boxes, bay, what each room holds), his pictures `git ls-tree --name-only 7cff4296 hangar-source/<id>/shots/`. Save them under your scratchpad; never merge or copy the branch.
2. Today's station: `home/<id>.js` (its `cast`, `todo`, `lights`), `home/<id>Scene.js`, its parts under `home/<id>/`. List every cast row and todo row: each must still exist after the port.
3. The Experience files above, side by side with his `experience*.js`, to see how each of his calls became the kit's.

## Steps, in the order that kept the branch green

1. **`station/<id>/plan.js` + `plan.test.js`.** Copy Experience's: his boxes (`HB` … ), `HANGAR` exactly as Home's (72 × 104 m under 24, mouth 50 × 16, pads of 21, 9, 9 m), `TURN = Math.PI`, `AT = [0, 0, 0]`, `toDock = ([x, y, z]) => [-x, y, -z]`, `ROOMS`, `DOORS` (all `arch`), `POCKETS`, `BERTH`, `HULL`, `walkMask`, `READS` + `readSpots()` (where every panel and case is read from, its `slot` in `places/homeWords.js`).
2. **`station/<id>/data.js` + test.** Every word from `src/data/` (roles, projects, résumé, profile), never his `content.js`, never typed again.
3. **Rooms, one file per group of his functions, each under 800 lines:** `hangar.js` first (copy Experience's: what stood by a side wall moves out by `HB.x1 − 20`; his lamps hang from the new roof, intensity × (new height / his height)²; nothing on a pad's line), then his rooms, then `exterior.js`; `station.js` last (his `zoneOrder`, `farZones`, `sun` widened over the larger bay).
4. **`station/<id>/station.test.js`.** Copy Experience's: it builds the whole module headless and holds the room order, ≤ 4 spots and ≤ 4 points per rig, every hot's `slot` / `use` / label, nothing on a pad's line, every read spot clear of every block.
5. **`home/<id>.js` as a staged module** (`staged: true`, `berth`, `board`, `screen`, `things` pushing `POCKETS` and `readSpots()`, a dark `grade` per room at his exposures, `lights: []`, its `cast` rows placed in his rooms, its `todo` rows at his things) and **`home/<id>Scene.js`** on `home/station/scene.js` (its `own()` hook steps anything the old scene moved itself, as Experience's docent). Delete the old `home/<id>/` parts nothing imports any more.
6. **Run the places suite and fix the shared tests** that used your station as an example (lamp, plan and dock tests): switch them to a station that still has the old shape, never weaken them.
7. **`scripts/fixtures/station.js`**: your station's row in `STATIONS` (its models by level).
8. Pictures, then docs (step 13 of the recipe), then the five checks.

Commit and push at each green step; the docs gate needs a page changed or a `Docs: none, <why>` line.

## Commands that worked

```bash
# format only the files you wrote, in the repository's style (plain `prettier --write` rewrites everything in double quotes)
npx prettier --single-quote --print-width 250 --write <your files>
npx vitest run src/components/universe/places/home/station/<id> src/components/universe/places
# alone, from his stops, a look (his stop {p, look} is a view ^px,py,pz,lx,ly,lz in his frame)
node scripts/station-check.mjs --small --size 1280x720 --tier high --more "station=<id>" --out lab/<id> --views "^…;^…" --name a,b
# against his pictures: convert his JPGs to <view>.png at 1000x562, same --name
node scripts/station-check.mjs --small --size 1000x562 --tier high --more "station=<id>" --against lab/his-<id> --views "…" --name …
# in the dock at Low, 4K, whoever walks in frame (x, z are the dock's: his (x, z) → (−x, −z); yaw 0 faces into the station, π out to the mouth)
node scripts/home-stations-shots.mjs --tag after --station <id> --quality low --views "" --third --at "bay:0,12,3.1416;…"
node scripts/home-stations-shots.mjs --tag after --station <id> --quality low --film --launch
node scripts/health.mjs --check --skip build
```
A dock run takes 20 to 40 minutes in this container; run it in the background and never two browsers at once (16 GB).

## What went wrong the first time

| Trap | Do instead |
| --- | --- |
| `prettier --write` reformatted untouched files | Format only your files, with the flags above; `git checkout --` anything touched by accident |
| His `cut()` and `slice(…) + '…'` truncate words | Never cut: shrink or wrap (`station/experience/fit.js`'s `fittedPanel`; `fillText(text, x, y, maxWidth)`) |
| His `ctx.act.card(…)` does nothing in the dock: a “Use” prompt that does nothing | Give the panel a `slot` and a read spot, or return the card's words as a string from the hot's function, or set `.userData.hot.use` to a todo row's id |
| His `ctx.camera` is null in the dock | Use the stage's `ctx.eye` (the station's own frame) |
| His GLSL shader pushed `glsl-sites` over budget; only a person raises a budget | Paint the same sum on a canvas (Experience's radar scope) |
| His 2–3 MB GLB assets | Never commit them; reuse a model already under `public/models/`, say so |
| `hull` and `stand` on the module make the map expect your hull | `berth` alone lands ships in his bay; `hull`, `stand` and `universe/homeHull.js`'s row come with the map's side, after the pull request that holds those files |
| A read spot stood inside a dais | The station test holds every stand at least block radius + 0.25 m from every block |
| Shots with the camera facing the wall | Dock yaw 0 faces into the station (−z), π faces the mouth (+z); check one small look first |
| A page naming a file you have not written | `doc-paths` counts it: write the file in the same push |

## How the result is measured

- His pictures beside yours from his stops, counted (`--against`): Experience was 8 to 17 % of pixels apart, mean light within 4 of his.
- The dock at Low in 4K: the ship on pad 01 at its true size against whoever walks; every room; every cast row placed; E answers at every spot.
- Person-sized things in metres against `scripts/scale/rule.mjs` (door 1.9 to 3.5 m, storey, prop, room); anything of his off the ruler goes to the manager with the number, never changed quietly.
- The five checks: `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, `node scripts/docs-check.mjs`.
