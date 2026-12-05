/* global window, document, KeyboardEvent, getComputedStyle, MutationObserver, requestAnimationFrame */
// A browser check of free roam's jobs on the galaxy's worlds (surface/jobs.js,
// jobPlay.js) and of your feet on the ground there. With the dev server up
// (npx vite --port 5173):
//   OUT=/tmp/shots node scripts/jobs-check.mjs [world ...]   (JOB=race: the job to take, else a bounty;
//   BASE=http://127.0.0.1:5173 for a server on that address; PHONE=1: a touch phone, 390 × 844, let into
//   the worlds with ?universe=on, as lib/handheld has it; TABLET=1: a touch tablet, 744 × 1133, which the site lets in;
//   MEASURE=1: the random numbers seeded, and at the landing and by what's found out there the draw calls, the
//   triangles, six seconds' median and worst frame and the HUD's writes to the page a frame)
// For each world it lands in free roam, waits till you're walking, and
// checks you stand on the ground at the ship and that the note of a new
// board is up; opens the board with J (the note's own tap on a phone: it
// opens at the jobs, under the world's quests) and reads it: three jobs and
// one more from further out where the ground has no edge, each saying how
// far and which way, Close in view, the keys on its first row; takes a job
// by its number (a tap on a phone) and checks the line for it says how far
// and its mark is on the compass, and on a phone that nothing of the HUD
// lies under the stick or the thumbs; finishes it a step at a time through
// the scene's dev hook, and checks it's paid, counted to your standing and
// a new board comes up; puts you 200 m out and checks you stand on the
// ground there, sampled over a few seconds; then, where the ground has no
// edge, 1.2 km out, where the compass should mark what's out there, and up
// to the nearest of it, which should be found, kept and named. Headless
// Chromium draws in software, slowly: a world takes minutes to come down.
import { chromium } from 'playwright-core';

const out = process.env.OUT ?? '.';
const worlds = process.argv.slice(2).length ? process.argv.slice(2) : ['lothal'];
const want = process.env.JOB ?? 'bounty';
const base = process.env.BASE ?? 'http://localhost:5173';
const tablet = Boolean(process.env.TABLET);
const phone = Boolean(process.env.PHONE) || tablet; // (a touch screen: taps, and the thumbs measured)
const tag = tablet ? '-tablet' : phone ? '-phone' : '';
const ON = 0.15; // m: as near the ground as standing on it is
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = [];
const check = (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what);
  if (!ok) problems.push(what);
};

