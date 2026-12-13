// The Citadel at the End of Time’s models: the fifty the design’s table asks
// for (docs/superpowers/specs/2026-12-13-marvel-citadel-design.md, §4.6), one
// row each, and where its ask to the owner’s desktop stands. Pure data and
// pure reads, so the asks (scripts/mv-asks.mjs), the tests and, from lane M4,
// the scene read the same list.
//
// name   the model’s name: it lands as public/models/gen3d/<name>{.hq,,.lo}.glb
// what   what it is, in the design’s words
// faces  the top cut’s triangles, as the table gives them (scripts/gen3d/budget.mjs
//        scales the other two cuts from it)
// hero   ships its 4096 cut on High; every other row ships its 2048 cut and its
//        light one, so its ask says `tex: 2048`
// group  the stretch it streams with: boot (the shelf, the causeway and the front,
//        before the first frame), hall (as you climb), study (as the lift rises),
//        ruin (as you pass the lift). M4 turns these into the asset manifest’s
//        `tier` and `pos` (docs/asset-manifest.md) once the plan has positions.
// batch  which of the asks of eight it goes in, in the order they are sent
// made   'meshy': made with Meshy on the owner's word (2026-12-13) instead of
//        the desktop (scripts/meshy-citadel.mjs), its cuts in public/models/gen3d/
//        and its credit in public/games/credits.json; its `ask` is the desktop's
//        history, held
// ask    null: not asked yet; otherwise { issue, try, earlier, pr, back, merged, held }:
//        issue    the gen3d issue of the try now asked
//        try      which try that is (1 when left out); earlier: the issues before it
//        pr       the runner’s pull request, once a try has come back (a new try
//                 updates the same one); back: true once the try now asked has
//                 come back, and is waiting to be judged
//        merged   true once a try passed the model bar and its pull request merged
//        held     true while the issue waits with its gen3d label taken off
//
// What each ask says (its `what:` and the prompt’s subject) is in
// docs/gen3d/marvel/asks.md, with the art direction every prompt shares.

export const GROUPS = Object.freeze(['boot', 'hall', 'study', 'ruin']);

const row = (name, what, faces, { hero = false, group, batch, ask = null, made = null }) => Object.freeze({ name, what, faces, hero, group, batch, made, ask: ask && Object.freeze(ask) });

