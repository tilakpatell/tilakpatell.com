/* global window, document */
// Dickansh's world with friends, in headless browsers on the repository's
// fake relays (./lib/fake-relays.mjs: no network at all): the picture hall's
// quiz (src/components/dickansh/QuizCard.jsx) played whole by friends, and,
// with --tiffin, two friends in the Tiffin House, one at a station.
//
//   node scripts/dickansh-together.mjs [--tiffin] [--shots <dir>] [--out <file.json>]
//
// The quiz: Asha (a desktop, by mouse) opens the table and hosts; Bo (a
// tablet, by touch) and Cy (a desktop with a controller, emulated) join it,
// ready up by tap and by the controller's A, and Asha starts. Each answers
// every question its own way (a click, a tap, a face button); Dee joins late,
// at the third question; Asha closes her tab at the fifth, and the lowest id
// left takes the table over; the game ends for the three left with the same
// board. Then Bo leaves the table and plays alone: nothing sent.
//
// Measured, on the pages' own clocks (one machine, so one clock): from a press
// in one browser to the change on another's screen (the start, an answer
// reaching the host, a set word), the hand-over's time, and the words a second
// and the bytes a word each browser sent (the quiz link's stats()), with the
// relays' bundles counted too.
//
// --tiffin: Asha and Bo go online at the party, walk into the Tiffin House,
// and Asha steps up to the tawa on a day as the Owner; for 20 s (past the
// walk's 12 s for someone gone quiet) Bo must still see her, and she him.
//
// It seals a made-up museum under a made-up password (as ./dickansh-cost.mjs
// does) and puts the real sealed.json back however it ends. With BASE unset it
// starts its own Vite on 5198. Software GL: slow, so the timeouts are long.

import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChromium, launchArgs } from './lib/chromium.mjs';
import { fakeRelays } from './lib/fake-relays.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const tiffin = args.includes('--tiffin');
const shots = opt('shots', 'lab/dickansh-together');
const out = opt('out', null);
const PORT = 5198;
let base = process.env.BASE;
mkdirSync(shots, { recursive: true });

// ── the test museum, sealed in place of the owner's (every name and fact made up) ──
const SEALED = 'src/components/dickansh/sealed.json';
const PROPS = 'glasses snacks reel speech cereal laptop shoe clapper briefcase bag heart tv question'.split(' ');
const PASS = 'test pass';
const museum = () => {
  const wings = ['Early days', 'The films', 'The friends'];
  const exhibits = PROPS.map((prop, i) => ({ id: `ex${i}`, wing: wings[i % 3], title: `Exhibit ${i + 1}, the ${prop}`, blurb: `A made-up plaque for the ${prop}, number ${i + 1}.`, items: [`A made-up thing ${i + 1}a`, `A made-up thing ${i + 1}b`, `A made-up thing ${i + 1}c`], prop }));
  const lines = exhibits.flatMap((e, x) => e.items.map((t) => ({ t, x })));
  return { museum: 'The Measuring Museum', motto: 'Counted, not guessed', exhibits, doc: { title: 'The list', lines }, tribute: { title: 'For a friend', lines: ['A line', 'And another'], from: 'The measure' } };
};
const original = readFileSync(SEALED);
const restore = () => writeFileSync(SEALED, original);
process.on('exit', restore);
process.on('SIGINT', () => process.exit(130));
const plain = join(tmpdir(), `dickansh-together-${process.pid}.json`);
writeFileSync(plain, JSON.stringify(museum()));
if (spawnSync(process.execPath, ['scripts/dickansh-seal.mjs', plain, PASS], { stdio: 'inherit' }).status !== 0) throw new Error('the test museum would not seal');

// ── the server ──
let vite = null;
if (!base) {
  base = `http://localhost:${PORT}`;
  vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', detached: true });
  process.on('exit', () => vite && process.kill(-vite.pid));
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok).catch(() => false)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
}

