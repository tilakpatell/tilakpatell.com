/* global window, document, getComputedStyle, innerWidth, innerHeight, requestAnimationFrame */
// The flight HUD on a tablet, every state, for overlaps (lane F1, the coordinator's item 2), checked in a browser
// against a dev server already up:
//
//   node scripts/hud-overlap-check.mjs [tablet|portrait|landscape|galaxy-tablet|galaxy-portrait|galaxy-landscape ...] [--strafe] [--url …] [--shot dir]
//
// With none named, all six: the universe map and the galaxy, by touch, at 1024 × 768, 744 × 1133 and 1133 × 744 (the
// supported tablets, docs/health/RULES.md, upright and on its side). --strafe flies with A and D at Strafe and the Throttle at Set it, so the slide rocker
// is out in the grid. In each, three states: calm (the quiet HUD, no fight), a fight (a hit: the fight's HUD out) and a
// missile on you (a missile boat's, held still ahead, its warning up). In each state, measured:
//   - nothing over the reticle's ring: no control and no panel meets the circle round the reticle that a hit's arc
//     and the missile lock's ring are drawn on (68 px, its outer edge);
//   - no two controls overlap: every button on the map (the touch grid's, the powers', the top row's, the way home's),
//     seen, apart; and the nose's two buttons 8 px apart or more, the touch rule's. The names on the sky are the
//     scene's, not the HUD's, and are left out.
// Each finding is a line, `ok   …` or `FAIL …`; the exit code is how many FAILs.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openGalaxy, openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5173')).replace(/\/$/, '');
const shotDir = flag('shot') ? resolve(flag('shot')) : null;
const strafe = argv.includes('--strafe');
const RUNS = {
  tablet: { galaxy: false, viewport: { width: 1024, height: 768 } },
  portrait: { galaxy: false, viewport: { width: 744, height: 1133 } },
  landscape: { galaxy: false, viewport: { width: 1133, height: 744 } },
  'galaxy-tablet': { galaxy: true, viewport: { width: 1024, height: 768 } },
  'galaxy-portrait': { galaxy: true, viewport: { width: 744, height: 1133 } },
  'galaxy-landscape': { galaxy: true, viewport: { width: 1133, height: 744 } },
};
const asked = argv.filter((a, i) => a in RUNS && !String(argv[i - 1] ?? '').startsWith('--'));
const RING = 68; // px: the outer edge of the ring round the reticle (frame.js's hit arc, the lock's ring)
// the HUD's panels, as a player sees them by touch (each its own box; a reticle's own marks, which follow it, are not)
const PANELS = ['.universe-cargo', '.hud-vitals-block', '.fc-radar-place', '.universe-line', '.universe-prompt', '.universe-jump', '.universe-wayin', '.universe-warn', '.universe-alt', '.universe-wanted', '.universe-earn', '.universe-hint', '.universe-weapon-sleep', '.fc-target', '.galaxy-jumpbtn', '.universe-siege'];
let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
if (shotDir) await mkdir(shotDir, { recursive: true });

// (in the page: what is on the screen, and what meets what)
function measure({ ring, panels }) {
  const shown = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility !== 'visible') return false;
    let op = 1;
    for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    const r = el.getBoundingClientRect();
    return op > 0.3 && r.width > 2 && r.height > 2 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  };
  const name = (el) => {
    const c = typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName.toLowerCase();
    const t = (el.getAttribute('aria-label') || el.dataset.slot || el.textContent || '').trim().slice(0, 18);
    return t ? `${c} “${t}”` : c;
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  };
  const map = document.querySelector('.universe-map') ?? document.body;
  // (the names on the sky, the galaxy's places and the map's labels, are the scene's, moving with the view: not the HUD's
  // layout, and left out here; a name under a control giving way is its own change, in the hand-off)
  const sky = (el) => el.closest('.universe-label, .galaxy-star, .universe-labels');
  const controls = [...map.querySelectorAll('button, [role="button"]'), ...document.querySelectorAll('.universe-toprow button')]
    .filter((el, i, all) => all.indexOf(el) === i && shown(el) && !sky(el))
    .filter((el, _, all) => !all.some((o) => o !== el && o.contains(el)))
    .map((el) => ({ name: name(el), at: box(el) }));
  const blocks = panels.flatMap((s) => [...document.querySelectorAll(s)]).filter(shown).map((el) => ({ name: name(el), at: box(el) }));
  const ret = document.querySelector('.universe-reticle');
  const rr = ret && shown(ret) ? ret.getBoundingClientRect() : null;
  const c = rr ? { x: (rr.left + rr.right) / 2, y: (rr.top + rr.bottom) / 2 } : null;
  // (a box meets the circle: its nearest point within the radius)
  const inRing = (b) => c && Math.hypot(Math.max(b.l - c.x, 0, c.x - b.r), Math.max(b.t - c.y, 0, c.y - b.b)) < ring;
  const px = (b) => `${Math.round(b.l)}–${Math.round(b.r)} × ${Math.round(b.t)}–${Math.round(b.b)}`;
  const onRing = [...controls, ...blocks].filter((o) => inRing(o.at)).map((o) => `${o.name} at ${px(o.at)}`);
  const meets = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
  const pairs = [];
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) if (meets(controls[i].at, controls[j].at)) pairs.push(`${controls[i].name} × ${controls[j].name}`);
  const fight = document.querySelector('.hud-cluster')?.hasAttribute('data-fight') ?? false;
  // (the nose's two buttons: the gap between them, the touch rule's 8 px or more)
  const climbs = [...document.querySelectorAll('.universe-climb')].filter(shown).map((el) => el.getBoundingClientRect());
  const noseGap = climbs.length === 2 ? Math.round(climbs[1].top - climbs[0].bottom) : null; // (below nothing: they overlap)
  const planet = Boolean(document.querySelector('.hud-power[data-slot="planet"]'));
  return { noseGap, centre: c && `${Math.round(c.x)}, ${Math.round(c.y)}`, reticle: Boolean(c), controls: controls.length, panels: blocks.length, onRing, pairs, fight, planet, warn: Boolean(document.querySelector('.universe-warn[data-on], .universe-warn:not([hidden])')) };
}

