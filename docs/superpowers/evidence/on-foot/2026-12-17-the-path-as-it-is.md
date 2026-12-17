# The path as it is, played and filmed, 2026-12-17

What a visitor gets today from the ship coming down to it lifting off (P1 to P10, [the part of the map](../../../architecture/on-foot.md)), played with a visitor’s own keys and filmed on the game’s clock by `scripts/path-film.mjs`, with what a strip cannot show by eye measured by `scripts/lib/path-film/rules.mjs`. Nothing under `src/` was changed to make it. The lane: characters in the open world (the coordination issue, #3001).

Made in a cloud session: Chromium in software rendering (SwiftShader), 1280 × 720, at Low and at High. Software rendering proves layout, motion and logic only, nothing of the look or of a frame’s cost. The sheets and frames are on the bucket, linked from the reports on #3001; none is committed.

## Ground A: the map’s own walk (development only)

A visitor never reaches this ground: E at a planet on the map flies into the planet’s world page, and the walk beside the ship opens only by the dev hooks (`__universeDebug.startFoot`; the lane’s manager, #3001 comment 7801630016). It was filmed first, on C-137’s planet with the Falcon’s crew, at Low, by `node scripts/path-film.mjs --ground map --quality low`; every sheet is headed “development only”. The report, with its sheets on the bucket, is #3001 comment 7802784383.

| | how | what was found |
| --- | --- | --- |
| P1 | E by hands | a dark descent, a black frame (4.5 to 4.75 s of game time), a pale white-out (5.0 to 5.25 s), a drawn landing card with the ship over it, then a cut at 7.75 s into the planet’s world page |
| P2 | the hook, nothing pressed | landing 3.4 s, out 1.3 s; a black disc over the planet for about 2.9 s of the descent; a passing ship drawn magenta; no ramp or hatch: the crew are already clear of the ship when the camera arrives |
| P3 to P5 | keys | the body moves 25 to 75 ms after a press; the camera low behind the walker, the body cut by the frame’s foot and under the key hints; the head turning 38° to 63° between two frames 1/15 s to 1/8 s apart |
| P6 | the hook to 2.2 m, then keys | a prompt on approach; held Alt offers talk, greet and challenge, each answered by a line of text |
| P7 | keys | the lock at 32.8 m; the first trooper down about 10 s after the first press; across 16 s the walker took no hit |
| P8 | — | absent |
| P9, P10 | keys | re-run: the first walk back stopped 37.7 m short of the ship (the script’s span, not the game) |

The slide, float, stride and camera distance of the first run are not given: the planet moves along its orbit under the walker, and the probe’s frame did not move with it until the fix in the same pull request.
