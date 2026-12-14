/* global window, requestAnimationFrame */
// The cargo check's shots step (scripts/cargo-check.mjs runs it, `--only shots`): what a shot against a field's
// rocks costs, now that one through a rock's outer ball is met where the rock is drawn (cargo/rockShape.js). In
// the nearest asteroid field, 30 off a big rock and nose on it, the trigger held 10 s: every call of the cargo's hit
// test timed in the page (cargo.hit, as guns.strike calls it, a bolt a frame), with the narrow raycasts it made,
// their own time and the frame's time. The step holds the narrow test's own time under 0.3 ms a frame, what this
// change adds, not the whole hit test's: software GL draws a frame every 350 ms at the low tier, each carrying a
// dozen bolts, so the whole test's time a frame rides on the frame rate (0.32 ms there, at 0.0256 ms a call against
// main's 0.0328), and its broad pass is main's (the cargo hand-off's item). Run on main too (--before): there is no narrow test there, so its rays read 0. In a file of
// its own to keep the check under the size a file may be.
//
// lumpShot(): a bolt at a lump that stands past the old 0.9 ball, the clock pinned so the rock is turned the same on
//   main and the branch: the line found in the page from the rock as drawers.js draws it (the geometry its mesh
//   has now, the stone at the low tier and Meshy's asteroid above, its turn, its size), a bundle of lines a gun's width apart all meeting the lump and missing the ball; the ship put on it, nose
//   along it, the trigger held a moment. Where the hit test met anything, and the pictures: on the branch the spark
//   sits on the lump; on main the bolt goes through it
//
// createShotsStep({ open, debug, until, pass, fail, numbers, OUT, before, tier }) → { shotsCost(), lumpShot() }

import { join } from 'node:path';

const HOLD = 10000;
const T0 = Date.UTC(2026, 11, 13, 12);

