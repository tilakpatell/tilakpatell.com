# The engines: the numbers and the pictures

The owner, 2026-12-15: “The exhaust and flames of the ships, made ultra photorealistic, like GTA 6 and Cyberpunk, not cartoony … make sure it’s really good and not just saying it’s good.” Before anything was redrawn, every ship was listed and the universe map’s were measured, so each later change is held to numbers. What each kind of engine does is [the engines’ page](../../../architecture/engines.md).

## What is here

- [`2026-12-15-every-ship.md`](2026-12-15-every-ship.md): the table of every ship, old.
- [`inventory.json`](inventory.json): 151 entries read off the code on 2026-12-15 (59 on the universe map, 64 in the galaxy, 28 elsewhere; 24 capital ships; 11 with a guessed engine), each with what draws its exhaust and what lights it, by file and line, and the name matches that catch what is not an engine.
- [`old.json`](old.json): 116 runs, the 58 ships the universe map flies (5 you fly, 53 of its fleet) at Ultra and at Low, each at idle, cruise and boost.
- `old/<hero|fleet>-<kind>-<level>-vacuum.jpg`: a titled sheet a run, five views (close, quarter, side, below, far) by idle, cruise and boost, 16:9 tiles.

## How it was taken

```
npx vite --port 5191
PORT=5191 node scripts/engine-shots.mjs <out> old              # the sheets and the numbers
SHEETS=0 PORT=5191 node scripts/engine-shots.mjs <out> old     # the numbers alone
```

`main` at `05e61316`, headless Chromium on **software GL** (SwiftShader), 1280 × 720, on `scripts/preview/engines.html`: one ship, drawn and lit as the universe map draws it, the map’s post over one sun at the key’s full strength (2.35) and a little even light (0.12) where the map has its sky’s. `scripts/engine-samples.mjs` reads the pixels. The numbers were taken a second time after the hull’s-light measure was corrected (a ring round one bell crossed its neighbours’ mouths); the sheets are the first run’s.

## What it found, at boost

Of 250 bells measured (125 nozzles at two levels):

| what reads as wrong | bells |
| --- | --- |
| a flat disc: the rim within 0.1 of the centre | 135 |
| no steady falloff from centre to middle to rim | 165 |
| white past the lip | 28 |
| bloom reaching over one bell’s width past the lip (the worst 7.47 widths) | 111 |
| the hull beside it takes no light from it | 38 |
| the hull beside it no brighter than 50 m off (of the 46 with hull at both) | 14 |

- **Lights.** The five ships you fly have 28 nozzles between them and the fleet’s 53 have 97. All of them share one pool of point lights (`spaceLight.js`): 4 on Ultra, 1 on Low, and only for the ship you fly. No fleet ship’s engine lights its own hull.
- **The Star Destroyer you fly**, Ultra: its seven bells read 0.98 / 0.96 / 0.95 to 0.99 / 0.97 / 0.97 from centre to rim, with bloom 2.2 to 4.6 bell widths past the lip. Low is the same. The discs are the built stand-in’s own (`shipModelsCore.js`: flat circles in a basic material at 3.3 times white), left drawn over the mounted model’s bells.
- **The fleet’s Star Destroyer**: its shells (`lib/three/imperial.js`) never answer the throttle (idle, cruise and boost are one picture), and on Low it is the far cut, an untextured hull, at any range.
- **Six runs have no nozzle at all** on the stage; 11 ships’ engines are a guess at the middle of the stern, among them an insect soldier, a bird-man and a helicopter.
- **Hull clipping in the sun** was 0% in every run on this stage’s bare sun: what clips on the map is its exposure and the hull’s material, not the engines’ light.

## What it cannot show

Software GL has no GPU: a frame’s milliseconds here say nothing of a real chip (they are in `old.json` only to compare one run with another), bloom and 4K texture detail are drawn badly, and the stage has no sky, so its shade is not the map’s. The galaxy’s ships, the hyperspace ride, the trench, the viewer and the cutscenes are in the inventory and were not staged. The fleet-battle frame chart and every picture at 3,840 px are taken on the owner’s RTX 5090 (`scripts/desktop/proof.mjs`), with the new pictures.
