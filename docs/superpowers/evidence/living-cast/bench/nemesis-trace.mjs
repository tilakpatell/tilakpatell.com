// Sim 3b: a nemesis (npcRules.js + brains/nemesis.js, the roster's real row) against the player's real guns:
// lock (track), lead, assist bend, nose nudge, ship.js step, guns.js bolts; its shots at you are npcRules.js's dice.
import { shipjs, tg, sightjs, gunsjs, seeded, DT, mean, fmt, createShield } from './lib.mjs';
const R = new URL('../../../../../src', import.meta.url).pathname + '/components/universe';
const { createBrains } = await import(`${R}/npcRules.js`);
const { NPCS } = await import(`${R}/npcs/index.js`);
const { sweptSpheres } = await import(new URL('../../../../../src', import.meta.url).pathname + '/lib/combat/contact.js');
const { SHIP, step, spawn, SPACE } = shipjs;
const { AIM, nose, dirTo } = tg;
const SEEDS = Number(process.env.SEEDS ?? 40);
// (the fight starts in home's open space, OPEN: past the stations' ring and their reach, between two of them, short of the belt —
// ship.test.js's spot. The map's middle is Earth now, and a ship flown from the origin is inside the world)
const OPEN = { x: 350, y: 0, z: 0 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function duel({ trace = false, who, seed, pilot, assist = 1, track = 1, seconds = 120, cadence = gunsjs.CADENCE.xwing, memory = {} }) {
  const brains = createBrains({ rand: seeded(seed), memory });
  let ship = { ...spawn(null), ...OPEN, heading: 0, pitch: 0, speed: SHIP.cruise };
  brains.add(NPCS[who], { x: OPEN.x, y: OPEN.y + 5, z: OPEN.z - 40 }); // (where scene.js's own fallback puts it: 40 ahead, 5 up; scene.js:7322 meetNpc)
  const sh = createShield({});
  const state = { lock: null, cycle: 0 };
  const sight = sightjs.createSight(state);
  const sightIn = { speed: AIM.bolt, life: AIM.life, help: () => ({ assist, track }), tracks: () => true, foes: [] };
  const guns = gunsjs.createGuns({ count: 40, point: () => ({ x: 0, y: 0, z: 0 }) });
  const out = { shots: 0, landed: 0, its: 0, itsHits: 0, leftAt: null, downAt: null, calls: 0, firstHit: null, phaseAt: {}, breaks: 0, hpMax: brains.live[0].hpMax };
  const prev = { x: OPEN.x, y: OPEN.y + 5, z: OPEN.z - 40 };
  const stims = [];
  const src = [(from, to, b) => {
    stims.push({ type: 'shot', at: { ...from }, aim: { x: to.x, y: to.y, z: to.z }, radius: 160, from: 'you', loudness: 1 });
    const me = brains.live[0];
    if (!me || me.leaving) return null;
    const size = me.npc.size ?? 0.4;
    if (sweptSpheres(from, to, prev, me.pos, size * 0.9 + 0.12) === null) return null;
    out.landed += 1; out.firstHit ??= out.t;
    return brains.hit(me.n, b.punch);
  }];
  let cool = 0; const hist = [];
  for (let t = 0; t < seconds; t += DT) {
    out.t = t;
    const me0 = brains.live[0];
    const aimAt = state.lead ?? (me0 && !me0.leaving ? { ...me0.pos } : null);
    hist.push(aimAt ? { ...aimAt } : null);
    const seen = hist[Math.max(0, hist.length - 1 - 12)];
    const input = { throttle: 1, turn: 0, climb: 0, boost: false };
    if (pilot === 'pursuit' && seen) {
      const a = tg.aimAngles(dirTo(ship, seen));
      let dh = a.heading - ship.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      input.turn = clamp(-dh * 3, -1, 1); input.climb = clamp((a.pitch - (ship.pitch || 0)) * 3, -1, 1);
    }
    const n = sight.nudge(ship, input, track);
    if (n) { input.turn = clamp(input.turn + n.turn, -1, 1); input.climb = clamp(input.climb + n.climb, -1, 1); }
    ship = step(ship, input, DT, [], SPACE).ship;
    if (me0) { prev.x = me0.pos.x; prev.y = me0.pos.y; prev.z = me0.pos.z; }
    const res = brains.update(DT, { you: ship, hunters: [], stations: [], shield: sh.st.shield, stims: stims.splice(0) });
    for (const e of res.events) {
      if (e.type === 'shot') { out.its += 1; if (e.hit) { out.itsHits += 1; sh.hit(e.damage, t); } }
      else if (e.type === 'retreat') out.leftAt ??= t;
      else if (e.type === 'downed') out.downAt ??= t;
      else if (e.type === 'calls') out.calls += 1;
      else if (e.type === 'say' && ['half', 'fury', 'evade', 'bait'].includes(e.key)) { out.phaseAt[e.key] ??= t; }
    }
    sh.tick(DT, t);
    const me = brains.live[0];
    if (!me || out.leftAt !== null || sh.st.dead !== null) break;
    if (me.mind.mode === 'break' && me.mind.brokeAt === me.clock) out.breaks += 1;
    sightjs.shotReach({ speed: 1, life: 1 }, ship, sightIn);
    sight.update(ship, brains.targets, DT, sightIn);
    cool -= DT;
    if (cool <= 0) {
      cool = cadence; out.shots += 1;
      const dir = sight.aim(nose(ship), ship, assist);
      guns.fire({ x: ship.x + dir[0] * 0.16, y: ship.y + dir[1] * 0.16, z: ship.z + dir[2] * 0.16 }, [dir], AIM.bolt + Math.max(0, ship.speed), { life: AIM.life, punch: 1, damage: 10, scale: 1 });
    }
    guns.step(DT, src);
    if (trace && Math.round(t / DT) % 30 === 0) { const m = brains.live[0]; const d = Math.hypot(m.pos.x - ship.x, m.pos.y - ship.y, m.pos.z - ship.z); const off = Math.acos(clamp(nose(ship)[0] * (m.pos.x - ship.x) / d + nose(ship)[1] * (m.pos.y - ship.y) / d + nose(ship)[2] * (m.pos.z - ship.z) / d, -1, 1)); console.log(t.toFixed(1), "mode", m.mind.mode, "phase", m.mind.phase, "hp", m.hp, "dist", d.toFixed(1), "offNose", (off * 57.3).toFixed(0), "lock", !!state.lockTarget, "inReach", sight.inReach(), "leadT", state.lead?.t?.toFixed(2), "landed", out.landed, "shots", out.shots, "itsShots", out.its, "rate", ship.rate?.toFixed(2)); }
  }
  out.dead = sh.st.dead; out.taken = sh.st.taken; out.min = sh.st.min;
  return out;
}
{ const r = duel({ who: "vader", seed: 3, pilot: "pursuit", trace: true }); }
if (false) for (const who of []) for (const pilot of []) for (const [assist, track] of []) {
  const runs = []; for (let k = 1; k <= SEEDS; k++) runs.push(duel({ who, seed: k, pilot, assist, track }));
  const ended = runs.filter((r) => r.leftAt !== null);
  console.log(JSON.stringify({ who, hp: runs[0].hpMax, pilot, assist, track,
    'it retreats at s': fmt(ended.map((r) => r.leftAt), 1), 'retreated by hp (before the 90 s timer)': `${ended.filter((r) => r.leftAt < 89).length}/${runs.length}`, downed: runs.filter((r) => r.downAt !== null).length,
    'first hit on it at s': fmt(runs.filter((r) => r.firstHit !== null).map((r) => r.firstHit), 1), 'first hit → retreat s': fmt(ended.filter((r) => r.firstHit !== null && r.leftAt < 89).map((r) => r.leftAt - r.firstHit), 1),
    'your shots per hit': (runs.reduce((a, r) => a + r.shots, 0) / Math.max(1, runs.reduce((a, r) => a + r.landed, 0))).toFixed(1),
    'its hits on you': fmt(runs.map((r) => r.itsHits), 1), 'shield lost': fmt(runs.map((r) => r.taken), 0), 'player died': `${runs.filter((r) => r.dead !== null).length}/${runs.length}`,
    'half (falls back) said at s': fmt(runs.filter((r) => r.phaseAt.half != null).map((r) => r.phaseAt.half), 1), 'fury said at s': fmt(runs.filter((r) => r.phaseAt.fury != null).map((r) => r.phaseAt.fury), 1), 'calls': mean(runs.map((r) => r.calls)).toFixed(2) }));
}
