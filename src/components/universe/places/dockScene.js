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
// A home station has lamps of its own besides (lane F3: homeLights.js says
// them, homeLamps.js draws them): a fixed pool of real lights in the scene
// for as long as the map is hidden, so the lift, the rooms and the rise have
// one set of lights and its materials are made once, behind the lift, for
// that set (readyBuild waits for the map to be hidden); each room's own
// grade on the three lights, eased through a door, its exposure (exposure())
// and your lead's shadow are theirs too.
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
// createDock({ scene, map, prepare, load?, tier?, detail?, reduced?, inside?, renderer?, env? }) → {
//   (detail: the quality level in force, lib/device’s, where `tier` is the renderer’s and says high at Ultra: a staged
//   station is built at, and its contact shade taken from, the level’s own row of lib/three/built/roomRules.js)
//   start({ station, mouth, ship, model, kind, way?, moves? }) → whether it took (way: a home station's, homeBays.js's)
//     station: { id, name, size, seed, type, family, sells }; mouth: stationKit.js's
//     mouthOf; ship: the flight's; model: scene.js's ship model { group, update, park? }
//     moves: () → where the mouth is now (a home station's bay, going round the sun with it): the run in, the
//     launch and their shots carried along with it, as a ship matching a station's way would be
//   phase → dockStates.js's phase, or null; owns() → it flies the ship (runIn, seal, vent, launch);
//   hides() → the map is hidden (lift, inside, rise); filmed() → a home bay's run in, seal, vent or launch, the
//     camera the dock's own on the map
//   shipStep(dt) → the ship flown on (runIn, launch; held in the bay: seal, vent), or null once it isn't the dock's
//   stick() → the pilot's stick: before the field, the ship is theirs again
//   frame(dt, input) → steps the lift, the inside or the rise. input: { move, turn, strafe, run, jump }
//   view(dt) → { pos, look, up } in the scene's space (lift, inside, rise; the launch's
//     shot outside the mouth, and a home station's run in, seal and vent, in the map's) or null; it steps the blink
//   info() → { phase, station, ready, lamps, bay, near, spot, room, roomName, eyes } or null (ready: the inside built
//     and its shaders made, dockStates.js's)   eyes: in first person;
//     bay: a home bay's doors and air in its seal and vent (dockStates.js's bayAt), else null;
//     spot: the stall, the exchange's board or the service (spots.js's) you're at and facing (spotNear), not by the ship
//       (a home station's: an exhibit, the screen, or someone to talk to, kind 'talk': homeFolk.js's near)
//   board() → inside and by the ship: up and out (true); leave() → up and out from anywhere inside
//   turn(dx, dy), first() → the look, and out of your eyes or back; zoom(notches) → the wheel (lib/footCamera.js)
//   light(key, fill, ambient) → the scene's lights set for indoors, the ship's rim and the hangar's reflections
//     with them (while it hides the map; the ship's own back once it doesn't); and the sun's taken down behind a
//     home bay's shut doors, the camera in with the ship
//   exposure() → the picture's exposure where you stand in a home station (its room's grade, homeLights.js), else 1
//   occlusion() → the contact shade a station's own space is drawn with (post.js's occlusion(): the reference's
//     numbers, the tier's taps and size from lib/three/built/roomRules.js, what its scene leaves out), else null
//   haul({ good, n, way, spot }) → whether a loader takes it: what was just bought ('load') or sold ('unload') at a
//     spot, carried between the stall and the ship (haul.js, drawn by haulDraw.js); the trade itself is done already
//   debug() → { x, y, z, yaw, room, layout, pad, spots, sleds, folk } while you walk, else null (folk: homeFolk.js's debug)
//   put({ x, z, yaw? }) → you stood there, in whichever room holds it (a check’s way to a room, a walk
//     across a station drawn in software taking minutes: scripts/home-inside-check.mjs); whether it took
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
import { crowdInside } from './stationCrowd';
import { METRE, chaseView, easeView } from '../foot';
import { FOOT_CAMERA, firstPerson, lookPrefs, zoomCamera } from '../../../lib/footCamera';
import { SHOT, approachView, chaseOut, dockPath, dockShipAt, doorsShot, fieldOf, hoistShot, inBay, inField, launchShot, sealShot, sideOf, ventShot } from './dockRun';
import { launchOut, launchPose, launchStep, launchWay, liftRest, restOf, scrapeAt, wrecked } from './bayEntry';
import { SHIP, headingTo } from '../ship';
import { SINK } from '../gunPull';
import { LIFT, SEAL, VENT, bayAt, boarding, docking, dockStep, launching, liftGoes, liftLamps, liftTime, venting } from './dockStates';
import { REST } from './homeBays';
import { HOIST, createBayFx } from './bayFx';
import { interiorOf, sizeOfStation } from './interior';
import { createInside, LOOKS } from './insideScene';
import { SHAFT } from './liftShaft';
import { pickSpot } from './homeCast';
import { crateSolids, cratesOf, spotNear, spotsOf } from './spots';
import { createStallGoods } from './stallGoods';
import { createHaul, haulTrade, sledsOf, stepHaul } from './haul';
import { createSleds } from './haulDraw';
import { cutCrate } from './kitCrate';
import { lookOf } from '../market/looks';
import { CUT, STEP, berthOf, buildHome, glareOf, createBlink, createStep, hopOf } from './homeDock';
import { hangarMouth, hullOf, padFor, stageOf, stopOf } from './hangarRun';
import { homeSpotNear } from './homePlan';
import { boardSpot, stepOutOf } from './stepOut';
import { createIndoorEnv, indoorLights, shedEnv, wearEnv } from './insideLight';
import { levelOf } from '../../../lib/three/built/roomRules';

const TURN = 2.6; // radians a second, the keys turning you
const EASE = 12; // the camera's ease, a second
const CLOSE = 0.75; // metres from your lead's head, aboard your own ship: a camera pulled in nearer leaves them out
const WALL_CLEAR = 1.1; // metres the walk's camera keeps off a wall it is pulled in to (the slab and the kit's units on it)
const PITCH = 0.18; // the look's rest, a little down
const BOARD = 13; // metres from the pad's middle: by the ship (where you step out, and a little more)
const STEP_OUT = 11; // where you step out, metres from the pad's middle, beside the ship
const SAY = 2.5; // seconds a room's name is said on the way in
const KIT_WAIT = 12; // seconds the lift holds for the kit's models, at most
const HOME = 2.5; // metres the loaders' place is past where you step out, toward the bay's open side
const SLED_R = 0.8; // a loader's reach, for the doors: they open for it and don't shut on it
const PAGE_HOLD = 10; // seconds the dock waits on the page once it has gone into it, before giving the ship back (a page that never came)
const LIE = 0.5; // how far off the lift's middle a ship that slid is left, at most, in its own radius
const DECK = 9; // metres, the lift's deck (insideScene.js's)
const SHUT = Object.freeze({ key: 0.7, roof: 0.35, turn: 0.92 }); // behind a home bay's shut doors: the share of the sun's light gone, what the roof's strips add, and how far round to the roof what is left of the key comes
const ROOF = new THREE.Vector3(0, 50, 0);
const GEAR = 0.4; // the share of its standing height a wreck has lost: its hull on the deck
const SMOKE = 24; // seconds a wreck goes on smoking on its pad, thinning
const RIDE = { least: 0.9, low: 0.45, over: 0.55, up: 1.5, down: 0.9 }; // the lift's camera: metres, and shares of the ship's height on its deck (its radius, for `over`)
const Z = SHIP.radius; // the ship's size on the map: a home bay's shots and its deck lift are measured in it
const HOLD = 0.7; // seconds before a hangar's field that a ship starts to slow, held for an inside not yet ready
const NO_SOLIDS = [];
const UP = new THREE.Vector3(0, 1, 0);

const roomName = (layout, id) => layout?.rooms.get(id)?.name ?? null;
// the place a phase draws: the map (the run in, the launch, the page straight from the run in), the lift's
// shaft (down and up), or the rooms (and the page gone into through the screen)
const placeOf = (phase, from) => (phase === 'lift' || phase === 'rise' ? 'lift' : phase === 'inside' || (phase === 'page' && from === 'inside') ? 'rooms' : 'map');

