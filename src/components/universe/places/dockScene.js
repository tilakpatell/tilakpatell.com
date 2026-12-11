// Docking at a station, played: the ship run in through its mouth, the lift
// down while the inside is made, walking its rooms, and back up and out.
// The states and their ways out are dockStates.js's, the paths
// dockRun.js's, the rooms interior.js's (walked by src/lib/rooms), drawn by
// insideScene.js; this holds them together for scene.js, which asks it for
// the ship while it flies it in or out, and for a frame and a view while
// you're in. Its clock is the frames' own time (dt), so a held frame holds it.
//
// Where the inside runs (docs/decisions/2026-12-10-a-station-interior-runs-in-the-universe-page.md):
// in the universe page's own scene, at the origin, in metres; the map hidden
// while you're in (the lift, the inside and the rise), and the ship lent
// from it, scaled to metres, to stand on the lift and the pad. Nothing new
// is lit: the scene's own lights are set for indoors while you're in
// (light()), so no material is made again for a light, and the inside's own
// materials are readied behind the lift's frames (prepare, scene.js's
// prepareLanding), the lift holding, lamps going round, until they are.
//
// Walking: the rooms library's body against the layout's walls, doors and
// the ship on its pad, turned by the keys and the look, the camera behind
// (foot.js's chaseView in metres, eased), pulled in where a wall would come
// between it and you; out of your eyes with P or V. Who walks is your
// ship's lead (shared/crew.js), a capsule standing in until they come.
//
// The inside's kit (its Meshy models, insideDress.js) is fetched behind the
// run in and the lift, and the lift holds for it too, up to KIT_WAIT: a kit
// later than that comes in as you walk, its materials made as it does. You
// walk round what it stands out from the walls (insideKit.js's solids), and
// the rooms dressed are the ones in sight of the room you are in
// (inside.stream, each frame).
//
// What you trade at a stall is carried (lane 4e): a loader, a sled, sets out
// from beside your ship to the stall and brings what you bought back to the
// hold, or takes what you sold out to the stall (haul.js), along the rooms
// library's way (nav.js) with the doors opening for it as for you; the
// stalls' goods and the loaders' crates are the kit's own crate (kitCrate.js),
// made once the kit's in, behind the lift.
//
// A home station (the site's own pages round the sun, homeBays.js) is docked
// at the same way, its inside its own (homeDock.js builds it): no stalls and
// no loaders, its exhibits read where a trader's stalls would open, and its
// screen the way on into its page (page()). Landing there you choose as the
// ship runs in (way): walk its rooms, or straight to the page, which ends
// the run in at the mouth's field ('page'). Back from the page, the ship
// launches out of the bay it went in by (launchFrom).
//
// createDock({ scene, map, prepare, load?, tier?, reduced?, inside? }) → {
//   start({ station, mouth, ship, model, kind, way? }) → whether it took (way: a home station's, homeBays.js's)
//     station: { id, name, size, seed, type, family, sells }; mouth: stationKit.js's
//     mouthOf; ship: the flight's; model: scene.js's ship model { group, update, park? }
//   phase → dockStates.js's phase, or null; owns() → it flies the ship (runIn, launch);
//   hides() → the map is hidden (lift, inside, rise)
//   shipStep(dt) → the ship flown on (runIn, launch), or null once it isn't the dock's
//   stick() → the pilot's stick: before the field, the ship is theirs again
//   frame(dt, input) → steps the lift, the inside or the rise. input: { move, turn, strafe, run, jump }
//   view(dt) → { pos, look, up } in the scene's space (lift, inside, rise; the launch's
//     shot outside the mouth, in the map's) or null
//   info() → { phase, station, lamps, near, spot, room, roomName, eyes } or null   eyes: in first person;
//     spot: the stall, the exchange's board or the service (spots.js's) you're at and facing (spotNear), not by the ship
//   board() → inside and by the ship: up and out (true); leave() → up and out from anywhere inside
//   turn(dx, dy), first() → the look, and out of your eyes or back
//   light(key, fill, ambient) → the scene's lights set for indoors (while it hides the map)
//   haul({ good, n, way, spot }) → whether a loader takes it: what was just bought ('load') or sold ('unload') at a
//     spot, carried between the stall and the ship (haul.js, drawn by haulDraw.js); the trade itself is done already
//   debug() → { x, y, z, yaw, room, layout, pad, spots, sleds } while you walk, else null
//   lead() → who walks (their group, in the scene), once their figure has come, else null
//   page() → into the page: on the run in, once in the field; inside, the walk to the screen (homeDock.js's
//     step, behind a blink from far off), and through it; false where it can't (not a home station, or before
//     the field)
//   blinkAt(camera) → the blink put in front of the camera, once it has its place for the frame
//   way(w) → the way chosen while it runs in ('walk' | 'page'), read again at the field
//   launchFrom({ station, mouth, ship, model, kind }) → the ship out of a bay from still, as a launch (back
//     from a home station's page); whether it took
//   abort() → over at once, the ship back on the map; dispose()
// }
//   inside: createInside's own options ({ batch, load, forget, sky }: whether the renderer has WEBGL_multi_draw
//           (insideDress.js batches the kit), the kit's loader, a test's stand-in)

