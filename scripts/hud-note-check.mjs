/* global document, getComputedStyle */
// The HUD's note at every screen size: a word up a moment over the flight (the scene's prompt with
// `data-note`, universe/hud.css), the arrival's line the longest of them. At 3840 × 2160 its width was
// taken from the HUD's zoomed box and it fell to 51 px, a letter a line down through the ship. This lays
// the site's own stylesheets on a bare page with the prompt where the map puts it, at each size from a
// small laptop to 5K, and fails if the line is narrower than a third of its own room, or runs past three
// lines. CSS alone: no WebGL, no dev server.
//
//   node scripts/hud-note-check.mjs        (CHROME: the browser; /opt/pw-browsers/chromium by default)
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const SHEETS = ['src/index.css', 'src/components/universe/universe.css', 'src/components/universe/hud.css', 'src/components/universe/thumbs.css', 'src/runtime/hud/flight/flight.css'];
export const SIZES = [
  [1024, 700],
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3000, 1600],
  [3840, 2160],
  [5120, 2880],
];
// (the arrival's line, read from the glossary as text: the site's modules import without extensions, which Node won't)
const words = readFileSync(new URL('../src/components/universe/words.js', import.meta.url), 'utf8');
export const LINE = words.match(/\bhere: '([^']+)'/)?.[1] ?? 'My pages orbit Earth in the home system. Find Tempest on the map.';
const css = SHEETS.map((f) => {
  try {
    return readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/^@import[^;]*;$/gm, '');
  } catch {
    return '';
  }
}).join('\n');

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium' });
let failed = 0;
try {
  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<style>${css}</style><div class="universe-page" style="position:fixed;inset:0"><div class="universe-map" data-ship="xwing"></div><div class="universe-prompt" data-on data-plain data-note></div></div>`);
    const r = await page.evaluate((text) => {
      const el = document.querySelector('.universe-prompt');
      el.textContent = text;
      const box = el.getBoundingClientRect();
      const line = parseFloat(getComputedStyle(el).lineHeight) * (parseFloat(getComputedStyle(el).zoom) || 1);
      return { width: Math.round(box.width), height: Math.round(box.height), lines: Math.round(box.height / line), left: Math.round(box.left), right: Math.round(box.right) };
    }, LINE);
    const ok = r.width >= Math.min(300, w / 3) && r.lines <= 3 && r.left >= 0 && r.right <= w;
    if (!ok) failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${w}x${h}: ${r.width} px wide, ${r.lines} line(s), ${r.left} to ${r.right}`);
    await page.close();
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
