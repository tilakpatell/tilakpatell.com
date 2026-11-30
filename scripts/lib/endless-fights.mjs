/* global window */
// The endless check's `fights` step (universe-endless-check.mjs, lane 4b's):
// far fights out among the generated systems, and a skirmish where you come
// up on one. Into the middle of a generated sector (out of any system's
// reach), till the far play lists a fight out (“Fighting near …”, at its
// height: events/playFar.js, on __universeDebug.state.fights); then, once
// nothing else holds the fights off, 1,500 from it, till a skirmish is going there, its hunters the side's whose
// space it is, and listed for the map by the system's name; shot (`fights.jpg`). Each wait gives up after 30 s of the
// scene's clock or 120 s of the wall's, whichever first (the sectors'
// loading after a teleport, 300 s of the wall's).
//
// fightsStep({ page, fail, until, shots }) → { fights, skirmish } | undefined

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const MIDDLE = [120000, 0, 0]; // E:1,0's middle (address.js's sectorCentre(1, 0, 0))
const OFF = 1500; // how far from a fight out the ship is put (within farFights.js's FAR)
const PASS_END = 1e4; // seconds a leviathan's pass is stepped on by, past the end of any lane (leviathans.js)

export async function fightsStep({ page, fail, until, shots }) {
  const clock = () => page.evaluate(() => window.__universeDebug.state.clock);
  // (true once fn says so; false after 30 s of the scene's clock or 120 s of the wall's)
  const capped = async (fn, arg) => {
    const c0 = await clock();
    const t0 = Date.now();
    for (;;) {
      if (await page.evaluate(fn, arg)) return true;
      if ((await clock()) > c0 + 30 || Date.now() - t0 > 120000) return false;
      await page.waitForTimeout(500);
    }
  };
  const loaded = (c0) => window.__universeDebug.expanse.loaded().length >= 27 && window.__universeDebug.state.clock > c0;

  // 1. into the sector's middle, then out of the reach of the system it's in, if it's in one
  let c0 = await clock();
  await page.evaluate((p) => window.__universeDebug.teleport(p[0], p[1], p[2], 0, 0), MIDDLE);
  if (!(await until(loaded, c0, 300000))) return fail('fights: E:1,0 never loaded');
  const at = await page.evaluate((p) => {
    const d = window.__universeDebug;
    const n = d.expanse.nearestSystem(p);
    if (!n || n.dist > n.system.reach + 1000) return p;
    const out = n.system.at.map((c, i) => c + (i === 1 ? n.system.reach + 3000 : 0));
    d.teleport(out[0], out[1], out[2], 0, 0);
    return out;
  }, MIDDLE);
  c0 = await clock();
  if (!(await until(loaded, c0, 300000))) return fail('fights: the sectors round the middle never loaded');

  // 2. a fight out listed, named for its system, at its height
  const listed = (list) => (list ?? []).filter((f) => f.id.startsWith('fight:') && f.label?.startsWith('Fighting near ') && Number.isFinite(f.at?.[1]));
  const seen = await capped(() => (window.__universeDebug.state.fights ?? []).some((f) => f.id.startsWith('fight:') && f.label?.startsWith('Fighting near ') && Number.isFinite(f.at?.[1])), null);
  const read = await page.evaluate(() => {
    const d = window.__universeDebug;
    const s = d.state.ship;
    const h = d.events.here();
    return { ship: [s.x, s.y, s.z], fights: d.state.fights ?? [], here: { system: h.system?.id ?? null, holder: h.holder?.side ?? null, core: h.core } };
  });
  const out = listed(read.fights);
  if (!seen || !out.length) return fail(`fights: no fight out listed by ${at.map(Math.round)} (${JSON.stringify(read.here)}; fights ${JSON.stringify(read.fights.map((f) => f.id))})`);
  const where = (f) => ({ id: f.id, label: f.label, size: f.size, off: Math.round(Math.hypot(...f.at.map((c, i) => c - read.ship[i]))), up: Math.round(f.at[1] - read.ship[1]) });
  console.log(`fights    ${out.length} out ${JSON.stringify(out.map(where))} ${JSON.stringify(read.here)}`);

  // 3. 1,500 from the nearest: a skirmish there, the side's whose space it is
  // (once nothing else holds the fights off: playFar.js's `free`, no hunters,
  // capital ship, leviathans passing or meteors; what the director brought
  // on the way here, the life step's leviathans say, cleared, flown on or waited out)
  await page.evaluate((long) => {
    const d = window.__universeDebug;
    d.events.clear();
    d.hunters?.clear();
    d.meteors.clear();
    if (d.pieces.destroyerHere) d.pieces.leave(); // (a capital ship the director brought jumps out)
    if (d.leviathans.busy) d.leviathans.update(long, d.state.clock); // (a pass flown on to its end: a pod's takes 52 to 66 s of the clock, past the wait; the clear lets go of it, not its lane)
  }, PASS_END);
  const holding = () => {
    const d = window.__universeDebug;
    return [d.leviathans.busy && 'leviathans', d.hunters?.count && 'hunters', d.pieces.destroyerHere && 'a capital ship', d.meteors.count && 'meteors'].filter(Boolean);
  };
  if (!(await capped(() => {
    const d = window.__universeDebug;
    return !d.leviathans.busy && !d.hunters?.count && !d.pieces.destroyerHere && !d.meteors.count;
  }, null))) return fail(`fights: something else stayed on (${(await page.evaluate(holding)).join(', ')})`);
  const f = out[0];
  const by = await page.evaluate(
    ([f, off]) => {
      const d = window.__universeDebug;
      d.skirmishes?.clear(); // (one out ahead already going: the one here is wanted)
      const was = d.state.skirmishAt;
      d.state.skirmishAt = d.state.clock + 1e6; // (and none out ahead meanwhile)
      d.teleport(f.at[0] + off, f.at[1], f.at[2], Math.PI / 2, 0); // (facing it: the nose along −x)
      return { clock: d.state.clock, was };
    },
    [f, OFF],
  );
  const going = await capped(([f, by]) => {
    const d = window.__universeDebug;
    const sk = d.skirmishes?.active && d.skirmishes.info;
    const listed = (d.state.fights ?? []).some((x) => x.id === 'skirmish' && x.label?.startsWith('Fighting near ')); // (and the map has it, named for its system)
    return d.state.clock > by && Boolean(sk?.freighter) && Math.hypot(...sk.freighter.at.map((c, i) => c - f.at[i])) < 600 && listed;
  }, [f, by.clock]);
  const got = await page.evaluate((was) => {
    const d = window.__universeDebug;
    const h = d.events.here();
    d.state.skirmishAt = was; // (the skirmishes out ahead as they were)
    return { skirmish: d.skirmishes?.info ?? null, side: d.state.skirmishFamily, holder: h.holder?.side ?? null, system: h.system?.id ?? null, listed: (d.state.fights ?? []).map((x) => ({ id: x.id, label: x.label ?? null })) };
  }, by.was);
  if (!going) return fail(`fights: no skirmish at ${f.id} (${JSON.stringify(got)})`);
  if (got.holder && got.side !== got.holder) fail(`fights: a ${got.side} skirmish in ${got.holder}'s space`);
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, 'fights.jpg'), type: 'jpeg', quality: 80 });
  console.log(`fights    skirmish at ${f.id}: ${JSON.stringify({ side: got.side, holder: got.holder, system: got.system, hunters: got.skirmish.hunters, escort: got.skirmish.escort, listed: got.listed.find((x) => x.id === 'skirmish') ?? null })}`);
  return { fights: out.map(where), skirmish: got };
}
