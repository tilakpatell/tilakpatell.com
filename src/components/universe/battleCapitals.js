// A battle's capital ships (battle.js fights the battle; this lays out its
// lines and fights its big ships): each side's in its line, the flagship in
// the middle and the escorts out to each side by their widths; every battery
// firing turbolasers at the other side's capital ships and point-defence at
// fighters (you too) that come close; a hull hit, a ship breaking up, and
// the set pieces' hold on them (galaxy/warpieces/): an ion cannon's hit,
// a ship wrecked outright, moved or turned. Pure (no three.js), tested in
// Node through battle.js.
//
// Each takes the battle's inner context `k` (battle.js's createBattle makes
// it): { b, rand, between, C, A, S, lines, attacker, defender, pending,
// newId(), youIn(), finish(winner, why, out), decides }.
// layCapitals(k, objectivesOn); fireBatteries(k, cap, dt); hullHit(cap,
// damage, out, spare); ageCapitals(k, dt, out); holdCapitals(k) gives the battle
// disable(id, s), wreck(id), moveCapital(cap, d) and turnCapital(cap, axis, a);
// shiftCapital(cap, d) and turnCapitalBy(cap, axis, a) move one with everything
// on it. With the battle fought as a fleet (k.fleet, battleFleet.js) a battery
// fires where the fleet says.

import { HULLS, SUBSYSTEMS, TURRETS } from './wars';
import { ZONE } from './capitalRules';
import { nearestOn } from '../../lib/combat/hulls';
import { BATTLE, UP, copy, cross, dist2, dot, len, norm, set, turnToward, v3, widthOf } from './battleKit';

// a turret's seated outboard hemisphere normal and hull side/deck flags
const turretMount = (cap, l) => {
  const [lx, ly] = l;
  const side = Math.abs(lx) > 0.02 ? (lx < 0 ? -1 : 1) : 0;
  const deck = ly < -0.05 ? -1 : 1;
  const nl = side ? norm(v3(side, deck * 0.35, 0)) : norm(v3(0, deck, 0.15));
  const normal = norm(v3(cap.right.x * nl.x + cap.up.x * nl.y + cap.fwd.x * nl.z, cap.right.y * nl.x + cap.up.y * nl.y + cap.fwd.y * nl.z, cap.right.z * nl.x + cap.up.z * nl.y + cap.fwd.z * nl.z));
  const dir = norm(v3(normal.x * 0.5 + cap.fwd.x * 0.86, normal.y * 0.5 + cap.fwd.y * 0.86, normal.z * 0.5 + cap.fwd.z * 0.86));
  return { side, deck, normal, dir };
};

// true when `dir` (unit vector) stays inside a turret's outboard arc and clear of its own hull/keel
export const turretInArc = (cap, tu, dir, arcCos) => {
  const T = BATTLE.turret;
  if (dot(tu.normal, dir) < arcCos) return false;
  if (tu.side === -1 && dot(cap.right, dir) > T.crossHull) return false;
  if (tu.side === 1 && dot(cap.right, dir) < -T.crossHull) return false;
  if (tu.deck === 1 && dot(cap.up, dir) < -T.crossDeck) return false;
  if (tu.deck === -1 && dot(cap.up, dir) > T.crossDeck) return false;
  return true;
};

// two-step projectile lead direction from `from` to moving target `(pos, vel)`
const leadDir = (from, pos, vel, speed, out) => {
  const d0 = Math.sqrt(dist2(from, pos));
  const t0 = Math.min(2.5, d0 / speed);
  const vx = vel?.x ?? 0, vy = vel?.y ?? 0, vz = vel?.z ?? 0;
  set(out, pos.x + vx * t0 - from.x, pos.y + vy * t0 - from.y, pos.z + vz * t0 - from.z);
  const t1 = Math.min(2.5, len(out) / speed);
  set(out, pos.x + vx * t1 - from.x, pos.y + vy * t1 - from.y, pos.z + vz * t1 - from.z);
  return norm(out);
};

