/* global window, document, requestAnimationFrame, getComputedStyle */
// What a shot does, checked in a browser, against a dev server already up
// (the scenes' DEV hooks; scripts/lib/flight-probes.mjs puts things where
// they're wanted):
//
//   node scripts/flight-probe.mjs <scenario> [--line 0|1|2] [--expect clear] [--shot dir] [--url http://127.0.0.1:5188]
//
//   order         one shot of a line (--line: 0 the blaster, 1 the secondary,
//                 2 the ordnance) through a hunter, the Citadel and a rock in
//                 a line: the hunter takes it; without it, the Citadel, not
//                 the rock; out past the Citadel, the rock
//   crash         a torpedo and a bolt, then into the sun: what's in flight
//                 then and three frames on (--expect clear: nothing left)
//   galaxy-bolt   the galaxy: a bolt at a TIE dead ahead takes it
//   unique-pilots the galaxy: the Blue sky cluster at a TIE, never asking the
//                 other pilots
//   galaxy-capital the galaxy: a bolt at a Star Destroyer's shield part takes it
//   reach         seismic charges picked: the lead pip on at 6 out, off at 12
//   tap           a tap on a character in front of a planet locks on to it, by hand
//   threats       a character on you, 20 behind: the guns take it, its arrow at the edge
//   wing-radar    a wing called up on the universe map: the radar draws them, as allies
//   lead          a TIE flying in the fight, locked: frame after frame the lead pip lies on its way from
//                 where it is drawn (its place after the frame's fight), not where it was a frame before
//   galaxy-lead   the same in the galaxy
//   sides         a wing called up, one of it squarely ahead, and a TIE wider of the nose: the guns pick the TIE,
//                 never the wingman; the card says Foe and On you; the wingman locked by hand (a tap's lock) is
//                 bracketed round, Friend, no lead pip; a pack after someone else, locked, a dashed square, Neutral
//   galaxy-sides  the same in the galaxy
//   missile       the heavy line in hand, a still TIE held on the nose: the missile lock's ring fills and locks; a
//                 torpedo fired then homes on it and takes it; a second swung off the nose, the lock breaks, and a
//                 round fired flies straight (lane 2, slice 5)
//   galaxy-missile the same in the galaxy
//   arc           a TIE held on the ship's left, facing it and free to fire: once its bolt lands, the arc round the
//                 reticle is on the left, by its angle and by the red of it in the picture (lane 2, slice 7)
//   galaxy-arc    the same in the galaxy
//   switch        the blaster fired, then the heavy line picked and fired: its round leaves on the next frame, the
//                 blaster's wait not its (a clock per line, lane 2, slice 8)
//   galaxy-switch the same in the galaxy
//   tablet-arc    the same on a tablet (1024 × 768, touch, its controls showing): and the arc lies over none of them
//                 nor the HUD's panels
//   banked-arc    the ship held rolled 90° to its right, the TIE straight over it on the map: that's the ship's left,
//                 so the arc is on the left too (the ship's whole orientation, lane 2, slice 10; by its heading
//                 alone it was ahead)
//
// Each finding is a line, `ok   …` or `FAIL …`; the exit code is how many
// FAILs. A Chromium: CHROMIUM (CHROME for the galaxy's), else the
// container's.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { LOCK_SPOT, lockSpot } from './lib/flight-probes.mjs';
import sharp from 'sharp';
import { openGalaxy, openUniverse } from './lib/flight-open.mjs';

const argv = process.argv.slice(2);
const scenario = argv[0];
const flag = (k, d = null) => {
  const i = argv.indexOf(`--${k}`);
  return i < 0 ? d : (argv[i + 1] ?? true);
};
const url = String(flag('url', 'http://127.0.0.1:5188')).replace(/\/$/, '');
const line = Number(flag('line', 0));
const shotDir = flag('shot') ? resolve(flag('shot')) : null;
const SCENARIOS = ['order', 'crash', 'galaxy-bolt', 'unique-pilots', 'galaxy-capital', 'reach', 'tap', 'threats', 'wing-radar', 'lead', 'galaxy-lead', 'sides', 'galaxy-sides', 'missile', 'galaxy-missile', 'arc', 'galaxy-arc', 'tablet-arc', 'banked-arc', 'switch', 'galaxy-switch'];
if (!SCENARIOS.includes(scenario)) throw new Error(`usage: flight-probe.mjs <${SCENARIOS.join('|')}> [--line 0|1|2] [--expect clear] [--shot dir] [--url …]`);

let failed = 0;
const say = (ok, what) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
if (shotDir) await mkdir(shotDir, { recursive: true });
const shoot = async (page, name) => shotDir && page.screenshot({ path: join(shotDir, `${name}.png`) });

// the trigger held (state.fireBtn) a frame at a time until `done` (a page
// function) says so, 20 frames at most; then let go and three more
const fireUntil = (page, done) =>
  page.evaluate(async (src) => {
    const d = window.__universeDebug;
    const u = window.__universe();
    const enough = new Function(`return (${src})()`);
    for (let i = 0; i < 20 && !enough(); i++) {
      d.state.fireBtn = true;
      await u.frames(1);
    }
    d.state.fireBtn = false;
    await u.frames(3);
    return [...window.__takers];
  }, done.toString());

