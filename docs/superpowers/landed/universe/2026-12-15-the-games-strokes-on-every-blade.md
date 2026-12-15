# The game's strokes on every blade

**The game's strokes on every blade** (2026-12-15, `claude/on-foot-strokes`; the orchestrator, from the owner: every saber fight uses the owner's duel game's real strokes, not cuts made up in code). The owner's Seven Forms duel game carries 36 clips on a Mixamo-named rig, the duelist's set and Vader's. Its source is copied in `docs/superpowers/evidence/seven-forms/` on `claude/wizardly-heisenberg-pmemhp`. They are committed as `public/models/duel/strokes-duelist.bin` and `strokes-vader.bin` (638 KB each) and credited in `public/games/credits.json`.

`src/lib/three/strokes.js` (tested) reads them and moves a clip onto the site's own figures. Each bone's turn from its rest is measured in the model's space and laid on the target bone's own rest, through the target's real tree, so the 2017 game's roll bones and an armature's turn are allowed for. It moves them onto the Meshy rig (Luke's, Vader's and Han's figures) and onto the 2017 game's rig. The game's figures are Meshy models with Mixamo's names, so they stand at rest as the site's do.

`src/components/universe/footStrokes.js` (tested) fetches them at the first swing, adds them to the figure's animator and plays them on the upper body in turn. While a stroke plays, the hold on the hilt waits.

Seen in a browser (software, Low):
- The site's Luke and Vader figures posed through a slash, a thrust and a charged slash: natural fighting poses, no broken limbs.
- On Selimo with the X-wing, Luke (in the site's own figure) sweeps his lit blade through the strokes in turn.

Tests: 10 new (`strokes.test.js` 7, `footStrokes.test.js` 3). A rig's rest is read from its skin's bind pose (`bindRestOf`), not from where its bones stand when first asked, since a figure is mid-stride when it first swings. One retarget test turns every target bone's rest, puts a roll bone under each and turns the armature, and checks that every bone turns in the world as the source's does.

The game's Vader model is not brought in: its source is unknown, and a ruling on it is asked.
