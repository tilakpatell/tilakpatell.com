/* global window */
// The endless check's first-minute steps (universe-endless-check.mjs, lane
// 4c's: src/components/universe/arrival/firstMinute.js). Every wait is on a
// condition: one on the scene's clock gives up after 30 s of it or 120 s of
// the wall's, whichever first (capped). Their shots go into this lane's
// evidence folder (EVIDENCE), but `portal`'s, which go into `--shots`.
//
// `start` (startArrival, run on the route's own page once it's up, before
// lane 2's `start` row): a first visit, with no save and no link, starts at
// the arrival, in the Core, the ship on the park made again for the measured
// canvas. Hands off: nothing here touches a key, so nothing calls the
// crossing off. In this order:
//   - the line ("The home system…"), for FIRST.line s from no earlier than
//     the canvas was last seen hidden (the route's init script keeps that,
//     window.__glOff, read once the canvas is shown: shownLine); while it's
//     live, the HUD's prompt says it, with no first-flight hint over it
//     (main's quiet HUD puts the two in one band on a desktop)
//   - the crossing flying in front of the home system, the first minute's
//     lane (traffic's group of the arrival's, a member alive)
//   - Tempest known by name on the nav map's chart
//   - Tempest's place on screen, once the chase camera has stopped easing in
//     (two frames within a pixel): inside the open part, in its upper half
//   - shot as `arrival.jpg`; then on a phone held upright (390 × 844 with
//     touch) on a page of its own beside the route's: the line, in the HUD's
//     prompt and not cut short there (its start isn't judged against the
//     canvas: no init script keeps the time on that page); the open part is a
//     flying phone's (main's quiet HUD: under the flight's bar, the sheet
//     put away, the thumbs' grid over the foot, within 8 px), the park made
//     again for it (not a desktop's, nor the one for the canvas loading), and
//     the sun's whole disc, the six stations and the giant's middle inside
//     it (parks.js's arrivalShot); shot as `arrival-phone.jpg`, its row
//     recorded there
// `resume` (resumeStep, a page of its own, the route's parked): three rounds,
// each a save (the scene's own: the page seeds none) and a reload, its row
// recorded on the page it reloaded to:
//   1. half a system's span in, between its planets (lane 6b's toSystem; the
//      next system of E:1,0, up to five, if that spot is a planet's): it
//      resumes at the very spot, `kept` and never moved, with no crossing
//      and the line "Back where you left off: <the system>"
//   2. at the system's first planet, by the jump: it resumes `moved`, the
//      pilot's offset from the planet put back within 1
//   3. "Start over" on the panel: no save after its reload, and the
//      universe opened again is a first visit's arrival. A ship flying, the
//      page is quiet (main's quiet HUD): the panel, its Start over with it,
//      is the flight menu's Map tab, opened for it (startOverShown)
//   → the round 2 save, as stored, for `link` (null when it never came)
// `home` (homeStep, the route's own page): 360,000 out, one press of the nav
// map's Home: the jump home (seen in the page as it goes), the map closed as
// the ship went, lane 2's row recorded at home; shot as `home.jpg`
// `mini` (miniStep): with 3D off, a ship left 9.6 million out is on the flat
// map pinned to its edge, and one left by home is on it unpinned; no scene,
// so no row (`map: —`); shot as `mini.jpg`
// `link` again (linkWithSave), each link on a page of its own with a save
// behind it (the resume's, or one 100 off E:1,0's centre): /universe/marvel
// parks at Marvel as a pick, /universe/aurelia comes within its reach + 20 as
// a link, /universe/E:1,0:0:0 is at the planet as a link, its card on the
// flight menu's Map tab (a ship flying, the side panel is put away: lane 3's
// `link` reads it there too); none resumes
//
// startArrival({ page, freshPage, record, waitOn, fail, base, quality, evidence })
// resumeStep({ quiet, freshPage, record, waitOn, menuCard, fail, base, quality, evidence }) → string | null
// homeStep({ page, step, until, fail, evidence })
// miniStep({ freshPage, quiet, waitOn, base, quality, fail, evidence })
// linkWithSave({ freshPage, quiet, waitOn, menuCard, base, quality, fail, saved })
//   page: the route's; freshPage(more, opts): a page of its own; record(name, p): lane 2's row on p;
//   step(name, go, arrived, arg): lane 2's step on the route's page; waitOn(p, fn, arg, ms) and
//   until(fn, arg, ms): the check's waits in a page; menuCard(p) → whether the flight menu opened
//   on its Map tab with the panel on it (the check's)
// startOverShown(p, { waitOn, menuCard }) → whether a Start over is in the page: the panel's beside the
//   map, or, flying, the one on the flight menu's Map tab, opened for it
// menuCard(p, { waitOn }) → whether the flight menu opened on its Map tab with the panel on it (main's quiet HUD:
//   a ship flying, the side panel is put away and the menu's Map tab has it; lane 3's `link` reads its card there)
// capped(p, fn, arg, { clock, wall }) → whether fn held in the page before `clock` s of the scene's
//   clock or `wall` ms of the wall's
// whichOpen(rect, wants, tol = 8) → the name of the want the rect is within tol of on y, h and sy, or null
// outOfOpen(arrivalShot) → what of the arrival is outside the open part ([] when none)
// inUpperHalf({ x, y }, rect) → inside the open part's upper half
// lineProblems(line, { text, secs, tOff }) → what's wrong with the first minute's line ([] when none);
//   tOff left out isn't judged
// shownLine(p, { text, secs, waitOn }) → { tOff, line, dom, problems }: the line on the route's page, waited for
//   once the canvas is shown, and judged against the init script's last tick before it was (tOff)
// linkProblems({ start }, { start, saved }) → what's wrong with a link's start over a save
// seedOf(where) → the stored value of a Where (rt.saves' { v, data }); FAR_SAVE, NEAR_SAVE, LINK_SAVE
//
// `portal`: the cockpit's launch of Rick's cruiser through his portal, on a
// fresh page. Its init script sets the ship to the cruiser and the portal's
// sector in the session as the cockpit's flash leaves it (lib/arrival.js),
// ten minutes ahead: lib/arrival.js keeps it 20 s, and in software the scene
// is made a minute or more after the page starts, so it's still fresh as the
// scene is made, which is the path at risk (the first minute takes it there,
// where the scene's own clock is still to come). The page starts as a first
// visit's (no link, no save: the arrival), and the cruiser comes out in Rick's
// dimension as soon as it flies, waited for on the wall's clock (120 s at
// most); the arrival gives way, so no line and no crossing all the while. A
// scene that throws as it's made shows as no __universeDebug, and the wait
// for the ship fails, naming it. Shot as `portal.jpg`.
//
// Before it parks the route's own page, it shoots that page as
// `arrival-first.jpg` while it's still where it started, at the arrival (the
// `start` step's page, run first): a desktop's first look. Its row is
// recorded on its own page, once the cruiser is out (or the wait is over).
//
// portalStep({ page, freshPage, quiet, record, base, quality, fail, shots }) → { at, wall } | undefined
//
// `nebula` (lane 1's, which no lane had added to the route): on a page of its
// own (it holds poses, and a held pose stays held), the scene's clock held by
// reduced motion and the route's page parked, opened as nebula-check.mjs opens
// it (the ship and its model, the canvas shown, 2 s), the bar, panel and HUD
// hidden round the canvas: lane 1's three measures (./nebula-shots.mjs:
// parallax and roll at veil-side, inside at in-nebula), each failed as lane
// 1's check fails it; then shown again, shot as `nebula.jpg` at in-nebula, and
// its row recorded there with the three beside lane 2's columns (nebulaRow).
//
// nebulaStep({ freshPage, quiet, record, waitOn, fail, base, quality, evidence, measure }) → nothing
// nebulaRow(measured) → { parallax: { predicted, measured }, roll: { stars, cloud }, inside }: the checklist's
//   three (./endless-route.mjs's MEASURES), null for a measure that wasn't made

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toSystem } from './navmap.mjs';
import { hideAround, measureNebulae, showAround } from './nebula-shots.mjs';

