/* global document, getComputedStyle */
// The flight HUD grows with the screen (runtime/hud/flight/flight.css's --hud-zoom): the universe map is opened at
// 1280, 1920, 2560 and 3840 wide and the drawn sizes are read off the page, then held to one rule: what a part is at
// 1920 wide it is, as a share of the screen, at 2560 and 3840, and nothing a pilot reads is under the HUD's floor
// (0.7 rem at the scale: docs/health/RULES.md).
//
//   npx vite --port 5173
//   node scripts/flight-hud-scale-check.mjs      SIZES=1280x720,1920x1080,2560x1440,3840x2160 OUT=<dir> PORT=5173
//
// Reads: the reticle's box, the pick's mark at its least (no size given it), the panel's glass (the cluster's parts'
// own boxes, side to side), the top row, and the smallest type shown in the HUD's parts. Prints a line a size and a
// line a rule; writes <OUT>/flight-hud-scale.json and a picture a size. Exit 1 on a rule broken.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const PORT = process.env.PORT ?? '5173';
const OUT = process.env.OUT ?? 'lab/flight-hud-scale';
const SIZES = (process.env.SIZES ?? '1280x720,1920x1080,2560x1440,3840x2160').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });

const measure = () => {
  const box = (el) => el?.getBoundingClientRect() ?? null;
  const shown = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  // (the pick's mark with no target: on, at its least, for the reading alone)
  const lock = document.querySelector('.universe-lock');
  const was = lock.hasAttribute('data-on');
  const r0 = lock.style.getPropertyValue('--r');
  lock.style.setProperty('--r', '0px');
  const least = box(lock).width;
  lock.style.setProperty('--r', r0);
  if (!was) lock.removeAttribute('data-on');
  const parts = [...document.querySelectorAll('.hud-cluster > *')].filter(shown).map(box);
  const panel = parts.length ? Math.max(...parts.map((b) => b.right)) - Math.min(...parts.map((b) => b.left)) : 0;
  // the smallest type a pilot reads: every shown element with words of its own, in the HUD's parts
  let smallest = Infinity;
  let where = '';
  for (const root of document.querySelectorAll('.hud-cluster, .universe-toprow, .universe-comms, .universe-cargo, .universe-prompt, .universe-wanted, .universe-hud')) {
    for (const el of root.querySelectorAll('*')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !shown(el)) continue;
      // (a zoomed part draws its type at its size times the zoom: the size on the glass is what is read)
      let zoom = 1;
      for (let p = el; p; p = p.parentElement) zoom *= Number(getComputedStyle(p).zoom) || 1;
      const px = parseFloat(getComputedStyle(el).fontSize) * zoom;
      if (px < smallest) {
        smallest = px;
        where = `${el.className || el.tagName} “${el.textContent.trim().slice(0, 20)}”`;
      }
    }
  }
  return { zoom: Number(getComputedStyle(document.documentElement).getPropertyValue('--hud-zoom')) || 1, rem: parseFloat(getComputedStyle(document.documentElement).fontSize), reticle: box(document.querySelector('.universe-reticle')).width, least, panel, toprow: box(document.querySelector('.universe-toprow'))?.width ?? 0, smallest, where };
};

const rows = {};
for (const size of SIZES) {
  const [W, H] = size.split('x').map(Number);
  const { browser, page } = await openUniverse(`http://localhost:${PORT}`, { viewport: { width: W, height: H }, quality: 'low', store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  await page.waitForTimeout(1500);
  const m = await page.evaluate(measure);
  rows[size] = { w: W, h: H, ...m };
  await page.screenshot({ path: join(OUT, `scale-${size}.png`) });
  console.log(`${size}: scale ${m.zoom}, reticle ${m.reticle.toFixed(1)} px, the pick's least ${m.least.toFixed(1)} px, panel ${m.panel.toFixed(0)} px (${((m.panel / W) * 100).toFixed(1)}% of the width), top row ${m.toprow.toFixed(0)} px, smallest type ${m.smallest.toFixed(1)} px (${m.where})`);
  await browser.close();
}
let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const base = rows['1920x1080'];
for (const [size, r] of Object.entries(rows)) {
  // nothing a pilot reads under the floor, at the scale
  say(r.smallest >= 0.7 * r.rem * r.zoom - 0.05, `${size}: the smallest type is ${r.smallest.toFixed(1)} px, the floor ${(0.7 * r.rem * r.zoom).toFixed(1)} (${r.where})`);
  if (!base || r.w <= 1920) continue;
  const share = (k) => (r[k] / r.h) / (base[k] / base.h);
  for (const k of ['reticle', 'least', 'panel', 'toprow']) say(Math.abs(share(k) - 1) < 0.04, `${size}: ${k} is the share of the screen it is at 1920 wide (${(share(k) * 100).toFixed(0)}%)`);
}
if (rows['1280x720'] && base) say(rows['1280x720'].zoom === 1 && base.zoom === 1, 'a 720p and a 1080p view are at scale 1');
writeFileSync(join(OUT, 'flight-hud-scale.json'), JSON.stringify(rows, null, 2));
process.exit(failed ? 1 : 0);
