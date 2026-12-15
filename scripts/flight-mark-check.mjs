/* global window, document, requestAnimationFrame, KeyboardEvent */
// Is the flight's mark where the guns hit? The universe map in a browser, the Falcon flown, at each window size and
// from behind the ship and from its seat: the guns are fired, every bolt is followed frame by frame on the screen,
// and the nearest it came to the mark (the HUD's .universe-reticle, its middle) is measured, with where the mark is
// against the guns' meeting point (targeting.js's aimPoint, projected by the map's own camera). Against a dev server
// already up:
//
//   node scripts/flight-mark-check.mjs [--url http://127.0.0.1:5188] [--shot dir] [--sizes 1280x720,1920x1080,1024x768t]
//
// A size ending in `t` is a tablet (touch, coarse pointer). --shot writes <dir>/<size>-<view>.png, a frame with a
// bolt near the mark. Each finding is a line, `ok   …` or `FAIL …`; FAIL when a bolt never came within TOL px of
// the mark (the decision: docs/decisions/2026-12-14-the-mark-is-where-the-guns-meet.md). The exit code is how many
// FAILs. A Chromium: CHROMIUM, else the container's.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5188')).replace(/\/$/, '');
const shotDir = flag('shot') ? resolve(String(flag('shot'))) : null;
const sizes = String(flag('sizes', '1280x720,1920x1080,1024x768t')).split(',').map((s) => {
  const m = /^(\d+)x(\d+)(t?)$/.exec(s.trim());
  if (!m) throw new Error(`a size is WxH or WxHt, not ${s}`);
  return { name: s.trim(), width: Number(m[1]), height: Number(m[2]), touch: m[3] === 't' };
});
const TOL = 6; // px: a bolt passes this near the mark's middle (the bolt's own width, a little more)
if (shotDir) await mkdir(shotDir, { recursive: true });

// in the page: fire, then follow every bolt for `frames` frames; → the nearest a bolt came to the mark, in CSS px.
// With `hold`, the page's frames stop on the first frame a bolt is within `hold` px of the mark (its animation frames
// kept back, given back by release()), so a screenshot shows the bolt there
function follow([frames, hold]) {
  const d = window.__universeDebug;
  const { THREE, camera, scene } = d;
  const canvas = d.renderer.domElement;
  const mark = () => {
    const r = document.querySelector('.universe-reticle')?.getBoundingClientRect();
    return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  };
  const p = new THREE.Vector3();
  const onScreen = (o) => {
    o.getWorldPosition(p);
    camera.updateMatrixWorld();
    const depth = p.clone().applyMatrix4(camera.matrixWorldInverse).z;
    if (depth > 0) return null;
    p.project(camera);
    const c = canvas.getBoundingClientRect();
    return { x: c.left + ((p.x + 1) / 2) * c.width, y: c.top + ((1 - p.y) / 2) * c.height };
  };
  const bolts = () => {
    const out = [];
    scene.traverse((o) => o.visible && o.isMesh && o.userData?.heavy === false && out.push(o));
    return out;
  };
  const seen = new Set(bolts());
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'f', code: 'KeyF', bubbles: true }));
  return new Promise((done) => {
    let n = 0;
    let best = { gap: Infinity };
    const step = () => {
      const m = mark();
      for (const b of bolts()) {
        if (seen.has(b)) continue;
        const s = onScreen(b);
        if (!s || !m) continue;
        const gap = Math.hypot(s.x - m.x, s.y - m.y);
        if (gap < best.gap) best = { gap, bolt: s, mark: m, frame: n };
      }
      if (hold && best.gap <= hold) {
        const real = window.requestAnimationFrame;
        const kept = [];
        window.requestAnimationFrame = (cb) => (kept.push(cb), 0);
        window.__markRelease = () => {
          window.requestAnimationFrame = real;
          for (const cb of kept.splice(0)) real(cb);
        };
        return done({ ...best, held: true });
      }
      if (++n >= frames) return done({ ...best, mark: best.mark ?? m, view: window.__universe().view, seat: window.__universe().seat, cab: window.__universe().cab });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

let fails = 0;
const say = (ok, line) => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`);
};
for (const size of sizes) {
  const { browser, page, errors } = await openUniverse(url, { viewport: { width: size.width, height: size.height }, touch: size.touch });
  try {
    await page.waitForSelector('.universe-reticle', { timeout: 300000 });
    for (const view of ['chase', 'cockpit']) {
      if (view === 'cockpit') {
        await page.keyboard.press('v');
        await page.waitForFunction(() => window.__universe().seat === 'cockpit' && window.__universe().cab === 'falcon', null, { timeout: 600000, polling: 500 });
        await page.waitForTimeout(4000);
      }
      // (the bolts' reach in frames: a slow software clock draws few a second, so many)
      let best = null;
      for (let i = 0; i < 3 && !(best?.gap <= TOL); i++) {
        const got = await page.evaluate(follow, [90, 0]);
        if (!best || got.gap < best.gap) best = got;
      }
      const gap = Number.isFinite(best.gap) ? best.gap.toFixed(1) : 'no bolt seen';
      say(Number.isFinite(best.gap) && best.gap <= TOL, `${size.name} ${view}: the nearest a bolt came to the mark, ${gap} px (mark at ${best.mark ? `${best.mark.x.toFixed(0)}, ${best.mark.y.toFixed(0)}` : 'none'})`);
      if (shotDir) {
        // (the frame a bolt reaches the mark, held while it is shot; a few tries, as a bolt crosses it in a frame or two)
        for (let i = 0; i < 4; i++) {
          const got = await page.evaluate(follow, [90, TOL]);
          if (got.held) {
            await page.screenshot({ path: join(shotDir, `${size.name}-${view}.png`) });
            await page.evaluate(() => window.__markRelease());
            console.log(`     ${size.name} ${view}: shot with a bolt ${got.gap.toFixed(1)} px from the mark`);
            break;
          }
        }
      }
    }
    if (errors.length) say(false, `${size.name}: page errors: ${errors.slice(0, 3).join(' | ')}`);
  } finally {
    await browser.close();
  }
}
process.exit(fails);
