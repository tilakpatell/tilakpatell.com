/* global window, requestAnimationFrame */
// The castle’s staff, stood in a row and photographed (the evidence for
// docs/superpowers/specs/2026-12-03-hogwarts-staff-design.md): every teacher on
// the roster in a lit room, the row from ten metres (does each read as a
// shape before a face?), each one close, and the cloth at arm’s length. It
// starts its own Vite (the development hook is development’s only), goes in
// sorted, enters a room (ROOM, default the Charms classroom), puts the
// figures down in the room’s own frame and points the camera.
//
//   node scripts/hogwarts-staff-shots.mjs [name …]   (all the staff with none named)
//   TIER (default high), VIEW (default 1280x800), ROOM, OUT (default lab/hogwarts/staff)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const STAFF = ['dumbledore', 'mcgonagall', 'snape', 'flitwick', 'sprout', 'lupin', 'sinistra', 'trelawney', 'binns', 'hagrid', 'hooch', 'babbling', 'vector', 'burbage', 'pomfrey', 'pince', 'filch'];
const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const who = named.length ? named : STAFF;
const tier = process.env.TIER ?? 'high';
const [vw, vh] = (process.env.VIEW ?? '1280x800').split('x').map(Number);
const room = process.env.ROOM ?? 'charms';
const out = process.env.OUT ?? 'lab/hogwarts/staff';
mkdirSync(out, { recursive: true });

