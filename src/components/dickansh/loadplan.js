// What the world's front door says while it loads (./DickanshLoading.jsx),
// pure and tested. The bar is real: each stage is something the scene tells
// the page it has started (./scene.js's create: the Telugu face, the
// gateway, the island, the models and pictures it fetches) or the hook's own
// prepare (lib/three/useScene: the pictures sent, the shaders compiled, the
// first frame drawn out of sight), and each has its stretch of the bar,
// filled by how far that stage says it is. Only the first, the scene's own
// code coming over the network, has no count to give: it creeps toward the
// end of its stretch, never past it. And the bar never goes back (`rise`).
//
// STAGES, PARTY_STAGES, TIFFIN_STAGES: [{ id, at, words }], `at` where on the bar each starts
// place(stages, id, k) → 0…1: stage `id`, `k` of the way through
// fromPrepare(value, step) → 0…1: the hook's prepare progress (gpuWork's prepareScene: one number over its three steps) as a share of `step`
// worldAt({ status, boot, progress, waited }) → { step, value }: where the world's load is
// stageOf(stages, value) → the stage the bar is in
// rise(was, now) → the bar, never back
// kolamFills(n, value) → n strokes' fills, 0…1, drawn one after another
// tipsFor(touch) → the tips, in a finger's words or a mouse's

export const STAGES = [
  { id: 'fetch', at: 0, words: 'Opening the temple doors' },
  { id: 'face', at: 0.08, words: 'Painting the Telugu signs' },
  { id: 'gate', at: 0.13, words: 'Raising the gopuram' },
  { id: 'universe', at: 0.25, words: 'Floating the island' },
  { id: 'assets', at: 0.34, words: 'Carrying in the stone and the brass' },
  { id: 'pictures', at: 0.6, words: 'Drawing the kolam' },
  { id: 'shaders', at: 0.7, words: 'Lighting the lamps' },
  { id: 'first draw', at: 0.93, words: 'Opening the gates' },
];

// the party at Granby Ct, the first time it's wanted (./herostage.js)
export const PARTY_STAGES = [
  { id: 'fetch', at: 0, words: 'Sending for the band' },
  { id: 'build', at: 0.25, words: 'Stringing the lights at Granby Ct' },
  { id: 'models', at: 0.5, words: 'Walking in the elephants' },
  { id: 'shaders', at: 0.6, words: 'Lighting the lamps' },
];

// the Tiffin House's life, the first time you walk up to it
export const TIFFIN_STAGES = [
  { id: 'fetch', at: 0, words: 'Heating the tawa' },
  { id: 'build', at: 0.6, words: 'Setting out the steel plates' },
];

const unit = (k) => (Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0);

export function place(stages, id, k) {
  const i = stages.findIndex((s) => s.id === id);
  if (i < 0) return 0;
  const from = stages[i].at;
  const to = i + 1 < stages.length ? stages[i + 1].at : 1;
  return from + (to - from) * unit(k);
}

// gpuWork's prepareScene shares its one number out among its steps so (its `share`)
const SHARE = { pictures: [0, 0.35], shaders: [0.35, 0.8], 'first draw': [0.8, 1] };
export function fromPrepare(value, step) {
  const s = SHARE[step];
  if (!s) return 0;
  return unit((value - s[0]) / (s[1] - s[0]));
}

// the module's own download: most of its stretch by CREEP ms, never all of it
const CREEP = 4000;
export function worldAt({ status = 'idle', boot = null, progress = null, waited = 0 } = {}) {
  if (status === 'on') return { step: 'first draw', value: 1 };
  if (status === 'ready') return { step: 'first draw', value: place(STAGES, 'first draw', 0.6) };
  if (status === 'preparing') {
    const step = SHARE[progress?.step] ? progress.step : 'pictures';
    return { step, value: place(STAGES, step, fromPrepare(progress?.value ?? 0, step)) };
  }
  if (boot?.step && STAGES.some((s) => s.id === boot.step)) return { step: boot.step, value: place(STAGES, boot.step, boot.value) };
  const w = Math.max(0, Number(waited) || 0);
  return { step: 'fetch', value: place(STAGES, 'fetch', 0.9 * (1 - Math.exp(-w / CREEP))) };
}

export function stageOf(stages, value) {
  const v = unit(value);
  let at = stages[0];
  for (const s of stages) if (v >= s.at) at = s;
  return at;
}

export const rise = (was, now) => (Number.isFinite(now) ? Math.max(was, unit(now)) : was);

export function kolamFills(n, value) {
  const v = unit(value) * n;
  return Array.from({ length: n }, (_, i) => Math.round(unit(v - i) * 10000) / 10000);
}

// what the world offers, from ./ways.js and the menu (./WorldMenu.jsx): a mouse's words, then a finger's
const TIPS = [
  ['Drag to look round the courtyard before you go in.', 'Drag to look round the courtyard before you go in.'],
  ['Scroll to come closer, or further off.', 'Pinch to come closer, or further off.'],
  ['Click the portal, or press Enter, to cross over to the island.', 'Tap the portal to cross over to the island.'],
  ['H at the gate starts the hero’s entry.', 'Hero entry, at the foot of the gate, starts his entrance.'],
  ['P on the island takes you to the party at Granby Ct.', 'The party button on the island takes you to Granby Ct.'],
  ['E on the island walks it on foot: Shift runs, Space jumps.', 'Walk the island on foot: the stick moves you, a drag looks round.'],
  ['Esc backs out a step at a time, then opens the menu.', 'The menu in the top corner has every place a tap away.'],
  ['The menu’s To do tab lists everything still to find.', 'The menu’s To do tab lists everything still to find.'],
];
export const tipsFor = (touch) => TIPS.map((t) => t[touch ? 1 : 0]);