const WALL = 120000; // (a wait on the wall's clock, and the cap on one on the scene's: ms)
const CLOCK = 30; // (the cap on a wait on the scene's clock: s)
const UP = 600000; // (the wait for the page and its ship: a minute or more in software)
const SLOW = 300000; // (a sector's coming, a trip's end: ms)
const LOAD = { waitUntil: 'domcontentloaded', timeout: 180000 };
const JPG = { type: 'jpeg', quality: 80 };
const KEY = 'tp-universe-where';
const GIANT = 'E:0,0:w4'; // (Tempest: arrival/parks.js's ARRIVAL_ID)
const START_OVER = '.universe-back[title^="The welcome"]'; // (UniversePanel.jsx's "Start over")
const FAR_OUT = 3 * 120000; // (home's step: three sectors out)
export const EVIDENCE = fileURLToPath(new URL('../../docs/superpowers/evidence/endless-universe-lane-4c/', import.meta.url));
// a phone held upright, and its open part flying: main's quiet HUD puts the sheet and the site's nav away, so it's
// under the flight's 56 px bar with the thumbs' three rows over the foot (parks.test.js's quietThumbs; the lane's
// own, before main's HUD, were the sheet's 321 and the thumbs' 336 under a 68 px bar)
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };
const OPENS = { thumbs: { top: 56, sheet: 276 } };

export const seedOf = (where) => JSON.stringify({ v: 1, data: where });
export const FAR_SAVE = seedOf({ sector: [80, 0, 0], at: [10, 0, 0], heading: 0, place: null, t: 1 });
export const NEAR_SAVE = seedOf({ sector: [0, 0, 0], at: [100, 0, 100], heading: 0, place: null, t: 1 });
export const LINK_SAVE = seedOf({ sector: [1, 0, 0], at: [100, 0, 0], heading: 0, place: null, t: 1 });

const near = (a, b, tol) => Math.abs(a - b) <= tol;
const within = (n, tol) => typeof n === 'number' && n <= tol; // (null isn't: null <= 1 holds in JS)
export function whichOpen(rect, wants, tol = 8) {
  if (!rect) return null;
  for (const [name, w] of Object.entries(wants)) if (near(rect.y, w.y, tol) && near(rect.h, w.h, tol) && near(rect.sy, w.sy, tol)) return name;
  return null;
}

