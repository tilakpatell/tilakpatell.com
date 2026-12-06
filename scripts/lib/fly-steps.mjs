/* global window */
// The planet flight's steps in the endless check (scripts/universe-endless-check.mjs), on the
// flight's island: `dive` (into a generated system's nearest rocky planet or moon, till the page
// is the flight's, over the spot), `ground` (set down, out, walked, and back in), `back` (taken
// off, to that planet's orbit in the universe) and `weigh` (what a tablet downloads to fly a
// generated planet and walk it: ./fly-weigh.mjs). The check hands them its page and its ways
// of waiting, failing and getting into a system, and runs each on its marked line, so with the
// flight gone this file goes and those lines with it.
//
//   flySteps({ page, until, fail, inSpace, findBody, browser, base, quality, errors, park, root })
//     → { dive, ground, back, weigh }, each async () → nothing (a failure is said through `fail`)
//   DIVE_IN → { from, aside }: the way `dive` comes at its body (sceneLanding's diveAt)
//   offSpot({ spot, first }) → null, or why the flight didn't come up over its route's spot
//   straightIn(query) → whether a route's spot says the dive went straight down at the middle
// `until(fn, arg, ms)` waits on the page, `inSpace(what)` brings the check's page back to the
// universe in E:1,0, `findBody(kind)` goes into systems till one has a body of the kind, `park()`
// says the check's page was parked (weigh opens a page of its own), `errors` takes the page's
// errors and `root` is the repo's.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { mb, weighFlight } from './fly-weigh.mjs';
import { readSpot } from '../../src/lib/land/flight/spot.js';

// in from [3, 0, 4] of the body's middle, its line half the air's top off to the side, never
// straight at the middle: straight in, the track is the ground's normal, any way along the
// ground will do, and the route's spot comes out at longitude 0 with a bearing of 0 every time
export const DIVE_IN = { from: [3, 0, 4], aside: 0.5 };

// the flight's start against its route's spot (__FLIGHT__.landing's `spot`, the chart's [x, z]
// it read from the hash's `at`, and `first`, the ship as `create` made it): the spot read (so
// the page read the router's search, not the window's, empty under the HashRouter), and the
// ship within a metre of it in x and z
export function offSpot(landing) {
  if (!landing) return 'the flight has no landing';
  const { spot, first } = landing;
  if (!Array.isArray(spot) || spot.length !== 2 || !spot.every(Number.isFinite)) return `the flight read no spot from its route (spot ${JSON.stringify(spot ?? null)})`;
  if (!first || !Number.isFinite(first.x) || !Number.isFinite(first.z)) return 'the flight made no ship';
  const off = Math.hypot(first.x - spot[0], first.z - spot[1]);
  return Math.abs(first.x - spot[0]) <= 1 && Math.abs(first.z - spot[1]) <= 1 ? null : `the ship started ${off.toFixed(1)} m from the spot`;
}

// (a route's query, `at=<lat>,<lon>,<bearing>`: at longitude 0, heading north, is a dive that
// went straight down at the middle, as every one did before DIVE_IN)
export function straightIn(query) {
  const at = readSpot(query);
  return Boolean(at) && at.lon === 0 && at.bearing === 0;
}

