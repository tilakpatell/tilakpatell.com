/* global window, document, getComputedStyle */
// The six home stations (scripts/stations-ux-shots.mjs: the surfaces home-approach and home-inside, two visits a
// station, as scripts/home-inside-check.mjs lands): the station ahead from afar and at the edge of the dock's reach,
// parked by it (the map's `home.at`, put again as the stations go round the sun), its place card scrolled, the dock's
// own press by the hands in use (and the card's dock button), the way in asked, the seal, the lift, out on foot; then
// each room stood in (the dock's `put`: a walk across a bay drawn in software takes minutes), the lobby's directory,
// the list of things to do at its board and by its key anywhere, someone of the cast, each use spot, an exhibit's
// card, your own eyes and what Esc does there, the screen, the menu, by the ship, R from far off and the page, back
// to the ship and the launch. A second visit keeps the way set to the page: the way asked so, the dive to the page,
// and the page's “Walk the station”. Every key the guide gives a home station (src/components/guide/pages.js's
// HOME_STATION_KEYS) is pressed where it says it works, and whether it did is written down.
//
// Not driven: flying into the mouth by hand and crashing into the station's body (no check flies a ship by hand;
// scripts/home-stations-shots.mjs presses at a speed, which the surface refused shoots as the hard landing).

const A = 'home-approach';
const I = 'home-inside';

// parked by the station, put again as it goes round the sun; `off` map units further out along x and z
const parkBy = (ctx, station, off = 6) =>
  ctx.until(
    ([id, off]) => {
      const d = window.__universeDebug;
      const at = d.home.at(id);
      if (!at || !d.state.ship) return false;
      d.state.ship.speed = 0;
      d.teleport(at[0] + off, at[1], at[2] + off);
      return off > 6 || d.state.at === id;
    },
    [station, off],
    120000,
  );
// a visible button or link named so pressed (a click, as the page takes it from any hand); its words, or null
const clickNamed = (page, re) =>
  page.evaluate((src) => {
    const b = [...document.querySelectorAll('button, a')].find((x) => new RegExp(src, 'i').test(x.innerText) && x.getBoundingClientRect().width > 0 && !x.disabled);
    if (!b) return null;
    b.click();
    return b.innerText.trim();
  }, re.source);
// where the station is on the screen, measured not judged: the station's group (the object the map places at
// `home.at`) boxed in the world, its eight corners projected by the map's camera; its box in pixels, the share of the
// frame it fills, the share of it inside the frame, and the share of it under a visible panel (the side panel, the
// card, a sheet). Corners behind the camera make it `behind`.
const whereOnScreen = (page, id) =>
  page.evaluate((id) => {
    const d = window.__universeDebug;
    const { THREE, camera, scene } = d;
    const at = d.home.at(id);
    if (!at || !THREE) return null;
    const p = new THREE.Vector3(...at);
    let group = null;
    scene.traverse((o) => {
      if (!group && o.children?.length && o.position.distanceTo(p) < 1e-4 && o.parent) group = o;
    });
    if (!group) return { found: false };
    // (only what is drawn: a part made invisible, or not yet made, is no part of the picture)
    const box = new THREE.Box3();
    let drawn = 0;
    group.traverseVisible((o) => {
      if (o.isMesh || o.isPoints || o.isSprite) {
        box.expandByObject(o);
        drawn++;
      }
    });
    if (box.isEmpty()) return { found: true, drawn: 0 };
    // (a camera inside the box, or a corner behind it, makes the eight corners' projection meaningless: said so)
    const eye = new THREE.Vector3();
    camera.getWorldPosition(eye);
    if (box.containsPoint(eye)) return { found: true, drawn, encloses: true };
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.updateMatrixWorld();
    let behind = 0;
    const xs = [];
    const ys = [];
    for (let i = 0; i < 8; i++) {
      const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
      if (v.z > 1) behind++;
      xs.push(((v.x + 1) / 2) * w);
      ys.push(((1 - v.y) / 2) * h);
    }
    if (behind === 8) return { found: true, drawn, behind: true };
    if (behind > 0) return { found: true, drawn, behind: `${behind} of 8 corners behind the camera: not projected` };
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const area = Math.max(1, (x1 - x0) * (y1 - y0));
    const cx = [Math.max(0, x0), Math.min(w, x1)];
    const cy = [Math.max(0, y0), Math.min(h, y1)];
    const inside = Math.max(0, cx[1] - cx[0]) * Math.max(0, cy[1] - cy[0]);
    const panels = [...document.querySelectorAll('.universe-panel, .stall-dialog, .home-card, .home-use, .home-do-list, [role=dialog]')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    // (under a panel: the box's inside part sampled on a 40 × 40 grid, a cell under any panel's rectangle)
    let under = 0;
    let cells = 0;
    for (let i = 0; i < 40; i++)
      for (let k = 0; k < 40; k++) {
        const x = cx[0] + ((i + 0.5) / 40) * (cx[1] - cx[0]);
        const y = cy[0] + ((k + 0.5) / 40) * (cy[1] - cy[0]);
        if (cx[1] <= cx[0] || cy[1] <= cy[0]) continue;
        cells++;
        if (panels.some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)) under++;
      }
    const r3 = (v) => Math.round(v * 1000) / 1000;
    return { found: true, drawn, box: [Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0)], fills: r3(inside / (w * h)), inFrame: r3(inside / area), underPanel: cells ? r3(under / cells) : 0 };
  }, id);

