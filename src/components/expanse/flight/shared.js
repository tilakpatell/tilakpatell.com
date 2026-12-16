// The shared world over a planet: the other pilots and what everyone has
// built. Two paths that never mix (the spec's Pillar 3): the room
// (./online.js, Nostr, by cell) carries what dies in a second, poses and
// shots and the hints; the durable world (lib/durable's loader, Supabase)
// carries what is built and its health. A turret you build goes to the
// database first, then a `built` hint names its cell so the pilots near you
// ask for that cell now (realtime is the backstop for anyone whose relay
// missed it); a hint is never believed as the thing.
//
// Every client runs every turret it holds against the ships it sees, its
// own included: a turret's bolt at your ship is yours to take (your shield,
// then back up you go), your bolt on a turret is a hit the database counts
// (damage_entity), and at nothing the turret leaves everyone's world.
//
// With no durable layer (no Supabase in the build) building still works,
// for the visit only, and says so once. A thing built on an older ground
// (planetSpec.js's groundVersionOf) is drawn on the ground there is now.
//
// A world nothing may be built on (spec.buildable false: every generated
// planet but the fifty) is read-only: no sign-in and no durable write, B says
// so and builds nothing, X has nothing to take down, and a hit counts for
// nothing. It still reads what is stored there, so a turret a visitor built
// on it before it became read-only is drawn and stands (HANDOFF-universe's
// rule: nothing a visitor did is lost); the room is as it is everywhere.
//
// The room is the one `net` names (./flightProtocol.js's netKeyOf: the planet
// and the chart it is flown through), and so are its built hints' tags; what
// is built is kept under the planet's own id, so nothing stored moves.
//
// groundIdsOf(spec) → the roster ids whose builds stand on this ground, its own key first
// joined(loaders) → one loader's face over several planet ids'
// createSharedWorld({ parent, spec, net, palette, groundAt, tell, respawn, durable,
//   makeLoader, makeOnline, makeStructures, makePeers, makeBolts, signIn })
//   → { join(name | null, hidden, ally, quip), step(dt, ship, snap), draw(at), build(ship),
//       unbuild(ship), prompt(ship), pilots(), built(), stats(), dispose() }
// SHARED_KEYS: what it adds to the flight's keys.

import { client as durableClient, signIn as durableSignIn } from '../../../lib/durable/supabase';
import { createEntityLoader } from '../../../lib/durable/entityLoader';
import { cellOf } from '../../../lib/durable/entities';
import { groundVersionOf, planetSpecOf } from '../../../lib/land/flight/planetSpec';
import { SEEDED_EXPANSE } from '../../../lib/land/flight/planetTables';
import { gentleNear } from '../../../lib/land/flight/hosted';
import { chartOf } from '../../../lib/land/flight/sphere';
import { forwardOf } from './flightRules';
import { netKeyOf, worldKeyOf } from './flightProtocol';
import { BUILD, canBuild, grounded, nearestOwn, placementFor } from './buildRules';
import { BOLT, TURRET, aimTurret, boltHits, muzzleOf, newTurret, stepBolt } from './turretRules';
import { createFlightOnline } from './online';
import { createStructures } from './structures';
import { createPeers } from './peers';
import { createBolts } from './bolts';

// (what it adds to the flight's keys: ./keys.js's, pure, handed out here as ever)
export { SHARED_KEYS } from './keys';

const FIRE_EVERY = 0.25; // s between your bolts
const SHIELD = { full: 100, wait: 3, regen: 5 }; // regen a second, after `wait` s unhit
const TELL_EVERY = 0.25; // s between the HUD's 'shared' events
const TURRET_REACH = 5; // m: a bolt this close to a turret's head has hit it

// (the browser checks hand in a durable store of their own, in development only)
const devDurable = () => (import.meta.env?.DEV && typeof window !== 'undefined' ? (window.__FLIGHT_DURABLE__ ?? null) : null);

// Every roster id whose builds stand on this spec's ground, its own key first (flightProtocol.js's worldKeyOf).
// Astra's systems hold fewer bodies than the old generator's in places, so a seeded id's planet index wraps
// onto an earlier body (lib/space/oldIds.js's heldBody): e:1,0:0:5 opens e:1,0:0:1's world. Its room and new
// builds are the first id's; what was built under the others before the flip is read beside them.
export function groundIdsOf(spec) {
  const key = worldKeyOf(spec);
  if (!spec?.address) return [key];
  const more = SEEDED_EXPANSE.map(([id]) => id).filter((id) => id !== key && planetSpecOf(id)?.address === spec.address);
  return [key, ...more];
}

