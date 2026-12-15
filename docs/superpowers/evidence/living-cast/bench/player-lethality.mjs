// Sim 2: the player's guns against a real pack (hunterRules.js), with the real lock (targeting.js track), lead (intercept),
// assist bend (assist) and nose nudge (trackNudge via sight.js), the real ship model (ship.js step) and the real bolt pool (guns.js).
import { hr, shipjs, diffjs, tg, sightjs, gunsjs, seeded, DT, mean, sd, fmt, pct, createShield } from './lib.mjs';
const { SHIP, step, spawn, SPACE } = shipjs;
const { DIFFICULTY, packSkill } = diffjs;
const { AIM, nose, assistAmount, dirTo } = tg;
const SEEDS = Number(process.env.SEEDS ?? 40);
const SECONDS = Number(process.env.SECONDS ?? 90);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// pilots: what the hands do. Each returns { throttle, turn, climb, boost, fire }
const PILOTS = {
  // holds the trigger and the throttle, never touches the stick
  lazy: () => ({ throttle: 1, turn: 0, climb: 0, fire: true }),
  // the same, parked
  'lazy-parked': () => ({ throttle: 0, turn: 0, climb: 0, fire: true }),
  // steers at whatever is locked (or else the nearest hunter), as a person would: sees it `lag` seconds late, pushes the stick in proportion
  pursuit: (ctx) => {
    const seen = ctx.delayed;
    if (!seen) return { throttle: 1, turn: 0, climb: 0, fire: true };
    const n = tg.trackNudge(ctx.ship, seen, 1, null); // (re-used only for its ship-frame angles: recomputed below without its cone)
    const d = dirTo(ctx.ship, seen);
    const f = nose(ctx.ship);
    // yaw and pitch error in the level frame (bank ~0 in this sim)
    const a = tg.aimAngles(d);
    let dh = a.heading - ctx.ship.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const dp = a.pitch - (ctx.ship.pitch || 0);
    // (boosting after one that's fleeing and far: a broken pack flies home faster than the cruise, lane B)
    const far = Math.hypot(seen.x - ctx.ship.x, seen.y - ctx.ship.y, seen.z - ctx.ship.z) > 25;
    return { throttle: 1, turn: clamp(-dh * 3, -1, 1), climb: clamp(dp * 3, -1, 1), fire: true, boost: Boolean(ctx.fleeing && far && Math.abs(dh) < 0.3) };
  },
  // the pursuit, broken by a hard jink, the stick full over and up or down for 0.6 s, whenever a hunter
  // within 30 is coming at it nose-on (a pilot who sees one lined up and breaks), side to side in turn
  // (added by lane B, 2026-12-13: the pilot the design says should win hurt)
  'pursuit-jink': (ctx) => {
    const p = PILOTS.pursuit(ctx);
    const j = ctx.jink;
    if (ctx.t < j.until) return { ...p, turn: j.side, climb: j.climb };
    if (ctx.t - j.until > 0.8 && ctx.threat) {
      j.until = ctx.t + 0.6;
      j.side = -j.side;
      j.climb = j.side > 0 ? 0.7 : -0.7;
    }
    return p;
  },
};
export { PILOTS };

