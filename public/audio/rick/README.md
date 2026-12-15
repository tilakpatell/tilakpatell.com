# Rick's sounds: the designed matches

Accuracy to the series comes first: where the site holds the series' own
recording (the portal gun's shot and a portal opening, `../clips/`), that is
what plays. These files are for what it holds no recording of (a portal held
open, one shutting, going through one, his steps, a hit), and they stand
behind the two recordings for when one will not play. Each is a match, built
to be as near the real sound as numbers allow, and not the series' sound.

Every file is rendered by `node scripts/rick-sounds.mjs` from the designs in
`scripts/audio/rickDesigns.mjs` (tones, filtered noise, a comb and a small
room, from a seed). Nothing is recorded or fetched, and a run writes the same
files again. `src/lib/rickSounds.js` plays them. A cleaner recording the
owner supplies replaces a match: put it in `../clips/`, name it in
`lib/clips.js` and in `rickSounds.js`'s `SERIES`.

| File | What |
| --- | --- |
| gun-1.mp3 to gun-3.mp3 | the portal gun: a coil charging and letting go, a wet spit, a thump under it and drops after it; three takes |
| portal-open.mp3 | a portal opening: a splat, then a swirl turning round the head as it widens, over low tones that beat |
| portal-hold.mp3 | a portal held open: the swirl and its bed at rest, with the fluid's bubbles; three identical 4 s periods, the middle one looped, so the encoder's padding never lands in it |
| portal-close.mp3 | a portal shutting: the swirl wound up, pulled down and snapped |
| portal-through.mp3 | going through one: the swirl rushing past both ears and a drop |
| step-hard-1.mp3 to step-hard-4.mp3 | a step on a hard floor: the heel, then the sole; four takes |
| step-soft-1.mp3 to step-soft-4.mp3 | a step on earth, sand or snow: grit crushed under the shoe; four takes |
| hit-1.mp3 to hit-3.mp3 | a hit taken: a body's thud, its slap and cloth; three takes |

To change one, change its design and run the script; the test beside the
player (`src/lib/rickSounds.test.js`) holds every file to a design and the
loop to a join without a step.
