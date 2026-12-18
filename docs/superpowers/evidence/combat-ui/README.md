# The combat UI: every fight screen, shot and counted

The combat UX and UI lane’s evidence: what each fight screen on the site shows today, in each state it can be in, and how much of the screen its HUD takes and what that HUD is made of. Data and text only: the pictures are remade by the script and kept on the branch `claude/combat-ui-pictures` (never merged), under `pictures/combat-ui-<date>/`.

## How it is made

`scripts/combat-ui-shots.mjs` opens each fight and walks a fixed, named list of states, shooting each twice without a frame drawn between: once as a player sees it, and once with every part of the HUD’s page hidden (the plate, for the design’s mock-ups to be laid over). With each picture it writes what the page said and the count. Its header says how to run it here and on the owner’s desktop.

The flight screen’s give-way in motion is the surface `flight-giveway` (`scripts/lib/combat-ui/surfaces/flight-giveway.mjs`): on the runner’s stepped clock (`ctx.strip`), six frames at 0, 50, 100, 150, 250 and 400 ms and the frame after, of a fight beginning, a crew’s line said in it and a fight ending; then the same with the page preferring reduced motion, where every frame must be the same: a cut.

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

Each row also carries five plain fields, for the lanes that read the rows themselves: `role` (its ARIA role), `hit` (the box a press reaches, when a `.hit-pad` reaches past the drawing), `parent` (the row it sits in, so nesting is read, not guessed from geometry), `borderRadius` and `borderStyle`. From them `combat-ui-shots.json` adds `hitPads` (rows whose press reaches past their drawing) and `depth` (the deepest nesting on screen).