import * as THREE from 'three';
import { createPress } from '../../../lib/press';
import { configureHangarLook } from '../../../lib/three/arrivalLook';
import { ENTRY } from '../entry';
import { createDeckArrival } from './deckArrival';
import { buildLayout } from '../../../lib/rooms/layout';
import { BODY, createBody, lineClear, stepBody } from '../../../lib/rooms/walker';
import { clearDoorway, createDoors, passable, stepDoors } from '../../../lib/rooms/doors';
import { createNav, route } from '../../../lib/rooms/nav';
import { CAM, METRE, chaseView, easeView } from '../foot';
import { dockPath, dockShipAt, inField, launchAt, launchClear } from './dockRun';
import { docking, dockStep, launching, liftLamps } from './dockStates';
import { interiorOf, sizeOfStation } from './interior';
import { createInside, LOOKS } from './insideScene';
import { crateSolids, cratesOf, spotNear, spotsOf } from './spots';
import { createStallGoods } from './stallGoods';
import { createHaul, haulTrade, sledsOf, stepHaul } from './haul';
import { createSleds } from './haulDraw';
import { cutCrate } from './kitCrate';
import { lookOf } from '../market/looks';
import { STEP, buildHome, createBlink, createStep, hopOf } from './homeDock';
import { homeSpotNear } from './homePlan';

const TURN = 2.6; // radians a second, the keys turning you
const EASE = 12; // the camera's ease, a second
const PITCH = 0.18; // the look's rest, a little down
const BOARD = 13; // metres from the pad's middle: by the ship (where you step out, and a little more)
const STEP_OUT = 11; // where you step out, metres from the pad's middle, beside the ship
const SAY = 2.5; // seconds a room's name is said on the way in
const KIT_WAIT = 12; // seconds the lift holds for the kit's models, at most
const HOME = 2.5; // metres the loaders' place is past where you step out, toward the bay's open side
const SLED_R = 0.8; // a loader's reach, for the doors: they open for it and don't shut on it
const PAGE_HOLD = 10; // seconds the dock waits on the page once it has gone into it, before giving the ship back (a page that never came)
const NO_SOLIDS = [];

const roomName = (layout, id) => layout?.rooms.get(id)?.name ?? null;