const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5297);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });
try {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
  ctx.setDefaultNavigationTimeout(240000);
  await ctx.addInitScript((q) => {
    const set = (k, v) => window.localStorage.setItem(k, v);
    set('tp-intro', '1');
    set('tp-3d', 'on');
    set('tp-sound', 'off');
    set('tp-tour', 'skipped');
    set('tp-worlds', JSON.stringify('load'));
    set('tp-software', JSON.stringify('on'));
    set('tp-quality', JSON.stringify(q));
    set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: 'gryffindor', sorted: 1 } }));
    window.__tpNoShaderChecks = true;
  }, tier);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 300)));
  // (CONSOLE=1: every console error and warning the page logs, as it logs them, so a room’s entry can be read for them)
  // (and with ROOMS, the errors counted room by room: the walk ends with a table and fails if any room logged one)
  const consoleErrors = [];
  if (process.env.CONSOLE)
    page.on('console', (m) => {
      if (!['error', 'warning'].includes(m.type())) return;
      if (m.type() === 'error') consoleErrors.push(m.text());
      console.log(`console ${m.type()}: ${m.text().slice(0, 240)}`);
    });
  await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
  await page.evaluate(() => {
    const rt = window.__RUNTIME__;
    rt?.quality?.reset?.();
    rt?.quality?.hold?.(36e5);
  });
  await page.evaluate((id) => window.__HOGWARTS__.room(id), room);
  await page.waitForFunction((id) => window.__HOGWARTS__.state().room === id, room, { timeout: 240000 });
  // (ROOMS=a,b: each room at its spawn and at each of its named views, with the frame’s draws and triangles)
  if (process.env.ROOMS) {
    const counts = [];
    for (const item of process.env.ROOMS.split(',')) {
      // (room@hour: the world’s clock set first, so the teacher whose day it is is in)
      const [id, hour] = item.split('@');
      const before = consoleErrors.length;
      await page.evaluate(() => window.__HOGWARTS__.world.out?.());
      if (hour) await page.evaluate((h) => window.__HOGWARTS__.time(Number(h)), hour);
      await page.evaluate((r) => window.__HOGWARTS__.room(r), id);
      await page.waitForFunction((r) => window.__HOGWARTS__.state().room === r, id, { timeout: 240000 });
      await page.waitForTimeout(9000);
      const poses = await page.evaluate(() => Object.keys(window.__HOGWARTS__.world.rooms.room.poses ?? {}));
      for (const pose of ['spawn', ...poses]) {
        if (pose !== 'spawn') await page.evaluate((n) => window.__HOGWARTS__.view(n), pose);
        await page.waitForTimeout(2500);
        const st = await page.evaluate(() => window.__HOGWARTS__.state());
        await page.screenshot({ path: `${out}/room-${id}-${pose}-${tier}.png` });
        console.log(`${id} ${pose} ${tier} draws ${st.calls} tris ${st.triangles}`);
      }
      counts.push([id, consoleErrors.length - before]);
    }
    if (process.env.CONSOLE) {
      console.log(`\n| room | console errors on entry |\n| --- | --- |\n${counts.map(([id, n]) => `| ${id} | ${n} |`).join('\n')}`);
      if (consoleErrors.length) process.exit(1);
    }
    process.exit(0);
  }
  // (LESSONS=room@hour:lesson,…: the place taken by the room’s own door, a picture as it begins, the lesson’s
  // bot played to the end, a picture, its state and the toasts and achievements the world told)
  if (process.env.LESSONS) {
    await page.evaluate(() => {
      window.__told = [];
    });
    for (const item of process.env.LESSONS.split(',')) {
      const [where, id] = item.split(':');
      const [room, hour] = where.split('@');
      await page.evaluate(() => window.__HOGWARTS__.world.out?.());
      if (hour) await page.evaluate((h) => window.__HOGWARTS__.time(Number(h)), hour);
      await page.evaluate((r) => window.__HOGWARTS__.room(r), room);
      await page.waitForFunction((r) => window.__HOGWARTS__.state().room === r, room, { timeout: 240000 });
      await page.waitForTimeout(6000);
      const verb = await page.evaluate((l) => {
        const d = window.__HOGWARTS__.world.rooms.room.doors.find((x) => x.id === `lesson:${l}`);
        if (!d) return null;
        const v = d.verb;
        d.act();
        return v;
      }, id);
      await page.waitForFunction((l) => window.__HOGWARTS__.lessons()?.id === l, id, { timeout: 60000 });
      // (the eye held over your place, looking down at what is on the desk: the walk’s camera stands behind you)
      await page.evaluate((l) => {
        const H = window.__HOGWARTS__;
        const r = H.world.rooms.room;
        const sp = r.lessons?.[l]?.at;
        if (!sp) return;
        const o = r.group.position;
        const yaw = r.lessons[l].yaw ?? 0;
        const ax = -Math.sin(yaw);
        const az = -Math.cos(yaw);
        H.eye([o.x + sp[0] - ax * 0.3 + 0.35, o.y + sp[1] + 1.35, o.z + sp[2] - az * 0.3], [o.x + sp[0] + ax * 0.8, o.y + sp[1] + 0.6, o.z + sp[2] + az * 0.8]);
      }, id);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/lesson-${id}-start-${tier}.png` });
      let st = null;
      for (let i = 0; i < 600; i++) {
        st = await page.evaluate(() => {
          window.__HOGWARTS__.world.lessons.bot();
          return window.__HOGWARTS__.lessons();
        });
        if (!st || st.done) break;
        await page.waitForTimeout(100);
      }
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${out}/lesson-${id}-end-${tier}.png` });
      const draws = await page.evaluate(() => window.__HOGWARTS__.state());
      console.log(`${room} ${id} verb “${verb}” → ${JSON.stringify(st)} draws ${draws.calls} tris ${draws.triangles}`);
    }
    console.log('school', JSON.stringify(await page.evaluate(() => window.__HOGWARTS__.school())).slice(0, 300));
    process.exit(0);
  }
  // (HALL=1: the high table in the Great Hall instead, the staff sat at it, from the floor below the dais)
  if (process.env.HALL) {
    await page.evaluate(() => window.__HOGWARTS__.room('greatHall'));
    await page.waitForFunction(() => window.__HOGWARTS__.state().room === 'greatHall', null, { timeout: 240000 });
    await page.waitForTimeout(45000);
    const o = await page.evaluate(() => window.__HOGWARTS__.world.rooms.room.group.position.toArray());
    if (process.env.DEBUG)
      console.log(
        await page.evaluate(() => {
          const out = [];
          window.__HOGWARTS__.world.rooms.room.group.traverse((x) => {
            if (!/^hogwarts:/.test(x.name) || x.name.startsWith('hogwarts:window')) return;
            const arm = x.getObjectByName('LeftArm');
            const w = new x.position.constructor();
            out.push(`${x.name} y ${x.position.y.toFixed(2)} arm ${arm ? (arm.getWorldPosition(w).y - x.getWorldPosition(new x.position.constructor()).y).toFixed(2) : '-'}`);
          });
          return out.join('\n');
        }),
      );
    await page.evaluate(([a, l]) => window.__HOGWARTS__.eye(a, l), [[o[0], o[1] + 2.6, o[2] - 16], [o[0], o[1] + 1.4, o[2] - 25]]);
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${out}/high-table.png` });
    await page.evaluate(([a, l]) => window.__HOGWARTS__.eye(a, l), [[o[0] - 3, o[1] + 2.4, o[2] - 21.5], [o[0] - 4.5, o[1] + 1.5, o[2] - 25]]);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/high-table-close.png` });
    console.log(`${out}/high-table.png`);
    process.exit(0);
  }
  // the row: a metre and a bit apart across the room, facing the camera (+z), in the room’s own frame
  const n = await page.evaluate(async (names) => {
    const H = window.__HOGWARTS__;
    const { figure } = await import('/src/components/hogwarts/cast/figures.js');
    const grp = H.world.rooms.room.group;
    const rt = window.__RUNTIME__;
    window.__staff = names.map((name, i) => {
      const f = figure(name, { rt, seed: i + 1 });
      const x = (i - (names.length - 1) / 2) * 1.5;
      f.group.position.set(x, 0, -3.5);
      f.set({ base: null, speed: 0 });
      grp.add(f.group);
      return { name, f, x };
    });
    await Promise.all(window.__staff.map((s) => s.f.ready));
    // (ticked from here on: the room’s own step doesn’t know them)
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      for (const s of window.__staff) s.f.tick(Math.min(0.05, (now - last) / 1000));
      last = now;
      window.__staffTick = requestAnimationFrame(tick);
    };
    tick();
    return window.__staff.filter((s) => s.f.loaded).length;
  }, who);
  console.log(`${n} of ${who.length} stood`);
  if (process.env.DEBUG)
    console.log(
      JSON.stringify(
        await page.evaluate(async () => {
          const { fitOf } = await import('/src/components/hogwarts/cast/dress.js');
          const r = (v) => Math.round(v * 100) / 100;
          return window.__staff.map((s) => {
            const fit = fitOf(s.f.group, s.f.group.children[0]);
            const d = s.f.group.children[1];
            const box = (o) => {
              o.geometry.computeBoundingBox();
              const b = o.geometry.boundingBox;
              return [b.min.toArray().map(r), b.max.toArray().map(r)];
            };
            return { name: s.name, fit: fit && { top: r(fit.top), head: r(fit.head), shoulder: r(fit.shoulder), hips: r(fit.hips), headR: r(fit.headR), body: fit.body.map(r), reach: fit.reach.map(r) }, parts: d?.children.map((g) => ({ at: g.position.toArray().map(r), vis: g.visible, meshes: g.children.map(box) })) };
          });
        }),
      ),
    );
  const O = await page.evaluate(() => (Array.isArray(window.__HOGWARTS__.world.rooms.room.origin) ? window.__HOGWARTS__.world.rooms.room.origin : [0, -2000, 0]));
  const roomOrigin = await page.evaluate(() => window.__HOGWARTS__.world.rooms.room.group.position.toArray());
  const o = roomOrigin ?? O;
  const eye = (at, look) => page.evaluate(([a, l]) => window.__HOGWARTS__.eye(a, l), [at.map((v, i) => v + o[i]), look.map((v, i) => v + o[i])]);
  const shot = async (file) => {
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${out}/${file}.png` });
    console.log(`${out}/${file}.png`);
  };
  // the row from ten metres, then each one close, and the cloth at arm’s length
  await eye([0, 1.6, 6.5], [0, 1.0, -3.5]);
  await page.evaluate(() => (window.__HOGWARTS__.camera.fov = 70, window.__HOGWARTS__.camera.updateProjectionMatrix()));
  await shot('row');
  const xs = await page.evaluate(() => window.__staff.map((s) => [s.name, s.x]));
  for (const [name, x] of xs) {
    await eye([x + 0.4, 1.45, -1.0], [x, 1.0, -3.5]);
    await shot(`close-${name}`);
  }
  if (process.env.CLOTH) {
    const [name, x] = xs.find(([nm]) => nm === process.env.CLOTH) ?? xs[0];
    await eye([x + 0.25, 0.75, -2.3], [x, 0.45, -3.5]);
    await shot(`cloth-${name}`);
  }
} finally {
  await browser.close();
  await server.close();
}