// a point on a capital ship's hull, from its own frame (shares of its length) into the battle's
export const place = (cap, l, o = v3()) => set(o, cap.pos.x + (cap.right.x * l[0] + cap.up.x * l[1] + cap.fwd.x * l[2]) * cap.size, cap.pos.y + (cap.right.y * l[0] + cap.up.y * l[1] + cap.fwd.y * l[2]) * cap.size, cap.pos.z + (cap.right.z * l[0] + cap.up.z * l[1] + cap.fwd.z * l[2]) * cap.size);

// A capital ship's objectives seated on its hull, once, when its shapes are
// here (battle.js's capitalHit): each mark (a share of its length, by hand,
// for a model that has since been made again) moved to the plating nearest
// it, so the generator you are sent to is on the ship and not in the air
// beside it. One with no plating within SEAT of its mark stays a ball where
// it was.
const SEAT = 0.12;
export function seatObjectives(cap, hull) {
  cap.seated = true;
  for (const s of cap.subs) {
    if (!s.local || s.zone) continue;
    const on = nearestOn(hull, s.local);
    if (!on || on.distance > SEAT) continue;
    s.local = on.point;
    s.seated = true;
    place(cap, s.local, s.pos);
  }
}
// the objective a hit on the hull at `point` is on, the ship at `pose`
// (lib/combat/pose.js's): the nearest seated one within its reach (its `r`,
// ZONE times over, as capitalRules.js's parts), one of the `phase` that's on
// before any other
const SEATED = [0, 0, 0];
export function objectiveAt(cap, pose, point, phase) {
  let best = null;
  let near = Infinity;
  const m = pose.basis;
  for (const s of cap.subs) {
    if (!s.alive || s.hidden || !s.seated) continue;
    const [lx, ly, lz] = s.local;
    SEATED[0] = pose.at1[0] + (m[0] * lx + m[3] * ly + m[6] * lz) * pose.scale;
    SEATED[1] = pose.at1[1] + (m[1] * lx + m[4] * ly + m[7] * lz) * pose.scale;
    SEATED[2] = pose.at1[2] + (m[2] * lx + m[5] * ly + m[8] * lz) * pose.scale;
    const d = Math.hypot(point[0] - SEATED[0], point[1] - SEATED[1], point[2] - SEATED[2]);
    if (d > s.r * ZONE) continue;
    // (another phase's is taken only where none of this one's is in reach)
    const rank = d + (s.phase === phase ? 0 : 1e6);
    if (rank < near) {
      near = rank;
      best = s;
    }
  }
  return best;
}

