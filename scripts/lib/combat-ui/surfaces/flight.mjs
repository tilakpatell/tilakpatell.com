/* global window, document */
// The flight surface: the universe map, an X-wing, from behind and from its seat (scripts/combat-ui-shots.mjs).
// Each state is reached through the hooks the flight checks use, and re-implements nothing:
//   the TIE held still and picked by hand: flight-sight-shots.mjs (hunters.pack, the hunters’ clock stopped, the
//     pick written into state.lock), its firing, kill, behind, friend and heavy-line states;
//   a missile on you and “shaken off”: incoming-check.mjs (a missile boat’s pack, the missile put ahead);
//   the systems hurt: flight-sight-shots.mjs (ram with the shields under THROUGH);
//   the powers: __universeDebug.charge() and power(slot); the law: law.crime(); the comms card: the map’s own
//     `lines` event, as the cast says a line (castSay in universe/scene.js); the hold: a cargo market (market());
//     your ship destroyed: hurt(); the first-flight hint: first.debug; a pad: a standard pad put in
//     navigator.getGamepads, as galaxy-pad-check.mjs does; touch: the size’s own (flight-open.mjs).
// A state whose driver does not bring it up is written as absent, with what was missing.
import { openUniverse } from '../../flight-open.mjs';

let browser = null;
export const close = async () => {
  await browser?.close();
  browser = null;
};

// in the page: the hands, as flight-sight-shots.mjs and incoming-check.mjs have them
const hands = () => {
  const d = window.__universeDebug;
  const frame = (n = 1) => window.__universe().frames(n);
  const ahead = (s, k, side = 0, up = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y + up, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side });
  const on = (sel) => {
    const el = document.querySelector(sel);
    return Boolean(el && el.hasAttribute('data-on'));
  };
  const S = (window.__fl = { d, frame, ahead, on, tie: null, where: [30, 0, 0] });
  S.hold = () => S.tie && Object.assign(S.tie.at, ahead(d.state.ship, ...S.where));
  S.still = () => {
    const h = d.hunters;
    if (h.update.stopped) return;
    const real = h.update;
    const still = (dt, ...rest) => real.call(h, 0, ...rest);
    still.stopped = true;
    still.real = real;
    h.update = still;
  };
  S.go = () => d.hunters.update.real && (d.hunters.update = d.hunters.update.real);
  S.call = async (kinds = ['tie']) => {
    const h = d.hunters;
    h.clear();
    S.go();
    h.pack('empire', d.state.ship, { size: 1, ace: false, kinds, more: 0 });
    for (let i = 0; i < 240 && !h.targets.length; i++) await frame();
    S.still();
    S.tie = h.targets[0] ?? null;
    return Boolean(S.tie);
  };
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
  // at rest at the far rim, turned off the pose’s own heading, nothing after you (flight-sight-shots.mjs)
  S.rest = async () => {
    await window.__universe().pose('far-rim');
    d.state.auto = d.state.pending = null;
    d.state.ship = { ...d.state.ship, speed: 0, heading: d.state.ship.heading + 0.7 };
    if (d.throttleSet) d.throttleSet.set = 0;
    d.hunters.clear();
    S.go();
    d.state.lock = null;
    d.state.held = null;
    d.state.shield = 100;
    await frame(60);
  };
  // a TIE held `deg` off the nose (ahead()’s side, so + is one side and - the other), 16 out, its own clock
  // running so it aims and fires as it would; ready() before the page’s clock is held (it steps frames)
  S.ready = async (deg) => {
    await S.rest();
    if (!(await S.call())) return false;
    S.go();
    const a = (deg * Math.PI) / 180;
    S.where = [Math.cos(a) * 16, Math.sin(a) * 16, 0];
    S.bearing = deg;
    d.state.lock = null;
    return true;
  };
  // under the held clock (page.mjs’s step): frame by frame, the TIE kept at its bearing and the shields at `shield`,
  // until its bolt lands (the map’s hitAt moves: hunters’ `laser` event, hurt(damage, null, false, from)). → frames
  S.bolt = async (shield, most = 900) => {
    const was = d.state.hitAt;
    for (let i = 1; i <= most; i++) {
      S.hold();
      d.state.shield = shield;
      await window.__cu.step(1000 / 60);
      if (d.state.hitAt !== was) return { frames: i, shield: +d.state.shield.toFixed(1), crash: Boolean(window.__universe().crash) };
    }
    return null;
  };
  // what the page says, as flight-sight-shots.mjs reads it, and the fight’s numbers
  S.said = () => {
    const at = (c) => {
      const el = document.querySelector(c);
      return el?.hasAttribute('data-on') ? [...el.attributes].filter((a) => a.name.startsWith('data-') && a.name !== 'data-on').map((a) => a.name.slice(5)) : null;
    };
    const u = window.__universe();
    const lamps = [...document.querySelectorAll('.fc-lamp')].map((l) => (l.hasAttribute('data-red') ? 'red' : l.hasAttribute('data-amber') ? 'amber' : 'sound'));
    return {
      view: u.view,
      lock: u.lock,
      shield: Math.round(d.state.shield),
      hunters: d.hunters.targets.length,
      reticle: at('.universe-reticle'),
      pick: at('.universe-lock'),
      lead: at('.universe-lead'),
      arc: at('.universe-hitarc'),
      warn: at('.universe-warn'),
      incoming: at('.universe-incoming'),
      tag: document.querySelector('.universe-lock-tag')?.textContent ?? '',
      lamps: document.querySelector('.fc-lamps')?.hasAttribute('data-on') ? lamps : null,
      hit: d.state.hitAt == null ? null : { ago: +(d.state.clock - d.state.hitAt).toFixed(3), bearing: S.bearing ?? null, crash: Boolean(window.__universe().crash) },
      comms: [...document.querySelectorAll('.universe-comms .universe-said')].map((e) => e.textContent).filter(Boolean),
      clock: +d.state.clock.toFixed(3),
      cluster: (() => {
        const c = document.querySelector('.hud-cluster');
        return c ? [...c.attributes].filter((a) => a.name.startsWith('data-')).map((a) => a.name.slice(5)) : null;
      })(),
    };
  };
};
const said = () => window.__fl.said();

