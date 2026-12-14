/* global window, document, getComputedStyle, innerWidth, innerHeight, requestAnimationFrame */
// A missile on you (lane 2, slice 6), checked in a browser as a player sees it, against a dev server already up:
//
//   node scripts/incoming-check.mjs [universe|galaxy|tablet ...] [--url http://127.0.0.1:5188] [--shot dir]
//
// With none named, all three: the universe map at 1280 × 720, the galaxy at 1440 × 900, and the universe map on a
// tablet (1024 × 768, touch, its controls showing). A missile boat's pack comes after a ship at rest; once its
// missile is on you the fight is held still (its clock stopped) and the missile put where the picture wants it:
// ahead (its mark on the screen) or, on the tablet, behind (its arrow at the edge). Then:
//   - the warning (MISSILE, and what to do about it), the missile's mark or arrow and its range are seen: each has
//     a box inside the screen, is shown (display, visibility, its opacity down the tree) and is what's on top at
//     its middle (the HUD lets touches through, so it's let take them a moment to be asked);
//   - on the tablet, the warning and the arrow lie over none of the touch controls nor the HUD's panels;
//   - the fight let go and the missile turned away from the ship, out of its sight: past its grace it has lost you
//     (still flying, and the scene told), and the word that it's shaken off is seen in the warning's place, its
//     picture taken while it's up;
//   - the pack gone, its missiles with it: the warning and the mark go.
// Each finding is a line, `ok   …` or `FAIL …`; the exit code is how many FAILs. jsdom has no layout, so what's
// seen is here; what the HUD writes is K/flightHud.test.js's.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { openGalaxy, openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5188')).replace(/\/$/, '');
const shotDir = flag('shot') ? resolve(flag('shot')) : null;
const RUNS = ['universe', 'galaxy', 'tablet'];
const asked = argv.filter((a, i) => RUNS.includes(a) && !String(argv[i - 1] ?? '').startsWith('--'));
let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
if (shotDir) await mkdir(shotDir, { recursive: true });

// (in the page: the hands this check needs, on window.__inc)
function hands(galaxy) {
  const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
  const h = d.hunters;
  const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
  const real = h.update;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  };
  // whether a player sees it: 'seen', or why not
  const seen = (el) => {
    if (!el) return 'not there';
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return 'no box';
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return `cut by the screen's edge (${Math.round(r.left)}, ${Math.round(r.top)} to ${Math.round(r.right)}, ${Math.round(r.bottom)})`;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return 'display none';
    if (cs.visibility !== 'visible') return 'hidden';
    let op = 1;
    for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    if (op < 0.3) return `faint (opacity ${op.toFixed(2)})`;
    const let_ = [];
    for (let e = el; e; e = e.parentElement) {
      if (getComputedStyle(e).pointerEvents === 'none') {
        let_.push([e, e.style.pointerEvents]);
        e.style.pointerEvents = 'auto';
      }
    }
    const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    for (const [e, v] of let_) e.style.pointerEvents = v;
    if (!top || !(top === el || el.contains(top))) return `under ${top ? top.className || top.tagName : 'nothing'}`;
    return 'seen';
  };
  // the deepest element showing these words
  const words = (text) => [...document.querySelectorAll('body *')].reverse().find((el) => el.textContent.includes(text)) ?? null;
  const at = (s, k, side = 0, up = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y + up, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side });
  window.__inc = {
    d,
    frame,
    seen,
    words,
    box,
    at,
    // the hunters' clock stopped (a missile put somewhere stays there), and let go again
    hold: () => (h.update = (dt, ...rest) => real.call(h, 0, ...rest)),
    go: () => (h.update = real),
    warn: () => document.querySelector('.universe-warn'),
    mark: () => document.querySelector('.universe-incoming'),
    range: () => document.querySelector('.universe-incoming-dist'),
  };
}