// ── the capital ships, in their lines ──
export function layCapitals(k, objectivesOn) {
  const { b, C, A, S, lines, between, defender } = k;
  b.teams.forEach(({ side }, team) => {
    const dir = team === 0 ? 1 : -1; // the way to the other side
    // the ship the defender's objectives are on: its flagship, or (an
    // interdiction) the first Interdictor among its escorts, if it has one
    const inter = objectivesOn === 'interdictor' ? side.capitals.findIndex((c) => c.kind === 'interdictor') : -1;
    const objective = team === defender ? (inter >= 0 ? inter : 0) : -1;
    const line = v3(C.x - A.x * lines * dir, C.y, C.z - A.z * lines * dir);
    let flank = 0;
    // how far out each side of the line is taken, so far (the flagship's half, and a gap)
    const edge = [widthOf(side.capitals[0]) / 2 + 6, widthOf(side.capitals[0]) / 2 + 6];
    side.capitals.forEach((c, i) => {
      const flag = c.role === 'flagship';
      // the flagship in the middle of the line, the escorts out to each side by their widths, a little forward
      let out = 0;
      if (!flag) {
        const s = flank % 2;
        const w = widthOf(c);
        out = (s ? -1 : 1) * (edge[s] + w / 2);
        edge[s] += w + 6;
        flank += 1;
      }
      const fwd = v3(A.x * dir, 0, A.z * dir);
      const cap = {
        id: k.newId(),
        team,
        kind: c.kind,
        role: c.role,
        size: c.size,
        pos: v3(line.x + S.x * out + fwd.x * (flag ? 0 : 12 + 4 * (i % 2)), line.y + (flag ? 0 : i % 2 ? 7 : -6), line.z + S.z * out + fwd.z * (flag ? 0 : 12 + 4 * (i % 2))),
        fwd,
        up: v3(0, 1, 0),
        right: cross(UP, fwd),
        hull: c.hull,
        hullMax: c.hull,
        alive: true,
        dying: 0,
        disabled: 0, // seconds left of an ion cannon's hit
        objective: i === objective,
        tracked: i !== objective, // (the ship with the defender's objectives falls by them, not its hull)
        subs: [],
        spheres: [],
        turrets: [],
        flankFlak: [0, 0, 0], // port, spine, starboard cooldown budgets
        props: [], // (what a plan lays by it, moved with it: battleStages.js)
      };
      cap.spheres = (HULLS[c.kind] ?? [[0, 0.1]]).map(([z, r]) => ({ c: place(cap, [0, 0, z]), r: r * c.size }));
      cap.reach = c.size * 0.55;
      // (`pos`, the same point as `at`: a battery's a target a fighter can strafe, battleTactics.js)
      cap.turrets = (TURRETS[c.kind] ?? []).map((l, slot) => {
        const at = place(cap, l);
        const m = turretMount(cap, l);
        return { num: k.newId(), slot, fired: 0, at, pos: at, r: Math.max(0.35, 0.012 * c.size), turbo: between([0.5, 3.0]), flak: between([0.2, 0.9]), salvoTurbo: 0, salvoTurboWait: 0, salvoFlak: 0, salvoFlakWait: 0, turboAim: null, flakAim: null, hp: BATTLE.turretHp, alive: true, cap, battery: true, ...m };
      });
      if (i === objective) cap.subs = (SUBSYSTEMS[c.kind] ?? []).map((s, n) => ({ id: s.id, num: 3e6 + n, kind: s.kind, phase: s.phase, local: s.at, pos: place(cap, s.at), r: Math.max(0.6, s.r * c.size), hp: s.hp, hpMax: s.hp, dealt: 0, alive: true, cap }));
      b.capitals.push(cap);
    });
  });
}

// the capital ships where a level has them instead (a space level's own,
// galaxy/surface/missions/starfighter.js): `layout[team][i]` = { at, fwd }
// for the side's i-th ship, moved and turned there with everything on it,
// and held there (the fleet's push leaves it be)
export function placeCapitals(k, layout) {
  for (const cap of k.b.capitals) {
    const spot = layout?.[cap.team]?.[k.b.capitals.filter((c) => c.team === cap.team).indexOf(cap)];
    if (!spot) continue;
    shiftCapital(cap, v3(spot.at[0] - cap.pos.x, spot.at[1] - cap.pos.y, spot.at[2] - cap.pos.z));
    const f = norm(v3(...spot.fwd));
    const ax = cross(cap.fwd, f);
    const angle = Math.atan2(len(ax), dot(cap.fwd, f));
    if (angle > 1e-5) turnCapitalBy(cap, len(ax) > 1e-6 ? ax : cap.up, angle);
    cap.held = true;
  }
}

