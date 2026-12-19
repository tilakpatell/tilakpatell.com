import * as T from 'three';
import { budget, device, holdsSharp, sharpness } from '../../lib/device';
import { handheld } from '../../lib/handheld';
import { createPace, RUNTIME_STEPS, RUNTIME_WAIT } from '../../lib/three/pace';
import { createRenderer, disposeTree, maxRatio } from '../../lib/three/renderer';
import { modelTexCap } from '../../lib/detail';
import { DECK_HATCH, destination, HOLOCOMM, smallScans, tourRatio, TRAINING, walk } from './rules';
import { createPicture, sharpen } from './picture';
import { createForce, facingOf } from './force';
import { IN_PLACE, spotOf, stationNear, TOUR_WORLD } from './capital/deck';
import { attackRows, readyAttack } from './capital/attackRules';
import { outWords } from './capital/damageRules';
import { helmInput, helmNote, steer } from './capital/helmRules';
import { whyWords } from './capital/words';
import { STATION_ROOMS } from './capital/rooms';
import { createWatch } from './capital/watch';
import { createFight } from './capital/fight';
import { createBridgeGlass } from './capital/bridgeGlass';
import { clearOfTable, HOLO_TABLE, holoNear, nextHoloRange } from './capital/holoRules';
import { createHoloTable } from './capital/holoTable';
import { createLaunchDeck, launchSummary, orderWingLaunch, selectCraft, stepLaunchDeck, WINGS } from './capital/launchRules';
import { outsideFor } from './capital/space';
import { alarmOf, setShip } from './shipState';
import { bakeTourRoom } from './roomBake';
import { outsideNow, setOutside } from './outsideState';
import { plan } from '../../lib/rooms/stream';
import { arrive, crossing, JOINS, layoutOf, toHull, turnOf, walked } from './shipWalk';
import { CAR, createCar, DECKS, DOORS } from './liftCar';
import { createPeople } from './people';
import { createPerson, stoodAt } from './deckPerson';
import { DOOR, apron, slide, stepOpen, wants, widen } from './deckDoor';
import { createDoorView } from './doorView';
import { createInteriorPathTracer } from '../../lib/three/interiorPathTrace';
import { ANSWER_KEYS, FORCE_KEYS, dispatch, modeOf } from './tourKeys';
import { createTourAddons } from './tourAddons';
import { ROOMS } from './shipPlan';
import { createWalker } from './walker';
import { ceilingOf, cineOf } from './walkView';
import { createTourCrew } from './tourCrew';
import { berthNear, berthPrompt, mayLaunch } from './hangarCraft';
import { createTourCache, isCacheableRoom, warmRoomsFor } from './preloadCache';
import { createBuildQueue } from './buildQueue';

// The Force's keys (lib/force/powers.js): one press a power; G again throws what the grip holds.
// At the helm, the ship's heavy attacks (lib/capital/attacks.js's), one key each.
export const ATTACK_KEYS = Object.freeze({ Digit1: 'broadside', Digit2: 'ionBarrage', Digit3: 'tractor', Digit4: 'squadrons', Digit5: 'orbitalStrike' });

// (./tourKeys.js's: the Force's keys in the modes where nothing else is bound to them)
export const POWER_KEYS = FORCE_KEYS;

const rooms = {
  exterior: [() => import('./exterior')],
  bridge: [() => import('./bridge'), 'bridge-metal'],
  corridor: [() => import('./corridor'), 'corridor-wear'],
  // the owner's passage placed whole again on the flight deck, between the hangar and the deck's lift
  flightway: [() => import('./corridor'), 'corridor-wear'],
  batteryway: [() => import('./corridor'), 'corridor-wear'],
  hangar: [() => import('./hangar'), 'bridge-metal', 'corridor-wear'],
  cockpit: [() => import('./cockpit'), 'bridge-metal', 'cockpit-bay'],
  training: [() => import('./training'), 'corridor-wear'],
  holocomm: [() => import('./holocomm')],
  gunnery: [() => import('./gunnery'), 'bridge-metal'],
  control: [() => import('./control'), 'bridge-metal', 'corridor-wear'],
  // the lift's car, ridden between the decks (./liftCar.js)
  lift: [() => import('./lift'), 'bridge-metal'],
  // the capital ship's stations taken: views that draw themselves (./capital/)
  ...STATION_ROOMS,
};

// (a page's callbacks a pooled tour takes afresh as another Interior holds it: ./tourPool.js)
const REBOUND = Object.freeze(['report', 'onLeave', 'onMenu', 'onForce', 'onFighterHit', 'onPower']);

function release(room) {
  if (!room) return;
  // (the bridge's fight beyond its glass and its holotable, kept with it while it stood built: show's)
  room._glass?.dispose();
  room._holo?.dispose();
  room.dispose?.();
  room.scene.traverse((o) => {
    if (o.isReflector || o.isInstancedMesh) o.dispose();
  });
  room.scene.environment?.dispose();
  disposeTree(room.scene, { keepShared: true });
  // Shared scan textures in room.maps are owned and disposed by tourCache on tour teardown.
}

// what the opener said lies outside her (the map's lift, the galaxy's boarding link; the tour's own
// standing orbit when nobody did), read once as the tour is made and turned by the helm each step
export const outsideTurner = (standing = outsideNow()) => (pose) => outsideFor(pose, standing);