// the same moment with the side panel hidden by its own button (“Hide the panel”), shot, and the panel put back
async function bare(ctx, page, station, state) {
  const hid = await page.evaluate(() => {
    const b = document.querySelector('.universe-tuck');
    if (!b || b.getBoundingClientRect().width === 0) return false;
    b.click();
    return true;
  });
  if (!hid) return ctx.absent(A, `${station}-${state}-bare`, 'no “Hide the panel” on the page (the side panel is not up)');
  await ctx.settle(1200);
  await ctx.shot(A, `${station}-${state}-bare`, { where: await whereOnScreen(page, station) });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /show the panel/i.test(x.getAttribute('aria-label') ?? x.title ?? ''))?.click());
  await ctx.settle(900);
}

const phaseOf = (page) => page.evaluate(() => window.__universeDebug.dock.now().phase ?? null);

// the dock's press by the hands, again till its code has come; the number of presses it took
async function pressIn(ctx, page, hands, station, j) {
  let pressed = 0;
  for (let i = 0; i < 40 && !(await phaseOf(page)); i++) {
    await hands.press('board');
    pressed++;
    j?.input(hands.name('board'));
    await ctx.settle(1500);
    if (!(await phaseOf(page))) await parkBy(ctx, station);
  }
  if (!(await phaseOf(page))) throw new Error(`${pressed} presses by ${station} did not start the dock`);
  if (pressed > 1) ctx.note(`${station}: the dock started on press ${pressed} (its code was still coming)`);
  return pressed;
}

// at a skippable moment (the seal, the lift, the blink): each key a visitor might try, and what it did to the phase
async function trySkip(ctx, page, state) {
  const before = await phaseOf(page);
  const tried = {};
  for (const key of ['Enter', 'Space']) {
    const t0 = Date.now();
    await page.keyboard.press(key);
    await ctx.settle(700);
    const now = await phaseOf(page);
    tried[key] = now === before ? 'nothing' : `${before} → ${now} in ${((Date.now() - t0) / 1000).toFixed(1)} s (wall)`;
  }
  ctx.skip(state, before, tried);
}

export async function run(ctx, station) {
  await visitWalk(ctx, station);
  if (ctx.part === 'where') return;
  await ctx.closeAll();
  await visitPage(ctx, station);
  await ctx.closeAll();
  await visitCard(ctx, station);
}

// the place card's own dock button, pressed parked by the station (a visit of its own: on main it leaves the map for
// the station's classic page, so nothing after it in a visit would be at the station). Shot as it is pressed and
// once it has settled, with where the page went.
async function visitCard(ctx, station) {
  const { page } = await ctx.openUniverse({ store: { 'tp-home-way': '"walk"' } });
  if (!(await parkBy(ctx, station))) throw new Error(`never parked by ${station} (the card's visit)`);
  await ctx.settle(3000);
  await parkBy(ctx, station);
  const j = ctx.journey(`${station}: the card's dock button`);
  const pressed = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.universe-panel button')].find((x) => /^(dock|land)\b/i.test(x.innerText.trim()) && x.getBoundingClientRect().width > 0 && !x.disabled);
    if (!b) return null;
    b.click();
    return b.innerText.trim();
  });
  if (!pressed) {
    ctx.absent(A, `${station}-dock-by-card`, 'the place card has no button that docks or lands');
    await ctx.done(j);
    return;
  }
  j.input(pressed);
  const t0 = Date.now();
  await ctx.settle(1500);
  const at = () => page.evaluate(() => ({ hash: window.location.hash, phase: window.__universeDebug?.dock?.now().phase ?? null, view: document.documentElement.dataset.view ?? null }));
  const first = await at();
  await ctx.shot(A, `${station}-dock-by-card`, { pressed, ...first, after: 'about 1.5 s (wall)' });
  await ctx.settle(8000);
  const then = await at();
  j.state(then.phase ?? then.hash);
  await ctx.done(j);
  ctx.note(`${station}: the card's “${pressed}” went to ${then.hash} with the dock ${then.phase ?? 'not running'}, ${((Date.now() - t0) / 1000).toFixed(1)} s (wall) after the press; the prompt beside it lands`);
  if (then.hash !== first.hash || then.phase !== first.phase) await ctx.shot(A, `${station}-dock-by-card-settled`, { pressed, ...then });
}

