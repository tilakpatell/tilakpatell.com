// From the repo root, pass the directory of reveal-check OUT files, then a destination.
//   node docs/superpowers/evidence/smooth-reveal/2026-12-15-charts.mjs lab/reveal docs/superpowers/evidence/smooth-reveal
// Each run is before-<profile>.json or after-<profile>.json. To redraw from the
// archived numbers alone, pass the dated JSON file in place of the first directory.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const profiles = {
  'desktop-universe': 'Universe on desktop',
  'tablet-universe': 'Universe on a touch tablet',
  'desktop-galaxy': 'Star Wars galaxy on desktop',
  'phone-classic': 'Classic home on a phone',
};
const setups = {
  desktop: '1440 × 900   ·   2× CPU slowdown   ·   20 Mbit/s   ·   40 ms latency   ·   SwiftShader',
  tablet: '1180 × 820 at 2×   ·   4× CPU slowdown   ·   9 Mbit/s   ·   80 ms latency   ·   SwiftShader',
  phone: '390 × 844 at 3×   ·   4× CPU slowdown   ·   1.6 Mbit/s   ·   150 ms latency   ·   Chromium',
};

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const round = (n) => Number(n.toFixed(3));
const colour = { before: '#A2471C', after: '#006E70' };
const grey = '#425771';
const line = '#C7D3DF';
const duration = 15000;

export async function collect(dir, profile, stage) {
  const { summarise, sceneRequest } = await import(pathToFileURL(resolve('scripts/reveal-check.mjs')));
  const stem = join(dir, stage + '-' + profile);
  const src = read(stem + '.json');
  const [view, name] = profile.split('-');
  const run = src.results.find((r) => r.name === name);
  if (!run || run.failure || (run.view ?? src.view) !== view || (run.cpu ?? src.cpu) !== (view === 'desktop' ? 2 : 4) || !src.net) throw new Error('Check run and throttle in ' + stem);
  // Earlier runs recorded raw frames and network starts but no request type.
  // Reapply the same end-point, timing and URL rules as the current check.
  const old = Boolean(run.trace);
  const s = old ? summarise(run.trace, run.t0, { window: duration, budget: 100 }) : run;
  if (!s.work?.length || s.work.at(-1).t < duration || s.work.at(-2)?.t >= duration) throw new Error('Expected a full 15 s sample in ' + stem);
  const late = old ? run.all.filter(({ t, url, type }) =>
    t >= 0 && t < duration && sceneRequest({ url: new URL(url, 'http://localhost/').href, type: type ?? (url === '/icon.svg' ? 'Other' : undefined) }),
  ).map(({ t, url }) => ({ t, url })) : run.late;
  const missed = run.all.filter(({ status }) => status >= 400).map(({ url }) => url);
  if (old && existsSync(stem + '.log')) {
    for (const [, path] of readFileSync(stem + '.log', 'utf8').matchAll(/^fail http:\/\/127\.0\.0\.1:\d+(\/\S+)$/gm)) missed.push(path);
  }
  const loadMs = Math.round(run.t0 ?? run.loadMs);
  const tail = s.work.filter(({ t }) => t > 10000 && t <= duration).length;
  const scroll = run.scroll;
  return {
    loadMs, frames: s.frames, tail, steady: tail ? s.steady : null, ratio: tail ? round(s.max / s.steady) : null,
    max: s.max, p50: s.p50, p95: s.p95, limit: s.limit, over: s.over, overFirst5: s.overFirst5,
    links: s.links, tex: s.tex, lateFirst5: late.filter(({ t }) => t < 5000).length, late,
    long: run.long, log: run.log, errors: run.errors, unavailable: [...new Set(missed)].sort(),
    series: s.work.map(({ t, dt }) => [round(t), round(dt)]),
    ...(scroll ? {
      cls: round(run.cls), scroll: { ...scroll, start: round(scroll.start - loadMs), max: round(scroll.max) },
    } : {
      work: s.work.map(({ links, tex, texMB, draws, tris, glMs, main, slow }) =>
        ({ links, tex, texMB: round(texMB), draws, tris, glMs: round(glMs), main: round(main), slow })),
    }),
  };
}

const num = (n) => n.toLocaleString('en-GB', { maximumFractionDigits: 1 });
const ratio = (r) => r.ratio == null ? '—' : r.ratio.toFixed(2) + '×';
const label = (x, y, text, px = 15, ink = grey, weight = 400, align = 'start') =>
  `<text x="${x}" y="${y}" font-size="${px}" font-weight="${weight}" fill="${ink}" text-anchor="${align}">${text}</text>`;
const rule = (x, y, x2, y2, stroke = line, dash = '') =>
  `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-dasharray="${dash || 'none'}"/>`;
const box = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;

