// What a world getting ready says it's doing (components/worlds/LoadingVeil),
// by its step's name (lib/three/gpuWork's prepareScene, a world's prepare).
export const STEP_WORDS = {
  load: 'Fetching the world',
  ship: 'Bringing your ship in',
  ahead: 'Fetching what is near',
  pictures: 'Sending pictures to the graphics chip',
  shaders: 'Compiling shaders',
  'first draw': 'Drawing it once',
  bake: 'Baking the light',
  tune: 'Tuning for this screen',
};
// (over a world whose 3D is held until the visitor says: nothing is fetching)
export const HELD_WORDS = 'Waiting for you';

// The stages a veil draws under its bar, a world's own ([{ id, label, at }]:
// `at` where on the bar, 0…1, each starts, rising): the one the bar is in,
// by its place in the row (the first before any is reached; -1 with none).
export function stageAt(stages, value) {
  if (!Array.isArray(stages) || !stages.length) return -1;
  const v = Number.isFinite(value) ? value : 0;
  let i = 0;
  for (let n = 1; n < stages.length; n++) if (v >= stages[n].at) i = n;
  return i;
}

// How full each stage's segment of the bar is, 0…1: a stage runs from its
// own `at` to the next one's, the last to the end (one with no room of its
// own is full once it's reached). The veil draws the bar as these, a
// segment a stage, when a world gives its stages ([] with none).
const clamp01 = (k) => (Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0);
export function stageFills(stages, value) {
  if (!Array.isArray(stages) || !stages.length) return [];
  const v = clamp01(value);
  return stages.map((s, i) => {
    const from = s.at;
    const to = i + 1 < stages.length ? stages[i + 1].at : 1;
    if (to <= from) return v >= from ? 1 : 0;
    return Math.round(clamp01((v - from) / (to - from)) * 10000) / 10000;
  });
}

// A prepare's onProgress that sets React state no more than once a step
// change or a percent's worth (a prepare reports on every picture sent).
export function throttled(set) {
  let shown = { value: -1, step: '' };
  return (value, step) => {
    const restarted = value === 0 && step === 'load' && shown.value > 0;
    if (!restarted && step === shown.step && value - shown.value < 0.01 && value < 1) return;
    shown = { value, step };
    set(shown);
  };
}

// What a veil says once one step has held (the flow design's decision 8):
// after WAIT_SAY ms, what it's waiting for (the file a fetch is stuck on, by
// its name, or the step); after WAIT_SKIP ms, a way in anyway.
export const WAIT_SAY = 10000;
export const WAIT_SKIP = 20000;
const fileName = (url) => String(url).split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '';
export function waitingLine(step, file = null) {
  const name = file ? fileName(file) : '';
  return name ? `Waiting for ${name}` : `Still ${(STEP_WORDS[step] ?? STEP_WORDS.load).toLowerCase()}`;
}

// A flying map's wait, told the universe map's way (universe/loadSteps.js):
// the map itself made (its system, its models, its shaders), the ship you fly
// brought in whole (its own model mounted, a while at most), then the
// graphics chip's (prepareScene), each with its share of the bar, which never
// goes back. The galaxy's star systems and the Curve tell theirs so; their
// veils draw the same row of stages (flightStages), the map's own name first.
//
// FLIGHT_SHARES { world, ship, prepare }: each part's [from, to] on the bar
// flightStages(world, flying) → [{ id, label, at }]: LoadingVeil's `stages`;
//   with no ship flown, no stage for it (its share passes at once, the
//   map's own stage drawn across it)
// shareSteps(emit, shares) → (part, k, step): k 0…1 through that part; emit
//   (value, step) hears it, never less than it last heard
export const FLIGHT_SHARES = { world: [0, 0.45], ship: [0.45, 0.55], prepare: [0.55, 0.97] };

export const flightStages = (world, flying = true) => [
  { id: 'world', label: world, at: FLIGHT_SHARES.world[0] },
  ...(flying ? [{ id: 'ship', label: 'Your ship', at: FLIGHT_SHARES.ship[0] }] : []),
  { id: 'prepare', label: 'First light', at: FLIGHT_SHARES.prepare[0] },
];

export function shareSteps(emit, shares = FLIGHT_SHARES) {
  let shown = 0;
  return (part, k, step) => {
    const [a, b] = shares[part];
    shown = Math.max(shown, a + (b - a) * clamp01(k));
    emit(shown, step);
  };
}
