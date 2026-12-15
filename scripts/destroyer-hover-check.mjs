/* global window */
// The Star Destroyer you fly, down to a named world and back, in a browser:
//
//   node scripts/destroyer-hover-check.mjs [--port 5173] [--quality low|high] [--planet middleearth] [--out <dir>]
//
// With the dev server up on --port. As the Destroyer (tp-universe-ship), the dev hook's startFoot takes it
// down: it holds over the spot (footScene.js's 'hover', HOVER.clear over the ground), G launches a TIE from
// its belly (foot.board()), the TIE sets down and the crew walk; G again by the TIE and it climbs back into
// the belly and the Destroyer rises out of the air, flying again (src/data/hulls.js's true sizes; the owner,
// 2026-12-15: "Star destroyer can land on planet is just huge. Or stay in air and fly in tie fighter and
// land."). Shots: <quality>-1-hover, -2-walk0/1, -3-back. Exit 1 on a page error or a phase that never came.
import { chromium } from 'playwright-core';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const port = arg('port', '5173');
const q = arg('quality', 'low');
const planet = arg('planet', 'middleearth');
const OUT = arg('out', 'lab/destroyer-hover');
await import('node:fs').then((fs) => fs.mkdirSync(OUT, { recursive: true }));
const b = await chromium.launch({ executablePath: process.env.CHROME ?? undefined, args: ['--use-angle=swiftshader', '--enable-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('  !! pageerror', (e.stack || e.message).slice(0, 800)); });
page.on('console', (m) => m.type() === 'error' && !/403/.test(m.text()) && (errs.push(m.text()), console.log('  !! console', m.text().slice(0, 500))));
await page.addInitScript((q) => { localStorage.setItem('tp-intro', '1'); localStorage.setItem('tp-start', '"universe"'); localStorage.setItem('tp-quality', q); localStorage.setItem('tp-universe-ship', '"destroyer"'); }, q);
await page.goto(`http://127.0.0.1:${port}/?quality=${q}#/universe`, { waitUntil: 'domcontentloaded', timeout: 300000 });
await page.waitForFunction(() => window.__universeDebug?.state?.model, null, { timeout: 400000, polling: 1000 });
const phase = () => page.evaluate(() => window.__universeDebug.foot?.phase ?? null);
const until = async (want, ms = 400000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const p = await phase(); if (want.includes(p)) return p; await page.waitForTimeout(1000); } return await phase(); };
console.log('kind', await page.evaluate(() => window.__universeDebug.state.kind), 'len', await page.evaluate(() => window.__universeDebug.state.model.length));
console.log('start', await page.evaluate((id) => window.__universeDebug.startFoot({ id }), planet));
const hov = await until(['hover']);
console.log('phase', hov);
if (hov !== 'hover') errs.push(`never hovered (${hov})`);
await page.waitForTimeout(40000); // (the camera eases in: slow frames in software)
await page.screenshot({ path: `${OUT}/${q}-1-hover.png` });
console.log('launch', await page.evaluate(() => window.__universeDebug.foot.board()));
const out = await until(['walk']);
console.log('phase', out);
if (out !== 'walk') errs.push(`never out of the TIE (${out})`);
await page.waitForTimeout(3000);
await page.screenshot({ path: `${OUT}/${q}-1b-hover.png` });
for (let i = 0; i < 2; i++) { await page.screenshot({ path: `${OUT}/${q}-2-walk${i}.png` }); await page.evaluate(() => window.__universeDebug.foot.turn(Math.PI, -0.3)); await page.waitForTimeout(2500); }
console.log('board', await page.evaluate(() => window.__universeDebug.foot.board()));
const t0 = Date.now();
while (Date.now() - t0 < 300000) { const p = await phase(); if (!p || p === 'off') break; await page.waitForTimeout(1000); }
await page.waitForTimeout(3000);
const back = await page.evaluate(() => ({ phase: window.__universeDebug.foot?.phase ?? null, kind: window.__universeDebug.state.kind, flying: Boolean(window.__universeDebug.state.ship), len: window.__universeDebug.state.model?.length }));
console.log('back', JSON.stringify(back));
if (back.phase || back.kind !== 'destroyer' || !back.flying) errs.push(`not flying the Destroyer again (${JSON.stringify(back)})`);
await page.screenshot({ path: `${OUT}/${q}-3-back.png` });
console.log('ERRORS', errs.length);
await b.close();
process.exit(errs.length ? 1 : 0);
