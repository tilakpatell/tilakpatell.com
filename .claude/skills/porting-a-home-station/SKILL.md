---
name: porting-a-home-station
description: Use when bringing one of the owner's home stations (Résumé, Contact, the Terminal, or any station on branch claude/hangar-source) onto the built kit in tilakpatell.com, replacing a station that still stands on the shared spine, or when a ported station's bay, words, cast or things to do look wrong in the dock.
---

# Porting a home station onto the kit

## Overview

His station (`claude/hangar-source` at `7cff4296`, `hangar-source/app/js/stations/<id>*.js`) is moved onto the site's kit one for one: his numbers, order and names kept, every change from his said in a comment beside it. Home, Projects and Experience are done; copy their shape (`src/components/universe/places/home/station/<id>/`, `home/<id>.js`, `home/<id>Scene.js`). The recipe is `docs/architecture/universe-home-stations.md`, "Porting a station onto the kit", steps 4 to 13; this skill is the order that kept the branch green and the traps.

## Order that kept the branch green

1. `git show 7cff4296:hangar-source/app/js/stations/<id>.js > <scratchpad>/his/<id>.js` (and `_plan`, the wings, `hangar-source/<id>/README.md`). Never merge or copy that branch.
2. `plan.js` (+ test): his boxes, `HANGAR` copied from Home's (72×104×24, mouth 50×16, pads 21/9/9), `TURN = π`, `AT = [0,0,0]`, `ROOMS`, `DOORS` (all `arch`), `POCKETS`, `BERTH`, `HULL`, `readSpots()` for every panel/case the dock reads.
3. `data.js` (+ test): words from `src/data/`, never his `content.js`.
4. Rooms, a file a function group, each < 800 lines: `hangar.js` (Home's bay pattern: side things move out by `HB.x1 − 20`, lamps × `(new/old height)²`), then his rooms, then `exterior.js`; `station.js` last with his `zoneOrder`, `farZones`, `sun`.
5. `station.test.js`: build the whole module headless (see Experience's: stubbed `OffscreenCanvas` and `document.createElement`), assert room order, ≤ 4 spots/points a rig, every hot's `slot`/`use`/label, nothing on a pad's line, every read spot clear of `ctx.blocks` and `walkMask`.
6. `home/<id>.js` staged module + `home/<id>Scene.js` on `station/scene.js`; delete the old `home/<id>/` parts; fix the shared tests that used the station as an example (lamps, plan, dock tests).
7. `scripts/fixtures/station.js` row, then pictures, then docs.

## Commands that worked

```
npx prettier --single-quote --print-width 250 --write <only your new files>
npx vitest run src/components/universe/places/home/station/<id> src/components/universe/places
node scripts/station-check.mjs --small --size 1280x720 --tier high --more "station=<id>" --out lab/<id> --views "^x,y,z,lx,ly,lz;…" --name a,b,…
node scripts/home-stations-shots.mjs --tag look --station <id> --quality low --views "" --small --size 1600x900 --third --at "name:x,z,yaw;…"
```
His stops' `p`/`look` are `^` views in his frame (the fixture is unturned). Dock views are `toDock`: `(x, z) → (−x, −z)`; yaw 0 faces +z (the mouth), π faces into the station.

## Traps

| Trap | Do instead |
| --- | --- |
| Plain `prettier --write` reformats the folder in double quotes | Repo style is `--single-quote --print-width 250`; format only files you wrote; `git checkout` anything it touched by accident |
| His `cut()` / `slice(…)+'…'` truncates words | Never cut: shrink or wrap (`station/experience/fit.js`'s `fittedPanel`, canvas `fillText(…, maxWidth)`) |
| His `ctx.act.card(…)` does nothing in the dock (a "Use" prompt that does nothing) | Give the panel a `slot` (homeWords.js) and a plan read spot, or return the card's words as a string from the hot's fn, or tag `.userData.hot.use` for a thing to do |
| His `ctx.camera` is null in the dock | Use the stage's `ctx.eye` (station frame); compare against `ctx.scene.worldToLocal(g.getWorldPosition(v))` |
| His `rng`, `Builder`, `canvasTex` | `seeded`, `createBuilder`, kit's `canvasTex`; library names (`L.pOlive`, `L.brass`…) exist via `looks.js` |
| His GLB assets (2–3 MB) | Don't commit; reuse a model already under `public/models/…` and say so |
| Adding `hull`/`stand` makes `ownBay()` true and the map expects a hull row | `berth` alone lands ships in his bay; `hull`, `stand` and `universe/homeHull.js`'s `EXTERIORS` row come with the map's side |
| Cast/things to do lost | Carry every `cast` row and `todo` row; give rows his rooms (`at` + dock yaw for placed ones); the scene's `own()` hook steps scene-only extras (a guide, stamps) |
| A read spot inside a dais or a column | `station.test.js` holds every stand ≥ block r + 0.25 from each block |
| doc-paths budget on push | A page may not name a file that doesn't exist yet; write it in the same push |

## Before PR · ready

Look at every picture; list doors, stairs, rails, counters, seats, sign letters and room heights against `scripts/scale/rule.mjs`; Low beside Ultra; the five checks in `CLAUDE.md`.
