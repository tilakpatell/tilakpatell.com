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
// from it, scaled to metres, to stand on the lift and the pad: the very
// model you fly, its parts and paint on it, its engines' glow parked low.
// Nothing new is lit: the scene's own lights are set for a hangar while
// you're in (light(), insideLight.js's: a strong key from the roof, the
// station's colour from one side, the ship's edges caught by it), so no
// material is made again for a light, and what metal reflects is a hangar's
// room (insideLight.js's PMREM, made as the inside is built, at the space's
// size), worn by the hangar's materials and the ship's while the map is
// hidden (never the scene's environment), each given back what it wore
// (the ship's own sky cube, or the scene's) as the map shows. The inside's
// own materials are readied behind the lift's frames (prepare, scene.js's
// prepareLanding), the lift holding, lamps going round, until they are.
//
// Walking: the rooms library's body against the layout's walls, doors and
// the ship on its pad, turned by the keys and the look, the camera behind
// (foot.js's chaseView in metres, eased), pulled in where a wall would come
// between it and you; out of your eyes with P or V. Who walks is your
// ship's lead (shared/crew.js), the planet flight's walker's figure, asked
// for as the build starts and readied with the inside behind the lift, so a
// capsule stands in only for one that comes later than the lift waits.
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
// From one place to another (the map to the lift, the lift to the rooms, and
// back up and out), the picture goes through black (homeDock.js's blink, at
// CUT): the phase changes on the frame that is black, so no frame shows one
// place cut into the next, and the first frame of the new one, its materials
// drawn for the first time, is behind it. Less motion cuts straight across.
//
// A home station (the site's own pages round the sun, homeBays.js) is docked
// at the same way, its inside its own (homeDock.js builds it): no stalls and
// no loaders, its exhibits read where a trader's stalls would open, and its
// screen the way on into its page (page()). Landing there you choose as the
// ship runs in (way): walk its rooms, or straight to the page, which ends
// the run in at the mouth's field ('page'). Back from the page, the ship
// launches out of the bay it went in by (launchFrom). Its bay being a whole
// hangar beside the ship, the run in and the launch there are filmed
// (dockRun.js's approachView and launchShot), the bay and the ship both in
// the picture, where a trader's are the flight's own camera and the shot
// outside the mouth. Its bay has doors: run in, they shut on the ship and
// the bay fills ('seal', sealShot, the camera drawing back off the
// doorway); back from below, the air goes and they open ('vent', ventShot,
// easing in onto the launch's shot). info().bay says how far (bayAt), for
// the bay's doors and lamps (homeBay.js's film) and the HUD's word.
//
// createDock({ scene, map, prepare, load?, tier?, reduced?, inside?, renderer?, env? }) → {
//   start({ station, mouth, ship, model, kind, way?, moves? }) → whether it took (way: a home station's, homeBays.js's)
//     station: { id, name, size, seed, type, family, sells }; mouth: stationKit.js's
//     mouthOf; ship: the flight's; model: scene.js's ship model { group, update, park? }
//     moves: () → where the mouth is now (a home station's bay, going round the sun with it): the run in, the
//     launch and their shots carried along with it, as a ship matching a station's way would be
//   phase → dockStates.js's phase, or null; owns() → it flies the ship (runIn, seal, vent, launch);
//   hides() → the map is hidden (lift, inside, rise)
//   shipStep(dt) → the ship flown on (runIn, launch; held in the bay: seal, vent), or null once it isn't the dock's
//   stick() → the pilot's stick: before the field, the ship is theirs again
//   frame(dt, input) → steps the lift, the inside or the rise. input: { move, turn, strafe, run, jump }
//   view(dt) → { pos, look, up } in the scene's space (lift, inside, rise; the launch's
//     shot outside the mouth, and a home station's run in, seal and vent, in the map's) or null; it steps the blink
//   info() → { phase, station, lamps, bay, near, spot, room, roomName, eyes } or null   eyes: in first person;
//     bay: a home bay's doors and air in its seal and vent (dockStates.js's bayAt), else null;
//     spot: the stall, the exchange's board or the service (spots.js's) you're at and facing (spotNear), not by the ship
//   board() → inside and by the ship: up and out (true); leave() → up and out from anywhere inside
//   turn(dx, dy), first() → the look, and out of your eyes or back
//   light(key, fill, ambient) → the scene's lights set for indoors, the ship's rim and the hangar's reflections
//     with them (while it hides the map; the ship's own back once it doesn't)
//   haul({ good, n, way, spot }) → whether a loader takes it: what was just bought ('load') or sold ('unload') at a
//     spot, carried between the stall and the ship (haul.js, drawn by haulDraw.js); the trade itself is done already
//   debug() → { x, y, z, yaw, room, layout, pad, spots, sleds } while you walk, else null
//   lead() → who walks (their group, in the scene), once their figure has come, else null
//   page() → into the page: on the run in, once in the field; inside, the walk to the screen (homeDock.js's
//     step, behind a blink from far off), and through it; false where it can't (not a home station, or before
//     the field)
//   blinkAt(camera) → the blink put in front of the camera, once it has its place for the frame
//   way(w) → the way chosen while it runs in ('walk' | 'page'), read again at the field
//   launchFrom({ station, mouth, ship, model, kind, moves? }) → the ship out of a bay from still, as a launch (back
//     from a home station's page); whether it took
//   abort() → over at once, the ship back on the map; dispose()
// }
//   inside: createInside's own options ({ batch, load, forget, sky }: whether the renderer has WEBGL_multi_draw
//           (insideDress.js batches the kit), the kit's loader, a test's stand-in)
//   renderer: for the indoor environment (insideLight.js's createIndoorEnv); env: that maker itself (a test's)