const relays = fakeRelays();
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs() });
const errors = [];
const everyone = []; // (each friend's browser, for what each held when a step fails)
const report = { at: new Date().toISOString(), quiz: {}, tiffin: null };
let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${what}`);
  if (!ok) failures += 1;
};

// a friend's browser: online under their callsign, the test museum open, the relays faked
async function friend(name, { tablet = false, pad = false } = {}) {
  const ctx = await browser.newContext(tablet ? { viewport: { width: 744, height: 1133 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(
    ([pass, n, onTablet, withPad]) => {
      sessionStorage.setItem('tp-dickansh', JSON.stringify(pass));
      localStorage.setItem('tp-intro', '1');
      localStorage.setItem('tp-universe-online', JSON.stringify('on'));
      localStorage.setItem('tp-universe-callsign', JSON.stringify(n));
      if (onTablet) localStorage.setItem('tp-3d', 'on');
      let view = null;
      Object.defineProperty(window, '__dickansh', {
        configurable: true,
        get: () => view,
        set(v) {
          if (v) v.lowerQuality = () => {};
          view = v;
        },
      });
      if (withPad) {
        // a standard controller, its buttons pressed from the check (A 0, B 1, X 2, Y 3)
        const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
        const gp = { id: 'Xbox controller (made up)', index: 0, connected: true, mapping: 'standard', buttons, axes: [0, 0, 0, 0], timestamp: 0 };
        // (a press is held until the page has looked at the pad a few times, as a thumb is held
        // till something happens: software GL can hold a page's thread for seconds, and a press
        // let go before the card's next look is never seen)
        let held = null; // { i, reads, done }
        navigator.getGamepads = () => {
          if (held && ++held.reads > 24) {
            buttons[held.i] = { pressed: false, value: 0 };
            const { done } = held;
            held = null;
            setTimeout(done, 400);
          }
          return [gp];
        };
        window.__pad = (i) =>
          new Promise((done) => {
            buttons[i] = { pressed: true, value: 1 };
            const mine = { i, reads: 0, done };
            held = mine;
            // (and let go after 15 s whatever happens, so a page that never looks fails, not hangs)
            setTimeout(() => {
              if (held !== mine) return;
              held = null;
              buttons[i] = { pressed: false, value: 0 };
              done();
            }, 15000);
          });
      }
    },
    [PASS, name, tablet, pad],
  );
  await relays.attach(ctx);
  const page = await ctx.newPage();
  everyone.push({ name, page });
  page.setDefaultNavigationTimeout(300000);
  page.on('pageerror', (e) => errors.push(`${name}: ${String(e.message).slice(0, 200)}`));
  page.on('console', (m) => m.type() === 'error' && !/WebGL|GPU stall|404/.test(m.text()) && errors.push(`${name}: ${m.text().slice(0, 200)}`));
  return { name, ctx, page, tablet, pad };
}

const d = (f, fn, arg) => f.page.evaluate(fn, arg);
// a controller press, in the page brought to the front first: the site's pad navigation (games/PadNavigation.jsx) only acts in the page with the focus, as a browser has it
const padPress = async (f, i) => {
  await f.page.bringToFront();
  await d(f, (n) => window.__pad(n), i);
};
const quiz = (f) => d(f, () => {
  const l = window.__dkQuiz;
  if (!l) return null;
  const v = l.view();
  return { self: l.self, host: v.host, mine: v.mine, s: v.s, stats: l.stats() };
});
// a promise of the wall-clock ms when `fn` first holds in the page (polled every 5 ms)
const when = (f, fn, arg, timeout = 30000) =>
  f.page.evaluate(
    async ([src, a, cap]) => {
      const test = new Function('a', `return (${src})(a)`);
      const t0 = Date.now();
      while (Date.now() - t0 < cap) {
        try {
          if (test(a)) return Date.now();
        } catch {
          /* (not there yet) */
        }
        await new Promise((r) => setTimeout(r, 5));
      }
      return null;
    },
    [fn.toString(), arg, timeout],
  );
const shot = (f, id) => f.page.screenshot({ path: join(shots, `${id}.png`), timeout: 90000 }).catch((e) => console.log(`  (no picture of ${id}: ${e.message.split('\n')[0]})`));

// into the world, to the picture hall, and the quiz's card open
async function toHall(f) {
  await f.page.goto(`${base}/?quality=low#/dickansh`, { waitUntil: 'domcontentloaded' });
  await f.page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 300000 });
  await d(f, () => window.__dickansh.enter());
  await f.page.waitForFunction(() => window.__dickansh.mode === 'universe', null, { timeout: 120000 });
  await d(f, () => window.__dickansh.stop('talkies'));
  const open = f.page.getByRole('button', { name: /who knows him best/i });
  await open.waitFor({ timeout: 120000 });
  if (f.tablet) await open.tap();
  else await open.click();
  await f.page.getByRole('dialog', { name: /who knows him best/i }).waitFor({ timeout: 10000 });
}
const tap = (f, locator) => (f.tablet ? locator.tap() : locator.click());