async function order(page) {
  const kills = () => page.evaluate(() => window.__universeDebug.state.kills ?? null);
  const stage = async (opts, want, not) => {
    await page.evaluate((o) => window.__fp.stack(o), { ...opts, line });
    await page.evaluate(() => window.__fp.recordTakers());
    const k0 = await kills();
    const takers = await fireUntil(page, () => window.__takers.length > 0);
    const k1 = await kills();
    const dk = k0 === null || k1 === null ? 0 : k1 - k0;
    say(takers[0] === want && !takers.includes(not ?? '-'), `line ${line}: ${want} first${not ? `, no ${not}` : ''} (${takers.join(', ') || 'none'}; kills +${dk})`);
    return { k0, dk };
  };
  const first = await stage({}, 'hunter');
  await stage({ hunter: false }, 'citadel', 'rock');
  await stage({ from: 300, hunter: false }, 'rock');
  if (line === 2) {
    if (first.k0 === null) say(true, 'no state.kills yet');
    else say(first.dk === 1, `one torpedo kill counts once (+${first.dk})`);
  }
}

async function crash(page) {
  const r = await page.evaluate(async () => {
    const d = window.__universeDebug;
    const u = window.__universe();
    const pull = async (n) => {
      d.arms().select(n);
      await new Promise((ok) => setTimeout(ok, 800));
      d.state.fireBtn = true;
      await u.frames(2);
      d.state.fireBtn = false;
    };
    await pull(2);
    await pull(0);
    window.__fp.intoTheSun();
    let before = window.__fp.inFlight();
    const t = performance.now();
    while (!window.__universe().crash && performance.now() - t < 20000) {
      before = window.__fp.inFlight();
      await u.frames(1);
    }
    const at = window.__fp.inFlight();
    await u.frames(3);
    return { crashed: Boolean(window.__universe().crash), before, at, later: window.__fp.inFlight() };
  });
  say(r.crashed, 'the ship went into the sun');
  say(r.before.rounds + r.before.bolts > 0, `in flight just before: rounds ${r.before.rounds}, bolts ${r.before.bolts}`);
  console.log(`     at the crash: rounds ${r.at.rounds}, bolts ${r.at.bolts}; three frames on: rounds ${r.later.rounds}, bolts ${r.later.bolts}`);
  if (flag('expect') === 'clear') say(r.later.rounds === 0 && r.later.bolts === 0, `nothing left once the crash began (rounds ${r.later.rounds}, bolts ${r.later.bolts})`);
}

// a TIE 6 ahead in the galaxy, still, its id
const galaxyTarget = (page) =>
  page.evaluate(() => {
    const d = window.__galaxyDebug;
    d.pin({});
    d.ram(6);
    const b = d.hunters.bodies.at(-1);
    Object.assign(b.vel, { x: 0, y: 0, z: 0 });
    window.__fp.freeze('__galaxyDebug');
    window.__fp.recordTakers('__galaxyDebug');
    return b.id;
  });

async function galaxyBolt(page) {
  await galaxyTarget(page);
  await page.evaluate(() => window.__galaxyDebug.arms().select(0));
  let takers = [];
  // (held 6 s at most: a page drawn in software under load is slow to fire)
  for (let i = 0; i < 60 && !takers.length; i++) {
    takers = await page.evaluate(() => ((window.__galaxyDebug.state.fireBtn = true), [...window.__takers]));
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => (window.__galaxyDebug.state.fireBtn = false));
  say(takers[0] === 'hunter', `the galaxy's bolt: the hunter takes it (${takers.join(', ') || 'none'})`);
}

async function uniquePilots(page) {
  const id = await galaxyTarget(page);
  const fitted = await page.evaluate(() => window.__fp.fitUnique('__galaxyDebug', 'crystal'));
  await page.evaluate((i) => (window.__galaxyDebug.state.lock = { id: i, out: 0, manual: true }), id);
  // (held till the hunters are asked, 6 s at most: in software the lock takes a moment to come)
  for (let i = 0; i < 60 && !(await page.evaluate(() => ((window.__galaxyDebug.state.fireBtn = true), window.__asked.hunter > 0))); i++) await page.waitForTimeout(100);
  await page.evaluate(() => (window.__galaxyDebug.state.fireBtn = false));
  await page.waitForTimeout(3000);
  const asked = await page.evaluate(() => ({ ...window.__asked }));
  say(asked.hunter >= 1, `the Blue sky cluster asked the hunters (${asked.hunter}; fitted ${fitted})`);
  say(asked.pilot === 0, `and never the other pilots (${asked.pilot})`);
}

