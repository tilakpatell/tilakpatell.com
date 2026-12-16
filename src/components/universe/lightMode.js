// Which of two space lights the universe map draws (2026-12-16, the owner: rip the current work apart, build it from
// scratch as well as adding to it, compare the two and take the best). `?light=scratch` in the address draws the
// light built from what is in the scene alone; without it, the light on main.
//
//   current (main's): the captured sky lights the shade (the environment's diffuse on, 2026-12-16, agreed with the ship
//     light lead), the probe carrying what skyLevel.js's floor adds over the sky and the near worlds, the hull's own
//     fill in its shade (liveryCore.js's HULL_FILL), no star in the environment
//   scratch: the captured sky lights the shade as well as the glints (the environment's diffuse on, the probe carrying
//     only the near worlds' light, so the sky is counted once), no floor and no fill with no source, and the star a
//     small bright disc in the environment, so a plate can catch it
//
//   lightMode(search) → 'current' | 'scratch'; lightPlan(mode) → { floor, hullFill, envDiffuse, star }
export const LIGHT_MODES = Object.freeze(['current', 'scratch']);

export function lightMode(search = typeof location === 'undefined' ? '' : location.search) {
  const m = new URLSearchParams(search).get('light');
  return LIGHT_MODES.includes(m) ? m : 'current';
}

const PLANS = {
  current: Object.freeze({ floor: true, hullFill: true, envDiffuse: true, star: false }),
  scratch: Object.freeze({ floor: false, hullFill: false, envDiffuse: true, star: true }),
};
export const lightPlan = (mode) => PLANS[mode] ?? PLANS.current;
