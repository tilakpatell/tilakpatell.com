// The signals played (signals.js's rules): a distress beacon blinking out
// ahead of a disabled ship, with two pirate waves if you answer; a treasure
// signal on a drifting cache you can open
// (with a pirate pack by it now and then); a wormhole open a minute out
// ahead, that throws you far when you fly in; and a trader hailing you, the
// side’s merchant waiting at the station where the deal is offered. One player of
// the events' contract (sceneEvents.js), registering each while it runs:
// one of each kind at a time.
//
// createSignalsPlay(deps) → {
//   kinds: SIGNALS ('stranded', 'treasure', 'wormhole', 'trader'),
//   start(id, ship, ctx) → whether it started: at `ctx.at` when the caller
//     says where (a beacon followed: the stranded ship's beacon there, or the
//     cache itself), else signals.js's signalSpot along the 3D nose, else,
//     forced, SIGNAL.near[0] straight ahead; false with no room, no side, one
//     of its kind already on, or (the stranded ship) no hunters or traffic.
//     A wormhole is the set pieces' rift (`pieces.rift`), a minute open and
//     three times the size, at wormholeSpot; false with no room or a rift
//     already open. A trader is the station picked (`pick`: J goes there,
//     and the trip there docks you at its shop) and traderPlan’s merchant
//     waiting at its berth once within flight range (`npcs.add`); false with no characters (reduced
//     motion), that merchant already about, nothing picked (a trip on, or a
//     place of your own picked: the scene's to say), or, with a note, no
//     station near or no merchant on the side,
//   update(dt, t, live) → moving (a beacon blinking), each signal's step:
//     reached, the first pirate wave sent to the disabled ship already at its beacon (hunters.js,
//     the side's pirates); saved, a deed ('rescued') and a note; lost, a
//     burst where it went and the crew's line for one lost (the escort's,
//     'escortLost'); the cache’s beacon quiets up close, its guards arrive, and it pays when opened,
//     the wormhole let go when its rift has closed, the trader when its
//     merchant's gone or after the most it lasts,
//   riftExit(ship) → { park, exit: null } | null: flown into while the rift
//     open is the wormhole's own (`ownsRift`), the throw by lane 4a's
//     wormholeExit from wormholeFrom(universe, ship, n): where you came in
//     marked (`setCameFrom`), how far said (EVENT.thrown, and the crew's
//     'thrown' lines), the wormhole let go; else null (the rest's to answer),
//   ownsRift: whether the rift open is the wormhole's,
//   running() → [{ id, kind, name, at, big, from }] (a trader's at is the
//     station the deal's at), count, busy (a stranded ship holds the
//     director: its row's `holds`), drop(id), clear() (an open wormhole
//     closed with it), dispose(),
// }
// Its looks, made when first wanted (and made ready then, `prepare`): a
// beacon for each kind (a sprite of a glow painted once, a fixed size on
// screen, its colour lifted past the bloom's threshold by hot(), blinking)
// and the cache (Meshy’s canister if ready when discovered, else a small
// crate in the palette’s grey). Each is hidden at rest.
//
// deps: values `group` (the map), `hunters`, `traffic` and `npcs` (the
// named characters; each null with reduced motion), `pieces` (the set
// pieces: the rift), `universe` (the seed: a pocket's own), `burn(at, size)`
// (a burst), `reduced` (no blink), `tier` (lib/device's, unless given); and, read when wanted, `side()` (the
// scene's holder-aware side), `emit` (the crew's lines), `deed(what)`,
// `pay(what, n)`, `note(text)` (the HUD's), `prepare(o)` (the scene's warm),
// `stowCache(at, key)` → the hold's line for the cache's goods, or null (the
// scene's: market/events.js's cacheYield into the crew's hold), `deal(station)`
// → the line for the trader's deal, or null (market/events.js's dealAt),
// `solids()` (the frame's), `pick(id)` → whether it picked it (the scene's:
// J goes there; not over a trip or a pick of your own),
// `setCameFrom(o)` (the events', sceneEvents.js's).