// device: the hand that aims ('mouse', 'pad', 'touch': targeting.js's ASSIST_BY, lane B); none, AIM's own cones as before
export function fight({ seed, level, pilot, assist = 1, track = 1, cadence = gunsjs.CADENCE.xwing, faction = 'empire', kinds, size, seconds = SECONDS, lag = 0.2, hull = 1, device = null, over = {} }) {
  const d = { ...DIFFICULTY[level], ...over }; // (over: a level's numbers changed, e.g. Hard at Normal's damage)
  const rand = seeded(seed);
  // (`hull` < 1: every kind's size scaled, so the hit ball is nearer what the drawn hull + graze gives in the real scene)
  const KINDS = hull === 1 ? hr.HUNTER_KINDS : Object.fromEntries(Object.entries(hr.HUNTER_KINDS).map(([k, v]) => [k, { ...v, size: v.size * hull }]));
  const hunt = hr.createHunt({ rand, kinds: KINDS, pressure: d.pressure ?? {} }); // (the level's hit budget, as hunters.js tunes it)
  const skill = packSkill(d.skill, { heat: 0, promote: d.promote, rand: seeded(seed * 7 + 1) });
  let ship = { ...spawn(null), x: 350, y: 0, z: 0, // (home's open space, ship.test.js's spot: the origin is inside Earth now)
    heading: 0, pitch: 0, speed: pilot === 'lazy-parked' ? 0 : SHIP.cruise };
  hunt.pack(faction, ship, { skill, more: d.size, heat: 0, first: false, size, kinds });
  const n0 = hunt.live.length;
  const hp0 = hunt.live.reduce((a, h) => a + h.hp, 0);
  const sh = createShield({ regen: d.regen });
  const state = { lock: null, cycle: 0 };
  const sight = sightjs.createSight(state);
  const sightIn = { speed: AIM.bolt, life: AIM.life, help: () => ({ assist, track }), tracks: () => true, foes: [], ...(device ? { device: () => device } : {}) };
  const guns = gunsjs.createGuns({ count: 40, point: () => ({ x: 0, y: 0, z: 0 }) });
  const out = { n0, hp0, skill, shots: 0, hits: 0, kills: 0, killAt: [], full: 0, part: 0, none: 0, locked: 0, frames: 0, escapedAt: null, clearedAt: null, dead: null, lockOff: [], firstLockAt: null, fled: 0, runDown: 0 };
  const hitSrc = [(from, to, b) => { const r = hunt.hit(from, to, b.punch); if (r) { out.hits += 1; if (r.down) { out.kills += 1; out.killAt.push(out.t); if (out.escapedAt !== null) out.runDown += 1; } } return r; }];
  let cool = 0;
  const hist = []; // (what the pursuit pilot sees, lag seconds late)
  const jink = { until: -1, side: 1, climb: 0.7 }; // (the jinking pilot's)
  for (let t = 0; t < seconds; t += DT) {
    out.t = t;
    // what the pilot aims at: the lead of the lock, else the nearest hunter
    let aimAt = state.lead ?? null;
    if (!aimAt) { let best = Infinity; for (const h of hunt.live) { if (h.pack.gone) continue; const dd = Math.hypot(h.pos.x - ship.x, h.pos.y - ship.y, h.pos.z - ship.z); if (dd < best) { best = dd; aimAt = { x: h.pos.x, y: h.pos.y, z: h.pos.z }; } } }
    hist.push(aimAt ? { ...aimAt } : null);
    const delayed = hist[Math.max(0, hist.length - 1 - Math.round(lag / DT))];
    // (a hunter within 30 coming at you nose-on: what the jinking pilot breaks for)
    const threat = hunt.live.some((h) => {
      if (h.pack.gone) return false;
      const dx = ship.x - h.pos.x, dy = ship.y - h.pos.y, dz = ship.z - h.pos.z;
      const d = Math.hypot(dx, dy, dz), v = Math.hypot(h.vel.x, h.vel.y, h.vel.z);
      return d < 30 && v > 1e-3 && (dx * h.vel.x + dy * h.vel.y + dz * h.vel.z) / (d * v) > 0.95;
    });
    const hands = PILOTS[pilot]({ ship, delayed, t, threat, jink, fleeing: Boolean(state.lockTarget?.fleeing) });
    const input = { throttle: hands.throttle, turn: hands.turn, climb: hands.climb, boost: Boolean(hands.boost) };
    const n = sight.nudge(ship, input, track);
    if (n) { input.turn = clamp(input.turn + n.turn, -1, 1); input.climb = clamp(input.climb + n.climb, -1, 1); }
    ship = step(ship, input, DT, [], SPACE).ship;
    for (const e of hunt.update(DT, ship)) {
      if (e.type === 'laser') sh.hit(e.damage * d.damage, t);
      else if (e.type === 'escaped') out.escapedAt ??= t;
      else if (e.type === 'fled') out.fled += 1; // (one of a broken pack got away home: lane B)
      else if (e.type === 'cleared') out.clearedAt ??= t;
    }
    sh.tick(DT, t);
    if (sh.st.dead !== null) { out.dead = t; break; }
    const cands = hunt.targets;
    sightjs.shotReach({ speed: 1, life: 1 }, ship, sightIn);
    sight.update(ship, cands, DT, sightIn);
    out.frames += 1;
    if (state.lockTarget) { out.locked += 1; out.firstLockAt ??= t; }
    cool -= DT;
    if (hands.fire && cool <= 0 && cands.length) { // (anything to shoot at: a broken pack flying home too, lane B)
      cool = cadence;
      const f = nose(ship);
      const dir = sight.aim(f, ship, assist);
      if (state.lead && sight.inReach()) {
        const k = assistAmount(f, dirTo(ship, state.lead), assist);
        if (k >= 1) out.full += 1; else if (k > 0) out.part += 1; else out.none += 1;
        out.lockOff.push(Math.acos(clamp(f[0] * dirTo(ship, state.lead)[0] + f[1] * dirTo(ship, state.lead)[1] + f[2] * dirTo(ship, state.lead)[2], -1, 1)));
      } else out.none += 1;
      out.shots += 1;
      guns.fire({ x: ship.x + dir[0] * 0.16, y: ship.y + dir[1] * 0.16, z: ship.z + dir[2] * 0.16 }, [dir], AIM.bolt + Math.max(0, ship.speed), { life: AIM.life, punch: 1, damage: 10, scale: 1 });
    }
    guns.step(DT, hitSrc);
    if (!hunt.count) { if (out.kills >= n0) out.clearedAt ??= t; break; }
    // (a broken pack flies home and can be run down, lane B: the fight goes on till each is down or away)
  }
  out.end = out.t;
  out.min = sh.st.min;
  out.taken = sh.st.taken;
  out.hpLeft = hunt.live.filter((h) => !h.pack.gone).reduce((a, h) => a + h.hp, 0);
  return out;
}

