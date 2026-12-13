// Sim 3: a nemesis meeting (npcRules.js + brains/nemesis.js) through the repo's own harness (brains/harness.js `meet`),
// with the roster's real rows (npcs/index.js) and the player's shield as scene.js runs it.
import { seeded, DT, mean, fmt, createShield, diffjs, shipjs } from './lib.mjs';
const R = new URL('../../../../../src', import.meta.url).pathname + '/components/universe';
const { meet, you } = await import(`${R}/npcs/brains/harness.js`);
const { NPCS } = await import(`${R}/npcs/index.js`);
const { NPC } = await import(`${R}/npcs/brains/common.js`);
const { SHIP } = shipjs;
const SEEDS = Number(process.env.SEEDS ?? 40);
const scr = (k) => ((Math.imul(k, 2654435761) ^ 0x9e3779b9) >>> 0) % 1000003;
const STEER = {
  'straight@cruise': (s) => ({ ...s, speed: SHIP.cruise, rate: 0 }),
  still: (s) => ({ ...s, speed: 0, rate: 0 }),
  'gentle-turn@cruise': (s) => ({ ...s, speed: SHIP.cruise, heading: s.heading + 0.4 * DT, rate: 0.4 }),
  'hard-turn@cruise': (s) => ({ ...s, speed: SHIP.cruise, heading: s.heading + 2.0 * DT, rate: 2.0 }),
  'boost-straight': (s) => ({ ...s, speed: SHIP.boost, rate: 0 }),
};
// passive: what it does to you when you do nothing. playerDps > 0: it also takes that many punches a second while it is a lockable target within `reach` (a stand-in for the guns: sim 2 measures the real ones)
function one({ who, steer, seed, level = 'normal', seconds = 120, dps = 0, reach = 54, memory = {} }) {
  const d = diffjs.DIFFICULTY[level];
  const sh = createShield({ regen: d.regen });
  let shots = 0, hits = 0, leftAt = null, why = null, firstShot = null, deadAt = null, gone = null, acc = 0, downAt = null, calls = 0;
  const dists = [];
  const modes = {};
  const seen = meet({
    brain: 'nemesis', npc: NPCS[who], at: { x: 0, y: 5, z: -40 }, seconds, seed: scr(seed), memory, steer: STEER[steer],
    each: (me, s, out, t) => {
      for (const e of out.events) {
        // NOTE scene.js:4309 calls hurt(e.damage) with no difficulty multiplier and no bucket for a character's shot
        if (e.type === 'shot') { shots += 1; firstShot ??= t; if (e.hit && deadAt === null) { hits += 1; sh.hit(e.damage, t); if (sh.st.dead !== null) deadAt = t; } }
        if (e.type === 'retreat') { leftAt ??= t; }
        if (e.type === 'gone') gone ??= t;
        if (e.type === 'downed') downAt ??= t;
        if (e.type === 'calls') calls += 1;
      }
      sh.tick(DT, t);
      if (me && !me.leaving) {
        const dd = Math.hypot(me.pos.x - s.x, me.pos.y - s.y, me.pos.z - s.z);
        dists.push(dd);
        modes[me.mind.mode] = (modes[me.mind.mode] ?? 0) + DT;
        if (dps > 0 && dd < reach) { acc += dps * DT; while (acc >= 1) { acc -= 1; seenRef.brains.hit(me.n, 1); } }
      }
    },
  });
  var seenRef = seen;
  return { shots, hits, leftAt, gone, deadAt, firstShot, taken: sh.st.taken, min: sh.st.min, dists, modes, downAt, calls, hpMax: seen.me.hpMax };
}
// (the harness hands `seen` back only at the end: for the dps runs, fly it by hand instead)
const { createBrains } = await import(`${R}/npcRules.js`);
const { fly } = await import(`${R}/npcs/brains/harness.js`);
function duel({ who, steer, seed, dps, reach = 54, seconds = 120, memory = {} }) {
  const rand = seeded(seed);
  const brains = createBrains({ rand, memory });
  brains.add(NPCS[who], { x: 0, y: 5, z: -40 });
  const sh = createShield({});
  let s = you(); let acc = 0; let leftAt = null, downAt = null, shots = 0, hits = 0, calls = 0, firstHitOnIt = null;
  const hpMax0 = brains.live[0].hpMax;
  let hpMax = hpMax0;
  for (let t = 0; t < seconds; t += DT) {
    s = fly(STEER[steer](s, t));
    const out = brains.update(DT, { you: s, hunters: [], stations: [], shield: sh.st.shield });
    for (const e of out.events) {
      if (e.type === 'shot') { shots += 1; if (e.hit) { hits += 1; sh.hit(e.damage, t); } }
      if (e.type === 'retreat') leftAt ??= t;
      if (e.type === 'downed') downAt ??= t;
      if (e.type === 'calls') calls += 1;
    }
    sh.tick(DT, t);
    const me = brains.live[0];
    if (!me) break;
    hpMax = me.hpMax;
    if (leftAt !== null) break;
    const dd = Math.hypot(me.pos.x - s.x, me.pos.y - s.y, me.pos.z - s.z);
    if (dps > 0 && dd < reach && brains.targets.length) { acc += dps * DT; while (acc >= 1 && brains.live[0]) { acc -= 1; firstHitOnIt ??= t; brains.hit(me.n, 1); } }
  }
  return { leftAt, downAt, shots, hits, calls, taken: sh.st.taken, min: sh.st.min, hpMax, firstHitOnIt };
}
const which = process.argv[2] ?? 'passive';
if (which === 'passive') {
  for (const who of ['vader', 'tammy', 'tuco']) for (const steer of Object.keys(STEER)) {
    const runs = []; for (let k = 1; k <= SEEDS; k++) runs.push(one({ who, steer, seed: k }));
    const all = runs.flatMap((r) => r.dists);
    const inRange = all.filter((x) => x < NPC.range).length / all.length;
    const modeT = {}; for (const r of runs) for (const [m, v] of Object.entries(r.modes)) modeT[m] = (modeT[m] ?? 0) + v; const tot = Object.values(modeT).reduce((a, b) => a + b, 0);
    console.log(JSON.stringify({ who, steer, hp: runs[0].hpMax, 'left at s': fmt(runs.filter((r) => r.leftAt !== null).map((r) => r.leftAt), 1), 'shots/min': fmt(runs.map((r) => (r.shots / (r.leftAt ?? 120)) * 60), 0), 'hits/min': fmt(runs.map((r) => (r.hits / (r.leftAt ?? 120)) * 60), 1), 'hit%': ((100 * runs.reduce((a, r) => a + r.hits, 0)) / Math.max(1, runs.reduce((a, r) => a + r.shots, 0))).toFixed(1), 'dmg/min': fmt(runs.map((r) => (r.taken / (r.leftAt ?? 120)) * 60), 0), 'player died': `${runs.filter((r) => r.deadAt !== null).length}/${runs.length}`, 'ttd s': runs.some((r) => r.deadAt !== null) ? fmt(runs.filter((r) => r.deadAt !== null).map((r) => r.deadAt), 0) : '-', 'min shield': mean(runs.map((r) => r.min)).toFixed(0), 'first shot s': fmt(runs.filter((r) => r.firstShot !== null).map((r) => r.firstShot), 1), 'time within NPC.range %': (100 * inRange).toFixed(0), 'median dist': all.sort((a, b) => a - b)[Math.floor(all.length / 2)].toFixed(1), modes: Object.fromEntries(Object.entries(modeT).map(([m, v]) => [m, `${((100 * v) / tot).toFixed(0)}%`])) }));
  }
} else if (which === 'duel') {
  // the guns as punches a second landing while it is in reach: 8.3/s is every X-wing bolt landing, 1.4/s is sim 2's measured hit rate for the pursuit pilot with assist (16% of 8.3), 0.6/s the lazy pilot's
  for (const who of ['vader', 'tammy', 'tuco']) for (const dps of [8.3, 1.4, 0.6, 0.3]) {
    const runs = []; for (let k = 1; k <= SEEDS; k++) runs.push(duel({ who, steer: 'straight@cruise', seed: k * 13 + 5, dps }));
    console.log(JSON.stringify({ who, 'punches/s landing': dps, hp: runs[0].hpMax, 'fight ends (retreat) at s': fmt(runs.filter((r) => r.leftAt !== null).map((r) => r.leftAt), 1), 'from first hit to retreat s': fmt(runs.filter((r) => r.leftAt !== null && r.firstHitOnIt !== null).map((r) => r.leftAt - r.firstHitOnIt), 1), 'downed': runs.filter((r) => r.downAt !== null).length, 'retreated': runs.filter((r) => r.leftAt !== null).length, 'calls events/meeting': mean(runs.map((r) => r.calls)).toFixed(2), 'its hits on you': fmt(runs.map((r) => r.hits), 1), 'shield lost': fmt(runs.map((r) => r.taken), 0), 'min shield': mean(runs.map((r) => r.min)).toFixed(0) }));
  }
} else if (which === 'memory') {
  // the same character met five times in one visit (memory kept): its hull and what it does differently
  const memory = {};
  for (let i = 1; i <= 6; i++) { const r = duel({ who: 'vader', steer: 'straight@cruise', seed: 100 + i, dps: 1.4, memory }); console.log(JSON.stringify({ meeting: i, hpMax: r.hpMax, 'retreat at s': r.leftAt?.toFixed(1), calls: r.calls, 'its hits': r.hits, 'shield lost': r.taken.toFixed(0), memory: memory.vader })); }
}
