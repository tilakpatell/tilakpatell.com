# Finish the Imperial II watches and capital engagement

Use the [design](../../specs/2026-12-15-destroyer-command-design.md) and the full brief on `claude/wizardly-heisenberg-pmemhp` in the handover named “Star Destroyer capital combat”. The route in `src/pages/DeathStarInside.jsx` sends the Destroyer to `src/runtime/imperial/Interior.jsx`. The other ship uses the Death Star decks.

1. **Stations.** Add a first-person picker and walking watches at the bridge, aft consoles and bay. Wire helm inertia, fleet orders, target and battery selection. Share `launchAt` with the planet flight, aligned to the viewer’s opening around (0, −60, −150) metres. Use the R2 surface catalogue’s `tieadvanced` and the site’s original builder if unavailable. Keep command running during a sortie and recover in the same bay.
2. **Gunnery.** Use the galaxy’s formations and crews. Test bolt travel, lead, arcs, reload and heat. Time-slice the batteries, batch emissive shots and draw shield impacts, lit volume effects and local light. Keep touch and multiplayer working.
3. **Capital attacks.** Add broadside, ion barrage, tractor hold, squadrons and a ground strike over a held planet. Test prerequisites and cooldowns independently.
4. **Systems.** Test the effect of each system loss. Show damage and crew repair, record the full battle frame chart and check the budget.

Each is its own green pull request with its own tests, applicable proofs and labelled Ultra and Low pictures. Keep the phone gate on Classic. No new character lines or ship art.