The runner's hold also steps the page's clock (`scripts/lib/combat-ui/page.mjs`'s `step`): held, `performance.now()` reads the held time, and `step(ms)` runs the queued frames on by milliseconds, each with its time, the HUD's CSS animations moved with it. A surface shoots a strip with `ctx.strip(state, cause, [0, 50, 100, 150, 250, 400])`: pictures `<state>-t000` to `-t400`, 0 being the cause's last frame. Timers (`setTimeout`) still run on the wall's time.

## What is absent

A state that cannot be reached in software GL, or does not exist on `main`, is written in `combat-ui-shots.json` as absent with its reason. Nothing is staged to look like a state it is not.

## The runs

The census of each run is added below as a dated section: its command, the date, and a row a picture. Another builder of the lane adds a dated file of its own beside this README.

### 2026-12-17: flight, 1920 × 1080, Low, software GL

```
node scripts/combat-ui-shots.mjs --serve --surfaces flight --sizes 1920x1080 --out lab/combat-ui-shots
```

Made in the cloud container, in software GL, which shows layout and behaviour, never looks or a frame’s time. 34 pictures, each with its plate, about 50 minutes. The eight `seat-` states were shot again the same day (`--only seat-`): on the first pass they were shot from behind, the view still the chase’s (V pressed before the pose, and too few frames stepped for the view to change); their rows here are the second pass’s, the view the cockpit’s. Every plate held its picture’s frame (the frame counter was the same before the picture and after its plate). The sight’s reticle, drawn in the scene itself, is in every plate (no dev hook turns it off); in 14 plates the pick’s mark, the lead pip, a hit’s ticks or the missile ring are there too, and the report names which. Each state is shot once its check holds (the mark on the page, the ship’s state), except `power-on`, `power-cooling` and `power-refused`, shot after the press and the wait with no check that the tile changed; the next run should check them. The pictures, the plates, the sheet (`flight-1920x1080.webp`) and the report are on `claude/combat-ui-pictures`, under `pictures/combat-ui-2026-12-17/`.

| state | cover | mid | cells | panels | texts | words | caps | icons | sizes | faces | weights | colours | min px | <11.2 | bare | anim |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chase-rest-quiet | 2.0% | 0.0% | 5 | 18 | 14 | 16 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| chase-pack-arriving | 2.1% | 0.0% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| chase-pick-far | 2.0% | 0.0% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| chase-pick-near | 2.1% | 0.0% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| chase-now | 2.1% | 0.0% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| chase-hit | 3.6% | 0.0% | 6 | 37 | 33 | 38 | 12 | 7 | 5 | 2 | 4 | 8 | 11.2 | 0 | 5 | 0 |
| chase-kill | 4.4% | 0.0% | 6 | 42 | 35 | 42 | 12 | 8 | 6 | 2 | 4 | 8 | 11.2 | 0 | 5 | 0 |
| chase-pick-behind | 2.2% | 0.0% | 6 | 19 | 18 | 22 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 3 | 0 |
| seat-rest-quiet | 2.0% | 0.9% | 5 | 18 | 14 | 16 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| seat-pack-arriving | 2.1% | 0.9% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| seat-pick-far | 2.0% | 1.0% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| seat-pick-near | 2.1% | 1.2% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| seat-now | 2.1% | 1.2% | 5 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| seat-hit | 3.5% | 1.2% | 6 | 37 | 33 | 38 | 12 | 7 | 5 | 2 | 4 | 8 | 11.2 | 0 | 5 | 0 |
| seat-kill | 4.3% | 0.9% | 6 | 42 | 33 | 39 | 12 | 8 | 6 | 2 | 4 | 8 | 11.2 | 0 | 5 | 0 |
| seat-pick-behind | 2.1% | 0.9% | 6 | 19 | 16 | 19 | 2 | 4 | 5 | 2 | 4 | 7 | 11.2 | 0 | 3 | 0 |
| chase-friend-picked | 2.2% | 0.0% | 5 | 19 | 18 | 21 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 3 | 0 |
| chase-heavy-acquiring | 2.2% | 0.0% | 5 | 19 | 18 | 22 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 3 | 0 |
| chase-heavy-locked | 2.2% | 0.0% | 5 | 19 | 18 | 22 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 3 | 0 |
| missile-warning | 2.6% | 1.7% | 5 | 20 | 21 | 29 | 2 | 4 | 5 | 2 | 4 | 11 | 11.2 | 0 | 4 | 0 |
| missile-shaken-off | 2.5% | 1.0% | 5 | 20 | 19 | 25 | 2 | 4 | 5 | 2 | 4 | 10 | 11.2 | 0 | 3 | 0 |
| shields-60 | 2.2% | 0.0% | 5 | 22 | 20 | 23 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 7 | 0 |
| shields-30 | 2.2% | 0.0% | 5 | 22 | 20 | 23 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 7 | 0 |
| shields-15 | 2.2% | 0.0% | 5 | 22 | 20 | 23 | 2 | 4 | 5 | 2 | 4 | 8 | 11.2 | 0 | 7 | 1 |
| systems-hurt | 2.8% | 0.0% | 5 | 25 | 24 | 29 | 3 | 4 | 5 | 2 | 4 | 10 | 11.2 | 0 | 7 | 1 |
| power-ready | 2.8% | 0.0% | 5 | 25 | 24 | 31 | 3 | 4 | 5 | 2 | 4 | 10 | 11.2 | 0 | 7 | 0 |
| power-on | 2.8% | 0.0% | 5 | 25 | 24 | 31 | 3 | 4 | 5 | 2 | 4 | 10 | 11.2 | 0 | 7 | 0 |
| power-cooling | 2.6% | 0.0% | 5 | 21 | 19 | 25 | 3 | 4 | 5 | 2 | 4 | 9 | 11.2 | 0 | 3 | 0 |
| power-refused | 2.6% | 0.0% | 5 | 21 | 19 | 25 | 3 | 4 | 5 | 2 | 4 | 9 | 11.2 | 0 | 3 | 0 |
| wanted | 2.6% | 0.0% | 5 | 21 | 19 | 25 | 3 | 4 | 5 | 2 | 4 | 9 | 11.2 | 0 | 3 | 0 |
| hold-panel | 2.6% | 0.0% | 5 | 21 | 19 | 25 | 3 | 4 | 5 | 2 | 4 | 9 | 11.2 | 0 | 3 | 0 |
| destroyed | 1.7% | 0.0% | 2 | 12 | 8 | 18 | 2 | 3 | 6 | 2 | 2 | 6 | 11.2 | 0 | 0 | 0 |
| coming-back | 1.9% | 0.0% | 5 | 16 | 17 | 25 | 2 | 3 | 5 | 2 | 3 | 9 | 11 | 2 | 5 | 0 |
| pad-in-use | 2.4% | 0.0% | 5 | 20 | 19 | 24 | 3 | 4 | 6 | 2 | 4 | 10 | 11.2 | 0 | 3 | 0 |

Absent, each with its reason as the script wrote it:

- first-flight-hint: the opener saves the intro and the tour as seen (tp-intro, tp-tour), and no first-flight hint was on the page
- chase-weak-spot: firing on a TIE held on the nose for 400 frames never put data-crit on the reticle
- seat-weak-spot: firing on a TIE held on the nose for 400 frames never put data-crit on the reticle
- hit-on-you-arc: a TIE rammed into the nose six times put no hit arc up
- comms-speaking: no dev hook says a line into the comms card (the map’s `lines` event has none), and none was speaking
- jump-mark-lit: the nose at the far rim pose is on no star, and no jump mark came up

Owed: the same surface at 3840 × 2160 and 1920 × 1080 on the owner’s RTX 5090, at Ultra and at Low (`scripts/combat-ui-shots.mjs`’s header has the two commands). The desktop’s runner was stopped for repair on 2026-12-17, so those pictures are owed, not taken.