export function createDock({ scene, map, prepare = () => Promise.resolve(), load = () => import('../shared/crew'), decks = () => import('../aboard/shipDock'), blades = () => import('../../galaxy/shared/blade'), tier = 'high', detail = tier, reduced = false, inside: insideOpts = {}, renderer = null, env: envMaker = renderer ? createIndoorEnv(renderer) : null }) {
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
  let rest = null; // how the landing left it (bayEntry.js's restOf): carried down the lift and onto the pad
  let side = 1; // the side of the bay its cameras stand on (the side the ship came in from)
  let shot = null; // the shot the last view was: where it changes, a cut
  let smoking = null; // a wreck's smoke in the bay: { at, size, heat } once it has hit the deck
  // a station that lands its ships in its own hangar (hangarRun.js): its berth, the map's space carried into
  // the station's (stage), whether the run in or the launch is being drawn there now (staging: the map hidden,
  // the station's rooms shown, the ship and the bay's effects under `flight`), how fast the run in goes while it
  // is held at the door for the inside (pace), and where the ship stopped (stood: the pad's place, the walker's)
  let berth = null;
  let stage = null;
  let staging = false;
  let entering = false;
  let pace = 1;
  let held = 0;
  let stood = null;
  // (a ship in a station’s own hangar is its true size: `hull`, how much bigger than the map draws it, by its
  // length against its own measured box; `reach`, its radius in the map’s units, for the shots and the sparks)
  let hull = 1;
  let reach = Z;
  const flight = new THREE.Group();
  flight.name = 'dock-flight';
  scene.add(flight);
  const fx = createBayFx({ map, reduced }); // (the skid's sparks, the deck lift in the bay, a wreck's smoke and marks)
  let model = null;
  let kind = null;
  let built = null; // { layout, inside, doors, ship: { r, y } }
  let shade = null; // the contact shade's numbers for `built` (occlusion())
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
  // (how far behind: the wheel's, lib/footCamera.js; in to your eyes is `eyes`)
  const rig = { pitch: PITCH, dist: FOOT_CAMERA.home };
  const store = typeof window !== 'undefined' ? window.localStorage : null;
  let eyes = false;
  let round = 0; // (the checks': the walk's camera brought round your lead by this much, to shoot them from the front; orbit())
  let eased = null;
  let room = null;
  let roomAt = -Infinity;
  let figure = null;
  let blade = null; // (a lead's lightsaber, aboard their own ship: galaxy/shared/blade.js's, in their own hand)
  let arming = 0;
  let drawn = false; // (lit, by F: the saber's own `lit` follows the blade as it comes out)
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
  const turned = new THREE.Quaternion();
  const ahead = new THREE.Vector3();
  const eyeAt = new THREE.Vector3();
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
  const makeIndoor = (glow, colours = null) => {
    envOut();
    indoor?.dispose();
    indoor = null;
    try {
      indoor = envMaker?.make(glow, colours) ?? null; // (colours: a home station's own room, homeLights.js's reflectOf)
    } catch {
      indoor = null; // (the space's reflections indoors, as before)
    }
  };

  // (a change of place waits for the blink's black: what is sent meanwhile, the build's word, after it)
  // A station that lands its ships in its own hangar draws the run in once it is staged, and the launch, in
  // its own rooms: landing and stepping out, or boarding and lifting off, is no change of place, and no blink
  const placeNow = (p, from = null) => (stage && ((p === 'runIn' && staging) || (p === 'launch' && from === 'inside')) ? 'rooms' : placeOf(p, pageFrom));
  let fading = false; // (the dock ending behind the black: its blink left to lift, unbuild)
  let cutting = false;
  let after = [];
  const send = (type) => {
    if (cutting) return void (type !== 'tick' && type !== 'arrived' && after.push(type));
    const was = s?.phase;
    const next = dockStep(s, { type, now: clock });
    // (your own ship's rise ends flying, with no launch between: from the turbolift to the map through the black too)
    const up = !next && was === 'rise' && Boolean(built?.own);
    if ((next || up) && s && next?.phase !== was && !reduced && (up || placeNow(next.phase, was) !== placeNow(was))) {
      cutting = true;
      blink.start(() => {
        cutting = false;
        const from = s?.phase;
        s = dockStep(s, { type, now: clock });
        fading = !s; // (the black lifts on the map after the dock has let go: fading())
        if (s?.phase !== from) changed(from);
        fading = false;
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
    if (station.type === 'ship') return buildShipInside(station, mine);
    try {
      const layout = buildLayout(interiorOf({ seed: station.seed, type: station.type, family: station.family, size: sizeOfStation(station.size) }));
      const inside = createInside(layout, { family: station.family, tier, seed: station.seed, ...insideOpts });
      scene.add(inside.root, inside.lift);
      // (its stalls and its exchange, what each sells, and each stall's goods stacked before it: lane 4b)
      const spots = spotsOf(inside.kit.items, { sells: station.sells ?? [], seed: station.seed, family: station.family, layout, solids: inside.solids });
      const crates = cratesOf(spots, inside.solids);
      const look = LOOKS[station.family] ?? LOOKS.own;
      const nav = createNav(layout);
      // (its crowd, its family's own, a share of what each room holds: places/stationCrowd.js; the walker goes round them)
      const standing = [...inside.solids, ...crateSolids(crates)];
      const crowd = crowdInside({ plan: layout.station, family: station.family, tier, solids: standing, spots, shows: (r) => inside.shows(r), way: (from, to) => route(nav, from, to, { solidsOf: (r) => standing.filter((x) => x.room === r) }) });
      if (crowd) scene.add(crowd.root);
      built = { layout, inside, doors: createDoors(layout), look, ship: null, spots, goods: null, goodsRooms: [...new Set(crates.map((c) => c.room))], crates: crateSolids(crates), nav, haul: createHaul(), sleds: null, crowd };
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
      const home = buildHome(station, { tier, detail, inside: insideOpts, renderer, scene });
      if (!home) return send('fail');
      const { layout, inside, dress, lamps } = home;
      scene.add(inside.root, inside.lift, lamps.pool); // (lane F3: the lamps' real lights, in the scene while the map is hidden)
      built = { layout, inside, dress, lamps, doors: createDoors(layout), look: { ...LOOKS.own, glow: station.colour ?? LOOKS.own.glow }, ship: null, spots: home.spots, goods: null, goodsRooms: [], crates: home.solids, nav: createNav(layout), haul: createHaul(), sleds: null, home: station.home };
      makeIndoor(built.look.glow, home.reflect);
      // (a station that took its own bay’s cube: what is lent into it, the ship and who walks, reflects that)
      const wearOwn = () => {
        const cube = mine === wanted && !gone ? dress.cube?.() : null;
        if (!cube || indoor?.texture === cube) return;
        envOut();
        indoor?.dispose();
        indoor = { texture: cube, dispose() {} };
      };
      // (its things stood, however long that took: the lift goes on without them after KIT_WAIT, but a ship is
      // not let into a station’s own hangar before the hangar is there)
      built.made = false;
      Promise.resolve(home.ready).then(
        () => {
          if (mine !== wanted || gone || !built) return;
          built.made = true;
          wearOwn();
        },
        () => null,
      );
      readyBuild(home.ready, mine, () => {
        lamps.adopt([inside.root], holder);
        wearOwn();
      });
    } catch {
      send('fail');
    }
  };
  // your own ship's decks (../aboard/): its plan, the kit stood on it, its lamps; no ship is lent to it (you are in
  // it), no pad: the turbolift's car for the lift, its lobby where you step out and back in
  const buildShipInside = (station, mine) => {
    Promise.resolve(decks())
      .then(({ buildShip }) => {
        if (mine !== wanted || gone) return;
        const ship = buildShip(station, { tier, inside: insideOpts });
        if (!ship) return send('fail');
        const { layout, inside, lamps, holo = null, holoAnchor = null } = ship;
        scene.add(inside.root, inside.lift, lamps.pool);
        built = { layout, inside, lamps, holo, holoAnchor, doors: createDoors(layout), look: { ...LOOKS.own, glow: station.colour ?? LOOKS.own.glow }, ship: null, spots: ship.spots, goods: null, goodsRooms: [], crates: ship.solids, nav: createNav(layout), haul: createHaul(), sleds: null, own: true, boardAt: ship.boardAt, stepOut: ship.stepOut, reflect: null, first: null };
        makeIndoor(built.look.glow);
        if (!map.visible) ride();
        readyBuild(ship.ready, mine, () => {
          lamps.adopt([inside.root, inside.lift], holder);
          // (what the deck reflects is the deck: a cube of the room you stand in, ../aboard/deckProbe.js; the first
          // of the lobby, taken with the shaders behind the turbolift's ride)
          built.reflect = renderer ? ship.reflect({ renderer, scene }) : null;
          built.first = firstCube;
          return arm(); // (their blade and its light before the deck's shaders are made, so lighting it makes none again)
        });
      })
      .catch(() => mine === wanted && send('fail'));
  };
  // a lead who carries a lightsaber (footFigures.js's PARTY: `saber`) has it in hand aboard their own ship: dark
  // and out of sight till F lights it, then swung by F; its light is saberLight.js's, a real one on the deck
  const arm = () => {
    const say = figure?.spec?.saber;
    if (!built?.own || !figure || blade || !say) return null;
    const mine = ++arming;
    const root = built.inside.root;
    return Promise.resolve(blades())
      .then(({ bladeInHand }) => {
        if (mine !== arming || gone || built?.inside.root !== root || !figure || blade) return;
        holder.updateMatrixWorld(true);
        // (the galaxy's own saber as it is there: its look, its light and its levels are saberLight.js's and saber.js's, not the deck's)
        blade = bladeInHand(figure, { color: say.color, hilt: say.hilt }, { parent: root, stance: say.stance ?? 'single', who: figure.spec.id });
        if (!blade) return;
        blade.light(false);
        blade.gun.visible = false;
      })
      .catch(() => null);
  };
  const disarm = () => {
    arming++;
    blade?.dispose();
    blade = null;
    drawn = false;
  };
  // the deck's own reflections worn in the hangar's place (wearEnv, as any indoor's are)
  const wearCube = (texture) => {
    if (!texture || indoor?.texture === texture) return;
    envOut();
    indoor?.dispose();
    indoor = { texture, dispose() {} }; // (the probe's own, freed with it: unbuild)
  };
  // the lobby's cube, whole, before you step out into it: its room shown and its lamps lit for the six faces
  const firstCube = () => {
    if (!built?.reflect) return;
    const { inside, lamps, layout } = built;
    const pad = inside.pieces.pad;
    const me = { x: pad.x, z: pad.z, room: layout.roomAt(pad.x, 0, pad.z) };
    const was = [inside.root.visible, inside.lift.visible];
    inside.root.visible = true;
    inside.lift.visible = false;
    inside.stream(me.room, () => false);
    lamps.update(1, me, () => true);
    let texture = null;
    for (let i = 0; i < 6 && !texture; i++) texture = built.reflect.step({ room: me.room, doors: 0, hide: [holder] });
    // (and once more wearing the first: what the walls give back of each other's light, a second bounce)
    if (texture) {
      wearCube(texture);
      wearEnv([inside.root], texture, worn);
      texture = null;
      for (let i = 0; i < 6 && !texture; i++) texture = built.reflect.step({ room: me.room, doors: -1, hide: [holder] });
    }
    lamps.update(0, null);
    [inside.root.visible, inside.lift.visible] = was;
    wearCube(texture);
  };
  // the turbolift's ride, your own ship's lift and rise: whoever walks stands in its car, facing its doors
  const ride = () => {
    if (!built?.own || (s?.phase !== 'lift' && s?.phase !== 'rise')) return;
    // (the car is the kit's own pieces: not shown till their shaders are made, the black held till then)
    built.inside.lift.visible = warmed;
    built.inside.lift.add(holder);
    holder.position.set(0, 0, 0.35);
    holder.rotation.set(0, Math.PI, 0);
    holder.visible = Boolean(figure?.body?.visible); // (nobody's stand-in rides: the car is empty till they come)
    if (figure?.body) figure.body.position.y = 0;
  };
  const unbuild = () => {
    wanted++;
    step.cancel();
    if (!fading) blink.cancel();
    cutting = false;
    after = [];
    dolly = null;
    through = null;
    disarm();
    built?.dress?.dispose();
    built?.lamps?.dispose();
    built?.reflect?.dispose();
    for (const r of onHide.splice(0)) r();
    built?.goods?.dispose();
    built?.sleds?.dispose();
    built?.crowd?.dispose();
    built?.crowd?.root.removeFromParent();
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
        got.spec = crew.find((c) => !c.src?.built && got) ?? crew[0];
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
    built?.lamps?.adopt([], holder); // (lane F3: your lead throws a shadow)
    figure.body.visible = true;
    stand.visible = false;
    if (built?.own && (s?.phase === 'lift' || s?.phase === 'rise')) holder.visible = true; // (in the turbolift's car, once they have come)
    if (built?.own && warmed) arm(); // (one who came after the deck's shaders: their blade now)
  };
  // the kit (or a home station's things) and the lead, as long as KIT_WAIT at most, then the shaders of the
  // inside, the lift and who walks, behind the lift's frames
  // (lane F3: a home station's lamps are in the frame only while the map is hidden, and a shader is made for the
  // lights its frame has, so its build's shaders wait for the lift to hide the map: made once, with the pool)
  const onHide = [];
  const hidden = () => (map.visible ? new Promise((r) => onHide.push(r)) : Promise.resolve());
  const readyBuild = (kit, mine, made = () => null) => {
    let late = null;
    const who = fetchFigure();
    warmed = false;
    return Promise.race([Promise.all([kit, who]), new Promise((r) => (late = setTimeout(r, KIT_WAIT * 1000)))])
      .then(() => {
        clearTimeout(late);
        if (mine !== wanted || gone) return null;
        const kept = made();
        const ready = () => (mine !== wanted || gone ? null : (built.first?.(), prepare([built.inside.root, built.inside.lift, holder], () => mine === wanted && !gone)));
        // (a station's own hangar is shown before any lift hides the map: its shaders are made now, for the run in to go in on)
        return Promise.resolve(kept).then(() => (built.lamps && !stage ? hidden().then(ready) : ready()));
      })
      .then(() => {
        if (mine !== wanted) return;
        warmed = true;
        ride();
        showFigure();
        send('ready');
      })
      .catch(() => mine === wanted && send('fail'));
  };

  // (where the ship stands inside: the station's pad, or where a ship flown into its own hangar stopped)
  const padNow = () => stood ?? built?.inside.pieces.pad ?? null;
  // how far a ship's middle is over what it stands on, metres (measured as it is flown, for a berth's deck)
  // and how long it is drawn, metres (its own box, as the map draws it: what a true length is set against)
  const sizeOf = (m) => {
    const g = m?.group;
    if (!g) return { ride: 2, long: (Z * 2) / METRE };
    // (square to the axes while it is measured: a box round a hull turned on its heading is longer than the hull)
    turned.copy(g.quaternion);
    g.quaternion.identity();
    g.updateMatrixWorld(true);
    box.setFromObject(g);
    g.quaternion.copy(turned);
    g.updateMatrixWorld(true);
    if (box.isEmpty()) return { ride: 2, long: (Z * 2) / METRE };
    const k = 1 / (METRE * (g.parent?.getWorldScale(v).x || 1));
    const ride = Math.max(0.2, (g.getWorldPosition(v).y - box.min.y) * k);
    box.getSize(v);
    return { ride, long: Math.max(0.5, Math.max(v.x, v.z) * k) };
  };
  // the map's space where the station draws it now (the bay goes round with its station: drift)
  const placeFlight = () => {
    if (!stage) return;
    flight.position.set(...stage.place(drift));
    flight.rotation.set(0, stage.turn, 0);
    flight.scale.setScalar(stage.scale);
    flight.updateMatrixWorld(true);
  };
  // the ship flown in the station's own space: posed in the map's units still (the scene's), under `flight`
  const fly = () => {
    if (!model) return;
    placeFlight();
    flight.add(model.group);
    model.group.scale.setScalar(hull);
    model.group.visible = true;
    model.park?.(false);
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
    // (flown into its own hangar: left exactly where it stopped, as it lay)
    if (stood) parent.attach(g);
    else {
      parent.add(g);
      g.scale.setScalar(1 / METRE);
    }
    g.visible = true;
    model.park?.(true);
    lie();
  };
  // how the landing left it (bayEntry.js's liftRest), on the lift and the pad: set down gently, square on the
  // deck's middle; come in hard, as it stopped in the bay, off the middle the way it slid, turned, listing,
  // its nose down, till the way back up squares it for the launch. (The lift showed every ship square and
  // whole, a crash's too: nothing of the landing came down with it)
  const lieRoom = (r) => Math.max(0, Math.min(LIE * r, STEP_OUT - 1.5 - r));
  const lying = (phase = s?.phase === 'page' ? 'inside' : s?.phase) => liftRest(rest, { phase, k: phase === 'rise' ? (clock - s.since) / liftTime(s.station?.size) : 0, room: lieRoom(built?.ship?.r ?? Z / METRE) });
  // (where on the deck: the pad's middle, or off it by how it lies, across the way it faces)
  const lain = (l, on) => {
    const yaw = padNow()?.yaw ?? 0;
    return { x: on.x + Math.cos(yaw) * l.x, z: on.z - Math.sin(yaw) * l.x, yaw };
  };
  const lie = () => {
    const g = model?.group;
    if (!g || !built?.ship || stood || (g.parent !== built.inside.lift && g.parent !== built.inside.root)) return;
    const l = lying();
    const at = lain(l, g.parent === built.inside.lift ? { x: 0, z: 0 } : (padNow() ?? { x: 0, z: 0 }));
    // (listing, the low side on the deck and not through it; and a wreck's hull down on it, its gear gone from
    // under it, where a ship set down stands on it)
    const down = rest?.kind === 'hot' ? Math.min(1, Math.abs(l.bank) / Math.max(1e-6, Math.abs(rest.bank))) * built.ship.y * GEAR : 0;
    g.position.set(at.x, built.ship.y - down + l.up * built.ship.r * 0.35, at.z);
    g.rotation.set(l.pitch, at.yaw + l.yaw, -l.bank, 'YXZ');
  };
  // what it brought down with it: the skid's marks under it on the lift's deck (fast and hot), and smoke off
  // a wreck's hull (hot), on the lift, and thinning on its pad
  const wreckage = () => {
    const heat = wrecked(rest);
    const g = model?.group;
    const p = s?.phase;
    const lift = p === 'lift' || p === 'rise';
    if (!(heat > 0) || !g || !built?.ship) return void (fx.marks(null, null), fx.wreck(null, null));
    const r = built.ship.r;
    const left = lying('lift');
    fx.marks(lift ? built.inside.lift : null, lift ? { radius: DECK, x: left.x, yaw: left.yaw, r, k: heat, turn: padNow()?.yaw ?? 0 } : null);
    const now = lying();
    // (how much of it still smokes: all of it down the lift, less by the second on its pad, none once the way up has squared it)
    const smokes = heat < 1 ? 0 : p === 'lift' ? 1 : p === 'inside' ? (built.inside.shows('bay') ? 1 - (clock - s.since) / SMOKE : 0) : p === 'rise' ? Math.abs(now.bank) / Math.max(1e-6, Math.abs(left.bank)) - 0.3 : 0;
    fx.wreck(g.parent, smokes > 0 ? { at: [g.position.x, built.ship.y + r * 0.2, g.position.z], size: r * 0.65, heat: smokes } : null);
  };
  const giveBack = () => {
    if (!model) return;
    model.group.visible = true;
    map.add(model.group);
    model.group.scale.setScalar(1);
    model.park?.(false);
  };

  // what a change of phase shows and hides
  const changed = (was = null) => {
    const p = s?.phase ?? null;
    const indoors = p === 'page' && pageFrom === 'inside';
    // (a station's own hangar: the launch is drawn where you boarded, in the station's space, as the run in was)
    if (stage && p === 'launch' && was === 'inside') staging = true;
    if (p !== 'runIn' && p !== 'launch') staging = false;
    const hide = p === 'lift' || p === 'inside' || p === 'rise' || indoors || staging;
    map.visible = !hide;
    fx.into(staging ? flight : null);
    if (built?.lamps) built.lamps.show(hide), p !== 'inside' && built.lamps.update(0, null); // (lane F3: its lights in the frame only while the map is hidden)
    if (hide) for (const r of onHide.splice(0)) r();
    if (!hide) envOut();
    envAt = 0; // (what this phase shows wears the hangar's at once)
    if (built) {
      built.inside.lift.visible = (p === 'lift' || p === 'rise') && (!built.own || warmed);
      built.inside.root.visible = p === 'inside' || indoors || staging;
      ride();
    }
    if (staging && p === 'runIn') fly();
    eased = null;
    if (p === 'inside') stepOut();
    if (p === 'launch' || p === 'vent') {
      if (staging) fly();
      else giveBack();
      stood = null;
      out = null;
      holder.removeFromParent();
      fx.marks(null, null);
      fx.wreck(null, null);
      smoking = null;
    }
    // (back from the station: on the deck's middle, where the lift squared it, not off it where it slid to)
    if (p === 'vent' && was === 'rise' && parked && mouth) {
      const off = seatOff();
      parked = { ...parked, x: parked.x - off[0], z: parked.z - off[2] };
    }
    if (!p) {
      pageFrom = null;
      flown = null;
      out = null;
      scrape = null;
      rest = null;
      shot = null;
      smoking = null;
      fx.clear();
      berth = null;
      stage = null;
      stood = null;
      hull = 1;
      reach = Z;
      entering = false;
      pace = 1;
      way = 'walk';
      if (model && model.group.parent !== map) giveBack();
      holder.removeFromParent();
      unbuild();
      path = null;
    }
  };

  // out beside the ship, facing in
  const stepOut = () => {
    const pad = padNow() ?? { x: 0, z: 0, yaw: 0 };
    const x = pad.x + (pad.side ?? 1) * (pad.step ?? built.stepOut ?? STEP_OUT);
    // (in a home station, facing its bay's door into the station: the way on in the first frame, J8; stepOut.js)
    const face = built.home ? stepOutOf({ pad, doors: built.layout.doors?.values() }).yaw : 0;
    body = createBody({ x, y: 0, z: pad.z, yaw: face, room: built.layout.roomAt(x, 0, pad.z) ?? 'bay' });
    walkSolids = null;
    jumpPress.reset();
    jumpHeld = false;
    yaw = face; // (north, toward the lobby, but where a home station's way on is elsewhere)
    pitch = PITCH;
    room = body.room;
    roomAt = clock;
    spot = null;
    built.inside.root.add(holder);
    holder.position.set(body.x, body.y, body.z);
    fetchFigure();
  };

  const NO_SHIP = Object.freeze({ circle: Object.freeze({ x: 0, z: 0, r: 0, y0: -2, y1: -1 }) }); // (aboard your own ship: none stands on its deck)
  const shipSolid = () => {
    if (built.own) return NO_SHIP;
    // (where it lies on its pad: off the middle, a ship that slid in)
    const at = stood ?? lain(lying('inside'), padNow() ?? { x: 0, z: 0 });
    return { circle: { x: at.x, z: at.z, r: Math.min(built.ship?.r ?? 5, (stood?.step ?? STEP_OUT) - 1.5), y0: 0, y1: 8 } };
  };
  const open = (id) => passable(built.doors, id);
  const ajar = (id) => (built.doors[id]?.open ?? 0) > 0; // (a door seen through: its leaves apart at all)

  // you, put down somewhere else in the station (behind the blink): standing, facing on, the camera with you
  const jumpTo = (at) => {
    if (!built || !body) return;
    // (the floor there: a room of several decks has more than its own, home/resume.js’s galleries)
    const floor = built.layout.floorAt(at.room, at.x, at.z) ?? built.layout.rooms.get(at.room)?.y ?? body.y;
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
    // (and for whoever walks a home station: homeFolk.js’s walkers)
    const folk = [...(built.dress?.folk?.bodies() ?? []), ...(built.crowd?.bodies() ?? [])];
    // (a home station’s scene may hold a door shut until its flag is set: homeDress.js’s flags, e.g. the archive’s vault)
    stepDoors(doors, layout, dt, { near: [{ x: body.x, z: body.z, y: body.y, side: 'rebel' }, ...out.map((sl) => ({ x: sl.x, z: sl.z, y: 0, side: 'rebel' })), ...folk.map((f) => ({ x: f.x, z: f.z, y: 0, side: 'rebel' }))], flags: built.dress?.flags?.() ?? undefined });
    clearDoorway(doors, layout, [{ x: body.x, z: body.z, r: body.r, y: body.y, h: body.h }, ...out.map((sl) => ({ x: sl.x, z: sl.z, r: SLED_R, y: 0, h: 1.4 }))]);
    stepHaul(built.haul, dt, { open });
    const was = { x: body.x, z: body.z };
    if (input.jump && !jumpHeld) jumpPress.press();
    jumpHeld = Boolean(input.jump);
    jumpPress.ground(Boolean(body.ground), dt);
    // (the ship's and the kit's, made once: the ship's size is known once it stands on the pad)
    if (!walkSolids) walkSolids = [shipSolid(), ...built.inside.solids, ...built.crates, ...(built.dress?.folk?.solids() ?? []), ...(built.crowd?.solids() ?? [])]; // (and whoever stands in a home station, or a station's crowd)
    // (a staged station’s own say on its floor: where its walkMask and blocks let you stand, its decks and stairs)
    const events = stepBody(body, { dir: { x: dx, z: dz }, run: running, jump: step.on || dolly ? false : jumpPress.take() }, dt, { layout, open, solids: walkSolids, ground: built.dress?.ground?.() ?? null });
    for (const e of events) if (e.type === 'room') (room = e.to), (roomAt = clock);
    // (a home station's: an exhibit, the screen, or whoever you are at and facing, homeFolk.js's near, kind 'talk': homeCast.js's pickSpot says which)
    spot = built.home ? pickSpot(homeSpotNear(built.spots, { x: body.x, z: body.z, yaw }), built.dress?.folk?.near({ x: body.x, z: body.z, yaw }) ?? null, body) : spotNear(built.spots, { x: body.x, z: body.z, yaw });
    if (spot?.kind === 'use') spot = built.dress.offer(spot); // (a thing to use, homeDo.js: the station's scene says whether it is on offer, and as what)
    built.dress?.update(dt, { x: body.x, y: body.y, z: body.z, yaw, room: room ?? body.room }); // (who walks, for a home station's own scene)
    built.crowd?.update(dt, { x: body.x, z: body.z }); // (a generated station's crowd)
    built.lamps?.update(dt, { x: body.x, z: body.z, room: room ?? body.room }, (r) => built.inside.shows(r), built.dress?.lit?.()); // (lane F3: the pool to the lamps nearest; a lamp that moves on the station’s clock)
    built.inside.doors(doors);
    built.inside.stream(room ?? body.room, ajar);
    // (your own ship's: the room's cube taken again, a face a frame, when you change rooms or a door of yours moves)
    if (built.reflect) {
      const here = layout.rooms.get(room ?? body.room);
      wearCube(built.reflect.step({ room: here?.id, doors: (here?.doors ?? []).reduce((n, id, i) => n + (open(id) ? 1 << i : 0), 0), hide: [holder] }));
    }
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
      // (a lit blade's guard under the clips, as the galaxy's duellists stand)
      if (blade && (drawn || blade.busy)) blade.stand(dt, clock, move);
      // (posed on top once it's placed, as the planet flight's walker poses its own: its feet to the floor)
      holder.updateMatrixWorld(true);
      // (a cape of cloth, footFigures.js's: stepped by `after`, unless a blade's arms are laid on after it; then here,
      // once they are, so the cloth hangs from the pose that is drawn)
      if (figure.cape) figure.cape.late = Boolean(blade);
      figure.after?.(dt, motion, { forward: ahead.set(f[0], 0, f[1]), up: UP });
      if (blade) {
        const eye = eased ? eyeAt.set(...eased.pos) : null;
        if (drawn || blade.busy) blade.pose(dt, clock, { forward: ahead, up: UP, me: null, dir: null, targets: [], eye });
        else blade.out(dt, clock, { forward: ahead, up: UP, eye });
        blade.gun.visible = Boolean(drawn || blade.lit || blade.busy);
        figure.cape?.step(dt, { up: UP, moving: move > 0.05 || Math.abs(input.turn ?? 0) > 0.05 });
      }
      const drop = figure.loco?.drop ?? 0;
      figure.body.position.y = drop > 1e-7 ? -drop / METRE : 0;
    }
  };

  // the camera behind you, pulled in where a wall comes between
  const walkView = (dt) => {
    if (dolly) return dollyView(dt);
    const tall = eyes ? BODY.eyes : BODY.h;
    const head = [body.x, body.y + tall * 0.9, body.z];
    const want = chaseView({ head, n: [0, 1, 0], f: [-Math.sin(yaw + round), 0, -Math.cos(yaw + round)], pitch, first: eyes, metre: 1, dist: rig.dist });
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
      // (short of the wall by what stands out from it, the kit’s units: a camera at the wall’s line is inside them)
      const k = Math.max(0, lo - Math.max(0.08, WALL_CLEAR / (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1)));
      want.pos = [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k];
    }
    const top = built.layout.rooms.get(room);
    if (top) want.pos[1] = Math.min(want.pos[1], top.y + top.h - 0.4);
    eased = easeView(eased, want, dt, EASE, reduced);
    // (aboard your own ship, in passages a camera's length wide: pulled in to within arm's reach of your lead, they
    // are left out of the picture, as through your own eyes, never a cape across the lens)
    holder.visible = !eyes && !(built.own && Math.hypot(eased.pos[0] - a.x, eased.pos[1] - a.y, eased.pos[2] - a.z) < CLOSE);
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

  // the lift's shot: off the ship's quarter, coming round it slowly, near enough that the ship is what it shows
  // (from a corner of the shaft, high, it showed the deck); a ship that came in hard from the side it lists to,
  // where it lies and what it left on the deck in the picture. Which way it goes is in where the camera is as
  // well as in what runs past: going up it is low by the deck and looks up the shaft past the ship, going down
  // it is over the ship and looks down on it
  const liftView = (dt) => {
    const pad = padNow() ?? { x: 0, z: 0 };
    const r = built.ship?.r ?? 5;
    const l = lying('lift');
    const from = (pad.yaw ?? 0) + (wrecked(rest) > 0 ? Math.sign(l.x || l.bank || 1) * (Math.PI / 2 + 0.45) : 0.7);
    const a = from + (reduced ? 0 : (clock - (s?.since ?? clock)) * 0.07);
    const d = Math.min(SHAFT.half - 1.2, r * 1.5 + 3.5);
    const y = built.ship?.y ?? 2;
    const up = liftGoes(s) === 'up';
    const want = { pos: [pad.x + Math.sin(a) * d, up ? Math.max(RIDE.least, y * RIDE.low) : y + r * RIDE.over, pad.z + Math.cos(a) * d], look: [pad.x + l.x * 0.5, y * (up ? RIDE.up : RIDE.down), pad.z], up: [0, 1, 0] };
    eased = easeView(eased, want, dt, EASE, reduced);
    return eased;
  };

  // the turbolift's shot, aboard your own ship: in the car with whoever rides, off their shoulder toward the doors
  // they will go out by, drawing slowly round
  const rideView = (dt) => {
    const a = reduced ? 0 : Math.min(0.5, (clock - (s?.since ?? clock)) * 0.06);
    const want = { pos: [0.85 + a, 1.72, 1.55], look: [-0.15, 1.5, -0.6], up: [0, 1, 0] };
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

  // a home bay's deck lift, seen from the bay (bayFx.js's hoist): the deck under the ship ringed in the station's
  // light while the bay has air, the ship going up on it as the seal ends and coming back down on it as the
  // vent starts (dockStates.js's hoist), so the shaft is somewhere the ship was seen to go. `ship` as it stands
  // on the deck → as it is now, lifted. No deck (a trader's goo), or not a home's: as it stands
  const decked = () => Boolean(mouth && (mouth.deck ?? 0) > 0 && s?.station?.type === 'home');
  // (how far off the deck's middle it lies, map units: the lift's share, liftRest's, across the way in)
  const seatOff = () => {
    const f = mouth.face;
    const l = Math.hypot(f[0], f[2]) || 1;
    const x = liftRest(rest, { phase: 'lift', room: lieRoom(Z / METRE) }).x * METRE;
    return [(f[2] / l) * x, 0, (-f[0] / l) * x];
  };
  // nose out for the launch. Back from the station the lift has turned it; a seal that failed has it nose in
  // still, as it lay, and its deck turns it round as it lets it down (never round in one frame)
  const turnedOut = () => {
    const to = outPose({ t: 0, s: 0, v: 0, way: 'slow' });
    if (!s?.failed || s.phase !== 'vent') return to;
    const k = Math.min(1, Math.max(0, (clock - s.since - VENT.lower[0]) / (VENT.lower[1] - VENT.lower[0])));
    const e = k * k * (3 - 2 * k);
    if (e >= 1) return to;
    const round = Math.atan2(Math.sin(to.heading - parked.heading), Math.cos(to.heading - parked.heading));
    const mix = (a, b) => (a ?? 0) + ((b ?? 0) - (a ?? 0)) * e;
    return { ...to, x: mix(parked.x, to.x), y: mix(parked.y, to.y), z: mix(parked.z, to.z), heading: parked.heading + round * e, pitch: mix(parked.pitch, to.pitch), bank: mix(parked.bank, to.bank) };
  };
  // (how far up the bay's floor its deck has the ship, map units)
  const hoisted = () => (decked() && (s.phase === 'seal' || s.phase === 'vent') ? bayAt(s, clock).hoist * HOIST.up * Z : 0);
  const onHoist = (ship) => {
    const b = decked() && (s.phase === 'seal' || s.phase === 'vent') ? bayAt(s, clock) : null;
    if (!b) {
      fx.hoist(null);
      return ship;
    }
    // (a seal that failed keeps the way it lay; back from the station it is on the deck's middle)
    const off = s.phase === 'seal' || s.failed ? seatOff() : [0, 0, 0];
    fx.hoist({ at: [ship.x - off[0], ship.y - REST, ship.z - off[2]], size: Z, up: b.hoist, lit: b.air, colour: s.station.colour });
    return b.hoist > 0 ? { ...ship, y: ship.y + b.hoist * HOIST.up * Z } : ship;
  };
  // sparks off the deck under a ship that skids in, and off the doors one clips going out (bayFx.js's, carried
  // with the bay): `was` where it was a frame ago, for the way it goes
  const sparks = (ship, was, dt) => {
    if (scrape) return fx.skid({ at: scrape.at, dir: mouth.face, speed: 4 + 6 * scrape.k, size: reach, k: 0.6 + scrape.k, floor: scrape.at[1] - 4 * reach }, dt);
    if (ship?.touch !== 'bay' || !decked()) return;
    const d = was ? [ship.x - was.x, 0, ship.z - was.z] : [-mouth.face[0], 0, -mouth.face[2]];
    const floor = mouth.at[1] - mouth.deck - (mouth.rest ?? REST);
    fx.skid({ at: [ship.x, floor + 0.04 * reach, ship.z], dir: Math.hypot(d[0], d[2]) > 1e-6 ? d : [-mouth.face[0], 0, -mouth.face[2]], speed: ship.speed ?? 0, size: reach, floor }, dt);
  };

  // the launch's shot: off to one side outside the mouth, looking at it, in the map's space (a home station's bay,
  // a whole hangar beside the ship: from its doorstep, the ship coming out past it, dockRun.js's launchShot)
  const launchView = () => {
    const ship = flown ?? outPose(null);
    // (from deep in it: out after the ship, from where the doors were watched opening, dockRun.js's chaseOut)
    if (s?.station?.type === 'home') {
      const v = carriedView({ ...(deepIn() ? chaseOut(outPose(null), ship, mouth, { size: reach, side }) : launchShot(ship, mouth)), map: true });
      return staging ? stage.view(v, drift) : v;
    }
    const f = mouth.face;
    const beside = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [-f[2], 0, f[0]];
    const k = [5, 2.2, 0.8];
    const out = mouth.r * k[0];
    const pos = [0, 1, 2].map((i) => mouth.at[i] + f[i] * out + beside[i] * mouth.r * k[1] + (i === 1 ? mouth.r * k[2] : 0));
    return carriedView({ pos, look: [ship.x, ship.y, ship.z], up: [0, 1, 0], map: true });
  };

  return {
    get phase() {
      return s?.phase ?? null;
    },
    owns: () => s?.phase === 'runIn' || s?.phase === 'seal' || s?.phase === 'vent' || s?.phase === 'launch' || (s?.phase === 'page' && pageFrom === 'runIn'),
    hides: () => s?.phase === 'lift' || s?.phase === 'inside' || s?.phase === 'rise' || (s?.phase === 'page' && pageFrom === 'inside'),
    // (a home bay's landing or launch, filmed: the camera the dock's, off the ship, so nothing aimed from the ship is drawn)
    filmed() {
      return s?.station?.type === 'home' && this.owns();
    },
    start({ station, mouth: m, ship, model: md, kind: k, way: w = 'walk', moves: mv = null }) {
      if (s || !station || !m || !ship) return false;
      // (a station that lands its ships in its own hangar: the run in worked out for its door, in metres)
      berth = berthOf(station);
      hull = 1;
      reach = Z;
      if (berth) {
        // (its true length, where its kind has one, against the box the map draws: the hull grown by that, and its
        // pad the smallest that holds it; a hull no pad holds does not come in: refuses())
        const drawn = sizeOf(md);
        const length = hullOf(k)?.length ?? drawn.long;
        const own = hangarMouth(m, berth, { ride: (drawn.ride * length) / drawn.long, length });
        if (!own) return false;
        hull = length / drawn.long;
        reach = (length / 2) * METRE;
        m = own;
      }
      mouth = m;
      stage = berth ? stageOf(mouth) : null;
      staging = false;
      entering = false;
      pace = 1;
      held = 0;
      stood = null;
      if (berth) station = { ...station, hangar: true };
      moves = typeof mv === 'function' ? mv : null;
      drift.fill(0);
      model = md;
      kind = k;
      clock = 0;
      runT = 0;
      way = w === 'page' && station.type === 'home' ? 'page' : 'walk';
      path = dockPath(ship, mouth, berth ? { size: reach } : undefined);
      rest = null;
      side = sideOf(path, mouth);
      shot = null;
      s = docking(station, clock);
      // (straight to the page: nothing inside to build, the page the way on)
      if (way === 'walk') build(station);
      return true;
    },
    // down to your own ship's decks (station: ../aboard/shipDock.js's aboardOf): no mouth to run in by, the ship
    // left where it flies; through the black to the turbolift, which holds as any lift does while the decks are made
    aboard({ station, model: md, kind: k }) {
      if (s || station?.type !== 'ship') return false;
      mouth = null;
      moves = null;
      drift.fill(0);
      model = md;
      kind = k;
      clock = 0;
      runT = 0;
      way = 'walk';
      path = null;
      rest = null;
      shot = null;
      s = boarding(station, clock);
      build(station);
      if (reduced) changed(null);
      else {
        cutting = true;
        blink.start(() => {
          cutting = false;
          changed(null);
          const then = after;
          after = [];
          for (const x of then) send(x);
        }, CUT);
      }
      return true;
    },
    // F aboard your own ship, a lead with a lightsaber: lights it, and once lit swings it; R puts it out
    strike() {
      if (s?.phase !== 'inside' || !blade) return false;
      if (!drawn) blade.light((drawn = true));
      else blade.swing(clock, { heavy: false });
      return true;
    },
    sheathe() {
      if (s?.phase !== 'inside' || !blade || !drawn) return false;
      blade.light((drawn = false));
      return true;
    },
    armed: () => (blade ? { lit: drawn } : null),
    // (the black still lifting after the dock has let go of the picture: its view is asked for till it has)
    fading: () => !s && blink.on,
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
      // (a station’s own scene that draws by the frame’s camera, its floor’s mirror: once the camera has its place)
      if ((s?.phase === 'inside' || staging) && built?.dress?.view) built.dress.view(camera, { outside: staging, moving: staging, hull: staging ? (model?.group ?? null) : null }); // (hull: what throws the cones it skids into)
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
      rest = null;
      side = 1;
      shot = null;
      parked = { ...ship, speed: 0, touch: null, shake: 0 };
      // (back from a page with a deck to set it on: down on it, a little in from the mouth, nose out)
      // (or, a bay with none, just inside its mouth, where a launch always started: gunPull.js's SINK)
      const inset = (m.deck ?? 0) > 0 ? m.r * 0.6 : SINK;
      parked = { ...parked, x: m.at[0] - m.face[0] * inset, y: m.at[1] - m.face[1] * inset - Math.max(0, m.deck ?? 0), z: m.at[2] - m.face[2] * inset };
      // (a home station's bay: shut, its air let out and its doors opened first)
      // (back from its page, not from the station's lift: on the bay's floor as it is, venting's `from: 0`)
      s = station.type === 'home' ? venting(station, clock) : launching(station, clock);
      changed();
      return true;
    },
    shipStep(dt, input = {}) {
      scrape = null;
      // (worked out where the mouth was, and given where it is now: track's)
      if (s?.phase === 'runIn') {
        clock += dt;
        if (stage && way === 'walk') {
          // (its own hangar: slowed to a stop at the door's field until the inside is ready to be drawn, then on in;
          // and from the field on, drawn in the station's own space, through a blink)
          const can = Boolean(s.ready && built && built.made !== false);
          const wait = !staging && !can && runT >= path.field - HOLD;
          // (held too long, an inside that never came: the ship is given back where it waits, as a lift gives up)
          held = wait ? held + dt : 0;
          if (held > LIFT.hold) {
            send('fail');
            return null;
          }
          pace += ((wait ? 0 : 1) - pace) * Math.min(1, dt * 5);
          runT = staging || can ? runT + dt * pace : Math.min(path.field, runT + dt * pace);
          if (s.field && can && !staging && !entering) {
            entering = true;
            const enter = () => {
              entering = false;
              if (s?.phase !== 'runIn' || !stage) return;
              staging = true;
              changed('runIn');
            };
            if (reduced) enter();
            else blink.start(enter, CUT);
          }
        } else runT += dt;
        track();
        if (staging) placeFlight(), built?.dress?.update(dt);
        const ship = dockShipAt(path, runT);
        if (!s.field && inField(path, runT)) send('field');
        // (straight to the page: the run in goes on into the mouth under the page's colour)
        if (s.field && way === 'page' && s.station.type === 'home') {
          pageFrom = 'runIn';
          send('page');
          return carried(ship);
        }
        sparks(ship, flown, dt);
        // (a wreck smokes from where it first hit the deck)
        if (path.entry === 'hot' && decked() && (ship.touch === 'bay' || smoking)) fx.wreck(null, (smoking = { at: [ship.x, ship.y, ship.z], size: reach * 0.5, heat: 1 }));
        flown = ship;
        if (runT >= path.arrive) {
          parked = { ...ship, speed: 0, touch: null, shake: 0 };
          rest = restOf(path.settle);
          // (its own hangar: where it stopped is where it stands, and you step out on the side with room)
          if (staging) {
            // (and how far out: clear of its beam, a hull’s length being more than its width)
            const at = stopOf(mouth, ship);
            const r = reach / METRE;
            stood = { ...at, r, step: Math.max(STEP_OUT, r * 0.8 + 4), side: at.x > mouth.pad.x + 0.5 ? -1 : 1 };
          }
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
        // (shut on it: where it settled, nose in; let out: turned nose out where the launch starts; and up on
        // the deck lift's plate or back down on it)
        flown = onHoist(s?.phase === 'seal' ? parked : turnedOut());
        if (smoking) fx.wreck(null, s?.phase === 'seal' ? { ...smoking, at: [flown.x, flown.y, flown.z] } : null);
        return carried(flown);
      }
      if (s?.phase === 'launch') {
        clock += dt;
        track();
        if (staging) placeFlight(), built?.dress?.update(dt);
        out = launchStep(out ?? { t: 0, s: 0, v: 0, way: launchWay(input.boost, s.burst) }, dt, launchWay(input.boost, s.burst), mouth.launch);
        flown = outPose(out);
        const gone = launchOut(parked, mouth, out);
        const doors = s.burst ? bayAt(s, clock) : null;
        scrape = doors ? scrapeAt(mouth, gone, doors.shut) : null;
        if (scrape) flown = { ...flown, touch: 'bay', shake: 0.5 * scrape.k };
        sparks(flown, null, dt);
        fx.hoist(null);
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
    frame(dt, input = {}, tactical = null) {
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
      if (model && !built.own && model.group.parent !== holds) lend(holds);
      if (s.phase === 'inside') {
        walkFrame(dt, input);
        built.holo?.update(dt, tactical);
      } else {
        built.inside.liftAt(dt, liftLamps(s, clock), liftGoes(s) === 'down' ? 1 : -1);
        lie(); // (squared on the way back to the bay)
        // (in your own ship's turbolift: whoever rides stands and breathes)
        if (built.own && figure && dt > 0) figure.update(dt, 0, { speed: 0, side: 0, turn: 0, air: 0, hurt: 0, knock: 0.5, down: 0 });
      }
      wreckage();
      model?.update?.(clock);
    },
    view(dt, cam) {
      if (cam?.fov) camLens = { fov: cam.fov, aspect: cam.aspect || camLens.aspect };
      blink.step(dt); // (once a frame, whatever the phase: a change of place may be made here, on its black frame)
      fx.carry(drift);
      fx.step(dt, cam);
      // (which shot this frame's is: where it is another than the last frame's, the view says `cut`, so the lens
      // and anything eased toward it is put there, not swum to)
      const film = (key, v) => {
        const cut = shot !== null && shot !== key;
        shot = key;
        return v ? { ...v, cut } : v;
      };
      // (a home station's run in, filmed: the bay ahead and the ship in it, and on into the mouth under the page)
      if ((s?.phase === 'runIn' || (s?.phase === 'page' && pageFrom === 'runIn')) && s.station?.type === 'home' && path && mouth) {
        const v = approachView(path, mouth, runT);
        // (in the station's own space: the same shots, carried there; the change of space is a cut)
        if (staging) return film(`in-${v.cut ?? 'door'}`, stage.view(v));
        return film(v.cut ?? 'door', carriedView({ ...v, map: true }));
      }
      // (the doors shut on it, drawn back out of the doorway; and opened on it, eased in to the launch's own shot;
      // deep in the bay, over the ship at the doors both times: dockRun.js's doorsShot)
      // (and gone up with the ship as its deck takes it up, back down with it as it comes: hoistShot)
      if (s?.phase === 'seal' && path && mouth) {
        const v = sealShot(path, mouth, (clock - s.since) / SEAL.time);
        return film(v.cut ?? shot ?? 'door', carriedView({ ...hoistShot(v, hoisted()), map: true }));
      }
      if (s?.phase === 'vent' && mouth && parked) return film('out', carriedView({ ...hoistShot(deepIn() ? doorsShot(outPose(null), mouth, { size: Z, side }) : ventShot(outPose(null), mouth, (clock - s.since) / VENT.time), hoisted()), map: true }));
      if (s?.phase === 'page' && pageFrom === 'inside') return through;
      if (s?.phase === 'inside' && body) return film('walk', walkView(dt));
      // (your own ship's: nothing of the car till the black has hidden the map, the flight's own camera till then)
      if ((s?.phase === 'lift' || s?.phase === 'rise') && built?.own) return map.visible ? null : film('lift', rideView(dt));
      if ((s?.phase === 'lift' || s?.phase === 'rise') && built) return film('lift', liftView(dt));
      if (s?.phase === 'launch' && mouth && parked) return film(staging ? 'in-out' : 'out', launchView());
      return null;
    },
    info() {
      if (!s) return null;
      const pad = padNow();
      // (by the ship on its pad; aboard your own, at the turbolift's door)
      const by = built?.boardAt ?? pad;
      const near = s.phase === 'inside' && body && by ? Math.hypot(body.x - by.x, body.z - by.z) < (by.reach ?? Math.max(BOARD, (by.step ?? 0) + 2)) : false;
      return { phase: s.phase, station: s.station, ready: Boolean(s.ready), failed: s.failed, goes: liftGoes(s), lamps: liftLamps(s, clock), bay: bayAt(s, clock), near, spot: s.phase === 'inside' && !near ? spot : null, room, roomName: clock - roomAt < SAY ? roomName(built?.layout, room) : null, eyes, home: s.station?.type === 'home' ? s.station.home : null, way, field: Boolean(s.field), from: pageFrom, stepping: step.on || Boolean(dolly), entry: path?.entry ?? null, burst: Boolean(s.burst), out: out?.way ?? null, shake: this.owns() ? (flown?.shake ?? 0) : 0, skid: this.owns() && flown?.touch === 'bay' && !scrape ? { at: carriedAt([flown.x, flown.y - 0.05, flown.z]), speed: flown.speed ?? 0 } : null, scrape: scrape && mouth ? { ...scrape, at: carriedAt(scrape.at), face: [...mouth.face] } : null };
    },
    // E at a thing to use in a home station (homePlan.js's use spots): the station's own scene answers
    // (homeDress.js's use), null where there is nothing at hand
    use() {
      if (s?.phase !== 'inside' || !built?.home || spot?.kind !== 'use' || !body) return null;
      return { spot, did: built.dress.use(spot, { x: body.x, z: body.z, yaw, room: room ?? body.room }) };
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
      // (the visitor's own speed and way up, as on every ground: lib/footCamera.js)
      const { sense, invert } = lookPrefs(store);
      yaw -= dx * sense;
      pitch = Math.max(FOOT_CAMERA.pitch[0], Math.min(FOOT_CAMERA.pitch[1], pitch + dy * sense * (invert ? -1 : 1)));
    },
    first() {
      eyes = !eyes;
      rig.dist = eyes ? 0 : FOOT_CAMERA.home;
      return eyes;
    },
    // the wheel: a notch out (+) or in (−), all the way in to your eyes
    zoom(notches) {
      zoomCamera(rig, notches);
      eyes = firstPerson(rig);
      return eyes;
    },
    // (the checks': the camera round your lead, radians from behind them; they walk and face as they did)
    orbit(a = 0) {
      round = Number.isFinite(a) ? a : 0;
      eased = null;
      return round;
    },
    light(key, fill, ambient) {
      if (!this.hides() && !staging) {
        envOut();
        // (a home bay shut on a ship deep in it, the camera in with it: the sun is the other side of its doors, and
        // its glare on the deck went on as if they were open. Most of the key goes as they shut, and the roof's
        // strips light the bay a little more; nothing outside the bay is in the picture to be dimmed with it. What
        // is left of the key comes round to the roof, where the strips are: left where the sun is, low through a
        // mouth that faced it, even a third of it glinted off the deck into a camera looking at the doors, a white
        // ball over the ship)
        const shut = decked() && (s.phase === 'seal' || s.phase === 'vent') && deepIn() ? bayAt(s, clock).shut : 0;
        if (shut > 0) {
          key.intensity *= 1 - SHUT.key * shut;
          key.position.lerp(ROOF, SHUT.turn * shut);
          ambient.intensity *= 1 + SHUT.roof * shut;
        }
        return;
      }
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
      // (lane F3: a home station's room's own grade over the hangar's, eased through a door; your lead's shadow)
      built?.lamps?.grade(key, fill, ambient, body && s?.phase === 'inside' ? { x: body.x, y: body.y, z: body.z, room: room ?? body.room } : null, worn);
    },
    // the picture's exposure in the room you are in (a home station's grade, homeLights.js), 1 anywhere else
    exposure() {
      return built?.lamps && (this.hides() || staging) ? built.lamps.exposure() : 1;
    },
    // the contact shade indoors, the same object while the station stands (so post.js is not told it again):
    // the reference's GTAO (radius 0.7 m, thickness 1.4, scale 1.2, distance exponent 1.3, 0.95 of it) on
    // every level, a lighter level's at fewer taps and a smaller share of the frame
    occlusion() {
      if (!this.indoors() || !built) return null;
      // (made again once the station's scene has said what it leaves out: it builds after the dock)
      if (shade?.of !== built || (!shade.opts.hide && built.dress?.noAO?.())) {
        const { samples, scale: share } = levelOf(detail).occlusion;
        shade = { of: built, opts: { radius: 0.7, thickness: 1.4, scale: 1.2, exponent: 1.3, intensity: 0.95, samples, share, hide: built.dress?.noAO?.() ?? null } };
      }
      return shade.opts;
    },
    // whether what is drawn is a station's own space: its rooms, or a landing in its own hangar (hangarRun.js)
    indoors() {
      return Boolean(this.hides() || staging);
    },
    // why a ship of this kind cannot come into this station, or null: a hull no pad of its hangar holds (a Star
    // Destroyer and a door fifty metres across) holds off outside
    refuses(station, k) {
      const b = berthOf(station);
      const length = hullOf(k)?.length;
      return b && length && !padFor(b, length) ? `${station.name ?? 'This station'}’s bay cannot take a hull ${Math.round(length)} m long. Holding off outside.` : null;
    },
    // the share of the map's glare this place is drawn under (a home station's own, home/index.js's `glare`): 1
    // anywhere but in a station that says so (post.js's place())
    glare() {
      return this.indoors() && s?.station ? glareOf(s.station) : 1;
    },
    // who walks, once their figure has come (not the stand-in): for a picture of them (leadShot.js)
    lead: () => (figure && holder.parent ? holder : null),
    // where you are and which way you face, and the rooms (the checks' and the probe's)
    debug: () => (body && built ? { x: body.x, y: body.y, z: body.z, yaw, room, layout: built.layout, pad: padNow(), boardAt: built.boardAt ?? (built.home ? boardSpot(padNow()) : null), spots: built.spots, sleds: sledsOf(built.haul), folk: built.dress?.folk?.debug() ?? null } : null),
    put({ x, z, yaw: to = yaw, room: targetRoom = null } = {}) {
      if (!body || !built || s?.phase !== 'inside') return false;
      let tx = x;
      let tz = z;
      let tyaw = to;
      if (targetRoom && (!Number.isFinite(tx) || !Number.isFinite(tz))) {
        if (targetRoom === 'briefing' && built.holoAnchor) {
          tx = built.holoAnchor.standX;
          tz = built.holoAnchor.standZ;
          tyaw = built.holoAnchor.standYaw;
        } else if (targetRoom === 'lift' && built.inside?.pieces?.pad) {
          tx = built.inside.pieces.pad.x;
          tz = built.inside.pieces.pad.z;
          tyaw = built.inside.pieces.pad.yaw ?? 0;
        } else {
          const r = built.layout.rooms.get(targetRoom);
          if (!r) return false;
          tx = r.x;
          tz = r.z;
        }
      }
      // (the room there on the ground, else one on a deck above it: a home station’s upper rooms)
      const over = () => [...built.layout.rooms.values()].find((r) => built.layout.roomAt(tx, r.y, tz) === r.id)?.id ?? null;
      const into = Number.isFinite(tx) && Number.isFinite(tz) ? (built.layout.roomAt(tx, 0, tz) ?? over()) : null;
      if (!into) return false;
      step.cancel();
      jumpTo({ x: tx, z: tz, room: into, yaw: tyaw });
      roomAt = clock;
      return true;
    },
    haul({ good, n, way, spot } = {}) {
      if (s?.phase !== 'inside' || !built || !spot) return false;
      const pad = padNow() ?? { x: 0, z: 0 };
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
      fx.dispose();
      figure?.dispose?.();
      envMaker?.dispose?.();
      stand.geometry.dispose();
      stand.material.dispose();
    },
  };
}
