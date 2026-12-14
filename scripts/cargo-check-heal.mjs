/* global window, document */
// The cargo check's chips step (scripts/cargo-check.mjs runs it, `--only heal`): a lone rock mined out leaves its
// chips; its rest ended (the debug hook sets the press that mined it out back past EMPTY_FOR, market/store.js),
// they clear within HEAL_EVERY (cargo/heal.js), the rock is mined again, and a picture before, at rest and after. In a file of its
// own to keep the check and its other steps under the size a file may be; every helper it uses is the check's.
//
// createHealStep({ open, debug, until, pass, fail, numbers, OUT }) → chipsHeal()

import { join } from 'node:path';

export function createHealStep({ open, debug, until, pass, fail, numbers, OUT }) {
  const OFF = Number(process.env.HEAL_OFF ?? 18); // (off the rock's drawn skin, nose on: the rock square in the picture, inside E's reach)
  return async function chipsHeal() {
    const { ctx, page } = await open({ width: 1280, height: 800 });
    // (the nearest big lone rock with ore left, the ship OFF its drawn skin, nose on: the picture's pose)
    const rock = await debug(page, async (OFF) => {
      const d = window.__universeDebug;
      const { KINDS, THING_KINDS, thingRow } = await import('/src/components/expanse/shared/gen.js');
      const h = d.market().hold('rv', d.state.core.hold);
      for (const g of h.goods()) h.remove(g.id, g.n);
      const s0 = d.state.ship;
      let best = null;
      for (const s of d.expanse.sectors().values()) {
        const th = s.things;
        for (let i = 0; i < (th?.count ?? 0); i++) {
          if (THING_KINDS[th.kind[i]].kind !== 'rock' || th.size[i] <= 6) continue;
          const id = thingRow(s, i).id;
          if (d.market().isEmpty(id)) continue;
          const at = [s.origin[0] + th.at[i * 3], s.origin[1] + th.at[i * 3 + 1], s.origin[2] + th.at[i * 3 + 2]];
          const dd = Math.hypot(at[0] - s0.x, at[1] - s0.y, at[2] - s0.z);
          if (!best || dd < best.dd) best = { id, at, skin: th.size[i] * KINDS.rock.body, dd };
        }
      }
      if (best) d.teleport(best.at[0], best.at[1], best.at[2] + best.skin + OFF, 0, 0);
      return best;
    }, OFF);
    if (!rock) {
      fail('no lone rock with ore left loaded round the start');
      await ctx.close();
      return;
    }
    const prompt = () => debug(page, () => (document.querySelector('.universe-prompt')?.textContent ?? '').replace(/\s+/g, ' ').trim());
    // (what draws the rock in this frame: each mesh whose bounds hold the rock's middle, whether it and its parents
    // are shown, whether the camera's frustum takes its bounds, its material's opacity, and where the rock is on
    // the screen: a rock drawn but not seen beside the ship is worth knowing about in itself)
    const drawn = () => debug(page, (r) => {
      const d = window.__universeDebug;
      const T = d.THREE;
      const c = new T.Vector3(...r.at);
      const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(d.camera.projectionMatrix, d.camera.matrixWorldInverse));
      const root = d.scene.getObjectByName('cargo-chips').parent;
      const w = root.localToWorld(c.clone());
      const out = [];
      d.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        let hit = -1;
        const n = o.isInstancedMesh ? o.count : 1;
        const m4 = new T.Matrix4();
        for (let i = 0; i < n && hit < 0; i++) {
          const s = o.geometry.boundingSphere.clone();
          if (o.isInstancedMesh) o.getMatrixAt(i, m4), s.applyMatrix4(m4);
          s.applyMatrix4(o.matrixWorld);
          if (s.containsPoint(w) && s.radius > r.skin * 0.5 && s.radius < r.skin * 4) hit = i;
        }
        if (hit < 0) return;
        let shown = true;
        for (let p = o; p; p = p.parent) shown &&= p.visible;
        const mats = [o.material].flat();
        out.push({ name: o.name || o.parent?.name || o.type, instance: o.isInstancedMesh ? hit : null, shown, frustum: o.frustumCulled ? frustum.intersectsSphere((o.boundingSphere ?? o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld)) : 'not culled', opacity: mats.map((m) => +m.opacity.toFixed(2)), transparent: mats.map((m) => m.transparent), layer: o.layers.mask });
      });
      // (where the rock's surface is, out from its middle toward the camera and toward the ship: a lump can stand
      // out past the skin the ship stops at, and a camera inside it sees through the rock's outward faces)
      const rockMesh = [];
      d.scene.traverse((o) => o.isMesh && o.name === 'things:rock' && rockMesh.push(o));
      const surfaceTo = (to) => {
        const dir = to.clone().sub(w).normalize();
        const ray = new T.Raycaster(w, dir);
        const sides = rockMesh.map((o) => [o, [o.material].flat().map((m) => m.side)]);
        for (const [o] of sides) for (const m of [o.material].flat()) m.side = T.DoubleSide;
        const hits = ray.intersectObjects(rockMesh, false).filter((h) => h.distance < r.skin * 3);
        for (const [o, was] of sides) [o.material].flat().forEach((m, i) => (m.side = was[i]));
        return hits.length ? +(hits.at(-1).distance - r.skin).toFixed(2) : null;
      };
      const cam = d.camera.getWorldPosition(new T.Vector3());
      const ship = root.localToWorld(new T.Vector3(d.state.ship.x, d.state.ship.y, d.state.ship.z));
      const lump = { towardCamera: surfaceTo(cam), towardShip: surfaceTo(ship) };
      const v = w.clone().project(d.camera);
      return { lump, near: +d.camera.near.toFixed(2), far: Math.round(d.camera.far), meshes: out, screen: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)], camOff: +(d.camera.getWorldPosition(new T.Vector3()).distanceTo(w) - r.skin).toFixed(1) };
    }, rock);
    const state = () => debug(page, (r) => { const d = window.__universeDebug; const s = d.state.ship; return { chips: d.cargo.debug.chips(), resting: d.market().isEmpty(r.id), draws: d.cargo.debug.draws(), off: +(Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) - r.skin).toFixed(2), heading: +s.heading.toFixed(2) }; }, rock);
    const mine = async () => {
      if (!(await until(page, () => /Mine/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 30000))) return false;
      await page.keyboard.press('e');
      await page.waitForTimeout(1500);
      return true;
    };
    await until(page, () => /Mine/.test(document.querySelector('.universe-prompt')?.textContent ?? ''), null, 30000);
    await page.waitForTimeout(2000);
    const fresh = { ...(await state()), drawn: await drawn() };
    await page.screenshot({ path: join(OUT, 'chips-fresh.jpg'), type: 'jpeg', quality: 82 });
    // (mined out: LONE_CAP presses, things/rules.js; each that breaks something loose chips the rock's face)
    let pressed = 0;
    for (let i = 0; i < 4 && !(await state()).resting; i++) if (await mine()) pressed++;
    await page.waitForTimeout(1500);
    const rested = { ...(await state()), drawn: await drawn() };
    rested.prompt = await prompt();
    await page.screenshot({ path: join(OUT, 'chips-rest.jpg'), type: 'jpeg', quality: 82 });
    // (the cargo looks for healed rocks every HEAL_EVERY of the game's clock, slow in software GL: a look made while
    // it rests first, so the rest's end is seen; in play a rest is two hours)
    const { HEAL_EVERY } = await import('../src/components/universe/cargo/heal.js');
    const c0 = await debug(page, () => window.__universeDebug.state.clock);
    await until(page, (t) => window.__universeDebug.state.clock > t, c0 + HEAL_EVERY + 0.5, 180000);
    // (its rest ended: the press that mined it out set back past EMPTY_FOR; the chips clear at the next look)
    const t0 = Date.now();
    await debug(page, async (id) => {
      const { EMPTY_FOR } = await import('/src/components/universe/market/store.js');
      window.__universeDebug.market().empty(id, Date.now() - EMPTY_FOR - 1000);
    }, rock.id);
    const cleared = await until(page, (id) => !window.__universeDebug.cargo.debug.chips().includes(id), rock.id, 180000);
    const secs = +((Date.now() - t0) / 1000).toFixed(1);
    await page.waitForTimeout(1500);
    const healed = { ...(await state()), drawn: await drawn() };
    healed.prompt = await prompt();
    await page.screenshot({ path: join(OUT, 'chips-healed.jpg'), type: 'jpeg', quality: 82 });
    // (mined again: each press after the heal breaks something loose, counted as the drift is handed it, and the
    // rock gives its full LONE_CAP presses before it rests again: the visit's ledger starts again with the store's rest)
    await debug(page, () => {
      const drift = window.__universeDebug.cargo.debug.drift;
      window.__spilt = 0;
      const was = drift.spill;
      drift.spill = (o) => ((window.__spilt += 1), was(o));
    });
    let again = 0;
    for (let i = 0; i < 4 && !(await state()).resting; i++) if (await mine()) again++;
    const after = { ...(await state()), spilt: await debug(page, () => window.__spilt), note: await debug(page, () => window.__universeDebug.state.note?.text ?? null) };
    numbers.heal = { id: rock.id, pressed, fresh, rested, healed, secs, again, after };
    if (rested.resting && rested.chips.includes(rock.id)) pass(`${rock.id} mined out in ${pressed} presses: resting, its chips on its face, the ship ${rested.off} off its skin (${rested.draws} cargo draws, the pieces loose with them), the prompt “${rested.prompt}”`);
    else fail(`the rock mined out: ${JSON.stringify(numbers.heal)}`);
    if (cleared && !healed.resting && !healed.chips.includes(rock.id) && /Mine/.test(healed.prompt)) pass(`its rest ended: its chips cleared ${secs} s on, wall time (HEAL_EVERY 3 s of the game's clock, slow in software GL; ${healed.draws} cargo draws), and it’s mined again: “${healed.prompt}”`);
    else fail(`the chips after the rest: ${JSON.stringify(numbers.heal)}`);
    if (after.resting && after.spilt === pressed && again === pressed) pass(`mined again after the heal: ${again} presses, each breaking something loose (${after.spilt} spills), then resting again${after.note ? `: “${after.note}”` : ''}`);
    else fail(`the presses after the heal: ${JSON.stringify({ again, after })}`);
    await ctx.close();
  };
}
