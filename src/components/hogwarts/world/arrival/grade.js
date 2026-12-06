// The arrival's night: a mood over the grounds' own night while the ride is
// on, the look of a shore at dusk more than a moonlit lawn. Under the
// hour's night the house look's shade went violet and the post grade drained
// every colour under the mid-greys toward a cold blue, so the Express's
// scarlet read mauve, the gamekeeper's brown coat ochre, the lake a flat
// blue-grey and the lanterns' warmth had nothing warm to land on. While the
// ride is on: the shade leaned off the violet toward a warm neutral, the
// moonlit drain at under half of the hour's (the lake keeps its deep colour,
// the reds and browns theirs; the dark still reads as night), the eye a
// touch lower so the lanterns carry, and the house look's bounce of the
// ground's colour onto low upright faces (a grey over a coat's hem, a
// trunk's side, a boat's strakes) at a quarter of itself. Every one a
// uniform's value, nothing recompiled: set once as the ride begins, taken
// off when it is over (finished, skipped or let go).
//
//   GRADE: the numbers
//   createArrivalGrade({ grounds, house }) → { on(), off(), get active }
//     grounds: world/grounds.js's (its grade()); house: the house look (its uLookBounce uniform)

export const GRADE = {
  tint: [1.1, 1.04, 0.8], // the house shade times this: off the violet, toward a warm neutral
  moonlit: 0.45, // the post grade's moonlit drain, a share of the hour's
  exposure: 0.94, // the eye, a share of the hour's
  bounce: 0.25, // the house look's bounce of the ground's colour, a share of its own
};

export function createArrivalGrade({ grounds = null, house = null, grade = GRADE } = {}) {
  let active = false;
  let bounceWas = null;
  const bounce = () => house?.uniforms?.uLookBounce?.value ?? null;
  return {
    get active() {
      return active;
    },
    on() {
      if (active) return;
      active = true;
      grounds?.grade?.({ tint: grade.tint, moonlit: grade.moonlit, exposure: grade.exposure });
      const b = bounce();
      if (b) {
        bounceWas = b.y;
        b.y = bounceWas * grade.bounce;
      }
    },
    off() {
      if (!active) return;
      active = false;
      grounds?.grade?.({});
      const b = bounce();
      if (b && bounceWas != null) b.y = bounceWas;
      bounceWas = null;
    },
  };
}
