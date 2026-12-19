// A bot playtest of the dogfight, in Node (no browser): a pilot model flies the
// map's own ship (ship.js's step) with the map's own sight and guns
// (lib/combat/flight's createSight and createGuns) against the hunters' own
// rules (hunterRules.js's createHunt), on a fixed 60 a second, seeded, and the
// fight is measured: how long to the first hit and to a kill, how many shots
// land, how much of the fight the target is in the picture, how long the pilot
// has nothing locked, how the fight is flown (on its tail or head-on), and
// what it costs you. The numbers a change to the fight is held against:
// docs/superpowers/evidence/space-combat/.
//
//   node scripts/dogfight-bot.mjs [--seeds 24] [--seconds 90] [--json] [--only duel,pack,ace] [--hands mouse,pad,touch]
//
// The pilot is a model, not a person: it sees what the HUD shows it (the lock
// and its lead, or the nearest foe by the radar), `react` seconds late, steers
// at it in proportion to how far off the nose it is, with a hand that wanders
// (`wander`, radians, a slow noise), and fires when the mark is within `pull`
// of the lead. A mouse's hand is steady and quick, a pad's and a thumb's on
// glass less so: PILOTS. It keeps the throttle open and boosts to close. What
// it cannot tell: the camera's own lag and lean (the picture is taken as the
// nose's own, the map's lens of FOV° up and down at 16:9), sound, and how a
// hit looks. The hunters are hit on their spheres (no hull is loaded in Node).

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : d;
};
const SEEDS = Number(opt('seeds', 24));
const SECONDS = Number(opt('seconds', 90));
const JSON_OUT = args.includes('--json');
const ONLY = opt('only', '').split(',').filter(Boolean);
const HANDS = opt('hands', 'mouse,pad,touch').split(',').filter(Boolean);
const DT = 1 / 60;
// the pilot's shields as the map has them on Normal: a hit costs 1.1 of its damage (difficulty.js), and they mend
// 12 a second once five seconds have gone by without one (scene.js's stats.delay); the first tables took 1 and 3
const HURT = Number(opt('hurt', 1.1));
const MEND_AFTER = Number(opt('mend', 5));

// the hands: seconds late, the wander of the aim (radians, about its standard deviation), how near the lead it pulls the trigger (radians)
export const PILOTS = {
  mouse: { react: 0.18, wander: 0.006, pull: 0.03 },
  pad: { react: 0.22, wander: 0.02, pull: 0.07 },
  touch: { react: 0.26, wander: 0.035, pull: 0.1 },
};
// the fights: who comes (hunt.pack's options), on the Empire's side
export const FIGHTS = {
  duel: { what: 'one TIE', pack: { size: 1, ace: false, kinds: ['tie'], more: 0, skill: 'regular' } },
  pack: { what: 'four TIEs and interceptors', pack: { size: 4, ace: false, kinds: ['tie', 'interceptor'], more: 0, skill: 'regular' } },
  ace: { what: 'an ace alone (seven hits)', pack: { size: 1, ace: false, kinds: ['tieadvanced'], more: 0, skill: 'veteran' } },
};

