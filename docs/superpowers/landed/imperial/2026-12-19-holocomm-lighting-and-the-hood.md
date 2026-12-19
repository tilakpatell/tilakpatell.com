# The holocomm chamber's lamps and the Emperor's hood

**The holocomm chamber's lamps and the Emperor's hood** (2026-12-19, `claude/sd-wave2-bridge-palpatine`, PR #3526, still a draft). Live captures showed the chamber almost black and the Emperor's black hood and robe unseen beside his face.

- The lamps (`holocommPlan.js`'s `HOLOCOMM_FIXTURES`): twelve rows for seven, powers 3.2 to 12 for 0.7 to 1.6, each at a fitting (the wall slits, the stair's strips, the dais's emitter, the alcove's canopy). The emitter's bounce swells with the beam. No ambient or hemisphere light; the metal's reflection went from 0.22 to 0.9 (the other decks have 0.55 to 1.05).
- The ribs: the wall steel and dark trim are roughened on the room's own copy (`holocomm.js`'s `WALLS`), so the lamps leave sheens and not white spots.
- The hologram: `uHoloCloth` (#3b7fb0) lights what his map draws near black, shaded by his folds, under a #b8e0f8 rim; his foot dissolves between 8% and 45% of his height (`HOLO_FADE`). No new shader site.
- The wide camera is unchanged. The slit behind his eye was in a capture's own hand-set pose, (−4.65, 1.85, 2.0); from the export's `cam_wide` (−4.85, 2.05, 1.65, looking at 1.2, 0.27, −0.22) his face stands between two slits. Turned 8° to 12° round the dais, a slit crossed the face or the cowl hid half of it.

Still short: Vader's wool cape reads as a silhouette with little rim of its own.