import * as THREE from 'three';
import { device } from '../../../lib/device';
import { hot } from '../../../lib/three/canvasTexture';
import { UNIVERSE, wormholeExit } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { fadeIn } from '../arrive';
import { NPC, apart } from '../npcs/brains/common';
import { paint, parts } from '../kit';
import { loadProp, propReady, upgrade } from '../meshyProps';
import { NPCS } from '../npcs/index';
import { PALETTE } from '../palette';
import { SOLIDS } from '../ship';
import { pick as pickFaction } from '../sides';
import { EVENT } from '../words';
import { SIGNAL, SIGNALS, STRANDED, WORMHOLE, createStranded, createTreasure, sectorsApart, signalAhead, signalSpot, strandedPath, traderPlan, wormholeFrom, wormholeSpot } from './signals';

// a beacon on screen (sizeAttenuation off: a share of the view's height), how
// far past the bloom's threshold its colour is lifted, and how fast it blinks
export const BEACON = Object.freeze({ scale: 0.035, glow: 2.6, blink: 5, acquire: 2 });
const COLOUR = Object.freeze({ stranded: PALETTE.shot.hex, treasure: PALETTE.sun.hex });
const LOST = 1.4; // the burst where it went (the escort's)

export function createSignalsPlay(deps) {
  const { group, hunters = null, traffic = null, npcs = null, pieces = null, universe = UNIVERSE, burn = () => {}, reduced = false } = deps;
  const { side: sideNow, emit = () => {}, deed = () => {}, pay = () => {}, note = () => {}, prepare = () => {}, solids = () => SOLIDS, pick = () => false, setCameFrom = () => {}, stowCache = () => null, deal = () => null, jumpCap = () => 'J' } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, side, rule, run }
  let n = 0;
  const traderAtExit = new WeakMap();

  // ── the looks ──
  let glow = null;
  const beacons = {};
  let cache = null;
  const glowTex = () =>
    (glow ??= paint(
      (g, w, h) => {
        const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.2, 'rgba(255,255,255,0.85)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.25)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
      },
      64,
      64,
    ));
  const made = (o) => {
    o.visible = false;
    group.add(o);
    prepare(o);
    return o;
  };
  const beaconOf = (kind) => {
    if (beacons[kind]) return beacons[kind];
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hot(COLOUR[kind], BEACON.glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, toneMapped: false }));
    b.name = `${kind} beacon`;
    b.scale.setScalar(BEACON.scale);
    b.frustumCulled = false; // (a fixed size on screen: its bounds are no guide)
    return (beacons[kind] = made(b));
  };
  const makeCache = () => {
    const crate = parts([[new THREE.BoxGeometry(3, 1.9, 1.9)], [new THREE.BoxGeometry(3.2, 0.28, 2.06), [0, 0.55, 0]], [new THREE.BoxGeometry(3.2, 0.28, 2.06), [0, -0.55, 0]]]);
    const mesh = new THREE.Mesh(crate, new THREE.MeshStandardMaterial({ color: PALETTE.grey.hex, roughness: 0.7, metalness: 0.3 }));
    mesh.name = 'cache';
    return made(mesh);
  };
  const show = (o, at) => {
    o.position.set(at[0], at[1], at[2]);
    o.visible = true;
  };
  const hide = (o) => {
    if (o) o.visible = false;
  };

  // whether the rift open is the wormhole's (the set pieces have the one)
  const open = (s) => {
    const a = s && pieces?.riftAt;
    return Boolean(a) && Math.abs(a.x - s.at[0]) + Math.abs(a.y - s.at[1]) + Math.abs(a.z - s.at[2]) < 1e-6;
  };
  // one let go, and its looks hidden (a wormhole's rift closed)
  const end = (kind, depart = false) => {
    const s = on.get(kind);
    on.delete(kind);
    if (s?.run?.present) {
      if (depart) s.run.depart();
      else traffic.end(s.run.id);
    }
    hide(beacons[kind]);
    if (kind === 'treasure') hide(cache);
    if (kind === 'wormhole' && open(s)) pieces.closeRift();
  };

  // the stranded ship's frame: the pirates on it, the waves, how it ends
  const stepStranded = (s, dt, live, you) => {
    const prey = s.run?.ship ?? null;
    // A civilian shot down before anyone answers leaves no encounter behind.
    if (!s.run.present) return end(s.kind);
    let near = 0;
    if (s.rule.phase === 'defend') for (const h of hunters.wire()) if (Math.hypot(h[2] - prey.position.x, h[3] - prey.position.y, h[4] - prey.position.z) < STRANDED.near) near += 1;
    for (const e of s.rule.step(dt, { you, on: near, cleared: !hunters?.count })) {
      if (e.type === 'wave') {
        if (live) hunters.pack(pickFaction(s.side, 'pirates'), live, { prey: s.run.ship, size: STRANDED.pack, ace: false });
      } else if (e.type === 'saved') {
        deed('rescued');
        note(EVENT.saved);
        emit({ type: 'event', id: 'saved' });
        end(s.kind, true);
      } else if (e.type === 'lost') {
        const at = s.run.kill();
        if (at) burn(at, LOST);
        emit({ type: 'event', id: 'escortLost' });
        end(s.kind);
      } else if (e.type === 'gone') end(s.kind, true);
    }
  };
  // the treasure's: the cache shown, its guards, opened
  const stepTreasure = (s, dt, live, you) => {
    for (const e of s.rule.step(dt, { you })) {
      if (e.type === 'reached') {
        hide(beacons.treasure);
      } else if (e.type === 'guards') {
        const who = pickFaction(s.side, 'pirates');
        if (who && live && hunters) hunters.pack(who, live, { size: STRANDED.pack, ace: false });
      } else if (e.type === 'opened') {
        pay('found', e.pay);
        // (and its goods into the hold: the market's, now and then the area's rare)
        const got = stowCache(s.at, `${s.id}:${Math.round(s.at?.x ?? s.at?.[0] ?? 0)},${Math.round(s.at?.z ?? s.at?.[2] ?? 0)}`);
        note(got ? `${EVENT.cache}. ${got}` : EVENT.cache);
        end(s.kind);
      } else if (e.type === 'gone') end(s.kind);
    }
  };

  // the wormhole's: let go once its minute's up (its rift closed)
  const stepWormhole = (s) => {
    if (!open(s)) end(s.kind);
  };
  // the trader's: over once its merchant's gone (left, or let go), or after the most it lasts
  const stepTrader = (s, dt, live) => {
    s.age += dt;
    if (s.age > EVENTS.trader.lasts[1]) return end(s.kind);
    if (s.n != null) {
      if (!npcs.live.some((m) => m.n === s.n)) end(s.kind);
    } else if (live && apart(live, s.berth) <= NPC.far) {
      // The hail carries further than the ship is visible. Meet the merchant at work.
      if (npcs.live.some((m) => m.npc.id === s.who.id)) return end(s.kind);
      s.n = npcs.add(s.who, s.berth, { established: true });
      if (s.n == null) end(s.kind);
    }
  };
  const STEP = { stranded: stepStranded, treasure: stepTreasure, wormhole: stepWormhole, trader: stepTrader };
  const register = (id, ship, at, more = {}) => {
    n += 1;
    on.set(id, { id: `${id}:${n}`, kind: id, name: EVENT.name[id], at, big: Boolean(EVENTS[id]?.big), from: [ship.x, ship.y, ship.z], ...more });
    emit({ type: 'event', id });
  };

  // a wormhole: the rift's mesh, a minute open, out ahead
  const startWormhole = (ship, round, rand) => {
    const at = pieces && wormholeSpot(ship, rand, round);
    if (!at || !pieces.rift(ship, { solids: round, life: WORMHOLE.life, r: WORMHOLE.r, at })) return false;
    register('wormhole', ship, at);
    on.get('wormhole').via = wormholeFrom(universe, ship, n);
    note(EVENT.wormhole);
    return true;
  };
  // A trader hails from the station selling the deal.
  const startTrader = (ship, side, ctx) => {
    if (!npcs) return false;
    const plan = traderPlan({ side, zones: ctx?.zones ?? [], ship });
    if (!plan) {
      if (ctx?.force) note(EVENT.noTrader);
      return false;
    }
    if (npcs.live.some((m) => m.npc.id === plan.npc) || !pick(plan.station.id)) return false; // (already about; or a trip on)
    const who = NPCS[plan.npc];
    register('trader', ship, plan.station.at, { n: null, berth: plan.at, stationId: plan.station.id, who, age: 0 });
    stepTrader(on.get('trader'), 0, ship);
    // (and the deal's real: the station pays well for one good a while, market/events.js)
    const offer = deal(plan.station);
    // (the Jump named as the player has it: J, a pad's, or on a touch screen the button's own label)
    const hail = EVENT.trader(who.name, plan.station.name, jumpCap());
    note(offer ? `${hail}. ${offer}` : hail);
    return true;
  };

  return {
    kinds: [...SIGNALS],
    start(id, ship, ctx = null) {
      if (!SIGNALS.includes(id) || !ship || on.has(id)) return false;
      const side = ctx?.side ?? sideNow();
      if (!side) return false;
      if (id === 'stranded' && (!hunters || !traffic || !pickFaction(side, 'pirates'))) return false;
      const round = ctx?.solids ?? solids();
      const rand = ctx?.rand ?? Math.random;
      if (id === 'wormhole') return startWormhole(ship, round, rand);
      if (id === 'trader') return startTrader(ship, side, ctx);
      const at = ctx?.at ?? signalSpot(ship, rand, round) ?? (ctx?.force ? signalAhead(ship, round) : null);
      if (!at) return false;
      const rule = id === 'stranded' ? createStranded({ at }) : createTreasure({ at, rand });
      let run = null;
      if (id === 'stranded') {
        const path = strandedPath(at, ship, round);
        run = path && traffic.escort(path, 0, side);
        if (!run) return false;
      } else {
        cache ??= makeCache();
        const tier = deps.tier ?? device().tier;
        // Choose the look before showing it; a late model is ready for the next cache.
        if (tier !== 'low' && !cache.userData.prop) {
          if (propReady('canister')) upgrade(cache, 'canister', { tier, free: true });
          else loadProp('canister');
        }
        show(cache, at);
      }
      register(id, ship, at, { side, rule, run, age: 0 });
      if (id === 'stranded' || !ctx?.at) {
        const beacon = beaconOf(id);
        beacon.material.opacity = 0;
        show(beacon, at);
      }
      note(EVENT[id]);
      return true;
    },
    update(dt, t, live) {
      if (!on.size) return false;
      const you = live ? [live.x, live.y, live.z] : null;
      for (const s of [...on.values()]) STEP[s.kind](s, dt, live, you);
      // (blinking, and the cache turning; held still for a visitor who asks for less motion)
      const k = reduced ? 1 : 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * BEACON.blink));
      for (const s of on.values()) {
        const b = beacons[s.kind];
        if (!b?.visible) continue;
        s.age += dt;
        const distance = you ? Math.hypot(you[0] - s.at[0], you[1] - s.at[1], you[2] - s.at[2]) : Infinity;
        const calling = s.rule.phase === 'calling' ? fadeIn(SIGNAL.life - s.age, BEACON.acquire) : 1;
        b.material.opacity = calling * fadeIn(s.age, BEACON.acquire) * fadeIn(distance - SIGNAL.reach, SIGNAL.reach);
        b.scale.setScalar(BEACON.scale * k);
      }
      if (cache?.visible && !reduced) cache.rotation.y = t * 0.4;
      return !reduced && (on.has('stranded') || on.has('treasure'));
    },
    // J clears the old scene in transit. Keep the merchant for this destination.
    outOfJump(j, park) {
      const trader = on.get('trader');
      if (trader && j?.id === trader.stationId) traderAtExit.set(j, trader);
      return park;
    },
    afterJump(j, park) {
      const trader = traderAtExit.get(j);
      if (!trader) return;
      traderAtExit.delete(j);
      trader.n = null;
      on.set('trader', trader);
      stepTrader(trader, 0, park);
    },
    riftExit() {
      const s = on.get('wormhole');
      if (!open(s)) return null;
      const exit = wormholeExit(s.via, universe);
      setCameFrom({ id: s.id, name: s.name, at: s.at, sector: s.via.sector });
      note(EVENT.thrown(sectorsApart(s.via.sector, exit.sector)));
      emit({ type: 'event', id: 'thrown' });
      end(s.kind);
      return { park: { x: exit.at[0], y: exit.at[1], z: exit.at[2], heading: exit.heading }, exit: null };
    },
    get ownsRift() {
      return open(on.get('wormhole'));
    },
    running: () => [...on.values()].map(({ id, kind, name, at, big, from }) => ({ id, kind, name, at, big, from })),
    get count() {
      return on.size;
    },
    get busy() {
      for (const s of on.values()) if (EVENTS[s.kind]?.holds) return true;
      return false;
    },
    drop(id) {
      for (const s of on.values()) if (s.id === id) return end(s.kind);
    },
    clear() {
      for (const kind of [...on.keys()]) end(kind);
    },
    dispose() {
      for (const kind of on.keys()) end(kind);
      glow?.dispose();
      for (const b of Object.values(beacons)) {
        b.removeFromParent();
        b.material.dispose();
      }
      cache?.removeFromParent();
      cache?.geometry.dispose();
      cache?.material.dispose();
    },
  };
}
