# The numbers of a break are true

**The numbers of a break are true** (2026-12-17, `claude/ship-break-numbers`). What a hunter’s pieces do now follows from its real mass, size, speed and spin, and from the blow that killed it (`src/lib/combat/flight/breakup.js`, the crash design’s §2).

- **Mass shares** from the model itself, `src/lib/combat/shipPartsMass.js` (`scripts/part-mass.mjs`): half plating by surface, half contents by room, a flat part holding none. Before, a share was its box up to half the ship, so a TIE’s two wings took all of it and its body none. Now a TIE’s wings are 0.20 each and its body 0.53; the X-wing’s body is 0.74, and a capital ship’s 0.17 to 0.37 beside its sections. Every row adds to one.
- **Which ship:** `breakUp` gave every hunter a mass of 50 and an energy of 900. It now uses `hullMass` of its true length (a TIE 3.1 t, an X-wing 10.8 t against the 10 t published) and the killing blow’s damage at 200 kJ a point.
- **Spin:** the drawn turn between frames becomes the ship’s spin, and each piece keeps it and its lever arm.
- **The push:** ½ m v² of the blow’s kinetic tenth, falling off with distance from where it struck, away from that point, in m/s and never past 60 m/s. A TIE’s wing was thrown at 4.5 map units a second (167 m/s, 23 lengths a second); a ten-point killing blow now throws it under five lengths a second.
- **Momentum** is kept through every piece (`apart`), so a TIE’s second wing still recoils from the 0.53 left.
- **How it dies:** `death` and `halves` are called. A blow 2.5 times the hull splits it into its fore and aft halves; any other burns and sheds. At most 8 bodies a break.
- **A seed:** the hunter’s id, through `seeded`, so a break plays the same way in every test and for every visitor.