const inOpen = ({ x, y }, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
export function outOfOpen({ world, giant, stations, open }) {
  const out = [];
  const { x, y, r } = world;
  if (!(inOpen({ x: x - r, y: y - r }, open) && inOpen({ x: x + r, y: y + r }, open))) out.push('the sun’s disc');
  if (stations.length !== 6) out.push(`${stations.length} stations, not six`);
  else for (const s of stations) if (!inOpen(s, open)) out.push(s.id);
  if (!inOpen(giant, open)) out.push('the giant’s middle');
  return out;
}

export const inUpperHalf = (p, rect) => Boolean(p) && inOpen(p, { ...rect, h: rect.h / 2 });

export function lineProblems(line, { text, secs, tOff } = {}) {
  if (!line) return ['no line'];
  const out = [];
  if (line.text !== text) out.push(`its words are “${line.text}”, not “${text}”`);
  const long = +(line.until - line.from).toFixed(6);
  if (long !== secs) out.push(`it shows for ${long} s, not ${secs}`);
  if (tOff === null) out.push('no time the canvas was last seen hidden');
  else if (tOff !== undefined && line.from < tOff) out.push(`it began at ${line.from} s of the page’s, before the canvas was shown (hidden at ${tOff} s)`);
  return out;
}

// what the page saw of the HUD's prompt while the line was live (lineSeen's watch): the scene fills it on the frame
// after the one that noted the line, so a frame drawn while it's live must say it; with none drawn then (software GL
// under load, a frame past its 6 s), there's nothing to judge; `under`: the first-flight hint was drawn over the prompt
// as it said it (main's quiet HUD puts the two in one band on a desktop: hud.css); `cut`: the prompt's box was
// narrower than the line, which it then ends in an ellipsis (a phone held upright, one line: thumbs.css)
export function promptSaid({ live, seen = false, drawn = false, under = false, cut = false }) {
  if (!live) return { dom: 'over when read', problem: null };
  if (seen && under) return { dom: 'in the HUD’s prompt, under the first-flight hint', problem: 'the first-flight hint lay over it, so it couldn’t be read' };
  if (seen && cut) return { dom: 'in the HUD’s prompt, cut short', problem: 'the HUD’s prompt cut it short, so it couldn’t be read whole' };
  if (seen) return { dom: 'in the HUD’s prompt', problem: null };
  if (drawn) return { dom: 'not in the HUD’s prompt', problem: 'a frame was drawn while it was live, and the HUD’s prompt didn’t say it' };
  return { dom: 'no frame drawn while it was live, so not looked for', problem: null };
}

export function linkProblems(link, r) {
  const out = [];
  if (r.start !== link.start) out.push(`started as ${r.start}, not ${link.start}`);
  if (!r.saved) out.push('no save behind it');
  return out;
}

const clockOf = (p) => p.evaluate(() => window.__universeDebug.state.clock);
export async function capped(p, fn, arg, { clock = CLOCK, wall = WALL } = {}) {
  const c0 = await clockOf(p);
  const t0 = Date.now();
  for (;;) {
    if (await p.evaluate(fn, arg)) return true;
    if ((await clockOf(p)) - c0 > clock || Date.now() - t0 > wall) return false;
    await p.waitForTimeout(500);
  }
}

// (the scene up: the ship, its model and the first minute's plan)
const upNow = () => typeof window.__universe === 'function' && Boolean(window.__universe().ship) && Boolean(window.__universeDebug?.state?.model) && Boolean(window.__universeDebug.first?.plan?.());
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
const shoot = async (p, evidence, name) => {
  mkdirSync(evidence, { recursive: true });
  await p.screenshot({ path: join(evidence, name), ...JPG, timeout: SLOW });
};

// The first minute's line, watched in the page from the look that first finds it (a frame in software can take
// seconds, and the line lasts 6): that look keeps the line, the page's time and the init script's `__glOff`, and each
// look after notes whether the HUD's prompt says it, or a frame was drawn while it was live without it, till one of
// them or till it's over (`key`: this watch's, so a watch before it isn't read); and, the prompt saying it, whether
// the first-flight hint, shown, lies over it (`under`: drawn after it, the hint is on top), and whether the prompt's
// box is narrower than its words (`cut`)
const lineWatch = (key) => {
  const d = window.__universeDebug;
  const now = window.performance.now() / 1000;
  const f = d.renderer.info.render.frame;
  let w = window.__lineWatch;
  if (w?.key !== key) {
    const line = d.first.line();
    if (!line) return false;
    w = window.__lineWatch = { key, line, now, glOff: window.__glOff ?? null, f0: f, seen: false, drawn: false, under: false, cut: false };
  }
  const live = now < w.line.until;
  const prompt = window.document.querySelector('.universe-prompt');
  if (prompt?.textContent === w.line.text) {
    w.seen = true;
    const box = (e) => (e?.getBoundingClientRect && window.getComputedStyle(e).visibility !== 'hidden' ? e.getBoundingClientRect() : null);
    const [a, b] = [box(prompt), box(window.document.querySelector('.universe-hint-fly'))];
    if (a && b?.width && b.height && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) w.under = true;
    if (prompt.scrollWidth > prompt.clientWidth + 1) w.cut = true;
  } else if (live && f !== w.f0) w.drawn = true; // (a frame since the first look, while it's live, and the prompt without it)
  return w.seen || w.drawn || !live;
};

// The first minute's line: waited for (the wall's 120 s), judged, and while it's live, looked for in the HUD's
// prompt (lineWatch, promptSaid). `shown`: the canvas is already shown, so the line's start is judged against the
// init script's last tick that found it hidden, read with the line (tOff)
async function lineSeen(p, { text, secs, waitOn, shown = false }) {
  const key = `${Date.now()}:${Math.random()}`;
  await waitOn(p, lineWatch, key, WALL);
  const w = await p.evaluate((key) => (window.__lineWatch?.key === key ? window.__lineWatch : null), key);
  if (!w) return { line: null, problems: ['no line within 120 s of the wall’s'] };
  const { line, now } = w;
  const tOff = shown ? w.glOff : undefined;
  const problems = lineProblems(line, { text, secs, tOff });
  const { dom, problem } = promptSaid({ ...w, live: now < line.until });
  if (problem) problems.push(`${problem} (live from ${now.toFixed(2)} to ${line.until.toFixed(2)} s of the page’s)`);
  return { line, dom, problems, ...(shown ? { tOff } : {}) };
}

// (the canvas shown: its host's data-gl 'on', the box the route's init script watches; on a page of its own the scene
// comes after the look begins)
const shown = () => window.__universeDebug?.renderer.domElement.parentElement?.dataset.gl === 'on';

// The line on the route's page, from when the canvas could be seen: the host's data-gl waited for to be 'on' first
// (the page's own wait, UP), where the init script's interval clears itself, so `__glOff` is then its last tick that
// found the canvas hidden (read any earlier, it is only where the interval had got to, and a line begun before the
// canvas showed would pass); then the line (lineSeen's 120 s, from the canvas shown)
export async function shownLine(p, { text, secs, waitOn }) {
  if (!(await waitOn(p, shown, null, UP))) return { tOff: null, line: null, problems: ['the canvas was never shown'] };
  return lineSeen(p, { text, secs, waitOn, shown: true });
}

// Tempest on screen: lane 3's rows' point where they hold it, else its place through the map group's frame
// and the page's own camera (as the scene's toScreen does); kept once two frames have it within a pixel
const giantStill = (id) => {
  const d = window.__universeDebug;
  let p = d.places.screen(id);
  if (p) p = { x: p.x, y: p.y, z: p.z, by: 'rows' };
  else {
    const at = d.places.resolve(id)?.at;
    const map = d.planets[0]?.group.parent;
    if (!at || !map) return false;
    const v = map.localToWorld(new d.THREE.Vector3(at[0], at[1], at[2]));
    const z = -v.clone().applyMatrix4(d.camera.matrixWorldInverse).z;
    v.project(d.camera);
    const c = d.renderer.domElement;
    p = { x: ((v.x + 1) / 2) * c.clientWidth, y: ((1 - v.y) / 2) * c.clientHeight, z, by: 'camera' };
  }
  const f = d.renderer.info.render.frame;
  const was = window.__giantWas;
  if (was && was.f !== f && Math.hypot(p.x - was.x, p.y - was.y) < 1) {
    window.__giantStill = { ...p, rect: { ...d.state.rect } };
    return true;
  }
  if (!was || was.f !== f) window.__giantWas = { f, x: p.x, y: p.y };
  return false;
};

// The arrival on a phone held upright, on a page of its own beside the route's: the line looked for in the HUD's
// prompt from when the canvas could be seen (no init script keeps `__glOff` on such a page, so its start isn't judged
// against the canvas, as the route's page's is), then up, the canvas shown, and its open part where the scene's ease
// left it
const phoneUp = () => {
  const d = window.__universeDebug;
  return typeof window.__universe === 'function' && Boolean(window.__universe().ship) && Boolean(d?.state?.model) && Boolean(d.first?.plan?.()) && d.renderer.domElement.parentElement?.dataset.gl === 'on' && d.state.rect === d.state.rectTo;
};
async function phoneArrival({ freshPage, record, waitOn, fail, base, quality, evidence, words }) {
  const p = await freshPage({}, PHONE);
  try {
    await p.goto(`${base}/?universe=on&quality=${quality}#/universe`, LOAD);
    const said = (await waitOn(p, shown, null, UP)) ? await lineSeen(p, { ...words, waitOn }) : { line: null, problems: ['the canvas was never shown'] };
    for (const why of said.problems) fail(`start: on a phone, the line: ${why}`);
    if (!(await waitOn(p, phoneUp, null, UP))) return fail('start: on a phone, the map never came up');
    await p.evaluate(() => window.__universeDebug.farStars.pops()); // (its row's pops counted from here)
    const r = await p.evaluate(
      async ([opens, phone]) => {
        const { cover } = await import('/src/components/universe/flight.js');
        const { ARRIVAL_FRAME, arrivalPark, arrivalShot } = await import('/src/components/universe/arrival/parks.js');
        const d = window.__universeDebug;
        const a = d.first.arrival();
        const s = d.state.ship;
        const c = d.renderer.domElement;
        const view = { w: c.clientWidth, h: c.clientHeight, rect: { ...d.state.rect } };
        const gap = (u, v) => Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z);
        const parkFor = (v) => arrivalPark({ turn: a.turn, near: a.near, view: v }).ship;
        return {
          kind: d.first.plan()?.kind ?? null,
          view,
          inner: [window.innerWidth, window.innerHeight],
          wants: Object.fromEntries(Object.entries(opens).map(([k, o]) => [k, cover({ w: phone.width, h: phone.height, ...o })])),
          off: a ? gap(s, a.ship) : null,
          remade: a ? gap(a.ship, parkFor(view)) : null,
          desk: a ? gap(a.ship, parkFor(ARRIVAL_FRAME)) : null,
          dist: a ? a.dist : null,
          shot: a ? arrivalShot(a, view) : null,
        };
      },
      [OPENS, PHONE.viewport],
    );
    const open = whichOpen(r.view.rect, r.wants);
    const fix = (n) => (n === null ? 'none' : n.toFixed(2));
    if (r.kind !== 'arrival') fail(`start: on a phone, a first visit started as ${r.kind}, not the arrival`);
    if (!open) fail(`start: on a phone, the open part ${JSON.stringify(r.view.rect)} isn’t the thumbs’ under the flight’s bar ${JSON.stringify(r.wants.thumbs)}`);
    if (!within(r.off, 1)) fail(`start: on a phone, the ship is ${fix(r.off)} off its park`);
    if (!within(r.remade, 1) || within(r.desk, 1)) fail(`start: on a phone, the park isn’t the one made again for the measured canvas (${fix(r.remade)} off it, ${fix(r.desk)} off a desktop’s)`);
    const out = r.shot ? outOfOpen(r.shot) : ['the whole arrival: no park'];
    if (out.length) fail(`start: on a phone, outside the open part: ${out.join(', ')}`);
    await shoot(p, evidence, 'arrival-phone.jpg');
    await waitOn(p, () => window.__universeDebug.expanse.loaded().length >= 27, null, SLOW); // (its row once the 3 × 3 × 3 is in)
    console.log(`start     on a phone held upright (${r.view.w} × ${r.view.h}, inner ${r.inner.join(' × ')}): the line ${said.line ? `from ${said.line.from.toFixed(2)} to ${said.line.until.toFixed(2)} s, ${said.dom}` : 'never'}; the open part ${JSON.stringify(r.view.rect)}, ${open ? 'the thumbs’' : 'not the thumbs’'}; the park ${Math.round(r.dist)} off the sun, made again for it (${fix(r.remade)} off, ${fix(r.desk)} off a desktop’s); outside it: ${out.join(', ') || 'nothing'}`);
    await record('start', p);
    return r.view.rect;
  } finally {
    await p.context().close();
  }
}

