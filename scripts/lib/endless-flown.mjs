/* global window */
// The endless check's `events` step (universe-endless-check.mjs, lane 4b's),
// once an event that takes you somewhere is going: into the rift once it's
// open (the ship held at its mouth), out at a generated system round it
// somewhere not yet been; into the wormhole the same way, thrown 30 to 80
// sectors on (lane 4a's wormholeExit) with where you came in marked
// (events.cameFrom()); and to the trader's deal, jumped to from 4,000 off
// the station it picked (what J does with it picked) till you're docked
// there, which opens the Hangar's shipyard (flying, the flight menu's
// Shipyard page: waited for, and shut after with Escape, as it holds the
// map still and the next kind's wait is on the map's clock). A waylay: once the forced one's
// pirates are gone, the next jump marked (events.markJump(), a check's
// force: in the arrival's minute too) and set off to a generated planet
// 24,000 or more off, in one jump, it must come out pulled up 1,500 to 6,000
// short of the park, interdicted, still on the map with nothing docked and
// no arrival; and a smuggler's police after their runner. A battle: both its
// fights going, BATTLE.apart either side of its middle (the scene's skirmish
// and the second, listed in state.fights as 'battle'), and a shot from 60
// off the first. A derelict: flown within its guns' reach, it wakes, its
// pirates come out of it and a bolt of its comes off your shields. An ion
// storm front: flown into where its middle is now, the shields drain and
// the HUD scrambles. A comet's close pass: the set pieces' comet flying,
// its closest point 40 to 90 off your path, and as it comes by its ice
// shed. A black hole's tide: it has you (the scene's pull, state.pull, the
// tide's where the Maw's isn't) and draws you in, with the debris and a
// ship dragged in. A migration: its two meshes on (the herd's backs and
// bellies), the ship turned to look at the herd as it crosses (the middle of
// the members on their way), all of them 8 to 14 of the lead's sizes off or
// more. A bloom: once its glowing things have grown in, ahead of you. Each
// wait gives up as the step's `capped` does (30 s of the scene's clock or
// 120 s of the wall's).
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
  // (the dock opened the Hangar, flying the flight menu's Shipyard page, which holds the map still: shut, so
  // the next kind's clock runs. Waited for open first, or Escape would open the menu itself)
  const HANGAR = '.hangar-panel, .hud-pause';
  if (!(await until((sel) => Boolean(window.document.querySelector(sel)), HANGAR, 60000))) return fail('events: the trader’s dock never opened the Hangar');
  await page.keyboard.press('Escape');
  if (!(await until((sel) => !window.document.querySelector(sel), HANGAR, 60000))) fail('events: the trader’s Hangar never shut');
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