async function visitWalk(ctx, station) {
  const { page, hands } = await ctx.openUniverse({ store: { 'tp-home-way': '"walk"' } });
  const until = (fn, arg, ms) => ctx.until(fn, arg, ms);
  const phase = () => phaseOf(page);

  // ── the start: the map as it opens, before the ship is put anywhere ──
  await ctx.settle(2000);
  await ctx.shot(A, `${station}-start`, { where: await whereOnScreen(page, station) });
  await bare(ctx, page, station, 'start');

  // ── far, near: the reach found by stepping out from the station till the map no longer says you are at it ──
  if (!(await parkBy(ctx, station))) throw new Error(`never parked by ${station}`);
  await ctx.settle(2000);
  let reach = null;
  for (const off of [20, 40, 80, 160, 320, 640, 1280]) {
    await parkBy(ctx, station, off);
    await ctx.settle(1200);
    if ((await page.evaluate(() => window.__universeDebug.state.at)) !== station) {
      reach = off;
      break;
    }
  }
  if (reach) {
    await parkBy(ctx, station, reach * 5);
    await ctx.settle(2500);
    await ctx.shot(A, `${station}-far`, { off: reach * 5, reach, where: await whereOnScreen(page, station) });
    await bare(ctx, page, station, 'far');
    await parkBy(ctx, station, reach * 0.8);
    await ctx.settle(2500);
    await ctx.shot(A, `${station}-near`, { off: reach * 0.8, reach, at: await page.evaluate(() => window.__universeDebug.state.at), where: await whereOnScreen(page, station) });
    await bare(ctx, page, station, 'near');
  } else for (const s of ['far', 'near']) ctx.absent(A, `${station}-${s}`, 'still “at” the station 1,280 units out on both axes: its reach was not found');

  // ── parked by the bay, its card, scrolled ──
  await parkBy(ctx, station);
  await ctx.settle(3000);
  await parkBy(ctx, station);
  await ctx.shot(A, `${station}-parked`, { where: await whereOnScreen(page, station) });
  await bare(ctx, page, station, 'parked');
  if (ctx.part === 'where') return;
  const scrolled = await page.evaluate(() => {
    const p = document.querySelector('.universe-panel');
    if (!p) return null;
    const box = [p, ...p.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
    if (!box) return { scrolls: false };
    const was = box.scrollHeight;
    box.scrollTop = box.scrollHeight;
    return { scrolls: true, height: was, shown: box.clientHeight };
  });
  if (ctx.planned(A, `${station}-card-scrolled`)) {
    if (scrolled?.scrolls) {
      await ctx.settle(800);
      await ctx.shot(A, `${station}-card-scrolled`, scrolled);
    } else ctx.absent(A, `${station}-card-scrolled`, scrolled ? 'the place card does not scroll at this size' : 'no place card on the page');
  }

  const j = ctx.journey(`${station}: parked to on foot`);
  j.state('parked');
  if (!(await phase())) await pressIn(ctx, page, hands, station, j);

  // ── the way asked as the ship runs in ──
  const asked = await until(() => Boolean(document.querySelector('.home-way')) || window.__universeDebug.dock.now().phase !== 'runIn', null, 180000);
  if (asked && (await page.$('.home-way'))) {
    await ctx.shot(A, `${station}-way-asked`);
    j.read('the way in');
  } else ctx.absent(A, `${station}-way-asked`, `the way in was never shown during the run in (phase now ${await phase()})`);

  // ── the seal and the lift (Projects lands in its own hangar: neither), and what a key does to them ──
  for (const p of ['seal', 'lift']) {
    if (ctx.knownAbsent(A, `${station}-${p}`)) continue;
    if (await until((p) => ['inside', p].includes(window.__universeDebug.dock.now().phase), p, 600000)) {
      if ((await phase()) === p) {
        j.state(p);
        j.idle(true);
        await ctx.shot(A, `${station}-${p}`);
        await trySkip(ctx, page, `${station}-${p}`);
      } else ctx.absent(A, `${station}-${p}`, `the dock went to inside without a ${p}`);
    } else ctx.absent(A, `${station}-${p}`, `no ${p} within ten minutes (phase ${await phase()})`);
  }
  if (!(await until(() => window.__universeDebug.dock.now().phase === 'inside', null, 900000))) throw new Error(`${station}: never out on foot (${await phase()})`);
  j.idle(false);
  await ctx.settle(2500);
  await ctx.shot(A, `${station}-arrived`);
  j.state('inside');
  await ctx.done(j);

  // ── inside: each room ──
  const me = await page.evaluate(() => window.__universeDebug.dock.now().me);
  const spots = me.spots ?? [];
  const put = async (x, z, yaw) => {
    if (!(await page.evaluate(([x, z, yaw]) => window.__universeDebug.dock.put(x, z, yaw), [x, z, yaw]))) return false;
    await ctx.settle(1800);
    return true;
  };
  const face = (s) => put(s.x, s.z, Math.atan2(-(s.px - s.x), -(s.pz - s.z)));
  for (const r of me.layout.rooms) {
    const b = r.box;
    if (await put((b.x0 + b.x1) / 2, b.z1 - Math.min(3, (b.z1 - b.z0) * 0.2), 0)) await ctx.shot(I, `${station}-room-${r.id}`, { room: r.id, kind: r.kind });
    else ctx.absent(I, `${station}-room-${r.id}`, 'the dock would not stand you in it');
  }

  // ── the lobby's directory, read ──
  const dir = spots.find((s) => s.slot === 'directory');
  if (dir && (await face(dir))) {
    await hands.press('board');
    await ctx.settle(1500);
    await ctx.shot(I, `${station}-directory`, { spot: dir.id });
    if (await ctx.visible('.home-card')) {
      await ctx.sheet(I, `${station}-directory`, '.home-card');
      await hands.press('back');
      await ctx.settle(900);
    }
  } else ctx.absent(I, `${station}-directory`, 'no directory among the station’s spots');

  // ── the list of things to do: at the lobby's board, then by its key away from it ──
  const board = spots.find((s) => /board|todo|do-board/.test(`${s.slot ?? ''} ${s.id}`));
  if (board && (await face(board))) {
    await hands.press('board');
    await ctx.settle(1500);
    if (await ctx.visible('.home-do-list')) {
      await ctx.shot(I, `${station}-todo`, { spot: board.id });
      await ctx.sheet(I, `${station}-todo`, '.home-do-list');
      await hands.press('back');
      await ctx.settle(900);
      if (await ctx.visible('.home-do-list')) ctx.lie(`${station}-todo`, hands.name('back'), 'the list stayed open');
    } else ctx.absent(I, `${station}-todo`, `${hands.name('board')} at the board (${board.id}) opened no list`);
  } else ctx.absent(I, `${station}-todo`, 'no board among the station’s spots');
  const far = me.layout.rooms.find((r) => !['bay', 'lobby'].includes(r.id)) ?? me.layout.rooms[0];
  await put((far.box.x0 + far.box.x1) / 2, (far.box.z0 + far.box.z1) / 2, 0);
  await hands.press('list');
  await ctx.settle(1200);
  if (await ctx.visible('.home-do-list')) {
    await ctx.shot(I, `${station}-todo-anywhere`, { room: far.id, by: hands.name('list') });
    await hands.press('list');
    await ctx.settle(900);
    if (await ctx.visible('.home-do-list')) ctx.lie(`${station}-todo-anywhere`, hands.name('list'), 'the list stayed open on its own key');
  } else ctx.absent(I, `${station}-todo-anywhere`, `${hands.name('list')} in the ${far.id} opened no list`);
  if (ctx.planned(I, `${station}-todo-done`)) ctx.absent(I, `${station}-todo-done`, 'every row done and the prize paid is scripts/home-do-check.mjs’s walk (lamps and sheets a row each); not repeated here');

  // ── someone of the cast: their prompt, then the press and their line ──
  const who = me.folk?.people?.find((p) => p.talk !== false) ?? null;
  if (who && (await put(who.x + Math.sin(who.yaw) * 1.7, who.z + Math.cos(who.yaw) * 1.7, who.yaw))) {
    await ctx.settle(1500);
    await hands.press('board');
    await page.waitForSelector('.home-say span', { timeout: 20000 }).catch(() => {});
    await ctx.shot(I, `${station}-talk`, { who: who.who });
  } else ctx.absent(I, `${station}-talk`, who ? `no standing before ${who.who}` : 'nobody of the cast is in the station');

  // ── each use spot: stood facing it, the press, what follows ──
  const uses = spots.filter((s) => s.kind === 'use');
  if (!uses.length) ctx.absent(I, `${station}-use`, 'the station has no use spot');
  for (const s of uses) {
    if (!(await face(s))) {
      ctx.absent(I, `${station}-use-${s.use}`, 'no standing at its spot');
      continue;
    }
    await hands.press('board');
    await ctx.settle(2200);
    await ctx.shot(I, `${station}-use-${s.use}`, { use: s.use, sign: s.sign ?? null });
    if (await ctx.visible('.home-use')) {
      await ctx.sheet(I, `${station}-use-${s.use}`, '.home-use');
      await hands.press('back');
      await ctx.settle(900);
      if (await ctx.visible('.home-use')) ctx.lie(`${station}-use-${s.use}`, hands.name('back'), 'the sheet stayed open');
    }
  }

  // ── an exhibit's card: the first read spot that is not the directory, faced and pressed ──
  const card = spots.find((s) => s.kind === 'read' && s.slot !== 'directory');
  if (card && (await face(card))) {
    await hands.press('board');
    await ctx.settle(1500);
    if (await ctx.visible('.home-card')) {
      await ctx.shot(I, `${station}-card`, { slot: card.slot });
      await ctx.sheet(I, `${station}-card`, '.home-card');
      await hands.press('back');
      await ctx.settle(900);
      if (await ctx.visible('.home-card')) ctx.lie(`${station}-card`, hands.name('back'), 'the card stayed open');
    } else ctx.absent(I, `${station}-card`, `${hands.name('board')} at ${card.slot} opened no card`);
  } else ctx.absent(I, `${station}-card`, 'no exhibit among the station’s spots');

  // ── your own eyes (P), and Esc: what it does, step by step ──
  await put((me.layout.rooms[0].box.x0 + me.layout.rooms[0].box.x1) / 2, (me.layout.rooms[0].box.z0 + me.layout.rooms[0].box.z1) / 2, 0);
  await hands.press('view');
  await ctx.settle(1500);
  if (!ctx.view.touch) await page.mouse.click(ctx.view.width / 2, ctx.view.height / 2).catch(() => {});
  await ctx.settle(800);
  const lock = () => page.evaluate(() => ({ locked: Boolean(document.pointerLockElement), dialog: [...document.querySelectorAll('[role=dialog], .hud-pause, .universe-pause')].some((e) => e.getBoundingClientRect().width > 0), phase: window.__universeDebug.dock.now().phase }));
  await ctx.shot(I, `${station}-first-person`, { esc0: await lock() });
  const esc = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await ctx.settle(900);
    esc.push(await lock());
  }
  ctx.esc(`${station}-first-person`, esc);
  if (esc.at(-1).dialog) {
    await page.keyboard.press('Escape');
    await ctx.settle(900);
  }
  await hands.press('view');
  await ctx.settle(900);

  // ── the menu, from inside: Leave the station? ──
  await hands.press('menu');
  await ctx.settle(1500);
  const leave = await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /leave the station/i.test(x.innerText) && x.getBoundingClientRect().width > 0)?.innerText.trim() ?? null);
  if (leave) await ctx.shot(I, `${station}-leave-menu`, { leave });
  else ctx.absent(I, `${station}-leave-menu`, `the menu (${hands.name('menu')}) inside a home station has no Leave the station`);
  await hands.press('menu');
  await ctx.settle(1000);

  // ── the screen: its prompt; then by the ship: its prompt ──
  const screen = spots.find((s) => s.kind === 'page');
  if (screen && (await face(screen))) await ctx.shot(I, `${station}-screen`);
  else ctx.absent(I, `${station}-screen`, 'no screen among the station’s spots');
  const by = me.boardAt;
  if (by && (await put(by.x, by.z, by.yaw ?? 0))) await ctx.shot(I, `${station}-by-the-ship`, { boardAt: by });
  else ctx.absent(I, `${station}-by-the-ship`, by ? 'no standing by the ship' : 'the dock says no place to board from');

  // ── R from far off (by the ship): the blink, the walk, the dolly, a walking key pressed during it, then the page ──
  const p = ctx.journey(`${station}: R from by the ship to the page`);
  await hands.press('screen');
  p.input(hands.name('screen'));
  await ctx.settle(1500);
  await ctx.shot(I, `${station}-r-far`, { phase: await phase() });
  await page.keyboard.down('w');
  await ctx.settle(1200);
  await page.keyboard.up('w');
  const walkTook = await phase();
  if (await until(() => window.__universeDebug.dock.now().phase === 'page', null, 600000)) {
    await until(() => [...document.querySelectorAll('button')].some((x) => /back to the ship/i.test(x.innerText) && x.getBoundingClientRect().width > 0), null, 120000);
    await ctx.settle(1500);
    p.state('page');
    await ctx.shot(I, `${station}-page`, { wDuring: walkTook });
    await ctx.done(p);
    const b = ctx.journey(`${station}: the page back to flying`);
    const back = await clickNamed(page, /back to the ship/i);
    b.input(back ?? 'none');
    if (back && (await until(() => ['vent', 'launch'].includes(window.__universeDebug.dock.now().phase), null, 300000))) {
      await ctx.shot(I, `${station}-back`);
      b.state('vent');
      b.idle(true);
      await trySkip(ctx, page, `${station}-back`);
      if (await until(() => window.__universeDebug.dock.now().phase === 'launch' || !window.__universeDebug.dock.now().phase, null, 300000)) await ctx.shot(I, `${station}-launch`);
      else ctx.absent(I, `${station}-launch`, 'never launched from the bay');
      await until(() => !window.__universeDebug.dock.now().phase, null, 300000);
      b.idle(false);
      b.state('flying');
    } else {
      ctx.absent(I, `${station}-back`, back ? 'the way back started no vent' : 'no “Back to the ship” on the page’s card');
      ctx.absent(I, `${station}-launch`, 'never back in the bay');
    }
    await ctx.done(b);
  } else {
    await ctx.done(p);
    for (const s of ['page', 'back', 'launch']) ctx.absent(I, `${station}-${s}`, `${hands.name('screen')} did not take you to the page (phase ${await phase()})`);
  }
}