// Loaders of several planet ids answering as one (lib/durable/entityLoader.js's face): read from all, a new
// thing placed under the first, a removal or a hit sent to the one that holds the thing.
export function joined(loaders) {
  if (loaders.length === 1) return loaders[0];
  const holder = (id) => loaders.find((l) => l.get(id)) ?? loaders[0];
  return {
    update: (x, z) => loaders.forEach((l) => l.update(x, z)),
    on: (fn) => {
      const offs = loaders.map((l) => l.on(fn));
      return () => offs.forEach((off) => off());
    },
    get: (id) => holder(id).get(id) ?? null,
    all: () => loaders.flatMap((l) => l.all()),
    refetch: (key) => loaders.forEach((l) => l.refetch(key)),
    place: (e) => loaders[0].place(e),
    remove: (id) => holder(id).remove(id),
    damage: (id, amount) => holder(id).damage(id, amount),
    dispose: () => loaders.forEach((l) => l.dispose()),
  };
}

export function createSharedWorld({
  parent,
  spec,
  net = netKeyOf(worldKeyOf(spec)),
  palette,
  groundAt,
  tell = () => {},
  respawn = () => {},
  durable,
  makeLoader = (opts) => createEntityLoader(opts),
  makeOnline = (opts) => createFlightOnline(opts),
  makeStructures = createStructures,
  makePeers = createPeers,
  makeBolts = createBolts,
  signIn = durableSignIn,
}) {
  // (one ground, one set of builds: flightProtocol.js's worldKeyOf, an old id wrapped onto this world or its
  // own Astra address open the same)
  // (the ground its builds are stored on: planetSpec.js's groundVersionOf, a named world's own over the generated one)
  const groundVersion = groundVersionOf(spec);
  // (a named world on Astra's ground: a thing built on its hand-made ground is stood on the nearest gentle dry
  // land, the spot it was built on where that will do: buildRules.js's grounded, lib/land/flight/hosted.js)
  const chart = spec.dress && spec.hosted ? chartOf(spec.round.at, spec.round.radius) : null;
  const standNear = chart ? (x, z) => gentleNear(spec.hosted, chart, [x, z], FOOT) : null;
  const adrift = new Map();
  const FOOT = 4; // (metres: the ground a build stands on is gentle across this far each way)
  const readOnly = spec.buildable === false;
  const db = durable === undefined ? (devDurable() ?? durableClient()) : durable;
  // (and what was built under a seeded id that opens this ground too, read beside it: groundIdsOf)
  const loader = db ? joined(groundIdsOf(spec).map((id) => makeLoader({ client: db, planetId: id }))) : null;
  const local = new Map(); // id → entity: this visit's own, with no durable layer
  const structures = makeStructures(parent, palette);
  const peerShips = makePeers(parent, palette);
  const boltDraw = makeBolts(parent, palette);
  const turrets = new Map(); // id → a turret's aim (turretRules' newTurret)
  let online = null;
  let offOnline = () => {};
  let name = 'Pilot';
  let allyOf = () => false; // (the roster's allies: join's `ally`)
  let quipOf = () => null; // (what each of them has just said: join's `quip`)
  let owner = db || readOnly ? null : 'me'; // the database's id for you (signed in), or the visit's (none where nothing is yours)
  let signing = null;
  let busy = false; // a build or a take-down on its way
  let toldLocal = false;
  let toldGone = false;
  let localN = 0;
  let boltN = 0;
  let bolts = []; // { id, p, v, life, turret, mine }
  let fireIn = 0;
  let shield = SHIELD.full;
  let unhit = SHIELD.wait;
  let tellIn = 0;
  let disposed = false;
  const toast = (text) => tell('toast', { text });

  // what a held entity is, drawn and aimed
  const show = (e) => {
    // (a world that is a giant now, under Astra's generator, where the old one had ground: e:1,0:0:0, e:1,0:0:4
    // and e:1,0:2:0 of the roster. Nothing stands on a cloud deck, so what was built there is kept in the store
    // as it was, not drawn, and the visit says so once)
    if (spec.soft) {
      adrift.set(e.id, e);
      if (!toldGone) toast('The ground built on here is gone: what was built is kept, not shown.');
      toldGone = true;
      return;
    }
    const g = grounded(e, groundVersion, groundAt, standNear);
    // (no land in reach to stand it on: kept in the store as it was, not drawn, listed by adrift())
    if (g.adrift) {
      adrift.set(g.id, g);
      return;
    }
    adrift.delete(g.id);
    structures.set(g);
    if (g.type !== 'turret') return;
    const was = turrets.get(g.id);
    turrets.set(g.id, was ? { ...was, owner: g.owner ?? null, by: g.metadata?.by ?? null } : newTurret(g));
  };
  const hide = (id) => {
    structures.remove(id);
    turrets.delete(id);
  };
  const offLoader =
    loader?.on((e) => {
      if (e.type === 'add' || e.type === 'change') show(e.entity);
      else if (e.type === 'remove') hide(e.id);
      else if (e.type === 'error' && e.where === 'place') toast(placeRefused(e.error));
    }) ?? (() => {});
  const all = () => (loader ? loader.all() : [...local.values()]);
  const held = (id) => (loader ? loader.get(id) : local.get(id) ?? null);

  const signedIn = () => {
    if (owner || !db || readOnly) return Promise.resolve(owner);
    signing ??= Promise.resolve(signIn(db)).then((id) => {
      signing = null;
      owner = id ?? null;
      return owner;
    });
    return signing;
  };
  // (asked as you arrive, so B needn't wait on it)
  if (db && !readOnly) signedIn();

  function onRoom(e) {
    if (e.type === 'shot') bolts.push({ id: `b${boltN++}`, p: e.p, v: e.v, life: BOLT.life, turret: false, mine: false });
    else if (e.type === 'built') loader?.refetch(e.key);
    else if (e.type === 'gone') {
      // (the realtime DELETE is what takes it away; asking its cell again
      // only brings what changed, so a removal the hint names is waited for)
      const e2 = loader?.get(e.id);
      if (e2) loader.refetch(cellOf(e2.x, e2.z).join(','));
    }
  }

  async function build(ship) {
    if (busy) return;
    if (readOnly) return toast('Nothing can be built on this world.');
    const ground = groundAt(ship.x, ship.z);
    // (a soft world's ground is cloud: the flight flies through it, nothing stands on it)
    if (spec.soft) return toast('Nothing stands on a cloud deck.');
    const can = canBuild(ship, ground, spec.pois);
    if (!can.ok) return toast(can.why);
    const at = placementFor(ship, ground);
    if (!db) {
      const id = `local-${++localN}`;
      local.set(id, { id, type: 'turret', owner, ...at, hp: 100, metadata: { pilot: name, by: online?.selfId() ?? null }, terrainVersion: groundVersion });
      show(local.get(id));
      if (toldLocal) toast('Turret built.');
      else toast('Nothing is kept on this build.');
      toldLocal = true;
      return;
    }
    busy = true;
    try {
      if (!(await signedIn())) return toast('Building is off: the sign-in was turned away.');
      const placed = await loader.place({ type: 'turret', ...at, hp: 100, terrainVersion: groundVersion, metadata: { pilot: name, by: online?.selfId() ?? null } });
      if (!placed || disposed) return;
      toast('Turret built.');
      online?.built(placed.id, `${net}/${cellOf(placed.x, placed.z).join(',')}`);
    } finally {
      busy = false;
    }
  }

  async function unbuild(ship) {
    if (busy) return;
    const mine = readOnly || spec.soft ? null : nearestOwn(all(), ship, owner);
    if (!mine) return toast(`None of yours within ${BUILD.reach} m.`);
    if (!loader) {
      local.delete(mine.id);
      hide(mine.id);
      return toast('Turret taken down.');
    }
    busy = true;
    try {
      if (await loader.remove(mine.id)) {
        toast('Turret taken down.');
        online?.gone(mine.id);
      }
    } finally {
      busy = false;
    }
  }

  // a hit on a turret: the database's to count, or this visit's own
  function damage(t) {
    if (readOnly) return;
    if (loader) return void loader.damage(t.id, TURRET.damage);
    const e = local.get(t.id);
    if (!e) return;
    const hp = Math.max(0, e.hp - TURRET.damage);
    if (hp === 0) {
      local.delete(t.id);
      hide(t.id);
    } else show(local.set(t.id, { ...e, hp }).get(t.id));
  }

  function stepBolts(dt, me) {
    const next = [];
    for (const b of bolts) {
      let spent = false;
      if (b.turret && me && boltHits(b, dt, me)) {
        spent = true;
        shield -= TURRET.damage;
        unhit = 0;
      } else if (b.mine) {
        for (const t of turrets.values()) {
          // (your own turrets let your bolts by)
          if (t.owner === owner) continue;
          if (boltHits(b, dt, { x: t.x, y: t.y + TURRET.height, z: t.z }, TURRET_REACH)) {
            spent = true;
            damage(t);
            break;
          }
        }
      }
      const moved = spent ? null : stepBolt(b, dt);
      // (into the ground: gone)
      if (moved && !(moved.p[1] < groundAt(moved.p[0], moved.p[2]))) next.push(moved);
    }
    bolts = next;
  }

  // what the HUD shows: the prompt (B, or X by one of yours), the shield, who's near
  function prompt(ship) {
    const can = canBuild(ship, groundAt(ship.x, ship.z), spec.pois);
    const near = online?.peers() ?? [];
    return { build: can.ok && !spec.soft && !readOnly, unbuild: !readOnly && !spec.soft && Boolean(nearestOwn(all(), ship, owner)), shield: Math.round(shield), others: near.length, allies: near.filter((p) => allyOf(p.id)).length, kept: Boolean(db) && !readOnly };
  }

  return {
    // the builds here with no land in reach to stand on, kept as stored and not drawn: [{ id, type, owner, x, z }]
    adrift: () => [...adrift.values()].map(({ id, type, owner, x, z }) => ({ id, type, owner: owner ?? null, x, z })),
    // into the planet's room as `name` (null: out of it); `hidden(id)` is the
    // roster's blocks, `ally(id)` its allies and mates (the same key in every
    // room), asked as they're drawn and counted; `quip(id)` what one has just
    // said (the site's quick chat, which the planet's room doesn't carry),
    // asked as they're drawn
    join(next, hidden = () => false, ally = () => false, quip = () => null) {
      if (disposed) return;
      allyOf = ally;
      quipOf = quip;
      if (!next) {
        offOnline();
        online?.leave();
        online = null;
        return;
      }
      name = next;
      if (online) return;
      online = makeOnline({ planetId: net, name, hidden });
      offOnline = online.on(onRoom);
    },
    step(dt, ship, snap) {
      if (disposed) return;
      online?.update(ship);
      loader?.update(ship.x, ship.z);
      if (snap?.pressed?.has('KeyB') || snap?.tapped?.right) build(ship);
      if (snap?.pressed?.has('KeyX') || snap?.tapped?.left) unbuild(ship);

      // your guns
      fireIn -= dt;
      if ((snap?.action?.('fire') || snap?.pad?.rb) && fireIn <= 0) {
        fireIn = FIRE_EVERY;
        const [fx, fy, fz] = forwardOf(ship);
        const sp = BOLT.speed + ship.speed;
        const p = [ship.x + fx * 8, ship.y + fy * 8, ship.z + fz * 8];
        const v = [fx * sp, fy * sp, fz * sp];
        bolts.push({ id: `b${boltN++}`, p, v, life: BOLT.life, turret: false, mine: true });
        online?.shot({ x: p[0], y: p[1], z: p[2] }, v);
      }

      // every turret held, against every ship seen (yours too)
      const [fx, fy, fz] = forwardOf(ship);
      const me = { id: owner ?? online?.selfId() ?? 'me', x: ship.x, y: ship.y, z: ship.z, vx: fx * ship.speed, vy: fy * ship.speed, vz: fz * ship.speed };
      const targets = [me];
      for (const p of online?.peers() ?? []) {
        const [px, py, pz] = forwardOf(p.pose);
        targets.push({ id: p.id, x: p.pose.x, y: p.pose.y, z: p.pose.z, vx: px * p.pose.speed, vy: py * p.pose.speed, vz: pz * p.pose.speed });
      }
      for (const [id, t] of turrets) {
        const aimed = aimTurret(t, targets, dt);
        turrets.set(id, aimed);
        structures.aim(id, aimed.yaw, aimed.pitch);
        if (aimed.fireAt) bolts.push({ id: `b${boltN++}`, ...muzzleOf(aimed), turret: true, mine: false });
      }

      stepBolts(dt, me);
      unhit += dt;
      if (unhit >= SHIELD.wait) shield = Math.min(SHIELD.full, shield + SHIELD.regen * dt);
      if (shield <= 0) {
        shield = SHIELD.full;
        unhit = SHIELD.wait;
        bolts = bolts.filter((b) => !b.turret);
        toast('Shot down by a turret: back up you go.');
        respawn();
      }

      tellIn -= dt;
      if (tellIn <= 0) {
        tellIn = TELL_EVERY;
        tell('shared', prompt(ship));
      }
    },
    draw(at) {
      structures.draw(at);
      peerShips.draw(online?.peers() ?? [], at, allyOf, quipOf);
      boltDraw.draw(bolts, at);
    },
    build,
    unbuild,
    prompt,
    // for the planet map's markers (./mapRules.js's markersOf): the pilots heard round you, what's held round you
    pilots: () => online?.peers() ?? [],
    built: () => all(),
    stats: () => ({ structures: structures.count(), turrets: turrets.size, peers: peerShips.count(), drawnAt: peerShips.drawnAt?.() ?? null, bolts: bolts.length, shield, online: online?.status ?? 'off', room: online?.stats() ?? null, cell: online?.cell() ?? null, held: all().length }),
    // (the checks read what's held by id)
    get: held,
    dispose() {
      disposed = true;
      offLoader();
      offOnline();
      online?.leave();
      loader?.dispose();
      structures.dispose();
      peerShips.dispose();
      boltDraw.dispose();
      local.clear();
      turrets.clear();
    },
  };
}

// what the database said, as a toast
function placeRefused(error) {
  const m = String(error?.message ?? '');
  if (/point of interest/.test(m)) return 'Nothing can be built here.';
  if (/already/.test(m)) return 'You’ve built all you may on this planet.';
  return 'The turret wasn’t built: try again.';
}
