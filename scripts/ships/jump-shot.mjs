/* global window, document, requestAnimationFrame */
// The site's own jump to lightspeed, shot in the game at 3840 × 2160 on this
// machine's GPU at a quality level: the PICTURE rule's frame (the game's own
// light, the RTX 5090, Ultra), taken from the universe map, as a visitor
// jumps from it.
//
//   node scripts/ships/jump-shot.mjs <site url> <out prefix> [--at 1500,2500,3500]
//     [--level ultra] [--w 3840 --h 2160] [--path universe] [--no-volume]
//     [--ship falcon] [--fly] [--cockpit falcon] [--gate] [--off-axis 120 --to marvel]
//     [--film 3.5 --fps 60 --event tp:hyperspace] [--moments 1000,1300,...] [--times --span 3600]
//
// It opens the map itself (`--path`, the hash route `#/universe`: a link
// straight to it from a visit already seen, so no launch, no welcome, no start
// page, no cover over the map), waits till the map says it is drawing
// (lib/mapReady), fetches the overlay's code ahead as a visitor's page has it,
// and starts the jump as the command palette does (`tp:hyperspace`).
//
// --film takes that many seconds, every frame: the page's clock is held and
// stepped a frame at a time, so a busy GPU drops none. The frames go to
// ffmpeg as `<prefix>.mp4`; at each of --moments (ms after the jump begins)
// the frame is also kept whole as `<prefix>-<ms>.png`, and a contact sheet of
// the film is `<prefix>-sheet.jpg`. Without --film, `<prefix>-<ms>.png` at
// each of --at, on the wall clock.
//
// --times measures instead: every frame's time from the jump's start to --span ms on, on the
// wall clock (requestAnimationFrame's stamps), as `<prefix>-times.json` with the median, the
// 95th and 99th centiles, the worst eight and how many took over 33 ms; it exits 4 if any did.
//
// It fails, loudly and with a non-zero exit, when the page never reaches the
// map, or when the tunnel is not on the screen while it should be (--check,
// default 1450,1850 ms: most of the frame its blue). With --no-volume the
// tunnel's Houdini cube is refused, so the walls are the noise walls.

import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const VALUED = new Set(['at', 'level', 'w', 'h', 'film', 'fps', 'event', 'path', 'moments', 'check', 'span', 'ship', 'cockpit', 'to']);
const OPT_NUM = new Set(['off-axis']);
const VEHICLE_KEYS = { falcon: '1', xwing: '2', cruiser: '3', rv: '4', destroyer: '5' };

function parseCli(argv) {
  const opts = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      pos.push(token);
      continue;
    }
    const key = token.slice(2);
    if (VALUED.has(key)) {
      opts[key] = argv[++i];
    } else if (OPT_NUM.has(key)) {
      const next = argv[i + 1];
      opts[key] = next && !next.startsWith('--') && Number.isFinite(Number(next)) ? Number(argv[++i]) : true;
    } else {
      opts[key] = true;
    }
  }
  return { opts, pos };
}