// the second visit: the way kept as the page; asked so, the dive to the page, “Walk the station” from its card
async function visitPage(ctx, station) {
  const { page, hands } = await ctx.openUniverse({ store: { 'tp-home-way': '"page"' } });
  const j = ctx.journey(`${station}: parked to the page, the way kept`);
  if (!(await parkBy(ctx, station))) throw new Error(`never parked by ${station} (second visit)`);
  await ctx.settle(3000);
  await pressIn(ctx, page, hands, station, j);
  if ((await ctx.until(() => Boolean(document.querySelector('.home-way')) || window.__universeDebug.dock.now().phase !== 'runIn', null, 180000)) && (await page.$('.home-way'))) await ctx.shot(A, `${station}-way-asked-kept`);
  else ctx.absent(A, `${station}-way-asked-kept`, `the way in was not shown with the page kept (phase ${await phaseOf(page)})`);
  if (await ctx.until(() => window.__universeDebug.dock.now().phase === 'page', null, 600000)) {
    // (the page's card, once it is up: the dive's last frame is blank till then)
    await ctx.until(() => [...document.querySelectorAll('button')].some((x) => /walk the station/i.test(x.innerText) && x.getBoundingClientRect().width > 0), null, 120000);
    await ctx.settle(1500);
    j.state('page');
    await ctx.shot(A, `${station}-way-page`);
    await ctx.done(j);
    const w = ctx.journey(`${station}: the page's Walk the station`);
    const walk = await clickNamed(page, /walk the station/i);
    w.input(walk ?? 'none');
    if (walk) {
      await ctx.settle(3000);
      await ctx.shot(I, `${station}-page-walk`, { pressed: walk, phase: await phaseOf(page) });
    } else ctx.absent(I, `${station}-page-walk`, 'no “Walk the station” on the page’s card');
    await ctx.done(w);
  } else {
    await ctx.done(j);
    ctx.absent(A, `${station}-way-page`, `the page never came with its way kept (phase ${await phaseOf(page)})`);
    ctx.absent(I, `${station}-page-walk`, 'never on the page');
  }
  for (const s of ['flown-in', 'crash-dive']) ctx.absent(A, `${station}-${s}`, 'flying a ship by hand into the mouth or the body is driven by no check here (scripts/home-stations-shots.mjs presses at a speed: the surface refused shoots that as the hard landing); for the card, or a hand');
}
