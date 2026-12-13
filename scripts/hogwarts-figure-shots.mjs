/* global window, WebGL2RenderingContext */
// The castle’s figures in motion: short runs of frames, not single stills,
// so a T-pose between clips, a foot that skates or a prop off its hand shows.
// It starts its own Vite (the development hook is development’s only), goes
// in sorted and puts each subject where it can be seen, then takes FRAMES
// pictures STEP ms apart and lays them side by side in one strip.
//
//   node scripts/hogwarts-figure-shots.mjs [subject …]   (all of them with none named)
//   subjects: beats lineup links hall-houses cloth cloth-lamp spectate others rig you-idle you-walk you-run you-back you-side you-turn you-broom staff hall station boats
//   links: LINKS=room:<id> | arrive:<beat> (default room:greatHall), SETTLE (ms, default 40000);
//     WHERE=1 lists where each in-frame link fell (call depth, target, MRT); DIFF=1 diffs one against the nearest linked ahead
//   staff: STAFF=a,b (who stands in the row; the first eight of the staff by default)
//   beats: BEATS=station,hagrid,platform (the arrival's beats, each begun on its own and shot WAIT ms in, default 6000)
//   lineup: LINEUP=a,b (the new bodies beside the old crowd's two: one in each house's trim, or several, the houses in turn), at arm's length and 5 m
//   hall: HALL_WAIT (ms in the hall before the first frame, default 40000)
//   TIER (default high), HOUSE (yours, default gryffindor), VIEW (default 960x600), FRAMES (default 6), STEP (default 350 ms), OUT (default lab/hogwarts/figures)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { findChromium, launchArgs, angleFor } from './lib/chromium.mjs';

const ALL = ['you-idle', 'you-walk', 'you-run', 'you-back', 'you-side', 'you-turn', 'you-broom', 'staff', 'hall', 'station', 'boats'];
const named = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const subjects = named.length ? named : ALL;
const tier = process.env.TIER ?? 'high';
const [vw, vh] = (process.env.VIEW ?? '960x600').split('x').map(Number);
const FRAMES = Number(process.env.FRAMES ?? 6);
const STEP = Number(process.env.STEP ?? 350);
const out = process.env.OUT ?? 'lab/hogwarts/figures';
mkdirSync(out, { recursive: true });

const { createServer } = await import('vite');
const port = Number(process.env.PORT ?? 5298);
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: findChromium(), args: launchArgs({ angle: angleFor(), uncapped: true }) });

// a strip of FRAMES pictures, each a third of the view, side by side, written as one .webp
async function strip(page, name, between = null) {
  const shots = [];
  for (let i = 0; i < FRAMES; i++) {
    if (i && between) await between(i);
    else if (i) await page.waitForTimeout(STEP);
    shots.push(await page.screenshot());
  }
  // (CROP=x,y,w,h in fractions of the view: the figure’s own part of each frame, at its own pixels)
  const crop = process.env.CROP?.split(',').map(Number);
  const box = crop ? { left: Math.round(crop[0] * vw), top: Math.round(crop[1] * vh), width: Math.round(crop[2] * vw), height: Math.round(crop[3] * vh) } : null;
  const w = box ? box.width : Math.round(vw / 2);
  const h = box ? box.height : Math.round(vh / 2);
  const tiles = await Promise.all(shots.map((s) => (box ? sharp(s).extract(box) : sharp(s).resize(w, h)).toBuffer()));
  const cols = Math.min(3, FRAMES);
  const rows = Math.ceil(FRAMES / cols);
  await sharp({ create: { width: w * cols, height: h * rows, channels: 3, background: '#000' } })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * w, top: Math.floor(i / cols) * h })))
    .webp({ quality: 78 })
    .toFile(`${out}/${name}-${tier}.webp`);
  console.log(`${out}/${name}-${tier}.webp`);
}