export async function startArrival({ page, freshPage, record, waitOn, fail, base, quality, evidence = EVIDENCE }) {
  const a = await page.evaluate(async () => {
    const { mapSectorOf } = await import('/src/components/universe/layout.js');
    const d = window.__universeDebug;
    const s = d.state.ship;
    const park = d.first.arrival()?.ship ?? null;
    return { kind: d.first.plan()?.kind ?? null, off: park && Math.hypot(s.x - park.x, s.y - park.y, s.z - park.z), sector: mapSectorOf(s.x, s.y, s.z), sun: Math.round(Math.hypot(s.x, s.y, s.z)) };
  });
  if (a.kind !== 'arrival') fail(`start: a first visit started as ${a.kind}, not the arrival`);
  if (!within(a.off, 1)) fail(`start: the ship is ${a.off === null ? 'with no park' : `${a.off.toFixed(2)} off its park`}`);
  if (a.sector !== 'main') fail(`start: the arrival is in ${a.sector}, not the Core`);
  // the line, from when it could be seen
  const words = await page.evaluate(async () => ({ text: (await import('/src/components/universe/words.js')).ARRIVAL_WORDS.here, secs: (await import('/src/components/universe/arrival/firstMinute.js')).FIRST.line }));
  const said = await shownLine(page, { ...words, waitOn });
  for (const why of said.problems) fail(`start: the line: ${why}`);
  // the crossing, then Tempest named
  const crossing = await capped(page, () => {
    const d = window.__universeDebug;
    const id = d.first.lane();
    return id !== null && d.traffic.groups.some((g) => g.id === id && g.event === 'arrival' && g.alive > 0);
  });
  if (!crossing) fail('start: no crossing flew in front of the home system');
  const lane = await page.evaluate(() => window.__universeDebug.traffic.groups.find((g) => g.id === window.__universeDebug.first.lane()) ?? null);
  const named = await capped(page, (id) => window.__universeDebug.charted.known().some((k) => k.id === id && k.how === 'named'), GIANT);
  if (!named) fail('start: Tempest was never known by name');
  // Tempest on screen, once the camera's still
  const still = await waitOn(page, giantStill, GIANT, WALL);
  const g = still ? await page.evaluate(() => window.__giantStill) : null;
  if (!g) fail('start: Tempest’s place on screen never held still');
  else if (!(g.z > 0) || !inUpperHalf(g, g.rect)) fail(`start: Tempest’s middle is at ${Math.round(g.x)}, ${Math.round(g.y)} (${g.by}), not in the open part’s upper half ${JSON.stringify(g.rect)}`);
  await shoot(page, evidence, 'arrival.jpg');
  const at = g ? `${Math.round(g.x)}, ${Math.round(g.y)} by ${g.by}, ${((g.y - g.rect.y) / g.rect.h).toFixed(2)} down the open part` : 'not found';
  console.log(`start     the arrival ${a.sun} from the sun; the line “${said.line?.text}” ${said.line ? `from ${said.line.from.toFixed(2)} to ${said.line.until.toFixed(2)} s (the canvas last seen hidden at ${said.tOff?.toFixed(2)} s), ${said.dom}` : 'never'}; the crossing ${lane ? `group ${lane.id}, ${lane.alive} flying at t ${lane.t}` : 'never'}; Tempest named: ${named}, on screen at ${at}`);
  await phoneArrival({ freshPage, record, waitOn, fail, base, quality, evidence, words });
}

