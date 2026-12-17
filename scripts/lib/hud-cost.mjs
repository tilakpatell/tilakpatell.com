// The arithmetic of the HUD's cost (scripts/combat-ui-cost.mjs): what a scene's samples come to with the HUD and
// without it, the share the HUD takes of a frame, the offenders in order and the budget a scene is held to. Pure:
// the script collects in a browser and hands the samples here. Tested beside it.

const round = (n, d = 3) => +(+n).toFixed(d);

// the count, the mean, the middle, the 95th in a hundred and the worst of a list of numbers
export const spread = (xs) => {
  if (!xs.length) return { n: 0, mean: 0, p50: 0, p95: 0, max: 0 };
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return {
    n: s.length,
    mean: round(s.reduce((a, b) => a + b, 0) / s.length),
    p50: round(at(0.5)),
    p95: round(at(0.95)),
    max: round(s[s.length - 1]),
  };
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
  return {
    with: round(withHud),
    without: round(without),
    delta: round(delta),
    share: withHud > 0 ? round(delta / withHud) : 0,
  };
};

// a cost in ms as a share of a frame at 60 and at 120 a second
export const frameShare = (ms) => ({
  ms: round(ms),
  of60: round(ms / (1000 / 60)),
  of120: round(ms / (1000 / 120)),
});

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
    const row = by.get(r.target) ?? {
      target: r.target,
      writes: 0,
      idle: 0,
      perFrame: 0,
      kinds: {},
    };
    row.writes++;
    const kind = r.type === 'attributes' ? r.name : r.type === 'characterData' ? 'text' : r.type;
    row.kinds[kind] = (row.kinds[kind] ?? 0) + 1;
    if (r.old === r.now) {
      row.idle++;
      idle++;
    }
    by.set(r.target, row);
  }
  const rows = [...by.values()].map((r) => ({ ...r, perFrame: frames > 0 ? round(r.writes / frames) : 0 })).sort((a, b) => b.writes - a.writes);
  return {
    perFrame: frames > 0 ? round(records.length / frames) : 0,
    idlePerFrame: frames > 0 ? round(idle / frames) : 0,
    rows,
  };
};

// React's commits ({ t: ms, names: [the components that rendered] }) over a span of ms
export const commitsBy = (commits, ms) => {
  const tally = new Map();
  for (const c of commits) for (const n of c.names) tally.set(n, (tally.get(n) ?? 0) + 1);
  const roots = new Map(); // (the highest component that rendered in a commit: what set it off, or its nearest parent)
  for (const c of commits) if (c.names.length) roots.set(c.names[0], (roots.get(c.names[0]) ?? 0) + 1);
  const order = (m) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);
  return {
    commits: commits.length,
    perSecond: ms > 0 ? round(commits.length / (ms / 1000)) : 0,
    top: order(tally),
    roots: order(roots),
  };
};

