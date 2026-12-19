/* global window */
// The saber fighters' sheets, at the size a player sees them: scripts/preview/saber-sheet.html
// through the dev server (npx vite --port 5188), on SwiftShader, every cell at the pixel size a 4K
// screen gives at its distance.
//
//   node scripts/saber-sheet.mjs hands <figure.glb> <figure.anim> <hilt.glb> <clip@s> <out.png>
//     both hands on the hilt at 0.5 m from four sides, the figure whole at 3 m from two
//   node scripts/saber-sheet.mjs hilts <out.png> <a.glb> [b.glb …] [--len 0.29,0.268]
//     each hilt at 0.5 m from two sides
//
// Files are given by path under the checkout (public/… is served at its root).

import { chromium } from 'playwright-core';
import { relative } from 'node:path';
import { findChromium } from './lib/chromium.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5188';
const CHROME = findChromium() ?? '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';

export const site = (f) => {
  const rel = relative(process.cwd(), f).split('\\').join('/');
  return `/${rel.startsWith('public/') ? rel.slice('public/'.length) : rel}`;
};

async function shoot(query, out, viewport) {
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`${BASE}/scripts/preview/saber-sheet.html?${query}`);
    await page
      .waitForFunction(() => window.__done, null, { timeout: 900000 })
      .catch((e) => {
        throw new Error(errors[0] ?? e.message);
      });
    await (await page.$('canvas')).screenshot({ path: out });
    console.log(out, await page.title());
  } finally {
    await browser.close();
  }
}

if (process.argv[1]?.endsWith('saber-sheet.mjs')) {
  const [mode, ...rest] = process.argv.slice(2);
  if (mode === 'hands') {
    const [figure, anim, hilt, pose, out] = rest;
    await shoot(new URLSearchParams({ mode, figure: site(figure), anim: site(anim), hilt: site(hilt), pose }), out, { width: 5120, height: 3680 });
  } else if (mode === 'hilts') {
    const li = rest.indexOf('--len');
    const len = li >= 0 ? rest.splice(li, 2)[1] : '';
    const [out, ...files] = rest;
    await shoot(new URLSearchParams({ mode, hilts: files.map(site).join(','), ...(len && { len }) }), out, { width: 4800, height: 760 * files.length });
  } else {
    console.error('usage: node scripts/saber-sheet.mjs hands|hilts …');
    process.exit(2);
  }
}
