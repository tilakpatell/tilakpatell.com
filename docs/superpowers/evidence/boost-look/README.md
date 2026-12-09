# The boost’s look, before and after

2026-12-09, `claude/beautiful-hopper-ncserv` ([the decision](../../../decisions/2026-12-09-the-boost-look.md)). The owner: “I dont like the acceleration lines when the ship speeds up is there a better way to do this”, and of the six looks shown, “Edge rush and mix with engine rush and starlight. Those are the best”. Of the first video: “Engine burn is a bit to long tho in the video find a good mix”.

`before-after.jpg`, 1280 × 720 shots at high quality in software GL, each held a second and a half into a full boost:

- top left, `main` at `75645ff0`: the streaks. Its checkout drew the Falcon as its built hull, since that dev server refused the files outside its own folder (a 403 each);
- top right, this branch: the edges poured past, the plume white-hot, the far sky gathered blue toward the heading;
- bottom left, the X-wing as its burn lights;
- bottom right, the galaxy (Hoth), boosting: the same Edge rush and Engine burn, its sky not bent.

## The burn’s length

`burn.jpg`: along the top, the X-wing from the side at a full boost, the burn reaching past its cap by 2, 1.2 and 0.8 (`BURN.reach`), so the flame runs 2.55, 1.9 and 1.53 of the ship; below, the X-wing as its burn lights, at 2 (left, the first video’s) and at 0.8 (right). At 2 the flame ran out of the side shot and down past the HUD from behind; at 0.8 it still reads as a burn, about one and a half ships, and the ship stays the thing you look at. The length is a scale on the plume the ship already draws, so the counts below are the same at either.

## The maths, proved

`proofs/Proofs/Boost.lean` proves the bend of the Starlight shift (a cosine stays a cosine, ahead and behind stay put, nothing crosses, it undoes), the tint, the Edge rush’s taps and spectral weights and its still middle, the haze’s bound, the burn’s reach (1.4 < 0.85 × 1.8 < 1.7, and the first was over 2.5), the surge’s shape and its most a frame can move, the rumble under a crash’s and β under three quarters. Proving the tint found a fault the tests had missed: unclamped, its rim went below nothing (−0.15 of a channel at β 0.75), so the tint is held to ±1 now and the light stays between 0.1 and 1.9 of itself.

## The numbers

One frame of a boost on the Falcon at high, counted from just after the scene’s frame to just after the next (`scripts/boost-shots.mjs`):

| | cruise | lighting | boosting | let go |
| --- | --- | --- | --- | --- |
| hung on the camera, `main` | 0 | 2 | 2 | 2 |
| hung on the camera, this branch | 0 | 1 | 1 | 1 |

What hangs on the camera is the boost’s own draws: the streaks and super speed’s lines on `main`, the lines alone here. A whole frame’s calls were 101 / 103 / 71 / 46 on `main` and 99 / 101 / 71 / 47 here. They move with where the ship ends up, and `main`’s triangles drew the built hull, so whole frames are not a like-for-like count. The Edge rush is 10 taps (6 on a small screen) in the grade pass that already ran; the haze and the Starlight shift draw nothing of their own.

The rumble is a trauma for `lib/three/feel.js`, which shakes with its square at 0.09 of a unit at 1. At 0.12 a boost moved the camera 0.0013 of a unit, about 0.07° at the chase’s 1.1: not seen. At 0.25 it is 0.0056 (about 0.3°), and 0.55 as it lights is 0.027 (about 1.4°), under a crash’s 0.9.

## Remake it

With the dev server up (`npx vite --port 5173`):

```bash
node scripts/boost-shots.mjs falcon shots
```

```bash
node scripts/boost-shots.mjs xwing shots
```

The before is the same run against `main`’s checkout on another port (`PORT=5174`). The galaxy’s shot was taken by hand at `/?software=on&quality=high&calibrate=off#/galaxy/hoth`, with `tp-galaxy-intro` set for the visit.
