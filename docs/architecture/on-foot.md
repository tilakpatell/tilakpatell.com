# Architecture: On foot: the character from landing to lift-off

What a character does in the world from the moment the ship lands to the moment it lifts: the way out of the ship, walking and running on real ground, meeting people, fighting on foot, going back aboard, leaving. The lane is “characters in the open world” (the owner, #3001 comment 7800686162); its open work is on the coordination issue, #3001. The path is named in ten steps, P1 to P10, which every lane keeps:

| | the step |
| --- | --- |
| P1 | approach and touchdown |
| P2 | the way out |
| P3 | the first steps |
| P4 | moving |
| P5 | looking |
| P6 | meeting |
| P7 | fighting |
| P8 | the duel’s door |
| P9 | going back aboard |
| P10 | lift-off |

The code that plays each step is mapped where it lives (the universe map’s ground in [the universe map](universe.md) and [its people](universe-cast.md), a generated planet’s walk in [the planet flight](planet-flight.md), a station’s dock in [a home station’s bay](universe-bay.md), Tatooine in [its part](tatooine.md)); this part holds what films and measures the path across all of them. What the path is today, step by step, is [the film’s record](../superpowers/evidence/on-foot/2026-12-17-the-path-as-it-is.md).

## Where things live

### The character

- `src/character/` — the one character every ground adopts, written new and importing nothing but three.js ([the design](../superpowers/specs/2026-12-17-one-character-from-landing-to-lift-off-design.md)); held to that by `fence.test.js`, which also keeps three.js to drawing files under a `draw/` folder. Its rules are pure and tested, each beside its test: `numbers.js` is the one set of numbers (speeds, weight, the body, the feet, the camera), frozen, each with where it comes from; `intent.js` the hands as plain data (`intentOf`, `checkIntent`), which each ground maps its keys, controller and thumbs to; `ground.js` the ground’s face (`heightAt`, `normalAt`, `underfoot`, `solids.near`, `doors`) checked (`checkGround`), with the flat, slope, stair and crest grounds the rules are tested on; `shapes.js` the solids from above (a circle, a turned box, a wall) and what a ray meets; `meet.js` the body’s circle moved through the solids (`meet`): a wall slid along, never passed, a corner left, a 0.9 m door passed and a 0.6 m gap not, another body stepped round; `move.js` the body moved by intent over the ground (`step(body, intent, view, ground, dt)`, `newBody`, `speedFor`, `gaitFor`): against the camera, turning into its motion or, raised or locked, facing the camera’s way; the speed toward what the hands ask at the weight’s rates; a climb slowed by the ground’s grip and a slide past it; a step climbed, a ledge stopped at; the jump; held down a slope; in equal inner steps cut where the body lands, so 30, 60 and 144 frames a second end within a centimetre. The bounds are proved in `proofs/Proofs/Character.lean` ([its note](../stack/lean/Character.md)).

### The film

- `scripts/lib/path-film/` — the path film’s rules, pure and tested (`rules.mjs`, `rules.test.mjs`); the probe it puts in the page (`probe.mjs`); and `publish.mjs`, which puts a run’s sheets on the public bucket under a new path of its own (`node scripts/lib/path-film/publish.mjs <dir> <prefix>`, keys from `ACCESS_KEY` and `SECRET_ACCESS_KEY`), never overwriting. The rules give the game times a strip is drawn at (`filmTimes`); a foot’s plants and how far each slid, a planted sole’s float and sink, the stride against its clip, the largest joint change between two drawn frames, a change of clip under 80 ms, turning, the camera’s distance, height, jumps and dips under the ground, the time from a press to the first move, every veil or cut between landing and lift-off, and the lane’s bar (`judge`: break, rough or absent).
- `scripts/path-film.mjs` — plays the path with a visitor’s keys on a ground and films each step as a strip on the game’s own clock (`page.clock`, so a slow machine draws the same frames), with a probe in the page that reads every skinned figure’s bones in world space, needing nothing under `src/`: on the map it wraps the renderer’s `render`; elsewhere it imports the page’s own `three` (the very URL the dev server served it at) and keeps the scene and camera each draw brings up to date. Ground `map` is the map’s own walk, which only the dev hook `startFoot` opens (each strip is headed “development only”); ground `galaxy` lands on a galaxy world that keeps its own surface by the flight’s E. `node scripts/path-film.mjs --ground map|galaxy|tatooine [--planet rickmorty] [--world yavin] [--ship falcon|xwing] [--quality low|high|ultra] [--size 1280x720] [--out <dir>]`; it starts its own dev server unless `BASE` is set. Writes, under the out folder, a sheet a strip (`<ground>-<step>.jpg`: the frames in reading order with the game time, the ground, the step, the hand and the level), the worst frame of each at full size, and `path.json` with every number. Saves it sets: `tp-intro`, `tp-start`, `tp-tour`, `tp-universe-ship`, `tp-universe-online`, `tp-quality`, `tp-software`. Dev hooks it reads: `window.__universeDebug` (`startFoot`, `foot`, `planets`, `renderer`), `window.__universe`, `window.__galaxyDebug`, `window.__galaxy`, `window.__surface`, `window.__surfaceScene` (`put`, `cast.spawn`), `window.__tatooine__`. The same run goes on the owner’s card through `node scripts/desktop/proof.mjs script --ref <branch> --script path-film --args "…"`.
