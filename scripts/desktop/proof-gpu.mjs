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

// "/galaxy/hoth/surface" + "ultra" → "galaxy-hoth-surface.ultra"
export const shotName = (route, level) => `${route.replace(/^\/+/, '').replace(/[^A-Za-z0-9@.-]+/g, '-') || 'home'}.${level}`;

// The run's verdict from its rows: red on any software renderer, any page
// that did not load, a script that exited red.
export function verdict({ renderers = [], rows = [], exit = 0, draws = true }) {
  const why = [];
  if (draws && !renderers.length) why.push('no renderer was recorded: nothing drew on the chip');
  for (const r of renderers) if (isSoftware(r.renderer)) why.push(`software renderer: ${r.renderer || 'none'}${r.where ? ` (${r.where})` : ''}`);
  for (const r of rows) if (r.error) why.push(`${r.route} at ${r.level}: ${r.error}`);
  if (exit) why.push(`the script exited ${exit}`);
  return { pass: !why.length, why };
}