for (const world of worlds) {
  const ctx = await browser.newContext(tablet ? { viewport: { width: 744, height: 1133 }, hasTouch: true, isMobile: true } : phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => {
    window.localStorage.setItem('tp-intro', '1');
    window.localStorage.setItem('tp-start', '"universe"');
    window.localStorage.setItem('tp-universe-ship', '"falcon"');
    window.localStorage.setItem('tp-galaxy-panel', JSON.stringify('tucked'));
    // (the 3D without the gate's asking, and in software: scripts/galaxy-check.mjs's)
    window.localStorage.setItem('tp-worlds', JSON.stringify('load'));
    window.localStorage.setItem('tp-software', JSON.stringify('on'));
    window.localStorage.setItem('tp-galaxy-mode-ask', JSON.stringify('never')); // (free roam, without the battle menu over the view)
  });
  if (process.env.MEASURE)
    await ctx.addInitScript(() => {
      let seed = 7;
      Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; // (the same world each run, as surface-shot.mjs has it)
    });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/?quality=low&calibrate=off&software=on${phone ? '&universe=on' : ''}#/galaxy/${world}/surface?mode=free`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Play anyway/ }).click({ timeout: 60000 }).catch(() => {});
  const walking = await page
    .waitForFunction(() => document.querySelector('.surface-page')?.dataset.phase === 'walk', null, { timeout: 1500000, polling: 1000 })
    .then(() => true, () => false);
  check(walking, `${world}: down and walking`);
  if (!walking) {
    await ctx.close();
    continue;
  }
  // (the note that a board is up comes for seven seconds as you get out: read and shot first)
  await page.waitForTimeout(600);
  const cue = await page.evaluate(() => document.querySelector('.surface-jobs-cue')?.textContent ?? null);
  await page.screenshot({ path: `${out}/jobs-${world}${tag}-landed.png` });
  // (on a touch screen the note is the button for the board, while it's up: tapped now)
  if (phone) {
    await page.locator('.surface-jobs-cue').tap({ timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(600);
    check(await page.evaluate(() => Boolean(document.querySelector('.surface-list li[data-job]'))), `${world}: a tap on the note opens the board`);
  }
  await page.waitForTimeout(3400);
  const ground = () =>
    page.evaluate(() => {
      const d = window.__surfaceDo('debug');
      return +(d.you.y - window.__surfaceScene.heightAt(d.you.x, d.you.z)).toFixed(2);
    });
  // (MEASURE: what the frame draws, how long frames take, and what the HUD writes into the page while nothing changes)
  const measure = async (where) => {
    if (!process.env.MEASURE) return;
    const m = await page.evaluate(
      () =>
        new Promise((done) => {
          const ts = [];
          let writes = 0;
          const mo = new MutationObserver((l) => (writes += l.length));
          mo.observe(document.querySelector('.surface-page'), { subtree: true, childList: true, characterData: true, attributes: true });
          const t0 = performance.now();
          let last = t0;
          const frame = (t) => {
            ts.push(t - last);
            last = t;
            if (t - t0 < 6000) return requestAnimationFrame(frame);
            mo.disconnect();
            ts.sort((a, b) => a - b);
            const r = window.__surfaceScene.renderer.info.render;
            done({ calls: r.calls, triangles: r.triangles, frames: ts.length, median: Math.round(ts[ts.length >> 1]), worst: Math.round(ts.at(-1)), writes: +(writes / ts.length).toFixed(2) });
          };
          requestAnimationFrame(frame);
        }),
    );
    console.log('    ', `${world}: ${where}: ${m.calls} calls, ${m.triangles} triangles, ${m.median} ms a frame (worst ${m.worst}, of ${m.frames}), ${m.writes} HUD writes a frame`);
  };
  await measure('at the landing');
  const atShip = await ground();
  check(Math.abs(atShip) <= ON, `${world}: on the ground at the ship (${atShip} m)`);

  // the note that a board is up, and the board: J opens the list at it (on a phone, the note's own tap)
  check(/Jobs · \d on the board/.test(cue ?? ''), `${world}: the note of a new board (${cue})`);
  if (phone) {
    // (open from the note's tap; else by J's own event, as the menu's Jobs does it)
    if (!(await page.evaluate(() => Boolean(document.querySelector('.surface-list'))))) await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' })));
  } else {
    await page.locator('canvas').first().focus().catch(() => {});
    await page.keyboard.press('j');
  }
  await page.waitForTimeout(800);
  const board = await page.evaluate(() => {
    const box = document.querySelector('.surface-list');
    const head = [...(box?.querySelectorAll('.surface-list-title') ?? [])].at(-1);
    const close = box?.querySelector('.surface-list-close')?.getBoundingClientRect();
    const a = box?.getBoundingClientRect();
    const b = head?.getBoundingClientRect();
    const inBox = (r) => Boolean(a && r && r.top >= a.top - 1 && r.bottom <= a.bottom + 1);
    return {
      jobs: [...(box?.querySelectorAll('li[data-job]') ?? [])].map((li) => ({ job: li.dataset.job, name: li.querySelector('b')?.lastChild?.textContent, far: li.querySelector('small em')?.textContent ?? '' })),
      inView: inBox(b),
      close: inBox(close),
      keys: Boolean(document.activeElement?.closest('.surface-list')),
      standing: box?.querySelector('.surface-list-standing')?.textContent ?? '',
    };
  });
  const near = board.jobs.filter((j) => !['survey', 'raid', 'strip'].includes(j.job));
  check(near.length === 3 && board.jobs.length <= 4 && new Set(board.jobs.map((j) => j.job)).size === board.jobs.length, `${world}: a board of three jobs of three kinds${board.jobs.length > 3 ? ' and one from further out' : ''} (${board.jobs.map((j) => j.name).join(', ')})`);
  check(board.jobs.every((j) => /\d (m|km) [a-z-]+$/.test(j.far)), `${world}: each says how far and which way (${board.jobs.map((j) => j.far).join(', ')})`);
  check(board.inView, `${world}: J opens the list at the jobs`);
  check(board.close, `${world}: Close is in view`);
  if (!phone) check(board.keys, `${world}: the keys are on the board`);
  check(/^Stranger on|on .+/.test(board.standing), `${world}: the board says where you stand (${board.standing})`);
  await page.screenshot({ path: `${out}/jobs-${world}${tag}-board.png` });

  // a job taken (its number, or a tap), finished a step at a time, paid, and a new board
  const pick = board.jobs.find((j) => j.job === want) ?? board.jobs.find((j) => j.job === 'bounty') ?? board.jobs[0];
  if (pick) {
    const doneWas = await page.evaluate((w) => JSON.parse(window.localStorage.getItem('tp-galaxy-jobs') ?? '{}')[w] ?? 0, world);
    if (phone) await page.locator(`.surface-list li[data-job="${pick.job}"] button`).tap();
    else await page.keyboard.press(String(board.jobs.indexOf(pick) + 1));
    await page.waitForTimeout(3000);
    const taken = await page.evaluate(() => window.__surfaceDo('debug').quest?.id ?? null);
    check(Boolean(taken?.startsWith('job:')), `${world}: ${pick.name} taken (${taken})`);
    const line = await page.evaluate(() => ({ far: document.querySelector('.surface-quest-far')?.textContent ?? '', mark: Number(document.querySelector('.surface-mark-quest')?.style.opacity || 0), drop: Boolean(document.querySelector('.surface-quest-on .surface-quest-link')) }));
    check(/\d (m|km)$/.test(line.far) && line.mark > 0.5, `${world}: the line says how far and its mark is on the compass (${line.far}, ${line.mark})`);
    check(line.drop, `${world}: it can be dropped`);
    const over = await page.evaluate(() => {
      const a = document.querySelector('.surface-quest-on')?.getBoundingClientRect();
      const b = document.querySelector('.surface-compass')?.getBoundingClientRect();
      return Boolean(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
    });
    check(!over, `${world}: the line for it is clear of the compass`);
    if (phone) {
      // (nothing of the HUD under the stick or the thumbs)
      const under = await page.evaluate(() => {
        const rect = (el) => el.getBoundingClientRect();
        const shown = (el) => el && rect(el).width > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).opacity !== '0' && el.getAttribute('aria-hidden') !== 'true';
        const thumbs = [document.querySelector('.surface-stick'), ...document.querySelectorAll('.surface-thumbs button, .surface-unlock')].filter(shown);
        const hud = ['.surface-quest-on', '.surface-compass', '.surface-where', '.surface-toast', '.surface-talk', '.surface-jobs-cue'].flatMap((q) => [...document.querySelectorAll(q)]).filter(shown);
        const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return hud.flatMap((h) => thumbs.filter((t) => hit(rect(h), rect(t))).map((t) => `${h.className.split(' ')[0]} over ${t.className.split(' ').slice(-1)[0]}${t.dataset.id ? `:${t.dataset.id}` : ''}`));
      });
      check(!under.length, `${world}: nothing of the HUD under the stick or the thumbs${under.length ? ` (${under.join(', ')})` : ''}`);
    }
    await page.screenshot({ path: `${out}/jobs-${world}${tag}-on-a-job.png` });
    // (each step skipped once: a shoot step's targets go down at once, but each
    // counts a kill only 0.3 s of the game's own time later, which in software
    // on a full world is many seconds of ours)
    let skipped = null;
    for (const until = Date.now() + 180000; Date.now() < until; ) {
      const q = await page.evaluate(() => window.__surfaceDo('debug').quest);
      if (!q) break;
      if (skipped !== q.step) {
        await page.evaluate(() => window.__surfaceDo('missionDo', 'skip'));
        skipped = q.step;
      }
      await page.waitForTimeout(2500);
    }
    const toast = await page.evaluate(() => document.querySelector('.surface-toast, [class*="toast"]')?.textContent ?? '');
    check(/credits/.test(toast), `${world}: paid (${toast.trim()})`);
    await page.screenshot({ path: `${out}/jobs-${world}${tag}-paid.png` });
    const doneNow = await page.evaluate((w) => JSON.parse(window.localStorage.getItem('tp-galaxy-jobs') ?? '{}')[w] ?? 0, world);
    check(doneNow === doneWas + 1, `${world}: counted to your standing (${doneWas} → ${doneNow})`);
    if (phone) await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j' })));
    else await page.keyboard.press('j');
    await page.waitForTimeout(800);
    const next = await page.evaluate(() => [...document.querySelectorAll('.surface-list li[data-job]')].map((li) => li.querySelector('b')?.lastChild?.textContent));
    check(next.length >= 3, `${world}: a new board (${next.join(', ')})`);
    if (phone) await page.locator('.surface-list-close').tap();
    else await page.keyboard.press('Escape');
  }

  // 200 m out, on the ground there too
  const far = await page.evaluate(() => {
    const d = window.__surfaceDo('debug');
    return [Math.round(d.you.x + 140), Math.round(d.you.z + 140)];
  });
  await page.evaluate(([x, z]) => window.__surfaceDo('teleport', x, z), far);
  const samples = [];
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(2500);
    samples.push(await ground());
  }
  check(samples.slice(1).every((s) => Math.abs(s) <= ON), `${world}: on the ground 200 m out (${samples.join(', ')} m)`);
  await page.screenshot({ path: `${out}/jobs-${world}${tag}-far.png` });

  // where the ground has no edge: 1.2 km out the compass marks what's out there, and walked up to, it's found, kept and named
  const waysOf = () => page.evaluate(() => [...document.querySelectorAll('.surface-mark-way')].map((m) => ({ name: m.querySelector('b')?.textContent ?? '', far: m.querySelector('.d')?.textContent ?? '', shown: Number(m.style.opacity || 0) > 0 })).filter((m) => m.name));
  const move = (x, z) => page.evaluate(([a, b]) => (window.__surfaceDo('teleport', a, b), window.__surfaceDo('roamNow')), [x, z]);
  const land = await page.evaluate(() => window.__surfaceScene.land);
  await move(land[0] + 900, land[1] + 800);
  await page.waitForTimeout(9000);
  const ways = await waysOf();
  if (!ways.length) console.log('    ', `${world}: the ground has an edge here (a game level's): nothing further out to find`);
  else {
    check(ways.length <= 5 && ways.filter((m) => m.name === '?').length <= 2, `${world}: the compass marks what's out there (${ways.map((m) => `${m.name} ${m.far}`).join(', ')})`);
    await page.screenshot({ path: `${out}/jobs-${world}${tag}-out-there.png` });
    const thing = await page.evaluate(() => {
      const d = window.__surfaceDo('debug').you;
      return window.__surfaceScene.wayside().sort((a, b) => Math.hypot(a.at[0] - d.x, a.at[1] - d.z) - Math.hypot(b.at[0] - d.x, b.at[1] - d.z))[0] ?? null;
    });
    if (thing) {
      const was = await page.evaluate((w) => (JSON.parse(window.localStorage.getItem('tp-galaxy-finds') ?? '{}')[w] ?? []).length, world);
      await move(thing.at[0] + 12, thing.at[1] + 9);
      await page.waitForTimeout(3500);
      const found = await page.evaluate((w) => ({ kept: (JSON.parse(window.localStorage.getItem('tp-galaxy-finds') ?? '{}')[w] ?? []).length, toast: document.querySelector('.surface-toast')?.textContent ?? '' }), world);
      check(found.kept === was + 1, `${world}: what you walk up to is found and kept (${found.toast.trim()})`);
      await page.screenshot({ path: `${out}/jobs-${world}${tag}-found.png` });
      if (process.env.MEASURE) await page.waitForTimeout(6000); // (the find's toast and the ground's move settled first)
      await measure('out by what was found');
      await page.waitForTimeout(2500);
      const named = (await waysOf()).filter((m) => m.name !== '?');
      check(named.length >= 1, `${world}: and on the compass by name (${named.map((m) => `${m.name} ${m.far}`).join(', ')})`);
    }
  }
  check(!errors.length, `${world}: no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
  await ctx.close();
}

await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nALL OK');
process.exit(problems.length ? 1 : 0);
