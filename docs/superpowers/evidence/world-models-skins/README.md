# World models' skins and rigs, 2026-12-15

Rendered by `scripts/glb-shot.mjs` (headless Chromium, the room light and a sun, ACES), each file as it is served.

- `vehicle-truck-before-after.jpg`, `prop-hourglass-before-after.jpg`, `creature-horse-before-after.jpg`: top, the file on `main` (its colour a flat value or a palette); bottom, with its skin (`scripts/model-skins.mjs`): the same colours through a scan's surface, its normal and roughness.
- `rigs-in-motion.jpg`: Dex, Jabba, the dementor and Mrs Norris (`scripts/auto-rig.mjs`): front and side a quarter into `move`, then a third into `idle`, then the still file before.
- `bind-pose-worst-scores.jpg`: the rigs `scripts/skin-pose-check.mjs` scores worst, mid-clip (Mauler's `charge`, Eve's `fly`, Thor's `run`, the rebel pilot's `run`): whole, the score from capes and hair.
- `space-kit-before-after.jpg`: the space kit (`public/kit/space/`), each pair the file on `main` and then skinned: the rover, a planet (its dark rock stone, its seams and haze smooth), a house, Finn's mech (its rig kept).
- `middle-earth-before-after.jpg`: Minas Tirith and Orthanc (`public/models/sketchfab/`), each the file on `main` in a flat clay (it had no material: the world painted it one colour) and then skinned, in the stone colour its world paints it: the white city's dressed stone, the tower's black rock.