export function table(o) {
  const runs = [];
  for (let seed = 1; seed <= SEEDS; seed++) runs.push(fight({ seed, ...o }));
  const won = runs.filter((r) => r.dead === null && (r.clearedAt !== null || r.escapedAt !== null));
  const sum = (f) => runs.reduce((a, r) => a + f(r), 0);
  const firstKill = runs.filter((r) => r.killAt.length).map((r) => r.killAt[0]);
  // time per kill: gaps between kills (and from the first lock to the first kill)
  const gaps = [];
  for (const r of runs) { let prev = r.firstLockAt ?? 0; for (const k of r.killAt) { gaps.push(k - prev); prev = k; } }
  return {
    level: o.level, pilot: o.pilot, device: o.device ?? 'any (the old cones)', assist: o.assist ?? 1, track: o.track ?? 1, label: o.label ?? '',
    pack: mean(runs.map((r) => r.n0)).toFixed(1),
    'pack hp': mean(runs.map((r) => r.hp0)).toFixed(1),
    'won (cleared or they fled)': `${won.length}/${runs.length}`,
    'player died': `${runs.filter((r) => r.dead !== null).length}/${runs.length}`,
    'unresolved at cap': `${runs.filter((r) => r.dead === null && r.clearedAt === null && r.escapedAt === null).length}`,
    'ended by nerve/lose (escaped)': `${runs.filter((r) => r.escapedAt !== null).length}`,
    'run down as they fled (mean)': mean(runs.map((r) => r.runDown)).toFixed(2),
    'got away (mean)': mean(runs.map((r) => r.fled)).toFixed(2),
    'fight length s (won)': won.length ? fmt(won.map((r) => r.end), 1) : '-',
    'first kill at s': firstKill.length ? fmt(firstKill, 1) : '-',
    's per kill': gaps.length ? fmt(gaps, 1) : '-',
    'kills/fight': mean(runs.map((r) => r.kills)).toFixed(2),
    'shots/kill': (sum((r) => r.shots) / Math.max(1, sum((r) => r.kills))).toFixed(1),
    'hit%': ((100 * sum((r) => r.hits)) / Math.max(1, sum((r) => r.shots))).toFixed(1),
    'shots fully bent%': ((100 * sum((r) => r.full)) / Math.max(1, sum((r) => r.shots))).toFixed(1),
    'partly bent%': ((100 * sum((r) => r.part)) / Math.max(1, sum((r) => r.shots))).toFixed(1),
    'locked % of time': ((100 * sum((r) => r.locked)) / Math.max(1, sum((r) => r.frames))).toFixed(0),
    'median nose-off-lead at shot (deg)': (pct(runs.flatMap((r) => r.lockOff), 0.5) * 57.3 || 0).toFixed(1),
    'shield lost (mean)': mean(runs.map((r) => r.taken)).toFixed(0),
    'min shield (mean)': mean(runs.map((r) => r.min)).toFixed(0),
  };
}
// (run as a script; the benchmark test imports fight and table: scripts/ai-e2e/fight-bench.test.mjs)
const which = process.env.VITEST ? null : (process.argv[2] ?? 'base');
if (which === 'base') {
  for (const level of ['normal', 'hard', 'outlaw']) {
    for (const pilot of ['lazy', 'lazy-parked', 'pursuit']) {
      for (const [assist, track] of [[1, 1], [1, 0], [0, 1], [0, 0]]) console.log(JSON.stringify(table({ level, pilot, assist, track })));
    }
  }
} else if (which === 'hull') {
  for (const pilot of ['lazy', 'pursuit']) for (const [assist, track] of [[1, 1], [0, 0]]) console.log(JSON.stringify(table({ level: 'normal', pilot, assist, track, hull: 0.61, label: 'hit ball ~0.29 (hull-like) instead of 0.39' })));
} else if (which === 'ships') {
  for (const [k, c] of Object.entries(gunsjs.CADENCE)) console.log(JSON.stringify(table({ level: 'normal', pilot: 'lazy', cadence: c, label: `${k} cadence ${c}` })));
  console.log(JSON.stringify(table({ level: 'normal', pilot: 'lazy', assist: 1.6, track: 1.6, label: 'sliders at max 1.6' })));
} else if (which === 'kinds') {
  const packs = { '1x tieadvanced (Vader ace, hp7)': ['tieadvanced'], '1x slave1 (bounty, hp8)': ['slave1'], '3x interceptor': ['interceptor', 'interceptor', 'interceptor'], '3x gunboat (hp4 holdoff)': ['gunboat', 'gunboat', 'gunboat'], '3x tiebomber (hp3)': ['tiebomber', 'tiebomber', 'tiebomber'], '4x patrol (hp2)': ['patrol', 'patrol', 'patrol', 'patrol'], '1x cousins (hp9 quiet)': ['cousins'], '3x zigerion (flicker hp3)': ['zigerion', 'zigerion', 'zigerion'] };
  for (const [label, kinds] of Object.entries(packs)) for (const pilot of ['lazy', 'pursuit']) for (const [assist, track] of [[1, 1], [0, 0]]) console.log(JSON.stringify(table({ level: 'normal', pilot, assist, track, kinds, label })));
}