const { createServer } = await import('vite');
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const load = (p) => vite.ssrLoadModule(p);
  const { createHunt } = await load('/src/components/universe/hunterRules.js');
  const { SHIP, spawn, step } = await load('/src/components/universe/ship.js');
  const { FOV } = await load('/src/components/universe/flight.js');
  const { AIM, nose } = await load('/src/lib/combat/flight/targeting.js');
  const { createSight } = await load('/src/lib/combat/flight/sight.js');
  const { CADENCE, createGuns } = await load('/src/lib/combat/flight/guns.js');
  const { conj, fromAngles, rotate } = await load('/src/lib/flight/orient.js');

  const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const HALF_V = ((FOV / 2) * Math.PI) / 180;
  const HALF_H = Math.atan(Math.tan(HALF_V) * (16 / 9));
  // a point in the ship's own frame as the angles off its nose: { yaw (right +), pitch (up +), off }
  const offNose = (s, p, out) => {
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const dz = p.z - s.z;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const [x, y, z] = rotate(conj(fromAngles(s.heading || 0, s.pitch || 0, s.bank || 0)), [dx / l, dy / l, dz / l]);
    out.yaw = Math.atan2(x, -z);
    out.pitch = Math.asin(clamp(y, -1, 1));
    out.off = Math.acos(clamp(-z, -1, 1));
    out.dist = l;
    return out;
  };
  const inPicture = (a) => a.off < Math.PI / 2 && Math.abs(a.yaw) < HALF_H * 0.94 && Math.abs(a.pitch) < HALF_V * 0.94;

  function fight(name, hand, seed) {
    const rand = seeded(seed);
    const pilot = PILOTS[hand];
    const hunt = createHunt({ rand: seeded(seed + 17) });
    let s = { ...spawn(null), x: 4000, y: 0, z: 4000, heading: 0, pitch: 0, bank: 0, speed: SHIP.cruise };
    const state = { lock: null, cycle: 0, lockTarget: null, trackable: false, lead: null, hot: false };
    const sight = createSight(state);
    const guns = createGuns({ count: 40, point: () => ({ x: 0, y: 0, z: 0 }) });
    hunt.pack('empire', s, FIGHTS[name].pack);
    const foes0 = hunt.live.filter((h) => h.alive).length;
    const m = { t: 0, firstHit: null, shots: 0, hits: 0, kills: 0, killAt: [], lockedAt: new Map(), ttk: [], noLock: 0, lockOff: 0, lockOn: 0, noneSeen: 0, inReach: 0, hot: 0, tail: 0, headOn: 0, beam: 0, merges: 0, struck: 0, hurt: 0, shotAt: 0, dist: 0, fought: 0, cleared: null, down: null };
    let shield = 100;
    let sinceHit = 99;
    let cool = 0;
    let wx = 0;
    let wy = 0;
    const seen = []; // (what the pilot saw, `react` seconds ago)
    const a = { yaw: 0, pitch: 0, off: 0, dist: 0 };
    const b = { yaw: 0, pitch: 0, off: 0, dist: 0 };
    let closing = false;
    const sightIn = { speed: AIM.bolt + s.speed, life: AIM.life, help: () => ({ assist: 1 }), tracks: () => true, device: () => hand };
    const take = (from, to, shot) => {
      const got = hunt.hit(from, to, shot.punch);
      if (!got) return false;
      m.hits += 1;
      if (m.firstHit === null) m.firstHit = m.t;
      if (got.down) {
        m.kills += 1;
        m.killAt.push(m.t);
        const since = m.lockedAt.get(got.id);
        if (since !== undefined) m.ttk.push(m.t - since);
      }
      return true;
    };
    const sources = [take];
    for (let i = 0; m.t < SECONDS; i++) {
      m.t = i * DT;
      const cands = hunt.targets;
      const alive = hunt.live.filter((h) => h.alive && !h.pack.gone);
      if (!alive.length) {
        m.cleared = m.t;
        break;
      }
      sightIn.speed = AIM.bolt + Math.max(0, s.speed);
      sight.update(s, cands, DT, sightIn);
      const tgt = state.lockTarget;
      if (tgt && !m.lockedAt.has(tgt.id)) m.lockedAt.set(tgt.id, m.t);
      // what there is to steer at: the lock's lead, the lock, else the nearest of them (the radar's)
      let near = null;
      let nearD = Infinity;
      let anySeen = false;
      for (const h of alive) {
        offNose(s, h.pos, b);
        if (inPicture(b)) anySeen = true;
        if (b.dist < nearD) {
          nearD = b.dist;
          near = h.pos;
        }
      }
      const want = state.lead && sight.inReach() ? state.lead : tgt ? tgt.at : near;
      seen.push({ t: m.t, x: want.x, y: want.y, z: want.z, lead: Boolean(state.lead && sight.inReach()) });
      while (seen.length > 1 && seen[1].t <= m.t - pilot.react) seen.shift();
      const saw = seen[0];
      offNose(s, saw, a);
      // the hand wanders (a slow noise about nought)
      wx += (-wx * 2.5 + (rand() - 0.5) * 2 * pilot.wander * 9) * DT;
      wy += (-wy * 2.5 + (rand() - 0.5) * 2 * pilot.wander * 9) * DT;
      const stick = { turn: clamp((a.yaw + wx) / 0.3, -1, 1), climb: clamp((a.pitch + wy) / 0.3, -1, 1) };
      const f = sight.friction(s, undefined, 1);
      stick.turn *= f;
      stick.climb *= f;
      const nudge = sight.nudge(s, stick, 1);
      const input = { throttle: 1, boost: a.dist > 28 && a.off < 0.5, turn: clamp(stick.turn + (nudge?.turn ?? 0), -1, 1), climb: clamp(stick.climb + (nudge?.climb ?? 0), -1, 1) };
      s = step(s, input, DT, []).ship;
      // the trigger: the mark within `pull` of the lead as the pilot saw it, and the lead inside a bolt's life
      cool -= DT;
      if (saw.lead && a.off < pilot.pull && cool <= 0 && state.lead) {
        cool = CADENCE.falcon;
        const dir = sight.aim(nose(s), s, 1);
        guns.fire(s, [dir], sightIn.speed, { life: AIM.life, punch: 1 });
        m.shots += 1;
      }
      for (const e of hunt.update(DT, s)) {
        if (e.type === 'shot') m.shotAt += 1;
        if (e.type === 'laser') {
          m.struck += 1;
          m.hurt += e.damage;
          shield -= e.damage * HURT; // (Normal's share of a hit: difficulty.js)
          sinceHit = 0;
          if (shield <= 0 && m.down === null) m.down = m.t;
        }
      }
      // (the shields come back as the map's do: 12 a second, MEND_AFTER seconds after the last hit)
      sinceHit += DT;
      if (sinceHit > MEND_AFTER && shield < 100) shield = Math.min(100, shield + 12 * DT);
      guns.step(DT, sources);
      // the measures, a frame
      m.fought += DT;
      if (!anySeen) m.noneSeen += DT;
      const now = state.lockTarget;
      if (!now) m.noLock += DT;
      else {
        offNose(s, now.at, b);
        if (inPicture(b)) m.lockOn += DT;
        else m.lockOff += DT;
        m.dist += b.dist * DT;
        if (state.lead && sight.inReach()) m.inReach += DT;
        if (state.hot) m.hot += DT;
        // how the fight is flown: the angle between its way and the line from you to it (0: you are on its tail; π: head-on)
        const v = now.vel;
        const vl = Math.hypot(v.x, v.y, v.z) || 1;
        const dx = now.at.x - s.x;
        const dy = now.at.y - s.y;
        const dz = now.at.z - s.z;
        const cos = (v.x * dx + v.y * dy + v.z * dz) / (vl * (b.dist || 1));
        if (cos > 0.5) m.tail += DT;
        else if (cos < -0.5) m.headOn += DT;
        else m.beam += DT;
        // a merge: it was closing inside ten units and now it is opening
        const rate = (v.x * dx + v.y * dy + v.z * dz) / (b.dist || 1) - s.speed * Math.cos(b.off);
        if (closing && rate > 0 && b.dist < 10) m.merges += 1;
        closing = rate < 0;
      }
    }
    if (m.cleared === null && m.down === null) m.t = SECONDS;
    return { ...m, foes: foes0, locked: m.lockOn + m.lockOff };
  }

  const mid = (xs) => {
    const v = xs.filter((x) => x !== null && Number.isFinite(x)).sort((p, q) => p - q);
    return v.length ? v[Math.floor(v.length / 2)] : null;
  };
  const r1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
  const pct = (x) => Math.round(x * 100);
  const rows = [];
  for (const name of Object.keys(FIGHTS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    for (const hand of HANDS) {
      const runs = [];
      for (let seed = 1; seed <= SEEDS; seed++) runs.push(fight(name, hand, seed * 7919));
      const sum = (k) => runs.reduce((n, r) => n + r[k], 0);
      const fought = sum('fought');
      const locked = sum('locked');
      rows.push({
        fight: name,
        hand,
        fights: runs.length,
        firstHitS: r1(mid(runs.map((r) => r.firstHit))),
        neverHit: runs.filter((r) => r.firstHit === null).length,
        killS: r1(mid(runs.flatMap((r) => r.ttk))), // from the first lock on it to its kill
        clearedS: r1(mid(runs.map((r) => r.cleared))),
        cleared: runs.filter((r) => r.cleared !== null).length,
        hitRatePct: sum('shots') ? pct(sum('hits') / sum('shots')) : 0,
        shotsPerKill: sum('kills') ? r1(sum('shots') / sum('kills')) : null,
        shotsPerMin: r1((sum('shots') / fought) * 60),
        noLockPct: pct(sum('noLock') / fought),
        lockOutOfPicturePct: locked ? pct(sum('lockOff') / locked) : 0,
        noFoeInPicturePct: pct(sum('noneSeen') / fought),
        inReachPct: locked ? pct(sum('inReach') / locked) : 0,
        hotPct: locked ? pct(sum('hot') / locked) : 0,
        onItsTailPct: locked ? pct(sum('tail') / locked) : 0,
        headOnPct: locked ? pct(sum('headOn') / locked) : 0,
        mergesPerKill: sum('kills') ? r1(sum('merges') / sum('kills')) : null,
        meanRange: locked ? r1(sum('dist') / locked) : null,
        struckPerMin: r1((sum('struck') / fought) * 60),
        shotAtPerMin: r1((sum('shotAt') / fought) * 60),
        downed: runs.filter((r) => r.down !== null).length,
      });
    }
  }
  if (JSON_OUT) console.log(JSON.stringify({ seeds: SEEDS, seconds: SECONDS, fov: FOV, rows }, null, 2));
  else {
    console.log(`${SEEDS} fights each, ${SECONDS} s at most, 60 a second; the picture ${FOV}° up and down at 16:9`);
    for (const r of rows) {
      console.log(`\n${r.fight} (${FIGHTS[r.fight].what}), by ${r.hand}`);
      for (const [k, v] of Object.entries(r)) if (!['fight', 'hand'].includes(k)) console.log(`  ${k.padEnd(22)} ${v}`);
    }
  }
} finally {
  await vite.close();
}
