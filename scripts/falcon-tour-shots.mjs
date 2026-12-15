/* global window, KeyboardEvent, document, requestAnimationFrame */
// The walk aboard the Falcon (src/components/universe/aboard/), shot in a browser against a dev server already up:
// the universe map flown in the Falcon, V into the pilot's seat, E to stand up, then the walk put at each place
// and shot; last, E at the seat to sit back down, and the flight's HUD checked back.
//
//   node scripts/falcon-tour-shots.mjs [--url http://127.0.0.1:5188] [--out dir] [--quality high] [--tablet]
//
// Writes <out>/<place>.png for each of PLACES. Each finding is a line, `ok   …` or `FAIL …`; the exit code is how
// many FAILs. --tablet: a 1024 × 768 touch tablet, the stand up and the sit down by a tap on the prompt.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5188')).replace(/\/$/, '');
const out = resolve(String(flag('out', 'falcon-tour')));
const quality = String(flag('quality', 'high'));
const tablet = argv.includes('--tablet');
await mkdir(out, { recursive: true });

// where the walk is put for each picture: x, z, the way faced (yaw, 0 toward the nose), the look up or down
export const PLACES = [
  { name: 'cockpit', room: 'cockpit', x: 11.3, z: -7.0, yaw: 0, pitch: -0.12 },
  { name: 'tunnel', room: 'tunnelA', x: 10.6, z: -1.5, yaw: Math.PI / 2, pitch: 0 },
  { name: 'ring', room: 'ringE', x: 3.4, z: 1.8, yaw: 0, pitch: 0 },
  { name: 'hold', room: 'hold', x: 1.4, z: -4.8, yaw: -0.57, pitch: -0.3 },
  { name: 'bunks', room: 'bunks', x: 0.0, z: -5.0, yaw: 1.0, pitch: -0.15 },
  { name: 'core', room: 'core', x: 0.1, z: -0.85, yaw: Math.PI, pitch: 0.35 },
  { name: 'dorsal', room: 'dorsal', x: 0, z: 0.6, yaw: 0, pitch: 0.2 },
  { name: 'ramp', room: 'ramp', x: 4.6, z: 1.6, yaw: -Math.PI / 2, pitch: -0.2 },
];

let fails = 0;
const say = (ok, line) => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`);
};
const { browser, page, errors } = await openUniverse(url, { viewport: tablet ? { width: 1024, height: 768 } : { width: 1280, height: 720 }, touch: tablet, quality });
const press = (key) => page.evaluate((k) => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
}, key);
// (n frames drawn)
const frames = (n) => page.evaluate((k) => new Promise((done) => { let i = 0; const step = () => (++i >= k ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
// (a finger on the prompt where it is: the touchscreen's own tap, as a person's, not a locator's, which waits for the
// prompt to stop moving, and it eases in)
const tapPrompt = async () => {
  const r = await page.evaluate(() => {
    const b = document.querySelector('.universe-prompt').getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  await page.touchscreen.tap(r.x, r.y);
};
const promptText = () => page.evaluate(() => document.querySelector('.universe-prompt')?.textContent ?? '');
try {
  await page.waitForSelector('.universe-reticle', { timeout: 300000 });
  await press('v');
  await page.waitForFunction(() => window.__universe().cab === 'falcon', null, { timeout: 600000, polling: 500 });
  await page.waitForFunction(() => window.__universeDebug?.falconWalk?.ready(), null, { timeout: 600000, polling: 1000 });
  await page.waitForFunction(() => /Stand up/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, { timeout: 120000, polling: 500 });
  say(true, `in the seat, the prompt: “${await promptText()}”`);
  if (tablet) await tapPrompt();
  else await press('e');
  await page.waitForFunction(() => window.__universeDebug?.falconWalk?.hides(), null, { timeout: 60000, polling: 250 });
  say(true, 'stood up: aboard');
  for (const p of PLACES) {
    await page.evaluate((q) => window.__universeDebug.falconWalk.put(q), p);
    await frames(4);
    await page.waitForTimeout(1500);
    await frames(2);
    await page.screenshot({ path: join(out, `${p.name}.png`) });
    const d = await page.evaluate(() => window.__universeDebug.falconWalk.debug());
    say(d.room === p.room, `${p.name}: in ${d.room}, the prompt “${await promptText()}”`);
  }
  // the ladder: at its foot, E (a tap on a tablet) climbs to the dorsal well (its 1.1 s on the frames' clock: many
  // seconds in software GL)
  await page.evaluate(() => window.__universeDebug.falconWalk.put({ x: 0, z: -0.5, yaw: 0, room: 'core' }));
  await frames(3);
  if (tablet) await tapPrompt();
  else await press('e');
  const up = await page.waitForFunction(() => window.__universeDebug.falconWalk.debug().room === 'dorsal', null, { timeout: 120000, polling: 250 }).then(() => true, () => false);
  say(up, `the ladder: ${up ? 'climbed to the dorsal well' : 'did not climb'}`);
  // walk: the W key held a second from the seat's spot goes nowhere through the console
  await page.evaluate(() => window.__universeDebug.falconWalk.put({ x: 10.75, z: -8.15, yaw: 0, room: 'cockpit' }));
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  const at = await page.evaluate(() => window.__universeDebug.falconWalk.debug());
  say(at.z > -9.6 && at.room === 'cockpit', `walked at the console: stopped at z ${at.z?.toFixed(2)} in ${at.room}`);
  // back to the seat
  await page.evaluate(() => window.__universeDebug.falconWalk.put({ x: 10.75, z: -8.3, yaw: 0, room: 'cockpit' }));
  await frames(2);
  const sitLine = await promptText();
  // (one tap: the prompt goes as you sit, so a tap retried would wait on nothing)
  if (tablet) await tapPrompt();
  else await press('e');
  await page.waitForFunction(() => !window.__universeDebug?.falconWalk?.hides(), null, { timeout: 30000, polling: 250 });
  const back = await page.waitForFunction(() => window.__universe?.()?.cab === 'falcon' && window.__universe().view === 'cockpit', null, { timeout: 60000, polling: 250 }).then(() => 'cockpit', () => page.evaluate(() => window.__universe?.()?.view ?? 'none'));
  say(/Take the controls/.test(sitLine) && back === 'cockpit', `at the seat, “${sitLine}”; sat down, flying from the ${back}`);
  if (errors.length) say(false, `page errors: ${errors.slice(0, 3).join(' | ')}`);
} catch (e) {
  say(false, String(e).slice(0, 300));
  await page.screenshot({ path: join(out, 'failed.png') }).catch(() => {});
} finally {
  await browser.close();
}
process.exit(fails);
