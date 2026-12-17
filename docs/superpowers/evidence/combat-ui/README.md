# The combat UI: every fight screen, shot and counted

The combat UX and UI lane’s evidence: what each fight screen on the site shows today, in each state it can be in, and how much of the screen its HUD takes and what that HUD is made of. Data and text only: the pictures are remade by the script and kept on the branch `claude/combat-ui-pictures` (never merged), under `pictures/combat-ui-<date>/`.

## How it is made

`scripts/combat-ui-shots.mjs` opens each fight and walks a fixed, named list of states, shooting each twice without a frame drawn between: once as a player sees it, and once with every part of the HUD’s page hidden (the plate, for the design’s mock-ups to be laid over). With each picture it writes what the page said and the count. Its header says how to run it here and on the owner’s desktop.

The count is `scripts/lib/hud-census.mjs` (pure, tested in `scripts/lib/hud-census.test.mjs`), fed by one reader in the page that writes a row for every element a player can see over the canvas. From those rows it works out:

| column | what it is |
| --- | --- |
| `cover` | the share of the screen the union of the HUD’s boxes covers, on a 4 px grid |
| `mid` | the same share of the middle of the screen (the centred box half as wide and half as tall), where the fight is |
| `cells` | how many cells of a 3 × 3 grid hold HUD |
| `panels` | boxes with a background or a border |
| `texts`, `words` | the separate things that carry words, and how many words |
| `caps`, `icons` | key caps; svg, img and icon elements |
| `sizes`, `faces`, `weights` | distinct type sizes, faces and weights on screen at once |
| `colours` | distinct colours of ink and borders, in bins of 8 steps a channel |
| `min px`, `<11.2` | the smallest type, and how many runs are under the house floor (0.7 rem) |
| `bare` | text drawn over the picture with no glass under it and no shadow |
| `anim` | elements running an animation |

## What is absent

A state that cannot be reached in software GL, or does not exist on `main`, is written in `combat-ui-shots.json` as absent with its reason. Nothing is staged to look like a state it is not.

## The runs

The census of each run is added below as a dated section: its command, the date, and a row a picture.