// a Star Destroyer brought in and the hunters held still, the ship pinned
// 20 out on +x of its first shield part, nose on; line 0 held 3 s: what of
// it the bolts hit (again from −x while no part has been hit in 20 s). (The
// page draws about a frame a second in software with the destroyer here,
// and a bolt takes some frames to fly 20 out.)
async function galaxyCapital(page) {
  const ready = await page.evaluate(() => {
    const d = window.__galaxyDebug;
    if (!d.pieces) return 'no set pieces';
    d.pin({});
    window.__fp.freeze('__galaxyDebug');
    return d.pieces.destroyer(d.state.ship, 'destroyer') ? 'ready' : 'no destroyer';
  });
  if (ready !== 'ready') return say(false, `the galaxy's capital ship (${ready})`);
  await page.waitForFunction(() => window.__galaxyDebug.pieces.destroyerHere && window.__galaxyDebug.pieces.targets.length > 0, null, { timeout: 60000 });
  await page.evaluate(() => {
    const d = window.__galaxyDebug;
    const p = d.pieces;
    window.__capHits = [];
    d.arms().select(0);
    if (p.hit.recorded) return;
    const real = p.hit;
    const f = (...a) => {
      const r = real.apply(p, a);
      if (r) window.__capHits.push(r.type);
      return r;
    };
    f.recorded = true;
    p.hit = f;
  });
  let types = [];
  for (const side of [1, -1]) {
    await page.evaluate((k) => {
      const d = window.__galaxyDebug;
      const at = d.pieces.targets[0].at;
      d.pin({ x: at.x + k * 20, y: at.y, z: at.z, heading: (k * Math.PI) / 2, pitch: 0 });
      d.state.fireBtn = true;
    }, side);
    await page.waitForTimeout(3000);
    await page.evaluate(() => (window.__galaxyDebug.state.fireBtn = false));
    for (let i = 0; i < 40 && !types.includes('part'); i++) {
      await page.waitForTimeout(500);
      types = await page.evaluate(() => [...window.__capHits]);
    }
    if (types.includes('part')) break;
  }
  await shoot(page, 'galaxy-capital');
  say(types.includes('part'), `the galaxy's bolt at the capital ship: a shield part takes it (${types.join(', ') || 'nothing hit'})`);
}

async function reach(page) {
  const fitted = await page.evaluate(async () => {
    await window.__universe().pose('rickmorty');
    return window.__fp.fitUnique('__universeDebug', 'seismic');
  });
  say(fitted === 'seismic', `seismic charges picked (${fitted})`);
  for (const [ahead, on] of [[6, true], [12, false]]) {
    const ship = await page.evaluate(() => {
      window.__universeDebug.hunters.clear();
      return window.__universeDebug.state.ship;
    });
    await page.evaluate((at) => window.__fp.forceLock(at), lockSpot(ship, { ...LOCK_SPOT, ahead }));
    await page.evaluate(() => window.__universe().frames(3));
    const lit = await page.evaluate(() => Boolean(document.querySelector('.universe-lead[data-on]')));
    await shoot(page, `reach-${ahead}`);
    say(lit === on, `seismic's lead pip ${on ? 'on' : 'off'} at ${ahead} out (${lit ? 'on' : 'off'})`);
  }
}

// A TIE in the fight, locked by hand, frame after frame: the pip is the lead from where the TIE will be once
// the frame's fight has stepped it (sight.js's ahead), so it lies on the TIE's way from the place the bracket
// draws it at (at + vel × the lead's t). Taken from where it was a frame before, as it was, it missed that by
// about the TIE's move in a frame. Each frame's miss against that move, measured.
async function lead(page, galaxy = false) {
  const got = await page.evaluate(async (galaxy) => {
    const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
    // (a frame of the scene's: the universe map's own hook; the galaxy's, the next animation frame and then a task, so its
    // frame has run)
    const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
    if (galaxy) d.pin({});
    else await window.__universe().pose('rickmorty');
    d.hunters.clear();
    const s = d.state.ship;
    d.hunters.pack('empire', s, { size: 1, ace: false, kinds: ['tie'], more: 0 });
    for (let i = 0; i < 30; i++) await frame(); // (into the fight)
    const rows = [];
    let was = null;
    for (let i = 0; i < 60; i++) {
      const t = d.hunters.targets[0];
      if (!t) break;
      d.state.lock = { id: t.id, out: 0, manual: true };
      await frame();
      const g = d.state.lockTarget;
      const l = d.state.lead;
      if (!g || !l) continue;
      const at = { x: g.at.x, y: g.at.y, z: g.at.z };
      const on = { x: at.x + g.vel.x * l.t, y: at.y + g.vel.y * l.t, z: at.z + g.vel.z * l.t };
      const miss = Math.hypot(l.x - on.x, l.y - on.y, l.z - on.z);
      const move = was ? Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z) : null;
      if (move) rows.push({ miss, move });
      was = at;
    }
    return rows;
  }, galaxy);
  const n = got.length;
  const mean = (k) => got.reduce((s, r) => s + r[k], 0) / Math.max(1, n);
  const [miss, move] = [mean('miss'), mean('move')];
  const map = galaxy ? 'the galaxy: ' : '';
  say(n >= 20, `${map}a TIE in the fight, locked, ${n} frames read`);
  say(move > 0 && miss < move * 0.5, `${map}the pip on its way from where it's drawn: off by ${miss.toFixed(4)} a frame on average, against its ${move.toFixed(4)} move a frame (the frame behind it was)`);
  await shoot(page, galaxy ? 'galaxy-lead' : 'lead');
}

