/* global window */
// Two weightings of one figure at the same moments, side by side: each
// file whole, then each close at the bone where that clip bends worst, a
// row a pose, through the dev server (npx vite --port 5188) and
// scripts/preview/skin-shot.html. The poses come from skin-clip-check.mjs
// (its --json: each bone's worst stretch, squash and radius, with the clip
// and the moment), or are named by hand.
//
//   node scripts/skin-shot.mjs <a.glb> <b.glb> <out.png> --poses clip@s@Bone,… [--dir front|side|back|three] [--cell 240x320]
//   node scripts/skin-shot.mjs <a.glb> <b.glb> <out.png> --from <clips.json> [--worst 8]
//     (--from: the worst poses of the first file and of the second, most
//     different first, each bone once)
//
// The browser as clip-shot.mjs finds it, on SwiftShader.

import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from './lib/args.mjs';
import { findChromium } from './lib/chromium.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5188';
const CHROME = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

// From skin-clip-check's report of two files: the poses where they differ
// most, worst first, one a bone. Each bad moment of either is shown on both.
export function posesFrom(results, n = 8) {
  const [a, b] = results;
  const rows = [];
  for (const bone of Object.keys(a.worst)) {
    for (const kind of ['stretch', 'squash', 'radius']) {
      for (const [who, other] of [[a, b], [b, a]]) {
        const w = who.worst[bone]?.[kind], o = other?.worst[bone]?.[kind];
        if (!w) continue;
        // how bad, as a share past what passes: stretch over 1, squash and radius under 1
        const bad = kind === 'stretch' ? Math.log(w.v) : -Math.log(Math.max(w.v, 1e-3));
        const gap = o ? Math.abs(Math.log(w.v) - Math.log(o.v)) : 0;
        rows.push({ bone, kind, clip: w.clip, t: w.t, score: bad + gap });
      }
    }
  }
  rows.sort((x, y) => y.score - x.score);
  const seen = new Set(), out = [];
  for (const r of rows) {
    if (seen.has(r.bone)) continue;
    seen.add(r.bone);
    out.push(`${r.clip}@${r.t.toFixed(2)}@${r.bone}`);
    if (out.length >= n) break;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const [a, b, out] = args._;
  const siteUrl = (f) => {
    const rel = relative(process.cwd(), join(process.cwd(), f)).split('\\').join('/');
    return `/${rel.startsWith('public/') ? rel.slice('public/'.length) : rel}`;
  };
  const poses = typeof args.from === 'string' ? posesFrom(JSON.parse(readFileSync(args.from, 'utf8')), Number(args.worst ?? 8)) : String(args.poses).split(',');
  const [cw, ch] = typeof args.cell === 'string' ? args.cell.split('x').map(Number) : [240, 320];
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: cw * 4, height: Math.min(ch * poses.length, 8000) } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const q = `files=${encodeURIComponent([a, b].map(siteUrl).join(','))}&poses=${encodeURIComponent(poses.join(','))}&w=${cw}&h=${ch}${args.dir ? `&dir=${args.dir}` : ''}`;
    await page.goto(`${BASE}/scripts/preview/skin-shot.html?${q}`);
    await page.waitForFunction(() => window.__done, null, { timeout: 600000 }).catch((e) => {
      throw new Error(errors[0] ?? e.message);
    });
    await (await page.$('canvas')).screenshot({ path: out });
    console.log(out, poses.join(' '));
  } finally {
    await browser.close();
  }
}

if (process.argv[1]?.endsWith('skin-shot.mjs')) await main();
