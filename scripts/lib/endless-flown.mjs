/* global window */
// The endless check's `events` step (universe-endless-check.mjs, lane 4b's),
// once an event that takes you somewhere is going: into the rift once it's
// open (the ship held at its mouth), out at a generated system round it
// somewhere not yet been; into the wormhole the same way, thrown 30 to 80
// sectors on (lane 4a's wormholeExit) with where you came in marked
// (events.cameFrom()); and to the trader's deal, jumped to from 4,000 off
// the station it picked (what J does with it picked) till you're docked
// there, which opens the Hangar's shipyard. A waylay: once the forced one's
// pirates are gone, the next jump marked (events.markJump(), a check's
// force: in the arrival's minute too) and set off to a generated planet
// 24,000 or more off, in one jump, it must come out pulled up 1,500 to 6,000
// short of the park, interdicted, still on the map with nothing docked and
// no arrival; and a smuggler's police after their runner. Each wait gives up
// as the step's `capped` does (30 s of the scene's clock or 120 s of the
// wall's).
//
// flownLeg(kind, { page, fail, until, capped, shots }): nothing for any other kind

import { join } from 'node:path';

const OFF = 4000; // how far off the trader's station the jump there starts

async function riftLeg({ page, fail, capped }) {
  const was = await page.evaluate(() => [...window.__universeDebug.state.saw]);
  const thrown = await capped((was) => {
    const d = window.__universeDebug;
    if ([...d.state.saw].some((id) => !was.includes(id))) return true;
    const at = d.pieces.riftAt;
    if (at) d.teleport(at.x, at.y, at.z, d.state.ship.heading, 0);
    return false;
  }, was);
  const to = await page.evaluate((was) => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    return { exit: [...d.state.saw].find((id) => !was.includes(id)) ?? null, at: [s.x, s.y, s.z].map(Math.round) };
  }, was);
  if (!thrown || !to.exit?.startsWith('E:')) fail(`events: the rift threw the ship to ${to.exit} (want a generated system)`);
  else console.log(`event     rift       thrown to ${to.exit}, parked at ${to.at}`);
}

