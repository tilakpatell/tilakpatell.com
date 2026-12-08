// The signals played (signals.js's rules): a distress beacon blinking out
// ahead, and when you reach it a ship stranded there with pirates coming for
// it in two waves; a treasure signal, and when you reach it a cache to open
// (with a pirate pack by it now and then); a wormhole open a minute out
// ahead, that throws you far when you fly in; and a trader hailing you, the
// side's merchant alongside with a deal at the station near. One player of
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
//     and the trip there docks you at its shop) and traderPlan's merchant
//     come alongside (`npcs.add`); false with no characters (reduced
//     motion), that merchant already about, nothing picked (a trip on, or a
//     place of your own picked: the scene's to say), or, with a note, no
//     station near or no merchant on the side,
//   update(dt, t, live) → moving (a beacon blinking), each signal's step:
//     reached, the stranded ship put there (one of traffic's, on a path of
//     three at HOLD: going nowhere) and the waves packed after it (hunters.js,
//     the side's pirates); saved, a deed ('rescued') and a note; lost, a
//     burst where it went and the crew's line for one lost (the escort's,
//     'escortLost'); the cache shown, its guards, and opened, paid,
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
// and the cache (a small crate in the palette's grey; from mid up Meshy's
// canister in its place, when it comes). Each is hidden at rest.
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
import { paint, parts } from '../kit';
import { upgrade } from '../meshyProps';
import { noseFrame } from '../lanes';
import { NPCS } from '../npcs/index';
import { PALETTE } from '../palette';
import { SOLIDS } from '../ship';
import { pick as pickFaction } from '../sides';
import { EVENT } from '../words';
import { SIGNALS, STRANDED, WORMHOLE, createStranded, createTreasure, sectorsApart, signalAhead, signalSpot, traderPlan, wormholeFrom, wormholeSpot } from './signals';

// a beacon on screen (sizeAttenuation off: a share of the view's height), how
// far past the bloom's threshold its colour is lifted, and how fast it blinks
export const BEACON = Object.freeze({ scale: 0.035, glow: 2.6, blink: 5 });
const COLOUR = Object.freeze({ stranded: PALETTE.shot.hex, treasure: PALETTE.sun.hex });
const HOLD = 0.01; // the stranded ship's speed along its path of three (it holds nearly still past SIGNAL.life)
const LOST = 1.4; // the burst where it went (the escort's)