// ── the batteries ──
// you, flying a capital ship: how wide the heavy guns' spread on you is (map units, a capital ship's size here)
export const YOU_CAPITAL = Object.freeze({ size: 6 });
const aimAt = v3();
const tmp = v3();
const leadTmp = v3();
const spreadDir = (out, base, s, rand) => norm(set(out, base.x + (rand() - 0.5) * s, base.y + (rand() - 0.5) * s, base.z + (rand() - 0.5) * s));
const nearTmp = v3();
export function fireBatteries(k, cap, dt) {
  const { b, rand, between } = k;
  if (!cap.alive || cap.dying > 0 || cap.disabled > 0) return;
  const T = BATTLE.turret;
  const enemy = 1 - cap.team;
  if (!cap.flankFlak) cap.flankFlak = [0, 0, 0];
  for (let i = 0; i < 3; i++) cap.flankFlak[i] = Math.max(0, cap.flankFlak[i] - dt);
  let foes = null;
  for (const tu of cap.turrets) {
    if (!tu.alive) continue;
    tu.turbo -= dt;
    tu.flak -= dt;
    if (tu.salvoTurbo > 0) {
      tu.salvoTurboWait -= dt;
      if (tu.salvoTurboWait <= 0 && tu.turboAim && turretInArc(cap, tu, tu.turboAim, T.turboArcCos)) {
        tu.salvoTurbo -= 1;
        tu.salvoTurboWait = T.turboGap;
        tu.fired = (tu.fired ?? 0) + 1;
        b.fire(cap.team, tu.at, spreadDir(tmp, tu.turboAim, 0.012, rand), 'turbo');
      }
    }
    if (tu.salvoFlak > 0) {
      tu.salvoFlakWait -= dt;
      if (tu.salvoFlakWait <= 0 && tu.flakAim && turretInArc(cap, tu, tu.flakAim, T.flakArcCos)) {
        tu.salvoFlak -= 1;
        tu.salvoFlakWait = T.flakGap;
        b.fire(cap.team, tu.at, spreadDir(tmp, tu.flakAim, 0.06, rand), 'flak');
      }
    }
    // 1) Point-defence: slew onto nearest in-arc fighter (or player) and fire staggered 2-3 bolt salvos under flank cap
    let near = null;
    let nd = BATTLE.flak * BATTLE.flak;
    let hasNearDir = false;
    for (let i = 0; i < b.fighters.length; i++) {
      const f = b.fighters[i];
      if (!f.alive || f.team === cap.team) continue;
      const d = dist2(f.pos, tu.at);
      if (d >= nd) continue;
      leadDir(tu.at, f.pos, f.vel, BATTLE.bolts.flak.speed, leadTmp);
      if (!turretInArc(cap, tu, leadTmp, T.flakArcCos)) continue;
      nd = d;
      near = f;
      copy(nearTmp, leadTmp);
      hasNearDir = true;
    }
    const dy = k.youIn() && b.you.team !== cap.team ? dist2(b.you.pos, tu.at) : Infinity;
    const youReach = !k.pressure || dy < k.pressure.flak * k.pressure.flak;
    if (dy < nd && youReach) {
      leadDir(tu.at, b.you.pos, b.you.vel, BATTLE.bolts.flak.speed, leadTmp);
      if (turretInArc(cap, tu, leadTmp, T.flakArcCos)) {
        near = b.you;
        copy(nearTmp, leadTmp);
        hasNearDir = true;
      }
    }
    if (near && hasNearDir) {
      tu.dir = turnToward(tu.dir, nearTmp, T.flakRate * dt);
      const flank = (tu.side ?? 0) + 1;
      if (tu.flak <= 0 && tu.salvoFlak <= 0 && cap.flankFlak[flank] <= 0 && dot(tu.dir, nearTmp) >= T.aimCos) {
        const extra = rand() < 0.35 ? 2 : 1; // 2–3 bolt staggered salvo
        tu.flak = between(T.flakEvery);
        tu.salvoFlak = extra;
        tu.salvoFlakWait = T.flakGap;
        tu.flakAim = copy(tu.flakAim ?? v3(), nearTmp);
        cap.flankFlak[flank] = (extra + 1) / T.flakFlankCap;
        b.fire(cap.team, tu.at, spreadDir(leadTmp, nearTmp, 0.06, rand), 'flak');
      }
    }
    // 2) Heavy turbolasers: slew onto in-arc enemy capital sphere (or player flying a capital)
    const aim = k.fleet?.aim(cap, tu);
    const youCapital = !aim && k.youIn() && b.you.capital && b.you.team !== null && b.you.team !== cap.team;
    let wantTurbo = null;
    let turboFoe = null;
    let turboSp = null;
    if (aim) {
      const sp = aim.foe.spheres.find((s) => turretInArc(cap, tu, norm(set(tmp, s.c.x - tu.at.x, s.c.y - tu.at.y, s.c.z - tu.at.z)), T.turboArcCos));
      if (sp) {
        turboFoe = aim.foe;
        turboSp = sp;
        wantTurbo = tmp;
      }
    } else {
      foes ??= b.capitals.filter((c) => c.team === enemy && c.alive && c.dying <= 0);
      if (youCapital) {
        leadDir(tu.at, b.you.pos, b.you.vel, BATTLE.bolts.turbo.speed, leadTmp);
        if (turretInArc(cap, tu, leadTmp, T.turboArcCos)) wantTurbo = copy(tmp, leadTmp);
      }
      if (!wantTurbo) {
        for (const foe of foes) {
          const sp = foe.spheres.find((s) => turretInArc(cap, tu, norm(set(tmp, s.c.x - tu.at.x, s.c.y - tu.at.y, s.c.z - tu.at.z)), T.turboArcCos));
          if (sp) {
            turboFoe = foe;
            turboSp = sp;
            wantTurbo = tmp;
            break;
          }
        }
      }
    }
    if (wantTurbo) {
      if (!near) tu.dir = turnToward(tu.dir, wantTurbo, T.turboRate * dt);
      if (tu.turbo <= 0 && tu.salvoTurbo <= 0 && dot(tu.dir, wantTurbo) >= T.aimCos) {
        let shotDir = wantTurbo;
        if (turboSp && turboFoe) {
          const miss = !aim?.focus && rand() < 0.35 ? turboFoe.size * 0.2 : 0;
          set(aimAt, turboSp.c.x + (rand() - 0.5) * (turboSp.r + miss), turboSp.c.y + (rand() - 0.5) * (turboSp.r + miss), turboSp.c.z + (rand() - 0.5) * (turboSp.r + miss));
          const scattered = norm(set(leadTmp, aimAt.x - tu.at.x, aimAt.y - tu.at.y, aimAt.z - tu.at.z));
          if (turretInArc(cap, tu, scattered, T.turboArcCos)) shotDir = scattered;
        }
        tu.turbo = between(T.turboEvery);
        tu.salvoTurbo = rand() < 0.4 ? 2 : 1; // 2–3 bolt readable heavy salvo
        tu.salvoTurboWait = T.turboGap;
        tu.turboAim = copy(tu.turboAim ?? v3(), shotDir);
        tu.fired = (tu.fired ?? 0) + 1;
        b.fire(cap.team, tu.at, shotDir, 'turbo');
      }
    }
  }
}