export function render(profile, pair, date) {
  const phone = profile === 'phone-classic';
  const title = profiles[profile] + ' · First 15 seconds';
  const rows = Object.entries(pair);
  const left = 208, right = 1080, height = 158;
  const x = (t) => round(left + t * (right - left) / duration);
  const peak = Math.max(50, ...rows.map(([, r]) => r.max));
  const magnitude = 10 ** Math.floor(Math.log10(peak / 3));
  const tick = magnitude * [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * magnitude * 3 >= peak);
  const top = tick * 3;
  const desc = rows.map(([stage, r]) => `${stage} • ${r.frames} intervals, longest ${num(r.max)} ms, ${r.lateFirst5} requests in the first 5 s${phone ? ', ' + r.scroll.over50 + ' scroll frames over 50 ms' : ''}.`).join(' ');
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="786" viewBox="0 0 1120 786" role="img" aria-labelledby="title desc" font-family="Arial, Liberation Sans, sans-serif">',
    `<title id="title">${title}</title><desc id="desc">${desc}</desc>`,
    box(0, 0, 1120, 786, '#FFFFFF'),
    label(40, 54, title, 32, '#122945', 700),
    label(right, 53, date, 16, grey, 400, 'end'),
    label(40, 85, setups[profile.split('-')[0]], 18),
    rule(40, 108, right, 108),
    box(40, 109, right - 40, 38, '#F1F5F8'),
  ];
  const columns = [
    [56, 'Run'], [266, 'Reveal'], [434, 'Fetches in 5 s'], [587, 'Worst (ms)'],
    [733, 'Steady (ms)'], [892, 'Worst ÷ steady'], [1061, phone ? 'Scroll > 50 ms' : 'Over budget'],
  ];
  columns.forEach(([end, name], i) => svg.push(label(end, 134, name, 16, grey, 700, i ? 'end' : 'start')));
  for (const [index, [stage, r]] of rows.entries()) {
    const ink = colour[stage];
    const ty = 176 + 44 * index;
    const name = stage === 'before' ? 'Before' : 'After';
    const row = [name, (r.loadMs / 1000).toFixed(1) + ' s', r.lateFirst5, num(r.max), r.steady == null ? '—' : num(r.steady), ratio(r), phone ? r.scroll.over50 : r.over];
    columns.forEach(([end], i) => svg.push(label(end, ty, row[i], 21, i ? '#172D46' : ink, i ? 400 : 700, i ? 'end' : 'start')));
    svg.push(rule(40, ty + 15, right, ty + 15));
    const y0 = 296 + index * 197;
    const y = (value) => round(y0 + height * (1 - value / top));
    svg.push(label(40, y0 + 56, name, 20, ink, 700), label(40, y0 + 83, r.frames + ' intervals', 15), label(40, y0 + 105, r.tail + ' in last 5 s', 15));
    svg.push(box(left, y0, x(5000) - left, height, '#F2F6FA'), box(x(10000), y0, right - x(10000), height, '#F2F6FA'));
    for (const t of [0, 5000, 10000, 15000]) svg.push(rule(x(t), y(top), x(t), y(0), line, '3 3'));
    for (const v of [0, tick, tick * 2, top]) svg.push(rule(left, y(v), right, y(v), v ? line : '#8092A4'), label(left - 13, y(v) + 5, num(v), 15, grey, 400, 'end'));
    // Height is the measured interval. Span the actual sampled time from
    // start to end, clipping only the horizontal extent at 15 seconds.
    const bars = [], caps = [];
    let start = 0;
    for (const [end, ms] of r.series) {
      const a = x(start), b = x(Math.min(end, duration)), h = y(ms);
      bars.push(`M${a} ${y(0)}V${h}H${b}V${y(0)}Z`);
      caps.push(`M${a} ${h}H${b}`);
      start = end;
    }
    svg.push(`<path d="${bars.join('')}" fill="${ink}" fill-opacity=".21"/>`, `<path d="${caps.join('')}" fill="none" stroke="${ink}" stroke-width="2.5"/>`);
    if (phone) svg.push(rule(left, y(50), right, y(50), '#33465D', '5 4'));
    if (r.series.length < 30) {
      for (const [end, ms] of r.series) {
        const a = x(end - ms), b = x(Math.min(end, duration));
        if (b - a >= 94) svg.push(label(round((a + b) / 2), y(ms) + (ms / top >= 0.21 ? 24 : -10), num(ms), 16, ink, 700, 'middle'));
      }
    }
  }
  svg.push(label(40, 270, 'Frame time (ms)', 17, '#172D46', 700));
  const key = phone ? 'The dashed line marks 50 ms. Steady uses the last 5 s.' : 'Software rendering gives too few frames to judge hardware pacing';
  svg.push(label(right, 270, key, 16, grey, 400, 'end'));
  for (const t of [0, 5000, 10000, 15000]) svg.push(label(x(t), 678, t / 1000 + ' s', 16, grey, 700, 'middle'));
  svg.push(rule(40, 701, right, 701), label(40, 731, 'Each bar spans one interval after reveal. The final bar keeps its full height even when it ends beyond 15 s.', 17));
  svg.push(label(40, 758, phone ? 'Scrolling starts after 5 s. The scroll count covers the whole trip to the foot of the feed, including time after this chart.' : 'Steady uses the upper median of intervals ending in the last 5 s. A dash means no sample.', 17));
  return svg.join('\n') + '\n</svg>\n';
}

async function main(input, out) {
  if (!input || !out) throw new Error('Pass a run directory or summary JSON, then an output directory');
  const archived = input.endsWith('.json');
  const data = archived ? read(input) : { date: process.env.DAY ?? new Date().toISOString().slice(0, 10), profiles: {} };
  if (!archived) {
    for (const id of Object.keys(profiles)) data.profiles[id] = { before: await collect(input, id, 'before'), after: await collect(input, id, 'after') };
  }
  mkdirSync(out, { recursive: true });
  if (!archived) writeFileSync(join(out, data.date + '-smooth-reveal.json'), JSON.stringify(data, null, 1) + '\n');
  for (const [id, pair] of Object.entries(data.profiles)) {
    writeFileSync(join(out, data.date + '-' + id + '.svg'), render(id, pair, data.date));
    for (const [stage, r] of Object.entries(pair)) console.log(id, stage, r.loadMs, r.frames, r.lateFirst5, r.late.length, r.max, r.steady, r.ratio, r.over, r.scroll?.over50);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main(...process.argv.slice(2));