export async function run(ctx) {
  const { view, quality } = ctx;
  const opened = await openUniverse(ctx.url, { viewport: { width: view.width, height: view.height }, touch: view.touch, quality, store: { 'tp-universe-ship': '"xwing"', 'tp-universe-online': '"off"', 'tp-tour': '"skipped"' } });
  browser = opened.browser;
  const page = opened.page;
  await ctx.use(page, opened.errors);
  await page.evaluate(hands);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (state) => ctx.shot(state, said);
  // a state shot if its check holds, else written absent with why
  const shotIf = async (state, ok, why) => (ok ? shot(state) : ctx.absent(state, why));

  // the first-flight hint comes before anything else is done (arrival/firstMinute.js)
  const hint = await ev(async () => {
    await window.__fl.frame(30);
    const el = [...document.querySelectorAll('.universe-hint, .universe-first, [data-first]')].find((e) => e.getBoundingClientRect().width > 0);
    return el ? el.className : null;
  });
  await shotIf('first-flight-hint', hint, 'the opener saves the intro and the tour as seen (tp-intro, tp-tour), and no first-flight hint was on the page');

  // A hit on you from a bearing, shields up and shields gone, and a crew’s line said into the comms card: each a
  // strip, the page’s clock held and stepped by milliseconds (page.mjs’s step) to 0, 50, 100, 150, 250 and 400 ms
  // after the cause, so the lane’s strips have their before. The bolt is a real one, a held TIE’s; the line is the
  // crew’s own, said as a pack comes for you (commsBarks.js, `hunted`).
  const STRIP = [0, 50, 100, 150, 250, 400];
  if (ctx.want('hit-') || ctx.want('comms-')) {
    for (const [name, shield, deg] of [
      ['hit-up', 100, 60],
      // (gone: a bolt takes about 13 of them, so from 15 they are all but gone and the ship lives; from 2 it dies,
      // which is `destroyed`, not this)
      ['hit-gone', 15, -60],
    ]) {
      if (!ctx.want(name)) {
        ctx.skip(STRIP.length);
        continue;
      }
      if (!(await ev((deg) => window.__fl.ready(deg), deg))) {
        ctx.absent(`${name}-t000`, 'no TIE came to be held at the bearing');
        continue;
      }
      let landed = null;
      // (the cause, under the held clock: frames until the bolt lands; the strip’s 0 is that frame)
      const at = await ctx.strip(name, async () => {
        landed = await ev((shield) => window.__fl.bolt(shield), shield);
        if (!landed) throw new Error('no bolt');
      }, STRIP, said).catch((e) => (String(e?.message) === 'no bolt' ? null : Promise.reject(e)));
      if (!landed) ctx.absent(`${name}-t000`, `a TIE held ${deg}° off the nose, its clock running, landed no bolt in 900 frames`);
      else if (landed.crash) console.log(`DEFECT ${name}: the bolt destroyed the ship (shields ${shield} before it): the strip is of a death, not of ${name}`);
      else console.log(`${name}: the bolt landed after ${landed.frames} frames, shields ${landed.shield}${landed.crash ? ', crashed' : ''}; pictures at ${at.join(', ')} ms`);
      // (back to flying before the next state: a crashed ship cannot be posed)
      await ev(async () => {
        window.__fl.d.hunters.clear();
        window.__fl.d.state.shield = 100;
        for (let i = 0; i < 900 && !(window.__universe().ship && !window.__universe().crash); i++) await window.__fl.frame();
      });
    }
    if (ctx.want('comms-')) {
      await ev(() => window.__fl.rest());
      // (the cause: a pack called after you, and the clock stepped until the crew’s line is in the card; the comms
      // card’s own timers run on the wall’s time, which stepping waits on, a frame at a time)
      let line = null;
      const at = await ctx
        .strip('comms-crew-line', async () => {
          line = await ev(async () => {
            const { d } = window.__fl;
            d.hunters.pack('empire', d.state.ship, { size: 2, ace: false, kinds: ['tie', 'tie'], more: 0 });
            for (let i = 0; i < 1200; i++) {
              d.state.shield = 100;
              await window.__cu.step(1000 / 60);
              const said = [...document.querySelectorAll('.universe-comms .universe-said')].map((e) => e.textContent).filter(Boolean);
              if (said.length) return { frames: i + 1, said };
            }
            return null;
          });
          if (!line) throw new Error('no line');
        }, STRIP, said)
        .catch((e) => (String(e?.message) === 'no line' ? null : Promise.reject(e)));
      if (!line) ctx.absent('comms-crew-line-t000', 'a pack called after you, 1200 frames stepped, and no line came into the comms card');
      else console.log(`comms-crew-line: “${line.said.join(' / ')}” after ${line.frames} frames; pictures at ${at.join(', ')} ms`);
      await ev(() => window.__fl.d.hunters.clear());
    }
  } else ctx.skip(STRIP.length * 3);
  // (nothing after this asked for, under --only: the drivers below take most of a run, so stop here)
  if (!['chase-', 'seat-', 'missile-', 'shields-', 'systems-', 'power-', 'wanted', 'hold-', 'jump-', 'destroyed', 'coming-', 'pad-'].some((p) => ctx.want(p))) return;

  await ev(() => window.__fl.rest());
  // the pictures the chase block took on 2026-12-17’s run (eight: its weak spot was absent, and an absent state takes
  // no number), skipped under --only so the seat’s pictures keep the numbers that run gave them
  const BLOCK = 8;
  for (const seat of ['chase', 'seat']) {
    if (!ctx.want(`${seat}-`)) {
      ctx.skip(BLOCK);
      continue;
    }
    if (seat === 'seat') {
      // posed first (a pose puts the eye back behind the ship), then V, and frames stepped until the map itself says
      // the view is the seat’s: wall time alone does not bring it under a page this slow
      await ev(() => window.__fl.rest());
      await page.keyboard.press('v');
      const view = await ev(async () => {
        for (let i = 0; i < 240 && window.__universe().view === 'chase'; i++) await window.__fl.frame();
        await window.__fl.frame(20);
        return window.__universe().view;
      });
      if (view === 'chase') {
        for (const s of ['rest-quiet', 'pack-arriving', 'pick-far', 'pick-near', 'now', 'hit', 'weak-spot', 'kill', 'pick-behind']) ctx.absent(`seat-${s}`, 'V and 240 frames stepped left the view at chase');
        continue;
      }
    }
    await shot(`${seat}-rest-quiet`);
    // a pack arriving: four TIEs called after you, a moment for the fight’s HUD to come out
    await ev(async () => {
      const { d, frame } = window.__fl;
      d.hunters.pack('empire', d.state.ship, { size: 4, ace: false, kinds: ['tie', 'interceptor', 'tie', 'interceptor'], more: 0 });
      for (let i = 0; i < 240 && !d.hunters.targets.length; i++) await frame();
      d.state.shield = 100;
      await frame(20);
    });
    await shot(`${seat}-pack-arriving`);
    // the pick far and near, the “now” (the guns on it), a hit, a weak spot, a kill, and behind (the chevron)
    const put = (a) => ev((a) => window.__fl.put(...a), a);
    await shotIf(`${seat}-pick-far`, await put([60]), 'no TIE came to be picked');
    await shotIf(`${seat}-pick-near`, await put([9]), 'no TIE came to be picked');
    const now = await ev(async () => {
      const { frame, hold, on } = window.__fl;
      for (let i = 0; i < 30; i++) {
        hold();
        await frame();
        if (document.querySelector('.universe-reticle[data-hot]') && on('.universe-reticle')) return true;
      }
      return false;
    });
    await shotIf(`${seat}-now`, now, 'the reticle never went hot with the pick on the nose');
    // firing, waiting on each mark in turn: a hit’s ticks, a weak spot’s, a kill’s
    for (const [mark, attr] of [
      ['hit', 'data-hit'],
      ['weak-spot', 'data-crit'],
      ['kill', 'data-kill'],
    ]) {
      if (mark !== 'hit') await put([9]);
      const got = await ev(async (attr) => {
        const { d, frame, hold } = window.__fl;
        for (let i = 0; i < 400; i++) {
          hold();
          d.state.fireBtn = true;
          d.state.shield = 100;
          await frame();
          if (document.querySelector(`.universe-reticle[${attr}]`)) {
            d.state.fireBtn = false;
            return true;
          }
        }
        d.state.fireBtn = false;
        return false;
      }, attr);
      await shotIf(`${seat}-${mark}`, got, `firing on a TIE held on the nose for 400 frames never put ${attr} on the reticle`);
    }
    await shotIf(`${seat}-pick-behind`, await put([-20, 4]), 'no TIE came to be picked');
  }
  if (ctx.want('seat-')) {
    await page.keyboard.press('v');
    await ev(async () => {
      for (let i = 0; i < 240 && window.__universe().view !== 'chase'; i++) await window.__fl.frame();
    });
  }

  // a friend picked: a wingman squarely ahead, held (flight-sight-shots.mjs)
  const friend = await ev(async () => {
    const { d, frame } = window.__fl;
    d.hunters.clear();
    if (!d.wingmen) return false;
    const s = d.state.ship;
    d.wingmen.join('xwing', s, 2);
    await frame();
    const w = d.wingmen.ships.find((x) => x.alive);
    if (!w) return false;
    const real = d.wingmen.update;
    d.wingmen.update = (dt, ...rest) => real.call(d.wingmen, 0, ...rest);
    window.__fl.unwing = () => (d.wingmen.update = real);
    const at = { x: s.x - Math.sin(s.heading) * 14, y: s.y + 1, z: s.z - Math.cos(s.heading) * 14 };
    for (let i = 0; i < 12; i++) {
      Object.assign(w.pos, at);
      Object.assign(w.prev, at);
      d.state.lock = { id: `f:w:${w.id}`, out: 0, manual: true };
      await frame();
    }
    return Boolean(document.querySelector('.universe-lock[data-friend]'));
  });
  await shotIf('chase-friend-picked', friend, 'no wingman joined, or the pick did not read as a friend');
  await ev(() => {
    window.__fl.unwing?.();
    window.__fl.d.wingmen?.clear();
    window.__fl.d.state.lock = null;
  });

  // the heavy line acquiring and locked
  await ev(() => window.__fl.d.arms().select(2));
  await ev((a) => window.__fl.put(...a), [16, 0, 0, 1]);
  const acq = await ev(async () => {
    const { d, frame, hold } = window.__fl;
    for (let i = 0; i < 160; i++) {
      hold();
      await frame();
      if (d.state.missile?.state === 'acquiring' && d.state.missile.fill >= 0.4) return true;
    }
    return d.state.missile?.state === 'acquiring';
  });
  await shotIf('chase-heavy-acquiring', acq, 'the heavy line never began to acquire');
  const locked = await ev(async () => {
    const { d, frame, hold } = window.__fl;
    for (let i = 0; i < 400 && d.state.missile?.state !== 'locked'; i++) {
      hold();
      await frame();
    }
    return d.state.missile?.state === 'locked';
  });
  await shotIf('chase-heavy-locked', locked, 'the heavy line never locked');
  await ev(() => window.__fl.d.arms().select(0));

  // a missile on you, its warning; then shaken off (incoming-check.mjs)
  const missile = await ev(async () => {
    const { d, frame, ahead } = window.__fl;
    await window.__fl.rest();
    d.hunters.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['missileboat'], more: 0 });
    let m = null;
    for (let i = 0; i < 900 && !m; i++) {
      d.state.shield = 100;
      await frame();
      m = d.hunters.incoming[0] ?? null;
    }
    if (!m) return false;
    window.__fl.still();
    const s = d.state.ship;
    Object.assign(m, ahead(s, 9, -2.5, 0.6));
    const sp = Math.hypot(m.vx, m.vy, m.vz) || 1;
    const to = [s.x - m.x, s.y - m.y, s.z - m.z];
    const l = Math.hypot(...to) || 1;
    [m.vx, m.vy, m.vz] = to.map((k) => (k / l) * sp);
    window.__fl.m = m;
    await frame(4);
    return Boolean(document.querySelector('.universe-warn[data-on]'));
  });
  await shotIf('missile-warning', missile, 'no missile came from a missile boat’s pack in 900 frames');
  const shaken = missile
    ? await ev(async () => {
        const { d, frame, m } = window.__fl;
        const s = d.state.ship;
        const sp = Math.hypot(m.vx, m.vy, m.vz) || 1;
        const away = [m.x - s.x, m.y - s.y, m.z - s.z];
        const l = Math.hypot(...away) || 1;
        [m.vx, m.vy, m.vz] = away.map((k) => (k / l) * sp);
        window.__fl.go();
        for (let n = 0; n < 240 && m.on && m.seek; n++) {
          d.state.shield = 100;
          await frame();
        }
        for (let i = 0; i < 6; i++) {
          await frame();
          if (document.querySelector('.universe-warn[data-shaken]')) return true;
        }
        return false;
      })
    : false;
  await shotIf('missile-shaken-off', shaken, missile ? 'the missile never lost you' : 'no missile came');

  // the shields at 60, 30 and 15 per cent
  for (const pct of [60, 30, 15]) {
    await ev(async (pct) => {
      const { d, frame } = window.__fl;
      d.hunters.clear();
      d.state.shield = pct;
      await frame(8);
    }, pct);
    await shot(`shields-${pct}`);
  }

  // the four systems hurt (the lamps): rammed with the shields under THROUGH (flight-sight-shots.mjs)
  const lamps = await ev(async () => {
    const { d, frame } = window.__fl;
    const h = d.hunters;
    h.clear();
    window.__fl.go();
    for (let k = 0; k < 12 && document.querySelectorAll('.fc-lamps [data-amber], .fc-lamps [data-red]').length < 2; k++) {
      d.state.shield = 34;
      d.ram(4);
      await frame(30);
    }
    return document.querySelectorAll('.fc-lamps [data-amber], .fc-lamps [data-red]').length;
  });
  await shotIf('systems-hurt', lamps > 0, 'rams under the shields’ THROUGH hurt no system');

  // a power: ready, on, cooling, refused (the crews’ powers on G and X: universe/powers.js)
  const tile = () =>
    ev(() => {
      const t = document.querySelector('.hud-power, .universe-power, [data-power]');
      return t ? [...t.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `${a.name.slice(5)}=${a.value}`).join(' ') : null;
    });
  await ev(async () => {
    const { d, frame } = window.__fl;
    await window.__fl.rest();
    d.state.shield = 100;
    d.charge?.();
    await frame(10);
  });
  const ready = await tile();
  await shotIf('power-ready', ready, 'no power tile is on the page for an X-wing’s crew');
  if (ready) {
    await ev(async () => {
      const { d, frame } = window.__fl;
      d.power(0);
      await frame(6);
    });
    await shot('power-on');
    await ev(async () => {
      const { frame } = window.__fl;
      await frame(240);
    });
    await shot('power-cooling');
    await ev(async () => {
      const { d, frame } = window.__fl;
      d.power(0);
      await frame(3);
    });
    await shot('power-refused');
  }

  // the law’s strip (wanted)
  const wanted = await ev(async () => {
    const { d, frame } = window.__fl;
    if (!d.law) return false;
    d.law.crime('busted', d.state.ship, { seen: true });
    await frame(20);
    const w = document.querySelector('.universe-wanted');
    return Boolean(w && w.getBoundingClientRect().width > 0 && !w.hidden);
  });
  await shotIf('wanted', wanted, 'a seen crime put no wanted strip on the page');
  await ev(async () => {
    window.__fl.d.wanted?.clear?.();
    await window.__fl.frame(10);
  });

  // the hold’s panel
  const hold = await ev(async () => {
    const { frame } = window.__fl;
    await frame(10);
    const c = document.querySelector('.universe-cargo');
    return Boolean(c && !c.hidden && c.getBoundingClientRect().width > 0);
  });
  await shotIf('hold-panel', hold, 'the hold’s panel shows only with a cargo market (props.market) and a crew, which the universe map’s dev page opens without');

  // the jump’s mark lit: the nose on a star (aim.js)
  const jump = await ev(async () => {
    const { frame } = window.__fl;
    for (let i = 0; i < 60; i++) {
      await frame();
      const j = document.querySelector('.universe-jump');
      if (j && j.getBoundingClientRect().width > 0) return true;
    }
    return false;
  });
  await shotIf('jump-mark-lit', jump, 'the nose at the far rim pose is on no star, and no jump mark came up');

  // your ship destroyed, and coming back
  const dead = await ev(async () => {
    const { d, frame } = window.__fl;
    d.state.shield = 0;
    d.hurt(999);
    for (let i = 0; i < 60; i++) {
      await frame();
      if (window.__universe().crash) return true;
    }
    return Boolean(window.__universe().crash);
  });
  await shotIf('destroyed', dead, 'hurt(999) at no shields did not crash the ship');
  if (dead) {
    const back = await ev(async () => {
      const { frame } = window.__fl;
      for (let i = 0; i < 900; i++) {
        await frame();
        if (!window.__universe().crash && window.__universe().ship) return true;
      }
      return false;
    });
    await shotIf('coming-back', back, 'the ship had not come back after 900 frames');
  }

  // a controller in use: a standard pad put in navigator.getGamepads (galaxy-pad-check.mjs), a press, the pad’s caps
  const pad = await ev(async () => {
    const { frame } = window.__fl;
    await window.__fl.rest();
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'Standard pad (combat-ui-shots)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    navigator.getGamepads = () => [pad, null, null, null];
    window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: pad }));
    pad.axes[1] = -0.8;
    pad.timestamp++;
    await frame(20);
    pad.axes[1] = 0;
    pad.timestamp++;
    await frame(10);
    return document.documentElement.dataset.pad ?? document.querySelector('[data-pad]')?.dataset.pad ?? 'no mark';
  });
  await shot('pad-in-use');
  await ev(async (seen) => {
    window.__fl.padSeen = seen;
  }, pad);
}