// A save, a reload of /universe and the page back up: the save as stored, and the plan, the ship and the save the new
// page read
async function saveReload(p, { what, waitOn, fail }) {
  const kept = await p.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    return { ok: d.first.save('check'), off: d.first.offset(), at: [s.x, s.y, s.z], place: window.__universe().place, text: window.localStorage.getItem('tp-universe-where') };
  });
  if (!kept.ok || !kept.text) {
    fail(`resume: ${what}: the save wasn’t written (at ${kept.at.map(Math.round)}, ${kept.place})`);
    return null;
  }
  // (a returning pilot comes back to /universe: at a generated place its id is in the address, and a reload of that
  // is a link, which wins over a save. Replaced as Start over does, unheard by the router, then reloaded)
  await p.evaluate(() => window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/universe`));
  await p.reload(LOAD);
  if (!(await waitOn(p, upNow, null, UP))) {
    fail(`resume: ${what}: the map never came up after the reload`);
    return null;
  }
  await p.evaluate(() => window.__universeDebug.farStars.pops()); // (its row's pops counted from here)
  const back = await p.evaluate(async (text) => {
    const { readWhere, shipOfWhere } = await import('/src/components/universe/arrival/where.js');
    const d = window.__universeDebug;
    const s = d.state.ship;
    const want = shipOfWhere(readWhere(JSON.parse(text).data));
    return { kind: d.first.plan()?.kind ?? null, off: Math.hypot(s.x - want.x, s.y - want.y, s.z - want.z), at: [s.x, s.y, s.z], loaded: '__whereAtLoad' in window ? window.__whereAtLoad : 'unread' };
  }, kept.text);
  if (back.kind !== 'resume') fail(`resume: ${what}: the reload started as ${back.kind}, not a resume (the save it read: ${back.loaded})`);
  return { kept, back };
}
const settledNow = () => window.__universeDebug.first.plan()?.settled != null;
const loaded27 = () => window.__universeDebug.expanse.loaded().length >= 27; // (a row taken once the 3 × 3 × 3 is in, as lane 2's start's is)

// half a system's span in, between its planets, where here() names the system: E:1,0's first that does, of five
async function betweenPlanets(p, { waitOn, fail }) {
  for (let n = 0; n < 5; n++) {
    const id = `E:1,0:${n}`;
    let sys;
    try {
      sys = await toSystem(p, id, { inside: true, timeout: SLOW });
    } catch (e) {
      fail(`resume: ${id}: ${firstLine(e)}`);
      return null;
    }
    if (!(await waitOn(p, (id) => window.__universeDebug.expanse.built().has(id), id, SLOW))) {
      fail(`resume: ${id} was never built`);
      return null;
    }
    if (await waitOn(p, (id) => window.__universe().place === id, id, 30000)) return sys;
    console.log(`resume    ${id}: half its span in is ${await p.evaluate(() => window.__universe().place)}, not the system: the next`);
  }
  fail('resume: none of E:1,0’s first five systems has room between its planets');
  return null;
}

// A ship flying, the page is quiet: no side panel, its card on the flight menu's Map tab. The menu opened
// (Escape, once the scene has nothing to back out of: pressed only while it's shut, as again it shuts) and
// that tab picked; whether its card came. Offline the open menu holds the scene still, so it's opened last.
export async function menuCard(p, { waitOn }) {
  const open = () => Boolean(window.document.querySelector('.hud-pause'));
  for (let i = 0; i < 3 && !(await p.evaluate(open)); i++) {
    await p.keyboard.press('Escape');
    await waitOn(p, open, null, 30000);
  }
  const tab = p.locator('.hud-pause [role="tab"][data-tab="map"]');
  if (!(await tab.waitFor({ timeout: 30000 }).then(() => true, () => false))) return false;
  await tab.click();
  return waitOn(p, () => Boolean(window.document.querySelector('.hud-pause .universe-panel')), null, 60000);
}

// Start over, on the panel: beside the map, or with a ship flying (main's quiet HUD puts the panel away) on the
// flight menu's Map tab, opened for it
const startOverIn = (sel) => Boolean(window.document.querySelector(sel));
export async function startOverShown(p, { waitOn, menuCard }) {
  if (await p.evaluate(startOverIn, START_OVER)) return true;
  if (!(await menuCard(p))) return false;
  return waitOn(p, startOverIn, START_OVER, 60000);
}

export async function resumeStep({ quiet, freshPage, record, waitOn, menuCard, fail, base, quality, evidence = EVIDENCE }) {
  await quiet();
  const p = await freshPage();
  await p.addInitScript((key) => {
    if (window.location.protocol !== 'about:') window.__whereAtLoad = window.localStorage.getItem(key); // (the save the page started with)
  }, KEY);
  let saved = null;
  const rounds = async () => {
    await p.goto(`${base}/?quality=${quality}#/universe`, LOAD);
    if (!(await waitOn(p, upNow, null, UP))) return fail('resume: the map never came up');
    // 1. between the planets
    const sys = await betweenPlanets(p, { waitOn, fail });
    if (!sys) return;
    const one = await saveReload(p, { what: sys.id, waitOn, fail });
    if (!one) return;
    saved = one.kept.text;
    if (!within(one.back.off, 1)) fail(`resume: ${sys.id}: resumed ${one.back.off.toFixed(2)} off the save`);
    const words = await p.evaluate(async (name) => ({ text: (await import('/src/components/universe/words.js')).ARRIVAL_WORDS.back(name), secs: (await import('/src/components/universe/arrival/firstMinute.js')).FIRST.line }), sys.name);
    const said = await lineSeen(p, { ...words, waitOn });
    for (const why of said.problems) fail(`resume: ${sys.id}: the line: ${why}`);
    if (!(await capped(p, settledNow))) fail(`resume: ${sys.id}: never settled`);
    const r1 = await p.evaluate((at) => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      return { settled: d.first.plan().settled, moved: Math.hypot(s.x - at[0], s.y - at[1], s.z - at[2]), crossing: d.traffic.groups.some((g) => g.event === 'arrival') };
    }, one.back.at);
    if (r1.settled !== 'kept' || !within(r1.moved, 1)) fail(`resume: ${sys.id}: settled ${r1.settled}, ${r1.moved.toFixed(2)} from where it resumed (want kept, never moved)`);
    if (r1.crossing) fail(`resume: ${sys.id}: a crossing flew for a returning pilot`);
    await shoot(p, evidence, 'resume.jpg');
    console.log(`resume    ${sys.id} (${sys.name}), half its span in: resumed ${one.back.off.toFixed(2)} off the save, ${r1.settled}, ${r1.moved.toFixed(2)} moved since, no crossing; the line “${said.line?.text}”, ${said.dom}`);
    await record('resume', p);
    // 2. at its first planet
    const planet = `${sys.id}:0`;
    if (!(await p.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), planet))) return fail(`resume: ${planet} wouldn’t go`);
    const there = (id) => window.__universe().place === id && !window.__universeDebug.state.jump && !window.__universeDebug.state.auto;
    if (!(await waitOn(p, there, planet, SLOW))) return fail(`resume: never at ${planet}`);
    const two = await saveReload(p, { what: planet, waitOn, fail });
    if (!two) return;
    saved = two.kept.text;
    const place = JSON.parse(saved).data.place;
    if (place !== planet) fail(`resume: ${planet}: the save names ${place}, not the planet`);
    if (!(await capped(p, settledNow))) fail(`resume: ${planet}: never settled`);
    if (!(await waitOn(p, (id) => window.__universe().place === id, planet, WALL))) fail(`resume: ${planet}: the place is ${await p.evaluate(() => window.__universe().place)}, not the planet, once settled`);
    const r2 = await p.evaluate(() => ({ settled: window.__universeDebug.first.plan().settled, off: window.__universeDebug.first.offset() }));
    const by = r2.off && Math.hypot(...r2.off.map((v, i) => v - two.kept.off[i]));
    if (r2.settled !== 'moved' || !within(by, 1)) fail(`resume: ${planet}: settled ${r2.settled}, the offset from it ${r2.off?.map(Math.round)} against ${two.kept.off.map(Math.round)} at the save (want moved, within 1)`);
    await shoot(p, evidence, 'resume-planet.jpg');
    console.log(`resume    ${planet}: ${r2.settled}, the pilot’s offset from it ${by?.toFixed(3)} from the save’s (${two.kept.off.map((v) => v.toFixed(1))})`);
    await record('resume', p);
    // 3. Start over
    if (!(await startOverShown(p, { waitOn, menuCard }))) return fail('resume: no Start over on the panel, beside the map or on the flight menu’s Map tab');
    const loaded = p.waitForEvent('load', { timeout: 180000 }).catch(() => null);
    await p.evaluate((sel) => window.document.querySelector(sel).click(), START_OVER).catch(() => null); // (the reload may end the evaluate)
    await loaded;
    const left = await p.evaluate(() => ({ atLoad: '__whereAtLoad' in window ? window.__whereAtLoad : 'unread', now: window.localStorage.getItem('tp-universe-where'), hash: window.location.hash }));
    if (left.atLoad !== null || left.now !== null) fail(`resume: a save was left after Start over (${JSON.stringify(left)})`);
    // (the next visit, a page of its own at /universe: from the front door the reload left, a hash change would have
    // the front door's own move to the universe come after it, and the page made again under the check)
    await p.evaluate(() => window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/universe`));
    await p.reload(LOAD);
    if (!(await waitOn(p, upNow, null, UP))) return fail('resume: the map never came up after Start over');
    await p.evaluate(() => window.__universeDebug.farStars.pops());
    const again = await p.evaluate(() => ({ kind: window.__universeDebug.first.plan()?.kind ?? null, saved: window.__universeDebug.first.saved() }));
    if (again.kind !== 'arrival') fail(`resume: after Start over the universe started as ${again.kind}, not the arrival`);
    await waitOn(p, loaded27, null, SLOW);
    await shoot(p, evidence, 'start-over.jpg');
    console.log(`resume    Start over: ${JSON.stringify(left)} after its reload; then ${again.kind}, the save ${JSON.stringify(again.saved)}`);
    await record('resume', p);
  };
  try {
    await rounds();
  } finally {
    await p.context().close();
  }
  return saved;
}

// Home's press, in the page: the trip watched as it goes, every 250 ms, till home (or the step's end: homeStep
// clears `__homeWatch` however its wait came out)
const homeGo = () => {
  window.__sawJump = false;
  window.__mapAtHome = null;
  clearInterval(window.__homeWatch);
  window.__homeWatch = setInterval(() => {
    const d = window.__universeDebug;
    if (d.state.jump) window.__sawJump = true;
    if (window.__universe().at !== 'home' || d.state.jump) return;
    window.__mapAtHome ??= Boolean(window.document.querySelector('.navmap'));
    clearInterval(window.__homeWatch);
  }, 250);
  window.document.querySelector('.navmap-home').click();
};
// (and the same seen by the step's own wait, which may come first: before lane 2's row opens the map with M)
const homeNow = () => {
  const d = window.__universeDebug;
  if (d.state.jump) window.__sawJump = true;
  const home = window.__universe().at === 'home' && !d.state.jump;
  if (home) window.__mapAtHome ??= Boolean(window.document.querySelector('.navmap'));
  return home;
};

export async function homeStep({ page, step, until, fail, evidence = EVIDENCE }) {
  // (no jump still to come out of, and a trip a step before began, the pick's, called off: the teleport holds)
  if (!(await until(() => !window.__universeDebug.state.jump, null, SLOW))) return fail('home: a jump never ended');
  await page.evaluate((x) => {
    const d = window.__universeDebug;
    Object.assign(d.state, { auto: null, pending: null, then: null, hop: null });
    d.teleport(x, 0, 0, 0, 0);
  }, FAR_OUT);
  if (!(await until(() => window.__universeDebug.expanse.sector() === 'E:3,0' && window.__universeDebug.expanse.loaded().length >= 27, null, SLOW))) return fail('home: E:3,0 never loaded round the ship');
  await page.keyboard.press('m');
  if (!(await until(() => Boolean(window.document.querySelector('.navmap-home')), null, 60000))) return fail('home: no Home on the nav map 360,000 out');
  let r;
  try {
    r = await step('home', homeGo, homeNow);
  } finally {
    await page.evaluate(() => clearInterval(window.__homeWatch)).catch(() => {}); // (no watch left on the route's page)
  }
  if (!r) return;
  const seen = await page.evaluate(() => ({ jump: window.__sawJump === true, open: window.__mapAtHome ?? null }));
  if (!seen.jump) fail('home: the trip home wasn’t the jump');
  if (seen.open !== false) fail(`home: the nav map ${seen.open ? 'was still open' : 'was never looked at'} as the ship came home`);
  await until(() => !window.document.querySelector('.hyperspace-canvas'), null, WALL); // (the shot once the site's jump has played out over the map)
  await shoot(page, evidence, 'home.jpg');
  console.log(`home      one press from ${FAR_OUT.toLocaleString('en-GB')} out: ${seen.jump ? 'the jump' : 'not the jump'} home, the nav map ${seen.open ? 'open' : 'closed'} as it came`);
}

const MINI = [
  { save: FAR_SAVE, sel: '.universe-flat .minimap-ship[data-edge]', miss: 'a ship left 9.6 million out isn’t on the flat map pinned to its edge', said: '9.6 million out, pinned to its edge' },
  { save: NEAR_SAVE, sel: '.universe-flat .minimap-ship:not([data-edge])', miss: 'a ship left by home isn’t on the flat map, unpinned', said: 'by home, on it unpinned', shot: 'mini.jpg' },
];
export async function miniStep({ freshPage, quiet, waitOn, base, quality, fail, evidence = EVIDENCE }) {
  await quiet();
  const said = [];
  for (const m of MINI) {
    const p = await freshPage({ 'tp-3d': 'off', [KEY]: m.save });
    try {
      await p.goto(`${base}/?quality=${quality}#/universe`, LOAD);
      if (!(await waitOn(p, (sel) => Boolean(window.document.querySelector(sel)), m.sel, WALL))) {
        fail(`mini: ${m.miss}`);
        continue;
      }
      said.push(m.said);
      if (m.shot) await shoot(p, evidence, m.shot);
    } finally {
      await p.context().close();
    }
  }
  console.log(`mini      with 3D off, the saved ship on the flat map: ${said.join('; ') || 'never'}; map: —`);
}