// A friend, a foe and a neutral (lane 2, slice 3): what the guns pick, the bracket's shape and the card's word for each
async function sides(page, galaxy = false) {
  const map = galaxy ? 'the galaxy: ' : '';
  const name = galaxy ? 'galaxy-sides' : 'sides';
  // (in the page: a frame, and what the HUD says of the lock now)
  const setUp = (galaxy) => {
    const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
    window.__sides = {
      d,
      frame: galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1),
      read: () => {
        const lock = document.querySelector('.universe-lock');
        return {
          id: d.state.lock?.id ?? null,
          friend: Boolean(lock?.hasAttribute('data-friend')),
          neutral: Boolean(lock?.hasAttribute('data-neutral')),
          side: document.querySelector('.fc-target-side')?.textContent ?? '',
          onYou: Boolean(document.querySelector('.fc-target')?.hasAttribute('data-on-you')),
          lead: Boolean(document.querySelector('.universe-lead[data-on]')),
        };
      },
      ahead: (s, k, side = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side }),
    };
  };
  await page.evaluate(setUp, galaxy);
  // a wing, one of it squarely ahead; a TIE after you, wider of the nose: the guns' pick
  const picked = await page.evaluate(async (galaxy) => {
    const { d, frame, ahead } = window.__sides;
    if (galaxy) d.pin({});
    else await window.__universe().pose('far-rim');
    d.hunters.clear();
    if (!d.wingmen) return { skipped: 'no wingmen' };
    const s = d.state.ship;
    d.wingmen.join('xwing', s, 2);
    await frame();
    const w = d.wingmen.ships.find((x) => x.alive);
    if (!w) return { skipped: 'no wingman' };
    Object.assign(w.pos, ahead(s, 10));
    d.hunters.pack('empire', s, { size: 1, ace: false, kinds: ['tie'], more: 0 });
    const h = d.hunters.bodies.at(-1);
    Object.assign(h.at, ahead(s, 22, 7));
    Object.assign(h.prev, h.at);
    d.state.lock = null;
    const seen = [];
    for (let i = 0; i < 6; i++) {
      Object.assign(w.pos, ahead(d.state.ship, 10));
      await frame();
      seen.push(d.state.lock?.id ?? null);
    }
    return { wing: `f:w:${w.id}`, tie: h.id, seen };
  }, galaxy);
  if (picked.skipped) return say(false, `${map}a friend, a foe and a neutral (${picked.skipped})`);
  say(!picked.seen.includes(picked.wing) && picked.seen.includes(picked.tie), `${map}the guns pick the TIE, never the wingman squarely ahead (locks ${picked.seen.map((x) => x ?? '-').join(', ')})`);
  // the foe on you: the card says so
  const foe = await page.evaluate(async () => {
    const { frame, read } = window.__sides;
    let r = read();
    for (let i = 0; i < 40 && !(r.side === 'Foe' && r.onYou); i++) {
      await frame();
      r = read();
    }
    return r;
  });
  await shoot(page, `${name}-foe`);
  say(foe.side === 'Foe' && foe.onYou && !foe.friend && !foe.neutral, `${map}the TIE's card: Foe, On you, its bracket the four corners (${foe.side}, ${foe.onYou ? 'on you' : 'not on you'})`);
  // the wingman, locked by hand
  const friend = await page.evaluate(async (wing) => {
    const { d, frame, read } = window.__sides;
    d.state.lock = { id: wing, out: 0, manual: true };
    for (let i = 0; i < 3; i++) await frame();
    return read();
  }, picked.wing);
  await shoot(page, `${name}-friend`);
  say(friend.id === picked.wing && friend.friend && friend.side === 'Friend' && !friend.lead && !friend.onYou, `${map}the wingman, locked by hand: bracketed round, Friend, no lead pip (${friend.id}, ${friend.side}, lead ${friend.lead ? 'on' : 'off'})`);
  // a pack after someone else, locked: neutral
  const neutral = await page.evaluate(async () => {
    const { d, frame, read, ahead } = window.__sides;
    d.hunters.clear();
    const s = d.state.ship;
    const far = ahead(s, 40, 20);
    // (something else for it to be after: an object in the scene, as a distress call's freighter is to hunters.js)
    const prey = new d.THREE.Object3D();
    prey.position.set(far.x, far.y, far.z);
    d.scene.add(prey);
    d.hunters.pack('empire', s, { size: 1, ace: false, kinds: ['tie'], more: 0, prey });
    // (the TIE after the prey, as the guns see it: put near the nose once it's there)
    let t = null;
    for (let i = 0; i < 40 && !t; i++) {
      await frame();
      t = d.hunters.targets.find((x) => x.prey) ?? null;
    }
    if (t) Object.assign(t.at, ahead(d.state.ship, 14, 3));
    d.state.lock = t ? { id: t.id, out: 0, manual: true } : null;
    for (let i = 0; i < 3; i++) await frame();
    return { ...read(), marked: t?.side ?? null };
  });
  await shoot(page, `${name}-neutral`);
  say(neutral.neutral && neutral.side === 'Neutral' && !neutral.onYou, `${map}a TIE after someone else, locked: a dashed square, Neutral (${neutral.side}; marked ${neutral.marked})`);
}

