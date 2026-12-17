# The battery's sight split from its seat

**The battery's sight split from its seat** (2026-12-17, `claude/capital-fight-sight-split`). This is the first of the three splits agreed between the capital lane and the combat UX and UI lane (#3001, 7797711278 §1). It is a plain move with nothing changed.

- The gauge on the sight (heat and reload) and the lead's ring in space move out of `src/runtime/imperial/capital/batteryView.js` into `batterySight.js` (`createSight({ scene, camera })`, with `gauge`, `lead` and `dispose`).
- The seat, its scene, the eye's slew and the fire by hand stay in `batteryView.js`.
- From the merge, `batterySight.js` is the UX lane's.

**The proof.** `node scripts/capital-check.mjs --steps battery --quality low` was run on `main` (tag `before`) and on the branch (tag `after`), and every check held. The shots differ in 0.5% to 1.3% of pixels by more than 24 levels. All of that is the live fight: stars, bolts and foes in motion, and JPEG edges on the page's text. The gauge's own pixels on the sight do not differ. The fight is not seeded yet (the engagement's design, §7), so two runs never give the same frame.
