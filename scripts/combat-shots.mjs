/* global window, requestAnimationFrame */
// Pictures and frame times of a dogfight on the universe map, for a machine with a real GPU (the owner's desktop:
// `node scripts/desktop/proof.mjs script --script combat-shots --ref <branch>`; here it draws in software GL, which
// proves only that it runs). At each quality level an X-wing at the far rim meets four regular TIEs with its guns
// firing, and the fight is shot as it goes: from behind the ship and from its seat, then with the shields shot low
// so a hit reaches the ship's systems (lib/combat/flight/shipDamage.js), then the cost of a frame with four hunters
// and with eight. The space combat design's pictures A, B and C (docs/superpowers/specs/2026-12-15-space-combat-design.md).
//
//   npx vite --port 5173
//   node scripts/combat-shots.mjs            LEVELS=ultra,low SIZE=3840x2160 SECONDS=6 OUT=<dir> PORT=5173
//
// Writes <OUT>/combat-<level>-<nn>-<what>.png and <OUT>/combat-shots.json (each level's frame times: the middle,
// the 95th in a hundred and the worst, in ms, and what the map said of the fight at each picture).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const PORT = process.env.PORT ?? '5173';
const OUT = process.env.OUT ?? 'lab/combat-shots';
const LEVELS = (process.env.LEVELS ?? 'ultra,low').split(',').filter(Boolean);
const [W, H] = (process.env.SIZE ?? '3840x2160').split('x').map(Number);
const SECONDS = Number(process.env.SECONDS ?? 6);
mkdirSync(OUT, { recursive: true });

const report = { size: [W, H], levels: {} };
let failed = 0;
for (const level of LEVELS) {
  const { browser, page, errors } = await openUniverse(`http://localhost:${PORT}`, { viewport: { width: W, height: H }, quality: level, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  const row = { pictures: [], frames: {}, errors };
  let n = 0;
  const shoot = async (what) => {
    const name = `combat-${level}-${String(++n).padStart(2, '0')}-${what}.png`;
    await page.screenshot({ path: join(OUT, name) });
    const said = await page.evaluate(() => {
      const d = window.__universeDebug;
      const u = window.__universe();
      return { lock: u.lock ?? null, hunters: d.hunters.targets.length, shield: Math.round(d.state.shield), kills: d.state.kills ?? 0, speed: +(d.state.ship?.speed ?? 0).toFixed(1), view: d.state.view };
    });
    row.pictures.push({ name, ...said });
    console.log(`${name}  lock ${said.lock ?? 'none'}  hunters ${said.hunters}  shields ${said.shield}  speed ${said.speed}  view ${said.view}`);
  };
  // a frame's time over `secs`, as the page's own frames come
  const frames = (secs) =>
    page.evaluate(
      (ms) =>
        new Promise((done) => {
          const t = [];
          let last = performance.now();
          const end = last + ms;
          const tick = (now) => {
            t.push(now - last);
            last = now;
            if (now < end) requestAnimationFrame(tick);
            else {
              t.sort((a, b) => a - b);
              const at = (p) => +t[Math.min(t.length - 1, Math.floor(p * t.length))].toFixed(2);
              done({ frames: t.length, p50: at(0.5), p95: at(0.95), worst: +t[t.length - 1].toFixed(2) });
            }
          };
          requestAnimationFrame(tick);
        }),
      secs * 1000,
    );
  const pack = (size) =>
    page.evaluate((size) => {
      const d = window.__universeDebug;
      d.state.auto = d.state.pending = null;
      if (d.throttleSet) d.throttleSet.set = 0.8; // (under way: the throttle set, as a pilot's is in a fight)
      d.hunters.pack('empire', d.state.ship, { size, ace: false, kinds: Array.from({ length: size }, (_, i) => (i % 2 ? 'interceptor' : 'tie')), skill: 'regular', more: 0 });
      return d.hunters.targets.length;
    }, size);
  try {
    await page.evaluate(async () => {
      await window.__universe().pose('far-rim');
      window.__universeDebug.hunters.clear();
    });
    await page.waitForTimeout(1500);
    await shoot('before');
    // A: the fight, the guns firing, from behind the ship
    await pack(4);
    // (the throttle open and the trigger held, written into the map's own held keys each frame: a key pressed on the
    // page did not reach them on the desktop's run of 2026-12-15, where the ship sat still and was shot down)
    await page.evaluate(() => {
      const hold = () => {
        const k = window.__universeDebug?.state?.keys;
        if (k && !window.__combatShotsDone) {
          k.up = true;
          k.fire = true;
          // (and under way whatever holds the throttle after a pose: a fight is not flown standing still)
          const d = window.__universeDebug;
          if (d.state.ship && d.state.ship.speed < 2) d.state.ship = { ...d.state.ship, speed: 2.6 };
          // (and never shot down mid-run: on the desktop's first run the ship went at the sixth picture and five of
          // the eleven were of empty space; the shields are held over a sliver, low enough that hits reach the systems)
          if (d.state.shield < 8) d.state.shield = 8;
        }
        if (!window.__combatShotsDone) requestAnimationFrame(hold);
      };
      hold();
    });
    for (const what of ['closing', 'pass', 'turning', 'fight']) {
      await page.waitForTimeout(1800);
      await shoot(`chase-${what}`);
    }
    // and from the seat
    await page.keyboard.press('v');
    await page.waitForTimeout(1500);
    await shoot('seat-fight');
    await page.waitForTimeout(1800);
    await shoot('seat-fight-2');
    await page.keyboard.press('v');
    await page.waitForTimeout(1200);
    // B: the shields shot low, so the next hits reach the ship's systems
    await page.evaluate(() => (window.__universeDebug.state.shield = 30));
    for (const what of ['hurt', 'hurt-2', 'hurt-3']) {
      await page.waitForTimeout(1800);
      await shoot(`chase-${what}`);
    }
    // C: what a frame costs with four after you, and with eight
    row.frames.four = await frames(SECONDS);
    await pack(4);
    await page.waitForTimeout(1000);
    row.frames.eight = await frames(SECONDS);
    await shoot('eight');
    await page.evaluate(() => {
      window.__combatShotsDone = true;
      const k = window.__universeDebug.state.keys;
      k.up = k.fire = false;
    });
    console.log(`${level}: four ${row.frames.four.p50} ms middle, ${row.frames.four.p95} ms at the 95th; eight ${row.frames.eight.p50} and ${row.frames.eight.p95}`);
  } catch (e) {
    failed++;
    row.failed = String(e?.message ?? e).slice(0, 300);
    console.log(`FAIL ${level}: ${row.failed}`);
  }
  if (errors.length) console.log(`${level}: page errors: ${errors.slice(0, 3).join(' | ')}`);
  report.levels[level] = row;
  await browser.close();
}
writeFileSync(join(OUT, 'combat-shots.json'), JSON.stringify(report, null, 2));
process.exit(failed ? 1 : 0);
