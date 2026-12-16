/* global window, document, requestAnimationFrame */
// Pictures of the flight sight in each of its states, for a machine with a real GPU (the owner's desktop:
// `node scripts/desktop/proof.mjs script --script flight-sight-shots --ref <branch>`; here it draws in software GL,
// which shows layout and behaviour, not looks). The sight is runtime/hud/flight's: the reticle and its "now", the
// pick's mark and tag, the lead pip, the edge chevron, the missile's ring, a hit's ticks and the system lamps (the
// design: docs/superpowers/specs/2026-12-15-lock-on-and-flight-sight-design.md).
//
// On the universe map at the far rim, an X-wing and one TIE held still where each picture wants it, picked by hand:
// far, near, on the nose with the guns firing (the "now", a hit, a kill if it comes), behind (the chevron), a wingman
// picked (a friend), the heavy line gathering and locked, and the ship's systems hurt (the lamps). Each from behind
// the ship and from its seat, at each size; a size ending in `t` is a tablet by touch.
//
//   npx vite --port 5173
//   node scripts/flight-sight-shots.mjs      LEVELS=ultra,low SIZES=1280x720,1920x1080,3840x2160,1180x820t OUT=<dir> PORT=5173
//
// Writes <OUT>/sight-<level>-<size>-<nn>-<what>.png and <OUT>/flight-sight-shots.json (what the overlay said at each
// picture: which marks were on and their attributes, so a picture can be checked against the page).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openUniverse } from './lib/flight-open.mjs';

const PORT = process.env.PORT ?? '5173';
const OUT = process.env.OUT ?? 'lab/flight-sight-shots';
const LEVELS = (process.env.LEVELS ?? 'ultra,low').split(',').filter(Boolean);
// (SIZE, one, as the desktop's proof passes it; SIZES for the set)
const SIZES = (process.env.SIZES ?? process.env.SIZE ?? '1280x720,1920x1080,3840x2160,1180x820t').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });

// in the page: one TIE held still and put where a picture wants it, and what the overlay says
const setUp = () => {
  const d = window.__universeDebug;
  const frame = (n = 1) => window.__universe().frames(n);
  const ahead = (s, k, side = 0, up = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y + up, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side });
  const S = (window.__sight = { d, frame, tie: null, where: [30, 0, 0] });
  S.hold = () => {
    if (S.tie) Object.assign(S.tie.at, ahead(d.state.ship, ...S.where));
  };
  S.call = async () => {
    const h = d.hunters;
    h.clear();
    h.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
    for (let i = 0; i < 240 && !h.targets.length; i++) await frame();
    if (!h.update.stopped) {
      const real = h.update;
      const still = (dt, ...rest) => real.call(h, 0, ...rest);
      still.stopped = true;
      still.real = real;
      h.update = still;
    }
    S.tie = h.targets[0] ?? null;
    return Boolean(S.tie);
  };
  // the TIE put `k` ahead, `side` to the right and `up`, picked by hand, and a few frames for the marks to settle
  S.put = async (k, side = 0, up = 0, frames = 20) => {
    S.where = [k, side, up];
    if (!S.tie || !d.hunters.targets.includes(S.tie)) await S.call();
    if (!S.tie) return false;
    for (let i = 0; i < frames; i++) {
      S.hold();
      d.state.lock = { id: S.tie.id, out: 0, manual: true };
      await frame();
    }
    return true;
  };
  S.said = () => {
    const at = (c) => {
      const el = document.querySelector(c);
      return el?.hasAttribute('data-on') ? [...el.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-on').map((a) => a.name.slice(5)) : null;
    };
    const lamps = [...document.querySelectorAll('.fc-lamp')].map((l) => (l.hasAttribute('data-red') ? 'red' : l.hasAttribute('data-amber') ? 'amber' : 'sound'));
    return { reticle: at('.universe-reticle'), lock: at('.universe-lock'), lead: at('.universe-lead'), arc: at('.universe-hitarc'), tag: document.querySelector('.universe-lock-tag')?.textContent ?? '', q: document.querySelector('.universe-lead')?.style.getPropertyValue('--q') ?? '', lamps: document.querySelector('.fc-lamps')?.hasAttribute('data-on') ? lamps : null, word: document.querySelector('.fc-lamps-word')?.textContent ?? '' };
  };
};