const LINKS = [
  { id: 'marvel', start: 'sel', there: (id) => window.__universe().at === id },
  {
    id: 'aurelia',
    start: 'link',
    there: (id) => {
      const d = window.__universeDebug;
      const w = d.wonders.find((x) => x.id === id);
      const s = d.state.ship;
      return Boolean(w && s) && Math.hypot(s.x - w.at[0], s.y - w.at[1], s.z - w.at[2]) <= w.reach + 20;
    },
  },
  {
    id: 'E:1,0:0:0',
    start: 'link',
    there: (id) => window.__universe().place === id,
    // (its card: a ship flying, the side panel is put away, so it's on the flight menu's Map tab, as lane 3's `link` reads it)
    card: (id) => {
      const d = window.__universeDebug.places.resolve(id);
      return Boolean(d) && window.document.querySelector('.hud-pause .universe-panel .universe-title')?.textContent === d.name;
    },
  },
];
export async function linkWithSave({ freshPage, quiet, waitOn, menuCard, base, quality, fail, saved = null }) {
  await quiet();
  for (const link of LINKS) {
    const p = await freshPage({ [KEY]: saved ?? LINK_SAVE });
    const what = `link: /universe/${link.id} with a save`;
    try {
      await p.goto(`${base}/?quality=${quality}#/universe/${link.id}`, LOAD);
      if (!(await waitOn(p, upNow, null, UP))) {
        fail(`${what}: the map never came up`);
        continue;
      }
      if (!(await waitOn(p, link.there, link.id, SLOW))) {
        fail(`${what}: never there`);
        continue;
      }
      const r = await p.evaluate(() => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        return { start: d.first.plan()?.kind ?? null, saved: Boolean(d.first.saved()), at: [s.x, s.y, s.z].map(Math.round), place: window.__universe().place, parked: window.__universe().at };
      });
      const problems = linkProblems(link, r);
      for (const why of problems) fail(`${what}: ${why}`);
      // (the menu opened last: offline it holds the scene still)
      let card = '';
      if (link.card) {
        if (!(await menuCard(p))) fail(`${what}: no card (the flight menu’s Map tab never came)`);
        else if (!(await waitOn(p, link.card, link.id, 60000))) fail(`${what}: no card for it on the flight menu’s Map tab`);
        else card = ', its card on the flight menu’s Map tab';
      }
      console.log(`link      /universe/${link.id} over a save: ${r.start}, at ${r.at} (${r.parked ?? r.place ?? 'no place'})${problems.length ? '' : ', not resumed'}${card}`);
    } finally {
      await p.context().close();
    }
  }
}

