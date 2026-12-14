/* global window, requestAnimationFrame */
// The cargo check's meteor steps (scripts/cargo-check.mjs runs them, `--only meteor` and `--only meteor-cost`): a
// meteor meets a bolt and the ship at the face it's drawn with (meteors.js's meetsRock, lib/three/faceGrid.js), the
// stone at the low tier and Meshy's asteroid fitted to it above. Run on main too (--before), where it meets them at
// its size from its middle. In a file of its own to keep the check under the size a file may be.
//
// meteorLump(): a still meteor of size 8 put ahead of the ship, out in the open (big, so a lump stands clear of the
//   old ball by more than a gun's width), above the low tier once Meshy's model has swapped in; a line found in the
//   page that meets a lump and misses the old ball by a unit or more, a bundle of lines a gun's width apart all
//   alike; the ship on it, nose along it, the trigger held a moment, the clock pinned. Where the hit test met it,
//   and the pictures: on the branch the spark on the lump, on main through it
// meteorCost(): a full stream (meteors.storm) across the ship's path, 20 s: the meteors' update (the collision
//   step, the ship against every rock) timed every frame, with the bolts' hit test while the trigger's held
//
// createMeteorSteps({ open, debug, until, pass, fail, numbers, OUT, before, tier }) → { meteorLump(), meteorCost() }

import { join } from 'node:path';

const T0 = Date.UTC(2026, 11, 13, 12);
const SIZE = 8;

