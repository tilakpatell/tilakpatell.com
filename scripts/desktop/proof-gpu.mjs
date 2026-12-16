// The pure half of a desktop proof (scripts/desktop/proof-run.mjs): the
// browser's flags moved onto the graphics chip, what counts as software, a
// frame-time summary, and the GPU's line from nvidia-smi. Tested beside.

// A renderer string that is not the chip: SwiftShader, Mesa's llvmpipe,
// Microsoft's Basic Render Driver (WARP), or nothing at all.
export const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|microsoft basic|warp|software/i;
export const isSoftware = (renderer) => !renderer || SOFTWARE.test(renderer);

// Flags that put a browser in software, or on another backend: dropped.
const DROP = /^--(use-angle|use-gl|enable-unsafe-swiftshader|use-webgpu-adapter|disable-gpu|disable-gpu-compositing|disable-software-rasterizer|enable-features=Vulkan)(=|$)/;

// A script's own launch flags → the same, on the chip: ANGLE on Direct3D 11
// (WebGL 2, as the site's visitors on Windows draw), WebGPU on (D3D12),
// without vsync or the frame-rate cap when `uncapped` (a frame's time is
// what it cost), and the page's heap held to `heapMb`.
export function gpuArgs(args = [], { angle = 'd3d11', uncapped = false, heapMb = 4096 } = {}) {
  const kept = args.filter((a) => !DROP.test(a) && !a.startsWith('--js-flags='));
  const out = [...kept, '--use-gl=angle', `--use-angle=${angle}`, '--enable-unsafe-webgpu', '--disable-blink-features=WebGPUExperimentalFeatures', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', `--js-flags=--max-old-space-size=${heapMb}`];
  if (uncapped) out.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
  return [...new Set(out)];
}

// Frame deltas (ms) → the summary a proof reports.
export function frameStats(deltas, budgetMs = 16.7) {
  const d = deltas.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!d.length) return { frames: 0 };
  const at = (q) => d[Math.min(d.length - 1, Math.floor(q * d.length))];
  const r = (x) => Math.round(x * 100) / 100;
  const total = d.reduce((s, x) => s + x, 0);
  return { frames: d.length, fps: r((1000 * d.length) / total), median: r(at(0.5)), p95: r(at(0.95)), p99: r(at(0.99)), worst: r(d[d.length - 1]), overBudget: d.filter((x) => x > budgetMs).length, budgetMs };
}

// nvidia-smi --query-gpu=name,driver_version,memory.total,memory.used --format=csv,noheader,nounits
// → the first card { name, driver, totalMb, usedMb }, or null
export function gpuLine(csv) {
  const line = String(csv ?? '').trim().split(/\r?\n/)[0];
  if (!line) return null;
  const [name, driver, total, used] = line.split(',').map((s) => s.trim());
  if (!name || !driver) return null;
  return { name, driver, totalMb: Number(total) || null, usedMb: Number(used) || null };
}

// A route and its level → the address the proof opens: the level pinned by
// ?quality= (a pin outranks what is kept), calibration off so every chip
// draws the level's own pixels (galaxy-check does the same).
export const addressOf = (base, route, level) => `${base}/?quality=${level}&calibrate=off#${route}`;

// A picture's name says its subject, its view and its level:
// "/galaxy/yavin/surface" + "ultra" → "galaxy-yavin-surface.as-opened.ultra"
// (a sheet takes the route as it opens; several angles of a subject are its
// own shot script's, run as a `script` proof)
export const shotName = (route, level, view = 'as-opened') => `${route.replace(/^\/+/, '').replace(/[^A-Za-z0-9@.-]+/g, '-') || 'home'}.${view}.${level}`;

// A picture is blank when every channel is one flat value (sharp's stats():
// each channel's standard deviation under 1.5 of 255): a black, white or
// cleared canvas, never a scene.
export const isBlank = (stats) => Boolean(stats?.channels?.length) && stats.channels.slice(0, 3).every((c) => c.stdev < 1.5);

// The VRAM a proof starts with decides what its frame times mean: under
// PERF_FLOOR_MB free (the local model server holds the rest), Windows pages
// a 4K scene's textures into shared memory, so a time is not a performance
// measurement and the result says so.
export const PERF_FLOOR_MB = 8192;
export const measurementOf = (freeMb) => (freeMb == null ? 'unknown: no nvidia-smi' : freeMb >= PERF_FLOOR_MB ? 'performance' : `not a performance measurement: ${(freeMb / 1024).toFixed(1)} GB of VRAM free at the start (the machine's other jobs hold the rest; under ${PERF_FLOOR_MB / 1024} GB a 4K scene spills into shared memory)`);

// Windows' GPU memory counters (proof-run.mjs's PowerShell sampler prints one
// JSON line a sample: the adapter's and the browser's dedicated and shared
// bytes) → the run's peaks in MB, folded into `m`.
export function foldVram(m, line) {
  let x;
  try {
    x = JSON.parse(line);
  } catch {
    return m;
  }
  const mb = (b) => (Number.isFinite(b) ? Math.round(b / 2 ** 20) : null);
  const peak = (k, v) => (v == null ? m[k] ?? null : Math.max(m[k] ?? 0, v));
  return { ...m, adapterDedicatedPeakMb: peak('adapterDedicatedPeakMb', mb(x.ad)), adapterSharedPeakMb: peak('adapterSharedPeakMb', mb(x.as)), browserDedicatedPeakMb: peak('browserDedicatedPeakMb', mb(x.bd)), browserSharedPeakMb: peak('browserSharedPeakMb', mb(x.bs)) };
}

// The run's verdict from its rows: red on any software renderer, any page
// that did not load, a lost GL context, a blank picture, a script that
// exited red, a script that drew but wrote no picture under OUT.
export function verdict({ renderers = [], rows = [], exit = 0, draws = true, lost = [], blank = [], pictures = null }) {
  const why = [];
  for (const l of lost) why.push(`GL context lost${l.where ? ` (${l.where})` : ''}`);
  for (const b of blank) why.push(`blank picture: ${b}`);
  if (draws && !renderers.length) why.push('no renderer was recorded: nothing drew on the chip');
  for (const r of renderers) if (isSoftware(r.renderer)) why.push(`software renderer: ${r.renderer || 'none'}${r.where ? ` (${r.where})` : ''}`);
  for (const r of rows) if (r.error) why.push(`${r.route} at ${r.level}: ${r.error}`);
  if (exit) why.push(`the script exited ${exit}`);
  if (draws && pictures === 0) why.push('no pictures: a script writes its pictures under process.env.OUT, where the runner collects them');
  return { pass: !why.length, why };
}