export function createSignalsPlay(deps) {
  const { group, hunters = null, traffic = null, npcs = null, pieces = null, universe = UNIVERSE, burn = () => {}, reduced = false } = deps;
  const { side: sideNow, emit = () => {}, deed = () => {}, pay = () => {}, note = () => {}, prepare = () => {}, solids = () => SOLIDS, pick = () => false, setCameFrom = () => {}, stowCache = () => null, deal = () => null } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, side, rule, run }
  let n = 0;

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
  const cacheOf = () => {
    if (cache) return cache;
    const crate = parts([[new THREE.BoxGeometry(3, 1.9, 1.9)], [new THREE.BoxGeometry(3.2, 0.28, 2.06), [0, 0.55, 0]], [new THREE.BoxGeometry(3.2, 0.28, 2.06), [0, -0.55, 0]]]);
    cache = new THREE.Mesh(crate, new THREE.MeshStandardMaterial({ color: PALETTE.grey.hex, roughness: 0.7, metalness: 0.3 }));
    cache.name = 'cache';
    upgrade(cache, 'canister', { tier: deps.tier ?? device().tier, free: true }); // (Meshy's canister in the crate's place, from mid up: ../meshyProps.js)
    return made(cache);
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
  const end = (kind) => {
    const s = on.get(kind);
    on.delete(kind);
    hide(beacons[kind]);
    if (kind === 'treasure') hide(cache);
    if (kind === 'wormhole' && open(s)) pieces.closeRift();
  };

  // the stranded ship's frame: the pirates on it, the waves, how it ends
  const stepStranded = (s, dt, live, you) => {
    const prey = s.run?.ship ?? null;
    // (gone another way: shot down by you, or off the end of its path)
    if (s.rule.phase === 'defend' && !prey?.parent) return end(s.kind);
    let near = 0;
    if (prey && hunters) for (const h of hunters.wire()) if (Math.hypot(h[2] - prey.position.x, h[3] - prey.position.y, h[4] - prey.position.z) < STRANDED.near) near += 1;
    for (const e of s.rule.step(dt, { you, on: near, cleared: !hunters?.count })) {
      if (e.type === 'reached') {
        // (level beside where you've come in: a path of three, going nowhere)
        const r = live ? noseFrame(live).r : [1, 0, 0];
        s.run = traffic.escort([0, 1.5, 3].map((k) => s.at.map((v, i) => v + r[i] * k)), HOLD, s.side);
        if (!s.run) return end(s.kind);
      } else if (e.type === 'wave') {
        if (live) hunters.pack(pickFaction(s.side, 'pirates'), live, { prey: s.run.ship, size: STRANDED.pack, ace: false });
      } else if (e.type === 'saved') {
        deed('rescued');
        note(EVENT.saved);
        emit({ type: 'event', id: 'saved' });
        end(s.kind);
      } else if (e.type === 'lost') {
        const at = s.run.kill();
        if (at) burn(at, LOST);
        emit({ type: 'event', id: 'escortLost' });
        end(s.kind);
      } else if (e.type === 'gone') end(s.kind);
    }
  };
  // the treasure's: the cache shown, its guards, opened
  const stepTreasure = (s, dt, live, you) => {
    for (const e of s.rule.step(dt, { you })) {
      if (e.type === 'reached') {
        hide(beacons.treasure);
        show(cacheOf(), s.at);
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
  const stepTrader = (s, dt) => {
    s.age += dt;
    if (s.age > EVENTS.trader.lasts[1] || !npcs?.live.some((m) => m.n === s.n)) end(s.kind);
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
  // a trader: the station its deal's at picked, and the side's merchant alongside
  const startTrader = (ship, side, ctx) => {
    if (!npcs) return false;
    const plan = traderPlan({ side, zones: ctx?.zones ?? [], ship });
    if (!plan) {
      if (ctx?.force) note(EVENT.noTrader);
      return false;
    }
    if (npcs.live.some((m) => m.npc.id === plan.npc) || !pick(plan.station.id)) return false; // (already about; or a trip on)
    const who = NPCS[plan.npc];
    const k = npcs.add(who, plan.at);
    register('trader', ship, plan.station.at, { n: k, age: 0 });
    // (and the deal's real: the station pays well for one good a while, market/events.js)
    const offer = deal(plan.station);
    note(offer ? `${EVENT.trader(who.name, plan.station.name)}. ${offer}` : EVENT.trader(who.name, plan.station.name));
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
      register(id, ship, at, { side, rule, run: null });
      // (a beacon followed to a cache: the cache itself there, the beacon being the one you followed)
      if (id === 'treasure' && ctx?.at) show(cacheOf(), at);
      else show(beaconOf(id), at);
      note(EVENT[id]);
      return true;
    },
    update(dt, t, live) {
      if (!on.size) return false;
      const you = live ? [live.x, live.y, live.z] : null;
      for (const s of [...on.values()]) STEP[s.kind](s, dt, live, you);
      // (blinking, and the cache turning; held still for a visitor who asks for less motion)
      const k = reduced ? 1 : 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * BEACON.blink));
      for (const b of Object.values(beacons)) if (b.visible) b.scale.setScalar(BEACON.scale * k);
      if (cache?.visible && !reduced) cache.rotation.y = t * 0.4;
      return !reduced && (on.has('stranded') || on.has('treasure'));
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
      glow?.dispose();
      for (const b of Object.values(beacons)) b.material.dispose();
      cache?.geometry.dispose();
      cache?.material.dispose();
    },
  };
}