export function createMeteorSteps({ open, debug, until, pass, fail, numbers, OUT, before = false, tier = 'low' }) {
  const tag = before ? '-before' : '';
  // (out in the open, a long way from any field, and level: nothing else in a bolt's way)
  const clearSpace = (page) => debug(page, () => window.__universeDebug.teleport(61000, 400, 900, 0, 0));
  // (the meteors' drawn geometry: above the low tier, once it is no longer the stone's 320 triangles)
  const trianglesOf = (page) =>
    debug(page, () => {
      const g = window.__universeDebug.scene.getObjectByName('meteors')?.geometry;
      return g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : null;
    });
  const modelIn = async (page) => {
    const swapped =
      tier === 'low' ||
      (await until(
        page,
        () => {
          const g = window.__universeDebug.scene.getObjectByName('meteors')?.geometry;
          return Boolean(g) && (g.index ? g.index.count : g.attributes.position.count) / 3 !== 320;
        },
        null,
        120000,
      ));
    if (!swapped) fail('the meteors’ Meshy model never swapped in above the low tier');
    return trianglesOf(page);
  };

  async function meteorLump() {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    await clearSpace(page);
    // (one rock put in and taken out, so the meteors' draw is made and above the low tier its model asked for)
    await debug(page, () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      d.meteors.add([{ at: [s.x, s.y, s.z - 400], vel: [0, 0, 0], size: 1 }]);
    });
    const triangles = await modelIn(page);
    await debug(page, (ms) => (Date.now = () => ms), T0);
    await page.waitForTimeout(2000);
    const line = await debug(
      page,
      ([size]) => {
        const d = window.__universeDebug;
        const T = d.THREE;
        d.meteors.clear();
        const s = d.state.ship;
        const at = [s.x, s.y, s.z - 60];
        d.meteors.add([{ at, vel: [0, 0, 0], size }]);
        const rock = d.meteors.targets[0];
        rock.spin = [0, 0, 0];
        const geometry = d.scene.getObjectByName('meteors').geometry;
        const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
        mesh.position.set(...at);
        mesh.scale.setScalar(size);
        mesh.updateMatrixWorld(true);
        const centre = new T.Vector3(...at);
        const ball = size + 0.12;
        const ray = new T.Raycaster();
        let found = null;
        for (let n = 0; n < 4000 && !found; n++) {
          const a = (n * 2.39996) % (2 * Math.PI);
          const off = ball + 1.2 + (n % 40) * (size * 0.012);
          const side = new T.Vector3(Math.cos(a), Math.sin(a) * 0.6, 0).normalize();
          const aim = centre.clone().addScaledVector(side, off);
          const u = new T.Vector3(Math.sin(n * 0.7) * 0.2, Math.cos(n * 1.3) * 0.12, -1).normalize();
          const from = aim.clone().addScaledVector(u, -40);
          const right = new T.Vector3().crossVectors(u, new T.Vector3(0, 1, 0)).normalize();
          const up = new T.Vector3().crossVectors(right, u).normalize();
          const lines = [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.3], [0, -0.3]].map(([x, y]) => from.clone().addScaledVector(right, x).addScaledVector(up, y));
          const ok = lines.every((o) => {
            ray.set(o, u);
            ray.far = 80;
            const h = ray.intersectObject(mesh, false)[0];
            if (!h) return false;
            const m = centre.clone().sub(o);
            const along = m.dot(u);
            return m.lengthSq() - along * along > (ball + 1) ** 2 && h.distance > 20;
          });
          if (ok) {
            ray.set(from, u);
            ray.far = 80;
            const h = ray.intersectObject(mesh, false)[0];
            found = { from: from.toArray(), u: u.toArray(), lump: h.point.toArray(), lumpOff: +(h.point.distanceTo(centre) / size).toFixed(3) };
          }
        }
        return found && { at, ...found };
      },
      [SIZE],
    );
    if (!line) {
      fail('no line found that meets a meteor’s lump and misses its old ball');
      await ctx.close();
      return;
    }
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
    await page.waitForTimeout(2500);
    await debug(page, () => {
      const d = window.__universeDebug;
      const hit = d.meteors.hit;
      window.__met = { hits: [], calls: 0, hit };
      d.meteors.hit = (from, to) => {
        const h = hit(from, to);
        window.__met.calls++;
        if (h) window.__met.hits.push(h.at.toArray().map((v) => +v.toFixed(2)));
        return h;
      };
      d.state.fireBtn = true;
    });
    await page.waitForTimeout(400);
    await debug(page, () => (window.__universeDebug.state.fireBtn = false));
    let shot = 0;
    for (let i = 0; i < 12; i++) {
      const n = await debug(page, () => window.__met.hits.length);
      await page.screenshot({ path: join(OUT, `meteor-${i}${tag}.jpg`), type: 'jpeg', quality: 82 });
      shot = i;
      if (n) break;
      await page.waitForTimeout(250);
    }
    const got = await debug(page, () => {
      const w = window.__met;
      window.__universeDebug.meteors.hit = w.hit;
      return { calls: w.calls, hits: w.hits, left: window.__universeDebug.meteors.count };
    });
    numbers[before ? 'meteorBefore' : 'meteor'] = { ...line, triangles, nose, ...got, picture: shot };
    const said = `a bolt along a line that meets a lump of a still meteor (size ${SIZE}, drawn with ${triangles} triangles, the lump ${line.lumpOff} of its size out, the line past its old ball by a unit or more; nose along it ${nose}): ${got.calls} calls of its hit test, ${got.hits.length} hits, the rock ${got.left ? 'still there' : 'popped'}`;
    if (before) console.log(`note on main, ${said}`);
    else if (got.hits.length && !got.left) pass(said);
    else fail(said);
    await ctx.close();
  }

  async function meteorCost() {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    await clearSpace(page);
    await debug(page, () => {
      const d = window.__universeDebug;
      const s = d.state.ship;
      d.meteors.add([{ at: [s.x, s.y, s.z - 400], vel: [0, 0, 0], size: 1 }]);
    });
    const triangles = await modelIn(page);
    await debug(page, () => window.__universeDebug.meteors.clear());
    const read = await debug(page, async () => {
      const d = window.__universeDebug;
      let seed = 4242;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const ok = d.meteors.storm(d.state.ship, rand);
      const update = d.meteors.update;
      const hit = d.meteors.hit;
      const w = { frames: 0, ms: 0, hitMs: 0, hitCalls: 0, rocks: 0, hits: 0 };
      d.meteors.update = (dt, ship) => {
        const t0 = performance.now();
        const ev = update(dt, ship);
        w.ms += performance.now() - t0;
        w.frames++;
        w.rocks += d.meteors.count;
        w.hits += ev.filter((e) => e.type === 'meteor').length;
        return ev;
      };
      d.meteors.hit = (from, to) => {
        const t0 = performance.now();
        const h = hit(from, to);
        w.hitMs += performance.now() - t0;
        w.hitCalls++;
        return h;
      };
      let on = true;
      const tick = () => {
        d.state.fireBtn = true;
        if (on) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      await new Promise((res) => setTimeout(res, 20000));
      on = false;
      d.state.fireBtn = false;
      d.meteors.update = update;
      d.meteors.hit = hit;
      return { storm: ok, frames: w.frames, rocks: +(w.rocks / Math.max(1, w.frames)).toFixed(1), msPerFrame: +(w.ms / Math.max(1, w.frames)).toFixed(4), hitMsPerFrame: +(w.hitMs / Math.max(1, w.frames)).toFixed(4), hitCalls: w.hitCalls };
    });
    numbers[before ? 'meteorCostBefore' : 'meteorCost'] = { tier, triangles, ...read };
    const said = `a stream at ${tier} (drawn with ${triangles} triangles), 20 s: ${read.frames} frames, ${read.rocks} rocks a frame on the mean, the meteors' update ${read.msPerFrame} ms a frame, their bolts' hit test ${read.hitMsPerFrame} ms a frame (${read.hitCalls} calls)`;
    if (before) console.log(`note on main, ${said}`);
    else if (read.storm && read.frames > 10 && read.msPerFrame < 0.3) pass(said);
    else fail(said);
    await ctx.close();
  }

  return { meteorLump, meteorCost };
}
