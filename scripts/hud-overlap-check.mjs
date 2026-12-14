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
//   - the way home by touch meets nothing on the page, 44 px tall or more; in the galaxy, its longer words too as a
//     visit begins (the visit begun again: as they first show, and 2 s on), and its word back without the war's banner;
//   - no two controls overlap: every button on the map (the touch grid's, the powers', the top row's, the way home's),
//     seen, apart; and the nose's two buttons 8 px apart or more, the touch rule's. The names on the sky are the
//     scene's, not the HUD's, and are left out.
// Each finding is a line, `ok   …` or `FAIL …`; the exit code is how many FAILs.
import { mkdir, readFile } from 'node:fs/promises';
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
// the states in which the reticle must be drawn: every state but a visit's first moments, where the scene is only
// coming up and what's measured is the way home (they are new; every state that had the gate keeps it)
const RETICLE_GATED = new Set(['calm', 'a fight', 'a missile on you']);
// The war's line at its longest (the galaxy, on a tablet on its side, where it sits after the way home): its two rows built
// from the words the war can say, read from their sources: a battle's own line (its kinds' words, or who won at the
// longest system's name), and the stage's row (the longest objective, or how many of them, opening, and what's next)
async function longestWarLines() {
  const read = (f) => readFile(new URL(`../src/components/galaxy/${f}`, import.meta.url), 'utf8');
  const [battles, plans, text, sides, systems] = await Promise.all([read('battles.js'), read('battlePlans.js'), read('warText.js'), read('sides.js'), read('systems.js')]);
  const all = (src, re) => [...src.matchAll(re)].map((m) => m[1]);
  const longest = (list) => list.reduce((a, b) => (b.length > a.length ? b : a), '');
  const plural = (n) => (/s$/.test(n) ? n : /[^aeiou]y$/i.test(n) ? `${n.slice(0, -1)}ies` : `${n}s`);
  const kinds = [...all(battles, /attack: '([^']+)'/g), ...all(battles, /defend: '([^']+)'/g)];
  const kindNames = all(battles, /\bname: '([^']+)'/g);
  const shorts = all(sides, /short: '([^']+)'/g);
  const systemName = longest(all(systems, /\bname: '([^']+)'/g));
  const line = longest([...kinds.map((k) => `${k} · 10:00 left`), ...kindNames.map((k) => `${k}: regrouping, the next in 12:00`), ...shorts.map((s) => `The ${s} won at ${systemName} · next battle in 12:00`)]);
  const objective = longest(all(plans, /\bname: '([^']+)'/g));
  const next = longest(all(text.slice(text.indexOf('const NEXT')), /: '([^']+)'/g).slice(0, 3));
  const stage = longest([`Stage 10 of 10 · ${objective} opens in 10:00`, `Stage 10 of 10 · 10 of 10 ${plural(objective)} opens in 10:00`]) + ` · ${next} in 10:00`;
  return { line, stage };
}
const RING = 68; // px: the outer edge of the ring round the reticle (frame.js's hit arc, the lock's ring)
// the HUD's panels, as a player sees them by touch (each its own box; a reticle's own marks, which follow it, are not)
const PANELS = ['.universe-cargo', '.hud-vitals-block', '.fc-radar-place', '.universe-line', '.universe-prompt', '.universe-jump', '.universe-wayin', '.universe-warn', '.universe-alt', '.universe-wanted', '.universe-earn', '.universe-hint', '.universe-weapon-sleep', '.fc-target', '.galaxy-jumpbtn', '.universe-siege', '.galaxy-warhud'];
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
  // (the way home by touch, where it is: its words, its box, and whatever else seen on the page it meets)
  const homeEl = document.querySelector('.fc-home-touch');
  let home = null;
  if (homeEl && shown(homeEl)) {
    const h = box(homeEl);
    const over = [];
    for (const e of document.querySelectorAll('body *')) {
      if (e === homeEl || homeEl.contains(e) || e.contains(homeEl) || e.closest('canvas')) continue;
      if (!shown(e)) continue;
      const b = box(e);
      if (b.r - b.l > innerWidth * 0.8) continue; // (the page's own wide layers: the map, the HUD's root)
      if (Math.min(h.r, b.r) - Math.max(h.l, b.l) > 0 && Math.min(h.b, b.b) - Math.max(h.t, b.t) > 0) over.push(name(e));
    }
    home = { text: homeEl.textContent.trim(), w: Math.round(h.r - h.l), h: Math.round(h.b - h.t), over: [...new Set(over)] };
  }
  const fight = document.querySelector('.hud-cluster')?.hasAttribute('data-fight') ?? false;
  // (the nose's two buttons: the gap between them, the touch rule's 8 px or more)
  const climbs = [...document.querySelectorAll('.universe-climb')].filter(shown).map((el) => el.getBoundingClientRect());
  const noseGap = climbs.length === 2 ? Math.round(climbs[1].top - climbs[0].bottom) : null; // (below nothing: they overlap)
  const planet = Boolean(document.querySelector('.hud-power[data-slot="planet"]'));
  return { home, noseGap, centre: c && `${Math.round(c.x)}, ${Math.round(c.y)}`, reticle: Boolean(c), controls: controls.length, panels: blocks.length, onRing, pairs, fight, planet, warn: Boolean(document.querySelector('.universe-warn[data-on], .universe-warn:not([hidden])')) };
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
    if (RETICLE_GATED.has(state)) say(m.reticle, `${at}: the reticle drawn (${m.controls} controls, ${m.panels} panels${m.planet ? ', the planet power’s tile out' : ''}${state === 'a fight' ? `, the fight’s HUD ${m.fight ? 'out' : 'not out'}` : ''})`);
    say(m.onRing.length === 0, `${at}: nothing over the reticle’s ring${m.onRing.length ? ` (the reticle at ${m.centre}: ${m.onRing.join(', ')})` : ''}`);
    say(m.pairs.length === 0, `${at}: no two controls overlap${m.pairs.length ? ` (${m.pairs.join('; ')})` : ''}`);
    if (m.noseGap !== null) say(m.noseGap >= 8, `${at}: the nose’s two buttons 8 px apart or more (${m.noseGap} px)`);
    if (m.home) say(m.home.over.length === 0 && m.home.h >= 44, `${at}: the way home, “${m.home.text}” ${m.home.w} × ${m.home.h}, meets nothing${m.home.over.length ? ` (${m.home.over.join(', ')})` : ''}`);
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
    // the war's line at its longest, beside the way home (its words set straight into it, and measured at once,
    // before the page writes its own again): wrapped where it must, it meets nothing and keeps off the reticle's ring
    if (galaxy) {
      const words = await longestWarLines();
      const got = await page.evaluate(({ words, ring }) => {
        const hud = document.querySelector('.galaxy-warhud:not([data-sf])');
        if (!hud) return { skipped: 'no war line up' };
        // (both its rows, the stage's added if the war is between fights and has none up: its widest and tallest)
        if (hud.querySelectorAll('p').length < 2) {
          const st = document.createElement('p');
          st.className = 'galaxy-warhud-stage';
          hud.append(st);
        }
        const rows = hud.querySelectorAll('p');
        rows[0].textContent = words.line;
        rows[1].textContent = words.stage;
        const r = hud.getBoundingClientRect();
        const b = { l: r.left, t: r.top, r: r.right, b: r.bottom };
        const meets = (a, o) => Math.min(a.r, o.r) - Math.max(a.l, o.l) > 0 && Math.min(a.b, o.b) - Math.max(a.t, o.t) > 0;
        const shown = (el) => {
          const cs = getComputedStyle(el);
          const q = el.getBoundingClientRect();
          return cs.visibility === 'visible' && cs.display !== 'none' && Number(cs.opacity) >= 0.3 && q.width > 2 && q.height > 2;
        };
        const over = [];
        for (const e of document.querySelectorAll('body *')) {
          if (e === hud || hud.contains(e) || e.contains(hud) || e.closest('canvas') || !shown(e)) continue;
          const q = e.getBoundingClientRect();
          if (q.width > innerWidth * 0.8) continue;
          if (meets(b, { l: q.left, t: q.top, r: q.right, b: q.bottom })) over.push(typeof e.className === 'string' ? e.className.split(' ')[0] : e.tagName);
        }
        const ret = document.querySelector('.universe-reticle')?.getBoundingClientRect();
        const c = ret ? { x: (ret.left + ret.right) / 2, y: (ret.top + ret.bottom) / 2 } : null;
        const onRing = c ? Math.hypot(Math.max(b.l - c.x, 0, c.x - b.r), Math.max(b.t - c.y, 0, c.y - b.b)) < ring : false;
        const lines = [...rows].map((p) => Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight || '16') || 1));
        return { box: [b.l, b.t, b.r, b.b].map(Math.round), over: [...new Set(over)], onRing, inside: b.l >= 0 && b.r <= innerWidth, lines };
      }, { words, ring: RING });
      if (got.skipped) say(false, `${label}, the war’s line at its longest: ${got.skipped}`);
      else {
        say(got.over.length === 0 && got.inside, `${label}, the war’s line at its longest (${got.box.join(', ')}, its rows ${got.lines.join(' and ')} lines): meets nothing, inside the screen${got.over.length ? ` (${got.over.join(', ')})` : ''}`);
        say(!got.onRing, `${label}, the war’s line at its longest: off the reticle’s ring`);
      }
    }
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
    // the galaxy's first moments: the page says the way home for 8 s as the flying begins, once a visit (homeGate.js's
    // HOME_NOTE_KEY; the desk's strip in its longer words): the visit begun again, measured as it first shows and 2 s on
    if (galaxy) {
      await page.evaluate(() => window.sessionStorage.removeItem('tp-galaxy-home'));
      await page.reload({ waitUntil: 'domcontentloaded' });
      // (as soon as the way home is out: by touch it says its short word from the start, the longer words the desk's)
      let up = false;
      for (let i = 0; i < 3000 && !up; i++) {
        up = await page.evaluate(() => (document.querySelector('.fc-home-touch')?.getBoundingClientRect().width ?? 0) > 0);
        if (!up) await page.waitForTimeout(100);
      }
      if (!up) say(false, `${label}, the first moments: the way home never showed`);
      else {
        await look('the first moments');
        await page.waitForTimeout(2000);
        await look('the first moments, 2 s on');
      }
      // and the same width without the war's line as with it (taken off the page here: the line makes room, the button doesn't)
      const back = await page.evaluate(async () => {
        const banner = document.querySelector('.galaxy-warhud');
        const homeEl = document.querySelector('.fc-home-touch');
        if (!homeEl) return null;
        const before = Math.round(homeEl.getBoundingClientRect().width);
        if (!banner) return { banner: false, before, after: before };
        banner.remove();
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return { banner: true, before, after: Math.round(homeEl.getBoundingClientRect().width) };
      });
      if (back?.banner) say(back.after > 44 && back.before === back.after, `${label}: the way home with the war’s line up ${back.before} px wide, and without it ${back.after} px, its word both ways`);
    }
  } catch (e) {
    say(false, `${label}: ${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${label}: no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

for (const name of asked.length ? asked : Object.keys(RUNS)) await run(name);
process.exit(failed);