// Darth Vader held 12 ahead, in front of Middle-earth: where the bracket
// drew him, a tap, his lock cleared first (the planet's behind him)
async function tap(page) {
  const at = await page.evaluate(async () => {
    const d = window.__universeDebug;
    const u = window.__universe();
    await u.pose('middleearth');
    d.hunters?.clear();
    d.meetNpc('vader');
    const n = d.npcs;
    if (!n.update.stopped) {
      const real = n.update;
      const still = (dt, ...rest) => real.call(n, 0, ...rest);
      still.stopped = true;
      n.update = still;
    }
    const t = n.targets.at(-1);
    if (!t) return null;
    const s = d.state.ship;
    Object.assign(t.at, { x: s.x - Math.sin(s.heading) * 12, y: s.y, z: s.z - Math.cos(s.heading) * 12 });
    await u.frames(3);
    const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(document.querySelector('.universe-lock')?.style.transform ?? '');
    d.state.lock = null;
    await u.frames(1);
    return m ? { id: t.id, x: Number(m[1]), y: Number(m[2]) } : { id: t.id, x: null };
  });
  if (!at || at.x === null) return say(false, `a character to tap (${at ? 'no bracket drawn on him' : 'no character'})`);
  await page.mouse.click(at.x, at.y);
  await page.evaluate(() => window.__universe().frames(2));
  const got = await page.evaluate(() => ({ lock: window.__universe().lock ?? null, manual: Boolean(window.__universeDebug.state.lock?.manual) }));
  await shoot(page, 'tap');
  say(got.lock === at.id && got.manual, `a tap on Vader in front of the planet locks on to him, by hand (${got.lock ?? 'no lock'}${got.manual ? ', by hand' : ': not by hand, the planet took the tap'})`);
}

// Darth Vader held 20 behind at the far rim, the hunters gone: his threat
// arrow (he's on you), and no lock (he's behind)
async function threats(page) {
  const got = await page.evaluate(async () => {
    const d = window.__universeDebug;
    const u = window.__universe();
    await u.pose('far-rim');
    d.hunters?.clear();
    d.meetNpc('vader');
    const n = d.npcs;
    if (!n.update.stopped) {
      const real = n.update;
      const still = (dt, ...rest) => real.call(n, 0, ...rest);
      still.stopped = true;
      n.update = still;
    }
    const t = n.targets.at(-1);
    if (!t) return null;
    const s = d.state.ship;
    Object.assign(t.at, { x: s.x + Math.sin(s.heading) * 20, y: s.y, z: s.z + Math.cos(s.heading) * 20 });
    d.state.lock = null;
    await u.frames(3);
    // (the lock as it is now, not as it was when `u` was read; and whether its bracket is the arrow at the edge)
    return { arrows: document.querySelectorAll('.universe-threat[data-on]').length, lock: window.__universe().lock ?? null, id: t.id, off: Boolean(document.querySelector('[data-off]')) };
  });
  await shoot(page, 'threats');
  if (!got) return say(false, 'a character behind (no character)');
  // (the sight is never empty while something is on you, targeting.js: the one behind is the guns' own pick, pointed
  // to by the lock's arrow at the edge, and so is not drawn a second time as a threat arrow. Before 2026-12-15 it
  // was a threat arrow and no lock.)
  say(got.lock === got.id && got.off && got.arrows === 0, `Vader 20 behind: the guns take it, its arrow at the edge, no second arrow (${got.lock === null ? 'no lock' : `locked on ${got.lock}`}, ${got.off ? 'an arrow at the edge' : 'no arrow at the edge'}, ${got.arrows} threat arrow${got.arrows === 1 ? '' : 's'})`);
}

// at the far rim, the hunters gone, two X-wings called up on you: a few frames on, the radar's allies' green (the scene's
// fillRadar reads the wing as it is: a page error if it can't)
async function wingRadar(page) {
  const got = await page.evaluate(async () => {
    const d = window.__universeDebug;
    const u = window.__universe();
    await u.pose('far-rim');
    d.hunters?.clear();
    if (!d.wingmen) return { skipped: 'no wingmen' };
    d.wingmen.join('xwing', d.state.ship, 2);
    await u.frames(6);
    const cv = document.querySelector('.fc-radar');
    if (!cv) return { wing: d.wingmen.active, green: null };
    const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    let green = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 90 && data[i + 1] > 200 && data[i] < 160 && data[i + 2] < 190) green++;
    return { wing: d.wingmen.active, green };
  });
  await shoot(page, 'wing-radar');
  if (got.skipped) return say(false, `a wing on the radar (${got.skipped})`);
  say(got.wing && got.green > 5, `a wing called up is on the radar, green (${got.wing ? 'wing up' : 'no wing'}; ${got.green ?? 'no radar'} green px)`);
}

