// A supported tablet's controls as numbers (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.12 and
// §7.7, and its second amendment): one thumb's arc about the lower right corner, each place carrying the same verb in
// every fight. The thumb's rest is your weapon (76); the corner the burst (64); above the rest last and next (52);
// beside that the cycle (52); the outer arc the powers (three at 52); the edge's rocker the nose or the engines (52);
// in the duel the hold, guard, at 64 on the bottom row left of the rest. The stick may appear only in the left two
// fifths below 64% of the height, and the plot (or your own lines in a duel) rides above it at 58% down. At most eight
// controls, six in the duel, none under 44 px. Places are from the corner inside the safe area, in the kit's pixels
// times the HUD's scale. Pure.
//
//   touchArcOf(fight, { width, height, scale, safe }) → { controls: [{ place, verb, x, y, d }], stick: { x0, y0, x1,
//   y1 }, plot: [x, y], plotR }

// each place from the corner (x left, y up are negative) and its size
export const PLACES = Object.freeze({
  rest: Object.freeze({ at: [-106, -106], d: 76 }),
  corner: Object.freeze({ at: [-47, -47], d: 64 }),
  above: Object.freeze({ at: [-106, -202], d: 52 }),
  beside: Object.freeze({ at: [-198, -202], d: 52 }),
  arc1: Object.freeze({ at: [-103, -282], d: 52 }),
  arc2: Object.freeze({ at: [-246, -172], d: 52 }),
  arc3: Object.freeze({ at: [-295, -52], d: 52 }),
  edge: Object.freeze({ at: [-30, -340], d: 52 }),
  hold: Object.freeze({ at: [-200, -47], d: 64 }),
});

// what each fight puts at each place (the hands' table names the actions: src/lib/input/actions.js)
export const LAYOUTS = Object.freeze({
  flight: Object.freeze({
    rest: 'fire',
    corner: 'boost',
    above: 'target',
    beside: 'line',
    arc1: 'power',
    arc2: 'ultimate',
    arc3: 'planetPower',
    edge: 'nose',
  }),
  // (the helm has no burst; three of its five attacks on the arc, the other two and the ground target by the cycle:
  // the manager's to rule)
  helm: Object.freeze({
    rest: 'broadside',
    above: 'target',
    beside: 'part',
    arc1: 'ionBarrage',
    arc2: 'tractor',
    arc3: 'squadrons',
    edge: 'engines',
  }),
  duel: Object.freeze({ rest: 'strike', corner: 'dodge', hold: 'guard', above: 'lock', beside: 'form', arc1: 'force' }),
});

const STICK = Object.freeze({ right: 0.4, below: 0.64 });
const PLOT = Object.freeze({ down: 0.58, across: 0.2, r: 48 });
const FLOOR = 44; // (the least a control is drawn by touch: UI rule 2)

export const touchArcOf = (fight, { width, height, scale = 1, safe = { top: 0, right: 0, bottom: 0, left: 0 } }) => {
  const layout = LAYOUTS[fight];
  if (!layout) throw new Error(`touchArc: no layout for ${fight}`);
  const cx = width - safe.right;
  const cy = height - safe.bottom;
  const controls = Object.entries(layout).map(([place, verb]) => {
    const p = PLACES[place];
    return { place, verb, x: cx + p.at[0] * scale, y: cy + p.at[1] * scale, d: Math.max(FLOOR, p.d * scale) };
  });
  return {
    controls,
    stick: { x0: safe.left, y0: height * STICK.below, x1: width * STICK.right, y1: height - safe.bottom },
    plot: [width * PLOT.across, height * PLOT.down],
    plotR: PLOT.r * scale,
  };
};