// the walk’s keys held for a run of frames: the player as the step and the camera leave them
async function you(page, name, keys, { hold = 0 } = {}) {
  await page.evaluate(() => {
    const H = window.__HOGWARTS__;
    H.view(null);
    H.time(15);
    H.place(180, -10, Math.PI * 0.6);
  });
  await page.waitForTimeout(2500);
  for (const k of keys) await page.keyboard.down(k);
  if (hold) await page.waitForTimeout(hold);
  await strip(page, name);
  for (const k of keys) await page.keyboard.up(k);
}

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
    set('tp-quality', JSON.stringify(q.tier));
    set('tp-hogwarts', JSON.stringify({ v: 1, data: { arrived: 1, house: q.house, sorted: 1 } }));
    window.__tpNoShaderChecks = true;
    // (each shader program linked: when, whether a skinned figure's, whether inside a frame's drawing; for `links`)
    window.__links = [];
    const link = WebGL2RenderingContext.prototype.linkProgram;
    WebGL2RenderingContext.prototype.linkProgram = function (p) {
      link.call(this, p);
      const text = (this.getAttachedShaders(p) ?? []).map((sh) => this.getShaderSource(sh) ?? '').join('\n');
      const skinned = /skinIndex/.test(text);
      // (the same program's text linked again: a compile made for another context, wasted)
      let h = 0;
      for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
      window.__links.push([performance.now(), skinned, Boolean(window.__inRender), h, window.__where?.() ?? null]);
      if (window.__keepText) window.__texts.push([Boolean(window.__inRender), text]);
    };
    // (and every frame's start, for the longest gap between two)
    window.__frames = [];
    const frame = (t) => {
      window.__frames.push(t);
      window.requestAnimationFrame(frame);
    };
    window.requestAnimationFrame(frame);
  }, { tier, house: process.env.HOUSE ?? 'gryffindor' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('page error:', String(e).slice(0, 300)));
  // (CONSOLE=1: the page's console errors and warnings as it logs them)
  if (process.env.CONSOLE) page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`console ${m.type()}: ${m.text().slice(0, 240)}`));
  await page.goto(`${base}/?quality=${tier}#/hogwarts?at=lawn`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__HOGWARTS__ && window.__RUNTIME__?.status === 'on', null, { timeout: 600000 });
  await page.evaluate(() => {
    const rt = window.__RUNTIME__;
    rt?.quality?.reset?.();
    rt?.quality?.hold?.(36e5);
  });
  await page.mouse.click(vw / 2, vh / 2);
  await page.waitForTimeout(4000);
  for (const s of subjects) {
    if (s === 'spectate') {
      // two others duelling on the lawn, you standing by: the pack's `seen` as a bystander's would hold it, a bolt
      // each way in turn (the duel's link handed to the world as the page hands it, grimoire.duel)
      await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        H.time(15);
        const g = (x, z) => H.world.grounds.groundAt(x, z);
        const rows = [
          { id: 'a', name: 'Ada', hero: 'gryffindor', x: 185.8, z: -22.6, face: Math.PI / 2, moving: false },
          { id: 'b', name: 'Bram', hero: 'slytherin', x: 189.4, z: -22.6, face: -Math.PI / 2, moving: false },
        ];
        H.world.online(() => ({ pose() {}, list: () => rows }));
        // (a frame in this container's software renderer takes longer than a bolt's flight, so for the picture
        // each is held part way: one each way, kept that far along by their `at`, every frame)
        // (a frame in this container's software renderer takes longer than a bolt's flight, so for the picture
        // each is held part way: one each way, always this long since it was cast)
        const held = (key, from, to, spell, age) => ({ key, from, to, spell, get at() { return performance.now() - age; } });
        const seen = [held('a:1:1', 'a', 'b', 'stupefy', 220), held('b:1:1', 'b', 'a', 'expelliarmus', 420)];
        H.world.grimoire.duel(() => ({ view: { duel: null, seen }, act: () => false }));
        H.view([187.6, g(187.6, -19.6) + 2.3, -19.6], [187.6, g(187.6, -22.6) + 0.8, -22.6]);
      });
      await page.waitForTimeout(6000);
      console.log('bolts in flight', await page.evaluate(() => window.__HOGWARTS__.world.grimoire.duelists?.state().watched));
      await strip(page, 'spectate');
    } else if (s === 'hall-houses') {
      // the Great Hall's four tables from beside the first of them, a little over head height, looking down its length
      await page.evaluate(() => window.__HOGWARTS__.room('greatHall'));
      await page.waitForFunction(() => window.__HOGWARTS__.state().room === 'greatHall', null, { timeout: 240000 });
      await page.waitForTimeout(45000);
      // (a seat of each house, looked at from a metre and a half in front and above, the room's own crowd's places)
      const seats = await page.evaluate(() => {
        const r = window.__HOGWARTS__.world.rooms.room;
        const places = r.folk?.crowd?.places ?? [];
        const by = {};
        for (const p of places) if (p.tag && !by[p.tag] && p.lod) by[p.tag] = { at: p.at, yaw: p.yaw ?? 0, trim: Boolean(p.trim) };
        return by;
      });
      console.log('seats', JSON.stringify(seats));
      for (const house of Object.keys(seats)) {
        await page.evaluate(([s]) => {
          const H = window.__HOGWARTS__;
          const o = H.world.rooms.room.group.position;
          const fx = Math.sin(s.yaw);
          const fz = Math.cos(s.yaw);
          H.eye([o.x + s.at[0] + fx * 1.5, o.y + s.at[1] + 1.4, o.z + s.at[2] + fz * 1.5], [o.x + s.at[0], o.y + s.at[1] + 0.5, o.z + s.at[2]]);
        }, [seats[house]]);
        await page.waitForTimeout(5000);
        await strip(page, `hall-${house}`);
      }
      await page.evaluate(() => window.__HOGWARTS__.world.out?.());
    } else if (s === 'links') {
      // Shader programs linked while a set first comes into view: LINKS=room:<id> (a room entered by its id) or
      // LINKS=arrive:<beat> (the arrival from a beat), measured for SETTLE ms (default 40000). It prints the
      // programs linked in all, those linked inside a frame's drawing (each a stall in that frame), those
      // wasted (a program's same text linked twice: compiled for a context the frame didn't use), those of
      // skinned figures, and the longest gap between two frames. Linked outside a frame is warmed ahead.
      const [kind, what] = (process.env.LINKS ?? 'room:greatHall').split(':');
      const t0 = await page.evaluate(() => {
        // (a link inside the renderer's drawing of the scene is one the frame waited for)
        const r = window.__HOGWARTS__.renderer;
        // (where each link falls: the renderer's call depth and the target's samples and attachments)
        window.__where = () => `d${r._callDepth} ${r.getRenderTarget() ? `rt:${r.getRenderTarget().textures?.length}x${r.getRenderTarget().samples}` : 'canvas'} mrt:${r.getMRT() ? 'yes' : 'no'}`;
        if (!r.__linksWrapped) {
          const draw = r._renderScene.bind(r);
          r._renderScene = (...a) => {
            window.__inRender = true;
            try {
              return draw(...a);
            } finally {
              window.__inRender = false;
            }
          };
          r.__linksWrapped = true;
        }
        return performance.now();
      });
      if (process.env.DIFF) await page.evaluate(() => ((window.__texts = []), (window.__keepText = true)));
      if (kind === 'room') {
        await page.evaluate((id) => window.__HOGWARTS__.room(id), what);
        await page.waitForFunction((id) => window.__HOGWARTS__.state().room === id, what, { timeout: 240000 });
      } else await page.evaluate((at) => window.__HOGWARTS__.arrive(at), what);
      await page.waitForTimeout(Number(process.env.SETTLE ?? 40000));
      const n = await page.evaluate((t0) => {
        const l = window.__links.filter(([t]) => t >= t0);
        const f = window.__frames.filter((t) => t >= t0);
        let longest = 0;
        for (let i = 1; i < f.length; i++) longest = Math.max(longest, f[i] - f[i - 1]);
        // (and the longest after a room's cover lifted: the frames a player sees)
        const lifted = window.__HOGWARTS__.world.rooms?.lifted ?? t0;
        const seen = f.filter((t) => t >= lifted);
        let visible = 0;
        for (let i = 1; i < seen.length; i++) visible = Math.max(visible, seen[i] - seen[i - 1]);
        return { visibleMs: Math.round(visible), links: l.length, inFrame: l.filter((x) => x[2]).length, wasted: l.length - new Set(l.map((x) => x[3])).size, skinned: l.filter((x) => x[1]).length, skinnedInFrame: l.filter((x) => x[1] && x[2]).length, longestFrameMs: Math.round(longest) };
      }, t0);
      console.log(`links ${kind}:${what} ${tier} ${JSON.stringify(n)}`);
      if (process.env.WHERE) console.log(await page.evaluate((t0) => JSON.stringify(window.__links.filter((x) => x[0] >= t0 && x[2]).map((x) => `${x[4]}${x[1] ? ' skinned' : ''}`)), t0));
      // (DIFF=1: a program linked in a frame against the nearest linked outside one, the lines each has alone)
      if (process.env.DIFF)
        console.log(await page.evaluate(() => {
          const out = window.__texts.filter((x) => !x[0]).map((x) => x[1].split('\n'));
          const inn = window.__texts.filter((x) => x[0]).map((x) => x[1].split('\n'));
          let best = null;
          for (const a of inn.slice(0, 30))
            for (const b of out) {
              const bs = new Set(b);
              const as = new Set(a);
              const only = a.filter((l) => !bs.has(l));
              const back = b.filter((l) => !as.has(l));
              if (!best || only.length + back.length < best.n) best = { n: only.length + back.length, only, back, a, b };
            }
          if (!best) return 'none';
          // (the first line where the two differ in order, and a few round it)
          let i = 0;
          while (i < best.a.length && best.a[i] === best.b[i]) i++;
          return `frame-only:\n${best.only.slice(0, 20).join('\n')}\n---- ahead-only:\n${best.back.slice(0, 20).join('\n')}\n---- first difference at line ${i}:\nframe: ${best.a.slice(Math.max(0, i - 2), i + 4).join('\n       ')}\nahead: ${best.b.slice(Math.max(0, i - 2), i + 4).join('\n       ')}`;
        }));
      if (kind === 'room') await page.evaluate(() => window.__HOGWARTS__.world.out?.());
      else await page.evaluate(() => window.__HOGWARTS__.world.arrival?.skip?.());
    } else if (s === 'cloth' || s === 'cloth-lamp') {
      // the cast's black cloth at two metres: two first-years (Gryffindor, Slytherin), Snape and McGonagall, in a
      // row; by day on the lawn, or (cloth-lamp) in the Charms classroom at night by its lamps
      const lamp = s === 'cloth-lamp';
      if (lamp) {
        await page.evaluate(() => window.__HOGWARTS__.time(21));
        await page.evaluate(() => window.__HOGWARTS__.room('charms'));
        await page.waitForFunction(() => window.__HOGWARTS__.state().room === 'charms', null, { timeout: 240000 });
        await page.waitForTimeout(8000);
      }
      await page.evaluate(async (lamp) => {
        const H = window.__HOGWARTS__;
        if (!lamp) H.time(11);
        const { figure } = await import('/src/components/hogwarts/cast/figures.js');
        const grp = lamp ? H.world.rooms.room.group : H.world.scene;
        const o = lamp ? grp.position : { x: 0, y: 0, z: 0 };
        const at = lamp ? [0, 0, -2] : [190, H.world.grounds.groundAt(190, -20), -20];
        const row = [['firstyear', 'gryffindor'], ['firstyear', 'slytherin'], ['snape', null], ['mcgonagall', null]].map(([name, house], i) => {
          const f = figure(name, { rt: window.__RUNTIME__, seed: i + 1, house });
          f.group.position.set(at[0] + (i - 1.5) * 0.85, at[1], at[2]);
          f.group.rotation.y = 0.25;
          grp.add(f.group);
          return f;
        });
        await Promise.all(row.map((f) => f.ready));
        window.__cloth = row;
        let last = performance.now();
        const tick = () => {
          if (!window.__cloth) return;
          const now = performance.now();
          for (const f of row) f.tick(Math.min(0.1, (now - last) / 1000));
          last = now;
          window.requestAnimationFrame(tick);
        };
        tick();
        const eye = [o.x + at[0], o.y + at[1] + 1.35, o.z + at[2] + 2.2];
        const look = [o.x + at[0], o.y + at[1] + 0.95, o.z + at[2]];
        if (lamp) H.eye(eye, look);
        else H.view(eye, look);
      }, lamp);
      await page.waitForTimeout(5000);
      await strip(page, s);
      await page.evaluate(() => {
        for (const f of window.__cloth) f.dispose();
        window.__cloth = null;
      });
      if (lamp) await page.evaluate(() => window.__HOGWARTS__.world.out?.());
    } else if (s === 'broom-side') {
      // you on your broom as play/you.js sits you (play/ride.js: the hips on the seat, the hands on the handle, the
      // feet in the stirrups), side on; then a moment into getting off, the feet coming down
      await page.evaluate(async () => {
        const H = window.__HOGWARTS__;
        H.time(11);
        const { figure } = await import('/src/components/hogwarts/cast/figures.js');
        const { makeProp, BROOM_FORM } = await import('/src/components/hogwarts/play/props.js');
        const { createGroundsHouse } = await import('/src/components/hogwarts/world/hooks.js');
        const { baseFor, seatOn } = await import('/src/components/hogwarts/play/ride.js');
        const g = (x, z) => H.world.grounds.groundAt(x, z);
        const y = g(190, -20) + 1.2;
        // (a broom of the world's own making, its seat at the group's origin as play/broom.js has it)
        const broom = makeProp('broom', { house: createGroundsHouse({ edge: [0.1, 0.55] }).house, rt: window.__RUNTIME__ });
        broom.position.z = -BROOM_FORM.seat;
        // (a group as the broom's own is, so the script needs no three of its own)
        const seat = new broom.constructor();
        seat.add(broom);
        seat.position.set(190, y, -20);
        seat.rotation.y = Math.PI / 2;
        H.world.scene.add(seat);
        const f = figure('firstyear', { rt: window.__RUNTIME__, seed: 3, house: 'slytherin' });
        await f.ready;
        seat.add(f.group);
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          const dt = Math.min(0.1, (now - last) / 1000);
          const ride = window.__RIDE ?? null;
          f.set({ base: baseFor(ride), speed: 0, side: 0 });
          f.tick(dt);
          seatOn(f, { broom, ride });
          last = now;
          window.requestAnimationFrame(tick);
        };
        tick();
        H.view([190, y + 0.2, -17.6], [190, y - 0.1, -20]);
      });
      await page.waitForTimeout(6000);
      await strip(page, 'broom-side');
      await page.evaluate(() => (window.__RIDE = { phase: 'dismount', parts: { held: 1, under: 1, astride: 1, lift: 0.4, crouch: 0, left: 1, right: 1 }, ground: 1.2 }));
      await page.waitForTimeout(1500);
      await strip(page, 'broom-side-getting-off');
    } else if (s === 'houses') {
      // the player's own figure in each house's trim, side by side, facing the eye from two and a half metres
      await page.evaluate(async () => {
        const H = window.__HOGWARTS__;
        H.time(11);
        const { figure } = await import('/src/components/hogwarts/cast/figures.js');
        const g = (x, z) => H.world.grounds.groundAt(x, z);
        const four = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].map((house, i) => {
          const f = figure('firstyear', { rt: window.__RUNTIME__, seed: i + 1, house });
          const x = 190 + (i - 1.5) * 0.7;
          f.group.position.set(x, g(x, -20), -20);
          f.group.rotation.y = 0;
          H.world.scene.add(f.group);
          return f;
        });
        await Promise.all(four.map((f) => f.ready));
        window.__four = four;
        let last = performance.now();
        const tick = () => {
          if (!window.__four) return;
          const now = performance.now();
          for (const f of four) f.tick(Math.min(0.1, (now - last) / 1000));
          last = now;
          window.requestAnimationFrame(tick);
        };
        tick();
        H.view([190, g(190, -17.6) + 1.1, -17.6], [190, g(190, -20) + 0.8, -20]);
      });
      await page.waitForTimeout(5000);
      await strip(page, 'houses');
      await page.evaluate(() => {
        for (const f of window.__four) f.dispose();
        window.__four = null;
      });
    } else if (s === 'others') {
      // four students online, one of each house, as the link lists them: three on foot (one walking), one on a broom
      await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        H.time(15);
        const g = (x, z) => H.world.grounds.groundAt(x, z);
        const t0 = performance.now();
        const rows = () => {
          const t = (performance.now() - t0) / 1000;
          return [
            { id: 'a', name: 'Ada', hero: 'gryffindor', x: 186.6, z: -20, face: 0.3, moving: false },
            { id: 'b', name: 'Bram', hero: 'slytherin', x: 187.8, z: -20.5, face: -0.4, moving: false },
            { id: 'c', name: 'Cass', hero: 'ravenclaw', x: 188.6 + ((t * 1.2) % 2.5), z: -21.5, face: Math.PI / 2, moving: true, speed: 1.2 },
            { id: 'd', name: 'Dot', hero: 'hufflepuff', x: 190.6, z: -20.5, y: 1.4, face: -0.8, moving: true, speed: 8, ride: true },
          ];
        };
        H.world.online(() => ({ pose() {}, list: rows }));
        H.view([189.2, g(189.2, -15.8) + 1.5, -15.8], [188.6, g(188.6, -20) + 1, -20]);
      });
      await page.waitForTimeout(6000);
      await strip(page, 'others');
    } else if (s === 'rig') {
      // the player’s own figure driven as you.js drives it (signed speed and side), seen side on and
      // carried across the grass at the speed asked, so a skating foot or a backward stride shows
      await page.evaluate(async () => {
        const H = window.__HOGWARTS__;
        H.time(15);
        const { figure } = await import('/src/components/hogwarts/cast/figures.js');
        const f = figure(window.__RIG ?? 'firstyear', { rt: window.__RUNTIME__, seed: 3 });
        H.world.scene.add(f.group);
        await f.ready;
        const x0 = 190;
        const z0 = -20;
        const g = (x, z) => H.world.grounds.groundAt(x, z);
        window.__rig = { f, x: x0, z: z0, vx: 0, vz: 0, yaw: 0 };
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          const dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          const r = window.__rig;
          r.x += r.vx * dt;
          r.z += r.vz * dt;
          f.group.position.set(r.x, g(r.x, r.z), r.z);
          f.group.rotation.set(0, r.yaw, 0);
          // (the figure faces +z at yaw 0: speed along it, side along +x)
          const c = Math.cos(r.yaw);
          const sn = Math.sin(r.yaw);
          f.set({ base: r.base ?? null, speed: r.vx * sn + r.vz * c, side: r.vx * c - r.vz * sn });
          f.tick(dt);
          H.view([r.x, g(r.x, r.z) + 0.9, r.z + 3.2], [r.x, g(r.x, r.z) + 0.7, r.z]);
          window.requestAnimationFrame(tick);
        };
        tick();
      });
      // (faces +x, side on to the eye: walking forward, running, stepping back, stepping aside)
      const runs = [
        ['rig-idle', { vx: 0, vz: 0, yaw: Math.PI / 2 }],
        ['rig-walk', { vx: 1.3, vz: 0, yaw: Math.PI / 2 }],
        ['rig-run', { vx: 4.2, vz: 0, yaw: Math.PI / 2 }],
        ['rig-back', { vx: -1.3, vz: 0, yaw: Math.PI / 2 }],
        ['rig-side', { vx: 0, vz: 0, yaw: Math.PI / 2, side: 1.3 }],
        ['rig-sit', { vx: 0, vz: 0, yaw: Math.PI / 2, base: 'sit.idle' }],
      ];
      for (const [name, v] of runs) {
        await page.evaluate((v) => {
          const r = window.__rig;
          Object.assign(r, { vx: v.vx, vz: v.side ? -v.side : v.vz, yaw: v.yaw, base: v.base ?? null });
        }, v);
        await page.waitForTimeout(1500);
        await strip(page, name);
      }
      await page.evaluate(() => window.__rig.f.dispose());
    } else if (s === 'you-idle') await you(page, s, []);
    else if (s === 'you-walk') await you(page, s, ['KeyW'], { hold: 400 });
    else if (s === 'you-run') await you(page, s, ['KeyW', 'ShiftLeft'], { hold: 600 });
    else if (s === 'you-back') await you(page, s, ['KeyS'], { hold: 400 });
    else if (s === 'you-side') await you(page, s, ['KeyD'], { hold: 400 });
    else if (s === 'you-turn') await you(page, s, ['ArrowLeft'], { hold: 200 });
    else if (s === 'you-broom') {
      await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        H.view(null);
        H.time(15);
        H.place(180, -10, Math.PI * 0.6);
        H.fly();
      });
      await page.waitForTimeout(4000);
      await page.keyboard.down('KeyW');
      await strip(page, s);
      await page.keyboard.up('KeyW');
      await page.evaluate(() => window.__HOGWARTS__.world.summon());
      await page.waitForTimeout(1500);
      await strip(page, 'you-land');
    } else if (s === 'lineup') {
      // a new body beside the bodies it replaces, in each house's trim: from five metres, then at arm's length, standing and walking
      await page.evaluate(() => window.__HOGWARTS__.room('charms'));
      await page.waitForFunction(() => window.__HOGWARTS__.state().room === 'charms', null, { timeout: 240000 });
      await page.waitForTimeout(8000);
      const bodies = (process.env.LINEUP ?? 'student-a').split(',');
      await page.evaluate(async (bodies) => {
        const H = window.__HOGWARTS__;
        const { figure } = await import('/src/components/hogwarts/cast/figures.js');
        const grp = H.world.rooms.room.group;
        const rt = window.__RUNTIME__;
        const houses = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'];
        // (one body: it in each house; several: each once, the houses in turn, two of them twice)
        const row = [['harry', 'gryffindor'], ['hermione', 'gryffindor'], ...(bodies.length === 1 ? houses.map((h) => [bodies[0], h]) : [...bodies, ...bodies.slice(0, 2)].map((b, i) => [b, houses[i % 4]]))];
        window.__row = row.map(([name, house], i) => {
          const f = figure(name, { rt, seed: i + 1, house });
          f.group.position.set((i - (row.length - 1) / 2) * 0.9, 0, -3.5);
          grp.add(f.group);
          return f;
        });
        await Promise.all(window.__row.map((f) => f.ready));
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          for (const f of window.__row) f.tick(Math.min(0.1, (now - last) / 1000));
          last = now;
          window.requestAnimationFrame(tick);
        };
        tick();
        const o = grp.position;
        H.eye([o.x, o.y + 1.5, o.z + 1.5], [o.x, o.y + 0.9, o.z - 3.5]);
      }, bodies);
      await page.waitForTimeout(6000);
      await strip(page, 'lineup-5m');
      // (at arm's length: the first new body, Gryffindor then Slytherin)
      await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        const p = window.__row[2].group.getWorldPosition(new window.__row[2].group.position.constructor());
        H.eye([p.x + 0.45, p.y + 1.3, p.z + 1.6], [p.x + 0.45, p.y + 0.85, p.z]);
      });
      await page.waitForTimeout(3000);
      await strip(page, 'lineup-near');
      await page.evaluate(() => {
        const H = window.__HOGWARTS__;
        const o = H.world.rooms.room.group.position;
        H.eye([o.x, o.y + 1.5, o.z + 1.5], [o.x, o.y + 0.9, o.z - 3.5]);
        window.__row.forEach((f) => f.set({ speed: 1.2 }));
      });
      await page.waitForTimeout(1500);
      await strip(page, 'lineup-walk');
      await page.evaluate(() => window.__HOGWARTS__.world.out?.());
    } else if (s === 'staff') {
      // the staff stood in a row in the Charms classroom, walking on the spot, from four metres
      await page.evaluate(() => window.__HOGWARTS__.room('charms'));
      await page.waitForFunction(() => window.__HOGWARTS__.state().room === 'charms', null, { timeout: 240000 });
      await page.waitForTimeout(8000);
      await page.evaluate(async (names) => {
        const H = window.__HOGWARTS__;
        const { figure } = await import('/src/components/hogwarts/cast/figures.js');
        const grp = H.world.rooms.room.group;
        const rt = window.__RUNTIME__;
        window.__row = names.map((name, i) => {
          const f = figure(name, { rt, seed: i + 1 });
          f.group.position.set((i - (names.length - 1) / 2) * 1.4, 0, -3.5);
          grp.add(f.group);
          return f;
        });
        await Promise.all(window.__row.map((f) => f.ready));
        let last = performance.now();
        const tick = () => {
          const now = performance.now();
          for (const f of window.__row) f.tick(Math.min(0.1, (now - last) / 1000));
          last = now;
          window.requestAnimationFrame(tick);
        };
        tick();
        const o = grp.position;
        H.eye([o.x, o.y + 1.6, o.z + 4], [o.x, o.y + 1.2, o.z - 3.5]);
      }, (process.env.STAFF ?? 'hagrid,dumbledore,mcgonagall,snape,flitwick,lupin,sinistra,trelawney').split(','));
      await page.waitForTimeout(4000);
      await strip(page, 'staff-idle');
      await page.evaluate(() => window.__row.forEach((f, i) => f.set({ speed: i % 2 ? 1.2 : 3 })));
      await page.waitForTimeout(800);
      await strip(page, 'staff-walk');
      await page.evaluate(() => window.__HOGWARTS__.world.out?.());
    } else if (s === 'hall') {
      await page.evaluate(() => window.__HOGWARTS__.room('greatHall'));
      await page.waitForFunction(() => window.__HOGWARTS__.state().room === 'greatHall', null, { timeout: 240000 });
      await page.waitForTimeout(Number(process.env.HALL_WAIT ?? 40000)); // (HALL_WAIT: ms in the hall before the first frame)
      const o = await page.evaluate(() => window.__HOGWARTS__.world.rooms.room.group.position.toArray());
      await page.evaluate(([a, l]) => window.__HOGWARTS__.eye(a, l), [[o[0] - 3, o[1] + 1.7, o[2] - 4], [o[0] - 1, o[1] + 0.8, o[2] - 9]]);
      await page.waitForTimeout(3000);
      await strip(page, 'hall-bench');
      await page.evaluate(([a, l]) => window.__HOGWARTS__.eye(a, l), [[o[0] - 3, o[1] + 2.4, o[2] - 21.5], [o[0] - 4.5, o[1] + 1.5, o[2] - 25]]);
      await page.waitForTimeout(3000);
      await strip(page, 'hall-staff');
      await page.evaluate(() => window.__HOGWARTS__.world.out?.());
    } else if (s === 'beats') {
      // the arrival's beats, each begun on its own (BEATS=station,hagrid,platform by default) and shot WAIT ms
      // into it (default 6000): the station's three for its before and after
      for (const beat of (process.env.BEATS ?? 'station,hagrid,platform').split(',')) {
        await page.evaluate((at) => window.__HOGWARTS__.arrive(at), beat);
        await page.waitForTimeout(Number(process.env.WAIT ?? 6000));
        await strip(page, `beat-${beat}`);
      }
      await page.evaluate(() => window.__HOGWARTS__.world.arrival?.skip?.());
    } else if (s === 'station' || s === 'boats') {
      await page.evaluate((at) => window.__HOGWARTS__.arrive(at), s);
      await page.waitForTimeout(Number(process.env.WAIT ?? 25000)); // (WAIT: ms into the ride before the first frame)
      await strip(page, s);
      await page.evaluate(() => window.__HOGWARTS__.world.arrival?.skip?.());
    }
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(0);