// The missile lock (lane 2, slice 5): the heavy line in hand and a still TIE held on the nose, the ring round its
// bracket fills and locks; a torpedo fired homes on it and takes it; a second TIE swung off the nose, the lock breaks
// past its grace, and a round fired then flies straight (dumb-fire)
async function missile(page, galaxy = false) {
  const map = galaxy ? 'the galaxy: ' : '';
  const name = galaxy ? 'galaxy-missile' : 'missile';
  await page.evaluate((galaxy) => {
    const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
    window.__ms = {
      d,
      frame: galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1),
      ahead: (s, k, side = 0) => ({ x: s.x - Math.sin(s.heading) * k + Math.cos(s.heading) * side, y: s.y, z: s.z - Math.cos(s.heading) * k - Math.sin(s.heading) * side }),
      // a TIE come in, then held still (its clock stopped) where it's put, locked by hand
      tie: async (side) => {
        const { d, frame, ahead } = window.__ms;
        const h = d.hunters;
        h.clear();
        h.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
        for (let i = 0; i < 240 && !h.targets.length; i++) await frame();
        if (!h.update.stopped) {
          const real = h.update;
          const still = (dt, ...rest) => real.call(h, 0, ...rest);
          still.stopped = true;
          h.update = still;
        }
        const t = h.targets[0];
        if (!t) return null;
        window.__ms.put = (k = side) => Object.assign(t.at, ahead(d.state.ship, 16, k));
        window.__ms.put();
        d.state.lock = { id: t.id, out: 0, manual: true };
        return t;
      },
      ring: () => {
        const el = document.querySelector('.universe-lock');
        return { acquiring: Boolean(el?.hasAttribute('data-acquiring')), locked: Boolean(el?.hasAttribute('data-missile')), acq: Number(el?.style.getPropertyValue('--acq') || 0) };
      },
      // the heavy rounds in flight: what each homes on
      rounds: () => {
        const out = [];
        d.scene.traverse((o) => o.visible && o.userData?.heavy === true && out.push(o.userData.targetId ?? null));
        return out;
      },
      // the trigger, pressed till a round leaves (the line's cadence, a slow page's frames)
      fire: async () => {
        const { d, frame, rounds } = window.__ms;
        const was = rounds().length;
        for (let i = 0; i < 80; i++) {
          d.state.fireBtn = true;
          await frame();
          d.state.fireBtn = false;
          window.__ms.put();
          const now = rounds();
          if (now.length > was) return now.at(-1);
        }
        return undefined;
      },
    };
  }, galaxy);
  // the lock gathering on a TIE on the nose
  const gathered = await page.evaluate(async (galaxy) => {
    const { d, frame, tie, ring } = window.__ms;
    if (galaxy) d.pin({});
    else await window.__universe().pose('far-rim');
    d.state.ship = { ...d.state.ship, speed: 0 };
    if (d.throttleSet) d.throttleSet.set = 0;
    d.arms().select(2);
    const t = await tie(0);
    if (!t) return { skipped: 'no TIE came in' };
    window.__ms.rows = [];
    // (on till it's part filled: a picture of it acquiring)
    for (let i = 0; i < 120; i++) {
      window.__ms.put();
      await frame();
      const r = ring();
      window.__ms.rows.push({ state: d.state.missile.state, fill: d.state.missile.fill, ...r });
      if ((r.acquiring && r.acq >= 0.4) || d.state.missile.state === 'locked') break;
    }
    return { id: t.id, weapon: d.arms().id, line: d.arms().line };
  }, galaxy);
  if (gathered.skipped) return say(false, `${map}the missile lock (${gathered.skipped})`);
  await shoot(page, `${name}-acquiring`);
  const rows = await page.evaluate(async () => {
    const { d, frame, ring, rows } = window.__ms;
    for (let i = 0; i < 120 && d.state.missile.state !== 'locked'; i++) {
      window.__ms.put();
      await frame();
      rows.push({ state: d.state.missile.state, fill: d.state.missile.fill, ...ring() });
    }
    return rows;
  });
  const fills = rows.filter((r) => r.state === 'acquiring').map((r) => r.fill);
  const rising = fills.every((f, i) => i === 0 || f >= fills[i - 1]);
  const mid = rows.find((r) => r.acquiring && r.acq > 0 && r.acq < 1);
  say(gathered.line === 'ordnance' && fills.length >= 3 && rising && Boolean(mid), `${map}the heavy line in hand (${gathered.weapon}), the ring fills as it acquires (${fills.length} frames, ${fills.map((f) => f.toFixed(2)).slice(0, 6).join(', ')}…; drawn at ${mid ? mid.acq.toFixed(2) : '-'})`);
  const last = rows.at(-1);
  say(last.state === 'locked' && last.locked && !last.acquiring, `${map}then locked, the ring whole (${last.state}, ${last.locked ? 'drawn locked' : 'not drawn'})`);
  await shoot(page, `${name}-locked`);
  // a torpedo away on the full lock: it homes on the TIE, and takes it
  const fired = await page.evaluate(async (id) => {
    const { d, frame, fire } = window.__ms;
    const homes = await fire();
    let gone = false;
    for (let i = 0; i < 60 && !gone; i++) {
      await frame();
      gone = !d.hunters.targets.some((t) => t.id === id);
    }
    return { homes, gone };
  }, gathered.id);
  say(fired.homes === gathered.id, `${map}a torpedo fired on the full lock homes on the TIE (${fired.homes === undefined ? 'none fired' : (fired.homes ?? 'straight')})`);
  say(fired.gone, `${map}and takes it (${fired.gone ? 'gone' : 'still there'})`);
  // a second, locked, then swung off the nose: the lock breaks past its grace, and a round flies straight
  const swung = await page.evaluate(async () => {
    const { d, frame, tie, ring, fire } = window.__ms;
    const t = await tie(0);
    if (!t) return { skipped: 'no second TIE' };
    for (let i = 0; i < 120 && d.state.missile.state !== 'locked'; i++) {
      window.__ms.put();
      await frame();
    }
    const locked = d.state.missile.state === 'locked';
    window.__ms.put = ((k) => () => Object.assign(t.at, window.__ms.ahead(d.state.ship, 16, k)))(9); // (about 29° off: in the guns' hold, out of the launcher's cone)
    let broke = false;
    for (let i = 0; i < 120 && !broke; i++) {
      window.__ms.put();
      await frame();
      broke = d.state.missile.state !== 'locked';
    }
    const r = ring();
    await new Promise((done) => setTimeout(done, 300));
    const homes = await fire();
    return { locked, broke, state: d.state.missile.state, ring: r, gunLock: d.state.lock?.id === t.id, homes };
  });
  if (swung.skipped) return say(false, `${map}the lock broken (${swung.skipped})`);
  await shoot(page, `${name}-broken`);
  say(swung.locked && swung.broke && !swung.ring.locked && swung.gunLock, `${map}a second TIE locked, then swung off the nose: the lock breaks, the guns still on it (${swung.state}, ring ${swung.ring.locked ? 'locked' : 'not locked'})`);
  say(swung.homes === null, `${map}and a round fired then flies straight (${swung.homes === undefined ? 'none fired' : (swung.homes ?? 'straight')})`);
}

