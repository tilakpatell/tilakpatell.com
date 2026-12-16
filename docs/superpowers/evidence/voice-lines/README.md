# Voice lines: how often, and how they sound

The numbers behind the voice lines’ lane (16 December 2026), after the owner’s words that day: “Same with the voice lines as some of them sound bad and happen too often etc”. The rule is `src/lib/npc/cadence.js`; the comms ask it through `src/components/universe/commsBarks.js` (`docs/architecture/universe-cast.md`).

## How often: the bench

`node scripts/voice-cadence-bench.mjs --json docs/superpowers/evidence/voice-lines/2026-12-16-cadence-bench.json` (10 minutes × 6 seeds × the 5 crews). A seeded session of flying and fighting, laid down as the events the page hands `Comms.jsx`: launch, boosts (5 a minute), bumps (3 a minute, a third hard), traffic (2 a minute), a world reached every 70–120 s, the edge, and two pack fights of 90 s with hits on you at 17.6 a minute (the dogfight bot’s figure for a pack flown by mouse, `node scripts/dogfight-bot.mjs --seeds 4 --hands mouse`), kills every 12–20 s, the shields alarm and the lesser power. `before` is the comms’ rules on `main` that morning, `after` the cadence; both on the same queue, a line held for the time `Comms.jsx` gives it to be read. A model of a session, not a recording: headless WebGL runs the game’s clock at about an eighth, so no browser run flies ten minutes.

Per minute of session, over every crew:

| measure | before | after |
| --- | --- | --- |
| lines | 9.45 | 5.09 |
| fightLines | 4.02 | 1.99 |
| repeats | 3.04 | 0 |
| cut | 0.69 | 0.12 |
| chatterCut | 0 | 0 |
| late | 0 | 0 |
| offContext | 0.11 | 0 |

- `lines`: lines said. `fightLines`: those said during the fights (3 minutes of each 10). `repeats`: a line (its speaker and words) said again within two minutes. `cut`: an exchange cut off before its last line. `chatterCut`: news or an alert cut by chatter. `late`: chatter said over 5 s after its moment. `offContext`: a line naming a planet said for a bump into a rock or a ship.

By crew (lines a minute, repeats a minute, before → after):

| crew | lines before | lines after | repeats before | repeats after |
| --- | --- | --- | --- | --- |
| cruiser | 8.68 | 4.82 | 2.48 | 0.02 |
| xwing | 10.03 | 5.03 | 3.68 | 0 |
| falcon | 10.42 | 5.33 | 3.65 | 0 |
| rv | 9.82 | 5.55 | 2.88 | 0 |
| destroyer | 8.28 | 4.73 | 2.48 | 0 |

What was wrong before: each event kind gave one fixed exchange, so the same words came back at the kind’s gap (a hit’s every 14 s, a kill’s every 9 s, a pack’s every 8 s); “Wubba lubba dub dub!” opened the launch, the boost and the idle alike; a hard bump into a rock had Morty say “Rick, you flew into a planet!”; and an urgent kill line replaced the rest of a pack’s or a world’s exchange.

Rick and Morty’s first lines, seed 1, before:

```
   0.5 s  rick: Wubba lubba dub dub!
   2.6 s  rick: Riggity riggity wrecked, son!
   5.1 s  morty: Rick, you flew into a planet!
  30.4 s  meeseeks: I’m Mr. Meeseeks! Look at me!
  32.8 s  morty: What’s he even doing out here?
  44.9 s  morty: Rick, it’s the Federation!
  47.8 s  rick: One page, Morty. A whole career on one page.
  51.4 s  morty: Mine would just say “went on adventures.”
  80.8 s  meeseeks: I’m Mr. Meeseeks! Look at me!
  83.2 s  morty: What’s he even doing out here?
  94.0 s  morty: Is that Birdperson?
  96.6 s  rick: My man.
 103.4 s  morty: Is that Birdperson?
 106.0 s  rick: My man.
```

After:

```
   0.5 s  rick: Wubba lubba dub dub!
   2.6 s  rick: Alright Morty, the whole site’s out here. Try not to touch anything.
   7.3 s  morty: Aw jeez, Rick. Which one first?
  30.4 s  meeseeks: I’m Mr. Meeseeks! Look at me!
  32.8 s  morty: What’s he even doing out here?
  44.9 s  morty: Rick, it’s the Federation!
  47.8 s  rick: One page, Morty. A whole career on one page.
  51.4 s  morty: Mine would just say “went on adventures.”
  82.1 s  morty: Bugs, Rick! Space bugs!
  84.9 s  rick: Gromflomites, Morty. The Federation’s errand boys.
  94.0 s  morty: Is that Birdperson?
  96.6 s  rick: My man.
 120.0 s  comms: Rick Sanchez of Earth C-137, by order of the Council of Ricks: surrender your portal gun.
 125.5 s  rick: The Council. A bunch of Ricks who think they’re better than me. Light ’em up, Morty.
```