import * as THREE from 'three';
import { createPress } from '../../../lib/press';
import { buildLayout } from '../../../lib/rooms/layout';
import { BODY, createBody, lineClear, stepBody } from '../../../lib/rooms/walker';
import { clearDoorway, createDoors, passable, stepDoors } from '../../../lib/rooms/doors';
import { createNav, route } from '../../../lib/rooms/nav';
import { CAM, METRE, chaseView, easeView } from '../foot';
import { SHOT, approachView, bayShot, dockPath, dockShipAt, fieldOf, inBay, inField, launchShot, sealShot, ventShot } from './dockRun';
import { launchOut, launchPose, launchStep, launchWay, scrapeAt } from './bayEntry';
import { headingTo } from '../ship';
import { SINK } from '../gunPull';
import { SEAL, VENT, bayAt, docking, dockStep, launching, liftLamps, venting } from './dockStates';
import { interiorOf, sizeOfStation } from './interior';
import { createInside, LOOKS } from './insideScene';
import { crateSolids, cratesOf, spotNear, spotsOf } from './spots';
import { createStallGoods } from './stallGoods';
import { createHaul, haulTrade, sledsOf, stepHaul } from './haul';
import { createSleds } from './haulDraw';
import { cutCrate } from './kitCrate';
import { lookOf } from '../market/looks';
import { CUT, STEP, buildHome, createBlink, createStep, hopOf } from './homeDock';
import { homeSpotNear } from './homePlan';
import { createIndoorEnv, indoorLights, shedEnv, wearEnv } from './insideLight';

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
const UP = new THREE.Vector3(0, 1, 0);

const roomName = (layout, id) => layout?.rooms.get(id)?.name ?? null;
// the place a phase draws: the map (the run in, the launch, the page straight from the run in), the lift's
// shaft (down and up), or the rooms (and the page gone into through the screen)
const placeOf = (phase, from) => (phase === 'lift' || phase === 'rise' ? 'lift' : phase === 'inside' || (phase === 'page' && from === 'inside') ? 'rooms' : 'map');

