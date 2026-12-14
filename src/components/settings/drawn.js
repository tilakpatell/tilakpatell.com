// What the settings panel says of the picture as it is, so its rows name
// what is drawn rather than what a level could draw (the owner, 2026-12-14:
// it said High and “2×” on a laptop whose map had been softened to half).
// Pure: the panel hands over lib/device's quality() and the runtime it
// peeked at (Drawn.jsx, SettingsContent.jsx).
//
//   autoHint({ auto, why }) → the Quality row's sentence under Auto: the
//     level, and what holds it under the one the chip's name earns
//     (lib/device's autoWhy: 'measured', 'struggled', 'tier')
//   resolutionHint({ level, ceiling }) → the Render resolution row's
//     sentence, in pixels drawn for one of the display's
//   drawnNow(rt, { dpr }) → { ratio, percent, step, built, world } | null:
//     the pixels the world that is up draws for each of the page's now (its
//     own `drawnRatio()` where it softens through its own passes, else the
//     canvas's ratio, under the chain's internal scale for a world that
//     keeps its canvas), as a percentage of the display's as the slider
//     counts them, the pace's step it is at, and the level the runtime
//     started it at
//   drawnLine(drawn) → the sentence, or null

const LABEL = { low: 'Low', mid: 'Medium', high: 'High', ultra: 'Ultra' };
const KEPT = ' A level you pick yourself is never held down.';
const HELD = {
  measured: (l) => `: the map measured how much this chip can draw as it loaded, and ${l} is what it carries. It is measured again in a month.${KEPT}`,
  struggled: () => `, held there after it struggled at Ultra.${KEPT}`,
  tier: () => `: its graphics chip is a weak one, or was slow or lost in the renderer’s own test.${KEPT}`,
};

export function autoHint({ auto, why = null } = {}) {
  const level = LABEL[auto] ?? auto;
  return `Auto picks ${level} on this machine${HELD[why]?.(level) ?? '.'}`;
}

export function resolutionHint({ level, ceiling = 2 } = {}) {
  const head = 'How many pixels are drawn for each of your display’s: 100% is one for one.';
  const name = LABEL[level] ?? level;
  if (!(ceiling > 1)) return `${head} ${name} stops there, so more than 100% changes nothing.`;
  return `${head} ${name} stops at ${ceiling} for one; Preset default may add a few to smooth edges.`;
}

const positive = (x) => (Number.isFinite(x) && x > 0 ? x : null);

export function drawnNow(rt, { dpr = 1 } = {}) {
  const up = rt?.current;
  if (!up) return null;
  const q = rt.quality ?? {};
  const own = positive(up.world?.drawnRatio?.());
  const canvas = positive(rt.gfx?.renderer?.getPixelRatio?.());
  // (a world that keeps its canvas softens inside its chain: quality.js's `internal`)
  const ratio = own ?? (canvas == null ? null : canvas * (up.module?.sharpness === 'own' ? (positive(q.internal) ?? 1) : 1));
  if (ratio == null) return null;
  return { ratio, percent: Math.round((ratio / (positive(dpr) ?? 1)) * 100), step: q.level ?? 0, built: q.detail ?? null, world: up.module?.id ?? null };
}

export function drawnLine(drawn) {
  if (!drawn) return null;
  return `Drawing at ${drawn.percent}% now${drawn.step > 0 ? ': lowered to keep the frames coming.' : '.'}`;
}
