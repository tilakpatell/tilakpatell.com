# Every world opens behind the one you play, and V goes to their eyes and back

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/lib/viewMode.js`, `src/runtime/hud/Menu.jsx` (`ViewItem`), each world’s scene and HUD, `src/components/guide/`

## Context

The owner’s word: “some sites when we go are third and some are first person”, and every world should let you switch, with third person the one it opens in. Then two limits: not a world like Middle-earth, “or a unique world without our characters directly in it”; and “Minecraft is the game itself so it should have their person by default”.

Counted before the change: Minecraft and Hogwarts were first person only; the galaxy’s surfaces and the universe’s foot had a first person on P, the ships a cockpit on V, Earth’s plane and the Death Star a seat on V; every other world was third person with no way out of it.

## Decision

One module, `src/lib/viewMode.js` (pure, tested), holds the two views: the key (`VIEW_CODE`, V), the guide’s rows, the words a toast or a Menu says, and the blend: `easeView` moves a number between 0 (behind) and 1 (the eyes), `mixPose` mixes a world’s own third-person pose with `eyesPose`, and `hidden` says when the one you play stops being drawn. A world’s third-person camera is the code it had, reached whenever the blend is 0. `ViewItem` in the HUD kit’s Menu is the same switch for a phone.

- **Opens in third person, every visit; the view is not kept.** Minecraft alone opens in first, the game’s own, and F5 or V goes behind Steve.
- **V wherever it was free.** The switches that were there keep their keys: P on the galaxy’s surfaces and the universe’s foot (V there is the crew’s second ability), V on the ships, Earth’s plane and the Death Star.
- **Wired:** Cybertron, Minecraft, Hogwarts (on foot and on the broom), the Avengers compound, Invincible’s city and Think, Mark!, Dimension C-137’s street, small planets and cruiser, the Citadel, Scranton, Dot Matrix’s island and the Mario 64 tribute, planet flight (the cockpit, and the eyes on foot), Albuquerque (the driver’s seat) and the Caribbean (the helm). On a galaxy surface a figure with no first-person rig now hides whole and the camera sits at its eye height.
- **A world’s own shots win.** A talk, a cutscene, a transform, a photo mode, a fight’s aim line or a room’s camera plays as it did, and the eyes come back after it.
- **Left as they are:** Middle-earth; the music courtyard (no one to play); the arcade games on rails and the fixed galleries (Repulsor Range, Trick Shot, Smash Run, Thwip, Roll Out, the lawn, the Tesseract, Infiltration); the Death Star’s trench run, whose overlay is drawn for one camera; the emulators, whose views are their own.

## Consequences

- Hogwarts is played at the eye as before (the wand, a spell’s aim and its bolt all read the camera); the view from behind is a second camera pose for the draw alone (`hogwarts/play/you.js`, `rules/behind.js`), with a stand-in first-year for the figure until the school has its own.
- Minecraft’s third person is F5’s: back along the look and stopped by a block (`minecraft/rules/view.js`), with your own Steve drawn in flat colours.
- Dot Matrix’s orbit lens (36° with a near plane of 0.5) widens to 62° and 0.12 at the eyes, and is exactly its old self at blend 0.
- Scranton’s shadow and focus read where Jim looks (`A.seen`), not the camera’s look point, which the eyes collapse.
- Where a world had no kit Menu the switch is a chip or an eye button of its own HUD (C-137, the Citadel, Scranton, the Caribbean, the tribute).
- Seen in headless Chromium on a computer’s window, each wired world in both views; a real phone, and Albuquerque’s night, wash and idle orbit in first person, are read from the code only.

## Revisit when

- The owner wants the view kept between visits (then `tp-view`, read where each world sets its first blend).
- A world left alone gets a character of its own to stand behind.
- Hogwarts gets its student figure: the stand-in in `you.js` goes.
- V is wanted for something else in a world: the key is one constant, the guide’s row another.