// Where a hit came from (lane 2, slice 7): a TIE kept on the ship's left, facing it, free to fire, till one of its
// bolts lands; then the arc round the reticle is on the left, by its angle and by where its red is in the picture.
// Banked (slice 10): the ship held rolled 90° to its right, the TIE straight over it on the map; that's the ship's
// left, so the arc is on the left too (by the heading alone it was ahead, at the top)
async function arc(page, galaxy = false, tablet = false, banked = false) {
  const map = galaxy ? 'the galaxy: ' : tablet ? 'a tablet: ' : banked ? 'banked 90° right: ' : '';
  const got = await page.evaluate(async ({ galaxy, banked }) => {
    const d = galaxy ? window.__galaxyDebug : window.__universeDebug;
    const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
    if (galaxy) d.pin({});
    else await window.__universe().pose('far-rim');
    d.state.ship = { ...d.state.ship, speed: 0 };
    if (d.throttleSet) d.throttleSet.set = 0;
    d.hunters.clear();
    d.hunters.pack('empire', d.state.ship, { size: 1, ace: false, kinds: ['tie'], more: 0 });
    for (let i = 0; i < 240 && !d.hunters.targets.length; i++) await frame();
    const t = d.hunters.targets[0];
    if (!t) return { skipped: 'no TIE came in' };
    const was = d.state.hitFromAt ?? null;
    let n = 0;
    // (on the left of the nose, level, 5 out, crawling at you: its guns on you; banked, straight over you on the map)
    for (; n < 600 && (d.state.hitFromAt ?? null) === was; n++) {
      if (banked) d.state.ship = { ...d.state.ship, pitch: 0, bank: Math.PI / 2, rollRate: 0 };
      const s = d.state.ship;
      if (banked) Object.assign(t.at, { x: s.x, y: s.y + 5, z: s.z });
      else Object.assign(t.at, { x: s.x - Math.cos(s.heading) * 5, y: s.y, z: s.z + Math.sin(s.heading) * 5 });
      Object.assign(t.vel, { x: (s.x - t.at.x) * 0.05, y: (s.y - t.at.y) * 0.05, z: (s.z - t.at.z) * 0.05 });
      d.state.shield = 100;
      await frame();
    }
    if ((d.state.hitFromAt ?? null) === was) return { skipped: `no bolt landed in ${n} frames` };
    d.hunters.clear(); // (no more: the picture is of the one hit)
    if (banked) d.state.ship = { ...d.state.ship, pitch: 0, bank: Math.PI / 2, rollRate: 0 };
    await frame();
    const bank = d.state.ship.bank ?? 0;
    const el = document.querySelector('.universe-hitarc');
    const ret = document.querySelector('.universe-reticle').getBoundingClientRect();
    // (on a tablet: the touch controls and the HUD's panels the ring might lie over)
    const r = el.getBoundingClientRect();
    const others = [...document.querySelectorAll('.universe-thumbs > *, .universe-thumbs .hud-power, .hud-cluster > *, .fc-ship')].filter((o) => o.getBoundingClientRect().width > 0 && getComputedStyle(o).opacity !== '0');
    const over = others.filter((o) => {
      const b = o.getBoundingClientRect();
      return r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom;
    });
    return { bank, frames: n, on: Boolean(el?.hasAttribute('data-on')), a: el?.style.getPropertyValue('--a') ?? '', at: { x: ret.left + ret.width / 2, y: ret.top + ret.height / 2 }, thumbs: document.querySelectorAll('.universe-thumbs > *').length, over: over.map((o) => o.className.split(' ')[0]) };
  }, { galaxy, banked });
  if (got.skipped) return say(false, `${map}a hit's arc (${got.skipped})`);
  const png = await page.screenshot();
  if (shotDir) await sharp(png).toFile(join(shotDir, `${galaxy ? 'galaxy-' : tablet ? 'tablet-' : banked ? 'banked-' : ''}arc.png`));
  if (banked) say(Math.abs(got.bank - Math.PI / 2) < 0.05, `${map}the ship rolled as the hit's drawn (bank ${got.bank.toFixed(2)})`);
  // (the arc's red, within its ring round the reticle: where it lies)
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let sx = 0;
  let sy = 0;
  let k = 0;
  for (let y = Math.max(0, Math.round(got.at.y - 72)); y < Math.min(info.height, got.at.y + 72); y++) {
    for (let x = Math.max(0, Math.round(got.at.x - 72)); x < Math.min(info.width, got.at.x + 72); x++) {
      const r = Math.hypot(x - got.at.x, y - got.at.y);
      if (r < 58 || r > 68) continue;
      const i = (y * info.width + x) * info.channels;
      if (data[i] > 190 && data[i + 1] < 120 && data[i + 2] < 110) {
        sx += x - got.at.x;
        sy += y - got.at.y;
        k++;
      }
    }
  }
  const angle = Number.parseFloat(got.a);
  say(got.on && Math.abs(angle + Math.PI / 2) < 0.35, `${map}a TIE's bolt from ${banked ? 'over the ship on the map, its left' : 'the left'}: the arc on, turned to the left (${got.a || 'no angle'}, ${got.frames} frames)`);
  say(k > 40 && sx / k < -30 && Math.abs(sy / k) < 25, `${map}and its red in the picture on the left of the reticle (${k} px, centred ${k ? Math.round(sx / k) : '-'}, ${k ? Math.round(sy / k) : '-'})`);
  if (tablet) {
    say(got.thumbs > 0, `${map}its touch controls showing (${got.thumbs})`);
    say(got.over.length === 0, `${map}the arc lies over no touch control nor panel (${got.over.join(', ') || 'clear'})`);
  }
}