async function wormholeLeg({ page, fail, capped, shots }) {
  const sectorOf = () => {
    const s = window.__universeDebug.state.ship;
    return [s.x, s.y, s.z].map((v) => Math.round(v / 120000) + 0); // (address.js's sectorAt)
  };
  const from = await page.evaluate(sectorOf);
  const thrown = await capped(() => {
    const d = window.__universeDebug;
    if (d.events.cameFrom()?.id?.startsWith('wormhole:')) return true;
    const at = d.pieces.riftAt;
    if (at) d.teleport(at.x, at.y, at.z, d.state.ship.heading, 0);
    return false;
  }, null);
  const to = await page.evaluate(sectorOf);
  const came = await page.evaluate(() => window.__universeDebug.events.cameFrom());
  const key = from[1] === 0 ? `E:${from[0]},${from[2]}` : `E:${from[0]},${from[2]},${from[1]}`; // (address.js's sectorKey)
  const apart = Math.hypot(...to.map((v, k) => v - from[k]));
  if (!thrown || came?.key !== key || apart < 29.5 || apart > 80.5) return fail(`events: the wormhole threw the ship from ${key} to ${to} (${apart.toFixed(1)} sectors), marked ${JSON.stringify(came)}`);
  await page.screenshot({ path: join(shots, 'events-wormhole-thrown.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     wormhole   thrown ${apart.toFixed(1)} sectors, from ${key} to ${to}, came from ${came.id} (${came.name})`);
}

async function traderLeg({ page, fail, until, capped, shots }) {
  const sel = await page.evaluate(() => window.__universeDebug.state.sel);
  const st = await page.evaluate(
    ([id, off]) => {
      const d = window.__universeDebug;
      const z = d.events.zones().find((o) => o.id === id);
      if (!z) return null;
      const s = d.state.ship;
      const v = [s.x - z.at[0], s.y - z.at[1], s.z - z.at[2]];
      const l = Math.hypot(...v) || 1;
      const p = z.at.map((c, k) => c + (v[k] / l) * off);
      d.teleport(p[0], p[1], p[2], s.heading, 0);
      return { name: z.name };
    },
    [sel, OFF],
  );
  if (!st) return fail(`events: the trader picked ${sel}, not a station round you`);
  await until(() => !window.__universe().docked, null, 60000);
  await page.evaluate((id) => window.__universeDebug.travel(id, 'hyper'), sel);
  if (!(await capped((id) => window.__universe().docked === id, sel))) return fail(`events: never docked at ${sel} (${st.name}), the trader's station`);
  await page.screenshot({ path: join(shots, 'events-trader-docked.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     trader     picked ${sel} (${st.name}), jumped there from 4,000 off, docked`);
}

async function waylayLeg({ page, fail, until, capped, shots }) {
  // (the forced one's pirates gone, the drive free and charged, and the next jump marked)
  const marked = await page.evaluate(() => {
    const d = window.__universeDebug;
    d.events.clear();
    d.hunters?.clear();
    d.state.interdicted = false;
    d.state.hyperAt = -1e9;
    return d.events.markJump();
  });
  if (!marked) return fail('events: markJump() gave false');
  // a generated planet 24,000 or more off, the nearest past that, one jump away
  const goal = await page.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    let best = null;
    for (const sec of d.expanse.sectors().values())
      for (const sys of sec.systems ?? []) {
        const dist = Math.hypot(sys.at[0] - s.x, sys.at[1] - s.y, sys.at[2] - s.z);
        if (!sys.planets?.length || dist < 24000 + sys.reach || (best && dist >= best.dist)) continue;
        best = { id: `${sys.id}:0`, dist };
      }
    return best && d.places.resolve(best.id) ? best : null;
  });
  if (!goal) return fail('events: no generated planet 24,000 off to jump to');
  const set = await page.evaluate((id) => {
    const d = window.__universeDebug;
    const ok = d.travel(id, 'hyper');
    const j = d.state.jump;
    return { ok, jump: j?.id ?? null, offset: j?.park?.offset ?? null };
  }, goal.id);
  if (!set.ok || set.jump !== goal.id || !set.offset) return fail(`events: the jump to ${goal.id} didn't set off as one jump (${JSON.stringify(set)})`);
  // (out of the jump: the ship short of where the park is now, the planet's place plus its offset)
  const out = await until(() => !window.__universeDebug.state.jump, null, 300000);
  if (!out) return fail(`events: the jump to ${goal.id} never came out`);
  const shortOf = ([id, off]) => {
    const d = window.__universeDebug;
    const at = d.places.resolve(id)?.at;
    const s = d.state.ship;
    return at ? Math.hypot(at[0] + off[0] - s.x, at[1] + off[1] - s.y, at[2] + off[2] - s.z) : null;
  };
  const held = await capped(() => window.__universeDebug.state.interdicted, null);
  const short = await page.evaluate(shortOf, [goal.id, set.offset]);
  if (!held || !(short >= 1450 && short <= 6050)) return fail(`events: the jump to ${goal.id} came out ${short?.toFixed(0)} short, interdicted ${held}`);
  // (two seconds of the scene's clock on: still on the map, nothing docked, no arrival)
  const c0 = await page.evaluate(() => window.__universeDebug.state.clock);
  await until((c0) => window.__universeDebug.state.clock >= c0 + 2, c0, 120000);
  const after = await page.evaluate(() => ({ hash: window.location.hash, docked: window.__universe().docked ?? null, arrived: window.__universeDebug.state.arrived ?? null, running: window.__universeDebug.events.running().map((r) => r.kind) }));
  if (!after.hash.startsWith('#/universe') || after.docked !== null || after.arrived !== null || !after.running.includes('waylay')) return fail(`events: the waylaid jump to ${goal.id} ended ${JSON.stringify(after)}`);
  await page.screenshot({ path: join(shots, 'events-waylay-jumped.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     waylay     marked, jumped for ${goal.id} (${goal.dist.toFixed(0)} off), pulled out ${short.toFixed(0)} short, interdicted, still on the map with nothing docked`);
}

async function smugglerLeg({ page, fail, capped }) {
  const chase = await page.evaluate(() => {
    const d = window.__universeDebug;
    const police = d.hunters?.packs.find((p) => p.prey) ?? null;
    const runner = d.traffic?.groups.find((g) => g.event === 'escort') ?? null;
    return { police: police && { faction: police.faction, alive: police.alive.length }, runner: runner && { kind: runner.kind, lead: runner.lead } };
  });
  if (!chase.police || !chase.runner) return fail(`events: the smuggler's chase isn't on (${JSON.stringify(chase)})`);
  const moved = await capped((was) => {
    const g = window.__universeDebug.traffic.groups.find((x) => x.event === 'escort');
    return !g || Math.hypot(...g.lead.map((v, k) => v - was[k])) > 5;
  }, chase.runner.lead);
  if (!moved) return fail('events: the smuggler’s runner never moved');
  console.log(`event     smuggler   a ${chase.runner.kind} running, ${chase.police.alive} of ${chase.police.faction} after it`);
}

const LEGS = { rift: riftLeg, wormhole: wormholeLeg, trader: traderLeg, waylay: waylayLeg, smuggler: smugglerLeg };

export async function flownLeg(kind, deps) {
  await LEGS[kind]?.(deps);
}
