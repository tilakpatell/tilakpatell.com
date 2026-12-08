// The planet powers played out on the universe map (B in flight, or the
// power bar's third tile): arms.js says what each crew has and when it comes
// back, cosmos.js moves the worlds, and this plays the power, turns what the
// physics does into fire, craters, sound and the crew's word, and keeps both
// across a visit. The scene makes it before the expanse (whose hook,
// `disturb`, is this player's cosmos), steps it before the expanse each frame
// and draws it after, and cancels a power in progress on a jump, a crash, a
// dive, on foot or in the nav map.
//
// - Force lift: the world the nose is on held in the Force (cosmos.js's
//   hold), carried ahead of the nose where you point, drawn in as the hold
//   goes on, and thrown along the nose (B again, or when the hold runs out).
// - Baradium payload: flown in to the world, homing, quicker the further it
//   has to go, and set off on its face (cosmos.js's strike).
// - Planet vaporiser: the beam held on the world while the nose is on it;
//   it heats, and boils away at full heat. Off it too long, out of range or
//   B again, and the beam stops (the world cools).
// - Planet magnet: the world drawn after the RV on the line to it, held off
//   its back, and let go on the path it has when the field runs out (or B).
// Nothing with motion reduced: nothing to use them on then, and the worlds stay where they are.
//
// createPlanetPlay({ parent, universe, tier, reduced, bodies, emit, note, shake, storage })
//   → { cosmos, setCrew(kind), press() → { ok, id } | { ok: false, why }, step(dt, t, ship, nose, held),
//       draw(dt, camera, root, on) → busy, cancel(), view(), debug, dispose() }
//   bodies(): the expanse's built bodies (near.js's); emit(e): the comms' { type: 'cataclysm', what, why, crew };
//   note(text, secs); shake(k); ship: { x, y, z }; nose: [x, y, z] (unit)

import { PLANET_KEPT, PLANET_POWERS, armsView, createArms, endArms, planetPowerOf, pressArms, readArmsKept, tickArms, writeArmsKept } from './arms';
import { createBursts } from './bursts';
import { createCosmos } from './cosmos';
import { createCraters } from './craters';
import { createRays } from './rays';
import * as sounds from './sounds';
import { boilTime, bySize, feel, liftPoint, offNose, pickTarget, towPoint } from './target';
import { createPlanetTile } from './tile';

export const COSMOS_KEPT = (universe) => `tp:cosmos:${universe}`;
const SAVE_EVERY = 4; // (seconds between saves of the worlds, while something has changed)
const LINE_GAP = 6; // (seconds between the crew's words on what the physics does)
const DENIED_FOR = 2000;
const LOSE_AFTER = 0.6; // (seconds the vaporiser's nose may be off its world before the beam stops)
const NOSE_OUT = 1.2; // (the payload leaves this far ahead of the ship's middle)
const FAR = 30000; // (a blow further than this is neither seen nor heard)

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const unit = (v) => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const shipAt = (s) => [s.x, s.y, s.z];

function localStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
const read = (storage, key) => {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
const write = (storage, key, value) => {
  try {
    storage?.setItem(key, value);
  } catch {
    // (storage full or refused: the worlds are kept for this visit only)
  }
};

export function createPlanetPlay({ parent, universe, tier = 'mid', reduced = false, bodies = () => [], emit = () => {}, note = () => {}, shake = () => {}, storage = localStore() }) {
  const cosmos = createCosmos();
  try {
    cosmos.load(JSON.parse(read(storage, COSMOS_KEPT(universe)) ?? 'null'));
  } catch {
    // (a save that doesn't read: the worlds start as the law has them)
  }
  const bursts = createBursts(parent, { tier });
  const rays = createRays(parent, { tier });
  const craters = createCraters();
  const tile = createPlanetTile();
  let kept = readArmsKept(read(storage, PLANET_KEPT));
  let arms = null;
  let crew = null;
  let act = null;
  let denied = null;
  let hum = null;
  let clock = 0;
  let lineAt = -Infinity;
  let saveIn = SAVE_EVERY;
  let dirty = false;
  let last = { t: 0, ship: null, nose: [0, 0, -1] };

  const keepArms = () => {
    kept = JSON.parse(writeArmsKept(kept, arms));
    write(storage, PLANET_KEPT, JSON.stringify(kept));
  };
  const keepWorlds = () => write(storage, COSMOS_KEPT(universe), JSON.stringify(cosmos.save(last.t)));
  const bodyOf = (id) => bodies().find((b) => b.row?.id === id) ?? null;
  const nameOf = (id) => cosmos.record(id)?.row?.name ?? bodyOf(id)?.row?.name ?? 'A world';
  // the star nearest a point, of the systems built round the ship (for the rock's light)
  const sunAt = (p) => {
    let best = null;
    let bestD = Infinity;
    for (const b of bodies()) {
      const s = b.system;
      if (!s?.at) continue;
      const d = (s.at[0] - p[0]) ** 2 + (s.at[1] - p[1]) ** 2 + (s.at[2] - p[2]) ** 2;
      if (d < bestD) {
        bestD = d;
        best = s.at;
      }
    }
    return best;
  };
  const sunWay = (b) => (b.system?.at && b.solid?.at ? unit(sub(b.system.at, b.solid.at)) : null);
  const say = (what, why = null) => emit({ type: 'cataclysm', what, why, crew });
  const sayBig = (why, k) => {
    if (k < 0.05 || clock - lineAt < LINE_GAP) return;
    lineAt = clock;
    say('big', why);
  };
  const refuse = (why) => {
    denied = { why, until: performance.now() + DENIED_FOR };
    sounds.refuse();
    say('refuse', why);
    return { ok: false, why };
  };

  const endAct = () => {
    if (!act) return;
    hum?.stop();
    hum = null;
    rays.beam(null);
    rays.arcs(null);
    rays.hold(null);
    rays.payload(null);
    act = null;
    endArms(arms);
    keepArms();
    dirty = true;
  };
  // a held world let go: thrown along the nose (Luke's), or on the path it has
  const letGo = (thrown) => {
    const rec = cosmos.record(act.id);
    if (rec && rec.mode === 'held') {
      const p = PLANET_POWERS[act.power];
      const v = thrown ? [rec.vel[0] + last.nose[0] * p.throw, rec.vel[1] + last.nose[1] * p.throw, rec.vel[2] + last.nose[2] * p.throw] : null;
      cosmos.release(act.id, v);
      if (thrown) sounds.fling();
    }
    endAct();
  };

  const start = (b) => {
    const p = PLANET_POWERS[arms.id];
    const from = shipAt(last.ship);
    const row = b.row;
    const planet = b.kind === 'moon' ? b.planet : null;
    const r = row.radius;
    const base = { power: arms.id, id: row.id, b, row, planet, system: b.system, r, age: 0 };
    if (arms.id === 'lift') {
      const d0 = len(sub(b.solid.at, from));
      act = { ...base, total: p.hold, d0 };
      cosmos.hold(row, planet, b.system, last.t, liftPoint(from, last.nose, r, d0, 0, p.reach), { stiff: p.stiff, most: bySize(p.most, r, 0.3, 1.4) });
      sounds.lift();
    } else if (arms.id === 'magnet') {
      act = { ...base, total: p.dur };
      cosmos.hold(row, planet, b.system, last.t, towPoint(from, b.solid.at, r, p.gap), { stiff: p.stiff, most: bySize(p.most, r, 0.3, 1.4) });
      hum = sounds.hum('magnet');
    } else if (arms.id === 'vaporiser') {
      const boil = boilTime(r, p.dur);
      act = { ...base, total: boil + 1, boil, off: 0 };
      cosmos.touch(row, planet, b.system, last.t);
      hum = sounds.hum('beam');
    } else {
      const d0 = len(sub(b.solid.at, from));
      const pos = [from[0] + last.nose[0] * NOSE_OUT, from[1] + last.nose[1] * NOSE_OUT, from[2] + last.nose[2] * NOSE_OUT];
      act = { ...base, total: 60, pos, speed: Math.max(p.speed, d0 / 4), trail: [[...pos]] };
      // (the world gets its record now, as the beam's does: the payload homes on where the record has it)
      cosmos.touch(row, planet, b.system, last.t);
      sounds.launch();
    }
    say('use');
  };

  // the act, a frame on: before the physics steps
  const playAct = (dt, t) => {
    const p = PLANET_POWERS[act.power];
    const from = shipAt(last.ship);
    act.age += dt;
    const rec = cosmos.record(act.id);
    if (!rec || rec.mode === 'gone') return endAct(); // (broken, boiled away, taken by its star: the events show it)
    if ((act.power === 'lift' || act.power === 'magnet') && rec.mode !== 'held') return endAct();
    if (act.power === 'lift') {
      if (act.age >= act.total) return letGo(true);
      cosmos.steer(act.id, liftPoint(from, last.nose, act.r, act.d0, act.age, p.reach));
    } else if (act.power === 'magnet') {
      if (act.age >= act.total) return letGo(false);
      cosmos.steer(act.id, towPoint(from, rec.pos, act.r, p.gap));
      hum?.level(Math.min(1, act.age * 2) * (1 - Math.max(0, act.age - act.total + 1)));
    } else if (act.power === 'vaporiser') {
      const off = offNose(from, last.nose, rec.pos, act.r);
      const far = len(sub(rec.pos, from)) - act.r > p.range * 1.25;
      act.off = off > p.cone || far ? act.off + dt : 0;
      if (act.off > LOSE_AFTER || act.age >= act.total) return endAct();
      if (act.off === 0) cosmos.heat(act.row, act.planet, act.system, t, dt / act.boil);
      hum?.level(act.off === 0 ? 0.6 + 0.4 * rec.heat : 0.25);
    } else {
      // the payload: homing on the world's middle, set off on its face
      const to = rec.pos;
      const d = sub(to, act.pos);
      const dist = len(d);
      const step = act.speed * dt;
      const dir = unit(d);
      if (dist - act.r <= step || act.age >= act.total) {
        const breaks = act.r < p.breaks;
        cosmos.strike(act.row, act.planet, act.system, t, { dir, kick: bySize(p.kick, act.r, 0.25, 1.5), size: bySize(p.crater, act.r, 0.35, 1.3), breaks, by: 'payload' });
        return endAct();
      }
      for (let i = 0; i < 3; i++) act.pos[i] += dir[i] * step;
      act.trail.push([...act.pos]);
      if (act.trail.length > 28) act.trail.shift();
    }
  };

  // what the physics did, seen, heard, felt and remarked on
  const show = (e) => {
    const from = last.ship ? shipAt(last.ship) : null;
    const at = e.at ?? e.starAt ?? cosmos.record(e.id)?.pos;
    const d = from && at ? len(sub(at, from)) : Infinity;
    if (e.type === 'loose') return;
    dirty = true;
    if (e.type === 'away') {
      if (d < FAR) note(`${nameOf(e.id)} was flung out of its system`, 3);
      return;
    }
    if (d > FAR) return;
    if (e.type === 'impact') {
      const rec = cosmos.record(e.on);
      const b = bodyOf(e.on);
      const r = rec?.r ?? b?.row?.radius ?? 10;
      const centre = rec?.pos ?? e.at;
      bursts.impact({ group: b && !b.gone ? b.body.group : null, centre, n: e.n, r, size: e.size, big: e.big });
      const f = feel(d, r, e.big);
      sounds.boom({ k: f.k, big: e.big });
      shake(f.shake);
      if (e.by === 'payload') sayBig('crater', f.k);
    } else if (e.type === 'shatter') {
      bursts.shatter({ centre: e.at, r: e.r, vel: e.vel });
      const f = feel(d, e.r, true);
      sounds.shatter({ k: f.k });
      shake(f.shake);
      sayBig('shatter', f.k);
      if (e.r > 5) note(e.why === 'tide' ? `${nameOf(e.id)} was torn apart by the tides` : `${nameOf(e.id)} broke apart`, 3);
    } else if (e.type === 'vapour') {
      bursts.vapour({ centre: e.at, r: e.r, fam: e.fam, vel: e.vel });
      const f = feel(d, e.r, true);
      sounds.vapour({ k: f.k });
      shake(f.shake);
      sayBig('vapour', f.k);
      note(`${nameOf(e.id)} boiled away`, 3);
    } else if (e.type === 'swallow') {
      bursts.swallow({ starAt: e.starAt, starR: e.starR, n: unit(sub(e.at, e.starAt)), r: e.r, shard: e.shard });
      if (e.shard) return;
      const f = feel(d, e.starR, true);
      sounds.swallow({ k: f.k });
      shake(f.shake * 0.6);
      sayBig('swallow', f.k);
      note(`${nameOf(e.id)} fell into its star`, 3);
    }
  };

  // the worlds hot now, for their glow
  const heats = () => {
    const out = [];
    for (const rec of cosmos.records()) {
      if (!(rec.heat > 0.02) || rec.mode === 'gone' || rec.kind === 'shard') continue;
      const b = bodyOf(rec.id);
      if (!b || b.gone) continue;
      out.push({ id: rec.id, group: b.body.group, r: rec.r, heat: Math.min(1, rec.heat), gas: rec.fam === 'gas' });
    }
    return out.sort((a, b) => b.heat - a.heat);
  };

  // the act as it looks now: after the expanse has put the worlds where the physics has them
  const drawAct = () => {
    const rec = cosmos.record(act.id);
    if (!rec || !last.ship) return;
    const from = shipAt(last.ship);
    const fade = Math.min(1, act.age * 3) * Math.min(1, Math.max(0, act.total - act.age) * 2);
    const face = (k) => {
      const u = unit(sub(from, rec.pos));
      return [rec.pos[0] + u[0] * act.r * k, rec.pos[1] + u[1] * act.r * k, rec.pos[2] + u[2] * act.r * k];
    };
    if (act.power === 'lift') rays.hold(act.b.gone ? null : { group: act.b.body.group, r: act.r, k: fade });
    else if (act.power === 'magnet') rays.arcs({ from, to: face(1.02), centre: rec.pos, r: act.r, k: fade });
    else if (act.power === 'vaporiser') {
      const nose = [from[0] + last.nose[0] * NOSE_OUT, from[1] + last.nose[1] * NOSE_OUT, from[2] + last.nose[2] * NOSE_OUT];
      rays.beam(act.off === 0 ? { from: nose, to: face(0.98), r: act.r, k: fade, heat: rec.heat } : null);
    } else rays.payload({ at: act.pos, trail: act.trail });
  };

  return {
    cosmos,
    setCrew(kind) {
      if (kind === crew) return;
      endAct();
      crew = kind;
      arms = reduced ? null : createArms(kind, kept, Date.now());
    },
    press() {
      if (reduced || !arms || !last.ship) return refuse('none');
      // (B again: Luke throws, the beam and the magnet let go; a payload in flight goes on)
      if (act) {
        if (act.power === 'lift') letGo(true);
        else if (act.power === 'magnet') letGo(false);
        else if (act.power === 'vaporiser') endAct();
        else return refuse('active');
        return { ok: true, id: arms.id };
      }
      tickArms(arms, Date.now());
      if (arms.uses <= 0) return refuse('empty');
      const b = pickTarget(bodies(), shipAt(last.ship), last.nose, PLANET_POWERS[arms.id].range);
      if (!b) return refuse('none');
      const r = pressArms(arms, Date.now());
      if (!r.ok) return refuse(r.why);
      start(b);
      keepArms();
      return r;
    },
    // before the expanse: the act steered, the physics stepped
    step(dt, t, ship, nose, held = false) {
      clock += dt;
      last = { t, ship, nose: nose ?? last.nose };
      if (arms && tickArms(arms, Date.now()) > 0) {
        keepArms();
        sounds.ready();
        say('ready');
        note(`${PLANET_POWERS[arms.id].name} ready`, 2.5);
      }
      if (reduced || held) return;
      if (act && ship) playAct(dt, t);
      cosmos.step(dt, t);
    },
    // after the expanse: what happened shown, the craters and the act drawn, the tile written
    draw(dt, camera, root = null, on = false) {
      for (const e of cosmos.drain()) show(e);
      if (act) drawAct();
      rays.heat(heats());
      rays.shards(cosmos.shards());
      craters.sync(bodies(), cosmos, sunWay);
      const busyRays = rays.update(dt, camera, sunAt);
      const busyBursts = bursts.update(dt, camera, sunAt);
      // (whether a world is under the nose and in range, for the tile: a touch screen shows it then)
      const aim = Boolean(on && arms && !act && last.ship && pickTarget(bodies(), shipAt(last.ship), last.nose, PLANET_POWERS[arms.id].range));
      if (arms) tile.place(root, on, armsView(arms, Date.now()), { act: act ? act.age / act.total : 0, denied, aim });
      let moving = false;
      for (const rec of cosmos.records()) if (rec.mode === 'loose' || rec.mode === 'held') moving = true;
      if (moving) dirty = true;
      saveIn -= dt;
      if (saveIn <= 0) {
        saveIn = SAVE_EVERY;
        if (dirty) keepWorlds();
        dirty = false;
      }
      return Boolean(act) || busyRays || busyBursts || moving;
    },
    // a power in progress stopped: a held world let go on the path it has, the beam off, a payload dropped
    cancel() {
      if (!act) return;
      if (act.power === 'lift' || act.power === 'magnet') letGo(false);
      else endAct();
    },
    view: () => (arms ? armsView(arms, Date.now()) : null),
    debug: {
      cosmos,
      arms: () => arms,
      act: () => act,
      target: () => (last.ship && arms ? (pickTarget(bodies(), shipAt(last.ship), last.nose, PLANET_POWERS[arms.id].range)?.row?.id ?? null) : null),
      fill() {
        if (!arms) return;
        arms.uses = PLANET_POWERS[arms.id].uses;
        arms.next = 0;
        keepArms();
      },
      craters: () => craters.count(),
      power: (kind) => planetPowerOf(kind),
      nose: () => [...last.nose],
    },
    dispose() {
      if (act) this.cancel();
      keepWorlds();
      bursts.dispose();
      rays.dispose();
      craters.dispose();
    },
  };
}