// the route's page, still at the arrival it started at: shot once
async function shootArrival(page, shots) {
  const still = await page
    .evaluate(() => {
      const d = window.__universeDebug;
      const a = d?.first?.arrival?.();
      const s = d?.state?.ship;
      return Boolean(a && s && window.__universe?.().start === 'arrival' && Math.hypot(s.x - a.ship.x, s.y - a.ship.y, s.z - a.ship.z) < 1);
    })
    .catch(() => false);
  if (!still) return false;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, 'arrival-first.jpg'), type: 'jpeg', quality: 80 });
  console.log('arrival   shot at the arrival, as the route started (arrival-first.jpg)');
  return true;
}

export async function portalStep({ page = null, freshPage, quiet, record, base, quality, fail, shots }) {
  if (page) await shootArrival(page, shots);
  await quiet(); // (the route's own page parked: one scene drawn at a time)
  const p = await freshPage({ 'tp-universe-ship': '"cruiser"' });
  await p.addInitScript(() => window.sessionStorage.setItem('tp-arrive-sector', JSON.stringify({ sector: 'rickmorty', at: Date.now() + 600000 })));
  const t0 = Date.now();
  try {
    await p.goto(`${base}/?quality=${quality}#/universe`, { waitUntil: 'domcontentloaded', timeout: 180000 });
    const up = await p
      .waitForFunction(() => typeof window.__universe === 'function' && window.__universe().ship && window.__universeDebug?.state?.model, null, { timeout: UP, polling: 500 })
      .then(() => true)
      .catch(() => false);
    if (!up) return fail(`portal: the ship never came (${(await p.evaluate(() => Boolean(window.__universeDebug)).catch(() => false)) ? 'the scene is up' : 'no scene: it threw as it was made?'})`);
    const kind = await p.evaluate(() => window.__universeDebug.first.plan()?.kind ?? null);
    if (kind !== 'arrival') fail(`portal: started as ${kind}, not the arrival`);
    await p.evaluate(async () => {
      window.__mapSectorOf = (await import('/src/components/universe/layout.js')).mapSectorOf;
    });
    // (in his dimension, the line and the crossing watched all the while)
    let gave = true;
    let there = false;
    const until = Date.now() + WALL;
    while (Date.now() < until) {
      const r = await p.evaluate(() => {
        const d = window.__universeDebug;
        const s = d.state.ship;
        return { there: Boolean(s) && window.__mapSectorOf(s.x, s.y, s.z) === 'rickmorty', line: d.first.line(), lane: d.first.lane() };
      });
      if (r.line || r.lane) gave = false;
      if (r.there) {
        there = true;
        break;
      }
      await p.waitForTimeout(500);
    }
    const wall = Math.round((Date.now() - t0) / 1000);
    const at = await p.evaluate(() => {
      const s = window.__universeDebug.state.ship;
      return [s.x, s.y, s.z].map(Math.round);
    });
    mkdirSync(shots, { recursive: true });
    await p.screenshot({ path: join(shots, 'portal.jpg'), type: 'jpeg', quality: 80 });
    await record('portal', p);
    if (!there) return fail(`portal: the cruiser never came out in Rick’s dimension (at ${at})`);
    const after = await p.evaluate(() => ({ line: window.__universeDebug.first.line(), lane: window.__universeDebug.first.lane() }));
    if (!gave || after.line || after.lane) return fail(`portal: the arrival didn’t give way (${JSON.stringify(after)})`);
    console.log(`portal    the cruiser out in Rick’s dimension at ${at}, ${wall} s of the wall’s from the page’s start; no line, no crossing`);
    return { at, wall };
  } finally {
    await p.context().close();
  }
}

