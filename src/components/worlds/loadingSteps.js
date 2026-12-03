// What a world getting ready says it's doing (components/worlds/LoadingVeil),
// by its step's name (lib/three/gpuWork's prepareScene, a world's prepare).
export const STEP_WORDS = {
  load: 'Fetching the world',
  ship: 'Bringing your ship in',
  pictures: 'Sending pictures to the graphics chip',
  shaders: 'Compiling shaders',
  'first draw': 'Drawing it once',
  bake: 'Baking the light',
  tune: 'Tuning for this screen',
};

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

// A prepare's onProgress that sets React state no more than once a step
// change or a percent's worth (a prepare reports on every picture sent).
export function throttled(set) {
  let shown = { value: -1, step: '' };
  return (value, step) => {
    if (step === shown.step && value - shown.value < 0.01 && value < 1) return;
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