export function createShotsStep({ open, debug, until, pass, fail, numbers, OUT, before = false, tier = 'low' }) {
  // (the field drawn, and above the low tier till its geometry is no longer the stone's 320 triangles: Meshy's
  // asteroidlo swapped in, meshyProps.js's upgradePart) → the drawn geometry's triangles
  const modelIn = async (page) => {
    await until(page, () => Boolean(window.__universeDebug.scene.getObjectByName('things:field:rocks')), null, 30000);
    const swapped =
      tier === 'low' ||
      (await until(
        page,
        () => {
          const g = window.__universeDebug.scene.getObjectByName('things:field:rocks')?.geometry;
          return Boolean(g) && (g.index ? g.index.count : g.attributes.position.count) / 3 !== 320;
        },
        null,
        120000,
      ));
    if (!swapped) fail('the field’s Meshy model never swapped in above the low tier');
    return debug(page, () => {
      const g = window.__universeDebug.scene.getObjectByName('things:field:rocks')?.geometry;
      return g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : null;
    });
  };

  async function shotsCost() {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    const spot = await debug(page, async () => {
      const d = window.__universeDebug;
      const { fieldRocks } = await import('/src/components/universe/things/layout.js');
      const s = d.state.ship;
      let best = null;
      for (const sec of d.expanse.sectors().values())
        for (const r of sec.extras?.field ?? []) {
          const dd = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
          if (!best || dd < best.dd) best = { r, dd };
        }
      const row = best.r;
      const rocks = fieldRocks(row, 48).map((q) => ({ at: [row.at[0] + q.x, row.at[1] + q.y, row.at[2] + q.z], r: (q.r * row.size) / 60 }));
      const rock = rocks.sort((a, b) => b.r - a.r)[3];
      // (heading 0 faces −z: on its +z side, nose on)
      d.teleport(rock.at[0], rock.at[1], rock.at[2] + rock.r * 1.5 + 30, 0, 0);
      return { id: row.id, size: +rock.r.toFixed(1) };
    });
    const triangles = await modelIn(page);
    await page.waitForTimeout(3000);
    const read = await debug(
      page,
      async ([hold, before]) => {
        const d = window.__universeDebug;
        const shape = before ? null : await import('/src/components/universe/cargo/rockShape.js');
        const c0 = shape ? { ...shape.counts } : { narrow: 0, triangles: 0, ms: 0 };
        const hit = d.cargo.hit;
        const w = { calls: 0, ms: 0, hits: 0, frames: 0, frameMs: [] };
        d.cargo.hit = (from, to) => {
          const t0 = performance.now();
          const h = hit(from, to);
          w.ms += performance.now() - t0;
          w.calls++;
          if (h) w.hits++;
          return h;
        };
        let last = performance.now();
        let on = true;
        const tick = (t) => {
          w.frames++;
          w.frameMs.push(t - last);
          last = t;
          d.state.fireBtn = true;
          if (on) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        await new Promise((res) => setTimeout(res, hold));
        on = false;
        d.state.fireBtn = false;
        d.cargo.hit = hit;
        const c1 = shape ? shape.counts : c0;
        const sorted = [...w.frameMs].sort((a, b) => a - b);
        return {
          frames: w.frames,
          frameMs: +sorted[Math.floor(sorted.length / 2)].toFixed(1),
          calls: w.calls,
          hits: w.hits,
          hitMsPerFrame: +(w.ms / w.frames).toFixed(4),
          hitMsPerCall: +(w.ms / Math.max(1, w.calls)).toFixed(4),
          rays: c1.narrow - c0.narrow,
          raysPerFrame: +((c1.narrow - c0.narrow) / w.frames).toFixed(2),
          trianglesPerFrame: Math.round((c1.triangles - c0.triangles) / w.frames),
          narrowMsPerFrame: +((c1.ms - c0.ms) / w.frames).toFixed(4),
        };
      },
      [HOLD, before],
    );
    await page.screenshot({ path: join(OUT, `shots${before ? '-before' : ''}.png`) });
    numbers[before ? 'shotsBefore' : 'shots'] = { field: spot.id, rock: spot.size, triangles, ...read };
    const line = `the trigger held 10 s in ${spot.id}, nose on a rock ${spot.size} across (drawn with ${triangles} triangles): ${read.frames} frames (median ${read.frameMs} ms), ${read.calls} calls of the hit test, ${read.hits} hits, ${read.hitMsPerFrame} ms a frame in it (${read.hitMsPerCall} ms a call), ${read.rays} narrow raycasts (${read.raysPerFrame} a frame, ${read.trianglesPerFrame} triangles, ${read.narrowMsPerFrame} ms a frame of the hit test's time)`;
    if (before) console.log(`note on main, ${line}`);
    // (the bar is what the narrow test adds, a frame: software GL's slow frames each carry many bolts, so the whole hit
    // test's time a frame rides on the frame rate; it's main's, and the hand-off's item)
    else if (read.calls > 0 && read.hits > 0 && read.narrowMsPerFrame < 0.3) pass(line);
    else fail(line);
    await ctx.close();
  }

  async function lumpShot() {
    const tag = before ? '-before' : '';
    const { ctx, page } = await open({ width: 1280, height: 800 });
    // (the field drawn, and above the low tier its Meshy model loaded and swapped in, before the clock is pinned: a
    // pinned clock holds the model's loading up, and the first run at mid found its line on the stone, the model
    // swapping in between the line and the shot, 5.33 off the lump)
    // (in the nearest field, where it's drawn close and its model swaps in: from the start it's seen from afar)
    await debug(page, () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      let best = null;
      for (const sec of d.expanse.sectors().values())
        for (const r of sec.extras?.field ?? []) {
          const dd = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
          if (!best || dd < best.dd) best = { r, dd };
        }
      d.teleport(best.r.at[0], best.r.at[1], best.r.at[2] + best.r.size * 0.5, 0, 0);
    });
    await modelIn(page);
    await debug(page, (ms) => (Date.now = () => ms), T0);
    await page.waitForTimeout(2000);
    // (near the field first, so it's drawn, then the line)
    const line = await debug(page, async () => {
      const d = window.__universeDebug;
      const T = d.THREE;
      const { fieldRocks } = await import('/src/components/universe/things/layout.js');
      const { stone } = await import('/src/lib/three/stone.js');
      const s = d.state.ship;
      let best = null;
      for (const sec of d.expanse.sectors().values())
        for (const r of sec.extras?.field ?? []) {
          const dd = Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z);
          if (!best || dd < best.dd) best = { r, dd };
        }
      const row = best.r;
      const k = row.size / 60;
      const t = d.state.spaceT;
      const rock = fieldRocks(row, 48)
        .map((q, i) => ({ q, i, drawn: q.r * k }))
        .sort((a, b) => b.drawn - a.drawn)[2];
      const { q } = rock;
      const at = [row.at[0] + q.x, row.at[1] + q.y, row.at[2] + q.z];
      // (the geometry the field is drawn with now: the stone at the low tier, Meshy's asteroid fitted to it above)
      const part = d.scene.getObjectByName('things:field:rocks');
      const geometry = part?.geometry ?? stone(7);
      const triangles = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
      const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
      mesh.position.set(...at);
      mesh.quaternion.setFromEuler(new T.Euler(q.x, q.y + t * 0.01 * (q.shape - 1), q.z));
      mesh.scale.setScalar(rock.drawn);
      mesh.updateMatrixWorld(true);
      const ball = rock.drawn * 0.9;
      const ray = new T.Raycaster();
      const centre = new T.Vector3(...at);
      // (from the side the ship can see it, level-ish lines across its +z face, each a little further out)
      let found = null;
      for (let n = 0; n < 4000 && !found; n++) {
        const a = (n * 2.39996) % (2 * Math.PI);
        const off = ball + 1.5 + (n % 40) * (rock.drawn * 0.012);
        const side = new T.Vector3(Math.cos(a), Math.sin(a) * 0.6, 0).normalize();
        const aim = centre.clone().addScaledVector(side, off);
        const u = new T.Vector3(Math.sin(n * 0.7) * 0.25, Math.cos(n * 1.3) * 0.15, -1).normalize();
        const from = aim.clone().addScaledVector(u, -40);
        // (the bundle: the line and four others a gun's width off it, all meeting the lump and passing clear of the ball)
        const right = new T.Vector3().crossVectors(u, new T.Vector3(0, 1, 0)).normalize();
        const up = new T.Vector3().crossVectors(right, u).normalize();
        const lines = [[0, 0], [1, 0], [-1, 0], [0, 0.5], [0, -0.5]].map(([x, y]) => from.clone().addScaledVector(right, x).addScaledVector(up, y));
        const ok = lines.every((o) => {
          ray.set(o, u);
          ray.far = 80;
          const h = ray.intersectObject(mesh, false)[0];
          if (!h) return false;
          // (the line's nearest to the middle, past the ball: a shot on main goes through it)
          const m = centre.clone().sub(o);
          const along = m.dot(u);
          return m.lengthSq() - along * along > (ball + 1) ** 2 && h.distance > 20;
        });
        // (and on the field as drawn, every rock of it, the first thing the line meets is this lump: none in front)
        const clear = () => {
          if (!part) return true;
          ray.set(from, u);
          ray.far = 80;
          const mine = ray.intersectObject(mesh, false)[0];
          const wo = part.parent.localToWorld(from.clone());
          const wu = part.parent.localToWorld(from.clone().add(u)).sub(wo).normalize();
          ray.set(wo, wu);
          ray.far = 200;
          const first = ray.intersectObject(part, false)[0];
          return Boolean(mine && first) && part.parent.worldToLocal(first.point.clone()).distanceTo(mine.point) < 0.05;
        };
        if (ok && clear()) {
          ray.set(from, u);
          ray.far = 80;
          const h = ray.intersectObject(mesh, false)[0];
          found = { from: from.toArray(), u: u.toArray(), lump: h.point.toArray(), lumpOff: +(h.point.distanceTo(centre) / rock.drawn).toFixed(3) };
        }
      }
      return found && { id: row.id, k: rock.i, drawn: +rock.drawn.toFixed(2), at, triangles, drawnPart: Boolean(part), ...found };
    });
    if (!line) {
      fail('no line found that meets a lump and misses the old ball');
      await ctx.close();
      return;
    }
    // (the ship on the line, nose along it: heading from x and z, pitch up the way it climbs; checked by its nose)
    const nose = await debug(page, async (l) => {
      const d = window.__universeDebug;
      const { noseOf, headingTo } = await import('/src/components/universe/ship.js');
      const heading = headingTo(l.u[0], l.u[2]);
      let pitch = Math.asin(l.u[1]);
      d.teleport(l.from[0], l.from[1], l.from[2], heading, pitch);
      let n = noseOf(d.state.ship);
      if (n[0] * l.u[0] + n[1] * l.u[1] + n[2] * l.u[2] < 0.9999) {
        pitch = -pitch;
        d.teleport(l.from[0], l.from[1], l.from[2], heading, pitch);
        n = noseOf(d.state.ship);
      }
      return +(n[0] * l.u[0] + n[1] * l.u[1] + n[2] * l.u[2]).toFixed(6);
    }, line);
    await page.waitForTimeout(3000);
    await debug(page, () => {
      const d = window.__universeDebug;
      const hit = d.cargo.hit;
      window.__lump = { hits: [], calls: 0, hit };
      d.cargo.hit = (from, to) => {
        const h = hit(from, to);
        window.__lump.calls++;
        if (h) window.__lump.hits.push(h.at.map((v) => +v.toFixed(2)));
        return h;
      };
      d.state.fireBtn = true;
    });
    // (a moment on the trigger, then pictures till the first hit is seen, or three seconds)
    await page.waitForTimeout(400);
    await debug(page, () => (window.__universeDebug.state.fireBtn = false));
    let shot = 0;
    for (let i = 0; i < 12; i++) {
      const n = await debug(page, () => window.__lump.hits.length);
      await page.screenshot({ path: join(OUT, `lump-${i}${tag}.jpg`), type: 'jpeg', quality: 82 });
      shot = i;
      if (n) break;
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(OUT, `lump${tag}.jpg`), type: 'jpeg', quality: 82 });
    const got = await debug(page, () => {
      const w = window.__lump;
      window.__universeDebug.cargo.hit = w.hit;
      return { calls: w.calls, hits: w.hits };
    });
    const first = got.hits[0] ?? null;
    const onLump = first ? Math.hypot(first[0] - line.lump[0], first[1] - line.lump[1], first[2] - line.lump[2]) : null;
    numbers[before ? 'lumpBefore' : 'lump'] = { ...line, nose, ...got, onLump, picture: shot };
    const said = `a bolt along a line that meets a lump of ${line.id}'s rock ${line.k} (drawn ${line.drawn}, its drawn shape ${line.triangles} triangles, the lump ${line.lumpOff} of it out, the line past its old 0.9 ball by a unit or more; nose along it ${nose}): ${got.calls} calls of the hit test, ${got.hits.length} hits${first ? `, the first ${onLump.toFixed(2)} from the lump` : ''}`;
    if (before) console.log(`note on main, ${said}`);
    else if (first && onLump < 2) pass(said);
    else fail(said);
    await ctx.close();
  }

  return { shotsCost, lumpShot };
}