export function create(canvas, ctx) {
  const frame = createRenderer(canvas, { alpha: false, toneMapping: T.ACESFilmicToneMapping, onLost: ctx.onLost });
  const pace = createPace({ steps: RUNTIME_STEPS, wait: RUNTIME_WAIT, steady: holdsSharp });
  const level = device().detail;
  const ratio = () => tourRatio({ w: width, h: height, level, base: maxRatio(), sharp: sharpness(), phone: handheld() });
  const { invalidate } = ctx;
  // (read from ctx as they are called: a pooled tour is rebound to the Interior that holds it now)
  const report = (state) => ctx.report?.(state);
  const onLeave = () => ctx.onLeave?.();
  const { samples } = budget();
  // (every map at the card's greatest anisotropy, but where the device row filters none: software GL)
  const aniso = budget().aniso > 1 ? frame.renderer.capabilities.getMaxAnisotropy() || 1 : 1;
  // the walked rooms through the one chain (./picture.js); the hull outside
  // and the fighter's cockpit draw straight, under three's ACES as before
  const picture = createPicture(frame.renderer, { level: device().detail, samples: Math.min(samples ?? 0, frame.renderer.capabilities.maxSamples ?? 0) });
  // (dev hook, scripts/imperial-tour-check.mjs: the chain, its passes to
  // switch off one at a time, and the renderer for a frame's counts)
  if (import.meta.env.DEV) window.__imperialTour = { picture, renderer: frame.renderer };
  const small = smallScans({ saveData: device().saveData, maxTexture: frame.renderer.capabilities.maxTextureSize, cap: modelTexCap() });
  const signal = new AbortController();
  const keys = new Set();
  const stick = new T.Vector2(), look = new T.Vector3();
  const vertical = new T.Vector3(0, 1, 0);
  const clamp = T.MathUtils.clamp;
  // the one ship of this hull, and where the player stands on it (./capital/watch.js)
  const watch = ctx.watch ?? createWatch();
  // the fight round it (./capital/fight.js): the enemy's line is one of the galaxy's own battles,
  // lent by the page (ctx.loadFoes: the galaxy's shared face), laid out once it has come
  // (ctx.onFighterHit: the page's, told when an enemy bolt meets the flown fighter)
  const fight = createFight(watch, { onFighterHit: (hit) => ctx.onFighterHit?.(hit) });
  // the decks read the one ship and what lies outside her as she heads now (./shipState.js, ./outsideState.js)
  const turned = outsideTurner();
  const unstep = watch.onStep(({ ship, pose }) => {
    setShip(ship);
    setOutside(turned(pose));
  });
  let glass = null, holo = null;
  const launchDeck = createLaunchDeck();
  fight.standing = TOUR_WORLD;
  let loadFoe = null;
  ctx.loadFoes?.().then((galaxy) => {
    if (!active) return;
    loadFoe = galaxy.loadFoe;
    // (which battle and which of its sides: the address may name them, &system=, &war= and &against=)
    fight.arm(galaxy.foeSide(ctx.system, { war: ctx.war, side: ctx.against }));
    if (holoMode && !watch.ship().target) {
      watch.stand('command');
      fight.nextTarget();
      invalidate();
    }
  }, () => {});
  let viaDeck = false, pending = null, said, helm = false, holoMode = false, holoSaved = null, holoGlide = null, aimed = '', rows = '', launchKey = '', holoKey = '', attacks = null, launchState = null, holoInfo = null, sortieHud = null, sortieAcc = 0, uiSyncAcc = 0.25;
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const easeQuint = (x) => {
    const u = Math.min(1, Math.max(0, x));
    return u * u * u * (u * (u * 6 - 15) + 10);
  };
  function startHoloGlide(c, toPos, toPitch, toYaw, duration = 0.55) {
    holoGlide = {
      fromPos: [c.position.x, c.position.y, c.position.z],
      fromPitch: c.rotation.x,
      fromYaw: c.rotation.y,
      toPos: [...toPos],
      toPitch,
      toYaw,
      elapsed: 0,
      duration,
    };
  }
  let current, busy = false, drag, active = true, door, entering, held, error;
  // Shared scan texture and warm-room cache (./preloadCache.js), capped by the device level.
  const tourCache = createTourCache({ maxWarmRooms: warmRoomsFor(level) });
  let interiorPT = null, interiorPTRoom = null;
  async function enablePathTracer(opts = {}) {
    if (!current || !active) return { available: false, reason: 'No active room' };
    if (opts.target === 'outside' || (!opts.interior && current.outside?.enablePathTracer)) {
      return current.outside.enablePathTracer(opts);
    }
    interiorPT ??= createInteriorPathTracer(frame.renderer, current.scene, current.camera, {
      onFallback: () => invalidate(),
    });
    const res = await interiorPT.enable({ ...opts, scene: current.scene, camera: current.camera });
    if (res.available) {
      interiorPTRoom = current.id;
      invalidate();
    }
    return res;
  }
  const disablePathTracer = () => {
    interiorPT?.dispose();
    interiorPT = null;
    interiorPTRoom = null;
  };
  // the rooms that stand built (./shipWalk.js's SHIP, by lib/rooms/stream.js's plan): the one drawn,
  // and those a doorway from it, so a door is walked through and nothing loads
  const built = new Map(), making = new Map();
  // (whether the tour is shown: put away, ./tourPool.js's parked, it hears no key and builds nothing ahead)
  let shown = true;
  // the lift's car (./liftCar.js): its door is a doorway of the deck it stands at, or is bound for
  const car = createCar();
  // the two people the ship is walked as (./people.js): the one walked now, and where the other was left
  const people = createPeople();
  // The doors of the ship's plan (./deckDoor.js): how open each walked doorway stands, by its join.
  // One door, two rooms' leaves: both slide together, and the room beyond is drawn through the
  // opening (./doorView.js) while it stands open.
  const opens = new Map();
  const doorView = createDoorView(frame.renderer, { level });
  const sideOf = (join, room) => (join.a.room === room ? join.a : join.b.room === room ? join.b : null);
  const farOf = (join, side) => (side === join.a ? join.b : join.a);
  // the doors of the room walked: each opens for the one walked within reach of it, the far
  // room's leaves with it; the passage's aft pair is the lift car's door, and goes as it goes
  function doors(dt) {
    const here = current;
    if (!here?.doors) return false;
    const { x, z } = here.camera.position;
    let moving = false;
    for (const join of JOINS) {
      const side = sideOf(join, here.id);
      if (!side || !here.doors[join.id]) continue;
      const was = opens.get(join.id) ?? 0;
      const open = stepOpen(was, wants(side, x, z), dt);
      opens.set(join.id, open);
      moving ||= open !== was;
      slide(here.doors[join.id].leaves, open);
      slide(built.get(farOf(join, side).room)?.doors?.[join.id]?.leaves, open);
    }
    // (a room's lift door, `lift-<deck>`, goes as the car's door at that deck goes)
    for (const [id, door] of Object.entries(here.doors)) if (id.startsWith('lift-')) slide(door.leaves, car.deck === id.slice(5) ? car.open() : 0);
    return moving;
  }
  // a room's walked floor, with the floor of each doorway that stands open (its apron, up to the
  // door's plane, where it is crossed) and the bridge tactical holotable pedestal footprint
  function floorOf(room) {
    const keepClear = (x, z) => room.id !== 'bridge' || clearOfTable(x, z);
    if (!room.doors) return room.id === 'bridge' ? { bounds: room.bounds, walkable: (x, z) => keepClear(x, z) && (!room.walkable || room.walkable(x, z)) } : room;
    let bounds = room.bounds;
    const aprons = [];
    for (const join of JOINS) {
      const side = sideOf(join, room.id);
      if (!side || (opens.get(join.id) ?? 0) < DOOR.pass) continue;
      bounds = widen(bounds, side, join.half);
      aprons.push([side, join.half]);
    }
    if (!aprons.length && room.id !== 'bridge') return room;
    const [left, right, front, rear] = room.bounds;
    const own = (x, z) => x >= left && x <= right && z >= front && z <= rear && keepClear(x, z) && (!room.walkable || room.walkable(x, z));
    return { bounds, walkable: (x, z) => aprons.some(([side, half]) => apron(side, half, x, z)) || own(x, z) };
  }
  // the room beyond each open doorway, drawn through it for this frame
  const pixels = new T.Vector2();
  function through() {
    if (!current?.doors) return;
    frame.renderer.getDrawingBufferSize(pixels);
    for (const join of JOINS) {
      const from = sideOf(join, current.id);
      const opening = from && current.doors[join.id];
      if (!opening) continue;
      const to = farOf(join, from);
      const far = built.get(to.room);
      const open = far ? opens.get(join.id) ?? 0 : 0;
      doorView.draw({ near: current, far, id: join.id, from, to, opening, camera: current.camera, open, width: pixels.x, height: pixels.y, shadows: far && shadowed(far) });
    }
  }
  // the one not walked, stood where he was left (./deckPerson.js): a figure each, made the first
  // time he is met, in whatever room's scene that is; the one walked is never drawn
  const figures = new Map(), figureJobs = new Map();
  // (one figure a person, made once: the one met, and the one an add-on stands, the kneeling Vader)
  function personOf(who) {
    if (!figureJobs.has(who)) figureJobs.set(who, createPerson(who, { level }).then((person) => {
      if (!active) return person?.dispose() ?? null;
      figures.set(who, person);
      return person;
    }, () => null));
    return figureJobs.get(who);
  }
  function staff() {
    const at = current && stoodAt(people, current.id);
    // (the room's crew, and the one stood with them, met as minds: ./tourCrew.js)
    if (current) crew.show(current, at ? { ...at, floor: groundOf(current, at.x, at.z) } : null);
    // (the one walked stands under the eye: ./walker.js puts him there each frame)
    for (const [who, made] of figures) if (made && who !== at?.who && who !== people.who) made.away();
    if (!at) return;
    const made = figures.get(at.who);
    if (made) return made.put({ ...at, floor: groundOf(current, at.x, at.z) }, current.scene);
    personOf(at.who).then((person) => person && staff());
  }
  // the rooms' add-ons (./tourAddons.js): the Emperor's holocomm on the bridge
  const addons = createTourAddons({ level, reduced: ctx.reduced, personOf, who: () => people.who, battle: () => battleOf(holo?.update(0)) });
  const battleOf = (snap) => (snap ? { foesRemaining: snap.counts.enemyCapitals + snap.counts.enemyFighters, capitalsRemaining: snap.counts.enemyCapitals, shieldsPct: Math.round(snap.own.shieldShare * 100) } : {});
  // the one walked, seen from behind him or out of his eyes (P, kept for the visit: ./walker.js)
  const walker = createWalker({ personOf, who: () => people.who, reduced: ctx.reduced });
  function toggleView() {
    walker.toggle();
    inform();
    invalidate();
  }
  // the crew met on the walk (./tourCrew.js): the right button held on one takes them, and G, R, F
  // and Q speak to them; a Force act is paid from the one meter and raises Vader's hand
  const crew = createTourCrew({
    container: ctx.el,
    can: (name, at) => force?.can(name, at) ?? false,
    pay: (name, at) => force?.pay(name, at, caster()) ?? { ok: false },
    gesture: (name) => people.who === 'vader' && walker.gesture(name),
    world: () => {
      const ship = watch.ship();
      const shields = ship?.systems?.shields;
      return {
        shieldsPct: shields?.max > 0 ? Math.round((100 * shields.health) / shields.max) : undefined,
        foesRemaining: holoInfo?.counts ? holoInfo.counts.enemyCapitals + holoInfo.counts.enemyFighters : undefined,
        battlePhase: fight.phase, fightEnd: fight.end?.how ?? 'none', alarm: alarmOf(ship),
      };
    },
  });
  // the keys' mode now (./tourKeys.js)
  const keyMode = () => modeOf({ room: current?.id, helm, holo: holoMode, call: addons.mode() === 'palpatine', talk: crew.talking(), duel: current?.fighting?.() });
  // a room walked on a person's own feet (not a view from outside, a seat, or a deck with a walker of its own)
  const onFoot = (room) => Boolean(room?.bounds) && !room.draw && !room.advance && room.id !== 'cockpit' && room.id !== 'exterior';
  const doorsNow = () => [...JOINS, DOORS.find((d) => d.deck === car.deck)];
  const byLift = (a, b) => DOORS.some((d) => d.a.room === a) && DOORS.some((d) => d.a.room === b);
  const roomOf = (deck) => DECKS.find((d) => d.deck === deck).room;
  function ride(deck) {
    if (!car.ride(deck)) return;
    // (the deck it is bound for is built on the way, and the one left is freed)
    stream();
    door = null;
    inform();
  }
  let width = 1, height = 1;

  function stop() {
    keys.clear();
    stick.set(0, 0);
    drag = null;
  }
  // the room's loose things as bodies, and the powers over them (./force.js)
  let force = null;
  function arm(room) {
    force?.dispose();
    force = null;
    if (!room.air) return;
    createForce({ scene: room.scene, room, renderer: frame.renderer, picture }).then(
      (f) => {
        if (active && current === room) force = f;
        else f.dispose();
      },
      (err) => import.meta.env.DEV && console.error('The Force is unavailable', err),
    );
  }
  const caster = () => ({ at: current.camera.position.toArray(), facing: facingOf(current.camera) });
  function power(name) {
    // (the Force is Vader's alone)
    if (!force || !current || busy || !people.has(name)) return { ok: false, why: 'unready' };
    const out = force.cast(name, caster(), performance.now() / 1000);
    // (the crew in reach feel it, the one it was turned on most)
    if (out?.ok !== false) crew.felt(name, current.camera.position.toArray(), current.camera.rotation.y, people.who);
    interiorPT?.notifyInput('power');
    ctx.onPower?.(name, out);
    invalidate();
    return out;
  }
  function sizePicture() {
    picture.setSize(width, height, frame.renderer.getPixelRatio());
  }
  function dress(room) {
    const r = frame.renderer;
    if (room.air) picture.room(room.scene, room.camera, room.air);
    else {
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1;
    }
  }
  function fit() {
    const { camera, fov } = current;
    camera.aspect = width / height;
    if (current.id === 'exterior') {
      const lens = Math.tan(T.MathUtils.degToRad(current.spots[current.spot].fov / 2));
      const scale = T.MathUtils.clamp(camera.aspect / (current.spot ? 1.46 : 1.72), 0.22, 1);
      camera.fov = Math.min(89, 2 * T.MathUtils.radToDeg(Math.atan(lens / scale)));
    } else camera.fov = Math.min(96, fov * Math.max(1, 1.15 / camera.aspect));
    camera.updateProjectionMatrix();
  }
  const holoPayload = (snap) =>
    snap
      ? {
          range: snap.range,
          target: snap.targetInfo,
          counts: snap.counts,
          own: {
            shieldPct: Math.round(snap.own.shieldShare * 100),
            shieldUp: snap.own.shieldUp,
            hullPct: Math.round(snap.own.hullShare * 100),
          },
        }
      : null;
  const launchRoom = () => holoMode || helm || current?.id === 'bridge' || current?.id === 'control' || current?.id === 'hangar';
  function inform() {
    if (!active) return;
    const showLaunch = launchRoom();
    const showHolo = holoMode || helm || current?.id === 'bridge';
    report({
      busy, door, error, entering,
      room: current?.id, spot: current?.spot,
      destinations: current?.destinations,
      note: current?.note?.() || said || null,
      helm, holoMode, duel: current?.fighting?.() ?? false,
      duelHud: current?.duelHud?.() ?? null,
      who: people.who,
      // the view walked in (P): behind him or out of his eyes
      view: walker.view,
      // the ship's plan, while it is open (M): where the one walked is, where the other was left, the car's deck
      schematic: planOpen ? { here: current?.id ?? null, other: people.at(people.other)?.room ?? null, car: car.deck } : null,
      attacks: helm || holoMode ? attacks : null,
      launch: showLaunch ? (launchState ?? launchSummary(launchDeck, watch, fight)) : null,
      holo: showHolo ? holoInfo : null,
      sortie: current?.id === 'sortie' ? sortieHud : null,
      // (an add-on's own: the Emperor's call while it is up)
      call: addons.hud()?.call ?? null,
      craft: launchDeck.selectedCraft,
      spots: current?.spots.map((s) => s.name) ?? [],
    });
  }
  function nearby() {
    const { id, camera, berths } = current;
    const { x, z } = camera.position;
    // (the hull seen from outside is left by going back aboard)
    if (id === 'exterior') return 'aboard';
    if (holoMode) return 'holo-off';
    if (addons.locked()) return null;
    if (current.nearby) {
      // (a hatch that leads to a deck the lift serves is walked: the car is at its door)
      const hatch = current.nearby();
      // (a hatch that is a doorway walked has no prompt either: the walker goes through it)
      if (hatch) return byLift(id, hatch) || walked(id, hatch) ? null : hatch;
      // (no door here: a station standing in the room is still offered, the gunnery room's)
      return stationNear(id, x, z, camera.rotation.y);
    }
    if (helm) return 'helm-off';
    // (a doorway that is walked has no prompt: the walker goes through it)
    const way = destination(id, x, z, camera.rotation.y, berths);
    if (id === 'hangar' && viaDeck && way === 'flightway') return 'deck';
    return (way && (walked(id, way) || byLift(id, way)) ? null : way) ?? stationNear(id, x, z, camera.rotation.y) ?? holoNear(id, x, z, camera.rotation.y) ?? addons.nearby(current);
  }
  // where a room's walked floor stands under a point: its deck, and its own rise and fall over it
  // (the holocomm chamber's stair down to its pit: ./holocomm.js's floorAt)
  const groundOf = (room, x, z) => (room.floor ?? 0) + (room.floorAt?.(x, z) ?? 0);
  function place(index = 0, from) {
    const { id, camera, spots } = current;
    current.spot = index;
    const view = spots[index];
    camera.rotation.order = 'YXZ';
    camera.position.fromArray(view.position);
    camera.lookAt(...view.target);
    // (a room is entered at the eye of whoever walks it: the room's other views are its own)
    if (onFoot(current) && (index === 0 || from)) camera.position.y = people.eye(groundOf(current, camera.position.x, camera.position.z));
    current.select?.(view);
    if (id === 'corridor' && from) {
      camera.position.z = from === 'bridge' ? -14.8 : 14.8;
      camera.rotation.y = from === 'bridge' ? Math.PI : 0;
    }
    if (id === 'corridor' && from === 'training') {
      camera.position.set(-1.1, 1.62, TRAINING.panel);
      camera.rotation.set(0, -Math.PI / 2, 0);
    }
    if (id === 'corridor' && from === 'holocomm') {
      camera.position.set(1.1, 1.62, HOLOCOMM.panel);
      camera.rotation.set(0, Math.PI / 2, 0);
    }
    if (id === 'corridor' && from === 'deck') {
      camera.position.set(1.1, 1.62, DECK_HATCH);
      camera.rotation.set(0, Math.PI / 2, 0);
    }
    if (from === 'cockpit' && id === 'hangar' && held) {
      camera.position.copy(held);
      camera.lookAt(0, 2, held.z - 4);
    }
    // a station spawned at, or its view left: the camera at the station's own spot
    const spot = pending?.room === id ? pending : from && spotOf(from)?.room === id ? spotOf(from) : null;
    if (spot) {
      camera.position.x = spot.x;
      camera.position.z = spot.z;
      camera.rotation.set(0, spot.yaw, 0);
    }
    const openHoloNow = pending?.holo && id === 'bridge';
    if (!current.draw) watch.stand(pending?.room === id ? pending.station : null);
    helm = false;
    holoMode = false;
    holoSaved = null;
    holoGlide = null;
    said = null;
    pending = null;
    held = null;
    fit();
    interiorPT?.notifyInput('place');
    if (openHoloNow) setHoloMode(true, { immediate: true });
    else {
      door = nearby();
      inform();
      invalidate();
    }
  }
  // A room built and kept: its module, its scans, its scene. One build a room at a time.
  function make(id) {
    if (making.has(id)) return making.get(id);
    const job = (async () => {
      const [load, ...names] = id === 'deck' ? [ctx.loadDeck] : rooms[id];
      const loader = new T.TextureLoader();
      const maps = new Map();
      try {
        const prefix = import.meta.env.BASE_URL + 'models/imperial/interior/';
        const [module] = await Promise.all([load(), ...names.map(async (name) => {
          maps.set(name, await tourCache.getTexture(name, (n) => loader.loadAsync(prefix + n + (small ? '-sm.webp' : '.webp'))));
        })]);
        if (!active) throw new Error('The tour was left');
        const next = await module[id]((name) => maps.get(name), { renderer: frame.renderer, invalidate, reduced: ctx.reduced, watch, fight, loadFoe: (kind) => loadFoe?.(kind) ?? Promise.resolve(null), loadDuel: ctx.loadDuel, go: (to) => change(to, true), car, ride });
        const room = { ...next, id, maps, fov: next.camera.fov };
        if (!active) {
          release(room);
          return null;
        }
        maps.forEach((map) => { map.anisotropy = aniso; });
        // (and every map its models and canvases carry: ./picture.js's sharpen)
        sharpen(room.scene, aniso);
        built.set(id, room);
        tourCache.rememberRoom(id, room);
        // (its baked light, once published for the room as built: ./roomBake.js)
        bakeTourRoom(id, room.scene, level, { invalidate });
        return room;
      } catch (err) {
        names.forEach((name) => tourCache.releaseTexture(name));
        throw err;
      } finally {
        making.delete(id);
      }
    })();
    making.set(id, job);
    return job;
  }
  // The rooms round the walker: a room a doorway away is built before it is reached, and one out
  // of reach is freed. The rooms ahead are built one at a time, each once the room entered has drawn
  // and while the walker stands still (./buildQueue.js), never several at once in the frames he
  // has just begun to look about in. A view outside the ship's plan (the hull, a cockpit, a station
  // taken) builds nothing ahead and frees none of the rooms round where he last walked: they are
  // what he goes back aboard to.
  let walkedLast = null;
  const ahead = createBuildQueue({
    build: (id) => (built.has(id) || !active ? null : make(id)),
    ready: () => shown && !busy && !drag && !keys.size && !stick.x && !stick.y && !holoGlide,
    // (a room the tour was left before it was in is no failure: nothing is said of it)
    onError: (err) => active && import.meta.env.DEV && console.error('A room ahead could not be built', err),
  });
  const free = (room) => {
    picture.forget(room.scene);
    release(room);
  };
  function stream() {
    const here = current.id;
    const ship = layoutOf(doorsNow());
    const onPlan = ship.rooms.has(here);
    if (onPlan) walkedLast = here;
    const anchor = onPlan ? here : walkedLast ?? here;
    const want = plan(ship, anchor, () => false, built.keys());
    const keepIds = [...built.keys()].filter((id) => id === here || id === anchor || (!want.free.has(id) && ship.rooms.has(anchor)));
    const evict = [];
    for (const [id, room] of [...built]) {
      if (id !== here && !isCacheableRoom(id)) {
        tourCache.forgetRoom(id);
        evict.push([id, room]);
      }
    }
    for (const pair of tourCache.evictFor(here, keepIds)) evict.push(pair);
    for (const [id, room] of evict) {
      if (!built.has(id)) continue;
      // (whoever stands in it is not the room's to free)
      for (const made of figures.values()) if (made?.root.parent === room.scene) made.away();
      doorView.forget(room);
      built.delete(id);
      free(room);
    }
    // (a freed room hands the renderer's clipping back as it found it: the rooms that stand still clip)
    if ([...built.values()].some((room) => room.bow || room.id === 'control')) frame.renderer.localClippingEnabled = true;
    // (after the room just entered has drawn its first frames: what was pending for the room left is dropped)
    ahead.want(onPlan ? [...want.build].filter((id) => !built.has(id)) : []);
  }
  const shadowed = (room) => ['deck', 'hangar', 'bridge', 'training', 'holocomm', 'gunnery', 'control'].includes(room.id);
  // The room drawn from now on.
  function show(room) {
    if (interiorPT && interiorPTRoom !== room.id) {
      interiorPT.disable();
      interiorPTRoom = null;
    }
    const prev = current;
    current = room;
    tourCache.getRoom(room.id);
    // (a kept view that listens to the canvas, the hull outside's orbit, hears it only while it is drawn: ./exterior.js)
    if (prev && prev !== room) prev.setActive?.(false);
    room.setActive?.(true);
    const shadows = frame.renderer.shadowMap;
    shadows.enabled = shadowed(room);
    shadows.type = T.PCFShadowMap;
    dress(current);
    sizePicture();
    arm(current);
    // from the bridge, the fight is beyond its own glass (./capital/bridgeGlass.js) and on the tactical holotable:
    // made the first time the bridge is shown and kept with it (released with the room), stepped only on it
    if (room.id === 'bridge') {
      if (!('_glass' in room)) room._glass = createBridgeGlass({ room, fight, watch, loadFoe: (kind) => loadFoe?.(kind) ?? Promise.resolve(null), tier: device().detail });
      if (!('_holo' in room)) room._holo = createHoloTable({ room, watch, fight, reduced: ctx.reduced });
    }
    // (the fight beyond the glass is seen from the bridge alone: not through its door, frozen, from the passage)
    if (glass && glass !== room._glass) glass.space.visible = false;
    glass = room.id === 'bridge' ? room._glass : null;
    holo = room.id === 'bridge' ? room._holo : null;
    if (glass) glass.space.visible = true;
    addons.show(room);
  }
  async function change(id, viaDoor = false) {
    if (busy || !active) return;
    stop();
    // In flight the actual command deck is held at the lift below this view.
    if (id === 'deck' && ctx.aboard) return onLeave();
    if (current?.id === id) return place();
    let next = built.get(id);
    if (!next) {
      busy = true;
      error = null;
      entering = id;
      door = null;
      inform();
      try {
        next = await make(id);
      } catch (err) {
        busy = false;
        if (active) {
          if (import.meta.env.DEV) console.error('Interior unavailable', err);
          error = true;
          inform();
        }
        return;
      }
      if (!active || !next) return;
    }
    const from = viaDoor && current?.id;
    const berth = from === 'hangar' && id === 'cockpit' ? current.camera.position.clone() : null;
    const initial = !current && id === ctx.entry.room && ctx.entry.spot;
    if (id === 'hangar' && from !== 'cockpit') viaDeck = from === 'deck' || (!current && ctx.aboard);
    const spot = from === 'hangar' && id === 'deck' ? 'Hangar lift' : initial;
    const index = spot ? next.spots.findIndex((view) => view.name === spot) : 0;
    busy = false;
    pace.reset();
    frame.setRatio(ratio());
    show(next);
    place(Math.max(0, index), from);
    held = berth;
    // (a walker who came another way finds the car at this deck's door)
    const lobby = DOORS.find((d) => d.a.room === id);
    if (lobby) car.call(lobby.deck);
    staff();
    stream();
  }
  // A doorway walked through (./shipWalk.js): the same place in the ship on its far side, the
  // same heading, no prompt and nothing to wait for. A room not yet built keeps its door shut a
  // moment; one that could not be built ahead is loaded as a room always was.
  function pass({ from, to }) {
    const next = built.get(to.room);
    if (!next) {
      if (!making.has(to.room)) change(to.room, true);
      return;
    }
    const eye = current.camera;
    const at = arrive(to, from, [eye.position.x, eye.position.z]);
    // (the far room's floor with the doorway's own, which stands open: he arrives on it)
    const [left, right, front, rear] = floorOf(next).bounds;
    next.camera.rotation.order = 'YXZ';
    // (the same heading, turned as the far room is turned against this one)
    next.camera.rotation.set(eye.rotation.x, eye.rotation.y + at.turn, 0);
    // (every deck's floor is level across a doorway: the eye of whoever walks, whatever the room's views stood at)
    const nx = clamp(at.x, left, right), nz = clamp(at.z, front, rear);
    next.camera.position.set(nx, people.eye(groundOf(next, nx, nz)), nz);
    show(next);
    watch.stand(null);
    helm = false;
    holoMode = false;
    holoSaved = null;
    holoGlide = null;
    said = null;
    fit();
    door = nearby();
    inform();
    invalidate();
    staff();
    stream();
  }
  // The other of the two is walked from here on: the one left stands where he was, and the eye
  // goes to where the other was left, in whatever room that is.
  async function swap() {
    if (!current || busy || helm || !onFoot(current)) return;
    const eye = current.camera;
    const to = people.swap({ room: current.id, x: eye.position.x, z: eye.position.z, yaw: eye.rotation.y, pitch: eye.rotation.x });
    stop();
    await stand(to);
  }
  // The walker stood at a place of a room (loaded, if it does not stand built), at his own eye.
  async function stand(to) {
    if (to.room !== current.id) await change(to.room);
    if (!active || current?.id !== to.room) return inform();
    const c = current.camera;
    c.rotation.order = 'YXZ';
    c.position.set(to.x, people.eye(groundOf(current, to.x, to.z)), to.z);
    c.rotation.set(to.pitch, to.yaw, 0);
    staff();
    door = nearby();
    inform();
    invalidate();
  }
  // The ship's plan (M): open and shut; it is told afresh whenever the walker comes to another room.
  let planOpen = false;
  function openPlan(open = !planOpen) {
    planOpen = Boolean(open);
    inform();
  }
  // The ship seen from outside, and back aboard where the walker stood. The one view that is not
  // walked to: it is no place in the ship.
  let inside = null;
  function outside() {
    if (!current || busy) return;
    if (ctx.aboard && ctx.onLeave) return ctx.onLeave();
    if (helm) return;
    if (current.id === 'exterior') return aboard();
    if (!onFoot(current)) return;
    const eye = current.camera;
    inside = { room: current.id, x: eye.position.x, z: eye.position.z, yaw: eye.rotation.y, pitch: eye.rotation.x };
    change('exterior');
  }
  function aboard() {
    const to = inside ?? people.at(people.who);
    inside = null;
    return stand({ ...to });
  }
  // Focused Tactical Hologram Command Mode on the bridge: camera frames the glowing battle plot
  // while keeping the bridge windows visible above, and enables command targeting, attacks and launches.
  function setHoloMode(on, { immediate = false } = {}) {
    if (!current || current.id !== 'bridge' || addons.locked()) return;
    const next = Boolean(on);
    if (next === holoMode) return;
    stop();
    if (next) {
      const c = current.camera;
      holoSaved = { x: c.position.x, y: c.position.y, z: c.position.z, rx: c.rotation.x, ry: c.rotation.y, wasHelm: helm };
      helm = false;
      holoMode = true;
      watch.stand('command');
      c.rotation.order = 'YXZ';
      const dx0 = HOLO_TABLE.view.target[0] - HOLO_TABLE.view.position[0];
      const dy0 = HOLO_TABLE.view.target[1] - HOLO_TABLE.view.position[1];
      const dz0 = HOLO_TABLE.view.target[2] - HOLO_TABLE.view.position[2];
      const wantPitch = Math.atan2(dy0, Math.hypot(dx0, dz0));
      const wantYaw = Math.atan2(-dx0, -dz0);
      if (ctx.reduced || immediate) {
        holoGlide = null;
        c.position.fromArray(HOLO_TABLE.view.position);
        c.lookAt(...HOLO_TABLE.view.target);
      } else {
        startHoloGlide(c, HOLO_TABLE.view.position, wantPitch, wantYaw, 0.55);
      }
      if (fight.armed && !watch.ship().target) fight.nextTarget();
      attacks = attackRows(watch.ship(), watch.now);
      launchState = launchSummary(launchDeck, watch, fight);
      holoInfo = holoPayload(holo?.update(0));
    } else {
      holoMode = false;
      const prev = holoSaved;
      holoSaved = null;
      if (prev) {
        const c = current.camera;
        c.rotation.order = 'YXZ';
        if (ctx.reduced) {
          holoGlide = null;
          c.position.set(prev.x, prev.y, prev.z);
          c.rotation.set(prev.rx, prev.ry, 0);
        } else {
          startHoloGlide(c, [prev.x, prev.y, prev.z], prev.rx, prev.ry, 0.55);
        }
        if (prev.wasHelm) {
          helm = true;
          watch.stand('command');
        } else watch.stand(null);
      } else {
        holoGlide = null;
        watch.stand(null);
      }
    }
    said = null;
    rows = '';
    launchKey = '';
    holoKey = '';
    door = nearby();
    inform();
    invalidate();
  }
  async function openHolo(on) {
    if (busy || !active) return;
    const want = on === undefined ? !holoMode : Boolean(on);
    if (!want) return setHoloMode(false);
    if (current?.id === 'sortie') return dockCraft('bridge');
    if (current?.id !== 'bridge') {
      pending = { room: 'bridge', x: HOLO_TABLE.stand.x, z: HOLO_TABLE.stand.z, yaw: HOLO_TABLE.stand.yaw, station: 'command', holo: true };
      planOpen = false;
      await change('bridge');
      return;
    }
    planOpen = false;
    setHoloMode(true);
  }
  function setHoloRange(next) {
    if (!holo || !(next > 0)) return null;
    holo.setRange(next);
    const snap = holo.update(0);
    holoInfo = holoPayload(snap);
    holoKey = '';
    aimed = `Plot range · ${(next / 1000).toFixed(1)} km`;
    inform();
    invalidate();
    return next;
  }
  function holoZoom() {
    if (!holo) return null;
    return setHoloRange(nextHoloRange(holo.range));
  }
  function launchWing(wingId) {
    const r = orderWingLaunch(launchDeck, watch, fight, wingId);
    const label = WINGS[wingId]?.label ?? 'Wing';
    aimed = r.ok ? `${label} launching from ventral bay (${r.count})` : whyWords(r.why);
    said = aimed;
    launchState = launchSummary(launchDeck, watch, fight);
    launchKey = '';
    inform();
    invalidate();
    return r;
  }
  function pickCraft(craftId) {
    if (!selectCraft(launchDeck, craftId)) return false;
    watch.launchCraft = launchDeck.selectedCraft;
    launchState = launchSummary(launchDeck, watch, fight);
    inform();
    invalidate();
    return true;
  }
  async function launchPersonal(craftId) {
    if (busy || !active) return;
    if (craftId) selectCraft(launchDeck, craftId);
    watch.launchCraft = launchDeck.selectedCraft;
    if (current?.id === 'sortie') return;
    holoMode = false;
    helm = false;
    planOpen = false;
    await change('sortie');
  }
  function dockCraft(dest = 'bridge') {
    if (current?.id !== 'sortie') return jumpTo(dest);
    return current.dock?.(dest) ?? false;
  }
  async function jumpTo(targetId) {
    if (busy || !active || !targetId) return;
    if (targetId === 'holo') return openHolo(true);
    if (targetId === 'sortie') return launchPersonal();
    if (targetId === 'exterior') {
      holoMode = false;
      helm = false;
      planOpen = false;
      return current?.id === 'exterior' ? aboard() : outside();
    }
    if (current?.id === 'sortie') return dockCraft(targetId === 'hangar' ? 'hangar' : 'bridge');
    holoMode = false;
    helm = false;
    planOpen = false;
    if (targetId === 'bridge' && current?.id === 'bridge') {
      current.camera.position.set(0, people.eye(current.floor), -4.4);
      current.camera.rotation.set(0, 0, 0);
      watch.stand('command');
      door = nearby();
      inform();
      return invalidate();
    }
    await change(targetId);
  }
  function enter() {
    if (door === 'aboard') return aboard();
    // (an add-on's prompt, the Emperor's call, is taken where it stands)
    if (addons.enter(door)) {
      stop();
      door = null;
      inform();
      return invalidate();
    }
    if (door === 'holo' || door === 'holo-off') return setHoloMode(door === 'holo');
    // (a view may take the prompt itself: the fighter's landing is an order, not a door)
    // the helm is taken where it stands: the player stays on the bridge, their keys the wheel
    if (door === 'helm' || door === 'helm-off') {
      helm = door === 'helm';
      watch.stand(helm ? IN_PLACE.helm : null);
      stop();
      said = null;
      door = nearby();
      inform();
      return invalidate();
    }
    if (door === 'cockpit' && current?.id === 'hangar') {
      const berth = berthNear(current.berths, current.camera.position.x, current.camera.position.z);
      if (berth?.kind) {
        if (!mayLaunch(berth, people.who)) {
          said = berthPrompt(berth, people.who);
          inform();
          return invalidate();
        }
        return launchPersonal(berth.kind);
      }
    }
    if (door && current.enter?.() !== false) change(door, true);
  }
  function target() {
    const r = fight.nextTarget();
    aimed = r.ok ? `Target · ${r.foe.name ?? r.foe.kind} · ${(Math.hypot(...r.foe.at.map((v, i) => v - watch.pose.at[i])) / 1000).toFixed(1)} km` : whyWords(r.why);
    invalidate();
    return r;
  }
  function part() {
    const r = fight.nextPart();
    aimed = !r.ok ? whyWords(r.why) : r.part == null ? `Target · ${r.foe.name ?? r.foe.kind} · the whole ship` : `Target · ${r.foe.name ?? r.foe.kind} · gun ${r.part + 1} of ${r.of}`;
    invalidate();
    return r;
  }
  function attack(id) {
    const r = readyAttack(watch, fight, id);
    aimed = r.ok ? `${attackRows(watch.ship(), watch.now).find((a) => a.id === id).label} away` : whyWords(r.why);
    rows = '';
    invalidate();
    return r;
  }
  function ground() {
    fight.ground = fight.ground ? null : 'under the keel';
    aimed = fight.ground ? 'Ground target marked under the keel' : 'Ground target cleared';
    invalidate();
  }
  // a boarding player put at a station (lib/capital/stations.js's spawnAt, by the watch)
  function spawn(station) {
    if (station === 'holo') {
      watch.stand('command');
      pending = { room: 'bridge', x: HOLO_TABLE.stand.x, z: HOLO_TABLE.stand.z, yaw: HOLO_TABLE.stand.yaw, station: 'command', holo: true };
      return change('bridge');
    }
    const at = watch.spawn(station);
    if (!at || busy) return;
    pending = at;
    change(at.room);
  }
  function rotate(dx, dy) {
    const rotation = current.camera.rotation;
    rotation.y -= dx;
    rotation.x = clamp(rotation.x - dy, -1.49, 1.49);
    interiorPT?.notifyInput('look');
    invalidate();
  }
  const listen = (el, event, fn) => el.addEventListener(event, fn, { signal: signal.signal });
  listen(canvas, 'pointerdown', (e) => {
    // (the Emperor's call holds the eye on its own camera: no drag while it is up)
    if (!current || busy || current.id === 'exterior' || drag || e.button !== 0 || addons.locked()) return;
    // (a pointer already gone, or a synthetic one, has no capture to take: the drag still works without it)
    try { canvas.setPointerCapture(e.pointerId); } catch { /* no active pointer */ }
    canvas.focus({ preventScroll: true });
    drag = e;
  });
  listen(canvas, 'pointermove', (e) => {
    if (drag?.pointerId !== e.pointerId) return;
    rotate((e.clientX - drag.clientX) * 0.004, (e.clientY - drag.clientY) * 0.004);
    drag = e;
  });
  listen(canvas, 'lostpointercapture', (e) => { if (e.pointerId === drag?.pointerId) drag = null; });
  // the right button held is the crew's focus (./tourCrew.js); its menu is not the page's here
  const focusOf = (e) => { if (shown && e.pointerType === 'mouse') crew.hold((e.buttons & 2) !== 0); };
  listen(canvas, 'pointerdown', focusOf);
  listen(canvas, 'pointermove', focusOf);
  listen(window, 'pointerup', focusOf);
  listen(canvas, 'contextmenu', (e) => e.preventDefault());
  listen(canvas, 'wheel', (e) => {
    if (!current || current.id === 'exterior' || e.ctrlKey || document.activeElement !== canvas) return;
    e.preventDefault();
    const { camera } = current;
    camera.fov = clamp(camera.fov + Math.sign(e.deltaY) * 3, 24, 96);
    camera.updateProjectionMatrix();
    interiorPT?.notifyInput('zoom');
    invalidate();
  });
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Star Destroyer tour');
  listen(window, 'blur', () => {
    stop();
    crew.hold(false);
  });
  listen(window, 'keyup', (e) => {
    if (!shown) return;
    keys.delete(e.code);
    // (a crew act's key let go: its hold, if it was one, is let go with it)
    if (ANSWER_KEYS[e.code]) crew.press(`answer${ANSWER_KEYS[e.code]}`, false, people.who);
  });
  listen(window, 'keydown', (e) => {
    // (a tour put away hears no key: the map's and the command deck's are their own)
    if (!shown) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (e.target.closest?.('dialog,[role="dialog"]') && !ctx.aboard) return;
    if (document.querySelector('dialog[open]:not(.imperial-lift),[aria-modal="true"]:not(.imperial-lift)') || ctx.el.getBoundingClientRect().bottom < height / 2) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      if (addons.key(e.code, { repeat: e.repeat })) return inform();
      if (planOpen) return openPlan(false);
      if (ctx.onMenu && !ctx.aboard) return ctx.onMenu();
      return onLeave();
    }
    if (!current || busy) return;
    if (e.code !== 'Escape') interiorPT?.notifyInput('key');
    // (a mode an add-on holds, the Emperor's call, takes every key: ./tourKeys.js)
    if (addons.key(e.code, { shift: e.shiftKey, repeat: e.repeat })) {
      e.preventDefault();
      inform();
      return invalidate();
    }
    // (a crewman held in focus: G, R, F and Q are his four acts, and the Force waits: ./tourKeys.js)
    const bound = dispatch(keyMode(), e.code);
    if (bound?.action === 'answer') {
      e.preventDefault();
      if (crew.press(`answer${bound.arg}`, true, people.who)) invalidate();
      return;
    }
    if (e.code === 'KeyE' && !e.repeat) return enter();
    // H: tactical hologram command mode on the bridge (or toggle back out)
    if (e.code === 'KeyH' && !e.repeat && (current.id === 'bridge' || holoMode)) return openHolo();
    // V: the other of the two people is walked
    if (e.code === 'KeyV' && !e.repeat && !helm && !holoMode && current.id !== 'sortie') return swap();
    // O: the ship from outside, and back
    if (e.code === 'KeyO' && !e.repeat && !helm && !holoMode) return outside();
    // M or Tab (outside battery turret view): the ship's plan, open and shut (./shipSchematic.js)
    if ((e.code === 'KeyM' || (e.code === 'Tab' && current.id !== 'battery' && !holoMode)) && !e.repeat && !helm) {
      e.preventDefault();
      return openPlan();
    }
    // Ventral bay launch shortcuts on bridge, hologram, flight control and hangar
    const canLaunch = launchRoom();
    if (canLaunch && e.code === 'KeyL' && !e.repeat) return launchPersonal();
    if (canLaunch && e.shiftKey && !e.repeat) {
      if (e.code === 'Digit1') return launchWing('fighters');
      if (e.code === 'Digit2') return launchWing('interceptors');
      if (e.code === 'Digit3') return launchWing('bombers');
    }
    // Bridge / hologram tactical plot targeting & scale
    const commanding = helm || holoMode;
    const onBridge = commanding || current.id === 'bridge';
    if (onBridge && e.code === 'KeyT' && !e.repeat) {
      if (!commanding) watch.stand('command');
      return target();
    }
    // (P: at the helm or the plot the target's next gun; on foot the view, ./tourKeys.js's)
    if (commanding && e.code === 'KeyP' && !e.repeat) return part();
    if (dispatch(keyMode(), e.code)?.action === 'view' && !e.repeat) return toggleView();
    if ((holoMode || current.id === 'bridge') && e.code === 'KeyZ' && !e.repeat) return holoZoom();
    if (current.id === 'sortie' && e.code === 'KeyB' && !e.repeat) return dockCraft('bridge');
    if (commanding && /^Digit[1-5]$/.test(e.code) && !e.repeat) return attack(ATTACK_KEYS[e.code]);
    if (commanding && e.code === 'KeyG' && !e.repeat) return ground();
    const press = dispatch(keyMode(), e.code);
    if (press?.action === 'ride' && !e.repeat) {
      e.preventDefault();
      return ride(press.arg);
    }
    if (press?.action === 'power' && !e.repeat) {
      e.preventDefault();
      return power(press.arg);
    }
    if ((e.code === 'Space' || e.code === 'KeyQ' || e.code === 'KeyT') && current.id === 'sortie') {
      keys.add(e.code);
      e.preventDefault();
      return invalidate();
    }
    if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) return;
    keys.add(e.code);
    e.preventDefault();
    invalidate();
  });
  // where the walker stands in the ship: the room, and the point in the hull's own frame (null in a
  // room with no true place yet)
  const where = () => (current ? { room: current.id, at: current.at ? current.camera.position.toArray().map((v, i) => v + current.at()[i]) : toHull(current.id, current.camera.position.toArray()), turn: current.at ? 0 : turnOf(current.id) } : null);
  if (ctx.station === 'holo' || (ctx.station && watch.spawn(ctx.station))) spawn(ctx.station);
  else change(ctx.entry.room);
  if (import.meta.env.DEV && window.__imperialTour) {
    // (the powers, their state and the eye, for scripts/imperial-force-check.mjs)
    Object.assign(window.__imperialTour, {
      power,
      force: () => force,
      camera: () => current?.camera ?? null,
      // (the ship and where the player stands, for scripts/capital-check.mjs)
      watch,
      key: (code, on) => { if (on) keys.add(code); else keys.delete(code); invalidate(); },
      enter,
      room: () => current,
      helm: () => helm,
      fight,
      target,
      part,
      attack,
      ground,
      change,
      // (the rooms that stand built, and where the walker is in the hull's own frame: scripts/imperial-walk-check.mjs)
      built: () => [...built.keys()],
      where,
      car,
      people,
      // how open each walked doorway stands, by its join (scripts/imperial-walk-check.mjs)
      doors: () => Object.fromEntries(opens),
      swap,
      figure: (who = people.other) => figures.get(who) ?? null,
      // (the view walked in, and P's switch: ./walker.js)
      view: () => walker.view,
      toggleView,
      // (the crew met as minds, and the focus's hold: ./tourCrew.js)
      crew,
      // (a room's own views, for scripts/imperial-tour-check.mjs: no button reaches them)
      spots: () => current?.spots.map((s) => s.name) ?? [],
      place,
      outside,
      holo: () => holo,
      holoMode: () => holoMode,
      addons,
      openHolo,
      holoZoom,
      setHoloRange,
      launchWing,
      pickCraft,
      launchPersonal,
      dockCraft,
      jumpTo,
      pathTracer: (opts) => enablePathTracer(opts),
      pathTracerStatus: () => interiorPT?.status() ?? null,
      disablePathTracer,
    });
  }

  return {
    change, enter, place, power, spawn, swap, outside, openPlan, watch, target, part, attack, ground, where,
    openHolo, holoZoom, setHoloRange, launchWing, pickCraft, launchPersonal, dockCraft, jumpTo,
    // P: the view walked in, behind him or out of his eyes
    view: toggleView,
    enablePathTracer,
    disablePathTracer,
    pathTracerStatus: () => interiorPT?.status() ?? null,
    // an add-on's own presses from the HUD: the Emperor's call's choices, its view and its end
    call(action, arg) { if (addons.act(action, arg)) { inform(); invalidate(); } },
    next: () => current?.next?.(),
    // a touch button held as a key is (a station's throttle, a fighter's boost)
    press(code, on) { if (on) keys.add(code); else keys.delete(code); invalidate(); },
    duelAction(kind, arg) {
      if (kind === 'form') current?.setDuelForm?.(arg);
      else if (kind === 'style') current?.restartDuel?.({ styles: ['single', arg] });
      else if (kind === 'level') current?.restartDuel?.({ brain: arg });
      else if (kind === 'drill') current?.toggleDuelDrill?.();
      inform();
      invalidate();
    },
    forceState: () => force?.state(performance.now() / 1000) ?? null,
    drawMap: (ctx, size, target) => current?.drawMap?.(ctx, size, target) ?? null,
    move(x, z) {
      stick.set(x, z);
      if (x || z) interiorPT?.notifyInput('move');
      invalidate();
    },
    resize(w, h) {
      width = Math.max(w, 1);
      height = Math.max(h, 1);
      // Reduce the ratio before enlarging the box. The other way round
      // can allocate the new size at the previous, much larger, ratio.
      const target = ratio() * pace.scale;
      if (target < frame.ratio) frame.setRatio(target);
      frame.setSize(width, height);
      if (target !== frame.ratio) frame.setRatio(target);
      sizePicture();
      if (current) fit();
    },
    // off: its keys and drag let go, its window listeners deaf and the rooms ahead left unbuilt, till it is shown again
    setVisible(on) {
      shown = Boolean(on);
      if (shown) return ahead.resume();
      stop();
      crew.hold(false);
      ahead.pause();
    },
    // the page's callbacks taken afresh (./tourPool.js: the same tour, held by another Interior)
    rebind(props = {}) {
      for (const key of REBOUND) if (key in props) ctx[key] = props[key];
    },
    // the HUD told again and a frame asked for: a page that has just taken the tour reads it on its first frame
    sync() {
      inform();
      invalidate();
    },
    render(ms, now) {
      if (!current || busy) return false;
      const { camera, scene, id } = current;
      const key = (name) => Number(keys.has(name));
      const scale = pace.frame(now);
      if (scale) {
        frame.setRatio(ratio() * scale);
        sizePicture();
      }
      // the ship lives whatever is drawn: stepped once, here
      watch.step(ms / 1000);
      stepLaunchDeck(launchDeck, watch, fight);
      fight.tick(now);
      // a fight in the room (the training room's duel) takes the frame while it is on
      const fought = current.fight?.(key, ms / 1000, stick);
      if (fought !== undefined) {
        // (the duel draws its own Vader from its own camera)
        walker.away();
        const note = current.note?.() || null;
        uiSyncAcc += ms / 1000;
        if (note !== said || door || uiSyncAcc >= 0.05) {
          uiSyncAcc = 0;
          said = note;
          door = null;
          inform();
        }
        return fought;
      }
      if (current.draw) {
        walker.away();
        const drawn = current.draw(key, ms / 1000, stick);
        const note = current.note?.() || null;
        let dirty = Boolean(current.nearby && (door !== (door = nearby()) || note !== said));
        if (dirty) said = note;
        if (current.hud) {
          sortieAcc += ms / 1000;
          if (sortieAcc >= 0.065) {
            sortieAcc = 0;
            sortieHud = current.hud();
            dirty = true;
          }
        }
        if (dirty) inform();
        return drawn;
      }
      const dt = ms / 1000;
      const snap = holo ? holo.update(dt, { throttled: !holoMode, camera }) : null;
      uiSyncAcc += dt;
      const syncNow = uiSyncAcc >= 0.25;
      const snapKey = syncNow && snap
        ? `${snap.range}:${snap.targetInfo?.id ?? ''}:${snap.targetInfo?.shieldPct ?? ''}:${snap.targetInfo?.hullPct ?? ''}:${snap.targetInfo?.distKm ?? ''}:${snap.targetInfo?.part ?? ''}:${snap.counts.enemyCapitals}:${snap.counts.enemyFighters}:${Math.round(snap.own.shieldShare * 100)}`
        : '';
      if (helm) {
        // at the helm the keys and the stick steer the ship; the eye still looks about by the drag
        steer(watch, helmInput(key, stick), dt);
        if (syncNow) {
          uiSyncAcc = 0;
          const note = helmNote(watch.ship(), watch.pose, whyWords(watch.why)) + (aimed && !watch.why ? ` · ${aimed}` : '') + (outWords(watch.ship()) ? ` · ${outWords(watch.ship())}` : '');
          // (each attack and the seconds until it is ready: told again only when a second ticks over, <= 4 Hz)
          const next = attackRows(watch.ship(), watch.now);
          const sum = launchSummary(launchDeck, watch, fight);
          const key2 = next.map((a) => a.wait).join();
          const lKey = `${sum.bayPhase}:${sum.totalActive}:${sum.queuedTotal}:${sum.wings.map((w) => `${w.wait}/${w.active}/${w.queued}`).join(',')}`;
          if (note !== said || key2 !== rows || lKey !== launchKey || snapKey !== holoKey) {
            said = note;
            rows = key2;
            launchKey = lKey;
            holoKey = snapKey;
            attacks = next;
            launchState = sum;
            holoInfo = holoPayload(snap);
            inform();
          }
        }
      } else if (holoMode && snap) {
        if (syncNow) {
          uiSyncAcc = 0;
          const note = [aimed, outWords(watch.ship())].filter(Boolean).join(' · ') || null;
          const next = attackRows(watch.ship(), watch.now);
          const sum = launchSummary(launchDeck, watch, fight);
          const key2 = next.map((a) => a.wait).join();
          const lKey = `${sum.bayPhase}:${sum.totalActive}:${sum.queuedTotal}:${sum.wings.map((w) => `${w.wait}/${w.active}/${w.queued}`).join(',')}`;
          if (note !== said || key2 !== rows || lKey !== launchKey || snapKey !== holoKey) {
            said = note;
            rows = key2;
            launchKey = lKey;
            holoKey = snapKey;
            attacks = next;
            launchState = sum;
            holoInfo = holoPayload(snap);
            inform();
          }
        }
      } else {
        watch.walk(id, camera.position.x, camera.position.z);
        if (syncNow && (id === 'bridge' || id === 'control' || id === 'hangar')) {
          uiSyncAcc = 0;
          const sum = launchSummary(launchDeck, watch, fight);
          const lKey = `${sum.bayPhase}:${sum.totalActive}:${sum.queuedTotal}:${sum.wings.map((w) => `${w.wait}/${w.active}/${w.queued}`).join(',')}`;
          if (lKey !== launchKey || snapKey !== holoKey || (aimed && aimed !== said)) {
            launchKey = lKey;
            holoKey = snapKey;
            launchState = sum;
            holoInfo = holoPayload(snap);
            if (aimed) said = aimed;
            inform();
          }
        }
      }
      const locked = helm || holoMode || addons.locked();
      const dx = locked ? 0 : key('ArrowRight') - key('ArrowLeft');
      const dy = locked ? 0 : key('ArrowDown') - key('ArrowUp');
      const x = locked ? 0 : key('KeyD') - key('KeyA') + stick.x;
      const z = locked ? 0 : key('KeyS') - key('KeyW') + stick.y;
      const moving = id !== 'cockpit' && (x || z);
      // Cancel an in-flight hologram glide if the visitor grabs the camera or starts walking.
      if (holoGlide && (drag || dx || dy || moving)) holoGlide = null;
      let gliding = false;
      if (holoGlide) {
        holoGlide.elapsed += dt;
        const raw = holoGlide.elapsed / Math.max(0.01, holoGlide.duration);
        const k = easeQuint(raw);
        camera.position.set(
          holoGlide.fromPos[0] + (holoGlide.toPos[0] - holoGlide.fromPos[0]) * k,
          holoGlide.fromPos[1] + (holoGlide.toPos[1] - holoGlide.fromPos[1]) * k,
          holoGlide.fromPos[2] + (holoGlide.toPos[2] - holoGlide.fromPos[2]) * k,
        );
        camera.rotation.order = 'YXZ';
        camera.rotation.x = holoGlide.fromPitch + (holoGlide.toPitch - holoGlide.fromPitch) * k;
        camera.rotation.y = holoGlide.fromYaw + wrapAngle(holoGlide.toYaw - holoGlide.fromYaw) * k;
        gliding = raw < 1;
        if (raw >= 1) holoGlide = null;
      }
      if (dx || dy) rotate(dx * dt * 1.7, dy * dt * 1.7);
      const run = Boolean(key('ShiftLeft') || key('ShiftRight'));
      look.set(x, 0, z).clampLength(0, 1).applyAxisAngle(vertical, camera.rotation.y);
      const changing = current.advance?.(look, run, dt);
      if (moving && !current.advance) {
        const speed = people.speed(run);
        look.multiplyScalar(speed * dt);
        walk(floorOf(current), camera.position, look.x, look.z);
        // (down a stair, the eye rides the floor)
        if (current.floorAt) camera.position.y = people.eye(groundOf(current, camera.position.x, camera.position.z));
        // a doorway of the ship's plan is walked through: the next room is the one drawn from here
        const step = [look.x, look.z];
        const out = car.phase === 'docked' ? crossing(id, camera.position.x, camera.position.z, step, doorsNow()) : crossing(id, camera.position.x, camera.position.z, step);
        if (out) {
          pass(out);
          return true;
        }
      }
      const next = nearby();
      if (door !== next) {
        door = next;
        inform();
      }
      // the car runs while it is ridden; its door opens once the deck it comes to stands built
      if (id === 'lift' && car.step(dt, built.has(roomOf(car.deck))) === 'arrived') stream();
      const opening = doors(dt);
      current.update?.(dt);
      if (addons.update(dt, current)) inform();
      // (only those standing in the room drawn: a figure left in another room waits as he stood)
      for (const made of figures.values()) if (made?.root?.parent === scene) made.update(dt);
      glass?.update(dt, camera, height);
      if (force) {
        // (the Force's one clock, the same its casts are timed by)
        const t = performance.now() / 1000;
        force.step(Math.min(dt, 0.05), t, caster());
        ctx.onForce?.(force.state(t));
      }
      // the crew as minds, from the eye (before the camera goes behind him for the picture)
      const cine = cineOf({ onFoot: onFoot(current), holo: holoMode, gliding: Boolean(holoGlide), held: addons.locked(), duel: Boolean(current.fighting?.()) });
      const at = performance.now() / 1000;
      crew.step(dt, { eye: camera.position.toArray(), yaw: camera.rotation.y, who: people.who, now: at, force: force?.state(at) ?? null, free: !cine && !helm });
      // the one walked under the eye, and the camera behind him for this picture (given back after it)
      const back = walker.frame(current, dt, {
        floor: floorOf(current), ground: (gx, gz) => groundOf(current, gx, gz), eyeUp: people.eye(0),
        ceiling: ceilingOf(current, ROOMS) ?? (id === 'lift' ? CAR.height : null),
        cine, held: addons.locked(),
      });
      // (a room with a chain of its own draws itself: the training room's)
      through();
      const interactive = Boolean(moving || dx || dy || changing || opening || gliding || helm || holoMode || current.fighting?.());
      if (interactive) interiorPT?.notifyInput('active');
      else if (interiorPT?.active && interiorPTRoom === id && interiorPT.tick({ nowMs: now })) {
        back?.();
        return Boolean(interiorPT.needsFrame || current.live || current.air || walker.live());
      }
      if (current.post) current.post(frame.renderer, width, height);
      else if (current.air) {
        picture.tick(now / 1000);
        picture.render();
      } else frame.renderer.render(scene, camera);
      back?.();
      // (the dust drifts and glints: a room with air is drawn every frame)
      return Boolean(moving || dx || dy || changing || opening || gliding || current.live || current.air || helm || holoMode || addons.live() || walker.live() || interiorPT?.needsFrame);
    },
    dispose() {
      active = false;
      signal.abort();
      ahead.cancel();
      disablePathTracer();
      addons.dispose();
      walker.dispose();
      crew.dispose();
      for (const made of figures.values()) made?.dispose();
      doorView.dispose();
      force?.dispose();
      // (the bridge's glass and holotable go with it: release's)
      glass = holo = null;
      unstep();
      setShip(null);
      setOutside(null);
      built.forEach(free);
      built.clear();
      tourCache.dispose();
      picture.dispose();
      frame.dispose();
    },
  };
}