async function run(name) {
  const { galaxy, viewport } = RUNS[name];
  const label = `${name}${strafe ? ' (Strafe, Set it)' : ''}, ${viewport.width} × ${viewport.height}`;
  const store = strafe ? { 'tp-universe-controls': JSON.stringify({ ad: 'strafe', throttle: 'set' }) } : null;
  const { browser, page, errors } = galaxy ? await openGalaxy(url, { viewport, touch: true, store }) : await openUniverse(url, { viewport, touch: true, store });
  const frames = (n) =>
    page.evaluate(async ({ galaxy, n }) => {
      for (let i = 0; i < n; i++) {
        if (galaxy) await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
        else await window.__universe().frames(1);
      }
    }, { galaxy, n });
  const look = async (state) => {
    const m = await page.evaluate(measure, { ring: RING, panels: PANELS });
    if (shotDir) await page.screenshot({ path: join(shotDir, `overlap-${name}${strafe ? '-strafe' : ''}-${state}.png`) });
    const at = `${label}, ${state}`;
    say(m.reticle, `${at}: the reticle drawn (${m.controls} controls, ${m.panels} panels${m.planet ? ', the planet power’s tile out' : ''}${state === 'a fight' ? `, the fight’s HUD ${m.fight ? 'out' : 'not out'}` : ''})`);
    say(m.onRing.length === 0, `${at}: nothing over the reticle’s ring${m.onRing.length ? ` (the reticle at ${m.centre}: ${m.onRing.join(', ')})` : ''}`);
    say(m.pairs.length === 0, `${at}: no two controls overlap${m.pairs.length ? ` (${m.pairs.join('; ')})` : ''}`);
    if (m.noseGap !== null) say(m.noseGap >= 8, `${at}: the nose’s two buttons 8 px apart or more (${m.noseGap} px)`);
    return m;
  };
  try {
    // calm: the quiet HUD, a fight's six seconds long gone
    await page.waitForTimeout(7000);
    await frames(3);
    await look('calm');
    // a fight: a hit, the fight's HUD out
    await page.evaluate((galaxy) => (galaxy ? window.__galaxyDebug : window.__universeDebug).hurt?.(5), galaxy);
    await frames(3);
    await page.waitForTimeout(400);
    await frames(1);
    await look('a fight');
    // a missile on you: a missile boat's pack till its missile is on you, then held still a little ahead
    const got = await page.evaluate(async (galaxy) => {
      const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
      const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
      const h = d.hunters;
      d.state.ship = { ...d.state.ship, speed: 0 };
      if (d.throttleSet) d.throttleSet.set = 0;
      h.clear();
      h.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['missileboat'], more: 0 });
      let m = null;
      for (let i = 0; i < 900 && !m; i++) {
        d.state.shield = 100;
        await frame();
        m = h.incoming[0] ?? null;
      }
      if (!m) return { skipped: 'no missile came' };
      const real = h.update;
      h.update = (dt, ...rest) => real.call(h, 0, ...rest); // (held still)
      const s = d.state.ship;
      Object.assign(m, { x: s.x - Math.sin(s.heading) * 9, y: s.y + 0.6, z: s.z - Math.cos(s.heading) * 9 - 2.5 * Math.sin(s.heading) });
      for (let i = 0; i < 4; i++) await frame();
      return { ok: true };
    }, galaxy);
    if (got.skipped) say(false, `${label}, a missile on you: ${got.skipped}`);
    else await look('a missile on you');
  } catch (e) {
    say(false, `${label}: ${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${label}: no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

for (const name of asked.length ? asked : Object.keys(RUNS)) await run(name);
process.exit(failed);