// A clock per line (lane 2, slice 8): the blaster fired, then the heavy line picked and fired at once: its round
// leaves on the next frame, not after the blaster's wait (which a shared clock gave it)
async function lineSwitch(page, galaxy = false) {
  const map = galaxy ? 'the galaxy: ' : '';
  const got = await page.evaluate(async ({ galaxy, hook }) => {
    const d = window[hook];
    const frame = galaxy ? () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0))) : () => window.__universe().frames(1);
    if (galaxy) d.pin({});
    else await window.__universe().pose('far-rim');
    d.hunters?.clear();
    const flight = () => window.__fp.inFlight(hook);
    d.arms().select(0);
    for (let i = 0; i < 20; i++) await frame(); // (the rack full, the guns cool)
    const was = flight();
    let n = 0;
    for (; n < 20 && flight().bolts <= was.bolts; n++) {
      d.state.fireBtn = true;
      await frame();
    }
    d.state.fireBtn = false;
    const bolted = flight().bolts > was.bolts;
    // (at once: the heavy line picked and its trigger pressed the next frame)
    const before = flight().rounds;
    const t0 = performance.now();
    d.arms().select(2);
    d.state.fireBtn = true;
    // (the scene's own next tick: its clock moved, the galaxy's a loop of its own beside the page's frames)
    const c0 = d.state.clock;
    for (let i = 0; i < 30 && d.state.clock === c0; i++) await frame();
    d.state.fireBtn = false;
    const after = flight().rounds;
    return { bolted, n, heavy: after > before, ms: Math.round(performance.now() - t0), id: d.arms().id };
  }, { galaxy, hook: galaxy ? '__galaxyDebug' : '__universeDebug' });
  say(got.bolted, `${map}the blaster fired (${got.n} frames)`);
  say(got.heavy, `${map}then the heavy line (${got.id}) picked and fired: its round away on the scene's next tick (${got.ms} ms on)`);
}

const galaxy = scenario === 'galaxy-bolt' || scenario === 'unique-pilots' || scenario === 'galaxy-capital' || scenario === 'galaxy-lead' || scenario === 'galaxy-sides' || scenario === 'galaxy-missile' || scenario === 'galaxy-arc' || scenario === 'galaxy-switch';
const tablet = scenario === 'tablet-arc';
const { browser, page, errors } = galaxy ? await openGalaxy(url) : await openUniverse(url, tablet ? { viewport: { width: 1024, height: 768 }, touch: true } : {});
try {
  if (scenario === 'order') await order(page);
  if (scenario === 'lead') await lead(page);
  if (scenario === 'galaxy-lead') await lead(page, true);
  if (scenario === 'sides') await sides(page);
  if (scenario === 'galaxy-sides') await sides(page, true);
  if (scenario === 'missile') await missile(page);
  if (scenario === 'galaxy-missile') await missile(page, true);
  if (scenario === 'arc') await arc(page);
  if (scenario === 'galaxy-arc') await arc(page, true);
  if (scenario === 'tablet-arc') await arc(page, false, true);
  if (scenario === 'banked-arc') await arc(page, false, false, true);
  if (scenario === 'switch') await lineSwitch(page);
  if (scenario === 'galaxy-switch') await lineSwitch(page, true);
  if (scenario === 'crash') await crash(page);
  if (scenario === 'galaxy-bolt') await galaxyBolt(page);
  if (scenario === 'unique-pilots') await uniquePilots(page);
  if (scenario === 'galaxy-capital') await galaxyCapital(page);
  if (scenario === 'reach') await reach(page);
  if (scenario === 'tap') await tap(page);
  if (scenario === 'threats') await threats(page);
  if (scenario === 'wing-radar') await wingRadar(page);
} catch (e) {
  say(false, `${scenario}: ${String(e.message ?? e).split('\n')[0]}`);
}
say(errors.length === 0, `no page errors${errors.length ? ` (${errors.slice(0, 3).join(' | ')})` : ''}`);
await browser.close();
process.exit(failed);