export function createDock({ scene, map, renderer, prepare = () => Promise.resolve(), load = () => import('../shared/crew'), tier = 'high', reduced = false, inside: insideOpts = {} }) {
  let s = null; // dockStates.js's
  let clock = 0;
  let path = null;
  let runT = 0;
  let outT = 0;
  let mouth = null;
  let parked = null; // the ship as it was flown in, for the launch
  let model = null;
  let kind = null;
  let built = null; // { layout, inside, doors, ship: { r, y } }
  let deck = null;
  let probe = null;
  let entrySpeed = null;
  let crash = false;
  let leadRequest = 0;
  let pendingLead = false;
  let wanted = 0; // (a build asked for, so one that comes after an abort is thrown away)
  let body = null;
  let walkSolids = null; // (what the walker goes round: the ship on its pad and the kit, made once a walk)
  let spot = null; // (the stall or board you're at: spots.js's spotNear, each frame you walk)
  // (a jump on the key's edge, kept a moment for the landing and given a moment off a ledge: a press that
  // lands, lib/press.js; held, the key jumps once)
  const jumpPress = createPress();
  let jumpHeld = false;
  let yaw = 0;
  let pitch = PITCH;
  let eyes = false;
  let eased = null;
  let room = null;
  let roomAt = -Infinity;
  let figure = null;
  let companion = null;
  const wing = new THREE.Group();
  wing.name = 'dock-companion';
  let gone = false;
  let way = 'walk'; // (a home station's: the way chosen as it runs in)
  let pageFrom = null; // ('runIn' or 'inside': where the page was gone into from)
  const step = createStep(); // (the walk to the screen)
  let dolly = null; // { t, from }: the camera on its way to the screen
  let camLens = { fov: 60, aspect: 16 / 9 };
  let through = null; // (the view the dolly ended on, held while the page comes)
  const blink = createBlink(); // (the long walk to the screen cut short, behind a blink)
  scene.add(blink.mesh);
  const holder = new THREE.Group(); // (who walks: the stand-in, then their figure)
  holder.name = 'dock-walker';
  const stand = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.2, 4, 12), new THREE.MeshStandardMaterial({ color: '#d9c9a7', roughness: 0.85 }));
  stand.position.y = 0.9;
  holder.add(stand);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();

  const send = (type) => {
    const was = s?.phase;
    s = dockStep(s, { type, now: clock });
    if (s?.phase !== was) changed(was);
  };

  // ── building the inside, behind the run in and the lift ──
  const build = (station) => {
    const mine = ++wanted;
    if (station.type === 'home') return buildHomeInside(station, mine);
    try {
      const layout = buildLayout(interiorOf({ seed: station.seed, type: station.type, family: station.family, size: sizeOfStation(station.size) }));
      const inside = createInside(layout, { family: station.family, tier, seed: station.seed, ...insideOpts });
      scene.add(inside.root, inside.lift);
      // (its stalls and its exchange, what each sells, and each stall's goods stacked before it: lane 4b)
      const spots = spotsOf(inside.kit.items, { sells: station.sells ?? [], seed: station.seed, family: station.family, layout, solids: inside.solids });
      const crates = cratesOf(spots, inside.solids);
      const look = LOOKS[station.family] ?? LOOKS.own;
      built = { layout, inside, doors: createDoors(layout), look, ship: null, spots, goods: null, goodsRooms: [...new Set(crates.map((c) => c.room))], crates: crateSolids(crates), nav: createNav(layout), haul: createHaul(), sleds: null };
      // (the kit first, so its materials are made behind the lift with the rest; no longer than KIT_WAIT; then the
      // stalls' goods in the kit's own crate, and the loaders from its tile, rail and crate: lane 4e)
      let late = null;
      Promise.race([inside.ready, new Promise((r) => (late = setTimeout(r, KIT_WAIT * 1000)))])
        .then(() => {
          clearTimeout(late);
          if (mine !== wanted || gone) return null;
          const dress = inside.dress;
          // (a crate of its own for each: the stack lent is let go of once it's cut)
          const crate = () => {
            const stack = dress.part('crates');
            const got = cutCrate(stack?.parts);
            for (const x of stack?.parts ?? []) x.geometry.dispose(), x.material.dispose();
            return got;
          };
          built.goods = createStallGoods(crates, { crate: crate() });
          if (built.goods) inside.root.add(built.goods.mesh);
          built.sleds = createSleds({ crate: crate(), deck: dress.part('floor'), rail: dress.part('rail'), glow: look.glow });
          if (built.sleds) inside.root.add(built.sleds.root);
          return prepare([inside.root, inside.lift, holder], () => mine === wanted && !gone);
        })
        .then(() => mine === wanted && send('ready'))
        .catch(() => mine === wanted && send('fail'));
    } catch {
      send('fail');
    }
  };
  // a home station's: its rooms, its things, the kit in its own light; the lift holding for them as for a trader's kit
  const buildHomeInside = (station, mine) => {
    try {
      const home = buildHome(station, { tier, inside: insideOpts });
      if (!home) return send('fail');
      const { layout, inside, dress } = home;
      scene.add(inside.root, inside.lift);
      built = { layout, inside, dress, doors: createDoors(layout), look: { ...LOOKS.own, glow: station.colour ?? LOOKS.own.glow }, ship: null, spots: home.spots, goods: null, goodsRooms: [], crates: home.solids, nav: createNav(layout), haul: createHaul(), sleds: null, home: station.home };
      let late = null;
      Promise.race([home.ready, new Promise((r) => (late = setTimeout(r, KIT_WAIT * 1000)))])
        .then(() => {
          clearTimeout(late);
          if (mine !== wanted || gone) return null;
          return prepare([inside.root, inside.lift, holder], () => mine === wanted && !gone);
        })
        .then(() => mine === wanted && send('ready'))
        .catch(() => mine === wanted && send('fail'));
    } catch {
      send('fail');
    }
  };
  const unbuild = () => {
    wanted++;
    wing.removeFromParent();
    probe?.dispose();
    probe = null;
    deck?.dispose();
    deck = null;
    step.cancel();
    blink.cancel();
    dolly = null;
    through = null;
    built?.dress?.dispose();
    built?.goods?.dispose();
    built?.sleds?.dispose();
    built?.inside.dispose();
    built = null;
    spot = null;
  };

  // the crew's lead, as the planet flight's walker has them; the stand-in walks till they come
  const fetchFigure = async () => {
    if (figure || pendingLead) return;
    pendingLead = true;
    const request = ++leadRequest;
    try {
      const face = await load();
      const crew = face.PARTY[kind] ?? face.PARTY.falcon;
      await Promise.all(crew.slice(0, 2).map(async (spec, index) => {
        const got = (await face.loadCrewFigure(spec).catch(() => null)) ?? face.builtFigure({ ...spec, src: { built: spec.id } });
        if (gone || request !== leadRequest || !got?.model) return got?.dispose?.();
        const body = new THREE.Group();
        body.scale.setScalar(1 / METRE);
        body.add(got.model);
        got.body = body;
        if (index === 0) {
          holder.add(body);
          figure = got;
          stand.visible = false;
        } else {
          wing.add(body);
          companion = got;
          if (s?.phase === 'inside' && deck) deck.placeCompanion(deck.plan.end, wing);
        }
      }));
    } catch {
      // (the stand-in walks on)
    } finally {
      if (request === leadRequest) pendingLead = false;
    }
  };

  // ── the ship lent from the map: on the lift, then the pad, then back ──
  const lend = (parent) => {
    if (!model) return;
    const g = model.group;
    if (!built.ship) {
      // (its size once, in metres, to stand it on its belly and walk round it)
      g.updateMatrixWorld(true);
      box.setFromObject(g);
      box.getSize(v);
      const k = 1 / (METRE * (g.parent?.getWorldScale(new THREE.Vector3()).x || 1));
      built.ship = { r: (Math.max(v.x, v.z) * k) / 2, y: (g.getWorldPosition(new THREE.Vector3()).y - box.min.y) * k };
    }
    parent.add(g);
    g.visible = true;
    g.position.set(parent === built.inside.lift ? 0 : built.inside.pieces.pad?.x ?? 0, built.ship.y, parent === built.inside.lift ? 0 : built.inside.pieces.pad?.z ?? 0);
    g.rotation.set(0, built.inside.pieces.pad?.yaw ?? 0, 0, 'YXZ');
    g.scale.setScalar(1 / METRE);
    g.visible = true;
    model.park?.(true);
  };
  const giveBack = () => {
    if (!model) return;
    model.group.visible = true;
    map.add(model.group);
    model.group.scale.setScalar(1);
    model.park?.(false);
  };

  // what a change of phase shows and hides
  const changed = () => {
    const p = s?.phase ?? null;
    const indoors = p === 'page' && pageFrom === 'inside';
    const hide = p === 'arrival' || p === 'lift' || p === 'inside' || p === 'rise' || indoors;
    map.visible = !hide;
    if (built) {
      built.inside.lift.visible = p === 'lift' || p === 'rise';
      built.inside.root.visible = p === 'arrival' || p === 'inside' || indoors;
    }
    eased = null;
    if (p === 'inside') stepOut();
    if (p === 'rise' || !p) {
      probe?.dispose();
      probe = null;
    }
    if (p === 'launch') {
      giveBack();
      outT = 0;
      holder.removeFromParent();
    }
    if (!p) {
      pageFrom = null;
      way = 'walk';
      if (model && model.group.parent !== map) giveBack();
      holder.removeFromParent();
      unbuild();
      path = null;
    }
  };

  // out beside the ship, facing in
  const stepOut = () => {
    const pad = built.inside.pieces.pad ?? { x: 0, z: 0, yaw: 0 };
    const { x, z } = deck?.exit ?? { x: pad.x + STEP_OUT, z: pad.z };
    body = createBody({ x, y: 0, z, yaw: 0, room: built.layout.roomAt(x, 0, z) ?? 'bay' });
    walkSolids = null;
    jumpPress.reset();
    jumpHeld = false;
    yaw = 0; // (north: toward the lobby)
    pitch = PITCH;
    room = body.room;
    roomAt = clock;
    spot = null;
    built.inside.root.add(holder);
    holder.position.set(body.x, body.y, body.z);
    if (!figure) fetchFigure();
  };

  const shipSolid = () => {
    const pad = built.inside.pieces.pad ?? { x: 0, z: 0 };
    return { circle: { x: pad.x, z: pad.z, r: Math.min(built.ship?.r ?? 5, STEP_OUT - 1.5), y0: 0, y1: 8 } };
  };
  const open = (id) => passable(built.doors, id);
  const ajar = (id) => (built.doors[id]?.open ?? 0) > 0; // (a door seen through: its leaves apart at all)

  // you, put down somewhere else in the station (behind the blink): standing, facing on, the camera with you
  const jumpTo = (at) => {
    if (!built || !body) return;
    const floor = built.layout.rooms.get(at.room)?.y ?? body.y;
    body.x = at.x;
    body.z = at.z;
    body.y = floor;
    body.vy = 0;
    body.room = at.room;
    body.safe = { x: at.x, y: floor, z: at.z, room: at.room };
    yaw = at.yaw;
    room = at.room;
    eased = null;
  };

  const walkFrame = (dt, input) => {
    const { layout, doors } = built;
    // (walked to the screen: any walking key takes the walk back; the blink and the camera on its way in, nothing does)
    blink.step(dt);
    if (step.on && !dolly && !blink.on && (input.move || input.strafe || input.turn)) step.cancel();
    yaw += -(input.turn ?? 0) * TURN * dt;
    let f = [-Math.sin(yaw), -Math.cos(yaw)];
    let r = [Math.cos(yaw), -Math.sin(yaw)];
    let dx = f[0] * (input.move ?? 0) + r[0] * (input.strafe ?? 0);
    let dz = f[1] * (input.move ?? 0) + r[1] * (input.strafe ?? 0);
    let running = Boolean(input.run);
    if (dolly || blink.on) (dx = 0), (dz = 0);
    else if (step.on) {
      const go = step.steer(body, yaw, dt);
      yaw = go.yaw;
      f = [-Math.sin(yaw), -Math.cos(yaw)];
      r = [Math.cos(yaw), -Math.sin(yaw)];
      dx = go.dir.x;
      dz = go.dir.z;
      running = Math.hypot(body.x - (built.dress?.screen.at.x ?? 0), body.z - (built.dress?.screen.at.z ?? 0)) > 9;
      if (go.there) {
        step.cancel();
        dolly = { t: 0, from: eased ? { pos: [...eased.pos], look: [...eased.look] } : null };
        built.dress?.toTop();
      }
    }
    const l = Math.hypot(dx, dz);
    if (l > 1) (dx /= l), (dz /= l);
    // (the loaders out: the doors open for them as for you, and don't shut on them)
    const out = sledsOf(built.haul);
    stepDoors(doors, layout, dt, { near: [{ x: body.x, z: body.z, y: body.y, side: 'rebel' }, ...out.map((sl) => ({ x: sl.x, z: sl.z, y: 0, side: 'rebel' }))] });
    clearDoorway(doors, layout, [{ x: body.x, z: body.z, r: body.r, y: body.y, h: body.h }, ...out.map((sl) => ({ x: sl.x, z: sl.z, r: SLED_R, y: 0, h: 1.4 }))]);
    stepHaul(built.haul, dt, { open });
    const was = { x: body.x, z: body.z };
    if (input.jump && !jumpHeld) jumpPress.press();
    jumpHeld = Boolean(input.jump);
    jumpPress.ground(Boolean(body.ground), dt);
    // (the ship's and the kit's, made once: the ship's size is known once it stands on the pad)
    if (!walkSolids) walkSolids = [shipSolid(), ...built.inside.solids, ...built.crates];
    const events = stepBody(body, { dir: { x: dx, z: dz }, run: running, jump: step.on || dolly ? false : jumpPress.take() }, dt, { layout, open, solids: walkSolids });
    for (const e of events) if (e.type === 'room') (room = e.to), (roomAt = clock);
    spot = built.home ? homeSpotNear(built.spots, { x: body.x, z: body.z, yaw }) : spotNear(built.spots, { x: body.x, z: body.z, yaw });
    built.dress?.update(dt);
    built.inside.doors(doors);
    built.inside.stream(room ?? body.room, ajar);
    built.sleds?.set(sledsOf(built.haul), clock, (r) => built.inside.shows(r));
    // (the stalls' goods only while a room they stand in is in sight: from the bay they're walls away)
    if (built.goods) built.goods.mesh.visible = built.goodsRooms.some((r) => built.inside.shows(r));
    // (the ship on its pad is most of what's drawn: not while the bay is out of sight)
    if (model && model.group.parent === built.inside.root) model.group.visible = built.inside.shows('bay');
    holder.position.set(body.x, body.y, body.z);
    holder.rotation.set(0, yaw + Math.PI, 0);
    if (figure && dt > 0) {
      const vx = (body.x - was.x) / dt;
      const vz = (body.z - was.z) / dt;
      const speed = vx * f[0] + vz * f[1];
      const side = vx * r[0] + vz * r[1];
      const move = Math.min(1, (Math.abs(speed) + Math.abs(side)) / BODY.run);
      figure.update(dt, move, { speed: speed * METRE, side: side * METRE, turn: -(input.turn ?? 0) * TURN, air: Math.max(0, body.y - (body.ground ?? 0)), hurt: 0, knock: 0.5, down: 0 });
      const drop = figure.loco?.drop ?? 0;
      figure.body.position.y = drop > 1e-7 ? -drop / METRE : 0;
    }
  };

  // the camera behind you, pulled in where a wall comes between
  const walkView = (dt) => {
    if (dolly) return dollyView(dt);
    const tall = eyes ? BODY.eyes : BODY.h;
    const head = [body.x, body.y + tall * 0.9, body.z];
    const want = chaseView({ head, n: [0, 1, 0], f: [-Math.sin(yaw), 0, -Math.cos(yaw)], pitch, first: eyes, metre: 1 });
    const a = { x: head[0], y: head[1], z: head[2] };
    const b = { x: want.pos[0], y: want.pos[1], z: want.pos[2] };
    if (!eyes && !lineClear(built.layout, open, a, b)) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2;
        if (lineClear(built.layout, open, a, { x: a.x + (b.x - a.x) * m, y: a.y + (b.y - a.y) * m, z: a.z + (b.z - a.z) * m })) lo = m;
        else hi = m;
      }
      const k = Math.max(0, lo - 0.08);
      want.pos = [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k];
    }
    const top = built.layout.rooms.get(room);
    if (top) want.pos[1] = Math.min(want.pos[1], top.y + top.h - 0.4);
    eased = easeView(eased, want, dt, EASE, reduced);
    holder.visible = !eyes;
    return eased;
  };

  // the camera off your shoulder to the screen, square on, till the page on it fills the view; then into it
  const dollyView = (dt) => {
    dolly.t += dt;
    if (!dolly.from) dolly.from = { pos: [...(eased?.pos ?? [0, 2, 0])], look: [...(eased?.look ?? [0, 2, -1])] };
    const at = built.dress?.screen.at ?? { x: 0, y: 4.6, z: 0 };
    const k = reduced ? 1 : dolly.t / STEP.dolly;
    const v = step.dollyView(dolly.from, k, camLens, at);
    holder.visible = k < 0.6; // (your lead out of the way as the screen comes up)
    eased = v;
    if (k >= 1 && s?.phase === 'inside') {
      through = v;
      pageFrom = 'inside';
      send('page');
    }
    return v;
  };

  // the lift's shot: from a corner of the shaft, high, coming round the ship slowly
  const liftView = (dt) => {
    const pad = built.inside.pieces.pad ?? { x: 0, z: 0 };
    const a = 0.7 + (reduced ? 0 : clock * 0.06);
    const want = { pos: [pad.x + Math.sin(a) * 10.5, 7.5, pad.z + Math.cos(a) * 10.5], look: [pad.x, 2.2, pad.z], up: [0, 1, 0] };
    eased = easeView(eased, want, dt, EASE, reduced);
    return eased;
  };

  // the launch's shot: off to one side outside the mouth, looking at it, in the map's space
  const launchView = () => {
    const f = mouth.face;
    const side = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [-f[2], 0, f[0]];
    // (a home station's bay is a whole hangar hung under it, wider than a trader's mouth: the shot stands
    // further off, so all of it is in the picture as the ship comes out)
    const k = s?.station?.type === 'home' ? [7.5, 3.4, 1.3] : [5, 2.2, 0.8];
    const out = mouth.r * k[0];
    const pos = [0, 1, 2].map((i) => mouth.at[i] + f[i] * out + side[i] * mouth.r * k[1] + (i === 1 ? mouth.r * k[2] : 0));
    const ship = launchAt(parked, mouth, outT);
    return { pos, look: [ship.x, ship.y, ship.z], up: [0, 1, 0], map: true };
  };

  return {
    get phase() {
      return s?.phase ?? null;
    },
    owns: () => s?.phase === 'runIn' || s?.phase === 'launch' || (s?.phase === 'page' && pageFrom === 'runIn'),
    hides: () => s?.phase === 'arrival' || s?.phase === 'lift' || s?.phase === 'inside' || s?.phase === 'rise' || (s?.phase === 'page' && pageFrom === 'inside'),
    start({ station, mouth: m, ship, model: md, kind: k, way: w = 'walk', entrySpeed: speed, crash: hard }) {
      if (s || !station || !m || !ship) return false;
      mouth = m;
      model = md;
      if (kind !== k) {
        ++leadRequest;
        pendingLead = false;
        companion?.body?.removeFromParent();
        companion?.dispose?.();
        companion = null;
        figure?.body?.removeFromParent();
        figure?.dispose?.();
        figure = null;
        stand.visible = true;
      }
      kind = k;
      entrySpeed = Number.isFinite(speed) ? Math.max(0, speed) : null;
      crash = hard ?? (entrySpeed > ENTRY.fast);
      clock = 0;
      runT = 0;
      way = w === 'page' && station.type === 'home' ? 'page' : 'walk';
      path = dockPath(ship, m);
      s = docking(station, clock);
      // (straight to the page: nothing inside to build, the page the way on)
      if (way === 'walk') {
        build(station);
        if (entrySpeed !== null) fetchFigure();
      }
      return true;
    },
    way(w) {
      if (s?.phase !== 'runIn' || s.station.type !== 'home') return false;
      const was = way;
      way = w === 'page' ? 'page' : 'walk';
      if (way === 'walk' && was === 'page' && !built) build(s.station);
      return true;
    },
    page() {
      if (s?.station?.type !== 'home') return false;
      if (s.phase === 'runIn') {
        way = 'page';
        if (!s.field) return true; // (at the field: shipStep)
        pageFrom = 'runIn';
        send('page');
        return true;
      }
      if (s.phase !== 'inside' || !built || !body || dolly) return false;
      if (step.on) return true;
      const target = built.spots.find((x) => x.kind === 'page');
      if (!target) return false;
      const all = [...built.inside.solids, ...built.crates];
      const solidsOf = (rid) => [...all.filter((x) => x.room === rid), ...(rid === 'bay' ? [shipSolid()] : NO_SOLIDS)];
      const p = route(built.nav, { x: body.x, z: body.z, room: body.room }, { x: target.x, z: target.z, room: target.room }, { solidsOf });
      if (!p) return false;
      // (from further than a walk worth watching: a blink, and on from a few steps short of the screen room's door)
      const hop = hopOf(p, { x: body.x, z: body.z, room: body.room }, target.room);
      step.start(hop ? hop.rest : p);
      if (hop) blink.start(() => jumpTo(hop.at));
      return true;
    },
    blinkAt(camera) {
      blink.place(camera);
    },
    launchFrom({ station, mouth: m, ship, model: md, kind: k }) {
      if (s || !station || !m || !ship) return false;
      mouth = m;
      model = md;
      kind = k;
      clock = 0;
      outT = 0;
      crash = false;
      entrySpeed = null;
      parked = { ...ship, speed: 0 };
      s = launching(station, clock);
      changed();
      return true;
    },
    shipStep(dt) {
      if (s?.phase === 'runIn') {
        clock += dt;
        runT += dt * (crash ? 2.95 : 1);
        const ship = dockShipAt(path, runT);
        if (!s.field && inField(path, runT)) send('field');
        // (straight to the page: the run in goes on into the mouth under the page's colour)
        if (s.field && way === 'page' && s.station.type === 'home') {
          pageFrom = 'runIn';
          send('page');
          return ship;
        }
        const ontoDeck = entrySpeed !== null && model && built;
        if (runT >= (ontoDeck ? path.time : path.arrive)) {
          parked = ship;
          send(ontoDeck ? 'ontoDeck' : 'arrived');
        }
        return ship;
      }
      if (s?.phase === 'launch') {
        clock += dt;
        outT += dt;
        const ship = launchAt(parked, mouth, outT);
        if (launchClear(mouth, outT)) send('clear');
        return ship;
      }
      if (s?.phase === 'page' && pageFrom === 'runIn') {
        clock += dt;
        runT = Math.min(runT + dt, path.arrive);
        if (clock - s.since > PAGE_HOLD) this.abort();
        return dockShipAt(path, runT);
      }
      return null;
    },
    stick() {
      if (s?.phase === 'runIn' && !crash) send('stick');
      return !s;
    },
    frame(dt, input = {}) {
      if (!this.hides()) return;
      clock += dt;
      send('tick');
      if (!s || !built || !this.hides()) return; // (the tick may have ended it: out to the launch)
      if (s.phase === 'page') {
        // (through the screen: the view held on it while the page comes, the screen still going)
        built.dress?.update(dt);
        if (clock - s.since > PAGE_HOLD) this.abort();
        return;
      }
      // (the ship lent to the lift or the pad here, in the dock's own frame: the run in arrives inside the
      // scene's fly(), which poses the ship in the map's units after it, the frame it arrives)
      const holds = s.phase === 'inside' || s.phase === 'arrival' ? built.inside.root : built.inside.lift;
      if (model && model.group.parent !== holds) lend(holds);
      if (s.phase === 'arrival') {
        if (!deck) {
          deck = createDeckArrival(built.inside, built.layout.rooms.get('bay'), model, built.ship, { crash, speed: entrySpeed, reduced });
          built.inside.stream('bay', () => false);
          fetchFigure();
          if (renderer?.isWebGLRenderer && tier !== 'low') probe = configureHangarLook(THREE, renderer, scene, model.group, { resolution: tier === 'mid' ? 32 : 64, interval: 1 });
        }
        const t = clock - s.since;
        deck.step(t, holder, figure);
        if (companion && deck.placeCompanion(t, wing)) companion.update?.(dt, t < deck.plan.end ? .55 : 0, { speed: t < deck.plan.end ? METRE * 1.55 : 0, side: 0, turn: 0, air: 0 });
        if (t >= deck.plan.step) figure?.update?.(dt, t < deck.plan.end ? .55 : 0, { speed: t < deck.plan.end ? METRE * 1.55 : 0, side: 0, turn: 0, air: 0, hurt: 0, knock: .5, down: 0 });
        built.dress?.update(dt);
        probe?.update(clock);
        if (t >= deck.plan.end) send('landed');
      } else if (s.phase === 'inside') {
        walkFrame(dt, input);
        if (wing.parent && built.inside.shows('bay')) companion?.update?.(dt, 0, { speed: 0, side: 0, turn: 0, air: 0 });
      }
      else built.inside.liftAt(dt, liftLamps(s, clock), s.phase === 'lift' ? 1 : -1);
      model?.update?.(clock);
    },
    view(dt, cam) {
      if (cam?.fov) camLens = { fov: cam.fov, aspect: cam.aspect || camLens.aspect };
      if (s?.phase === 'page' && pageFrom === 'inside') return through;
      if (s?.phase === 'arrival' && deck) return deck.view();
      if (s?.phase === 'inside' && body) return walkView(dt);
      if ((s?.phase === 'lift' || s?.phase === 'rise') && built) return liftView(dt);
      if (s?.phase === 'launch' && mouth && parked) return launchView();
      return null;
    },
    info() {
      if (!s) return null;
      const pad = built?.inside.pieces.pad;
      const near = s.phase === 'inside' && body && pad ? Math.hypot(body.x - pad.x, body.z - pad.z) < BOARD : false;
      return { phase: s.phase, crash, entrySpeed, speed: entrySpeed, mode: crash ? 'crash' : 'smooth', disembarking: s.phase === 'arrival' && deck !== null && clock - s.since >= deck.plan.step, station: s.station, failed: s.failed, lamps: liftLamps(s, clock), near, spot: s.phase === 'inside' && !near ? spot : null, room, roomName: clock - roomAt < SAY ? roomName(built?.layout, room) : null, eyes, home: s.station?.type === 'home' ? s.station.home : null, way, field: Boolean(s.field), from: pageFrom, stepping: step.on || Boolean(dolly) };
    },
    pickShip(raycaster) {
      return Boolean(this.info()?.near && model?.group.visible && raycaster.intersectObject(model.group, true).length);
    },
    board() {
      if (s?.phase !== 'inside' || !this.info().near) return false;
      send('board');
      return true;
    },
    leave() {
      if (s?.phase !== 'inside') return false;
      send('leave');
      return true;
    },
    turn(dx, dy) {
      yaw -= dx;
      pitch = Math.max(CAM.pitch[0], Math.min(CAM.pitch[1], pitch + dy));
    },
    first() {
      eyes = !eyes;
      return eyes;
    },
    light(key, fill, ambient) {
      if (!this.hides()) return;
      const glow = built?.look.glow ?? '#cfe8ff';
      key.position.set(0.3, 1, 0.25).multiplyScalar(50);
      key.color.set('#fff4e6');
      key.intensity = 1.5;
      fill.position.set(-0.5, -0.3, -0.6).multiplyScalar(50);
      fill.color.set(glow);
      const flash = s.phase === 'arrival' ? deck?.flash ?? 0 : 0;
      if (flash) fill.color.lerp(new THREE.Color('#ff9f4e'), flash);
      fill.intensity = 0.35 + 2.2 * flash;
      ambient.color.set('#c6cede');
      ambient.intensity = 0.7;
    },
    // who walks, once their figure has come (not the stand-in): for a picture of them (leadShot.js)
    lead: () => (figure && holder.parent ? holder : null),
    // where you are and which way you face, and the rooms (the checks' and the probe's)
    debug: () => (body && built ? { x: body.x, y: body.y, z: body.z, yaw, room, layout: built.layout, pad: built.inside.pieces.pad, spots: built.spots, sleds: sledsOf(built.haul) } : null),
    haul({ good, n, way, spot } = {}) {
      if (s?.phase !== 'inside' || !built || !spot) return false;
      const pad = built.inside.pieces.pad ?? { x: 0, z: 0 };
      const home = { x: pad.x + STEP_OUT, z: pad.z + HOME };
      home.room = built.layout.roomAt(home.x, 0, home.z) ?? 'bay';
      const solids = [...built.inside.solids, ...built.crates];
      const solidsOf = (r) => [...solids.filter((x) => x.room === r), ...(r === home.room ? [shipSolid()] : [])];
      const path = route(built.nav, home, { x: spot.x, z: spot.z, room: spot.room }, { solidsOf });
      return haulTrade(built.haul, { good, n, way, colour: lookOf(good)?.colour ?? '#ffffff', path });
    },
    abort() {
      if (!s) return;
      s = null;
      changed();
    },
    dispose() {
      gone = true;
      this.abort();
      blink.dispose();
      companion?.dispose?.();
      figure?.dispose?.();
      stand.geometry.dispose();
      stand.material.dispose();
    },
  };
}