// the nebula step's page: 1280 × 720 as the route's, the scene's clock held still (nebula-check.mjs's context)
const NEBULA_PAGE = { reducedMotion: 'reduce' };

export const nebulaRow = ({ parallax, roll, inside } = {}) => ({
  parallax: parallax ? { predicted: parallax.predicted, measured: parallax.measured } : null,
  roll: roll ? { stars: roll.turn, cloud: roll.cloud } : null,
  inside: inside ? inside.share : null,
});

export async function nebulaStep({ freshPage, quiet, record, waitOn, fail, base, quality, evidence = EVIDENCE, measure = measureNebulae }) {
  await quiet(); // (the route's own page parked: one scene drawn at a time)
  const p = await freshPage({}, NEBULA_PAGE);
  await p.addInitScript(() => (window.__tpKeepFrames = true)); // (its frames kept readable, as nebula-check.mjs's)
  try {
    await p.goto(`${base}/?quality=${quality}#/universe`, LOAD);
    if (!(await waitOn(p, upNow, null, UP))) return fail('nebula: the map never came up');
    if (!(await waitOn(p, shown, null, UP))) return fail('nebula: the canvas was never shown');
    await p.waitForTimeout(2000); // (as nebula-check.mjs waits before its first shot)
    await p.evaluate(() => window.__universeDebug.farStars.pops()); // (its row's pops counted from here)
    await hideAround(p);
    const m = await measure(p, { width: 1280, height: 720, verdict: (name, ok, detail) => ok || fail(`nebula: ${name} ${JSON.stringify(detail)}`) });
    await showAround(p);
    await shoot(p, evidence, 'nebula.jpg');
    const row = nebulaRow(m);
    console.log(`nebula    lane 1’s three: ${Object.entries(m).map(([k, { ok, ...v }]) => `${k} ${ok ? 'ok' : 'FAIL'} ${JSON.stringify(v)}`).join('; ')}`);
    await record('nebula', p, row);
  } finally {
    await p.context().close();
  }
}
