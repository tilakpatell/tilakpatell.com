// Your hull for the plot, five strokes in the ship's own frame, the nose up (the design, §4.3): each the site's own
// abstract plan, told apart by its proportions alone, never an outline of a film's ship. Every cut has the same five,
// named for src/lib/combat/flight/shipDamage.js's four systems where they sit: `guns` ahead, `wingL` and `wingR` either
// side (both the rules' `wings`), `engines` astern, `heart` (the shield generator, the rules' `shields`) at the middle.
// A straight wing sweeps no more than 15° (the second amendment), so the four parts sit at the four quarters and a
// half-length wing never reads as a clock's hand. In a box of 24 about the middle, as glyphs.js. Pure data.

// the rules' system each stroke belongs to
export const PART_OF = Object.freeze({
  guns: 'guns',
  wingL: 'wings',
  wingR: 'wings',
  engines: 'engines',
  heart: 'shields',
});

export const HULLS = Object.freeze({
  xwing: [
    { d: 'M0 -10.5V-4', part: 'guns' },
    { d: 'M-2.5 0.5L-10 2.5', part: 'wingL' },
    { d: 'M2.5 0.5L10 2.5', part: 'wingR' },
    { d: 'M-3 8H3', part: 'engines' },
    { c: [0.0, 0.0, 1.4], part: 'heart' },
  ],
  falcon: [
    { d: 'M-3 -9.5V-6M3 -9.5V-6', part: 'guns' },
    { d: 'M-4.5 -4.5A7 7 0 0 0 -4.5 4.5', part: 'wingL' },
    { d: 'M4.5 -4.5A7 7 0 0 1 4.5 4.5', part: 'wingR' },
    { d: 'M-6 8.5Q0 10.5 6 8.5', part: 'engines' },
    { c: [0.0, 0.0, 1.6], part: 'heart' },
  ],
  cruiser: [
    { d: 'M-1.5 -9Q0 -10.5 1.5 -9', part: 'guns' },
    { d: 'M-3.5 -4Q-7.5 -1 -6.5 3', part: 'wingL' },
    { d: 'M3.5 -4Q7.5 -1 6.5 3', part: 'wingR' },
    { d: 'M-2.5 7.5H2.5', part: 'engines' },
    { c: [0.0, 0.0, 1.4], part: 'heart' },
  ],
  rv: [
    { d: 'M-3.5 -9H3.5', part: 'guns' },
    { d: 'M-5.5 -6.5V5', part: 'wingL' },
    { d: 'M5.5 -6.5V5', part: 'wingR' },
    { d: 'M-4 8.5H4', part: 'engines' },
    { c: [0.0, 0.0, 1.4], part: 'heart' },
  ],
  destroyer: [
    { d: 'M0 -11V-7', part: 'guns' },
    { d: 'M-3 1L-10 2.5', part: 'wingL' },
    { d: 'M3 1L10 2.5', part: 'wingR' },
    { d: 'M-8 9H8', part: 'engines' },
    { c: [0.0, 0.0, 1.6], part: 'heart' },
  ],
});