async function playQuiz() {
  const asha = await friend('Asha');
  const bo = await friend('Bo', { tablet: true });
  const cy = await friend('Cy', { pad: true });
  // (Asha first: a cold dev server compiles the world once, then the others load it warm)
  await toHall(asha);
  await Promise.all([bo, cy].map(toHall));
  console.log('three in the hall, the card open');

  // Asha first: she holds the table; then the others join it
  await tap(asha, asha.page.getByRole('dialog').getByRole('button', { name: 'Play with friends' }));
  await asha.page.waitForFunction(() => window.__dkQuiz?.view().host === true, null, { timeout: 20000 });
  await tap(bo, bo.page.getByRole('dialog').getByRole('button', { name: 'Play with friends' }));
  // (Cy's by the controller: the main button has the focus, A presses it)
  await padPress(cy, 0);
  await asha.page.waitForFunction(() => Object.keys(window.__dkQuiz.view().s.players).length === 3, null, { timeout: 30000 });
  // (and each of the others' screens with her value: a moment behind hers)
  const hostId = (await quiz(asha)).self;
  for (const f of [bo, cy]) await f.page.waitForFunction((id) => window.__dkQuiz?.view().s?.host === id && Object.keys(window.__dkQuiz.view().s.players).length === 3, hostId, { timeout: 20000 }).catch(() => {});
  const [a0, b0, c0] = await Promise.all([asha, bo, cy].map(quiz));
  check(a0.host && !b0.host && !c0.host && b0.s.host === a0.self && c0.s.host === a0.self, 'one table, Asha hosting, Bo and Cy at it');
  // ready: Bo by a tap, Cy by the controller's A
  await tap(bo, bo.page.getByRole('dialog').getByRole('button', { name: 'I’m ready' }));
  await cy.page.waitForFunction(() => Boolean(window.__dkQuiz?.view().s), null, { timeout: 20000 });
  await padPress(cy, 0);
  await asha.page.waitForFunction(() => Object.values(window.__dkQuiz.view().s.players).every((p) => p.r), null, { timeout: 20000 }).catch(() => {});
  const lobby = await quiz(asha);
  check(Object.values(lobby.s.players).every((p) => p.r), 'everyone ready (a tap, the controller’s A)');
  await Promise.all([shot(asha, 'quiz-lobby-desktop'), shot(bo, 'quiz-lobby-tablet')]);

  // Dee's browser loads first, to join late (a fourth page in software GL takes minutes)
  const deeLoads = (async () => {
    const f = await friend('Dee');
    await toHall(f);
    return f;
  })();

  // (her page loaded before the start, the slow part in software GL; she joins the table late)
  const deeReady = await deeLoads;

  // the start, timed from Asha's own screen to Bo's and Cy's (each page's clock is the machine's)
  const seenA = when(asha, () => window.__dkQuiz.view().s.phase !== 'lobby');
  const seenB = when(bo, () => window.__dkQuiz.view().s.phase !== 'lobby');
  const seenC = when(cy, () => window.__dkQuiz.view().s.phase !== 'lobby');
  await asha.page.getByRole('dialog').getByRole('button', { name: /^Start/ }).click();
  const [ta, tb, tc] = await Promise.all([seenA, seenB, seenC]);
  report.quiz.startMs = [tb - ta, tc - ta];
  console.log(`  the start reached Bo in ${tb - ta} ms, Cy in ${tc - ta} ms`);

  // the questions, as the game asks them: the game keeps its own clock, and in software GL a
  // browser can fall a question behind; each answers the question it's on, its own way
  const answerMs = [];
  const echoMs = [];
  let dee = null;
  let gone = false;
  let shotQ = false;
  let shotB = false;
  const players = () => [asha, bo, cy, dee].filter((f) => f && !(f === asha && gone));
  const lead = () => players().find((f) => f !== asha) ?? bo;
  let q = -1;
  for (;;) {
    const at = await lead().page.waitForFunction((n) => {
      const s = window.__dkQuiz?.view().s;
      return s && (s.phase === 'end' || (s.phase === 'ask' && s.q > n)) ? { phase: s.phase, q: s.q } : null;
    }, q, { timeout: 120000 }).then((h) => h.jsonValue());
    if (at.phase === 'end') break;
    q = at.q;
    console.log(`  question ${q + 1}`);
    // Bo's tap, timed: from his own screen's pick to the host's value, and back to his
    const boId = (await quiz(bo)).self;
    const host = players().find((f) => f !== bo && f !== dee && f !== cy) ?? cy;
    const mine = when(bo, () => window.__dkQuiz.view().mine >= 0, null, 20000);
    const hostSees = when(host, (id) => window.__dkQuiz.view().s.players[id]?.a >= 0, boId, 20000);
    const back = when(bo, (id) => window.__dkQuiz.view().s.players[id]?.a >= 0, boId, 20000);
    await bo.page.locator('.dk-quiz-choice').nth(q % 2).tap({ timeout: 15000 }).catch(() => {});
    const [tm, th, te] = await Promise.all([mine, hostSees, back]);
    if (tm && th && (await quiz(host)).host) answerMs.push(th - tm);
    if (tm && te) echoMs.push(te - tm);
    if (!shotQ) {
      shotQ = true;
      await shot(bo, 'quiz-question-tablet');
    }
    await padPress(cy, q % 4).catch(() => {});
    if (!gone) await asha.page.locator('.dk-quiz-choice').nth((q + 1) % 2).click({ timeout: 15000 }).catch(() => {});
    if (dee) await dee.page.locator('.dk-quiz-choice').first().click({ timeout: 15000 }).catch(() => {});
    if (!shotB) {
      const v = await quiz(cy);
      if (v.s.q === q && v.s.players[v.self].a >= 0) {
        shotB = true;
        check(true, 'Cy’s answer, by a face button, counted');
        await cy.page.waitForFunction(() => window.__dkQuiz.view().s.phase === 'show', null, { timeout: 30000 }).catch(() => {});
        await shot(cy, 'quiz-board-desktop');
      }
    }
    // a late joiner, from the second question on
    if (!dee && q >= 1) {
      dee = deeReady;
      await tap(dee, dee.page.getByRole('dialog').getByRole('button', { name: 'Play with friends' }));
      await dee.page.waitForFunction(() => {
        const l = window.__dkQuiz;
        const s = l?.view().s;
        return s && s.phase !== 'lobby' && s.players[l.self];
      }, null, { timeout: 30000 }).catch(() => {});
      const v = await quiz(dee);
      check(Boolean(v.s.players[v.self]) && v.s.players[v.self].s === 0 && !v.host, `Dee joined late, at question ${v.s.q + 1}, from nought`);
    }
    // the host leaves, once Dee's in and from the fifth on: the lowest id left takes the table over
    if (dee && !gone && q >= 4) {
      const ids = await Promise.all([bo, cy, dee].map(async (f) => (await quiz(f)).self));
      const heir = [bo, cy, dee][ids.indexOf([...ids].sort()[0])];
      const took = when(heir, () => window.__dkQuiz.view().host === true, null, 20000);
      const tLeft = await d(asha, () => Date.now());
      await asha.ctx.close();
      gone = true;
      const t = await took;
      report.quiz.handOverMs = t ? t - tLeft : null;
      check(Boolean(t), `Asha left; ${heir.name} took the table over in ${t ? t - tLeft : '—'} ms`);
    }
  }
  report.quiz.gameSeconds = Math.round((Date.now() - ta) / 1000);
  check(Boolean(dee) && gone, 'a late joiner and a host who left, both in the game');
  for (const f of players()) await f.page.waitForFunction(() => window.__dkQuiz.view().s.phase === 'end', null, { timeout: 90000 });
  const ends = await Promise.all(players().map(quiz));
  check(ends.every((v) => JSON.stringify(v.s.players) === JSON.stringify(ends[0].s.players)), 'the game ended for all three with the same board');
  check(Object.values(ends[0].s.players).some((p) => p.off), 'Asha on it, greyed as gone');
  await Promise.all([shot(bo, 'quiz-end-tablet'), shot(dee, 'quiz-end-desktop')]);

  // a set word, from Cy to Bo's screen
  const said = when(bo, () => Boolean(document.querySelector('.dk-quiz-said')));
  const own = when(cy, () => Boolean(document.querySelector('.dk-quiz-said')));
  await cy.page.getByRole('dialog').getByRole('button', { name: 'Nice one' }).click();
  const [ts, to] = await Promise.all([said, own]);
  report.quiz.sayMs = ts && to ? ts - to : null;

  // the link alone: the canvases hidden (the world draws only what's on screen), five set words
  // from Cy, each timed from his screen to Bo's and Dee's, with the frames drawn meanwhile counted
  const rest = [bo, cy, dee];
  const frames0 = await Promise.all(rest.map((f) => d(f, () => window.__dickansh.frames)));
  for (const f of rest) await d(f, () => document.querySelectorAll('canvas').forEach((c) => (c.style.display = 'none')));
  await bo.page.waitForTimeout(4000);
  const linkMs = [];
  for (let k = 0; k < 5; k++) {
    await bo.page.waitForFunction(() => !document.querySelector('.dk-quiz-said'), null, { timeout: 10000 }).catch(() => {});
    const seen = [bo, dee].map((f) => when(f, () => Boolean(document.querySelector('.dk-quiz-said')), null, 15000));
    const own = when(cy, () => Boolean(document.querySelector('.dk-quiz-said')), null, 15000);
    await d(cy, () => window.__dkQuiz.say(1));
    const [to, ...tt] = await Promise.all([own, ...seen]);
    for (const t of tt) if (t && to) linkMs.push(t - to);
    await bo.page.waitForTimeout(3600);
  }
  const frames1 = await Promise.all(rest.map((f) => d(f, () => window.__dickansh.frames)));
  report.quiz.linkOnly = { sayMs: linkMs, framesDrawnMeanwhile: frames1.map((n, i) => n - frames0[i]) };
  for (const f of rest) await d(f, () => document.querySelectorAll('canvas').forEach((c) => (c.style.display = '')));

  // the words sent: a second, and their size
  const stats = ends.map((v, i) => ({ who: players()[i].name, sent: v.stats.sent, bytes: v.stats.bytes }));
  report.quiz.answerToHostMs = answerMs;
  report.quiz.answerEchoMs = echoMs;
  report.quiz.sent = stats;
  const bundles = relays.contents().filter((c) => c.includes('["q",'));
  report.quiz.relayBundles = bundles.length;
  report.quiz.relayBundleBytes = { mean: Math.round(bundles.reduce((n, c) => n + c.length, 0) / Math.max(1, bundles.length)), max: Math.max(...bundles.map((c) => c.length)) };

  // back to playing alone: Bo leaves the table, and plays by herself, sending nothing
  await bo.page.getByRole('dialog').getByRole('button', { name: 'Leave the table' }).tap();
  await bo.page.getByRole('dialog').getByRole('button', { name: 'Play alone' }).tap();
  await bo.page.waitForFunction(() => window.__dkQuiz?.view().host === true, null, { timeout: 10000 });
  await bo.page.getByRole('dialog').getByRole('button', { name: 'Start' }).tap();
  await bo.page.waitForFunction(() => window.__dkQuiz.view().s.phase === 'ask', null, { timeout: 20000 });
  await bo.page.locator('.dk-quiz-choice').first().tap();
  await bo.page.waitForFunction(() => window.__dkQuiz.view().s.phase === 'show', null, { timeout: 20000 });
  const solo = await quiz(bo);
  check(solo.stats.sent === 0 && Object.keys(solo.s.players).length === 1, 'alone again: a game of her own, nothing sent');
  await shot(bo, 'quiz-solo-tablet');
  const best = await d(bo, () => JSON.parse(localStorage.getItem('tp-dickansh-quiz') ?? 'null'));
  check(best?.played === 1, `her best kept (${JSON.stringify(best)})`);
  for (const f of [bo, cy, dee]) await f.ctx.close();
}

