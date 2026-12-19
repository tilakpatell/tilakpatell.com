# The saber fight’s bench

Written by `node scripts/saber-bench.mjs --seeds 100` on 2026-12-17: 4400 fights, 100 seeds a row, 4 threads at below-normal priority, 107 s. A fight ends when a side is down or at 150 s (a draw).

The player is a scripted bot with one habit (`src/lib/combat/sevenFormsBots.js`); “reads” is a mind that learns it, “blind” one that does not (`read: false`). Opponent wins and player wins are shares of the row’s fights; “hurt” is the share of the player’s health lost, the mean over the row; parries a minute are the player’s and the opponents’; “longest out” is the longest anyone was out of control (staggered or hit) in any fight of the row, held to 1.6 s; the choices are the minds’ shares of what they chose when they chose.

| level | player | mind | opponent wins | player wins | hurt | length | player parries / min | opponent parries / min | longest out | choices (%) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| easy | parrier | reads | 0 % | 100 % | 5 % | 28 s | 9.0 | 1.7 | 1.61 s | press 38, feint 22, delay 19, punish 9, switch 7, bait 7 |
| easy | parrier | blind | 0 % | 100 % | 1 % | 21 s | 14.8 | 1.5 | 1.61 s | press 94, punish 6 |
| easy | dodger | reads | 0 % | 100 % | 27 % | 65 s | 0.0 | 2.6 | 1.61 s | track 44, feint 19, press 16, punish 13, switch 5, bait 3 |
| easy | dodger | blind | 0 % | 100 % | 14 % | 59 s | 0.0 | 2.0 | 1.61 s | press 89, punish 11 |
| easy | heavy | reads | 1 % | 99 % | 2 % | 31 s | 8.6 | 2.7 | 1.61 s | press 34, delay 21, feint 20, punish 12, switch 9, bait 4 |
| easy | heavy | blind | 0 % | 100 % | 1 % | 24 s | 13.9 | 2.1 | 1.61 s | press 90, punish 10 |
| easy | turtle | reads | 100 % | 0 % | 100 % | 25 s | 1.0 | 0.0 | 1.61 s | press 83, finish 9, switch 7, feint 1 |
| easy | turtle | blind | 100 % | 0 % | 100 % | 26 s | 1.0 | 0.0 | 1.21 s | press 91, finish 9 |
| easy | mixed | reads | 0 % | 100 % | 16 % | 37 s | 4.9 | 2.1 | 1.61 s | feint 38, press 35, punish 10, track 6, bait 5, switch 4, delay 1 |
| easy | mixed | blind | 0 % | 100 % | 17 % | 31 s | 6.9 | 1.6 | 1.61 s | press 91, punish 9 |
| normal | parrier | reads | 2 % | 98 % | 7 % | 31 s | 9.6 | 3.5 | 1.61 s | press 37, delay 34, punish 16, switch 8, feint 3, bait 1 |
| normal | parrier | blind | 0 % | 100 % | 5 % | 25 s | 13.6 | 2.6 | 1.61 s | press 85, punish 15 |
| normal | dodger | reads | 54 % | 39 % | 84 % | 109 s | 0.0 | 5.1 | 1.61 s | track 47, punish 22, press 15, feint 11, switch 3, finish 1 |
| normal | dodger | blind | 39 % | 48 % | 72 % | 111 s | 0.0 | 4.0 | 1.61 s | press 77, punish 22, finish 1 |
| normal | heavy | reads | 53 % | 47 % | 58 % | 36 s | 5.5 | 5.8 | 1.61 s | press 61, punish 24, switch 7, finish 4, delay 3 |
| normal | heavy | blind | 33 % | 67 % | 42 % | 42 s | 6.1 | 4.7 | 1.61 s | press 75, punish 22, finish 3 |
| normal | turtle | reads | 100 % | 0 % | 100 % | 21 s | 0.5 | 0.0 | 1.61 s | press 86, finish 10, switch 4 |
| normal | turtle | blind | 100 % | 0 % | 100 % | 21 s | 0.3 | 0.0 | 1.21 s | press 89, finish 11 |
| normal | mixed | reads | 5 % | 95 % | 36 % | 51 s | 4.8 | 4.0 | 1.62 s | press 37, feint 23, punish 20, track 8, switch 7, delay 4, bait 1 |
| normal | mixed | blind | 5 % | 95 % | 34 % | 41 s | 6.8 | 3.6 | 1.61 s | press 79, punish 20 |
| hard | parrier | reads | 2 % | 98 % | 17 % | 31 s | 10.3 | 5.1 | 1.61 s | press 38, delay 29, punish 24, switch 6, feint 3 |
| hard | parrier | blind | 0 % | 100 % | 13 % | 26 s | 13.6 | 4.0 | 1.61 s | press 79, punish 21 |
| hard | dodger | reads | 97 % | 0 % | 99 % | 82 s | 0.0 | 8.4 | 1.61 s | track 42, punish 29, press 17, feint 7, switch 3, finish 3 |
| hard | dodger | blind | 100 % | 0 % | 100 % | 73 s | 0.0 | 6.9 | 1.61 s | press 68, punish 29, finish 3 |
| hard | heavy | reads | 11 % | 89 % | 23 % | 37 s | 10.5 | 6.5 | 1.61 s | press 36, delay 28, punish 26, switch 7, feint 1, finish 1 |
| hard | heavy | blind | 0 % | 100 % | 13 % | 32 s | 13.9 | 4.2 | 1.61 s | press 77, punish 23 |
| hard | turtle | reads | 100 % | 0 % | 100 % | 24 s | 2.4 | 0.0 | 1.61 s | press 89, finish 8, switch 3 |
| hard | turtle | blind | 100 % | 0 % | 100 % | 24 s | 2.7 | 0.0 | 1.21 s | press 91, finish 9 |
| hard | mixed | reads | 28 % | 72 % | 62 % | 55 s | 5.3 | 6.9 | 2.42 s | press 36, punish 29, feint 14, track 10, switch 6, delay 5, finish 1 |
| hard | mixed | blind | 19 % | 81 % | 52 % | 44 s | 6.9 | 6.2 | 1.61 s | press 69, punish 30, finish 1 |
| outlaw | parrier | reads | 0 % | 100 % | 17 % | 35 s | 9.5 | 6.0 | 1.61 s | press 35, punish 28, delay 26, switch 7, feint 2, track 2 |
| outlaw | parrier | blind | 3 % | 97 % | 18 % | 28 s | 13.1 | 4.6 | 1.61 s | press 75, punish 24 |
| outlaw | dodger | reads | 99 % | 0 % | 100 % | 79 s | 0.0 | 8.9 | 1.61 s | track 40, punish 30, press 17, feint 8, switch 3, finish 3 |
| outlaw | dodger | blind | 98 % | 0 % | 99 % | 79 s | 0.0 | 7.4 | 1.61 s | press 64, punish 33, finish 3 |
| outlaw | heavy | reads | 33 % | 67 % | 43 % | 40 s | 9.0 | 7.2 | 1.61 s | press 40, punish 28, delay 22, switch 6, finish 2, track 1, feint 1 |
| outlaw | heavy | blind | 1 % | 99 % | 15 % | 34 s | 13.1 | 4.6 | 1.61 s | press 73, punish 27 |
| outlaw | turtle | reads | 100 % | 0 % | 100 % | 24 s | 2.4 | 0.0 | 1.61 s | press 88, finish 8, switch 3, track 1, delay 1 |
| outlaw | turtle | blind | 100 % | 0 % | 100 % | 22 s | 2.6 | 0.0 | 1.53 s | press 91, finish 9 |
| outlaw | mixed | reads | 37 % | 63 % | 68 % | 56 s | 5.3 | 7.8 | 1.62 s | press 33, punish 31, track 13, feint 12, switch 5, delay 5, finish 1 |
| outlaw | mixed | blind | 32 % | 68 % | 64 % | 47 s | 6.5 | 6.8 | 1.61 s | press 66, punish 32, finish 2 |
| normal | mixed (3 foes) | reads | 98 % | 0 % | 99 % | 66 s | 5.8 | 2.9 | 1.62 s | press 51, punish 14, switch 12, feint 10, track 9, finish 2, delay 1 |
| normal | mixed (3 foes) | blind | 100 % | 0 % | 100 % | 59 s | 7.1 | 2.2 | 1.61 s | press 83, punish 15, finish 3 |
| hard | mixed (3 foes) | reads | 100 % | 0 % | 100 % | 31 s | 10.9 | 6.4 | 1.77 s | press 51, punish 25, track 8, switch 7, feint 5, finish 3, delay 1 |
| hard | mixed (3 foes) | blind | 100 % | 0 % | 100 % | 28 s | 13.4 | 5.5 | 1.61 s | press 72, punish 25, finish 3 |

## By level, every habit and both minds

| level | hurt | opponent wins |
| --- | --- | --- |
| easy | 28 % | 20 % |
| normal | 54 % | 39 % |
| hard | 58 % | 46 % |
| outlaw | 62 % | 50 % |
