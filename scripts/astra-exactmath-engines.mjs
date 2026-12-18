/* global document */
// The ground's own maths (src/astra/exactmath.js) in a browser: each function's results on the pinned
// inputs (src/astra/tests/exactmath-prints.mjs) must hash as in Node. A browser's own Math is hashed beside
// it, to show what the module is for: Math's prints differ between engines, the module's must not.
//
//   node scripts/astra-exactmath-engines.mjs        (CHROME=<path> for another Chromium-family browser)
//
// Exits 1 when any function's print in the browser is not the pinned one. Also runs on the desktop as a
// script proof, in Edge on the GPU machine.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { PRINTS, printOf } from '../src/astra/tests/exactmath-prints.mjs';

const mathSrc = readFileSync(new URL('../src/astra/exactmath.js', import.meta.url), 'utf8');
const printsSrc = readFileSync(new URL('../src/astra/tests/exactmath-prints.mjs', import.meta.url), 'utf8');
const names = Object.keys(PRINTS);
const nodeMath = Object.fromEntries(names.map((n) => [n, printOf(Math, n)]));

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium' });
const page = await browser.newPage();
await page.setContent('<!doctype html><title>exact maths</title>');
const seen = await page.evaluate(async ({ mathSrc, printsSrc, names }) => {
  const url = (src) => URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const X = await import(url(mathSrc)), P = await import(url(printsSrc));
  return { ua: navigator.userAgent, module: Object.fromEntries(names.map((n) => [n, P.printOf(X, n)])), math: Object.fromEntries(names.map((n) => [n, P.printOf(Math, n)])), ok: !!document };
}, { mathSrc, printsSrc, names });
await browser.close();

const engine = seen.ua.match(/(Chrome|Edg)\/[\d.]+/g)?.join(' ') ?? seen.ua;
const rows = names.map((n) => ({ fn: n, pinned: PRINTS[n], module: seen.module[n], same: seen.module[n] === PRINTS[n], 'Math (browser)': seen.math[n], 'Math (Node)': nodeMath[n] }));
console.log(`${engine} against Node ${process.versions.node}`);
console.table(rows);
const mathDiffers = rows.filter((r) => r['Math (browser)'] !== r['Math (Node)']).map((r) => r.fn);
console.log(`Math differs between them in: ${mathDiffers.join(', ') || 'none'}`);
if (process.env.OUT) {
  mkdirSync(process.env.OUT, { recursive: true });
  writeFileSync(join(process.env.OUT, 'exactmath-engines.json'), JSON.stringify({ engine, node: process.versions.node, rows, mathDiffers }, null, 1));
}
const bad = rows.filter((r) => !r.same);
if (bad.length) { console.error(`FAIL: ${bad.map((r) => r.fn).join(', ')} give other bits in this browser`); process.exit(1); }
console.log('ok: every function gives the pinned bits in this browser');