async function tiffinTogether() {
  const asha = await friend('Asha');
  const bo = await friend('Bo');
  const toParty = async (f, at) => {
    await f.page.goto(`${base}/?quality=low#/dickansh`, { waitUntil: 'domcontentloaded' });
    await f.page.waitForFunction(() => window.__dickansh && window.__dickansh.frames > 3, null, { timeout: 300000 });
    await d(f, () => window.__dickansh.hero(true));
    await f.page.waitForFunction(() => window.__dickansh.mode === 'party' && !document.querySelector('.dkl-party'), null, { timeout: 400000 });
    await d(f, (p) => window.__dickansh.party.walk(true, p), at);
    await f.page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'walk', null, { timeout: 300000 });
  };
  // both in the Tiffin House's hall, a few metres apart
  await Promise.all([toParty(asha, { x: 28.5, z: 76.5, yaw: -Math.PI / 2 }), toParty(bo, { x: 29.5, z: 78.5, yaw: -Math.PI / 2 })]);
  const chip = (f) => d(f, () => document.querySelector('.px-where-who')?.textContent ?? '');
  await bo.page.waitForFunction(() => /1 other here/.test(document.querySelector('.px-where-who')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
  check(/1 other here/.test(await chip(bo)), `on foot in the hall, Bo sees Asha (“${await chip(bo)}”)`);
  // Asha steps up to the tawa on a day as the Owner
  await d(asha, () => window.__dickansh.party.tiffin.act('owner'));
  await d(asha, () => window.__dickansh.party.tiffin.act('station:tawa'));
  await asha.page.waitForFunction(() => window.__dickansh.party.tiffin.peek()?.mode === 'station', null, { timeout: 60000 });
  const t0 = Date.now();
  let held = true;
  while (Date.now() - t0 < 20000) {
    if (!/1 other here/.test(await chip(bo))) held = false;
    await bo.page.waitForTimeout(1000);
  }
  check(held, 'Asha at the tawa for 20 s: Bo saw her the whole time (the walk forgets the quiet after 12 s)');
  // and Asha, at her station, still has Bo drawn
  const drawn = await d(asha, () => {
    const scene = window.__dickansh.scene;
    let shown = 0;
    for (const o of scene.children) {
      if (!o.userData.friend || !o.visible) continue;
      o.traverse((c) => (shown += c.isMesh && c.visible ? 1 : 0));
    }
    return shown;
  });
  check(drawn > 0, `at her station Asha still draws Bo (${drawn} meshes of friends shown)`);
  await shot(bo, 'tiffin-hall-friend-at-station');
  await shot(asha, 'tiffin-station-friend');
  report.tiffin = { held, drawn };
  await asha.ctx.close();
  await bo.ctx.close();
}

try {
  await playQuiz();
  if (tiffin) await tiffinTogether();
} catch (e) {
  console.log(`  FAIL ${e.message.split('\n')[0]}`);
  console.log(`  at ${e.stack?.split('\n').find((l) => l.includes('dickansh-together'))?.trim()}`);
  for (const f of everyone) {
    const v = await f.page
      .evaluate(() => {
        const l = window.__dkQuiz;
        const x = l?.view();
        return x ? { self: l.self.slice(0, 8), host: x.host, phase: x.s?.phase, q: x.s?.q, table: x.s?.id, hostOf: x.s?.host?.slice(0, 8), players: x.s ? Object.entries(x.s.players).map(([id, p]) => `${p.n}:${id.slice(0, 8)}${p.r ? ' ready' : ''}${p.off ? ' gone' : ''}`) : null, card: document.querySelector('.dk-quiz')?.innerText.slice(0, 160) } : { card: document.querySelector('.dk-quiz')?.innerText.slice(0, 160) ?? null };
      })
      .catch(() => 'closed');
    console.log(`  ${f.name}: ${JSON.stringify(v)}`);
  }
  failures += 1;
}
report.errors = errors;
await browser.close();
console.log(JSON.stringify(report, null, 2));
if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
if (errors.length) console.log(`console errors:\n  ${errors.slice(0, 12).join('\n  ')}`);
process.exit(failures ? 1 : 0);