async function run(name) {
  const galaxy = name === 'galaxy';
  const tablet = name === 'tablet';
  const map = `${name}: `;
  const { browser, page, errors } = galaxy ? await openGalaxy(url) : await openUniverse(url, tablet ? { viewport: { width: 1024, height: 768 }, touch: true } : {});
  const shoot = async (what) => shotDir && page.screenshot({ path: join(shotDir, `incoming-${name}-${what}.png`) });
  try {
    await page.evaluate(hands, galaxy);
    // a missile boat's pack after a ship at rest, till its missile is on you; then held still, the missile put where
    // the picture wants it, coming at you
    const got = await page.evaluate(
      async ({ galaxy, behind }) => {
        const { d, frame, hold, at } = window.__inc;
        if (galaxy) d.pin({});
        else await window.__universe().pose('far-rim');
        d.state.ship = { ...d.state.ship, speed: 0 };
        if (d.throttleSet) d.throttleSet.set = 0;
        d.hunters.clear();
        d.hunters.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['missileboat'], more: 0 });
        let m = null;
        for (let i = 0; i < 900 && !m; i++) {
          d.state.shield = 100; // (kept up: the check is the warning, not the fight)
          await frame();
          m = d.hunters.incoming[0] ?? null;
        }
        if (!m) return { skipped: 'no missile came' };
        hold();
        const s = d.state.ship;
        Object.assign(m, behind ? at(s, -9, -4) : at(s, 9, -2.5, 0.6));
        const sp = Math.hypot(m.vx, m.vy, m.vz) || 1;
        const to = [s.x - m.x, s.y - m.y, s.z - m.z];
        const l = Math.hypot(...to) || 1;
        [m.vx, m.vy, m.vz] = to.map((k) => (k / l) * sp);
        window.__inc.m = m;
        for (let i = 0; i < 4; i++) await frame();
        return { ok: true };
      },
      { galaxy, behind: tablet },
    );
    if (got.skipped) return say(false, `${map}a missile on you (${got.skipped})`);
    const shown = await page.evaluate(() => {
      const { seen, warn, mark, range, box } = window.__inc;
      const w = warn();
      const m = mark();
      const thumbs = [...document.querySelectorAll('.universe-thumbs > *, .universe-thumbs .hud-power')].filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).opacity !== '0');
      // (the panels themselves: the cluster's blocks and the shields' box, not the cluster's own box, which spans the foot)
      const panels = [...document.querySelectorAll('.hud-cluster > *, .fc-ship')].filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).opacity !== '0');
      const over = (a, list) => list.filter((el) => {
        const b = box(el);
        return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      }).map((el) => el.className.split(' ')[0]);
      const mr = box(m);
      const rr = box(range());
      const both = { x: Math.min(mr.x, rr.x), y: Math.min(mr.y, rr.y), w: Math.max(mr.x + mr.w, rr.x + rr.w) - Math.min(mr.x, rr.x), h: Math.max(mr.y + mr.h, rr.y + rr.h) - Math.min(mr.y, rr.y) };
      return {
        words: w?.innerText.trim() ?? '',
        warn: seen(w),
        mark: seen(m),
        range: seen(range()),
        rangeText: range()?.textContent ?? '',
        off: Boolean(m?.hasAttribute('data-off')),
        thumbs: thumbs.length,
        warnOver: over(box(w), [...thumbs, ...panels]),
        markOver: over(both, [...thumbs, ...panels]),
      };
    });
    await shoot('warn');
    say(shown.warn === 'seen' && /missile/i.test(shown.words) && /boost away/i.test(shown.words), `${map}the warning is seen, with what to do (“${shown.words}”: ${shown.warn})`);
    say(shown.mark === 'seen', `${map}the missile's ${shown.off ? 'arrow at the edge' : 'mark'} is seen (${shown.mark})`);
    say(shown.range === 'seen' && /\d/.test(shown.rangeText), `${map}and its range, ${shown.rangeText} (${shown.range})`);
    if (tablet) {
      say(shown.thumbs > 0, `${map}the touch controls are showing (${shown.thumbs})`);
      say(shown.off, `${map}the missile behind: an arrow at the edge`);
      say(shown.warnOver.length === 0, `${map}the warning lies over no touch control nor panel (${shown.warnOver.join(', ') || 'clear'})`);
      say(shown.markOver.length === 0, `${map}the arrow and its range lie over no touch control nor panel (${shown.markOver.join(', ') || 'clear'})`);
    }
    // let go, the ship behind the missile out of its sight, till it has lost you: the word that it's shaken off
    const thrown = await page.evaluate(async () => {
      const { d, frame, go, m, seen, words } = window.__inc;
      // (the missile turned away from the ship, as a hard break across it leaves it: the ship isn't moved, which would
      // sweep it through the missile and be hit)
      const s = d.state.ship;
      const sp = Math.hypot(m.vx, m.vy, m.vz) || 1;
      const away = [m.x - s.x, m.y - s.y, m.z - s.z];
      const l = Math.hypot(...away) || 1;
      [m.vx, m.vy, m.vz] = away.map((k) => (k / l) * sp);
      go();
      let n = 0;
      for (; n < 240 && m.on && m.seek; n++) {
        d.state.shield = 100;
        await frame();
      }
      let note = 'not there';
      for (let i = 0; i < 6 && note !== 'seen'; i++) {
        await frame();
        note = seen(words('Missile shaken off'));
      }
      return { lost: m.on && m.missile && !m.seek, frames: n, note, until: d.state.shakenUntil ?? null };
    });
    await shoot('shaken');
    say(thrown.lost && thrown.until != null, `${map}out of its sight past its grace, the missile has lost you, still flying, the scene told (${thrown.frames} frames)`);
    say(thrown.note === 'seen', `${map}and “Missile shaken off” is seen (${thrown.note})`);
    // the pack gone, its missiles with it
    const gone = await page.evaluate(async () => {
      const { d, frame, warn, mark } = window.__inc;
      d.hunters.clear();
      for (let i = 0; i < 4; i++) await frame();
      // (the warning's place may still say it was shaken off, a moment: no missile in it)
      return { left: d.hunters.incoming.length, warn: Boolean(warn()?.hasAttribute('data-on') && !warn().hasAttribute('data-shaken')), mark: mark()?.hasAttribute('data-on') };
    });
    say(gone.left === 0 && !gone.warn && !gone.mark, `${map}the pack gone: the missile's warning and its mark go (${gone.warn || gone.mark ? 'still shown' : 'gone'})`);
  } catch (e) {
    say(false, `${map}${String(e.message ?? e).split('\n')[0]}`);
  } finally {
    say(errors.length === 0, `${map}no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
    await browser.close();
  }
}

for (const name of asked.length ? asked : RUNS) await run(name);
process.exit(failed);