export const MODELS = Object.freeze([
  // batch 1: the boot stretch, the first eight
  row('mv-shelf', 'the landing ledge', 30000, { made: 'meshy', group: 'boot', batch: 1, ask: { issue: 2210, try: 2, earlier: [2137], pr: 2168 } }),
  row('mv-stair-run', 'one flight of the causeway', 20000, { made: 'meshy', group: 'boot', batch: 1, ask: { issue: 2280, try: 3, earlier: [2138, 2211], pr: 2165 } }),
  row('mv-stair-landing', 'a landing of the causeway', 20000, { made: 'meshy', group: 'boot', batch: 1, ask: { issue: 2281, try: 3, earlier: [2139, 2212], pr: 2181 } }),
  row('mv-crown-centre', 'the carved front’s middle, the rock becoming wall', 120000, { made: 'meshy', hero: true, group: 'boot', batch: 1, ask: { issue: 2248, try: 3, earlier: [2140, 2213], pr: 2198 } }),
  row('mv-crown-west', 'the carved front’s west part', 120000, { made: 'meshy', hero: true, group: 'boot', batch: 1, ask: { issue: 2251, try: 3, earlier: [2141, 2214], pr: 2205 } }),
  row('mv-crown-east', 'the carved front’s east part', 120000, { made: 'meshy', hero: true, group: 'boot', batch: 1, ask: { issue: 2258, try: 3, earlier: [2142, 2215], pr: 2209 } }),
  row('mv-crown-tower', 'the tower with the one lit window', 120000, { made: 'meshy', hero: true, group: 'boot', batch: 1, ask: { issue: 2257, try: 3, earlier: [2143, 2219], pr: 2218 } }),
  row('mv-rock-a', 'a cliff of the asteroid’s body', 20000, { made: 'meshy', group: 'boot', batch: 1, ask: { issue: 2265, try: 3, earlier: [2144, 2235], pr: 2227 } }),

  // batch 2: the doors and the hall
  row('mv-door-left', 'the doors’ left leaf', 40000, { made: 'meshy', hero: true, group: 'boot', batch: 2, ask: { issue: 2145, held: true } }),
  row('mv-door-right', 'the doors’ right leaf', 40000, { made: 'meshy', hero: true, group: 'boot', batch: 2, ask: { issue: 2146, held: true } }),
  row('mv-hall-bay', 'one bay of the nave: two columns and their vault', 60000, { made: 'meshy', group: 'hall', batch: 2, ask: { issue: 2147, held: true } }),
  row('mv-hall-column', 'a tessellated column, alone', 30000, { made: 'meshy', hero: true, group: 'hall', batch: 2, ask: { issue: 2148, held: true } }),
  row('mv-dial', 'the floor’s clock, inlaid', 40000, { made: 'meshy', hero: true, group: 'hall', batch: 2, ask: { issue: 2149, held: true } }),
  row('mv-pendulum', 'the pendulum’s bob and rod', 20000, { made: 'meshy', group: 'hall', batch: 2, ask: { issue: 2150, held: true } }),
  row('mv-lift-car', 'the lift’s car', 40000, { made: 'meshy', group: 'hall', batch: 2, ask: { issue: 2151, held: true } }),
  row('mv-lift-gate', 'the lift’s gate', 15000, { made: 'meshy', group: 'hall', batch: 2, ask: { issue: 2152, held: true } }),

  // batch 3: the rest of the boot stretch, the rocks and the sentinels
  row('mv-rock-b', 'a low ledge of the asteroid’s body', 20000, { made: 'meshy', group: 'boot', batch: 3 }),
  row('mv-rock-c', 'an overhanging crag of the asteroid’s body', 20000, { made: 'meshy', group: 'boot', batch: 3 }),
  row('mv-rock-d', 'a cluster of rock columns', 20000, { made: 'meshy', group: 'boot', batch: 3 }),
  row('mv-rock-e', 'a tilted slab outcrop', 20000, { made: 'meshy', group: 'boot', batch: 3 }),
  row('mv-rock-f', 'a weathered rock mass', 20000, { made: 'meshy', group: 'boot', batch: 3 }),
  row('mv-sentinel-left', 'the robed figure with the hourglass’s lower half', 60000, { made: 'meshy', hero: true, group: 'boot', batch: 3 }),
  row('mv-sentinel-right', 'the robed figure with the hourglass’s upper half', 60000, { made: 'meshy', hero: true, group: 'boot', batch: 3 }),
  row('mv-sentinel-fallen', 'the fourth figure, broken across the stair', 30000, { made: 'meshy', group: 'boot', batch: 3 }),

  // batch 4: the study
  row('mv-study', 'the study’s shell and window frame', 80000, { made: 'meshy', group: 'study', batch: 4 }),
  row('mv-fireplace', 'the study’s fireplace', 40000, { made: 'meshy', hero: true, group: 'study', batch: 4 }),
  row('mv-desk', 'the study’s desk', 40000, { made: 'meshy', hero: true, group: 'study', batch: 4 }),
  row('mv-chair', 'a chair before the desk', 30000, { made: 'meshy', hero: true, group: 'study', batch: 4 }),
  row('mv-curio-a', 'an hourglass', 10000, { made: 'meshy', group: 'study', batch: 4 }),
  row('mv-curio-b', 'an astrolabe', 10000, { made: 'meshy', group: 'study', batch: 4 }),
  row('mv-curio-c', 'a sextant', 10000, { made: 'meshy', group: 'study', batch: 4 }),
  row('mv-curio-d', 'an armillary sphere', 10000, { made: 'meshy', group: 'study', batch: 4 }),

  // batch 5: the last curios and the clock’s fixed and turning parts
  row('mv-curio-e', 'a stack of pages', 10000, { made: 'meshy', group: 'study', batch: 5 }),
  row('mv-curio-f', 'a small bell', 10000, { made: 'meshy', group: 'study', batch: 5 }),
  row('mv-clock-base', 'the clock’s movement and frame', 60000, { made: 'meshy', hero: true, group: 'study', batch: 5 }),
  row('mv-clock-dial', 'the clock’s dial', 20000, { made: 'meshy', hero: true, group: 'study', batch: 5 }),
  row('mv-clock-hand', 'the clock’s one hand', 10000, { made: 'meshy', hero: true, group: 'study', batch: 5 }),
  row('mv-clock-arm-a', 'the clock’s first arm', 15000, { made: 'meshy', hero: true, group: 'study', batch: 5 }),
  row('mv-clock-arm-b', 'the clock’s second arm', 15000, { made: 'meshy', hero: true, group: 'study', batch: 5 }),
  row('mv-clock-globe-here', 'this Earth, on its arm', 20000, { made: 'meshy', hero: true, group: 'study', batch: 5 }),

  // batch 6: the other Earth, and the fallen north end
  row('mv-clock-globe-other', 'the other Earth, on its arm', 20000, { made: 'meshy', hero: true, group: 'study', batch: 6 }),
  row('mv-ruin-wall-a', 'a fallen wall with a broken window', 60000, { made: 'meshy', group: 'ruin', batch: 6 }),
  row('mv-ruin-wall-b', 'a broken buttress and wall corner', 60000, { made: 'meshy', group: 'ruin', batch: 6 }),
  row('mv-ruin-wall-c', 'a broken arcade', 60000, { made: 'meshy', group: 'ruin', batch: 6 }),
  row('mv-ruin-stair', 'the broken stair to the throne', 40000, { made: 'meshy', group: 'ruin', batch: 6 }),
  row('mv-throne', 'the gold throne, empty', 120000, { made: 'meshy', hero: true, group: 'ruin', batch: 6 }),
  row('mv-rubble-a', 'fallen stone: a piece of moulding', 4000, { made: 'meshy', group: 'ruin', batch: 6 }),
  row('mv-rubble-b', 'fallen stone: a column’s drum', 6000, { made: 'meshy', group: 'ruin', batch: 6 }),

  // batch 7: the last of the rubble
  row('mv-rubble-c', 'fallen stone: a broken slab', 8000, { made: 'meshy', group: 'ruin', batch: 7 }),
  row('mv-rubble-d', 'fallen stone: a block with part of an arch', 10000, { made: 'meshy', group: 'ruin', batch: 7 }),
]);

export const modelOf = (name) => MODELS.find((m) => m.name === name) ?? null;

// 'waiting' (written, not sent), 'held' (asked, taken out of the queue),
// 'asked' (in the queue), 'answered' (a try came back, its pull request open,
// not yet passed) or 'made' (passed and merged from the desktop, or made with Meshy)
export const askState = (m) => (m.made || m.ask?.merged ? 'made' : !m.ask ? 'waiting' : m.ask.held ? 'held' : m.ask.back ? 'answered' : 'asked');

// which try a model is on (0 for one not asked)
export const tryOf = (m) => (!m.ask ? 0 : (m.ask.try ?? 1));

// the texture its top cut is asked at: a hero’s 4096, everyone else’s 2048
export const texOf = (m) => (m.hero ? 4096 : 2048);

export const batchOf = (n) => MODELS.filter((m) => m.batch === n);