export function createDock({ scene, map, prepare = () => Promise.resolve(), load = () => import('../shared/crew'), tier = 'high', reduced = false, inside: insideOpts = {}, renderer = null, env: envMaker = renderer ? createIndoorEnv(renderer) : null }) {
  let s = null; // dockStates.js's
  let clock = 0;
  let path = null;
  let runT = 0;
  let out = null; // the launch (bayEntry.js's launchStep): { t, s, v, way }
  let flown = null; // the ship as the dock last flew it: its shake and its scrape for the scene (info)
  let scrape = null; // a burst out between doors still opening: { k, at } (bayEntry.js's scrapeAt)
  let mouth = null;
  let moves = null; // where the mouth is now (start's), or null: a bay that stays where it is
  const drift = [0, 0, 0]; // how far the mouth has gone since the run in or the launch began
  let parked = null; // the ship as it was flown in, for the launch
  let model = null;
  let kind = null;
  let built = null; // { layout, inside, doors, ship: { r, y } }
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
  let asking = null; // (the figure's fetch: { kind, done }, made as a walk's build starts, so it comes behind the run in and the lift)
  let warmed = false; // (the build's shaders made: a figure that comes after it readies its own)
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
  const ahead = new THREE.Vector3();
  // what metal reflects indoors (insideLight.js's room, made as the inside is built), worn by what's drawn in the
  // hangar (the rooms, the lift, who walks, the ship lent) while it hides the map, never put on the scene; the
  // ship's own reflections, the space's, given back as it shows the map. Put on again now and then (envAt), for
  // what comes later (a kit late past the lift, the figure)
  let indoor = null;
  const worn = new Map();
  let envAt = 0;
  let lit = null; // (insideLight.js's lights for the glow they were made for)
  const envIn = () => {
    if (!indoor || envAt++ % 30) return;
    wearEnv([built?.inside.root, built?.inside.lift, holder, model?.group], indoor.texture, worn);
  };
  const envOut = () => {
    if (indoor) shedEnv(worn, indoor.texture);
    envAt = 0;
  };
  const makeIndoor = (glow) => {
    envOut();
    indoor?.dispose();
    indoor = null;
    try {
      indoor = envMaker?.make(glow) ?? null;
    } catch {
      indoor = null; // (the space's reflections indoors, as before)
    }
  };

  // (a change of place waits for the blink's black: what is sent meanwhile, the build's word, after it)
  let cutting = false;
  let after = [];
  const send = (type) => {
    if (cutting) return void (type !== 'tick' && type !== 'arrived' && after.push(type));
    const was = s?.phase;
    const next = dockStep(s, { type, now: clock });
    if (next && s && next.phase !== was && !reduced && placeOf(next.phase, pageFrom) !== placeOf(was, pageFrom)) {
      cutting = true;
      blink.start(() => {
        cutting = false;
        const from = s?.phase;
        s = dockStep(s, { type, now: clock });
        if (s?.phase !== from) changed(from);
        const then = after;
        after = [];
        for (const x of then) send(x);
      }, CUT);
      return;
    }
    s = next;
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
      makeIndoor(look.glow);
      // (the kit first, so its materials are made behind the lift with the rest; no longer than KIT_WAIT; then the
      // stalls' goods in the kit's own crate, and the loaders from its tile, rail and crate: lane 4e)
      readyBuild(inside.ready, mine, () => {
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
      });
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
      makeIndoor(built.look.glow);
      readyBuild(home.ready, mine);
    } catch {
      send('fail');
    }
  };
  const unbuild = () => {
    wanted++;
    step.cancel();
    blink.cancel();
    cutting = false;
    after = [];
    dolly = null;
    through = null;
    built?.dress?.dispose();
    built?.goods?.dispose();
    built?.sleds?.dispose();
    built?.inside.dispose();
    built = null;
    spot = null;
    envOut();
    indoor?.dispose();
    indoor = null;
  };

  // the crew's lead, the figure you walk as on a planet: asked for as a walk's
  // build starts, so they come behind the run in and the lift and their shaders are made with the inside's;
  // the stand-in walks only till they come, which a lift that waits for them (KIT_WAIT) makes rare. Hidden
  // till their shaders are made. Another ship's crew (a dock flown to in another ship) is asked for again.
  const fetchFigure = () => {
    if (asking?.kind === kind) return asking.done;
    if (figure) {
      figure.body.removeFromParent();
      figure.dispose?.();
      figure = null;
      stand.visible = true;
    }
    const mine = { kind, done: null };
    asking = mine;
    mine.done = (async () => {
      try {
        const face = await load();
        const crew = face.PARTY[mine.kind] ?? face.PARTY.falcon;
        let got = null;
        for (const who of crew.filter((c) => !c.src?.built)) {
          got = await face.loadCrewFigure(who).catch(() => null);
          if (got?.model) break;
        }
        got ??= face.builtFigure({ ...crew[0], src: { built: crew[0].id } });
        if (gone || asking !== mine || !got?.model) return void got?.dispose?.();
        const b = new THREE.Group();
        b.name = 'dock-walker-figure';
        b.scale.setScalar(1 / METRE);
        b.add(got.model);
        b.visible = false;
        holder.add(b);
        got.body = b;
        figure = got;
        // (come after the build's shaders were made: its own made before it's seen, the stand-in walking on)
        if (warmed) Promise.resolve(prepare([b], () => !gone && figure === got)).then(showFigure, showFigure);
        return got;
      } catch {
        return null; // (the stand-in walks on)
      }
    })();
    return mine.done;
  };
  // the figure in the stand-in's place, its shaders made
  const showFigure = () => {
    if (!figure || gone) return;
    figure.body.visible = true;
    stand.visible = false;
  };
  // the kit (or a home station's things) and the lead, as long as KIT_WAIT at most, then the shaders of the
  // inside, the lift and who walks, behind the lift's frames
  const readyBuild = (kit, mine, made = () => null) => {
    let late = null;
    const who = fetchFigure();
    warmed = false;
    return Promise.race([Promise.all([kit, who]), new Promise((r) => (late = setTimeout(r, KIT_WAIT * 1000)))])
      .then(() => {
        clearTimeout(late);
        if (mine !== wanted || gone) return null;
        made();
        return prepare([built.inside.root, built.inside.lift, holder], () => mine === wanted && !gone);
      })
      .then(() => {
        if (mine !== wanted) return;
        warmed = true;
        showFigure();
        send('ready');
      })
      .catch(() => mine === wanted && send('fail'));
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
    const hide = p === 'lift' || p === 'inside' || p === 'rise' || indoors;
    map.visible = !hide;
    if (!hide) envOut();
    envAt = 0; // (what this phase shows wears the hangar's at once)
    if (built) {
      built.inside.lift.visible = p === 'lift' || p === 'rise';
      built.inside.root.visible = p === 'inside' || indoors;
    }
    eased = null;
    if (p === 'inside') stepOut();
    if (p === 'launch' || p === 'vent') {
      giveBack();
      out = null;
      holder.removeFromParent();
    }
    if (!p) {
      pageFrom = null;
      flown = null;
      out = null;
      scrape = null;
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
    const x = pad.x + STEP_OUT;
    body = createBody({ x, y: 0, z: pad.z, yaw: 0, room: built.layout.roomAt(x, 0, pad.z) ?? 'bay' });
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
    fetchFigure();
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
      const motion = { speed: speed * METRE, side: side * METRE, turn: -(input.turn ?? 0) * TURN, air: Math.max(0, body.y - (body.ground ?? 0)), hurt: 0, knock: 0.5, down: 0 };
      figure.update(dt, move, motion);
      // (posed on top once it's placed, as the planet flight's walker poses its own: its feet to the floor)
      holder.updateMatrixWorld(true);
      figure.after?.(dt, motion, { forward: ahead.set(f[0], 0, f[1]), up: UP });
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

  // the mouth as it is now against where it was: the run in and the launch worked out where it was, and what
  // they give (the ship, the shots) carried on by how far it has gone since
  const track = () => {
    const at = moves?.();
    for (let i = 0; i < 3; i++) drift[i] = at && mouth ? at[i] - mouth.at[i] : 0;
  };
  const carried = (ship) => ({ ...ship, x: ship.x + drift[0], y: ship.y + drift[1], z: ship.z + drift[2] });
  const carriedAt = (p) => p.map((x, i) => x + drift[i]);
  const carriedView = (v) => ({ ...v, pos: v.pos.map((x, i) => x + drift[i]), look: v.look.map((x, i) => x + drift[i]) });

  // the ship launching, `o` (launchStep's) along, or turned nose out where it stopped (null): bayEntry.js's launchPose
  const deepIn = () => Boolean(parked && mouth && (mouth.deck ?? 0) > 0 && inBay(parked, mouth) > SHOT.inside.from);
  const outPose = (o) => {
    const f = mouth.face;
    const pose = launchPose(parked, mouth, o ?? { t: 0, s: 0, v: 0, way: 'slow' });
    return { ...parked, ...pose, heading: Math.hypot(f[0], f[2]) > 1e-4 ? headingTo(f[0], f[2]) : (parked.heading ?? 0), slip: [0, 0, 0], lift: 0, rate: 0, tipRate: 0, rollRate: 0, touch: null, shake: 0 };
  };

  // the launch's shot: off to one side outside the mouth, looking at it, in the map's space (a home station's bay,
  // a whole hangar beside the ship: from its doorstep, the ship coming out past it, dockRun.js's launchShot)
  const launchView = () => {
    const ship = flown ?? outPose(null);
    if (s?.station?.type === 'home') return carriedView({ ...(deepIn() ? bayShot(parked, mouth) : launchShot(ship, mouth)), map: true });
    const f = mouth.face;
    const side = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [-f[2], 0, f[0]];
    const k = [5, 2.2, 0.8];
    const out = mouth.r * k[0];
    const pos = [0, 1, 2].map((i) => mouth.at[i] + f[i] * out + side[i] * mouth.r * k[1] + (i === 1 ? mouth.r * k[2] : 0));
    return carriedView({ pos, look: [ship.x, ship.y, ship.z], up: [0, 1, 0], map: true });
  };

  return {
    get phase() {
      return s?.phase ?? null;
    },
    owns: () => s?.phase === 'runIn' || s?.phase === 'seal' || s?.phase === 'vent' || s?.phase === 'launch' || (s?.phase === 'page' && pageFrom === 'runIn'),
    hides: () => s?.phase === 'lift' || s?.phase === 'inside' || s?.phase === 'rise' || (s?.phase === 'page' && pageFrom === 'inside'),
    start({ station, mouth: m, ship, model: md, kind: k, way: w = 'walk', moves: mv = null }) {
      if (s || !station || !m || !ship) return false;
      mouth = m;
      moves = typeof mv === 'function' ? mv : null;
      drift.fill(0);
      model = md;
      kind = k;
      clock = 0;
      runT = 0;
      way = w === 'page' && station.type === 'home' ? 'page' : 'walk';
      path = dockPath(ship, m);
      s = docking(station, clock);
      // (straight to the page: nothing inside to build, the page the way on)
      if (way === 'walk') build(station);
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
    launchFrom({ station, mouth: m, ship, model: md, kind: k, moves: mv = null }) {
      if (s || !station || !m || !ship) return false;
      mouth = m;
      moves = typeof mv === 'function' ? mv : null;
      drift.fill(0);
      model = md;
      kind = k;
      clock = 0;
      out = null;
      parked = { ...ship, speed: 0, touch: null, shake: 0 };
      // (back from a page with a deck to set it on: down on it, a little in from the mouth, nose out)
      // (or, a bay with none, just inside its mouth, where a launch always started: gunPull.js's SINK)
      const inset = (m.deck ?? 0) > 0 ? m.r * 0.6 : SINK;
      parked = { ...parked, x: m.at[0] - m.face[0] * inset, y: m.at[1] - m.face[1] * inset - Math.max(0, m.deck ?? 0), z: m.at[2] - m.face[2] * inset };
      // (a home station's bay: shut, its air let out and its doors opened first)
      s = station.type === 'home' ? venting(station, clock) : launching(station, clock);
      changed();
      return true;
    },
    shipStep(dt, input = {}) {
      scrape = null;
      // (worked out where the mouth was, and given where it is now: track's)
      if (s?.phase === 'runIn') {
        clock += dt;
        runT += dt;
        track();
        const ship = dockShipAt(path, runT);
        if (!s.field && inField(path, runT)) send('field');
        // (straight to the page: the run in goes on into the mouth under the page's colour)
        if (s.field && way === 'page' && s.station.type === 'home') {
          pageFrom = 'runIn';
          send('page');
          return carried(ship);
        }
        flown = ship;
        if (runT >= path.arrive) {
          parked = { ...ship, speed: 0, touch: null, shake: 0 };
          send('arrived');
        }
        return carried(ship);
      }
      // (held in the bay while it's shut on it, or let out round it: dockStates.js's seal and vent)
      if (s?.phase === 'seal' || s?.phase === 'vent') {
        clock += dt;
        track();
        send('tick');
        if (!parked) return null;
        // (the boost held as the doors open: out between them before they are, bayEntry.js's burst)
        if (s?.phase === 'vent' && input.boost) send('burst');
        if (s?.phase === 'launch') return this.shipStep(0, input);
        // (shut on it: where it settled, nose in; let out: turned nose out where the launch starts)
        flown = s?.phase === 'seal' ? parked : outPose({ t: 0, s: 0, v: 0, way: 'slow' });
        return carried(flown);
      }
      if (s?.phase === 'launch') {
        clock += dt;
        track();
        out = launchStep(out ?? { t: 0, s: 0, v: 0, way: launchWay(input.boost, s.burst) }, dt, launchWay(input.boost, s.burst));
        flown = outPose(out);
        const gone = launchOut(parked, mouth, out);
        const doors = s.burst ? bayAt(s, clock) : null;
        scrape = doors ? scrapeAt(mouth, gone, doors.shut) : null;
        if (scrape) flown = { ...flown, touch: 'bay', shake: 0.5 * scrape.k };
        const ship = flown;
        if (gone >= fieldOf(mouth)) send('clear'); // (which lets it go: flown, null)
        return carried(ship);
      }
      if (s?.phase === 'page' && pageFrom === 'runIn') {
        clock += dt;
        runT = Math.min(runT + dt, path.arrive);
        track();
        if (clock - s.since > PAGE_HOLD) this.abort();
        return carried(dockShipAt(path, runT));
      }
      return null;
    },
    stick() {
      if (s?.phase === 'runIn') send('stick');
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
      const holds = s.phase === 'inside' ? built.inside.root : built.inside.lift;
      if (model && model.group.parent !== holds) lend(holds);
      if (s.phase === 'inside') walkFrame(dt, input);
      else built.inside.liftAt(dt, liftLamps(s, clock), s.phase === 'lift' ? 1 : -1);
      model?.update?.(clock);
    },
    view(dt, cam) {
      if (cam?.fov) camLens = { fov: cam.fov, aspect: cam.aspect || camLens.aspect };
      blink.step(dt); // (once a frame, whatever the phase: a change of place may be made here, on its black frame)
      // (a home station's run in, filmed: the bay ahead and the ship in it, and on into the mouth under the page)
      if ((s?.phase === 'runIn' || (s?.phase === 'page' && pageFrom === 'runIn')) && s.station?.type === 'home' && path && mouth) return carriedView({ ...approachView(path, mouth, runT), map: true });
      // (the doors shut on it, drawn back out of the doorway; and opened on it, eased in to the launch's own shot)
      if (s?.phase === 'seal' && path && mouth) return carriedView({ ...sealShot(path, mouth, (clock - s.since) / SEAL.time), map: true });
      if (s?.phase === 'vent' && mouth && parked) return carriedView({ ...(deepIn() ? bayShot(parked, mouth) : ventShot(outPose({ t: 0, s: 0, v: 0, way: 'slow' }), mouth, (clock - s.since) / VENT.time)), map: true });
      if (s?.phase === 'page' && pageFrom === 'inside') return through;
      if (s?.phase === 'inside' && body) return walkView(dt);
      if ((s?.phase === 'lift' || s?.phase === 'rise') && built) return liftView(dt);
      if (s?.phase === 'launch' && mouth && parked) return launchView();
      return null;
    },
    info() {
      if (!s) return null;
      const pad = built?.inside.pieces.pad;
      const near = s.phase === 'inside' && body && pad ? Math.hypot(body.x - pad.x, body.z - pad.z) < BOARD : false;
      return { phase: s.phase, station: s.station, failed: s.failed, lamps: liftLamps(s, clock), bay: bayAt(s, clock), near, spot: s.phase === 'inside' && !near ? spot : null, room, roomName: clock - roomAt < SAY ? roomName(built?.layout, room) : null, eyes, home: s.station?.type === 'home' ? s.station.home : null, way, field: Boolean(s.field), from: pageFrom, stepping: step.on || Boolean(dolly), entry: path?.entry ?? null, burst: Boolean(s.burst), out: out?.way ?? null, shake: this.owns() ? (flown?.shake ?? 0) : 0, skid: this.owns() && flown?.touch === 'bay' && !scrape ? { at: carriedAt([flown.x, flown.y - 0.05, flown.z]), speed: flown.speed ?? 0 } : null, scrape: scrape && mouth ? { ...scrape, at: carriedAt(scrape.at), face: [...mouth.face] } : null };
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
      if (!this.hides()) return void envOut();
      const glow = built?.look.glow ?? '#cfe8ff';
      if (lit?.glow !== glow) lit = { glow, ...indoorLights(glow) };
      key.position.copy(lit.key.dir).multiplyScalar(50);
      key.color.copy(lit.key.colour);
      key.intensity = lit.key.intensity;
      fill.position.copy(lit.fill.dir).multiplyScalar(50);
      fill.color.copy(lit.fill.colour);
      fill.intensity = lit.fill.intensity;
      ambient.color.copy(lit.ambient.colour);
      ambient.intensity = lit.ambient.intensity;
      // (the ship's edges from the fill's way, in the station's colour: over what scene.js gave them for the map)
      model?.rim?.(lit.rim);
      envIn();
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
      figure?.dispose?.();
      envMaker?.dispose?.();
      stand.geometry.dispose();
      stand.material.dispose();
    },
  };
}