// CDP's LayerTree, each layer marked `hud` when its node is in the HUD: how many, the HUD's memory (4 bytes a
// pixel of a layer that draws), why they were made, and the largest of them by what they are
export const layersOf = (layers) => {
  const hud = layers.filter((l) => l.hud);
  const reasons = {};
  for (const l of hud) for (const r of l.reasons ?? []) reasons[r] = (reasons[r] ?? 0) + 1;
  return {
    all: layers.length,
    hud: hud.length,
    hudBytes: hud.filter((l) => l.drawsContent).reduce((a, l) => a + l.width * l.height * 4, 0),
    reasons,
    top: hud
      .filter((l) => l.drawsContent)
      .map((l) => ({ label: l.label ?? '?', width: l.width, height: l.height, bytes: l.width * l.height * 4, reasons: l.reasons ?? [] }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 12),
  };
};

// the HUD's parts by what each takes off a frame (ms), the largest first, those that take nothing left out
export const rankOffenders = (rows) =>
  rows
    .filter((r) => r.ms > 0)
    .sort((a, b) => b.ms - a.ms)
    .map((r, i) => ({ rank: i + 1, ...r }));

// the counts a scene is held to (any number its row names); milliseconds only where the frame's time means
// something (a real GPU)
export const COUNTS = ['commitsPerFrame', 'layoutsPerFrame', 'forcedLayouts', 'writesPerFrame', 'recalcElementsPerFrame'];
const rowFor = (table, name) =>
  table.default
    ? {
        ...table.default,
        ...(table.scenes?.[name] ?? {}),
        ms: {
          ...(table.default.ms ?? {}),
          ...(table.scenes?.[name]?.ms ?? {}),
        },
      }
    : table;
export const overBudget = (scene, table, { timing }) => {
  const row = rowFor(table, scene.name);
  const over = [];
  for (const [k, max] of Object.entries(row)) if (typeof max === 'number' && typeof scene[k] === 'number' && scene[k] > max) over.push({ scene: scene.name, what: k, is: scene[k], max });
  if (timing) for (const [k, max] of Object.entries(row.ms ?? {})) if (scene.ms?.[k] != null && scene.ms[k] > max) over.push({ scene: scene.name, what: `ms.${k}`, is: scene.ms[k], max });
  return over;
};

// a layout or a style pass run inside a script (a box read in the frame loop after a write): forced. Where each
// was asked for, by the top of its stack (a path from the repository's root, its line 1-based, the function)
const SCRIPT = new Set(['FireAnimationFrame', 'FunctionCall', 'TimerFire', 'EventDispatch', 'EvaluateScript', 'v8.callFunction', 'RunMicrotasks']);
const placeOf = (frame) => {
  if (!frame) return 'unknown';
  const path = String(frame.url ?? '')
    .replace(/^[a-z]+:\/\/[^/]+\//, '')
    .replace(/[?#].*$/, '');
  return `${path}:${frame.lineNumber ?? 0} ${frame.functionName || '(anonymous)'}`;
};
export const forcedOf = (events, { pid, tid }) => {
  const mine = events.filter((e) => e.ph === 'X' && e.pid === pid && e.tid === tid);
  const scripts = mine.filter((e) => SCRIPT.has(e.name));
  const inside = (e) => scripts.some((s) => e.ts >= s.ts && e.ts + (e.dur ?? 0) <= s.ts + (s.dur ?? 0));
  const forced = mine.filter((e) => (e.name === 'Layout' || e.name === 'UpdateLayoutTree') && inside(e));
  const where = new Map();
  for (const e of forced) {
    const stack = e.args?.beginData?.stackTrace ?? e.args?.data?.stackTrace ?? [];
    // (the first frame in the site's own code: the bench's wrappers in the page, a canvas font's, sit above it)
    const k = placeOf(stack.find((f) => /\/src\//.test(f.url ?? '')) ?? stack[0]);
    where.set(k, (where.get(k) ?? 0) + 1);
  }
  return {
    count: forced.length,
    ms: round(forced.reduce((a, e) => a + (e.dur ?? 0) / 1000, 0)),
    where: [...where.entries()].map(([at, count]) => ({ at, count })).sort((a, b) => b.count - a.count),
  };
};

// the elements whose style was worked out again, over a trace (UpdateLayoutTree's elementCount)
export const recalcElements = (events, { pid, tid }) =>
  events.filter((e) => e.ph === 'X' && e.pid === pid && e.tid === tid && e.name === 'UpdateLayoutTree').reduce((a, e) => a + (e.args?.elementCount ?? e.args?.beginData?.elementCount ?? 0), 0);

// a line of a module as the dev server serves it (its imports rewritten, its indents tabs), back to the same words
// in the file on disk: the nearest line with the same text, or the line itself when no line has it
export const sourceLine = (served, source, line) => {
  const norm = (s) => s.replace(/["'`]/g, "'").replace(/\s+/g, ' ').trim(); // (the dev server writes a string's quotes its own way)
  const want = norm(served.split('\n')[line - 1] ?? '');
  if (!want) return line;
  let best = null;
  source.split('\n').forEach((s, i) => {
    if (norm(s) === want && (best == null || Math.abs(i + 1 - line) < Math.abs(best - line))) best = i + 1;
  });
  return best ?? line;
};

// DOM writes a frame over the frames recorded (`frames`, their numbers), a frame with none counted as none: the
// middle and the worst, and the writes that change nothing, a frame
export const writeSpread = (records, frames) => {
  const n = new Map(frames.map((f) => [f, 0]));
  let idle = 0;
  for (const r of records) {
    if (!n.has(r.frame)) continue;
    n.set(r.frame, n.get(r.frame) + 1);
    if (r.old === r.now) idle++;
  }
  const s = spread([...n.values()]);
  return { p50: s.p50, max: s.max, idlePerFrame: frames.length ? round(idle / frames.length) : 0 };
};

// the components that are the fight's HUD: a commit that renders one is the HUD's (the page's own commits are not)
export const HUD_COMPONENTS = ['FlightHud', 'HeldButton', 'Cluster', 'Vitals', 'Arms', 'Powers', 'Abilities', 'Reticle', 'GunnerHud', 'Faces', 'Face', 'PowerBar', 'AttackSight', 'HudShift', 'FlightSettings', 'WarHud', 'StarfighterHud', 'Interior'];
export const hudCommits = (commits, frames, names = HUD_COMPONENTS) => {
  const set = new Set(names);
  const hud = commits.filter((c) => c.names.some((n) => set.has(n)));
  const by = new Map();
  for (const c of hud) for (const n of new Set(c.names)) if (set.has(n)) by.set(n, (by.get(n) ?? 0) + 1);
  return { commits: hud.length, perFrame: frames > 0 ? round(hud.length / frames) : 0, by: [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
};

// each measure beside its target, and how far over it is (0 when within)
export const gapTo = (held, target) =>
  Object.entries(target)
    .filter(([k, t]) => typeof t === 'number' && typeof held[k] === 'number')
    .map(([k, t]) => ({ what: k, is: held[k], target: t, gap: round(Math.max(0, held[k] - t)) }));

// the components a React commit rendered, from its root's current fiber: a function (or a memo's or forwardRef's
// inner one) that did work this commit (flag 1, PerformedWork). Below a fiber whose child is its alternate's child
// nothing rendered (React reused the subtree, and its flags are from an earlier commit), so the walk does not go
// there: the rule React's own devtools use. Self-contained, so the page can be given its source.
export function renderedNames(top) {
  const out = [];
  const stack = [top];
  let seen = 0;
  while (stack.length && seen < 20000) {
    const f = stack.pop();
    seen++;
    const t = f.type;
    if (f.flags & 1) {
      if (typeof t === 'function') out.push(t.displayName || t.name || 'anonymous');
      else if (t && typeof t === 'object' && (t.render || t.type)) {
        const inner = t.render || t.type;
        out.push(t.displayName || inner.displayName || inner.name || 'anonymous');
      }
    }
    if (f.sibling) stack.push(f.sibling);
    if (f.child && !(f.alternate && f.alternate.child === f.child)) stack.push(f.child);
  }
  return out;
}