// ── hit, and breaking up ──
// damage to a capital's hull (the ship with the defender's objectives takes
// none: it falls by them); `spare`: the AI's fire with the galaxy's director
// deciding the battle, which wears a hull down but never sinks it (a capital
// ship goes when the director says, the same for every pilot)
export function hullHit(cap, dmg, out, spare = false) {
  if (!cap.tracked || !cap.alive || cap.dying > 0) return;
  const d = dmg * (cap.disabled > 0 ? BATTLE.ionHull : 1);
  if (spare) {
    cap.hull = Math.max(Math.min(cap.hull, 1), cap.hull - d);
    return;
  }
  cap.hull -= d;
  if (cap.hull <= 0) {
    cap.hull = 0;
    cap.dying = cap.role === 'flagship' ? BATTLE.dying : 2.5;
    out.push({ type: 'impact', at: copy(v3(), cap.pos), size: cap.size * 0.3, shield: false });
  }
}
export function ageCapitals(k, dt, out) {
  const { b, attacker, defender } = k;
  for (const cap of b.capitals) {
    if (!cap.alive || cap.dying <= 0) continue;
    cap.dying -= dt;
    if (cap.dying > 0) continue;
    cap.dying = 0;
    cap.alive = false;
    out.push({ type: 'capital', id: cap.id, kind: cap.kind, team: cap.team, at: copy(v3(), cap.pos) });
    if (k.decides === false) continue; // (the director's battle ends when the director says)
    if (cap.objective && cap.role !== 'flagship') k.finish(attacker, cap.kind, out);
    else if (cap.role === 'flagship') k.finish(cap.team === defender ? attacker : defender, 'flagship', out);
  }
}

