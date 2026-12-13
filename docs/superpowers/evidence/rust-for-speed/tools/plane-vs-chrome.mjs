// Scranton's paper plane: its path's points every 4 px as Chromium's
// getPointAtLength gives them (the way PaperPlane.jsx had) and as
// src/components/office/flight.js works them out, timed, and how far apart.
//
//   node docs/superpowers/evidence/rust-for-speed/tools/plane-vs-chrome.mjs
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { findChromium, launchArgs } from '../../../../../scripts/lib/chromium.mjs';

const src = readFileSync(new URL('../../../../../src/components/office/flight.js', import.meta.url), 'utf8');
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs() });
const page = await browser.newPage();
await page.setContent('<!doctype html><body></body>');
const rows = await page.evaluate(async (code) => {
  const m = await import(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const out = [];
  for (const [w, h] of [[1280, 6400], [1440, 9800], [390, 9000], [1920, 3000]]) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', m.flightPath(w, h));
    svg.appendChild(path);
    document.body.appendChild(svg);
    let t0 = performance.now();
    const total = path.getTotalLength();
    const X = [];
    const Y = [];
    for (let l = 0; l <= total; l += 4) {
      const pt = path.getPointAtLength(l);
      X.push(pt.x);
      Y.push(pt.y);
    }
    const chromeMs = performance.now() - t0;
    t0 = performance.now();
    let s;
    for (let k = 0; k < 20; k++) s = m.flightSamples(w, h, 4);
    const jsMs = (performance.now() - t0) / 20;
    let apart = 0;
    for (let i = 0; i < Math.min(X.length, s.X.length); i++) apart = Math.max(apart, Math.hypot(X[i] - s.X[i], Y[i] - s.Y[i]));
    out.push({ size: `${w} × ${h}`, points: `${X.length} · ${s.X.length}`, chromeMs: +chromeMs.toFixed(1), jsMs: +jsMs.toFixed(2), apartPx: +apart.toFixed(3) });
    svg.remove();
  }
  return out;
}, src);
console.table(rows);
await browser.close();
