/* global window, document */
// The map’s dive and the planet flight’s first seconds. With the dev server up (npx vite --port 5173):
//   OUT=/tmp/film node scripts/descent-film.mjs [--quality mid|low|high|ultra] [--speed 5.5] [--for 40] [--kind rock|rogue]
//   OUT=/tmp/film node scripts/descent-film.mjs --4k [--ship destroyer --capital hover|setdown]
// The ordinary check samples JPEGs on the wall clock. The film draws each frame on the game’s
// clock, however long the machine takes, keeping both worlds and the fade between them.
// Both fail if the flight never came or a loading card ever stood between the two
// (docs/decisions/2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { parseArgs } from './lib/args.mjs';
import { angleFor, findChromium, launchArgs } from './lib/chromium.mjs';
import { bodyFinder } from './lib/endless-gas.mjs';

const UHD = { width: 3840, height: 2160 };
const FPS = 24;

export function capturePlan(argv) {
  const args = parseArgs(argv);
  if ('4k' in args && args['4k'] !== true) throw new Error('--4k takes no value');
  const film = args['4k'] === true;
  const quality = args.quality ?? (film ? 'ultra' : 'mid');
  const ship = args.ship ?? 'falcon';
  const capital = args.capital ?? (ship === 'destroyer' ? 'hover' : null);
  const speed = Number(args.speed ?? 5.5);
  const span = Number(args.for ?? 40) * 1000;
  const kind = args.kind ?? 'rock';
  if (!['falcon', 'xwing', 'cruiser', 'rv', 'destroyer'].includes(ship)) throw new Error('Unknown --ship');
  if (ship === 'destroyer' ? !['hover', 'setdown'].includes(capital) : capital !== null) throw new Error('--capital hover|setdown is for --ship destroyer');
  if (!(film ? ['high', 'ultra'] : ['low', 'mid', 'high', 'ultra']).includes(quality)) throw new Error(film ? '--4k needs High or Ultra' : 'Unknown --quality');
  if (!['rock', 'rogue'].includes(kind)) throw new Error('Expected --kind rock|rogue');
  if (!(span > 0 && Number.isFinite(span) && speed >= 0 && Number.isFinite(speed))) throw new Error('Check --for and --speed');
  return { film, quality, ship, capital, speed, span, kind, ...(film ? UHD : { width: 1280, height: 800 }) };
}

// Round the time from the start of the film, so a third of a millisecond a frame never adds up.
export const frameTime = (n) => Math.round((1000 * n) / FPS);

export function assertPicture(p) {
  if (!(p?.width >= UHD.width && p.height >= UHD.height && p.ratio >= 1)) throw new Error('The world is drawing below 3840 × 2160');
}

