/* global window */
// The endless check's `events` step (universe-endless-check.mjs, lane 4b's),
// once an event that takes you somewhere is going: into the rift once it's
// open (the ship held at its mouth), out at a generated system round it
// somewhere not yet been; into the wormhole the same way, thrown 30 to 80
// sectors on (lane 4a's wormholeExit) with where you came in marked
// (events.cameFrom()); and to the trader's deal, jumped to from 4,000 off
// the station it picked (what J does with it picked) till you're docked
// there, which opens the Hangar's shipyard. Each wait gives up as the
// step's `capped` does (30 s of the scene's clock or 120 s of the wall's).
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

const LEGS = { rift: riftLeg, wormhole: wormholeLeg, trader: traderLeg };

export async function flownLeg(kind, deps) {
  await LEGS[kind]?.(deps);
}