const report = { sizes: SIZES, levels: {} };
let failed = 0;
for (const level of LEVELS) {
  report.levels[level] = {};
  for (const size of SIZES) {
    const touch = size.endsWith('t');
    const [W, H] = size.replace('t', '').split('x').map(Number);
    const { browser, page, errors } = await openUniverse(`http://localhost:${PORT}`, { viewport: { width: W, height: H }, touch, quality: level, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
    const row = { pictures: [], errors };
    let n = 0;
    const shoot = async (what) => {
      const name = `sight-${level}-${size}-${String(++n).padStart(2, '0')}-${what}.png`;
      await page.screenshot({ path: join(OUT, name) });
      const said = await page.evaluate(() => window.__sight.said());
      row.pictures.push({ name, ...said });
      console.log(`${name}  reticle ${said.reticle?.join('+') || (said.reticle ? 'rest' : 'off')}  lock ${said.lock ? said.lock.join('+') || 'on' : 'none'}  lead ${said.lead ? `q ${said.q}` : 'off'}  ${said.tag}`);
    };
    const put = (...a) => page.evaluate((a) => window.__sight.put(...a), a);
    // the states, once from behind the ship and once from its seat
    const states = async (view) => {
      await put(60);
      await shoot(`${view}-picked-far`);
      await put(22, 6, 2);
      await shoot(`${view}-picked-off-the-nose`);
      await put(9);
      await shoot(`${view}-picked-near`);
      // the guns on it: the "now", a hit's ticks, a kill's if it dies
      await page.evaluate(async () => {
        const { d, frame, hold } = window.__sight;
        for (let i = 0; i < 5; i++) {
          hold();
          d.state.fireBtn = true;
          await frame();
        }
      });
      await shoot(`${view}-firing`);
      await page.evaluate(async () => {
        const { d, frame, hold } = window.__sight;
        const kills = d.state.kills ?? 0;
        for (let i = 0; i < 200 && (d.state.kills ?? 0) === kills; i++) {
          hold();
          await frame();
        }
        d.state.fireBtn = false;
        await frame(2);
      });
      await shoot(`${view}-kill`);
      await put(-20, 4);
      await shoot(`${view}-behind`);
    };
    try {
      await page.evaluate(setUp);
      await page.evaluate(async () => {
        const { d } = window.__sight;
        await window.__universe().pose('far-rim');
        d.state.auto = d.state.pending = null;
        // (still, and turned off the pose's own heading: it points at a named place, whose tag would sit under the marks)
        d.state.ship = { ...d.state.ship, speed: 0, heading: d.state.ship.heading + 0.7 };
        if (d.throttleSet) d.throttleSet.set = 0;
        d.hunters.clear();
        // (the pose holds the camera on its own eye: let go, so it comes round behind the ship as turned, or the marks
        // of anything near ahead sit off its left edge)
        d.state.held = null;
        await window.__sight.frame(60);
      });
      await states('chase');
      await page.keyboard.press('v');
      await page.waitForTimeout(800);
      await states('seat');
      await page.keyboard.press('v');
      await page.waitForTimeout(800);
      // a friend picked: a wingman squarely ahead, by hand
      const friend = await page.evaluate(async () => {
        const { d, frame } = window.__sight;
        d.hunters.clear();
        if (!d.wingmen) return false;
        const s = d.state.ship;
        d.wingmen.join('xwing', s, 2);
        await frame();
        const w = d.wingmen.ships.find((x) => x.alive);
        if (!w) return false;
        // (held there while the picture is taken: the wing's own rules stood still, as the TIE's are, or it flies its
        // own way between frames; `prev` too, as the wing draws between the two)
        const real = d.wingmen.update;
        d.wingmen.update = (dt, ...rest) => real.call(d.wingmen, 0, ...rest);
        window.__sight.unwing = () => (d.wingmen.update = real);
        const keep = () => {
          const at = { x: s.x - Math.sin(s.heading) * 14, y: s.y + 1, z: s.z - Math.cos(s.heading) * 14 };
          Object.assign(w.pos, at);
          Object.assign(w.prev, at);
          d.state.lock = { id: `f:w:${w.id}`, out: 0, manual: true };
          if (window.__sight.friend) requestAnimationFrame(keep);
        };
        window.__sight.friend = true;
        keep();
        await frame(12);
        return true;
      });
      if (friend) await shoot('chase-friend');
      await page.evaluate(() => {
        window.__sight.friend = false;
        window.__sight.unwing?.();
        window.__sight.d.wingmen?.clear(); // (or it shoots down the TIEs the pictures after want)
      });
      // the heavy line: its ring gathering, then locked
      await page.evaluate(() => {
        window.__sight.d.state.lock = null;
        window.__sight.d.arms().select(2);
      });
      await put(16, 0, 0, 1);
      await page.evaluate(async () => {
        const { d, frame, hold } = window.__sight;
        for (let i = 0; i < 160; i++) {
          hold();
          await frame();
          if (d.state.missile?.fill >= 0.4 || d.state.missile?.state === 'locked') break;
        }
      });
      await shoot('chase-missile-acquiring');
      await page.evaluate(async () => {
        const { d, frame, hold } = window.__sight;
        for (let i = 0; i < 400 && d.state.missile?.state !== 'locked'; i++) {
          hold();
          await frame();
        }
      });
      await shoot('chase-missile-locked');
      // the ship's systems hurt: a TIE rammed into the nose (the scene's own `ram`, from dead ahead) till a lamp is amber
      // or red. A hit reaches the system that faced it, here the guns, only with the shields under THROUGH (35:
      // lib/combat/flight/shipDamage.js), so they are put at 34 before each, under that and far from dying; waiting on
      // the TIEs' own fire took too long and they left
      await page.evaluate(async () => {
        const { d, frame } = window.__sight;
        d.arms().select(0);
        const h = d.hunters;
        h.clear();
        if (h.update.real) h.update = h.update.real;
        for (let k = 0; k < 8 && !document.querySelector('.fc-lamps [data-amber], .fc-lamps [data-red]'); k++) {
          d.state.shield = 34;
          d.ram(4);
          await frame(30);
        }
      });
      await shoot('chase-systems-hurt');
    } catch (e) {
      failed++;
      row.failed = String(e?.message ?? e).slice(0, 300);
      console.log(`FAIL ${level} ${size}: ${row.failed}`);
    }
    if (errors.length) console.log(`${level} ${size}: page errors: ${errors.slice(0, 3).join(' | ')}`);
    report.levels[level][size] = row;
    await browser.close();
  }
}
writeFileSync(join(OUT, 'flight-sight-shots.json'), JSON.stringify(report, null, 2));
process.exit(failed ? 1 : 0);
