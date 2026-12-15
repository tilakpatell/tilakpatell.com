# Capital attacks wired to a scene

2026-12-15, `src/lib/capital/attacks.js` (the map’s entry is in `docs/architecture/universe-fight.md`). The rules are in and tested; nothing reads them yet.

- The command station or the bridge officer readies an attack through `orders.js`’s `attack` order on the ship’s target; the scene hands it the systems’ effects (`systems.js`’s `effectsOf`) and its facts: the target, which beam it is on and how many heavy guns bear (`batteries.js`’s `inArc`), whether the ship holds over a world (#2665’s hover rule, once it is on `main`), and a ground target.
- A broadside fires each bearing heavy gun at once through the gunnery’s bolts; the ion barrage the ion guns; the tractor holds the target’s velocity to the ship’s for its time; squadrons are the hangar’s launches under their own command; the orbital strike falls over its time on the ground target.
- What a refusal says (`why`) is the interface’s words, written in `src/lib/words.js` or the world’s own, restrained and in the world where it can be.
- When the bridge is connected to a scene, its active flight settings (the hull, its helm rates) go through to the shared flight rig (`src/components/universe/shared/rig.js`), so the camera and the speed cues read the same hull as the controls: asked for by the flight camera’s session (`codex/steady-ship-flight`, on #2690).
