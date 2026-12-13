# The boost leaves the sky be

2026-12-09, `claude/beautiful-hopper-ncserv` ([the decision](../../../decisions/2026-12-09-the-boost-leaves-the-sky-be.md), answering [the boost’s look](../../../decisions/2026-12-09-the-boost-look.md)). The owner, of the Starlight shift: “it changes the backgriund color and the objexts move in the sky I do not like that at all. Get rdi fo starlight shift and do engine burb and edge rush”.

`main-and-after.jpg`: the Falcon a second and a half into a full boost, 1280 × 720 at high quality in software GL, shrunk to half. Left, `main` at `94d58671`, with the Starlight shift: the band ahead gone blue and its stars bunched toward the heading. Right, this branch: the band the brown it is at cruise, its stars where they were. `main`’s run drew the Falcon as its built hull (its worktree’s dev server refused the files outside its folder, a 403 each).

## The numbers

The sky’s colour in two boxes clear of the HUD, the planet and the ship (x 40–520 and 800–1240, y 60–300), at cruise and at the boost, as blue over red:

| | upper left, cruise → boost | upper right, cruise → boost |
| --- | --- | --- |
| `main`, with the shift | 0.58 → 0.80 | 0.80 → 1.51 |
| this branch | 0.56 → 0.53 | 0.77 → 0.79 |

The sky still darkens toward the edges as the boost burns: those boxes are 0.59 and 0.42 as bright at the boost as at cruise here (0.72 and 0.59 on `main`, where the shift brightened the sky ahead). That is the Edge rush’s dark corners (`rush.js`’s `RUSH.vignette`, 0.75 at the full, never past 0.85), part of the look the owner kept.

A frame’s draws are as they were: the shift drew nothing of its own.

## Remake it

With this branch’s dev server up (`npx vite --port 5173`), and `main`’s checkout on another (`PORT=5174`):

```bash
node scripts/boost-shots.mjs falcon shots
```

```bash
PORT=5174 node scripts/boost-shots.mjs falcon shots-main
```
