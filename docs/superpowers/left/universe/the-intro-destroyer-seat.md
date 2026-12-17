# The intro’s Destroyer seat: what is left

From `claude/intro-destroyer-seat` (2026-12-16).

- **A real GPU.** Shoot `node scripts/cockpit-shots.mjs destroyer` at Ultra and Low on the owner’s desktop, and time the seat’s first frame: the bridge builds its deck mirror and loads its crew while the picker waits.
- **The bow in view.** The seat’s look at rest shows no bow below the glass at 1280 × 720. Look at it on a GPU, then choose between a lower rest pitch and the eye nearer the glass.
- **Vader and Piett as figures.** You are Vader, unseen, and the room’s own watch stands round you. Vader stood beside the seat waits for the decks lane’s `deckPerson.js` (#2971); Piett waits for #2886. Both are that lane’s files: this seat places them once they are on `main`, and makes no figure or clip of its own.
- **The hyperspace load.** Loading the world during the jump is the Transitions lane’s work. This seat uses the launch’s cruise as the other rides do (`timeline.js`’s `cruise`).
