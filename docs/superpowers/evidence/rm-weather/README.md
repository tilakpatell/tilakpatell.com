# The ten worlds’ weather: old and new, Ultra and Low

Proof for [the ten worlds’ weather is the forecast’s](../../landed/c137/2026-12-15-the-ten-worlds-weather-is-the-forecasts.md): one sheet a world, four frames each, the old build above the new one, Ultra beside Low, all four at the same instant and from the same spot. The instant is one the forecast gives the world the weather its atlas entry describes (`scripts/rm-world-sheets.mjs`’s `SHOWN`, found by `rickmorty/air.js`’s `whenOf`), so the old frames show that same second without weather.

**No sheet is here yet.** Nine were shot on 2026-12-15 before the weather in C-137’s eight places was made to show (the storm sky went white, the painted ground stayed as bright as a fair day, the rain was a hair’s width); they were taken out so no picture here shows a drawing the site no longer makes. The ten are shot again from this change against the `main` it was merged from, and are added to this folder with `numbers.json` and a table of every frame’s draw calls, triangles and frame time: [what is left](../../left/c137/the-curves-worlds-what-the-weather-lane-leaves.md), item 1.

## Make them again

```
npx vite --port 5188 --host 127.0.0.1                      # the new build, this checkout
git worktree add ../main-wt 05e61316 && (cd ../main-wt && ln -s ../tilakpatell.com/node_modules . && npx vite --port 5189 --host 127.0.0.1)
node scripts/rm-world-sheets.mjs --old http://127.0.0.1:5189 --new http://127.0.0.1:5188 --old-name "main 05e61316"
```

One world: name it (`node scripts/rm-world-sheets.mjs pluto …`). A surface frame takes four to seven minutes in software GL and a C-137 frame about one; `--jobs 1` where memory is short (two surface pages at once ran this container out of it). `--sheet-only` lays the sheets out again from the frames already shot.