// Full-size PNGs. Convert their colours to the same matrix the player reads.
export function encodeArgs(dir) {
  return ['-loglevel', 'error', '-framerate', String(FPS), '-i', join(dir, '%05d.png'),
    '-c:v', 'libx264', '-crf', '16', '-preset', 'slow', '-pix_fmt', 'yuv420p',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', join(dir, 'descent.mp4')];
}

async function approach(page, until, { ship, capital, speed, kind, film }) {
  if (!(await until(() => window.__universe?.().ship && window.__universeDebug?.state?.model))) throw new Error('The map never came up');
  await page.waitForTimeout(2000);
  await page.keyboard.press('w');
  await until(() => window.__universeDebug.state.clock > 0.5);
  await page.evaluate(() => window.__universeDebug.teleport(61000, 0, 0, -Math.PI / 2, 0));
  if (!(await until(() => window.__universeDebug.expanse.sector() === 'E:1,0' && window.__universeDebug.expanse.loaded().length >= 27, null, 600000))) throw new Error('E:1,0 never loaded');
  const { intoSystem } = bodyFinder({ page, until });
  let body = null;
  for (let k = 0; k < 5 && !body; k++) {
    const { found } = await intoSystem(k, kind);
    if (found && (kind !== 'rock' || found.split(':').length === 4)) body = found;
  }
  if (!body) throw new Error(`No ${kind} found`);
  if (film) await page.clock.pauseAt(new Date(Date.now() + 2000));
  const placed = await page.evaluate(([id, v, chosen]) => {
    const d = window.__universeDebug;
    return d.state.kind === chosen && d.landing.diveAt(id, v);
  }, [body, capital ? 0 : speed, ship]);
  if (!placed) throw new Error(`Could not place ${ship} over ${body}`);

  // On the paused clock, even waiting for the hold prompt needs a drawn frame.
  const ready = async (fn) => {
    if (!film) return until(fn);
    for (let i = 0; i < FPS * 5; i++) {
      if (await page.evaluate(fn)) return true;
      await page.clock.fastForward(frameTime(i + 1) - frameTime(i));
    }
    return false;
  };
  if (capital) {
    if (!(await ready(() => Boolean(document.querySelector('.capital-prompt'))))) throw new Error('No destroyer entry offered');
    // Activate the actual control, even if the map left focus on another button.
    await page.locator(`.capital-prompt button[aria-keyshortcuts="${capital === 'hover' ? 'E' : 'Enter'}"]`).evaluate((button) => button.click());
  } else await page.keyboard.down('w');
  const taken = await ready(() => Boolean(window.__universe?.().diving));
  if (!capital) await page.keyboard.up('w');
  if (!taken) throw new Error(`${body}: the ship never descended`);
  console.log(`Filming ${ship} over ${body}`);
}

// Read the same loading checks even when the HUD is hidden in the film.
function readFrame() {
  const veil = document.querySelector('.loading-veil:not(.is-done)');
  const shown = (el) => Boolean(el) && Number(window.getComputedStyle(el).opacity) > 0.02;
  const f = window.__FLIGHT__;
  const rt = window.__RUNTIME__;
  const canvas = rt?.gfx?.canvas;
  return {
    hash: window.location.hash.replace(/\?.*$/, ''),
    dive: window.__universeDebug?.landing?.state?.() ?? null,
    veil: Boolean(veil),
    card: Boolean(veil && veil.querySelector('.loading-veil-card')?.getClientRects().length),
    cover: shown(document.querySelector('.fly-cover')),
    way: shown(document.querySelector('.way-cover')),
    gl: document.querySelector('main [data-gl]')?.dataset.gl ?? null,
    picture: canvas && { width: Math.min(canvas.width, canvas.clientWidth), height: Math.min(canvas.height, canvas.clientHeight), ratio: rt.current?.world?.drawnRatio?.() ?? rt.gfx.ratio },
    flight: f ? { drawn: f.hosted?.drawn?.() ?? null, phase: f.landing?.phase ?? null, arriving: f.landing?.arriving?.() ?? null, arrival: f.landing?.arrival?.() ?? null, alt: f.ship ? Math.round(f.ship.alt ?? f.ship.y ?? 0) : null } : null,
  };
}

// A berth can be unsafe. Check what actually flew, even if the router
// still holds the original request. A cold start can also lose the shots.
export function assertArrival({ capital, kind, film }, shots, flight) {
  const actual = flight.arrival?.kind;
  if (capital && actual !== capital) throw new Error(`Requested ${capital}, got ${actual ?? 'no arrival'}`);
  if (!film) return;
  for (const name of ['wide', 'cloud', 'site']) {
    if (!shots.has(name)) throw new Error(`Missing ${name} shot`);
  }
  if (kind === 'rock' && !flight.drawn) throw new Error('No first Astra draw');
}

async function capture(page, plan, out) {
  const { film, span, capital } = plan;
  const shots = new Set();
  if (film) {
    // The flight normally leaves room for the navigation bar. Give it the full
    // frame and retain the runtime’s fading snapshot through the handover.
    await page.addStyleTag({ content: `
      body * { visibility: hidden !important; }
      .world-host:is(.universe-map, .fly-stage) { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; }
      .world-host > canvas:is(.world-canvas, .world-snapshot) { visibility: visible !important; }
    ` });
  }
  const t0 = Date.now();
  let flew = null;
  let card = 0;
  for (let n = 0; ; n++) {
    const at = film ? frameTime(n) : Date.now() - t0;
    if (at >= span || (flew !== null && at - flew >= 14000)) break;
    if (film && n) await page.clock.fastForward(at - frameTime(n - 1));
    const s = await page.evaluate(readFrame);
    if (s.card) card++;
    if (s.dive?.shot) shots.add(s.dive.shot);
    if (flew === null && /#\/fly\//.test(s.hash) && s.gl === 'on' && !s.veil && !s.cover && s.flight) {
      assertArrival(plan, shots, s.flight);
      flew = at;
      if (capital && !(await page.evaluate((mode) => window.history.state?.usr?.capital === mode, capital))) throw new Error('The chosen destroyer entry was lost');
    }
    console.log(String(at).padStart(6), JSON.stringify(s));
    if (film) {
      assertPicture(s.picture);
      await page.screenshot({ path: join(out, `${String(n).padStart(5, '0')}.png`), type: 'png', timeout: 600000 });
    } else {
      await page.screenshot({ path: join(out, `film-${String(n).padStart(3, '0')}-${String(at).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 70, timeout: 60000 }).catch(() => {});
    }
  }
  if (flew === null) throw new Error('The flight never came');
  if (card) throw new Error(`A loading card showed between the dive and the flight in ${card} frames`);
  console.log(`ok  Flight after ${flew} ms, no loading card`);
}

async function main() {
  const plan = capturePlan(process.argv.slice(2));
  const { film, quality, ship, width, height } = plan;
  const root = process.env.OUT ?? '.';
  const base = process.env.BASE ?? 'http://localhost:5173';
  mkdirSync(root, { recursive: true });
  if (film) execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  // A fresh take cannot pick up frames beyond its end from an earlier flight.
  const out = film ? mkdtempSync(join(root, 'descent-4k-')) : root;
  const browser = await chromium.launch({ executablePath: findChromium() ?? '/opt/pw-browsers/chromium', args: launchArgs({ angle: angleFor() }) });
  try {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    await ctx.addInitScript((kind) => {
      // Enter the same offline world as descent-check, including on software GL.
      const store = { 'tp-intro': '1', 'tp-start': '"universe"', 'tp-tour': '"skipped"', 'tp-universe-online': '"off"', 'tp-universe-ship': JSON.stringify(kind), 'tp-worlds': '"load"', 'tp-software': '"on"', 'tp-sound': 'off', 'tp-3d': 'on' };
      for (const [key, value] of Object.entries(store)) window.localStorage.setItem(key, value);
    }, ship);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${m.type()}: ${m.text()}`));
    const until = (fn, arg, timeout = 300000) => page.waitForFunction(fn, arg, { timeout, polling: 50 }).then(() => true, () => false);
    // Pin one draw per animation frame. The film advances that clock at 24 fps.
    if (film) {
      await page.clock.install();
      await page.clock.resume();
    }
    await page.goto(`${base}/?quality=${quality}${film ? '&fps=60' : ''}#/universe`, { waitUntil: 'domcontentloaded', timeout: film ? 600000 : 180000 });
    await approach(page, until, plan);
    await capture(page, plan, out);
    if (errors.length) throw new Error([...new Set(errors)].slice(0, 30).join('\n'));
  } finally {
    await browser.close();
  }
  if (film) {
    execFileSync('ffmpeg', encodeArgs(out), { stdio: 'inherit' });
    console.log(`Saved ${join(out, 'descent.mp4')}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