// ── the set pieces' hold: an ion cannon's hit, a ship wrecked, moved or turned ──
const points = (cap) => [cap.pos, ...cap.spheres.map((sp) => sp.c), ...cap.turrets.map((tu) => tu.at), ...cap.subs.map((sb) => sb.pos), ...cap.props.map((o) => o.pos)];
const rotate = (o, ax, c, sn) => {
  // Rodrigues: about the unit axis `ax`
  const d = dot(ax, o);
  const cx = ax.y * o.z - ax.z * o.y;
  const cy = ax.z * o.x - ax.x * o.z;
  const cz = ax.x * o.y - ax.y * o.x;
  return set(o, o.x * c + cx * sn + ax.x * d * (1 - c), o.y * c + cy * sn + ax.y * d * (1 - c), o.z * c + cz * sn + ax.z * d * (1 - c));
};
// a capital ship moved by `d`, and turned about `axis` by `angle`, with
// everything on it (battleFleet.js's push; holdCapitals' for the set pieces)
export function shiftCapital(cap, d) {
  for (const p of points(cap)) set(p, p.x + d.x, p.y + d.y, p.z + d.z);
  cap.moved = true;
}
export function turnCapitalBy(cap, axis, angle) {
  cap.moved = true;
  const ax = norm(copy(v3(), axis));
  const c = Math.cos(angle);
  const sn = Math.sin(angle);
  for (const dir of [cap.fwd, cap.up, cap.right]) norm(rotate(dir, ax, c, sn));
  for (const tu of cap.turrets) {
    if (tu.normal) norm(rotate(tu.normal, ax, c, sn));
    if (tu.dir) norm(rotate(tu.dir, ax, c, sn));
    if (tu.turboAim) norm(rotate(tu.turboAim, ax, c, sn));
    if (tu.flakAim) norm(rotate(tu.flakAim, ax, c, sn));
  }
  const o = cap.pos;
  for (const p of points(cap).slice(1)) {
    set(tmp, p.x - o.x, p.y - o.y, p.z - o.z);
    rotate(tmp, ax, c, sn);
    set(p, o.x + tmp.x, o.y + tmp.y, o.z + tmp.z);
  }
}

export function holdCapitals(k) {
  const { b, pending } = k;
  // a capital ship gone (the second Death Star's superlaser, a reactor blown from inside)
  b.wreck = (id) => {
    const cap = b.capitals.find((c) => c.id === id);
    if (!cap || !cap.alive || cap.dying > 0) return;
    cap.hull = 0;
    cap.dying = cap.role === 'flagship' ? BATTLE.dying : 2.5;
    pending.push({ type: 'impact', at: copy(v3(), cap.pos), size: cap.size * 0.3, shield: false });
  };
  b.disable = (id, seconds) => {
    const cap = b.capitals.find((c) => c.id === id);
    if (!cap || !cap.alive) return;
    cap.disabled = Math.max(cap.disabled, seconds);
    pending.push({ type: 'disabled', id, at: copy(v3(), cap.pos), size: cap.size });
  };
  // (a ship a set piece moves is its own from then on: the fleet's push leaves it be, `held`)
  b.moveCapital = (cap, d) => {
    shiftCapital(cap, d);
    cap.held = true;
  };
  b.turnCapital = (cap, axis, angle) => {
    turnCapitalBy(cap, axis, angle);
    cap.held = true;
  };
}