export function flySteps({ page, until, fail, inSpace, findBody, browser, base, quality, errors, park, root }) {
  const LANE_5B = join(root, 'docs/superpowers/evidence/endless-universe-lane-5b');
  let dived = null; // (the body the dive went into: `back` comes out to it)
  // `dive`: the nearest rocky planet or moon of a generated system flown at, at cruise, under
  // power (W held till it's taken: a ship that coasts slows, and is parked at the place, short of
  // its air), at a slant (DIVE_IN). Its air takes the ship, the entry plays, and behind its cloud
  // the page goes over to the flight's: the route's id is the one dived at, and its query carries
  // the spot (`at=`), not one straight down. The flight comes up with its ground in under the
  // ship, having read that spot and started over it (offSpot). (The route is read from the hash,
  // never the landing's state: the page goes 350 ms after the hand-off, and the scene with it.)
  const diveStep = async () => {
    if (!(await inSpace('dive'))) return;
    const { found: id, tried } = await findBody('rock');
    if (!id) return fail(`dive: no landable body in ${tried.join(', ') || 'any system loaded'}`);
    // (on the page's own clock, kept as the page goes: when the dive began, the scene's own
    // start; the first look that saw the hand-off, at its seconds into the dive, and the first
    // that saw the route change (the router pushes it: no hashchange), each up to a frame late
    // at a frame or two a second)
    await page.evaluate(() => {
      window.__dive = { began: null, handed: null, route: null };
      const watch = window.setInterval(() => {
        const d = window.__universeDebug;
        if (window.__dive.began !== null && !window.location.hash.startsWith('#/universe')) window.__dive.route ??= (window.performance.now() - window.__dive.began) / 1000;
        if (!d) return window.clearInterval(watch);
        if (d.state.dive?.generated) window.__dive.began ??= d.state.dive.start;
        const st = d.landing.state();
        if (st.handed) window.__dive.handed ??= st.tau;
      }, 50);
    });
    if (!(await page.evaluate(({ id, from, aside }) => window.__universeDebug.landing.diveAt(id, undefined, from, aside), { id, ...DIVE_IN }))) return fail(`dive: ${id} wouldn't take the ship`);
    await page.keyboard.down('w');
    const taken = await until(() => Boolean(window.__universe?.().diving) || !window.location.hash.startsWith('#/universe'), null, 120000);
    await page.keyboard.up('w');
    if (!taken) return fail(`dive: ${id}'s air never took the ship`);
    if (!(await until(() => window.location.hash.startsWith('#/fly/e:'), null, 300000))) {
      const why = await page.evaluate(() => ({ hash: window.location.hash, landing: window.__universeDebug?.landing.state() ?? null, leaving: window.document.querySelector('.universe-page')?.dataset.leaving ?? null }));
      return fail(`dive: never went over to the flight from ${id} (${JSON.stringify(why)})`);
    }
    const hash = await page.evaluate(() => window.location.hash);
    const [path, query = ''] = hash.slice('#/fly/'.length).split('?');
    const { sameSpaceId } = await import('../../src/lib/space/address.js'); // (either case, one place)
    if (!sameSpaceId(path, id)) fail(`dive: the route names ${path}, not ${id}`);
    dived = id;
    if (!/(?:^|&)at=-?\d/.test(query)) fail(`dive: the route carries no spot (${hash})`);
    else if (straightIn(query)) fail(`dive: the route's spot is a straight dive's, at longitude 0 heading north (${hash})`);
    const times = await page.evaluate(() => window.__dive);
    if (!(await until(() => Boolean(window.__FLIGHT__) && Number.isFinite(window.__FLIGHT__.groundUnder()), null, 600000))) return fail(`dive: the flight never came up over ${path}`);
    const landing = await page.evaluate(() => {
      const l = window.__FLIGHT__.landing;
      return l ? { spot: l.spot, first: l.first } : null;
    });
    const off = offSpot(landing);
    if (off) fail(`dive: ${off} (${hash})`);
    mkdirSync(LANE_5B, { recursive: true });
    await page.screenshot({ path: join(LANE_5B, 'arrive.jpg'), type: 'jpeg', quality: 80 });
    const sec = (v) => (typeof v === 'number' ? v.toFixed(2) : '?');
    const apart = landing?.first && landing.spot ? Math.hypot(landing.first.x - landing.spot[0], landing.first.z - landing.spot[1]).toFixed(2) : '?';
    console.log(`dive      ${id}: ${hash}; handed off by ${sec(times.handed)} s in, the route by ${sec(times.route)} s in; the flight up over the spot (started ${apart} m from it), its ground under the ship`);
  };
  // `ground`: on from `dive`. L as soon as the ground is in under the ship (asked again as it flies
  // on, while there's nowhere flat in reach); set down within reach of where it was pressed, on the
  // ground drawn there; out, and on foot till it has walked 2 m, its feet on the ground drawn; shot,
  // and on a tablet with the prompt in the frame; then 300 m off along its way, till the finest
  // leaves have followed it; then by the ship, and back in.
  const groundStep = async () => {
    const { LAND } = await import('../../src/lib/land/flight/touchdown.js');
    if (!(await until(() => Boolean(window.__FLIGHT__?.landing) && Number.isFinite(window.__FLIGHT__.groundUnder()), null, 600000))) return fail('ground: no flight up to land (the `dive` step first)');
    if (!(await until(() => Boolean((window.__landFrom ??= window.__FLIGHT__.landing.land())), null, 60000))) return fail('ground: nowhere flat to set down in a minute of flying on');
    if (!(await until(() => window.__FLIGHT__.landing.phase === 'down', null, 300000))) return fail(`ground: never set down (${await page.evaluate(() => window.__FLIGHT__.landing.phase)})`);
    const down = await page.evaluate(() => ({ ship: window.__FLIGHT__.ship, under: window.__FLIGHT__.landing.walker.under(), from: window.__landFrom }));
    const off = Math.hypot(down.ship.x - down.from[0], down.ship.z - down.from[1]);
    if (off > LAND.reach + 1) fail(`ground: set down ${off.toFixed(1)} m from where L was pressed (reach ${LAND.reach})`);
    if (!(Math.abs(down.ship.y - (down.under + LAND.rest)) <= 0.5)) fail(`ground: parked ${(down.ship.y - down.under).toFixed(2)} m over the ground drawn (want ${LAND.rest})`);
    mkdirSync(LANE_5B, { recursive: true });
    await page.screenshot({ path: join(LANE_5B, 'down.jpg'), type: 'jpeg', quality: 80 });
    await page.evaluate(() => window.__FLIGHT__.landing.out());
    if (!(await until(() => window.__FLIGHT__.landing.phase === 'walk', null, 60000))) return fail('ground: never got out');
    const a = await page.evaluate(() => window.__FLIGHT__.landing.walker.at());
    await page.keyboard.down('w');
    const walked = await until((a) => {
      const b = window.__FLIGHT__.landing.walker.at();
      return Boolean(b) && Math.hypot(b[0] - a[0], b[2] - a[2]) >= 2;
    }, a, 180000);
    await page.keyboard.up('w');
    if (!walked) return fail('ground: W never walked 2 m');
    const feet = async (what) => {
      const f = await page.evaluate(() => ({ at: window.__FLIGHT__.landing.walker.at(), under: window.__FLIGHT__.landing.walker.under() }));
      if (!(Math.abs(f.at[1] - f.under) <= 0.01)) fail(`ground: ${what}, the feet ${(f.at[1] - f.under).toFixed(3)} m off the ground drawn`);
      return f.at;
    };
    const b = await feet('walking');
    await page.screenshot({ path: join(LANE_5B, 'walk.jpg'), type: 'jpeg', quality: 80 });
    // (at a tablet's width, once the page has laid itself out and drawn there, with the prompt in it)
    await page.setViewportSize({ width: 744, height: 1133 });
    const framed = await until(() => {
      const c = window.document.querySelector('.fly-stage canvas');
      const r = window.document.querySelector('.fly-hud .hud-prompt')?.getBoundingClientRect();
      return Boolean(c) && c.clientWidth <= 744 && Boolean(r) && r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth;
    }, null, 60000);
    await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
    await page.screenshot({ path: join(LANE_5B, 'walk-tablet.jpg'), type: 'jpeg', quality: 80 });
    await page.setViewportSize({ width: 1280, height: 720 });
    if (!framed) fail('ground: on a tablet, the prompt was never in the frame');
    // a long way off: 300 m on along the way it walked, till the leaves under it are as fine as by the ship
    const d0 = await page.evaluate(() => window.__FLIGHT__.landing.walker.depth());
    const k = 300 / Math.hypot(b[0] - a[0], b[2] - a[2]);
    await page.evaluate(([x, z]) => window.__FLIGHT__.landing.walker.teleport(x, z), [b[0] + (b[0] - a[0]) * k, b[2] + (b[2] - a[2]) * k]);
    if (!(await until((d0) => window.__FLIGHT__.landing.walker.depth() === d0, d0, 120000))) fail(`ground: 300 m off, the ground under the walker never came to depth ${d0}`);
    await feet('300 m off');
    await page.evaluate(() => {
      const f = window.__FLIGHT__;
      f.landing.walker.teleport(f.ship.x + 6, f.ship.z);
      f.landing.board();
    });
    if (!(await until(() => window.__FLIGHT__.landing.phase === 'down', null, 60000))) return fail('ground: never got back in by the ship');
    console.log(`ground    set down ${off.toFixed(0)} m from where L was pressed, ${(down.ship.y - down.under).toFixed(2)} m over the ground; walked 2 m and 300 m off (depth ${d0}), the feet on the ground; back in`);
  };
  // `back`: taken off from the ground. The page goes back to the universe, to the body dived at,
  // and the ship is parked in its orbit, facing it.
  const backStep = async () => {
    if (!dived) return fail('back: no dive to come back from (the `dive` step first)');
    if (!(await page.evaluate(() => window.__FLIGHT__?.landing?.takeoff() ?? false))) return fail('back: the ship wouldn\'t take off');
    if (!(await until(() => window.location.hash.startsWith('#/universe/'), null, 300000))) return fail('back: the page never went back to the universe');
    const hash = await page.evaluate(() => window.location.hash);
    const { sameSpaceId } = await import('../../src/lib/space/address.js');
    const id = hash.slice('#/universe/'.length).split('?')[0];
    if (!sameSpaceId(id, dived)) return fail(`back: went back to ${id}, not ${dived}`);
    const parked = await until(
      (id) => {
        const d = window.__universeDebug;
        const u = window.__universe?.();
        if (!d?.state?.ship || !u || String(u.place).toUpperCase() !== id.toUpperCase()) return false;
        const s = d.state.ship;
        const p = d.places.parkAt(id, [s.x, s.z], u.t, u.t);
        if (!p) return false;
        const c = [p.x - p.offset[0], p.y - p.offset[1], p.z - p.offset[2]];
        const to = [c[0] - s.x, c[2] - s.z];
        const facing = (-Math.sin(s.heading) * to[0] - Math.cos(s.heading) * to[1]) / Math.hypot(...to);
        return Math.hypot(s.x - c[0], s.y - c[1], s.z - c[2]) <= Math.hypot(...p.offset) + 1 && facing > 0.99;
      },
      dived,
      300000,
    );
    if (!parked) return fail(`back: never parked at ${dived}, facing it (${JSON.stringify(await page.evaluate(() => ({ place: window.__universe?.().place ?? null, ship: window.__universeDebug?.state?.ship ?? null })))})`);
    await page.screenshot({ path: join(LANE_5B, 'orbit.jpg'), type: 'jpeg', quality: 80 });
    console.log(`back      ${hash}: parked in ${dived}'s orbit, facing it`);
  };
  // `weigh`, only when `--only` names it: what the flight downloads on a tablet (744 × 1133, at this run's
  // quality, the cache off), opened at Xieequu (a forest with weather and cloud, the planet the flight's
  // ground was pictured on) till its ground is in and nothing is in flight for 2 s, then set down, out and
  // walked (shot, ground/walk-<quality>-tablet.jpg); each in MB, the code apart from the files (./fly-weigh.mjs),
  // and what the walk brought
  const WEIGH_AT = 'e:-13,-19:0:1';
  const weighStep = async () => {
    await page.goto('about:blank'); // (the route's own page parked, wherever the steps before left it)
    park();
    mkdirSync(join(LANE_5B, 'ground'), { recursive: true });
    const w = await weighFlight({ browser, base, id: WEIGH_AT, quality, shot: join(LANE_5B, 'ground', `walk-${quality}-tablet.jpg`) });
    errors.push(...w.errors);
    if (w.failed) return fail(`weigh: ${w.failed}`);
    const said = (b) => `${mb(b.all)} MB (code ${mb(b.code)}, files ${mb(b.files)})`;
    const open = [...w.fly.open, ...w.walk.open];
    console.log(`weigh     #/fly/${WEIGH_AT} at ${quality} on a tablet: flown ${said(w.fly)}; walked ${said(w.walk)}${open.length ? `; never quiet, still in flight: ${open.slice(0, 4).join(', ')}` : ''}`);
    console.log(`          the walk brought ${w.brought.length} files: ${w.brought.slice(0, 5).map((c) => `${c.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0]} ${mb(c.bytes)}`).join(', ')}`);
  };

  return { dive: diveStep, ground: groundStep, back: backStep, weigh: weighStep };
}
