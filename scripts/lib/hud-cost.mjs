// The arithmetic of the HUD's cost (scripts/combat-ui-cost.mjs): what a scene's samples come to with the HUD and
// without it, the share the HUD takes of a frame, the offenders in order and the budget a scene is held to. Pure:
// the script collects in a browser and hands the samples here. Tested beside it.

const round = (n, d = 3) => +(+n).toFixed(d);

// the count, the mean, the middle, the 95th in a hundred and the worst of a list of numbers
export const spread = (xs) => {
  if (!xs.length) return { n: 0, mean: 0, p50: 0, p95: 0, max: 0 };
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, mean: round(s.reduce((a, b) => a + b, 0) / s.length), p50: round(at(0.5)), p95: round(at(0.95)), max: round(s[s.length - 1]) };
};

// CDP's Performance.getMetrics, as a record
export const metricsOf = (metrics) => Object.fromEntries(metrics.map((m) => [m.name, m.value]));

// how far each counter grew between two readings; durations (seconds in CDP) in ms
export const metricsDelta = (before, after, names) => {
  const a = metricsOf(before);
  const b = metricsOf(after);
  return Object.fromEntries(names.map((n) => [n, round(((b[n] ?? 0) - (a[n] ?? 0)) * (/Duration$/.test(n) ? 1000 : 1))]));
};

export const perFrame = (totals, frames) => Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, frames > 0 ? round(v / frames, 4) : 0]));

// what the HUD adds over the same scene without it, and its share of the whole
export const shareOf = (withHud, without) => {
  const delta = Math.max(0, withHud - without);
  return { with: round(withHud), without: round(without), delta: round(delta), share: withHud > 0 ? round(delta / withHud) : 0 };
};

// a cost in ms as a share of a frame at 60 and at 120 a second
export const frameShare = (ms) => ({ ms: round(ms), of60: round(ms / (1000 / 60)), of120: round(ms / (1000 / 120)) });

// the renderer's own steps in a devtools.timeline trace, on one thread, in ms
export const STEPS = ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit'];
export const traceTotals = (events, { pid, tid }) => {
  const out = Object.fromEntries(STEPS.map((s) => [s, 0]));
  for (const e of events) if (e.ph === 'X' && e.pid === pid && e.tid === tid && e.name in out) out[e.name] += (e.dur ?? 0) / 1000;
  for (const s of STEPS) out[s] = round(out[s]);
  return out;
};

// the MutationObserver's records ({ target, type, name, old, now }), by element: how many writes a frame, and how
// many changed nothing (the same value written again)
export const writesByTarget = (records, frames) => {
  const by = new Map();
  let idle = 0;
  for (const r of records) {
    const row = by.get(r.target) ?? { target: r.target, writes: 0, idle: 0, perFrame: 0, kinds: {} };
    row.writes++;
    const kind = r.type === 'attributes' ? r.name : r.type === 'characterData' ? 'text' : r.type;
    row.kinds[kind] = (row.kinds[kind] ?? 0) + 1;
    if (r.type !== 'childList' && r.old === r.now) {
      row.idle++;
      idle++;
    }
    by.set(r.target, row);
  }
  const rows = [...by.values()].map((r) => ({ ...r, perFrame: frames > 0 ? round(r.writes / frames) : 0 })).sort((a, b) => b.writes - a.writes);
  return { perFrame: frames > 0 ? round(records.length / frames) : 0, idlePerFrame: frames > 0 ? round(idle / frames) : 0, rows };
};

// React's commits ({ t: ms, names: [the components that rendered] }) over a span of ms
export const commitsBy = (commits, ms) => {
  const tally = new Map();
  for (const c of commits) for (const n of c.names) tally.set(n, (tally.get(n) ?? 0) + 1);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);
  return { commits: commits.length, perSecond: ms > 0 ? round(commits.length / (ms / 1000)) : 0, top };
};

// CDP's LayerTree, each layer marked `hud` when its node is in the HUD: how many, the HUD's memory (4 bytes a
// pixel of a layer that draws), and why they were made
export const layersOf = (layers) => {
  const hud = layers.filter((l) => l.hud);
  const reasons = {};
  for (const l of hud) for (const r of l.reasons ?? []) reasons[r] = (reasons[r] ?? 0) + 1;
  return { all: layers.length, hud: hud.length, hudBytes: hud.filter((l) => l.drawsContent).reduce((a, l) => a + l.width * l.height * 4, 0), reasons };
};

// the HUD's parts by what each takes off a frame (ms), the largest first, those that take nothing left out
export const rankOffenders = (rows) =>
  rows
    .filter((r) => r.ms > 0)
    .sort((a, b) => b.ms - a.ms)
    .map((r, i) => ({ rank: i + 1, ...r }));

// the counts a scene is held to; milliseconds only where the frame's time means something (a real GPU)
export const COUNTS = ['commitsPerFrame', 'layoutsPerFrame', 'forcedLayouts', 'writesPerFrame', 'recalcElementsPerFrame'];
const rowFor = (table, name) => (table.default ? { ...table.default, ...(table.scenes?.[name] ?? {}), ms: { ...(table.default.ms ?? {}), ...(table.scenes?.[name]?.ms ?? {}) } } : table);
export const overBudget = (scene, table, { timing }) => {
  const row = rowFor(table, scene.name);
  const over = [];
  for (const k of COUNTS) if (row[k] != null && scene[k] != null && scene[k] > row[k]) over.push({ scene: scene.name, what: k, is: scene[k], max: row[k] });
  if (timing) for (const [k, max] of Object.entries(row.ms ?? {})) if (scene.ms?.[k] != null && scene.ms[k] > max) over.push({ scene: scene.name, what: `ms.${k}`, is: scene.ms[k], max });
  return over;
};