const { opts, pos } = parseCli(process.argv.slice(2));
const [url, prefix] = pos;
const arg = (name, fallback) => opts[name] ?? fallback;
const flag = (name) => Boolean(opts[name]);
if (!url || !prefix) {
  console.error('usage: node scripts/ships/jump-shot.mjs <site url> <out prefix> [--film 3.5] [--level ultra] [--w 3840 --h 2160] [--no-volume] [--ship falcon] [--fly] [--cockpit falcon] [--gate] [--off-axis 120]');
  process.exit(2);
}
const W = Number(arg('w', 3840));
const H = Number(arg('h', 2160));
const LEVEL = arg('level', 'ultra');
const FILM = Number(arg('film', 0));
const FPS = Number(arg('fps', 60));
const EVENT = arg('event', 'tp:hyperspace');
const PATH = arg('path', 'universe').replace(/^[#/]+/, '');
const SHIP = arg('ship', '');
const GATE = flag('gate');
const OFF_AXIS = flag('off-axis');
const OFF_AXIS_DEG = typeof opts['off-axis'] === 'number' ? opts['off-axis'] : 120;
const TO = arg('to', '');
const FLY = flag('fly') || GATE || OFF_AXIS;
const COCKPIT = arg('cockpit', '');
if (COCKPIT && !VEHICLE_KEYS[COCKPIT]) {
  console.error(`unknown --cockpit vehicle "${COCKPIT}" (expected: ${Object.keys(VEHICLE_KEYS).join(', ')})`);
  process.exit(2);
}
if ([COCKPIT, GATE, OFF_AXIS].filter(Boolean).length > 1) {
  console.error('choose at most one of --cockpit, --gate, or --off-axis');
  process.exit(2);
}
const list = (s) => String(s).split(',').filter(Boolean).map(Number);
const AT = list(arg('at', '1500,2500,3500'));
const defaultMoments = GATE ? '1500,3500,5500,7000,8200,9200,10500,12000' : OFF_AXIS ? '400,1000,1800,2600,3400,4200,5000,6200' : '600,1000,1250,1300,1340,1450,1850,2100,2300,2600';
const MOMENTS = list(arg('moments', defaultMoments));
const explicitCheck = 'check' in opts;
const CHECK = list(arg('check', COCKPIT ? '2450,2750' : GATE || OFF_AXIS ? '' : '1450,1850'));

const fail = (why) => {
  console.error(`jump-shot: FAILED: ${why}`);
  process.exitCode = 1;
  throw new Error(why);
};

// How much of a frame is the tunnel: the share of pixels whose blue leads (the walls run navy to
// white-blue; the map behind is near black with the odd star), from a small copy of the frame.
async function tunnelShare(buf) {
  const { data, info } = await sharp(buf).resize(192, 108, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let blue = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (b > 24 && b > r * 1.3 && b >= g) blue++;
  }
  return blue / (info.width * info.height);
}

async function readFlightShip(page) {
  return page.evaluate(async () => {
    const [{ shipState }, { jumpShip }] = await Promise.all([import('/src/lib/shipReady.js'), import('/src/lib/jumpShip.js')]);
    const s = shipState();
    const j = jumpShip();
    return { kind: s?.kind ?? null, whole: Boolean(s?.whole), jumpKind: j?.kind ?? null, hasJump: Boolean(j) };
  });
}

async function ensureFlightShip(page) {
  let flight = await readFlightShip(page);
  if (!flight.kind) {
    await page.keyboard.press('h');
    const pick = page.locator('.fm-pick-ship').first();
    await pick.waitFor({ state: 'visible', timeout: 15000 });
    await pick.click();
  }
  for (let waited = 0; waited < 90000; waited += 250) {
    flight = await readFlightShip(page);
    if (flight.whole && flight.hasJump) break;
    await page.waitForTimeout(250);
  }
  if (!flight.whole || !flight.hasJump) fail(`the ship never became ready to fly (${JSON.stringify(flight)})`);
  console.log(`flying ${flight.kind} (jumpShip: ${flight.jumpKind})`);
  await page.evaluate(() => Promise.all([import('/src/components/Hyperspace.jsx'), import('/src/components/hyperspace3d/load.js').then((m) => m.preloadJump())])).catch(() => {});
  return flight;
}

async function prepareGate(page) {
  await ensureFlightShip(page);
  const started = await page.evaluate(() => window.__universeDebug?.travel?.('starwars', 'hyper') ?? false);
  if (!started) fail('window.__universeDebug.travel("starwars", "hyper") refused');
  let arrived = false;
  for (let waited = 0; waited < 120000; waited += 250) {
    const state = await page.evaluate(async () => {
      const { POSITIONS } = await import('/src/components/universe/layout.js');
      const d = window.__universeDebug;
      const s = d?.state?.ship;
      const g = POSITIONS.starwars;
      const dist = s && g ? Math.hypot(s.x - g[0], s.y - g[1], s.z - g[2]) : Infinity;
      return {
        jumping: Boolean(d?.state?.jump),
        overlay: Boolean(document.querySelector('canvas.hyperspace-canvas')),
        arrivedId: d?.state?.arrived?.id ?? null,
        dist,
      };
    });
    if (!state.jumping && !state.overlay && (state.arrivedId === 'starwars' || state.dist < 4000)) {
      arrived = true;
      break;
    }
    await page.waitForTimeout(250);
  }
  if (!arrived) fail('never arrived in front of the Star Wars gate');
  await page.waitForTimeout(2000);
  console.log('parked facing Star Wars gate');
}

async function prepareOffAxis(page) {
  await ensureFlightShip(page);
  const info = await page.evaluate(
    async ([wantId, angleDeg]) => {
      const { POSITIONS } = await import('/src/components/universe/layout.js');
      const d = window.__universeDebug;
      const s = d?.state?.ship;
      if (!d || !s) return { error: 'missing __universeDebug ship' };
      const candidates = wantId ? [wantId] : ['marvel', 'transformers', 'middleearth', 'potter', 'dc'];
      let id = null;
      let at = null;
      let dist = 0;
      for (const cid of candidates) {
        const p = POSITIONS[cid];
        if (!p) continue;
        const dd = Math.hypot(p[0] - s.x, p[1] - s.y, p[2] - s.z);
        if (wantId || dd > 4000) {
          id = cid;
          at = p;
          dist = dd;
          break;
        }
      }
      if (!id || !at) return { error: `no target found for ${wantId || 'auto'}` };
      const toTarget = Math.atan2(-(at[0] - s.x), -(at[2] - s.z));
      const offHeading = toTarget + (angleDeg * Math.PI) / 180;
      d.teleport(s.x, s.y, s.z, offHeading, 0);
      return { id, dist: Math.round(dist), angleDeg };
    },
    [TO, OFF_AXIS_DEG],
  );
  if (info.error) fail(info.error);
  await page.waitForTimeout(1500);
  console.log(`off-axis ${info.angleDeg} deg from ${info.id} (${info.dist} units)`);
  return info.id;
}

async function waitCockpitReady(page, vehicle, timeout = 45000) {
  await page.waitForFunction(
    (expected) => {
      const root = document.querySelector('.cockpit');
      const canvas = root?.querySelector('canvas');
      const veil = root?.querySelector('.cockpit-veil');
      if (!root || !canvas || !veil || !('ready' in root.dataset)) return false;
      if (root.querySelector(`.cockpit-chip[data-id="${expected}"]`)?.getAttribute('aria-checked') !== 'true') return false;
      const opacity = Number.parseFloat(window.getComputedStyle(veil).opacity);
      return Number.isFinite(opacity) && opacity < 0.1;
    },
    vehicle,
    { timeout },
  );
}

const base = url.replace(/\/$/, '');
const target = `${base}/#/${PATH}`;
const local = join(homedir(), 'AppData/Local/ms-playwright/chromium-1248/chrome-win64/chrome.exe');
const exe = process.env.CHROME ?? (existsSync(local) ? local : undefined);
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && console.error('[page]', m.text()));
  page.on('pageerror', (e) => console.error('[page error]', e.message));
  if (flag('no-volume')) await page.route(/\/hyperspace\/(tunnel|detail)-\d+\.(webp|json)/, (r) => r.abort());
  // (the level; and a visit already seen, so the front door's welcome and its cover stay away)
  await page.addInitScript(
    ({ level, ship, fly }) => {
      window.localStorage.setItem('tp-quality', level);
      window.localStorage.setItem('tp-intro', '1');
      if (fly) window.localStorage.setItem('tp-start', '"universe"');
      if (ship) window.localStorage.setItem('tp-universe-ship', JSON.stringify(ship));
    },
    { level: LEVEL, ship: COCKPIT ? '' : SHIP || (FLY ? 'falcon' : ''), fly: FLY },
  );
  if (FILM) await page.clock.install();
  await page.goto(target, { waitUntil: 'load', timeout: 180000 });
  // the map, drawing: not the front door's welcome, not its loading bar
  let map = null;
  for (let waited = 0; waited < 400000 && !map; waited += 5000) {
    await page.waitForTimeout(5000);
    const s = await page
      .evaluate(async () => (await import('/src/lib/mapReady.js')).mapState())
      .catch((e) => ({ state: `unreadable (${e.message.slice(0, 80)})` }));
    if (s.state === 'drawing') map = s;
    else if (waited % 30000 === 0) console.log(`the map: ${s.state} ${s.step ?? ''} ${s.value?.toFixed?.(2) ?? ''}`);
  }
  if (!map) {
    const shot = `${prefix}-nomap.png`;
    await page.screenshot({ path: shot });
    fail(`the universe map never said it was drawing at ${target} (what the page showed: ${shot})`);
  }
  const path = await page.evaluate(() => window.location.hash);
  if (!path.startsWith(`#/${PATH.split('/')[0]}`)) fail(`the page left the map for ${path}`);
  if (await page.evaluate(() => 'covered' in document.documentElement.dataset)) fail('the page is still covered (html[data-covered])');
  console.log(`on the map at ${path}`);
  let offAxisTarget = null;
  let wHeld = false;
  if (COCKPIT) {
    await page.evaluate(() => window.dispatchEvent(new Event('tp:cockpit')));
    await waitCockpitReady(page, 'falcon');
    await page.waitForTimeout(3000);
    if (COCKPIT !== 'falcon') {
      await page.keyboard.press(VEHICLE_KEYS[COCKPIT]);
      await waitCockpitReady(page, COCKPIT);
      await page.waitForTimeout(3000);
    }
    console.log(`in cockpit (${COCKPIT})`);
  } else if (GATE) {
    await prepareGate(page);
  } else if (OFF_AXIS) {
    offAxisTarget = await prepareOffAxis(page);
  } else if (FLY) {
    await ensureFlightShip(page);
    await page.waitForTimeout(2000);
  } else {
    await page.evaluate(() => import('/src/components/Hyperspace.jsx')).catch(() => {});
    // (a quiet moment for the kept stage to be made and its cube fetched, as a visitor's page has)
    await page.waitForTimeout(8000);
  }
  const triggerJump = async () => {
    if (COCKPIT) return page.keyboard.press('Space');
    if (GATE) {
      wHeld = true;
      return page.keyboard.down('w');
    }
    if (OFF_AXIS) {
      const ok = await page.evaluate((id) => window.__universeDebug?.travel?.(id, 'hyper') ?? false, offAxisTarget);
      if (!ok) fail(`travel(${offAxisTarget}, "hyper") refused`);
      return;
    }
    return page.evaluate((name) => window.dispatchEvent(new Event(name)), EVENT);
  };
  const seen = [];
  const sampleMoments = (GATE || OFF_AXIS) && !explicitCheck;
  if (FILM) {
    const out = `${prefix}.mp4`;
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '14', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 3000)); // (ahead of the page's clock by more than a busy machine takes to ask)
    await triggerJump();
    let owed = 0;
    let at = 0;
    const want = [...MOMENTS];
    const checks = [...CHECK];
    for (let i = 0; i < FILM * FPS; i++) {
      owed += 1000 / FPS;
      const ms = Math.floor(owed);
      owed -= ms;
      await page.clock.runFor(ms);
      at += ms;
      if (GATE && wHeld && i % 15 === 0) {
        const crossing = await page.evaluate(() => Boolean(document.querySelector('canvas.hyperspace-canvas')) || /#\/galaxy/.test(window.location.hash));
        if (crossing) {
          await page.keyboard.up('w').catch(() => {});
          wHeld = false;
        }
      }
      // (a moment kept whole, or checked: the frame as PNG, lossless)
      const keep = want.length && at >= want[0];
      const check = checks.length && at >= checks[0];
      if (keep || check) {
        const png = await page.screenshot({ type: 'png', timeout: 120000 });
        const momentAt = keep ? want[0] : null;
        if (keep) {
          writeFileSync(`${prefix}-${want.shift()}.png`, png);
          while (want.length && at >= want[0]) want.shift();
        }
        if (check || (keep && sampleMoments)) {
          const share = await tunnelShare(png);
          seen.push([check ? checks.shift() : momentAt, at, share]);
        }
        const jpeg = await sharp(png).jpeg({ quality: 98 }).toBuffer();
        if (!ff.stdin.write(jpeg)) await once(ff.stdin, 'drain');
        continue;
      }
      const frame = await page.screenshot({ type: 'jpeg', quality: 98, timeout: 120000 });
      if (!ff.stdin.write(frame)) await once(ff.stdin, 'drain');
    }
    if (wHeld) {
      await page.keyboard.up('w').catch(() => {});
      wHeld = false;
    }
    ff.stdin.end();
    const [code] = await once(ff, 'close');
    if (code) fail(`ffmpeg: ${code}`);
    console.log(`${out} (${W}x${H}, ${FILM} s at ${FPS}, ${LEVEL})`);
    // the contact sheet: every sixth frame, 6 across
    const sheet = `${prefix}-sheet.jpg`;
    const tiles = Math.ceil((FILM * FPS) / 6 / 6);
    const sh = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', out, '-vf', `select='not(mod(n\\,6))',scale=640:-1,tile=6x${tiles}`, '-frames:v', '1', '-q:v', '3', sheet], { stdio: 'inherit' });
    const [sc] = await once(sh, 'close');
    if (sc) fail(`ffmpeg (sheet): ${sc}`);
    console.log(sheet);
  } else if (flag('times')) {
    // every frame's time through the jump, on the wall clock: requestAnimationFrame's own stamps,
    // from the jump's start to --span ms after it (the overlay's whole life and the drop out)
    const SPAN = Number(arg('span', 3600));
    const stamps = await page.evaluate(
      ([name, span, cockpit]) =>
        new Promise((done) => {
          const at = [];
          const t0 = performance.now();
          const tick = (now) => {
            at.push(now - t0);
            if (now - t0 < span) requestAnimationFrame(tick);
            else done(at);
          };
          requestAnimationFrame(tick);
          if (cockpit) document.querySelector('.cockpit-go')?.click();
          else window.dispatchEvent(new Event(name));
        }),
      [EVENT, SPAN, Boolean(COCKPIT)],
    );
    const gaps = stamps.slice(1).map((t, i) => [stamps[i], t - stamps[i]]);
    const ms = gaps.map(([, d]) => d).sort((p, q) => p - q);
    const pick = (q) => ms[Math.min(ms.length - 1, Math.floor(q * ms.length))];
    const worst = [...gaps].sort((p, q) => q[1] - p[1]).slice(0, 8);
    const over = gaps.filter(([, d]) => d > 33.4);
    const stats = { level: LEVEL, w: W, h: H, frames: gaps.length, median: pick(0.5), p95: pick(0.95), p99: pick(0.99), worst: worst.map(([t, d]) => ({ at: Math.round(t), ms: +d.toFixed(1) })), over33: over.length };
    writeFileSync(`${prefix}-times.json`, JSON.stringify({ ...stats, gaps: gaps.map(([t, d]) => [+t.toFixed(1), +d.toFixed(2)]) }));
    console.log(`frames ${stats.frames} over ${SPAN} ms: median ${stats.median.toFixed(1)} ms, p95 ${stats.p95.toFixed(1)}, p99 ${stats.p99.toFixed(1)}, over 33 ms: ${stats.over33}`);
    console.log(`worst: ${stats.worst.map((w) => `${w.ms} ms at ${w.at}`).join(', ')}`);
    if (stats.over33) process.exitCode = 4;
  } else {
    const t0 = Date.now();
    await triggerJump();
    for (const at of AT) {
      const wait = at - (Date.now() - t0);
      if (wait > 0) await page.waitForTimeout(wait);
      const out = `${prefix}-${at}.png`;
      const png = await page.screenshot({ path: out, timeout: 120000 });
      const late = Date.now() - t0;
      if (CHECK.some((c) => Math.abs(c - at) < 200)) seen.push([at, late, await tunnelShare(png)]);
      console.log(`${out} (${W}x${H}, ${LEVEL}${flag('no-volume') ? ', no volume' : ''}) at ${late} ms`);
    }
  }
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  const level = await page.evaluate(() => window.localStorage.getItem('tp-quality'));
  const finalHash = await page.evaluate(() => window.location.hash);
  console.log(`on ${gpu}, level ${level}, hash ${finalHash}`);
  for (const [want, got, share] of seen) console.log(`tunnel at ${want} ms (frame at ${got}): ${(share * 100).toFixed(0)}% of the frame`);
  const minShare = COCKPIT ? 0.15 : sampleMoments ? 0.2 : 0.4;
  if (sampleMoments) {
    const peak = seen.reduce((m, [, , s]) => Math.max(m, s), 0);
    if (peak < minShare) fail(`the tunnel never filled enough of the frame (peak ${(peak * 100).toFixed(0)}% < ${(minShare * 100).toFixed(0)}%)`);
  } else {
    const missing = seen.filter(([, , share]) => share < minShare);
    if (seen.length < (FILM ? CHECK.length : 0) || missing.length) fail(`the tunnel was not on the screen when it should be (${missing.map(([w]) => `${w} ms`).join(', ') || 'never checked'})`);
  }
} finally {
  await browser.close();
}