async function battleLeg({ page, fail, until, capped, shots }) {
  // (both fights going, and listed: the scene's skirmish, and the second as 'battle')
  const both = await capped(() => {
    const d = window.__universeDebug;
    return Boolean(d.skirmishes?.info?.freighter) && (d.state.fights ?? []).some((f) => f.id === 'battle');
  }, null);
  const on = await page.evaluate(() => {
    const d = window.__universeDebug;
    const one = d.skirmishes?.info ?? null;
    const two = (d.state.fights ?? []).find((f) => f.id === 'battle') ?? null;
    return { one: one && { at: one.freighter?.at ?? null, hunters: one.hunters, escort: one.escort }, two: two && { at: two.at, size: two.size } };
  });
  if (!both || !on.one?.at || !on.two) return fail(`events: the battle's two fights aren't both on (${JSON.stringify(on)})`);
  const apart = Math.hypot(...on.one.at.map((v, k) => v - on.two.at[k]));
  // (from 60 off the first, facing it, a moment on)
  const c0 = await page.evaluate((at) => {
    const d = window.__universeDebug;
    d.teleport(at[0], at[1] + 8, at[2] + 60, 0, 0);
    return d.state.clock;
  }, on.one.at);
  await until((c0) => window.__universeDebug.state.clock >= c0 + 0.5, c0, 120000);
  await page.screenshot({ path: join(shots, 'events-battle-near.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     battle     fight one ${on.one.hunters.join(' ')} on a freighter with ${on.one.escort.join(' ')}, fight two's freighter ${apart.toFixed(0)} from its, both listed`);
}

async function derelictLeg({ page, fail, capped, shots }) {
  // (within its guns' reach, facing it, the shields full: it wakes, sends its pirates out, and a bolt of its lands)
  const w = await page.evaluate(() => {
    const d = window.__universeDebug;
    const r = d.events.running().find((x) => x.kind === 'derelict');
    if (!r) return null;
    const s = d.state.ship;
    const v = [s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]];
    const l = Math.hypot(...v) || 1;
    const p = r.at.map((c, k) => c + (v[k] / l) * 400);
    d.teleport(p[0], p[1], p[2], Math.atan2(v[0], v[2]), 0);
    d.state.shield = 100;
    return { at: r.at.map(Math.round), packs: d.hunters?.packs.length ?? 0 };
  });
  if (!w) return fail('events: the derelict isn’t registered to fly to');
  const woke = await capped(() => (window.__universeDebug.hunters?.packs.length ?? 0) > 0, null);
  const hit = await capped(() => window.__universeDebug.state.shield < 100, null);
  const after = await page.evaluate(() => {
    const d = window.__universeDebug;
    return { pirates: d.hunters?.packs.map((p) => `${p.alive.length} ${p.faction}`) ?? [], shield: +d.state.shield.toFixed(1), running: d.events.running().map((r) => r.kind) };
  });
  if (!woke || !hit || !after.running.includes('derelict')) return fail(`events: the derelict at ${w.at} never woke on you (${JSON.stringify(after)})`);
  await page.screenshot({ path: join(shots, 'events-derelict-awake.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     derelict   at ${w.at}, from 400 off: awake, ${after.pirates.join(', ')} out of it, the shields at ${after.shield}`);
}

async function stormLeg({ page, fail, capped, shots }) {
  // (into its middle where it is now, the shields full: they drain, the HUD scrambled)
  const w = await page.evaluate(() => {
    const d = window.__universeDebug;
    const r = d.events.running().find((x) => x.kind === 'stormfront');
    if (!r) return null;
    d.teleport(r.at[0], r.at[1], r.at[2], d.state.ship.heading, 0);
    d.state.shield = 100;
    return { at: r.at.map(Math.round) };
  });
  if (!w) return fail('events: the storm front isn’t registered to fly into');
  const drained = await capped(() => window.__universeDebug.state.shield < 100 && window.__universeDebug.state.static > 0, null);
  const after = await page.evaluate(() => {
    const d = window.__universeDebug;
    return { shield: +d.state.shield.toFixed(1), note: d.state.note?.text ?? null, running: d.events.running().map((r) => r.kind) };
  });
  if (!drained) return fail(`events: the storm front at ${w.at} never drained the shields (${JSON.stringify(after)})`);
  await page.screenshot({ path: join(shots, 'events-stormfront-in.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     stormfront in it at ${w.at}: the shields at ${after.shield}, the HUD scrambled, “${after.note}”`);
}

async function cometLeg({ page, fail, capped, shots }) {
  const c = await page.evaluate(() => {
    const d = window.__universeDebug;
    const r = d.events.running().find((x) => x.kind === 'cometpass');
    const s = d.state.ship;
    const head = d.pieces.cometAt;
    if (!r || !head) return null;
    // (how far its closest point is off your path: off the line along the nose)
    const f = [-Math.sin(s.heading) * Math.cos(s.pitch ?? 0), Math.sin(s.pitch ?? 0), -Math.cos(s.heading) * Math.cos(s.pitch ?? 0)];
    const v = [r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z];
    const a = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
    return { off: Math.hypot(v[0] - f[0] * a, v[1] - f[1] * a, v[2] - f[2] * a), ahead: a, head: Math.hypot(head.x - s.x, head.y - s.y, head.z - s.z) };
  });
  if (!c || c.off < 40 - 1 || c.off > 90 + 1 || c.ahead <= 0) return fail(`events: the comet’s pass isn’t close (${JSON.stringify(c)})`);
  // (and as it comes by, a few seconds on: its ice shed, its head within 150)
  const near = await capped(() => {
    const d = window.__universeDebug;
    const h = d.pieces.cometAt;
    const s = d.state.ship;
    return Boolean(h) && d.meteors.count > 0 && Math.hypot(h.x - s.x, h.y - s.y, h.z - s.z) < 150;
  }, null);
  const by = await page.evaluate(() => {
    const d = window.__universeDebug;
    const h = d.pieces.cometAt;
    const s = d.state.ship;
    return { head: h ? Math.hypot(h.x - s.x, h.y - s.y, h.z - s.z) : null, ice: d.meteors.count };
  });
  if (!near) return fail(`events: the comet never came by (${JSON.stringify(by)})`);
  await page.screenshot({ path: join(shots, 'events-cometpass-by.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     cometpass  its head ${c.head.toFixed(0)} off, its closest ${c.off.toFixed(1)} off your path and ${c.ahead.toFixed(1)} ahead; then ${by.head.toFixed(0)} off, ${by.ice} shards of ice`);
}

async function tidalLeg({ page, fail, capped, shots }) {
  const w = await page.evaluate(() => {
    const d = window.__universeDebug;
    const r = d.events.running().find((x) => x.kind === 'tidal');
    if (!r) return null;
    const s = d.state.ship;
    return { hole: r.at, d0: Math.hypot(s.x - r.at[0], s.y - r.at[1], s.z - r.at[2]) };
  });
  if (!w) return fail('events: the tidal pull isn’t registered');
  // (the scene's pull on the ship is the tide's out here: the Maw's starts only inside its reach; and it moves you in)
  const pulled = await capped((w) => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    return d.state.pull > 0 && Math.hypot(s.x - w.hole[0], s.y - w.hole[1], s.z - w.hole[2]) < w.d0 - 0.5;
  }, w);
  const after = await page.evaluate((w) => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    return { pull: +d.state.pull.toFixed(3), d: Math.hypot(s.x - w.hole[0], s.y - w.hole[1], s.z - w.hole[2]), rocks: d.meteors.count, dragged: d.traffic?.groups.filter((g) => g.event === 'tidal').length ?? 0 };
  }, w);
  if (!pulled) return fail(`events: the tide never took the ship (${JSON.stringify(after)})`);
  await page.screenshot({ path: join(shots, 'events-tidal-pulled.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     tidal      ${w.d0.toFixed(1)} off its hole, pulled at k ${after.pull} to ${after.d.toFixed(1)} off; ${after.rocks} rocks and ${after.dragged} ship dragged in`);
}

// the members of a herd on their way (their matrices' places and sizes), read off its mesh
const HERD_NOW = () => {
  const d = window.__universeDebug;
  const back = d.scene.getObjectByName('a migration’s backs');
  const belly = d.scene.getObjectByName('a migration’s bellies');
  if (!back?.visible || !belly?.visible) return null;
  const { Matrix4, Vector3, Quaternion } = d.THREE;
  const m = new Matrix4();
  const out = [];
  for (let i = 0; i < back.count; i++) {
    back.getMatrixAt(i, m);
    const at = new Vector3();
    const s = new Vector3();
    m.decompose(at, new Quaternion(), s);
    if (s.x > 0) out.push({ at: at.toArray(), size: s.x });
  }
  return { count: back.count, shared: back.instanceMatrix === belly.instanceMatrix, on: out };
};

async function migrationLeg({ page, fail, capped, shots }) {
  const herd = await page.evaluate(HERD_NOW);
  if (!herd?.on.length) return fail(`events: the migration’s herd isn’t shown (${JSON.stringify(herd && { count: herd.count, on: herd.on.length })})`);
  // (turned to look at the middle of the members on their way, held still there)
  const look = await page.evaluate((on) => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const mid = [0, 1, 2].map((k) => on.reduce((t, o) => t + o.at[k], 0) / on.length);
    const v = mid.map((c, k) => c - [s.x, s.y, s.z][k]);
    const l = Math.hypot(...v);
    d.teleport(s.x, s.y, s.z, Math.atan2(-v[0], -v[2]), Math.asin(v[1] / l));
    const near = Math.min(...on.map((o) => Math.hypot(o.at[0] - s.x, o.at[1] - s.y, o.at[2] - s.z)));
    return { mid: mid.map(Math.round), d: Math.round(l), near: Math.round(near), c0: d.state.clock };
  }, herd.on);
  await capped((c0) => window.__universeDebug.state.clock > c0 + 1, look.c0);
  const after = await page.evaluate(HERD_NOW);
  if (!after?.on.length) return fail('events: the migration’s herd was gone before it was seen');
  const lead = Math.max(...after.on.map((o) => o.size));
  if (look.near < 4 * lead) return fail(`events: the herd came within ${look.near} of you, its biggest ${lead.toFixed(0)} long`);
  await page.screenshot({ path: join(shots, 'events-migration-crossing.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     migration  ${after.count} of them, ${after.on.length} on their way, up to ${lead.toFixed(0)} long, sharing their matrices: ${after.shared}; looked at their middle ${look.d} off, the nearest ${look.near} off`);
}

async function bloomLeg({ page, fail, capped, shots }) {
  const grown = await capped(() => {
    const d = window.__universeDebug;
    const mesh = d.scene.getObjectByName('a bloom');
    if (!mesh?.visible || !mesh.count) return false;
    const r = d.events.running().find((x) => x.kind === 'bloom');
    return Boolean(r) && d.state.clock > (window.__bloomFrom ??= d.state.clock) + 4;
  }, null);
  const b = await page.evaluate(() => {
    const d = window.__universeDebug;
    delete window.__bloomFrom;
    const mesh = d.scene.getObjectByName('a bloom');
    const r = d.events.running().find((x) => x.kind === 'bloom');
    const s = d.state.ship;
    const c = new d.THREE.Color();
    if (mesh?.count) mesh.getColorAt(0, c);
    return { count: mesh?.count ?? 0, visible: Boolean(mesh?.visible), d: r ? Math.round(Math.hypot(r.at[0] - s.x, r.at[1] - s.y, r.at[2] - s.z)) : null, hot: Math.max(c.r, c.g, c.b) };
  });
  if (!grown || !b.visible || !b.count) return fail(`events: the bloom never grew in (${JSON.stringify(b)})`);
  await page.screenshot({ path: join(shots, 'events-bloom-glowing.jpg'), type: 'jpeg', quality: 80 });
  console.log(`event     bloom      ${b.count} glowing things, their middle ${b.d} off, the first’s colour ${b.hot.toFixed(2)} at its brightest`);
}

const LEGS = { rift: riftLeg, wormhole: wormholeLeg, trader: traderLeg, waylay: waylayLeg, smuggler: smugglerLeg, battle: battleLeg, derelict: derelictLeg, stormfront: stormLeg, cometpass: cometLeg, tidal: tidalLeg, migration: migrationLeg, bloom: bloomLeg };

export async function flownLeg(kind, deps) {
  await LEGS[kind]?.(deps);
}
