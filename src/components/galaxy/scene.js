// A galaxy far, far away, in WebGL: one star system at a time (world.js
// builds it: its planet, its moons, the moment from the films it's
// remembered for), under its own sky (sky.js: the galaxy seen from where the
// system is in it), flown in the ship you fly the universe map in, the same
// way (universe/ship.js, free all the way round, Battlefront's controls,
// universe/controls.js's settings): W and S the throttle, A and D the roll,
// the arrows the nose, Space to boost (out in the open, the sublight drive
// opens up: space.js), F to fire, T and Q to change target, V the cockpit,
// a drag on the map like a stick, G the crew's power and X the big one once
// it's charged (powers.js: Force Focus and a torpedo salvo for Luke, the
// corkscrew and Chewie on the guns for Han, the portal gun and the death ray
// for Rick, the magnet and the crystal for Walt and Jesse). The HUD over it is the universe map's: the
// gun line, the lock and the lead, the threats you can't see, the way to
// wherever you're going (the page's markup, UniverseMap.jsx's classes).
//
// Between systems you jump. Every other system's star is in the sky where
// it really is from here (sky.js, systems.js courseTo), named as the nose
// comes near it: point at one and press J (or the Jump button), or fly out
// of the system with the nose on one, and you're away; or plot a course on
// the galaxy map (the page's) and the ship comes round onto it. It spools
// up and you're in hyperspace: the site's own jump, the same as the universe
// map's (components/Hyperspace.jsx, which the page plays over the scene),
// held in its tunnel while the next system's built behind it; then you drop
// out at its planet, on the side you came in from. The page follows the
// system you're in (/galaxy/hoth), and a link to another sends you jumping
// there.
//
// The Galactic Civil War (gcw.js) is on: at a system it's being fought over,
// its battle's there as you drop in (warfront.js: battles.js lays it out at
// the planet, universe/battle.js fights it), and you're in it, on the
// Rebellion's side; what you do there counts in the war, shared online.
//
// Out there: hunters by who holds the system (galaxy/hunted.js through
// universe/hunters.js), now and then a Star Destroyer dropping out of
// hyperspace to launch its TIEs at you (universe/setpieces.js), traffic
// going about its business, and online (universe/online/), the other pilots
// in the same system, in their own ships: allies, or fair game. Crash into
// the planet too fast and you come back out of hyperspace off it; fly into
// the Death Star and you're aboard (the page goes to it); stray into its
// tractor beam at Alderaan and it pulls you in.
//
// Keep jumping and the Empire counts (interdiction.js): the tenth to
// fifteenth jump of a cycle is cut short, an Interdictor cruiser
// (interdictor.js) dropping in across the bow where you fall out, a long
// way short of the planet, its TIEs launching and its gravity well holding
// the hyperdrive (and the sublight drive) down till you're clear of it: its
// fighters gone, out past the well, or a minute ridden out.
//
// A scene module, a world on the world runtime through ./module.js
// (src/runtime's fromScene): create(canvas, ctx) draws with the runtime's
// renderer (ctx.rt.gfx: the runtime sizes it and sets its sharpness) and
// returns { ready, resize, render, update, setVisible, lowerQuality, fire,
// boost, climb, seat, power, escape, jump, goTo, flyTo, dispose }.
// Props: system (an id), ship (a crew id), loadout (its paint job, from the
// universe map's hangar: outfit.js), controls, net, stick,
// shield, hud, powers (the power bar: PowerBar.jsx), tags, labels (refs, as the universe map's), stars (a ref:
// the other systems' names, by id, moved over their stars), frozen,
// onArrive(id, from) (a jump's come out at a system), onAt(goal id or null),
// onBoard(path) (into the Death Star), onCrash(systemId) → bool (into the
// planet: the page takes you down to its surface, or says no), onEvent(e) (for the comms and the
// page; { type: 'aim', id } as the nose comes onto a star or off it; and
// { type: 'earn', what, n, side: 'galaxy' } for a kill that pays, the war
// front's points and wins as well: universe/economy.js's EARN keys).

import * as THREE from 'three';
import { HULLS, hullOf, mapLength, mapSpeed } from '../../data/hulls';
import { cursorSteer } from '../../lib/flight/cursorAim';
import { fromAngles, rotate as rotVec } from '../../lib/flight/orient';
import { prepareFlightCabin } from '../cockpit/flightCabin';
import { capturePointer } from '../../lib/pointer';
import { createFeel, feelGroups } from '../../lib/three/feel';
import { feelSettings } from '../../lib/feel/settings';
import { createCockpitFeel } from '../../lib/flight/cockpitFeel';
import { bySize, createFelt, createFilm, createKick, criticalVignette, lossHold, lossView, padsInUse } from '../../lib/feel/felt';
import { fightState } from '../../runtime/hud/fightState';
import { THROUGH } from '../../lib/combat/flight/shipDamage';
import { HITSTOP, MAP_FEEL, knockForce } from './mapFeel';
import { local as remembered } from '../../lib/hooks';
import { plan as cockpitPlan } from '../cockpit/timeline';
import { shipLight } from '../cockpit/rigLights';
import { freeKit } from '../cockpit/kit';
import { audioContext } from '../../lib/audio';
import { setJumpShip } from '../../lib/jumpShip';
import { takeEmerge } from '../../lib/emerge';
import { clamp01, disposeTree, precompile, precompilePasses, singlePass } from '../../lib/three/renderer';
import { prepareScene } from '../../lib/three/gpuWork';
import { settle as settleWithin } from '../../lib/settle';
import { device, pixelRatio, quality as qualityNow } from '../../lib/device';
import { universeVideo } from '../../lib/videoLook';
import { dropTransmission } from '../../lib/three/glass';
import { gltfStats } from '../../lib/three/gltfCache';
import { STEPS } from '../../lib/three/pace';
import { FOV, camFollowK } from '../universe/flight';
import { aberrationFor, createPost } from '../universe/post';
import { createHoloDriver } from './holo/drive';
import { GLOW, glowAt } from '../universe/battleFx';
import { bloomGroups } from '../../lib/three/bloom';
import { LOOK } from './look';
import { followRatio } from './drawnAt';
import { houseOn } from '../../lib/three/house';
import { OVERDRIVE, SHIP, autopilot, cruiseOf, forward, noseOf, spawn, step } from '../universe/ship';
// (the universe map's flight, every map's: the chase camera, how fast feels, the model on the pose, the hands on the stick, the tiers, a glance)
import { GLANCE, SCRAPE_SHAKE, capitalFlight, swapFlight, catchUp, chaseViewOf, fightSteps, cockpitViewOf, coreStats, createSeatProbe, createSeatSky, createShipFollow, driveShip, feelSpeed, glanceShip, lensOf, poseShip, pulsedSpace, readSpeed, rushOf, scrapeK, scrapeSound, seatProbeLevel, shakeAtLeast, steerInput, veilShip, boostingAt, dustToward, fadeFlare, fadeKick, flareShown } from '../universe/shared/rig';
import { REAIM_MS, parkBehind, pilotSpace, reached } from '../universe/pilotGoal';
import { createHunters } from '../universe/hunters';
import { createShipHits, solidsWith } from '../universe/shipHits';
import { contact, keptSpeed } from '../../lib/combat/contact';
import { createKeepOut } from '../../lib/combat/keepOut';
import { capitalPose } from '../../lib/combat/pose';
import { shipVelocity } from '../universe/hunterRules';
import { createFleet } from '../universe/glbFleet';
import { createSetPieces } from '../universe/setpieces';
import { createCrash } from '../universe/crash';
import { createDust } from '../universe/belt';
import { LENGTH, SHIP_MODELS, buildShip, BUILT } from '../universe/shipModels';
import { heroFile, loadHeroModel } from '../universe/shared/hull';
import { lockSound, missileLockSound, missileWarnSound, shieldSound, shipEngine } from '../universe/sounds';
import { AIM, aimHand, convergeFrom, nose, sideOf } from '../../lib/combat/flight/targeting';
import { createFriends } from '../../lib/combat/flight/friends';
import { autoFireWants } from '../../lib/combat/flight/autoFire';
import { countermeasureNote, nextMuzzle, nextWingOrder, shipVelocity as flareVelocity, subtargetNote } from '../../lib/combat/flight/tacticalControls';
import { TRACK_AFTER_SHOT, createSight, shotReach } from '../../lib/combat/flight/sight';
import { createMissileLock, homingId, stepLauncher, stepMissileLock, toneStep } from '../../lib/combat/flight/ordnance';
import { HIT_ARC, SHAKEN_FOR, nearestOf, warnStep } from '../../lib/combat/flight/incoming';
import { DEFAULTS as CONTROL_DEFAULTS, STICK, createTargetButton, dragAims, dragSteers, holdTap, keyFlies, padActive, padAxes, padPresses, padSticks, pointBy, pointStep, targetMem, throttleMem, throttleOff } from '../universe/controls';
import { readPad } from '../games/pad';
import { padInUse, setPadInUse } from '../../lib/padInUse';
import { bindingsOf } from '../../lib/input/remap';
import { pressOf } from '../../lib/input/press';
import { createChord } from '../../lib/input/chord';
import { legends } from '../../lib/input/legend';
import { createHoldToggle } from '../../lib/input/toggle';
import { GATE_HOLD, createHoldButton, holdStep } from '../../lib/input/holdButton';
import { capOf } from '../../lib/input/caps';
import { loadHands } from '../../lib/input/store';
import { GALAXY_PRESSES } from './pad';
import { createGalaxyAids } from './aids';
import { SIZE as PILOT_SIZE, createPilots } from '../universe/online/pilots';
import { GUARD } from '../universe/online/protocol';
import { paintById } from '../universe/paint';
import { FASTEST, STOCK_LOADOUT, readLoadout, statsOf } from '../universe/outfit';
import { SHIP_INFO, buildGalaxyShip } from './fleet';
import { createHullShadow } from './hullShadow';
import { traceOf, writeTrace } from './eclipse';
import { TRACED, castersFor, keyFix } from '../../lib/three/light/traced';
import { ARRIVAL, HUNTER_GLB, createModels, finishShip } from './models';
import { hunterModels } from './imperialFleet';
import { plateHull } from '../../lib/three/hullSurface';
import { ASTRA } from '../../lib/three/filmTone';
import { createSky } from './sky';
import { createLiveSky } from './liveSky';
import { SPACE_LIGHTING, computeDiskPlanetShine, resolvePlanetArchetype } from '../../astra/light/lightingStandard';
import { createIblRig } from '../../astra/light/iblRig';
import { wildsSeen } from './skyBeacons';
import { allWilds, wildsNear } from './wilds';
import { createSpeedFeel, feltBy } from '../../lib/flight/speedFeel';
import { createSpeedFx, hazeFrom, rushFrom } from '../../lib/three/speedFx';
import { HOLD_AT, JOIN, T as JUMP_T, clearAfter, jumpHeld } from '../hyperspace3d/timeline';
import { DIVE, LAUNCH_KEY, diveAt, planDive } from './travel';
import { INTERDICTION, createInterdiction, cutAt, dropPoint, holdLifts, inWell, interdictorPlace } from './interdiction';
import { createInterdictor } from './interdictor';
import { createWarFront } from './warfront';
import { createCluster } from './cluster';
import { PICKUPS, createPickups } from './pickups';
import { createPickupFx } from './pickupFx';
import { createRadar } from '../../lib/combat/flight/radar';
import { createFrame, distText, fillFlight } from '../../runtime/hud/flight/frame.js';
import { createFlightHud } from '../../runtime/hud/flight/flightHud.js';
import { createSightLayer } from '../../runtime/hud/flight/sightLayer.js';
import { createSteady } from '../../runtime/hud/steady';
import { CREW_JUMP, createJumpDoor, createJumpRun } from '../universe/shared/jump';
import { alignInput, clearLine, paceOf } from '../../lib/flight/jump';
import { BOLT_COLOURS, armsView, arsenalOf, chargeFor, createArmory, createEngines, createSliver, createGalaxyPowers, createRounds, createShipExhaust, createShots, createStruck, createUniqueArms, difficultyOf, fan, muzzleOf, picksFor, shotLook } from '../universe/shared/flying';
import { shotPunch } from './gunRules';
import { CADENCE, createGuns, pace } from '../../lib/combat/flight/guns';
import { effectsFor } from './warEffects';
import { CABS, hasCab, seatFor } from './cabs';
import { blinkLook, boardNow, seatLook, seatTravel, stepBlink, stepLean, stepSeat } from '../../lib/flight/seatSwap';
import { REST_PITCH, SIT, seatControls, seatToe } from '../../lib/flight/seatControls';
import { warNow } from './warState';
import { createWingmen } from '../universe/wingmen';
import { LASER, createBolts, createFlashes } from './fx';
import { buildSystem } from './world';
import { holeIn, holeOf, outOf } from './holes';
import { createHoleDraw } from './holeDraw';
import { STRAIN, createHoleFlight, strainStart, strainStep } from './holeFlight';
import { fallAt, fallWatch, plungeAt, pullAt, startFall, wellSound } from '../universe/shared/holes';
import { AHEAD, FACTIONS, KINDS, NAMES } from './hunted';
import { createPayLedger, hunterEarn } from '../universe/earnRules';
import { createRoam } from './roam';
import { pick as pickFaction } from '../universe/sides';
import { createSkyStreaks } from './skyStreaks';
import { laneLinks } from './skyTraffic';
import { FAR, PULSE, aligned, atGoal, makeSpace, parkBy, steerToward } from './space';
import { createFinds } from './places';
import { HOME_GATE, gateBehind, gateSolid, gateSpot, intoGate, throughGate } from './homeGate';
import { createHomeGate } from './homeGateDraw';
import { asking } from './asking';
import { jumpTime, routeBetween } from './routes';
import { AIM_HOLD, SYSTEMS, arrival, courseTo, jumpSeconds, kindsIn, lightYears, starAhead, systemById, wantsDeathStar } from './systems';
import { pickSeen } from '../../lib/space/starSky';
import { starfighterAt } from './surface/missions/starfighterMaps';
import { levelOf } from './surface/missions/starfighter';
import { playerKit, tuneFor } from './surface/missions/starfighterKits';
import { listFor, loadNames } from './surface/missions/starfighterPilots';
import { drawSpaceLevel } from './spaceLevel';
import { createAreaLook } from './areaLook';
import { assetUrl } from '../../lib/assetBase';
import { shareSteps } from '../worlds/loadingSteps';
import { startAhead } from '../universe/shared/ahead';
import { arrivalAhead } from './arrivalAhead';

const BOLTS = 40; // (a flak burst is seven bolts, with room for the next)
const ROUNDS = 8; // the heavy rounds in flight at once (the universe map's)
const BOLT_COLOR = BOLT_COLOURS; // (each crew's guns' colour, the universe map's: other pilots' shots wear it too)
const SEAT_KEY = 'tp:universe-seat'; // (the universe map's: one seat, wherever you fly)
const JUMPS_KEY = 'tp:galaxy-jumps'; // (session) the Empire's count of your jumps
const FOUND_KEY = 'tp-galaxy-found'; // the places found out in the open, per system (places.js)
const EYE = { ahead: 0.035, up: 0.045 };
const CAB_HFOV = 88;
const CAB_VFOV = [52, 94];
const SAFE = 3; // seconds back from a crash when other pilots' shots don't count
const SAFE_BATTLE = 4; // and back behind your line in a battle, when the battle's don't either (till you fire)
const NO_SHIPS = []; // (no big ship moving through: solidsWith's base)
const RAM_CLEARED = 2; // seconds after a ram's kill a pack cleared is the ram's (said as one)
const CRASH = { impact: 0.32, back: 2.6, done: 3.2 };
// seconds, at most, to come round; to spool up (to the site's jump's flash,
// components/Hyperspace.jsx, which the page plays over the scene: the
// system changes behind it); to drop out
const JUMP = { align: 4.5, spool: (JUMP_T.jump + 50) / 1000, exit: 1.1 };
// a launch's wait for the page's flash, past its end, before the system goes anyway (the peak's 140 ms, and a slow frame or two)
const COVER_WAIT = 400;
const IDLE = 40000;
const KEYS = { w: 'up', s: 'down', a: 'a', d: 'd', arrowleft: 'left', arrowright: 'right', arrowup: 'pitchUp', arrowdown: 'pitchDown', ' ': 'boost', shift: 'boost', f: 'fire' };
const DRAG = 6;
const NO_TARGETS = Object.freeze([]); // (when there are no hunters to lock on to, the same empty list every time)
const NO_BUFFS = NO_TARGETS; // (and no pickups' effects to show)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const apart = (ax, ay, az, bx, by, bz) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by) + (az - bz) * (az - bz));
// the wall clock, in seconds: every pilot's set pieces keep the same time
const wall = () => Date.now() / 1000;

const GALAXY_KEY_BASE = 2.2;
const RINGED_LOOKS = /geonosis|saturn|bespin|yavin|ring/i;

// Cached procedural orbital PMREM IBL used until the live sky's first capture (./liveSky.js):
// pitch-black vacuum + Milky Way galactic plane + archetype planet-shine hemisphere + optional
// Cassini ring arc + primary/secondary sun specular lobes (replaces flat dark-blue stand-in).
function systemEnvironment(renderer, sys, size = 256, rig = null) {
  const arch = resolvePlanetArchetype(sys);
  const suns = (sys.suns ?? []).slice(0, 2).map((s, i) => {
    const c = new THREE.Color(s.color);
    return { dir: s.dir, color: [c.r, c.g, c.b], intensity: i === 0 ? 6 : 3.2, radiusDeg: i === 0 ? 3.5 : 2.8 };
  });
  const primary = sys.suns?.[0]?.dir ?? [-0.6, 0.4, 0.7];
  const ringed = Boolean(sys.body?.rings || sys.parent || RINGED_LOOKS.test(String(sys.body?.look ?? sys.id ?? '')));
  const spec = {
    mode: 'orbital',
    size,
    archetype: arch.archetype,
    planetDir: [-primary[0] * 0.45, -0.78, -primary[2] * 0.45],
    planetColor: arch.planetShineColor,
    planetIntensity: 0.16 + arch.bondAlbedo * 0.28,
    milkyWayIntensity: 0.08,
    suns,
    includeSuns: true,
    ring: ringed ? { normal: [0.18, 0.94, 0.28], outerCos: 0.08, halfThickness: 0.05, intensity: 0.55 } : null,
  };
  if (rig) return rig.get(spec, { force: true });
  const temp = createIblRig(renderer, { size, maxEntries: 1, minUpdateIntervalMs: 0 });
  const entry = temp.get(spec, { force: true });
  return { texture: entry.texture, dispose: () => temp.dispose() };
}

// Just taken off from a system's planet (the surface page leaves its id in
// the session as it goes): just off the planet on its sunny side, nose
// out, climbing. Once only.
function takeOff(sys) {
  let id = null;
  try {
    id = window.sessionStorage.getItem(LAUNCH_KEY);
    if (id) window.sessionStorage.removeItem(LAUNCH_KEY);
  } catch {
    return null;
  }
  if (id !== sys.id || !sys.body) return null;
  const r = sys.body.r;
  const sun = sys.suns[0].dir;
  const l = Math.hypot(sun[0], sun[2]) || 1;
  const dx = sun[0] / l;
  const dz = sun[2] / l;
  const d = r * 1.18 + 4;
  return { x: dx * d, y: r * 0.12, z: dz * d, heading: Math.atan2(-dx, -dz) };
}

// a place's name shows within this of the nose (radians, 8°: universe/aim.js's NAME_CONE), or nearer than this
// many of its reach (on approach)
const NAME_CONE = 0.14;
const NAME_NEAR = 8;
// how deep the dark between the band's star clouds is (sky.js's setDeep: 0 as baked, 1 the faint glow toward black,
// 2 the whole dimmed too)
// a flown ship this long or longer is a capital ship to the battles' heavy guns (the Star Destroyer, 1,600 m)
const CAPITAL_METRES = 300;

export const GALAXY_DEEP = 1.25;

export async function create(canvas, ctx) {
  const { reduced, rt } = ctx;
  let props = ctx;
  // the feel: the shake (trauma², held still under reduced motion) and the
  // hitstop on a kill and a crash (mapFeel.js)
  const feel = createFeel({ calm: reduced, offset: MAP_FEEL.offset });
  feel.set({ decay: MAP_FEEL.decay, roll: MAP_FEEL.roll });
  const kick = createKick({ calm: reduced }), film = createFilm(), kickWay = new THREE.Vector3(); // (a hit's push of the camera toward it, and the lens's answer: lib/feel)
  const felt = createFelt({ reduced, pads: padsInUse, film, kick: (deg, at) => at === 'hit' && state.hitFromAt === state.clock && (kickWay.set(hitFrom.x, hitFrom.y, hitFrom.z).applyMatrix4(camera.matrixWorldInverse), kick.add(kickWay.x, kickWay.y, deg)) }); // (what a fight feels like, from one table: lib/feel; the shake comes back for state.shake, a pad in use rumbles)
  let disposed = false;
  // the runtime's renderer: shared with whatever world comes next, so what's
  // changed on it here goes back as it was at dispose
  const gfx = rt.gfx;
  const { renderer } = gfx;
  const autoReset = renderer.info.autoReset;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, FAR);
  scene.add(camera);
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cursor = 'crosshair';

  const tier = device().tier;
  const small = tier !== 'high' || Math.min(window.innerWidth, window.innerHeight) < 600;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  // (drawn at the most the runtime's quality gives, 1.5 at most as the
  // galaxy always drew, over a canvas of the screen's own pixels, module.js's
  // `canvas: 'screen'`; the pace's steps come off it, sharper than the
  // canvas folded down and softer brought up by FSR 1, multisampled by how
  // sharp it's drawn: universe/post.js's finish. Asked each frame, so the
  // settings' render resolution is the next frame's)
  const mostRatio = () => rt?.quality?.ratioUnder?.(1.5, { unscaled: true }) ?? pixelRatio(1.5);
  // (with the black holes' trace close in, the map's: holeDraw.js)
  const post = createPost(renderer, scene, camera, { small, bloom: LOOK.bloom, ratio: mostRatio(), upscale: true, top: mostRatio, hole: true });
  // the visitor's video settings as the universe map takes them (lib/videoLook.js's
  // universeVideo): the bloom and its strength, the multisampling, the corner blur, the
  // flight's motion blur (rushOf) and a fixed resolution (lowerQuality), at the start and
  // live (onVideo, below). The galaxy draws no film grain of its own: its look's
  let video = universeVideo(rt?.video, qualityNow().level);
  let floored = false; // (the runtime's floor took the bloom: lowerQuality)
  let paced = 1; // (the sharpness the runtime's pace asks for: lowerQuality; a fixed resolution keeps 1, as on the universe map)
  const applyVideo = () => {
    post.sharpness = video.fixedResolution ? 1 : paced;
    post.glowing(video.bloom && !floored);
    post.bloomAmount(video.bloomAmount);
    post.defocus(video.cornerBlur);
    post.maxSamples(video.samples);
  };
  applyVideo();
  // the map in 3D, drawn in the flight's place while it's open (./holo/drive.js)
  const holo = createHoloDriver({ post, small, reduced, invalidate: () => ctx.invalidate() });
  // (the house look, below, on whatever's warmed: patched before it's compiled)
  let house = null;
  const warm = (root, cam = camera, target = scene) => {
    house?.adopt(root);
    return precompile(renderer, singlePass(root), cam, target, post.on ? post.composer.readBuffer : undefined);
  };

  // light: each sun from its way, pitch-black vacuum ambient floor + subtle starlight fill,
  // and a directional planet-shine hemisphere driven by the analytic disk-integral bounce.
  const keys = [new THREE.DirectionalLight('#ffffff', GALAXY_KEY_BASE), new THREE.DirectionalLight('#ffffff', 0)];
  // (each a sun, said so where it's made: the ride ship's reflection home takes its suns by it, hyperspace3d/rideLook.js's sunsOf)
  for (const k of keys) {
    k.userData.sun = true;
    scene.add(k, k.target);
  }
  const hullShadow = createHullShadow(renderer, keys[0], device().detail);
  const ambient = new THREE.AmbientLight('#c7dcff', GALAXY_KEY_BASE * SPACE_LIGHTING.starlightFillRatio);
  const planetShine = new THREE.HemisphereLight('#f0c896', '#000000', 0);
  // (inside a level's area of its own, the scene under its light: areaLook.js)
  let areaLook = null;
  scene.add(ambient, planetShine);
  // Physical house look (mix: 0): keeps real vacuum contrast, planet-shine, and live PMREM
  // reflections instead of replacing dark hulls with flat lavender shade.
  house = houseOn({ renderer, scene, sun: keys[0], hemi: planetShine, ambient, toneMap: false, look: { fog: false, physical: true, mix: 0 } });
  let houseFrames = 0;

  // (and the nearest uncharted systems' stars: wilds.js; and every other system of the atlas a star where it lies, skyStars.js)
  let everySystem = null;
  const sky = createSky({ small, level: device().detail, renderer, wilds: (s) => wildsSeen(s, wildsNear), atlas: () => (everySystem ??= [...SYSTEMS, ...allWilds()]) });
  // (the dark between the band's star clouds taken toward black, the bright kept: one sky look with the Curve's and
  // the universe map's, the owner, 2026-12-15: "both should be similar, and the same with the Star Wars galaxy";
  // sky.js's setDeep, the galaxy's own content kept)
  sky.setDeep(GALAXY_DEEP);
  scene.add(sky.group);
  // what metal and glass mirror: the scene drawn into a cube at the ship, a face a frame, prefiltered (./liveSky.js;
  // on Low once a system); stepped just after the frame is drawn
  const liveSky = createLiveSky({ renderer, sky: sky.group, root: scene, level: device().detail, coarse });
  const iblRig = createIblRig(renderer, { size: liveSky.size, maxEntries: 3, minUpdateIntervalMs: 0 });
  // the gate home, the way back to the universe: one in every system (homeGate.js; hung as a system is entered, and
  // again in view of where you come out of hyperspace; its shaders are made with the scene's, hidden as it is: `ready`)
  const homeGate = createHomeGate({ small });
  scene.add(homeGate.group, homeGate.light);
  const jumpDoor = createJumpDoor(scene);
  const jumpRun = createJumpRun({ length: LENGTH }); // a hyperspace ship's launch before the page's flash, and its drop out (universe/jumpRun.js)
  const syncJumpPause = () => jumpDoor.setPaused(props.frozen || !state.shown || document.hidden);
  // ships jumping in and out along the lanes, streaks in the sky (skyStreaks.js): none on a low tier, nor with reduced motion
  const skyStreaks = tier === 'low' || reduced ? null : createSkyStreaks({ renderer });
  if (skyStreaks) scene.add(skyStreaks.group);
  // how fast feels, as on the universe map (lib/flight/speedFeel.js, lib/three/speedFx.js)
  const speedFeel = createSpeedFeel();
  const speedFx = createSpeedFx({ small });
  camera.add(speedFx.group);
  const travelVelocity = [0, 0, 0]; // (the ship's way this frame, its slide too: feelSpeed writes it, and the rush pours toward it)
  const dust = createDust({ small });
  scene.add(dust.points);

  // (the Star Destroyer's paint at the flown one's level, by the map's light: lib/three/hullSurface.js)
  const paintHull = (hull) => plateHull(hull, { white: ASTRA.exposure });
  const models = createModels({ prepare: (o) => warm(o), plate: paintHull });
  const bolts = createBolts(scene, { count: small ? 90 : 180 });
  const flashes = createFlashes(scene, { count: small ? 32 : 56 });
  const crashFx = createCrash(scene);
  const pops = createCrash(scene);
  // the system's black hole, if it has one (holes.js): drawn and traced (holeDraw.js), and its hold on you (holeFlight.js)
  const holeDraw = createHoleDraw(scene, { post, small, tier });
  const holeFlight = createHoleFlight({ hum: wellSound });
  const fleet = createFleet({ build: buildGalaxyShip, glb: hunterModels(HUNTER_GLB), finish: finishShip });
  fleet.prepare = (o) => warm(o);
  // (a black hole here takes them as it takes you: the map's wells, holes.js)
  const holeWell = (x, y, z) => (state.hole ? pullAt(x, y, z, state.hole.well) : null);
  const hunters = reduced ? null : createHunters(scene, { small, fleet, factions: FACTIONS, kinds: KINDS, solids: () => state.space?.solids ?? [], hulls: models.hulls, graze: true, zones: true, wells: holeWell });
  let hunts = 0; // packs sent this visit (the first is a small one)
  const roam = createRoam(); // what happens while you roam: the director on the system's side
  const wingmen = hunters ? createWingmen(scene, { fleet, solids: () => state.space?.solids ?? [] }) : null; // (your side's escort: roamRules.js)
  // who holds the system in the galaxy's war, against the side you swore to
  // (warEffects.js): worked out on entering it and once a second after, and
  // handed to the world (its fleets in orbit) and the director (who comes)
  let effectsAt = -1;
  const effectsNow = (force = false) => {
    const second = Math.floor(Date.now() / 1000);
    if (!force && second === effectsAt) return state.effects;
    effectsAt = second;
    const a = props.allegiance ?? null;
    const next = state.sys ? effectsFor(state.sys.id, warNow(Date.now(), a?.war), a, { crew: props.ship ?? null }) : null; // (the crew: its own holder's garrison knows Vader's Star Destroyer)
    if (force || JSON.stringify(next) !== JSON.stringify(state.effects)) {
      state.effects = next;
      state.world?.setEffects?.(next);
    }
    return state.effects;
  };
  const pieces = reduced ? null : createSetPieces(scene, { small, fleet, solids: () => state.space?.solids ?? [], hulls: models.hulls }); // (clear of this system's planet, not the universe map's)
  let capitalWarmFor; // (the system whose side's capital ship was last made ready: pieces.warm)
  // the Empire's count of your jumps, and the Interdictor waiting on the one that's due
  // the places found out in the open (places.js), kept across visits
  const finds = createFinds({ store: { get: () => window.localStorage.getItem(FOUND_KEY), set: (v) => window.localStorage.setItem(FOUND_KEY, v) } });
  const interdiction = createInterdiction({
    store: { get: () => window.sessionStorage.getItem(JUMPS_KEY), set: (v) => (v === null ? window.sessionStorage.removeItem(JUMPS_KEY) : window.sessionStorage.setItem(JUMPS_KEY, v)) },
  });
  const interdictor = reduced ? null : createInterdictor(scene, { models, small });
  // the war's battle in this system, if it's being fought over (and the clipping
  // planes a broken flagship's halves are cut with)
  renderer.localClippingEnabled = true;
  const war = reduced ? null : createWarFront(scene, { models, small, reduced, tier, audible: () => props.live !== false, emit: (e) => emit(e), onSolids: () => respace(), allegiance: () => props.allegiance });

  // your guns (their bolts flown by lib/combat/flight/guns.js), drawn as what
  // each crew's guns fire (the universe map's shotForms.js), as bright as the
  // battle's lasers; a flak shell that runs out of flight bursts there
  const guns = createGuns({ count: BOLTS, point: () => new THREE.Vector3() });
  const shots = createShots(scene, guns, { heat: (c) => c.fromArray(glowAt(c.toArray(), GLOW.laser)), burst: (at) => flashes.at(at, { size: 0.32, color: [3.2, 1.7, 0.55], life: 0.3 }) });
  const showBolts = () => shots.show();
  // and the ordnance line's heavy rounds (the universe map's, rounds.js: in the crew's colour, homing on the lock)
  const rounds = createRounds(scene, ROUNDS);

  const size = { w: 1, h: 1 };
  const state = {
    sys: null, // the system you're in (systems.js's)
    // the hunters you've helped another pilot with (owner:hunter), paid
    // once each: down is only our guess, and a ghost of one can come back
    // and go down again
    helped: createPayLedger(),
    effects: null, // who holds it in the war, against your side (warEffects.js), or null
    world: null, // and what's built of it (world.js's)
    space: null, // space.js's, for flying in it
    kind: null,
    ship: null,
    model: null,
    seat: remembered.get(SEAT_KEY) === 'cockpit' ? 'cockpit' : 'chase',
    view: 'chase',
    cabK: 0, // the swap between the seats: 0 behind the ship, 1 in its seat (lib/flight/seatSwap.js)
    cabWant: 0, // and the end it's on its way to
    cabB: 1, // a cockpit that came in late: its blink, 0 to 1
    boardAt: null, // when the cockpit was asked for and not yet built: waited behind the ship from then
    cabLean: 0, // the chase camera leaning in on the ship meanwhile, and on the way in: 0 to 1
    fovBase: FOV,
    auto: null, // { id, park } while it flies itself to something in the system; to another pilot here (flyTo), also { pilot (their id), name, space, reaimAt } (universe/pilotGoal.js)
    at: null, // the goal it's at
    keys: {},
    stick: null,
    point: null, // { yaw, pitch, held, left }: what a mouse drag has left to turn the nose (universe/controls.js's pointBy)
    drag: null,
    boostBtn: false,
    boostOn: false, // (the boost in force this frame, held or toggled: lib/input/toggle.js)
    climbBtn: 0,
    strafeBtn: 0, // the touch screen's slide rocker: −1 held to slide left, 1 right (there while A and D is Strafe)
    fireBtn: false,
    autoFire: false, // assisted fire on (N, or the touch Auto button): autoFire.js
    boosting: false,
    boosts: 0,
    odSaid: false, // the crew's said their piece about super speed
    streak: 0,
    flown: false,
    shown: true,
    lastInput: performance.now(),
    idleSaid: false,
    side: 1,
    lastShot: 0,
    crash: null,
    shake: 0,
    kick: 0,
    clock: 0,
    shield: 100,
    hitAt: -1e9,
    safeUntil: -1e9,
    respawnSafe: false, // (back behind your line in a battle: safe till you fire, or SAFE_BATTLE's up)
    hurt: 0,
    lowSaid: false,
    heat: 0,
    kills: 0, // this flight's, for the cluster
    navGoal: null, // where the way to go is, for the radar (placeHud's)
    killMark: 0, // the reticle's kill flash, 1 → 0
    jump: null, // { to, from, phase, age, dir, dur }
    aim: null, // { id, angle }: the star the nose is on, if it's on one
    courseSaid: false,
    loadout: readLoadout(ctx.loadout ?? STOCK_LOADOUT), // its paint job, from the hangar
    stats: statsOf(null), // and what it does to how it flies
    tiers: {}, // the crew's tiers, Mk I to V (the page's, from the wallet: ships/tiers.js), as on the universe map
    core: coreStats(null), // and what they do (ships/profiles.js's coreStats; setCores): its engines, its agility, its pulse drive's tier
    catchUp: 1, // the ship's step kept on the wall clock on a slow device (handling.js's catchUp), as the universe map's
    fx: {}, // the skill tree's effects (hangar/skills's; setSkills)
    picks: null, // and the powers picked for each crew
    lock: null,
    lockTarget: null,
    lead: null,
    hot: false,
    cycle: 0,
    hitMark: 0,
    bias: [0, 0, 0],
    pull: 0, // the tractor beam's hold on you
    pullSaid: false,
    shieldSaid: -1e9, // (the clock when the crew last had their say on Scarif's shield)
    held: null, // { at, hangar, since, pack, to, faction } while an Interdictor's gravity well holds you (interdiction.js)
    hole: null, // the system's black hole (holes.js's holeIn), or null
    escFov: 0, // the lens on breaking free of one (escape.js's feel)
    heldSaid: -1e9,
    flare: 1,
    eclipse: 1,
  };
  let engine = null;
  let scraper = null; // the rasp of scraping along something (the universe map's scrapeSound.js), from the first scrape
  let net = null;
  let netOff = null;
  const pilots = createPilots(scene, { colors: BOLT_COLOR, here: () => (state.sys ? `/galaxy/${state.sys.id}` : '/galaxy'), fleet: reduced ? null : fleet, kinds: KINDS });
  // every other small ship, to fly into (shipHits.js; the battle's hulls are solids already)
  const shipHits = createShipHits({ sources: [() => hunters?.bodies, () => wingmen?.bodies, () => pilots.bodies, () => war?.bodies] });
  let rammedDownAt = -Infinity; // (a ram's last kill: the pack cleared by it gets the crew's ram line)
  const pilotRammedAt = new Map(); // (another pilot's id → when you last rammed them: shot down by it, said as a ram)
  let solidsNow = []; // (the frame's, handed to step: the system's and the big ships moving through it, shipHits.js's solidsWith)

  const emit = (e) => props.onEvent?.(e);
  // a kill worth paying for (economy.js's EARN): the page earns it into the
  // wallet. (The war's fighters pay as the war's points: warfront.js.)
  const pay = (what, n = 1) => {
    if (what) emit({ type: 'earn', what, n, side: 'galaxy' });
  };
  const controls = () => props.controls ?? CONTROL_DEFAULTS;
  // how hard the fight is (the flight setting: universe/difficulty.js), now, as on the universe map
  const diff = () => difficultyOf(controls().difficulty);
  if (hunters) hunters.difficulty = diff;
  // the player's targeting (lib/combat/flight/sight.js); foeBuf: every foe, ungated, for its find
  const sight = createSight(state);
  // what a hunter's shot does to you, as on the universe map (its struck.js, lane 2's slice 6): the bucket, the mark on
  // your plating, the shake, the ion hold, who hit you; the laser was a bare hurt here before
  const struck = createStruck({ parent: scene, flashes, reduced, state, reaches: false, hurt: (n, from) => hurt(n, null, false, from), note: (text) => emit({ type: 'note', text }) });
  // the ordnance line's missile lock (lib/combat/flight/ordnance.js): gathered on the guns' lock while the heavy line
  // is in hand, a round homing on a full one only; its tone's beat
  state.missile = createMissileLock();
  const missileTone = { next: 0 };
  const warnMem = { next: 0 }; // (a missile on you: the warning's beat)
  const LOCK_QUIET = { beep: 0, held: false };
  const foeBuf = [];
  const friends = createFriends(); // (the friends a tap may lock: lane 2, slice 3)
  let lockWar = NO_TARGETS; // (this frame's war list: the nose follows the war's ships too)
  // (the frame's fight, as steps, worked out before the sight: the scene steps its targets after it, adventure(), so
  // the lead is taken from where this frame's fight will carry the lock, a hunter's slowed by Force Focus: sight.js's ahead)
  const sightStep = { n: 1, each: 0 };
  const sightIn = { speed: AIM.bolt, life: AIM.life, help: () => powers.aim(controls()), tracks: (t) => Boolean(hunters?.targets.includes(t) || lockWar.includes(t)) || performance.now() - state.lastShot < TRACK_AFTER_SHOT, ahead: (t) => sightStep.n * sightStep.each * (hunters?.targets.includes(t) ? powers.mods.slow : 1), foes: foeBuf, device: () => aimHand({ pad: padInUse(), coarse }) }; // (the help is the aiming hand's: targeting.js's ASSIST_BY)
  const flying = () => Boolean(state.ship);
  // (the ship the crossing home takes with it, through the gate home: hyperspace3d/rideShip.js, lib/jumpShip.js)
  const unsetJumpShip = setJumpShip(() => (state.model && flying() ? { object: state.model.pivot, engines: state.model.engines, kind: state.kind } : null));
  // come in by the map's great portal, the overlay drops out of hyperspace into the system
  // (hyperspace3d/reversion.js): the first ship waits for it to hand over (lib/emerge.js), and comes
  // out under its flash where its ride ship was, the gate behind it, with no drop out of its own
  const comeIn = takeEmerge('gate');
  let comeOut = !comeIn;
  const unhearOut = comeIn?.onOut(() => {
    comeOut = true;
  });
  // the crew's ship powers (powers.js), played out with the scene's own pieces
  // (made before the first frame's shaders are, so its look is made with them)
  const powers = createGalaxyPowers({ parent: scene, reduced, hunters, war, bolts, flashes, crashFx, pops, post, state, emit, controls, strike: (...a) => strike(...a), scored: (...a) => scored(...a), teleport: (pose) => teleport(pose), laser: LASER.rebel });
  const aids = createGalaxyAids({ state, props: () => props, arms: () => arms(), flying, hunters, war, emit, invalidate: () => ctx.invalidate() }); // (a fight's aids from the crew's hold: aids.js)
  // the skill tree's four ship weapons (the universe's uniqueArms.js): fired as the guns are, played out beside the powers
  const unique = createUniqueArms({ parent: scene, reduced, foes: () => sight.foes, bolts, flashes, state, emit, strike: (from, to, shot) => guns.strike(from, to, shot, UNIQUE_HITS) });
  const cluster = createCluster(); // (the pickups' chips over the flight cluster: fillShield)
  // what a kill leaves behind (pickups.js: the rules, pickupFx.js: the drawing); none online, and none survive a jump, a landing or a crash
  const pickups = createPickups();
  // the chips over the cluster: the pickups' effects, and, back behind your
  // line in a battle, how long you're shielded (the list kept and reused)
  const safeChip = { kind: 'safe', name: 'Shielded', left: 0, of: SAFE_BATTLE, points: null };
  const chipList = [];
  const buffsNow = () => {
    const list = pickups.buffs();
    if (!state.respawnSafe || state.clock >= state.safeUntil) return list;
    chipList.length = 0;
    for (const b of list) chipList.push(b);
    safeChip.left = state.safeUntil - state.clock;
    chipList.push(safeChip);
    return chipList;
  };
  const pickupFx = createPickupFx(scene, { prepare: (o) => warm(o), reduced });
  const gun = { gap: 0, punch: 1 }; // (the guns' delay and punch with rapid fire on, as pace writes them)

  // ── The system you're in ──
  const followDrawn = followRatio(post, (r) => (sky.setRatio(r), state.world?.setRatio(r))); // (the ratio the points are sized by: ./drawnAt.js)
  let detail = 1; // how finely the planets are drawn (0…1), as the world was last told
  let capDetail = false; // set when the scene is told to give up quality: the planets at their coarsest
  let env = null;
  let envOf = null; // the system `env` was made for
  let warmed = false;
  // what metal reflects here: made once for a system. The first is made as it's
  // entered, since the shaders made then are made against an environment; a
  // jump's world is made against the last system's (the same shaders), and its
  // own comes with dressSystem
  const reflect = (sys) => {
    if (envOf === sys) return;
    envOf = sys;
    env = systemEnvironment(renderer, sys, liveSky.size, iblRig);
    scene.environment = env.texture;
    liveSky.soon();
  };
  // The system built: its world, its space, its lights, its models asked for.
  // Not its sky's bake and its environment (dressSystem): those are a good few
  // milliseconds of the GPU's each, and a jump makes them a frame later than this
  const enter = (sys) => {
    state.world?.dispose();
    state.world = null;
    state.sys = sys;
    sky.setSystem(sys);
    const world = buildSystem(sys, { models, bolts, flashes, small, ratio: post.ratio });
    world.setDetail(detail);
    scene.add(world.group);
    state.world = world;
    // (the gate home: one of this system's goals, hung in view of where a first visit comes out till you come out somewhere)
    const gate = gateSolid([0, 0, 0]);
    world.solids.push(gate);
    world.goals.push(gate);
    state.gate = gate;
    // (its black hole, if it has one: solid, somewhere to fly to, pulling; the gate's hung clear of its pull)
    state.hole = holeIn(sys);
    if (state.hole) {
      const solid = { ...state.hole.solid, at: [...state.hole.solid.at] };
      world.solids.push(solid);
      world.goals.push(solid);
    }
    holeDraw.set(state.hole);
    holeFlight.set(state.hole);
    state.homeAt = -Infinity;
    hangGate(arrival(sys, null, () => 0.5, camera.aspect));
    skyStreaks?.setSystem(laneLinks(sys.id), Math.max(world.solids.find((o) => o.id === 'planet').r, 20));
    war?.enter(sys, world);
    effectsNow(true);
    wingmen?.clear();
    respace();
    // the suns' light (a third, far out and small, is its sprite in the sky alone)
    world.sunLights.slice(0, keys.length).forEach((s, i) => {
      keys[i].color.copy(s.color);
      keys[i].position.copy(s.dir).multiplyScalar(100);
    });
    keys[1].intensity = world.sunLights[1] ? 1.1 : 0;
    if (!env) reflect(sys);
    hunters?.clear();
    pickups.clear();
    state.auto = null;
    state.at = null;
    state.lock = null;
    state.pull = 0;
    state.pullSaid = false;
    state.held = null;
    interdictor?.hide();
    models.want([...ARRIVAL, ...(wantsDeathStar(sys) ? ['deathstar'] : [])]);
    return warm(world.group);
  };
  // The gate home hung in view of where you come out of hyperspace, `a`
  // (homeGate.js's gateSpot), clear of the system's solids and a battle's
  // hulls, its tunnel open toward you; or, come out of the gate itself (the
  // crossing in from the map, `behind`), straight behind the ship, the mouth
  // it has just burst out of (gateBehind), in view where there's no room
  // there. Moved in place: the space, the autopilot and its name read the same solid
  // coming out by the gate home: it opens and flares once you can see it
  // (homeGateDraw.js's arrive; reduced motion, a flash and no more)
  const gateArrive = () => (reduced ? homeGate.flash() : homeGate.arrive());
  function hangGate(a, behind = false) {
    const gate = state.gate;
    if (!gate || !state.world) return;
    const solids = war?.solids?.length ? [...state.world.solids, ...war.solids] : state.world.solids;
    const at = (behind && gateBehind(a, solids)) || gateSpot(state.sys, solids, { at: [a.x, a.y, a.z], aspect: camera.aspect, fov: FOV });
    gate.at.splice(0, 3, ...at);
    homeGate.place(gate.at, [a.x - at[0], a.y - at[1], a.z - at[2]]);
  }
  // what the ship flies through: the system's solids, and the war's capital ships' hulls while its battle's on
  function respace() {
    if (!state.world) return;
    const extra = war?.solids ?? [];
    state.space = pulsedSpace(makeSpace(extra.length ? [...state.world.solids, ...extra] : state.world.solids), state.core.pulse); // (at its pulse drive's tier, as the map's: ship.js's pulsedSpace)
  }
  // the system's sky drawn into its cube (once, for as long as you're here), and what its metal reflects
  const dressSystem = (sys) => {
    sky.bake();
    reflect(sys);
  };

  // ── The ship ──
  const engines = createEngines({ parent: scene, max: 64, steps: small ? 8 : 18 });
  const exhaust = createShipExhaust({ parent: scene, engines, small });

  const heard = () => {
    if (!state.kind) return;
    audioContext();
    if (!engine) engine = shipEngine(state.kind);
  };

  // The paint job the ship wears (the universe map's hangar, outfit.js,
  // paint.js), on its hull and in its shots
  const coat = () => paintById(state.loadout.paint);
  const dress = () => {
    if (!state.kind) return;
    const paint = coat();
    state.model?.paint?.(paint);
    exhaust.paint(paint.glow ?? null, state.tiers.engines);
    rounds.setColor(arsenalOf(state.kind).heavy);
  };
  // What the ship does, from the skills and its tiers, as on the universe map: the core (its tiers on its own Mk I) and
  // the space it flies at its pulse drive's tier made again with the stats
  const restat = () => {
    state.core = coreStats(state.kind, state.tiers);
    state.stats = statsOf(state.kind, state.fx, state.core);
    respace();
  };
  // The crew's tiers (the page's, from the wallet): only its numbers change
  const tiersKey = (t) => JSON.stringify(t ?? {});
  const setCores = (raw) => {
    const next = raw && typeof raw === 'object' ? raw : {};
    if (tiersKey(next) === tiersKey(state.tiers)) return;
    state.tiers = next;
    restat();
    exhaust.paint(coat().glow ?? null, state.tiers.engines);
  };
  const setLoadout = (raw) => {
    const next = readLoadout(raw ?? STOCK_LOADOUT);
    if (next.paint === state.loadout.paint) return;
    state.loadout = next;
    dress();
    ctx.invalidate();
  };

  // The skill tree's effects and the powers picked for each crew (the page's,
  // hangar/skills's useSkills): the ship's numbers, its guns and its powers
  // made again when either changes (the line picked and
  // the rounds left carry over, and the same crew keeps its charge)
  const skillsKey = (fx, picks) => JSON.stringify([fx ?? {}, picks ?? null]);
  let skillsAt = skillsKey(state.fx, state.picks);
  const crewSkills = (kind) => ({ fx: state.fx, picks: picksFor(kind, state.picks, state.fx.carry) });
  const setSkills = (fx, picks) => {
    if (fx === state.fx && picks === state.picks) return;
    const key = skillsKey(fx, picks);
    state.fx = fx ?? {};
    state.picks = picks ?? null;
    if (key === skillsAt) return;
    skillsAt = key;
    restat();
    armory?.refit(state.fx);
    powers.setCrew(state.kind, crewSkills(state.kind));
  };

  // the ship's own model on its way, till it's mounted (or null: a ship
  // built whole, no ship): the veil stays up till it's in
  // (prepare), so the galaxy's never shown with its stand-in hull
  let shipIn = null;
  // (and, a ship changed in flight, its stand-in never seen: hidden till its own model is on, as the map's is,
  // ../universe/shipSwap.js; only a model that never comes lets it show)
  let veil = null;
  const setShip = (kind) => {
    if (kind === state.kind) return;
    veil?.drop();
    veil = null;
    cancelJump('ship');
    engine?.stop();
    engine = null;
    scraper?.stop();
    scraper = null;
    if (state.model) {
      exhaust.mount(null, null);
      struck.clear(state.model.pivot); // (the marks on it go with it, before its tree is disposed of: their plate and paint are the marks' own)
      scene.remove(state.model.group);
      state.model.dispose();
      disposeTree(state.model.group);
      state.model = null;
    }
    swapFlight(state, kind, speedFeel);
    state.kind = kind;
    shipIn = null;
    powers.setCrew(kind, crewSkills(kind));
    state.kills = 0; // (a new ship, a new flight)
    pickups.clear();
    dropCab();
    cabWanted = null;
    if (kind && state.seat === 'cockpit') buildCab(kind);
    // (else its cockpit's code asked for in an idle moment: the first V then waits on the building alone)
    else if (kind) idle(() => !disposed && state.kind === kind && CABS[kind]?.().catch(() => {}));
    if (!kind) {
      state.ship = null;
      state.auto = null;
      state.crash = null;
      hunters?.clear();
      return;
    }
    state.model = buildShip(kind, {});
    scene.add(state.model.group);
    exhaust.mount(kind, state.model);
    if (state.ship) {
      retarget(700);
      camQOn = false;
      state.bias.fill(0);
      cabPrevSpeed = state.ship.speed || 0;
      cockpitFeel.reset();
    }
    restat();
    dress();
    if (SHIP_MODELS[kind] || kind === 'cruiser') {
      const model = state.model;
      veil = veilShip(model, { later: (fn, ms) => setTimeout(() => !disposed && state.model === model && (fn(), ctx.invalidate()), ms) });
    }
    // (the veil lifted as the model goes on, or as none is coming)
    const lift = (model, why) => {
      if (state.model !== model || !veil) return;
      veil.lift(why);
      veil = null;
      ctx.invalidate();
    };
    if (SHIP_MODELS[kind]) {
      const model = state.model;
      shipIn = loadHeroModel(heroFile(kind, SHIP_MODELS[kind]), { plate: paintHull, white: ASTRA.exposure })
        .then((m) => m && (dropTransmission(m), warm(model.dress ? model.dress(m) : m).then(() => m))) // (the Falcon's glass, without its extra pass; in its paint before its shaders are made)
        .then((m) => {
          if (!m) return;
          if (disposed || state.model !== model || !model.mount(m)) disposeTree(m);
          else exhaust.mounted();
          ctx.invalidate();
        })
        .finally(() => lift(model, 'mounted')); // (or none came: the stand-in is the ship, shown now)
    } else if (kind === 'cruiser') {
      const model = state.model;
      shipIn = import('../rickmorty/cruiser3d')
        .then((m) => m.buildCruiser({ ink: BUILT / 2.7 }))
        .then((c) => {
          if (!c) return;
          if (disposed || state.model !== model || !model.mount(c.group, { update: c.update, dispose: c.dispose, ownGlow: true, tint: c.tint })) {
            c.dispose();
            disposeTree(c.group);
            return;
          }
          exhaust.mounted(c.engines);
          ctx.invalidate();
        })
        .catch(() => {})
        .finally(() => lift(model, 'mounted'));
    }
    state.view = state.seat;
  };

  // ── The cockpit view: the intro's cockpit, from the pilot's seat ──
  const camIn = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
  let cab = null;
  let cabWanted = null;
  let seat = seatLook(0, 0); // what the swap shows this frame (seatSwap.js)
  let seatLight = 1; // the light it lets through, and the last given to the grade
  let seatLit = 1;
  let seatHold = null; // (DEV: the swap's clock held at a reading, for a picture of any moment of it: __galaxyDebug.seatAt)
  const cabFly = {};
  // what the seat's metal and glass reflect: the cabin and this system's own
  // environment, taken again as the light turns (the universe's seatProbe.js;
  // null on low and the node renderer; development: window.__tpNoLive keeps
  // the painted one, for a before and after)
  const cabLive = import.meta.env.DEV && typeof window !== 'undefined' && window.__tpNoLive ? null : seatProbeLevel(tier, renderer);
  const cabSky = createSeatSky();
  const cockpitFeel = createCockpitFeel();
  let cabPrevSpeed = 0;
  function dropCab() {
    post.overlay(null);
    cockpitFeel.reset();
    cabPrevSpeed = state.ship?.speed ?? 0;
    if (!cab) return;
    cab.dispose();
    freeKit();
    cab = null;
  }
  async function buildCab(kind) {
    if (!kind || !CABS[kind] || cabWanted?.kind === kind || cab?.kind === kind) return;
    const request = { kind };
    cabWanted = request;
    const current = () => !disposed && cabWanted === request;
    try {
      const mod = await CABS[kind]();
      if (!current()) return;
      const cabin = await prepareFlightCabin({
        build: mod.build, kind, camera: camIn, warm, current,
        options: { renderer, tier, rich: tier === 'high' && !coarse, reduced, coarse, pilot: tier !== 'low', say: () => {} },
        live: cabLive && { ...cabLive, outside: () => cabSky.set({ env: scene.environment, ship: state.ship }) },
      });
      if (!cabin) return;
      if (!current()) {
        cabin.dispose();
        return;
      }
      dropCab();
      const { built } = cabin;
      const share = built.restShare ?? REST_PITCH;
      cab = { ...cabin, kind, plan: cockpitPlan(kind), look: { yaw: 0, pitch: reduced ? (built.rest?.[1] ?? 0) * share : 0 }, toe: seatToe(built.eye, built.sight), probe: cabin.live ? createSeatProbe(cabin.live, { shadows: renderer.shadowMap }) : null };
      camIn.position.set(...built.eye);
      cabWanted = null;
      // (built after the swap had already put you inside: it blinks in, where it would have popped)
      state.cabB = seatLook(state.cabK, state.cabWant).inside ? 0 : 1;
      ctx.invalidate();
    } catch (err) {
      if (import.meta.env.DEV) console.error('[galaxy] cockpit', err);
      if (cabWanted === request) cabWanted = null;
    }
  }
  const cabReady = () => Boolean(cab && cab.kind === state.kind);
  const setSeat = (seat) => {
    if (seat === state.seat || !hasCab(state.kind)) return; // (a ship with no cockpit, the Star Destroyer: V is not answered: cabs.js)
    state.seat = seat;
    remembered.set(SEAT_KEY, seat);
    state.view = seat;
    if (seat === 'cockpit') buildCab(state.kind);
    else {
      if (cab) {
        cab.look.yaw = 0;
        cab.look.pitch = 0;
      }
      cockpitFeel.reset();
    }
    ctx.invalidate();
  };

  // ── The camera ──
  const shipQ = new THREE.Quaternion();
  const camQ = new THREE.Quaternion();
  const shipEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  let camQOn = false;
  const camF = new THREE.Vector3();
  const camP = new THREE.Vector3();
  const headQ = new THREE.Quaternion();
  const orientOf = (s, q) => q.setFromEuler(shipEuler.set(s.pitch || 0, s.heading, -(s.bank || 0), 'YXZ'));
  // The camera's views are made into these, never new ones (a frame's worth of
  // vectors and quaternions, sixty times a second, is a lot to leave for the
  // collector): the view the ship and the crash give, the blend towards it, and
  // the one it eases from. `view` is whichever of the first two was last drawn
  const viewTo = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const viewBlend = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const viewSeat = { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 };
  const blendTo = { k: 1, dur: 1, from: { target: new THREE.Vector3(), quat: new THREE.Quaternion(), dist: 1 } };
  const lookM = new THREE.Matrix4();
  const ORIGIN = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let view = null; // { target, quat, dist }, eased between

  // behind the ship, and from its seat: the universe map's (flightRig.js), written into viewTo
  // V leans in from the first frame. Only the eased speed changes the distance in flight.
  const hullSize = () => state.model?.size ?? 1;
  const eyeOf = (k) => ({ ahead: EYE.ahead * k, up: EYE.up * k });
  const chaseView = () => chaseViewOf(state.ship, camQ, { bias: state.bias, pace: speedFeel.look.pace, boost: speedFeel.look.boost, lean: state.cabLean, size: state.model?.size, ...state.model?.chase }, viewTo); // (further off a bigger ship by its size: universe/scale.js's SHIP_SIZE)
  const cockpitView = () => cockpitViewOf(state.ship, camQ, eyeOf(hullSize()), viewTo);
  // after a crash: back and up from where it went in
  const crashView = () => {
    const c = state.crash;
    if (c.swallow) return fallView(c);
    if (c.hold) return lossView(c.hold, c.age, c.point); // (shot down: held on the wreck, lib/feel/loss.js)
    camP.copy(c.point).addScaledVector(c.normal, c.radius * 1.4 + 2.6);
    camP.y += 1.2;
    viewTo.quat.setFromRotationMatrix(lookM.lookAt(camP, c.point, UP));
    viewTo.target.copy(c.point);
    viewTo.dist = c.radius * 1.4 + 3;
    return viewTo;
  };
  // into a black hole: from well off and nearly level with its disk, the whole of it in view while the ship goes
  // down it; then in after it, its shadow growing over the screen, and on through (maw.js's fallWatch)
  const fallView = (c) => {
    viewTo.target.set(...c.well.at);
    camP.set(...c.fall.view).multiplyScalar(fallWatch(c.well, c.age)).add(viewTo.target);
    viewTo.quat.setFromRotationMatrix(lookM.lookAt(camP, viewTo.target, UP));
    viewTo.dist = camP.distanceTo(viewTo.target);
    return viewTo;
  };
  // Between the seats the camera is on its way from one to the other
  // (lib/flight/seatSwap.js): both as they are this frame, so a ship at speed
  // takes the camera with it
  const seatView = () => {
    const k = state.cabK;
    if (k <= 0) return chaseView();
    if (k >= 1) return cockpitView();
    const from = chaseView();
    viewSeat.target.copy(from.target);
    viewSeat.quat.copy(from.quat);
    const d = Math.log(from.dist);
    const to = cockpitView();
    const m = state.cabWant ? seatTravel(k, 'cockpit') : 1 - seatTravel(1 - k, 'chase');
    viewSeat.target.lerp(to.target, m);
    viewSeat.quat.slerp(to.quat, m);
    viewSeat.dist = Math.exp(d + (Math.log(to.dist) - d) * m);
    return viewSeat;
  };
  const cabFov = () => {
    const a = size.w / size.h;
    const vf = (2 * Math.atan(Math.tan((CAB_HFOV * Math.PI) / 360) / a) * 180) / Math.PI;
    return clamp(vf, CAB_VFOV[0], CAB_VFOV[1]);
  };
  // the camera's way round eased after the ship's, as the universe map's (flightRig.js: over the arc it turned
  // this frame, so a long frame lags it as a short one), on the ship's clock (a slow device's the wall clock's)
  const followShip = createShipFollow(camQ);
  const follow = (dt) => {
    orientOf(state.ship, shipQ);
    followShip(state.ship, camFollowK(controls().camera, Boolean(state.cabWant)), dt * state.catchUp, !camQOn || reduced);
    camQOn = true;
  };
  const applyView = (v) => {
    camera.quaternion.copy(v.quat);
    camera.position.copy(v.target).addScaledVector(camF.set(0, 0, -1).applyQuaternion(v.quat), -v.dist);
    const near = clamp(v.dist * 0.02, 0.05, 6);
    if (Math.abs(camera.near - near) > 1e-4) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  };
  const retarget = (ms = 700) => {
    if (reduced || !view) return;
    blendTo.from.target.copy(view.target);
    blendTo.from.quat.copy(view.quat);
    blendTo.from.dist = view.dist;
    blendTo.k = 0;
    blendTo.dur = ms / 1000;
  };

  // a point on the canvas: x, y in px, z its depth in front of the camera
  const hudPoint = new THREE.Vector3();
  const hudDepth = new THREE.Vector3();
  const toScreen = (x, y, z, out) => {
    hudPoint.set(x, y, z);
    out.z = -hudDepth.copy(hudPoint).applyMatrix4(camera.matrixWorldInverse).z;
    hudPoint.project(camera);
    out.x = ((hudPoint.x + 1) / 2) * size.w;
    out.y = ((1 - hudPoint.y) / 2) * size.h;
    return out;
  };
  let tanHalf = Math.tan((FOV * Math.PI) / 360);
  const rect = { x: 0, y: 0, w: 1, h: 1 };
  const measure = () => {
    const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 68;
    const box = (rt.host ?? ctx.el).getBoundingClientRect(); // (the box it's in now: a handover moves it)
    const top = Math.max(0, nav - box.top);
    Object.assign(rect, { x: 0, y: top, w: size.w, h: size.h - top });
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
  };

  // ── Names over what's here (the page's buttons, moved as the scene draws) ──
  const labelAt = { x: 0, y: 0, z: 0 };
  const shownLabel = new Map();
  let homeLabelHalf = 0; // (half the gate home's name, measured once it's laid out: its name never changes)
  const placeLabels = () => {
    const els = props.labels?.current;
    const world = state.world;
    if (!els || !world) return;
    // (inside a level's area of its own, the system's places are shut out: no names; nor falling into a
    // black hole, as the universe map's)
    const hidden = Boolean(state.jump && state.jump.phase === 'tunnel') || state.enclosed || Boolean(state.crash?.swallow);
    // (a name only when asked for: the place you're at, the one aimed at, one you're coming up to, or one
    // within NAME_CONE of the nose; the owner, 2026-12-15: "If we want to go there we will see the name or open
    // the map", the universe's own rule, universe/aim.js's nameShows)
    const s = state.ship;
    const [nx, ny, nz] = s ? nose(s) : [0, 0, 0];
    const aimed = state.aim?.id ?? null;
    for (const g of world.goals) {
      const el = els[g.id];
      if (!el) continue;
      const dx = g.at[0] - (s?.x ?? 0);
      const dy = g.at[1] - (s?.y ?? 0);
      const dz = g.at[2] - (s?.z ?? 0);
      const dist = Math.hypot(dx, dy, dz) || 1;
      const asked = state.at === g.id || g.id === aimed || dist < (g.reach ?? g.r ?? 0) * NAME_NEAR || (dx * nx + dy * ny + dz * nz) / dist > Math.cos(NAME_CONE);
      toScreen(g.at[0], g.at[1], g.at[2], labelAt);
      const r = labelAt.z > 0 ? ((g.reach ?? g.r) / (labelAt.z * tanHalf)) * (size.h / 2) : 0;
      const ly = labelAt.y + Math.min(r * 0.55, size.h * 0.3) + 8;
      const off = hidden || !asked || labelAt.z <= 0.5 || labelAt.x < -60 || labelAt.x > size.w + 60 || ly < -40 || ly > size.h + 40 || state.view === 'cockpit';
      const near = state.at === g.id;
      // (the gate home's name kept whole on the screen: it hangs beside the planet as you come out, by the edge of a phone's)
      let lx = labelAt.x;
      if (g.id === HOME_GATE.id) {
        homeLabelHalf ||= el.offsetWidth / 2;
        if (homeLabelHalf) lx = Math.min(Math.max(lx, homeLabelHalf + 4), size.w - homeLabelHalf - 4);
      }
      const tf = off ? '' : `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      const was = shownLabel.get(el);
      const flag = `${off}${near}`;
      if (was && was.tf === tf && was.flag === flag) continue;
      shownLabel.set(el, { tf, flag });
      if (tf) el.style.transform = tf;
      el.toggleAttribute('data-off', off);
      el.toggleAttribute('data-here', near);
    }
  };

  // ── The other systems' names: the one the nose is on (or a jump's coming
  // round to), named and bracketed (the page's buttons) ──
  const starAt = { x: 0, y: 0, z: 0 };
  const starPoint = new THREE.Vector3();
  const shownStar = new Map();
  const placeStars = () => {
    const els = props.stars?.current;
    if (!els) return;
    const on = flying() && !state.crash && !props.frozen && !(state.jump && state.jump.phase !== 'align') && !state.enclosed;
    const target = state.jump?.phase === 'align' ? state.jump.to.id : (state.aim?.id ?? null);
    for (const b of sky.beacons) {
      const el = els[b.id];
      if (!el) continue;
      // (named only when aimed at or a jump is coming round to it: nothing names the stars near the nose
      // unasked; the owner, 2026-12-15)
      let shown = on && b.id === target;
      let tf = '';
      if (shown) {
        starPoint.copy(b.dir).multiplyScalar(1000).add(camera.position);
        toScreen(starPoint.x, starPoint.y, starPoint.z, starAt);
        shown = starAt.z > 0 && starAt.x > -40 && starAt.x < size.w + 40 && starAt.y > rect.y - 20 && starAt.y < size.h + 20;
        if (shown) tf = `translate3d(${starAt.x.toFixed(1)}px, ${starAt.y.toFixed(1)}px, 0)`;
      }
      const lock = shown && b.id === target;
      const flag = `${shown}${lock}`;
      const was = shownStar.get(el);
      if (was && was.tf === tf && was.flag === flag) continue;
      shownStar.set(el, { tf, flag });
      if (tf) el.style.transform = tf;
      el.toggleAttribute('data-on', shown);
      el.toggleAttribute('data-lock', lock);
    }
  };

  // ── Steering ──
  // J, for the key and a controller's ↑: to the star the nose is on; on none, the page opens the map (or the course)
  const jumpKey = () => {
    if (state.aim && !state.jump && startJump(state.aim.id, 'aim')) return;
    if (!state.jump) emit({ type: 'jumpKey' });
  };
  // a controller's press (galaxy/pad.js's GALAXY_PRESSES), as its key: only where the keys fly (no menu or dialog over it)
  let padRead = null; // (the frame's reading: fly() reads it, steering() flies on it)
  let padBefore = null;
  const padOut = [];
  // the target button, a key's (T), a pad's (RB) or the touch Target button's: a tap the next target, held what's on you
  // (lane 2, slice 4: targeting.js's onYou)
  const targetSays = (k) => {
    heard();
    state.cycle = k === 'hold' ? 'threat' : 1;
    ctx.invalidate();
  };
  const targetKey = createTargetButton(targetSays);
  // the gate home, held GATE_HOLD seconds by U or the pad's ↓ (the hands' design); a tap says to hold it
  const homeSays = (says, cap) => {
    if (says === 'hold') {
      if (!goTo(HOME_GATE.id) && !state.jump && !state.crash) emit({ type: 'note', text: HOME_GATE.away });
    } else if (says === 'tap') emit({ type: 'note', text: `Hold ${cap} to fly through the gate home` });
  };
  const homeKey = createHoldButton(GATE_HOLD, (says) => homeSays(says, legends.keyCap('flight', 'home')));
  const homePad = { t: 0, held: false };
  const touchTarget = createTargetButton(targetSays);
  const rbHold = targetMem();
  const padChord = createChord(); // (LB held with B: lib/input/chord.js)
  const boostHold = createHoldToggle(); // (the boost, held or a toggle as the visitor's bindings say: lib/input/toggle.js)
  const padDo = (does) => {
    if (!flying() || props.frozen || document.querySelector('[aria-modal="true"]')) return;
    heard();
    if (does === 'prevTarget' || does === 'nextTarget') {
      state.cycle = does === 'prevTarget' ? -1 : 1;
      ctx.invalidate();
    } else if (does === 'weapon') pickWeapon('next');
    else if (does === 'cell' || does === 'pack') aids.press(does === 'cell' ? 'cells' : 'ammo');
    else if (does === 'power') power('primary');
    else if (does === 'ultimate') power('ultimate'); // (B with LB held: lib/input/chord.js; the galaxy has no planet's power)
    else if (does === 'jump') jumpKey();
    else if (does === 'map') emit({ type: 'map' });
    else if (does === 'seat') setSeat(state.seat === 'cockpit' ? 'chase' : 'cockpit');
    else if (does === 'countermeasure') triggerCountermeasure();
    else if (does === 'subtarget') triggerSubtarget(1);
    else if (does === 'wingOrder') triggerWingOrder();
    else if (does === 'home') {
      // (the pad's ↓ is held for the gate home, read a frame at a time in fly(): holdStep)
    } else if (does === 'act') {
      // E's: through the gate home beside it, or the place's own (land, board)
      if (state.at === HOME_GATE.id) goTo(HOME_GATE.id);
      else if (state.at) emit({ type: 'action', id: state.at });
    }
  };
  const takeover = () => {
    state.lastInput = performance.now();
    if (!state.flown) {
      state.flown = true;
      emit({ type: 'launch' });
    }
    dropAuto();
    if (state.jump?.phase === 'align') cancelJump('pilot');
  };
  // (in a Starfighter Assault you fly your side's kit on its game handling, held to what the galaxy's tune allows: missions/starfighterKits.js)
  // A battle can put the pilot in a fighter while their own ship stays selected.
  const hullFlights = new Map();
  const galaxyHullFlight = (kind) => {
    const cap = capitalFlight(kind);
    if (cap) return cap;
    if (hullFlights.has(kind)) return hullFlights.get(kind);
    const h = kind ? hullOf(kind) : null;
    const out = h ? Object.freeze({ capital: false, helm: null, length: mapLength(kind), cruise: mapSpeed(h.cruise), boost: mapSpeed(h.boost), accel: mapSpeed(h.accel), brake: mapSpeed(h.brake), turn: h.turn, roll: h.roll, drive: 1 }) : null;
    hullFlights.set(kind, out);
    return out;
  };
  const flightHull = () => (war?.on?.starfighter ? null : galaxyHullFlight(state.kind));
  const flightStats = () => (state.flightTune && war?.on?.starfighter ? { ...state.stats, ...state.flightTune } : state.stats);
  // (the fine aim, universe/controls.js: the arrows eased in, so a tap nudges the nose; and what a mouse drag has left to turn)
  const keyEase = { turn: 0, climb: 0 };
  const pointOut = { turn: 0, climb: 0 };
  // (the throttle set, the flight settings' Set it: universe/controls.js's setThrottle; let go of with the stick)
  const throttleSet = throttleMem();
  let hoverAim = null;
  const combatLive = () => Boolean(hunters?.active || pieces?.destroyerHere || (war?.battle && !war.battle.over) || (state.lockTarget && sideOf(state.lockTarget) !== 'friend') || state.clock - (state.hitFromAt ?? -Infinity) < 8 || performance.now() - (state.lastShot ?? -Infinity) < 4000);
  const combatCanAim = () => flying() && !state.auto && !state.jump && !state.crash && !state.dive && !props.frozen && combatLive();
  const handsOff = () => {
    keyEase.turn = keyEase.climb = 0;
    state.point = null;
    hoverAim = null;
    state.mouseFire = false;
    throttleOff(throttleSet);
  };
  const steering = (dt) => {
    const c = controls();
    // (a controller, as the keys are: controls.js's padAxes, on the frame's reading, fly()'s; only while it's in use)
    const pad = (state.pad = padActive(padRead) ? padAxes(padRead, c) : null);
    if (pad) setPadInUse(true);
    const boost = (state.boostOn = boostHold.step(state.keys.boost || state.boostBtn || pad?.boost, hands.boost.toggle));
    // (the hands on the stick as the universe map has them: controls.js's steerInput; a power's hand on it, the death
    // ray's heavy, the corkscrew's quick; and what's fitted, or a Starfighter Assault kit's handling)
    const input = steerInput({ keys: state.keys, ease: keyEase, point: state.point, pointOut, ship: state.ship, climb: state.climbBtn, strafe: state.strafeBtn, pad, padRaw: padRead, throttle: throttleSet, boost, stick: state.stick, mods: powers.mods, c, dt });
    if (hoverAim?.active && combatCanAim() && !state.point && !state.stick && !pad && !input.turn && !input.climb && !input.roll) {
      input.turn = hoverAim.turn;
      input.climb = hoverAim.climb;
      input.roll = hoverAim.roll;
    }
    input.tune = flightStats();
    input.hull = flightHull();
    return input;
  };

  // ── The guns ──
  // the universe's armoury (weapons.js, through shared/flying.js), as the
  // universe map has it: the blaster, and the secondary and ordnance (stock:
  // the spread and the heavy rack, or the unique the skill tree opened); R
  // (Shift+R back) or 1 2 3 to change, or the touch screen's Weapon button.
  // Each line fires at the ship's pace (its skills, a rapid-fire pickup)
  // times its own.
  let armory = null;
  const arms = () => {
    if (!armory || armory.kind !== state.kind) armory = Object.assign(createArmory(state.kind, state.fx), { kind: state.kind });
    return armory;
  };
  const jitter = () => Math.random() * 2 - 1;
  const shotAt = new THREE.Vector3();
  const fire = () => {
    const s = state.ship;
    const now = performance.now();
    const g = state.stats; // (the guns as the skills have them: how fast, how hard; a rapid-fire pickup quicker still, and harder where the quickest they may fire holds it back)
    pace(CADENCE[state.kind] ?? 0.18, g.cadence * pickups.mods().delay, FASTEST, gun);
    gun.gap *= struck.worn().cadence; // (hurt guns fire slower: shipDamage.js)
    if (!s || props.frozen || state.crash || state.jump) return;
    const arm = arms();
    if (!arm.ready(now, gun.gap)) {
      if (arm.weapon.heavy && arm.ammo < 1 && now - (state.dryAt ?? 0) > 700) {
        state.dryAt = now;
        emit({ type: 'dry' });
      }
      return;
    }
    arm.fired(now);
    const w = arm.weapon;
    state.lastShot = now;
    state.lastInput = now;
    if (state.respawnSafe) {
      state.respawnSafe = false;
      state.safeUntil = Math.min(state.safeUntil, state.clock);
    }
    const q3 = fromAngles(s.heading, s.pitch || 0, s.bank || 0);
    const ahead = rotVec(q3, [0, 0, -1]);
    const right = rotVec(q3, [1, 0, 0]);
    // from the ship's own guns rotated through its full 3D orientation, then converged onto the reticle line
    const mouth = muzzleOf(state.kind);
    const side = mouth.out ? (state.side = -state.side) * mouth.out : 0;
    shotAt.set(s.x + ahead[0] * mouth.ahead + right[0] * side, s.y + ahead[1] * mouth.ahead + right[1] * side, s.z + ahead[2] * mouth.ahead + right[2] * side);
    const dir = sight.aim(convergeFrom(shotAt, s, AIM.converge, ahead), shotAt, powers.aim(controls()).assist); // (Force Focus's help onto the game's ships only)
    const speed = AIM.bolt * w.speed + Math.max(0, s.speed);
    const punch = shotPunch(w, g, gun);
    let v = [dir[0] * speed, dir[1] * speed, dir[2] * speed];
    if (w.unique) v = unique.fire(arm.id, shotAt, dir, speed, w, punch);
    else if (w.heavy) {
      rounds.launch(shotAt, dir, speed, { life: AIM.life * w.life, punch, damage: w.damage, homing: w.homing, targetId: homingId(state.missile, state.lockTarget && sideOf(state.lockTarget) !== 'friend' ? state.lockTarget.id : null), look: shotLook(state.kind, arm.id) }); // (on a full missile lock only, never on a friend)
      state.kick = Math.max(state.kick, 0.4);
    } else {
      guns.fire(shotAt, fan(dir, w.count, w.cone, jitter), speed, { life: AIM.life * w.life, punch, damage: w.damage, scale: g.bolt * w.scale, look: shotLook(state.kind, arm.id, { paint: coat() }) });
      showBolts(); // (keys and touch fire between frames)
    }
    net?.shot(shotAt, v, w.code);
    emit({ type: 'fire', weapon: arm.id });
    ctx.invalidate();
  };
  // change lines: R (Shift+R back), 1 2 3, or the touch screen's button
  // assisted fire (autoFire.js): on while a shot now would bend all the way onto a locked foe, the sight's `hot`
  const autoWants = () => state.autoFire && autoFireWants({ on: true, locked: Boolean(state.lockTarget), friend: Boolean(state.lockTarget) && sideOf(state.lockTarget) === 'friend', inReach: sight.inReach(), hot: state.hot });
  // N, or the touch Auto button: assisted fire on or off, said in words
  const toggleAutoFire = () => {
    state.autoFire = !state.autoFire;
    emit({ type: 'note', text: state.autoFire ? 'Auto-fire on' : 'Auto-fire off' });
    ctx.invalidate();
  };
  const muzzleAt = { x: 0, y: 0, z: 0 };
  const cmVel = { x: 0, y: 0, z: 0 };
  const triggerCountermeasure = () => {
    if (!hunters || !flying() || state.crash) return;
    const res = hunters.deployCountermeasure(state.ship, flareVelocity(state.ship, cmVel));
    if (res.spoofed.length) state.shakenUntil = state.clock + SHAKEN_FOR;
    emit({ type: 'note', text: countermeasureNote(res, hunters.countermeasures) });
    ctx.invalidate();
  };
  const triggerSubtarget = (dir = 1) => {
    if (!flying()) return;
    const warSubs = (war?.targets ?? []).filter((t) => t.kind === 'turret' || t.sub || t.objective || t.battery);
    const parts = [...(pieces?.destroyerHere ? pieces.targets : []), ...warSubs];
    const picked = sight.cycleSubtarget(parts, dir);
    if (picked && state.shown && !document.hidden) lockSound();
    emit({ type: 'note', text: subtargetNote(picked) });
    ctx.invalidate();
  };
  const triggerWingOrder = () => {
    if (!flying()) return;
    if (!wingmen?.active) {
      emit({ type: 'note', text: 'No wingmen on wing' });
      ctx.invalidate();
      return;
    }
    const next = nextWingOrder(wingmen.tactic?.kind ?? null, state.lockTarget);
    wingmen.order(next.kind, next.targetId);
    emit({ type: 'note', text: next.label });
    ctx.invalidate();
  };
  const pickWeapon = (i) => {
    const arm = arms();
    if (i === 'next' || i === 'back') arm.cycle(i === 'back' ? -1 : 1);
    else if (!arm.select(i)) return;
    emit({ type: 'weapon', id: arm.id, name: arm.name });
    ctx.invalidate();
  };
  const popDir = new THREE.Vector3();
  // where a shot landed on a hunter or a pilot (hit: { at, size, down }): a kill goes up in the one big burst; a hit that doesn't kill is a
  // flash (the burst is shared, so each hit would cut off the one before it)
  const landed = (hit, normal) => {
    if (hit.down) pops.hit({ point: hit.at, normal, radius: hit.size * 1.8 });
    else flashes.at(hit.at, { size: 0.4, life: 0.5 });
  };
  // (your shots on the fight's clock too: the frame's steps, fightSteps)
  const shotStep = { n: 1, each: 0 };
  const moveBolts = (dt) => {
    fightSteps(dt, state.catchUp, shotStep);
    let any = false;
    for (let i = 0; i < shotStep.n; i++) any = guns.step(shotStep.each, BOLT_HITS);
    showBolts();
    return any;
  };
  const flyRounds = (dt) => {
    fightSteps(dt, state.catchUp, shotStep);
    let any = false;
    for (let i = 0; i < shotStep.n; i++) any = rounds.fly(shotStep.each, roundHit, roundGone, sight.find);
    return any;
  };
  // a heavy round's step (rounds.js flies it): what it meets is what a bolt
  // would (strike: the hunters, the war's battle, another pilot), and it
  // goes off there; out of life, it goes off where it is
  const roundBang = (m, at, big) => {
    m.visible = false;
    flashes.at(at, { size: big ? 1.6 : 1, life: 0.6 });
    state.shake = Math.max(state.shake, felt('blastNear', big ? 0.56 : 0.22));
    state.flare = Math.max(state.flare, 1.4);
    emit({ type: 'boom', big });
  };
  const roundHit = (m, from, to) => {
    const r = guns.strike(from, to, m.userData, BOLT_HITS); // (its userData: a heavy shot)
    if (!r) return false;
    roundBang(m, r.at ?? m.position, Boolean(r.down));
    return true;
  };
  const roundGone = (m) => roundBang(m, m.position, false);
  // a pickup where a kill went up (pickups.js says whether), not once the jump's committed or the ship's lost
  const dropFor = (hit) => {
    if (state.crash || state.dive || state.jump) return;
    pickups.drop(hit.at, { ace: FACTIONS[hit.faction]?.ace === hit.kind, capital: Boolean(hit.capital), shield: state.shield });
  };
  // What a hit did (hunters.hit's or damage's, or the war's: `src` says
  // which), played: where it landed, the hit mark, a kill said, counted and
  // paid for; and the big one charged by what the guns did (a power's own
  // hits, `by` it, charge nothing). A hunter downed by a power pays as one
  // the guns downed: it's as much your kill, and the power was earned by the
  // guns' kills in the first place. (The war's fighters pay as the war's
  // points: warfront.js.)
  // (`ram`: a ram's, said as one)
  const scored = (hit, { src, normal = popDir.set(0, 1, 0), by = null, ram = false }) => {
    const ship = src !== 'war' || (!hit.sub && !hit.capital && !hit.shield);
    landed(src === 'war' ? { at: new THREE.Vector3(hit.at.x, hit.at.y, hit.at.z), size: ship ? hit.size : 0.15, down: ship && hit.down } : hit, normal);
    state.hitMark = 1;
    if (!by) powers.gain(chargeFor(hit, { war: src === 'war', ace: FACTIONS[hit.faction]?.ace === hit.kind }), `${src}:${hit.id}`); // (nothing for a shield or a hull)
    if (ship && hit.down) {
      emit({ type: 'kill', kind: hit.kind, ...(by ? { by } : null), ...(ram ? { ram } : null) });
      if (src === 'hunters') pay(hunterEarn(FACTIONS, hit));
      state.heat += 1;
      state.kills += 1;
      state.killMark = 1;
      state.shake = Math.max(state.shake, felt('kill', 0, !by));
      if (!by) feel.hitstop(felt.pause('kill', bySize(hit.size))); // (longer by its size: lib/feel)
      dropFor(hit);
    } else if (src === 'war' && hit.capital && hit.down) dropFor(hit); // (a capital ship's hull never goes down to the guns as it is: if it ever does, it always drops one)
    return hit;
  };
  // A shot (a bolt, a torpedo, the death ray) from `from` to `to` this frame,
  // worth `punch` (`warPunch` on the war's battle): the first thing it hit,
  // and what that did; null for nothing. The hunters, then the war's battle
  // (its fighters, its objectives, its capital ships' hulls), then another
  // pilot or one of the hunters after them (it's theirs, so they're told):
  // a bolt's only (`pilots`), never a power's
  const strike = (from, to, punch, { vel = null, pilots: atPilots = true, warPunch = punch, by = null, damage = undefined } = {}) => {
    const normal = vel ? popDir.set(-vel[0], 3, -vel[2]).normalize() : popDir.set(0, 1, 0);
    const hh = hunters?.hit(from, to, punch);
    if (hh) return scored(hh, { src: 'hunters', normal, by });
    const wh = war?.hit(from, to, warPunch);
    if (wh) return scored(wh, { src: 'war', normal, by });
    if (!atPilots) return null;
    const ph = pilots.hit(from, to, punch);
    return ph ? pilotShot(ph, punch, normal, false, damage) : null;
  };
  // the capital ship's parts, as on the universe map
  const capitalHits = (from, to, shot) => {
    const ch = pieces?.destroyerHere ? pieces.hit(from, to, shot.punch ?? 1) : null;
    if (!ch) return null;
    if (ch.type === 'part' || ch.type === 'bridge') state.hitMark = 1;
    pops.hit({ point: ch.at, normal: popDir.set(-shot.v[0], 3, -shot.v[2]).normalize(), radius: ch.down ? ch.size * 1.8 : ch.type === 'shielded' ? 0.45 : 0.2 });
    return ch;
  };
  // the hit list: the capital ship's parts, then strike's (the hunters, the war, then another pilot)
  const BOLT_HITS = [capitalHits, (from, to, shot) => strike(from, to, shot.punch ?? 1, { vel: shot.v, warPunch: shot.warPunch, damage: shot.damage })];
  // the skill tree's arms: never a pilot
  const UNIQUE_HITS = [capitalHits, (from, to, shot) => strike(from, to, shot.punch ?? 1, { vel: shot.v, warPunch: shot.warPunch, damage: shot.damage, pilots: false })];
  // a hit on another pilot or one of the hunters after them (a shot's, or a
  // ram's: shipsHit), played: they're told
  const pilotShot = (ph, punch, normal, ram = false, damage = undefined) => {
    landed(ph, normal);
    state.hitMark = 1;
    if (ph.hunter) {
      net?.hunterHit(ph.id, ph.hunter, punch);
      powers.gain(ph.down ? 'kill' : 'hit', `pilots:${ph.id}:${ph.hunter}`);
      if (ph.down) {
        state.kills += 1;
        state.killMark = 1;
        emit({ type: 'kill', kind: ph.kind, ...(ram ? { ram } : null) });
        if (state.helped.once(`${ph.id}:${ph.hunter}`)) pay('hunterHelped'); // (one shot off someone else's tail)
        state.shake = Math.max(state.shake, felt('kill', 0));
        feel.hitstop(felt.pause('kill', bySize(ph.size))); // (never a power's: those don't reach the pilots; longer by its size: lib/feel)
      }
    } else net?.hit(ph.id, damage);
    return ph;
  };
  // the ship put somewhere at once (out of a portal): the camera with it, not easing after it
  const teleport = (pose) => {
    exhaust.clear();
    state.ship = { ...state.ship, ...pose, rate: 0, tipRate: 0, rollRate: 0 };
    camQOn = false;
    blendTo.k = 1;
    state.bias.fill(0);
    cabPrevSpeed = state.ship.speed || 0;
    cockpitFeel.reset();
  };
  // G or X: the crew's power, or the big one (powers.js), while you're flying
  // (not once a jump's begun, even while the nose swings round to it: the
  // fight's off then, and a portal would hop the ship out of its line)
  const power = (slot) => {
    heard();
    if (!flying() || props.frozen || state.crash || state.dive || state.jump) return false;
    const r = powers.press(slot);
    if (r.ok) takeover();
    ctx.invalidate();
    return r.ok;
  };

  // ── Shields, crashes, being shot down ──
  const startCrash = (e) => {
    cancelJump('crash');
    powers.cancel();
    unique.clear();
    guns.clear(); // (what's in flight goes with you: it can't score once you're down)
    rounds.clear();
    pickups.clear();
    const s = state.ship;
    const solid = solidsNow.find((o) => o.id === e.id) ?? state.space.solids.find((o) => o.id === e.id);
    const center = new THREE.Vector3(...(solid?.at ?? [s.x, s.y, s.z]));
    const from = new THREE.Vector3(s.x, s.y, s.z);
    const normal = from.clone().sub(center).normalize();
    // into the Death Star: you're aboard
    const board = solid?.board ?? (solid?.hull === undefined && e.id === 'deathstar' ? '/deathstar' : null);
    state.crash = {
      age: 0,
      id: e.id,
      board,
      from,
      normal,
      radius: solid?.r ?? 1,
      point: center.clone().addScaledVector(normal, solid?.r ?? 0),
      fwd: forward(s.heading),
      spin: [3 + Math.random() * 5, 2 + Math.random() * 4],
      impact: false,
      back: false,
      planet: Boolean(solid?.planet),
      kind: solid?.ship ? 'ship' : undefined, // (into a big ship: the crew's crash line)
      speed: e.speed,
    };
    state.auto = null;
    engine?.set({ speed: 0, boost: false, on: false });
    retarget(650);
  };
  // Into a black hole (holes.js): past its point of no return, the fall, as the map's Maw has it (maw.js's
  // startFall, from where the camera is, so its swing round to watch is short); the crew's word as it begins
  // (there's no impact to wait for); then through, and out of the other (throughHole)
  const swallowed = (well) => {
    const s = state.ship;
    startCrash({ id: well.id, speed: s.speed });
    Object.assign(state.crash, { swallow: true, well, fall: startFall([s.x, s.y, s.z], camera.position.toArray(), well) });
    emit({ type: 'crash', id: well.id, swallowed: true });
  };
  const startDestroyed = (by = null, rammed = false) => {
    cancelJump('destroyed');
    powers.cancel();
    unique.clear();
    guns.clear(); // (what's in flight goes with you: it can't score once you're down)
    rounds.clear();
    pickups.clear();
    const s = state.ship;
    const from = new THREE.Vector3(s.x, s.y, s.z);
    state.crash = { age: 0, id: 'shot', shot: true, from, normal: new THREE.Vector3(0, 1, 0), radius: 0.35, point: from.clone(), fwd: forward(s.heading), spin: [6 + Math.random() * 6, 4 + Math.random() * 5], impact: false, back: false };
    state.crash.hold = lossHold(chaseView(), { reduced }); // (the loss: the camera lets go of the seat for the wreck, the clock at half a moment: lib/feel/loss.js)
    const slow = felt.lossSlow();
    feel.slow(slow.scale, slow.ms);
    state.auto = null;
    hunters?.clear();
    engine?.set({ speed: 0, boost: false, on: false });
    if (by) net?.down(by, rammed);
    emit({ type: 'destroyed' });
    retarget(650);
  };
  const sliver = createSliver(); // (one saved sliver a fight: the universe's director.js, in place of the old calm)
  // (the last hit's side: where it came from, kept, and when; frame.js draws the arc for incoming.js's HIT_ARC)
  const hitFrom = { x: 0, y: 0, z: 0 };
  const hitIn = { from: null, age: 0 };
  const hitFromOf = (p) => {
    if (!p) return;
    hitFrom.x = p.x;
    hitFrom.y = p.y;
    hitFrom.z = p.z;
    state.hitFromAt = state.clock;
  };
  const hurt = (damage, by = null, rammed = false, from = null) => {
    if (state.crash || !state.ship || state.jump?.phase === 'tunnel') return;
    if (by && state.clock < state.safeUntil) return;
    // (a ghost, jinking or mid-portal, isn't there for the game's own ships to
    // hit; another pilot's hits still count: the powers are for the game's fights)
    if (!by && powers.mods.ghost) return;
    // where it came from, for the HUD's arc round the reticle (lane 2, slice 7): the point it's said to, else the pilot's
    hitFromOf(from ?? (by ? pilots.at(by) : null));
    // a bubble shield takes the hit first (pickups.js); what it can't is the deflectors'
    damage = pickups.absorb(damage);
    if (damage <= 0) {
      if (!document.hidden) shieldSound();
      return;
    }
    const loss = damage * state.stats.armor * (by ? 1 : state.stats.armorGame); // (less, with plating fitted; and the skill tree's against the game's own)
    const shieldWas = state.shield;
    state.shield = by ? Math.max(0, state.shield - loss) : sliver.take(state.shield, loss); // (another pilot's hit gets no sliver)
    // (and, the shields low, the system that faced it, whoever's shot it was: universe/struck.js, lib/combat/flight/shipDamage.js)
    struck.reach(from ?? (by ? pilots.at(by) : null), shieldWas - state.shield);
    state.hitAt = state.clock;
    state.hurt = 1;
    state.shake = Math.max(state.shake, felt(state.shield < THROUGH ? 'hullStruck' : 'shieldsStruck', 0.43)); // (the shields hold it till THROUGH, the rules' line)
    emit({ type: 'laser' });
    if (state.shield < 35 && !state.lowSaid) {
      state.lowSaid = true;
      emit({ type: 'shields' });
    }
    if (state.shield <= 0) startDestroyed(by, rammed);
  };
  // The big ships' hulls (the galaxy's hulls design): the war's capitals and
  // the set piece's, each as the game's shapes at the pose it's drawn at, and
  // the ship (a ball of its radius) kept out of them after the step: pushed
  // back out the face it crossed, and what the step says of a planet's
  // bump or crash said of this, by the closing speed. The chain of spheres
  // each hull keeps as a solid stays in the step, thinner than the hull, so
  // it's the hull that's met first.
  const keepOuts = new Map();
  const keepOutMeet = (s, normal, opts) => {
    const m = glanceShip(s, normal, opts);
    if (!opts.pressed && m.into < SHIP.crash * 0.35) return { ...m, into: 0, ship: { ...m.ship, speed: s.speed, x: m.ship.x + normal[0] * 0.08, y: m.ship.y + normal[1] * 0.08, z: m.ship.z + normal[2] * 0.08 } };
    return m;
  };
  const hullRadius = () => {
    const len = state.kind && hullOf(state.kind) ? mapLength(state.kind) : 0;
    const beam = state.kind === 'falcon' ? len * 0.41 : state.kind === 'destroyer' ? len * 0.28 : len * 0.21;
    return Math.round(Math.max(SHIP.radius, beam) * 20) / 20;
  };
  const keepOutFor = () => {
    const r = hullRadius();
    let fn = keepOuts.get(r);
    if (!fn) keepOuts.set(r, (fn = createKeepOut({ radius: r, crash: SHIP.crash, mass: SHIP.mass, velocity: shipVelocity, meet: keepOutMeet, quiet: GLANCE.quiet })));
    return fn;
  };
  const bigHulls = () => {
    const out = [];
    const b = war?.battle;
    if (b && !b.over) {
      for (const cap of b.capitals) {
        if (!cap.alive || cap.gone || cap.jumped) continue;
        const hull = models.hulls.get(cap.kind);
        if (hull) out.push({ id: `war-${cap.id}-0`, hull, pose: capitalPose(cap, b.drawn.t, b.drawn.reduced), reach: hull.radius * cap.size });
      }
    }
    const piece = pieces?.shapes;
    if (piece) out.push(piece);
    return out;
  };
  const heldOffHulls = (before, after, events, dt) => {
    if (state.dive || state.crash || powers.mods.ghost) return after;
    return keepOutFor()(before, after, bigHulls(), events, dt);
  };
  // The ship's way this frame swept against every other small ship
  // (shipHits.js; the big ones are solids, in the step): a glance pushes it
  // off with a soft bump, a ram takes the shields (not just back from a
  // crash) and the other ship takes the hit as from a shot (scored, pilotShot).
  // The other ship's knocked off its line where its system can be
  // (body.push: the hunters, the wingmen); another pilot's told (client.js's
  // ram), and takes it off their own shields (onNet's 'rammed')
  const shipsHit = (from, to, dt) => {
    const h = shipHits.sweep(from, to, dt, state.clock);
    if (!h) return;
    const { body, outcome } = h;
    state.ship = { ...state.ship, x: h.touch.x, y: h.touch.y, z: h.touch.z, speed: keptSpeed(state.ship.speed, outcome.keep, SHIP.boost) };
    body.push?.(h.push);
    const bump = { type: 'bump', id: body.kind, hard: outcome.kind !== 'glance', into: h.into };
    if (outcome.kind === 'glance') {
      state.shake = Math.max(state.shake, felt('glance', 0.42));
      emit({ ...bump, force: knockForce(bump, SHIP.crash) });
      return;
    }
    pops.hit({ point: new THREE.Vector3(h.at.x, h.at.y, h.at.z), normal: popDir.set(h.normal.x, h.normal.y, h.normal.z), radius: 0.3 });
    if (state.clock >= state.safeUntil) hurt(outcome.damage);
    if (!state.ship || state.crash) return; // (that was the last of the shields)
    // the crash as a body's (shipHits.js, lib/combat/flight/impact.js): the system it struck takes its share
    // whatever the shields hold, and the ship is spun by a blow off its middle (not with motion reduced)
    if (state.clock >= state.safeUntil) struck.crash(h.at, h.crash.damage);
    if (!reduced) state.ship = { ...state.ship, rate: (state.ship.rate || 0) + h.crash.yaw, rollRate: (state.ship.rollRate || 0) + h.crash.roll };
    if (!reduced) {
      state.shake = Math.max(state.shake, felt('crash', 1));
      state.kick = Math.max(state.kick, 0.6);
    }
    state.flare = Math.max(state.flare, 1.6);
    emit({ ...bump, force: knockForce(bump, SHIP.crash) });
    if (body.key.startsWith('p:')) {
      net?.ram(body.id, h.into);
      pilotRammedAt.set(body.id, state.clock);
      return;
    }
    const r = body.hit(outcome.punch, from, to);
    if (!r) return;
    const normal = popDir.set(h.normal.x, h.normal.y, h.normal.z);
    if (r.down) rammedDownAt = state.clock;
    if (body.key.startsWith('g:')) pilotShot(r, outcome.punch, normal, true);
    else scored(r, { src: body.key.startsWith('f:') ? 'war' : 'hunters', normal, ram: true });
  };
  // another pilot flew into you (client.js believed it: ramCounts): the
  // law's ram as you'd take one flying into them, their ship the size
  // pilots.js draws it, your speed knocked back
  const rammedBy = (e) => {
    if (!state.ship || state.crash || state.jump?.phase === 'tunnel') return;
    const o = contact(e.into, PILOT_SIZE);
    if (o.kind !== 'ram') return;
    state.ship = { ...state.ship, speed: keptSpeed(state.ship.speed, o.keep, SHIP.boost) };
    if (e.at) pops.hit({ point: new THREE.Vector3((e.at.x + state.ship.x) / 2, (e.at.y + state.ship.y) / 2, (e.at.z + state.ship.z) / 2), normal: popDir.set(state.ship.x - e.at.x, state.ship.y - e.at.y, state.ship.z - e.at.z).normalize(), radius: 0.3 });
    hurt(o.damage, e.from, true);
    if (!state.ship || state.crash) return;
    if (!reduced) {
      state.shake = Math.max(state.shake, felt('crash', 1));
      state.kick = Math.max(state.kick, 0.6);
    }
    state.flare = Math.max(state.flare, 1.6);
    const bump = { type: 'bump', id: 'pilot', hard: true, into: e.into };
    emit({ ...bump, force: knockForce(bump, SHIP.crash) });
  };
  const crashing = (dt) => {
    const c = state.crash;
    c.age += dt;
    const m = state.model;
    m.setThrottle(0);
    m.drive?.(dt, {}); // (the engines are out)
    if (c.swallow) return swallowing(c, m, dt);
    if (c.age < CRASH.impact) {
      const k = c.age / CRASH.impact;
      m.group.position.copy(c.from).addScaledVector(c.normal, -k * k * (SHIP.radius + 0.25));
      m.pivot.rotation.x += dt * c.spin[0];
      m.pivot.rotation.z += dt * c.spin[1];
    } else if (!c.impact) {
      c.impact = true;
      m.group.visible = false;
      const body = c.planet ? state.world?.body : null;
      crashFx.hit({ point: c.point, normal: c.normal, body: body?.surface ?? null, radius: c.radius, colour: null });
      state.shake = reduced ? 0 : 1;
      state.flare = reduced ? 1 : 2;
      feel.hitstop(HITSTOP.crash);
      if (!c.shot) emit({ type: 'crash', id: c.id, kind: c.kind, force: knockForce({ type: 'crash', speed: c.speed }, SHIP.crash) });
      if (c.board) {
        c.through = true;
        props.onBoard?.(c.board);
      } else if (c.planet && props.onCrash?.(state.sys?.id ?? null)) {
        // into the planet: on down to its surface (the page says whether
        // there is one to go to; if not, back out of hyperspace as before)
        c.through = true;
      }
    }
    if (c.through) return true;
    if (c.age >= CRASH.back && !c.back) {
      // back again: out of hyperspace off the planet, shields up
      c.back = true;
      // (in a battle you were in: behind your side's line, warfront.js's respawn)
      const home = war?.respawn() ?? null;
      c.home = Boolean(home);
      const a = home ?? arrival(state.sys, null, Math.random, camera.aspect);
      state.ship = { ...spawn(null, a), speed: 0 };
      camQOn = false;
      state.bias.fill(0);
      cabPrevSpeed = 0;
      cockpitFeel.reset();
      state.shield = 100;
      struck.repair(); // (a new ship: its systems whole)
      armory?.reload();
      state.lowSaid = false;
      // an Interdictor's hold doesn't survive a crash: it's gone when you're
      // back (and nothing's earned for getting clear that way)
      if (state.held) {
        state.held = null;
        interdictor?.hide();
        emit({ type: 'wellclear', why: 'crash' });
      }
      m.group.visible = true;
      m.pivot.rotation.set(0, 0, 0);
      crashFx.arrive({ point: new THREE.Vector3(a.x, a.y, a.z), kind: state.kind, heading: a.heading });
      emit({ type: 'respawn' });
      retarget(900);
    }
    if (c.back) {
      const k = clamp01((c.age - CRASH.back) / (CRASH.done - CRASH.back));
      const s = state.ship;
      m.group.position.set(s.x, s.y, s.z);
      m.group.rotation.set(s.pitch || 0, s.heading, -(s.bank || 0), 'YXZ');
      const grow = 1 - (1 - k) ** 3;
      m.group.scale.set(grow, grow, grow * (1 + (1 - k) * 5));
    }
    if (c.age >= CRASH.done) {
      state.crash = null;
      state.safeUntil = state.clock + (c.home ? SAFE_BATTLE : SAFE);
      state.respawnSafe = c.home; // (a shot of your own ends it: fire())
      m.group.scale.setScalar(1);
      m.group.visible = true;
      state.lastInput = performance.now();
    }
    return true;
  };

  // The fall into a black hole, as the map plays it (universe/scene.js's swallowing; maw.js's fallAt): round and
  // down its disk, faster and faster, nose first and drawn out thin, rolling as it goes; then held at the edge of
  // the shadow, shrinking as its light fades, and gone. The camera watches from well off (fallView), then goes in
  // after it; and through, it's out of the other black hole (throughHole)
  const NOSE = new THREE.Vector3(0, 0, -1);
  const along = new THREE.Vector3();
  const swallowing = (c, m, dt) => {
    const w = c.well;
    const s = fallAt(c.fall, reduced ? w.horizon : c.age);
    if (!s.gone) {
      m.group.position.set(...s.at);
      m.group.quaternion.setFromUnitVectors(NOSE, along.set(...s.dir));
      m.pivot.rotation.z += dt * (1.2 + s.stretch * 9);
      const fade = s.held ? s.glow : 1;
      const thin = (1 - s.stretch * 0.85) * fade;
      m.group.scale.set(thin, thin, (1 + s.stretch * 8) * fade);
    } else if (!c.impact) {
      c.impact = true;
      m.group.visible = false;
    }
    if (c.age >= w.through) throughHole(c);
    return true;
  };
  // Through: on, behind the jump's tunnel, to the other black hole's system (holes.js's `out`), and out of it
  // past its pull facing the planet (jumpFrame, `out`), as a fall into one of the generated universe's black
  // holes comes out of the nearest other (universe/farSide.js)
  const throughHole = (c) => {
    const m = state.model;
    m.group.scale.setScalar(1);
    m.group.quaternion.identity();
    m.pivot.rotation.set(0, 0, 0);
    m.group.visible = true;
    const out = holeOf(state.hole?.out);
    const to = out && systemById(out.sys);
    if (!to || !state.sys || to.id === state.sys.id) {
      // (nowhere to come out: back out of hyperspace off the planet, as after a crash)
      c.swallow = false;
      c.impact = true;
      c.age = CRASH.back;
      return;
    }
    state.crash = null;
    state.jump = { to, from: state.sys, phase: 'tunnel', age: 0, dir: courseTo(state.sys, to), dur: jumpSeconds(state.sys, to), route: null, built: false, dressed: false, counted: true, why: 'hole', out };
    models.want(kindsIn(to));
    state.world.group.visible = false;
    hunters?.clear();
    // (the page plays the site's jump over it, as for any other: Galaxy.jsx)
    emit({ type: 'jump', phase: 'spool', to: to.id, why: 'hole' });
    emit({ type: 'jump', phase: 'tunnel', to: to.id });
  };

  // ── The dive: down on the planet, flown (the page hands over to its
  // surface as it ends: pages/Galaxy.jsx, travel.js) ──
  function stepDive(dt, t) {
    const d = state.dive;
    d.age += reduced ? DIVE : Math.min(dt, 0.05);
    const p = diveAt(d, d.age);
    const s = state.ship;
    s.x = p.x;
    s.y = p.y;
    s.z = p.z;
    s.heading = p.heading;
    s.pitch = 0;
    s.bank = 0;
    s.speed = SHIP.boost * (0.6 + p.k);
    speedFeel.atLeast(p.k);
    state.streak = speedFeel.look.rush;
    state.shake = Math.max(state.shake, p.k * 0.8);
    if (!d.done) shipToModel(dt, t, { throttle: 1, boost: true });
    if (p.k >= 1 && !d.done) {
      d.done = true;
      engine?.set({ speed: 0, on: false });
      emit({ type: 'dove', system: state.sys?.id });
    }
    return !d.done;
  }

  // ── Hyperspace ──
  // (the way the reticle is, from the eye: the star you see behind it, in
  // the chase view as in the cockpit; the jump then comes round onto it)
  const eyeLine = new THREE.Vector3();
  const aimDir = [0, 0, 0];
  const aimOpts = { keep: null, dirs: null, hold: AIM_HOLD }; // (the sky's stars' bearings are the ones it looks along, not worked out again every frame)
  const seenOpts = { keep: null, hold: AIM_HOLD };
  // (held steady, runtime/hud/steady.js: a star once the nose rests on it, not each one a turn sweeps past, so the
  // jump's mark and J agree on one name; let go a moment after the nose leaves it)
  const aimSteady = createSteady();
  let aimHeld = null; // (what starAhead last said of the star shown)
  const aimAt = (ship) => {
    const was = state.aim?.id ?? null;
    let dir = null;
    if (ship && state.sys) {
      const [nx, ny, nz] = nose(ship);
      eyeLine.set(ship.x + nx * 6, ship.y + ny * 6, ship.z + nz * 6).sub(camera.position);
      if (eyeLine.lengthSq() > 1e-6) dir = eyeLine.normalize().toArray(aimDir);
      else {
        aimDir[0] = nx;
        aimDir[1] = ny;
        aimDir[2] = nz;
        dir = aimDir;
      }
    }
    aimOpts.keep = was;
    aimOpts.dirs = sky.beacons;
    // (a system a pilot knows by name first, or one of the nearest uncharted; with none of those on the nose, any
    // star of the sky bright enough to pick out: each is a system of the atlas, skyStars.js)
    seenOpts.keep = was;
    const under = dir ? (starAhead(state.sys, dir, aimOpts) ?? pickSeen(dir, sky.stars, seenOpts)) : null;
    if (!ship) aimSteady.reset();
    const shown = ship ? aimSteady.step(performance.now() / 1000, under?.id ?? null) : null;
    if (under && under.id === shown) aimHeld = under;
    state.aim = shown ? (aimHeld?.id === shown ? aimHeld : { id: shown }) : null;
    const id = state.aim?.id ?? null;
    if (id === was) return;
    emit({ type: 'aim', id });
    // (the first time, the crew say what it means)
    if (id && !state.courseSaid) {
      state.courseSaid = true;
      emit({ type: 'event', id: 'course' });
    }
  };
  let longest = 0; // (DEV) the longest frame, in ms, since the last jump started
  let pendingSystem = null; // the system the URL asks for, if a jump to it is waiting
  let asked = props.system ?? null; // the system the page last asked for
  const jumpDir = new THREE.Vector3();
  const spoolQ = new THREE.Quaternion();
  const startJump = (toId, why = 'course') => {
    const to = systemById(toId);
    if (!to || !state.sys || to.id === state.sys.id || state.crash || state.dive) return false;
    if (state.jump && state.jump.phase !== 'align') return false;
    // the Interdictor's well: no jump till you're clear of it
    if (state.held) {
      if (state.clock - state.heldSaid > 2.5) {
        state.heldSaid = state.clock;
        emit({ type: 'jump', phase: 'held', to: to.id });
        import('../../lib/sfx').then((x) => x.buzz());
      }
      return false;
    }
    // (the course, off this system's star or a world standing on it: lib/flight/jump.js's clearLine)
    const course = courseTo(state.sys, to);
    const dir = state.ship ? clearLine([state.ship.x, state.ship.y, state.ship.z], course, state.space?.solids) : course;
    jumpDir.set(...dir);
    state.auto = null;
    powers.cancel();
    unique.clear();
    // the jump's time by its route along the lanes (routes.js), slower off
    // them; a quarter quicker with the skill tree's hot drive (stats.jump,
    // the universe map's jump recharge: here there's no recharge to cut)
    const route = routeBetween(state.sys.id, to.id);
    const dur = (route ? jumpTime(route) : jumpSeconds(state.sys, to)) * (state.stats?.jump ?? 1);
    state.jump = { to, from: state.sys, phase: state.ship ? 'align' : 'spool', age: 0, dir, dur, route, built: false, dressed: false, why };
    if (state.view === 'map') state.view = state.seat;
    // its ships' models loading and its built ones made, in the seconds before the tunnel
    const kinds = kindsIn(to);
    models.want(kinds);
    models.prebuild(kinds);
    longest = 0;
    emit({ type: 'jump', phase: 'align', to: to.id, ly: lightYears(state.sys, to), seconds: dur, onLane: Boolean(route?.onLane) });
    heard();
    ctx.invalidate();
    return true;
  };
  function cancelJump(why) {
    if (state.jump?.phase !== 'align' && state.jump?.phase !== 'spool') return;
    jumpDoor.clear();
    jumpRun.clear();
    state.jump = null;
    emit({ type: 'jump', phase: 'cancel', why });
  }
  // the Interdictor's well bites: the jolt, the cruiser dropping in across
  // the bow, and the hold (adventure() launches its TIEs and lets it go)
  const bite = (j) => {
    const place = interdictorPlace(state.ship, Math.random() < 0.5 ? -1 : 1);
    interdictor.arrive(place);
    state.held = { at: place.at, hangar: place.hangar, since: state.clock, pack: 'coming', to: j.to.id, faction: state.sys?.faction === 'remnant' ? 'remnant' : 'empire' };
    state.heldSaid = -1e9;
    state.flare = Math.max(state.flare, 2.2);
    state.shake = Math.max(state.shake, 0.9);
    state.kick = 1;
    import('../../lib/sfx').then((x) => x.alarm());
    emit({ type: 'interdicted', to: j.to.id, from: j.from.id });
  };
  const jumpFrame = (dt) => {
    const j = state.jump;
    // A crew portal can be held over several light-years. Physics steps
    // stay capped, but each second on its plotted route takes one second.
    j.age = j.phaseAt === undefined ? j.age + dt : jumpDoor.age - j.phaseAt;
    const s = state.ship;
    if (j.phase === 'align') {
      // come round onto the course: hull cruise, upgrades, and natural banking (lib/flight/jump.js)
      const rawHull = flightHull();
      const alignHull = rawHull?.capital
        ? { ...rawHull, helm: null, turn: Math.max(rawHull.turn, 1.5 / Math.max(0.3, state.stats?.core?.agility ?? 1)), roll: Math.max(rawHull.roll, 1.8 / Math.max(0.3, state.stats?.core?.agility ?? 1)) }
        : rawHull;
      const input = { ...alignInput({ speed: s.speed, cruise: rawHull?.cruise ?? SHIP.cruise, aligned: aligned(s, j.dir) }), ...steerToward(s, j.dir), tune: flightStats(), hull: alignHull };
      state.ship = step(s, input, dt, state.space.solids, state.space).ship;
      // (coming round in a black hole's grip, it still has you: it can win)
      if (holeHold(dt)) return input;
      const ready = aligned(state.ship, j.dir) > 0.996 || j.age > JUMP.align;
      // in its grip, the drive strains against it first, its pull still on you, then it's torn out (holeFlight.js's strain, the map's)
      if (ready && !j.strained) {
        j.strained = true;
        j.strain = strainStart(holeWell(state.ship.x, state.ship.y, state.ship.z)?.k ?? 0);
        j.strainK = j.strain?.k ?? 0; // (and kept for the page's jump, which carries the hole on: jumps/strain.js)
        if (j.strain) emit({ type: 'note', text: STRAIN });
      }
      if (j.strain) {
        const { feel, done } = strainStep(j.strain, dt);
        if (!reduced) (state.escFov = feel.fov), (state.shake = Math.max(state.shake, feel.shake)), (state.flare = Math.max(state.flare, feel.flare));
        if (!done) return input;
        j.strain = null;
        if (!reduced) (state.flare = Math.max(state.flare, 2.8)), (state.kick = 1);
      }
      if (ready) {
        j.phase = 'spool';
        j.age = 0;
        blendTo.k = 1;
        pickups.clear(); // (none go into the next system; before this, a jump the pilot takes back keeps what it had)
        // (the page plays the site's jump over the scene from here, its
        // sound with it, the same as the universe map's: Galaxy.jsx)
        j.flight = !reduced && jumpDoor.fire(state.kind, state.ship, solidsWith(state.space.solids, pieces?.solids, interdictor?.solids));
        // (a hyperspace ship plays its launch first, from the seat you're in,
        // shorter the faster it's going, and the page's jump joins at its
        // flash: below; with motion reduced, the page's jump from here)
        j.launch = !reduced && !j.flight;
        if (j.launch) {
          jumpRun.start(state.ship, j.dir, {
            length: (state.model?.size ?? 1) * LENGTH,
            pace: paceOf({ speed: state.ship.speed, cruise: rawHull?.cruise ?? SHIP.cruise, boost: rawHull?.boost ?? SHIP.boost, top: PULSE * OVERDRIVE }),
            first: state.cabK >= 0.5,
          });
        }
        emit({ type: 'jump', phase: 'spool', to: j.to.id, kind: state.kind, shot: j.flight, launch: j.launch, strain: j.strainK ?? 0 });
      }
      return input;
    }
    if (j.phase === 'spool') {
      if (!j.counted) {
        // a jump that's spooling up is one the Empire counts: the one that's due is cut short
        // (and off the lanes it's due sooner)
        j.counted = true;
        const verdict = interdiction.jumped(Boolean(j.route && !j.route.onLane));
        if (verdict.interdicted && interdictor) {
          j.interdicted = true;
          j.cut = cutAt(j.dur);
        }
      }
      const k = clamp01(j.age / JUMP.spool);
      if (j.flight) {
        j.age = jumpDoor.age;
        state.ship = jumpDoor.pose(j.age);
        const from = CREW_JUMP.from(j.age);
        if (from !== null && !j.coverBy) {
          j.coverBy = performance.now() + CREW_JUMP.wait * 1000;
          emit({ type: 'jumpCover', kind: state.kind, from, strain: j.strainK ?? 0, onPeak: () => { j.covered = true; } });
        }
        // Loading the next system hides the whole current world. Wait for
        // the rendered flash even when the overlay's first frame is late.
        if (!j.covered && !(j.coverBy && performance.now() >= j.coverBy)) return;
        jumpDoor.clear();
      } else if (j.launch) {
        // up the line and gone (jumpRun.js); the page's jump joins a breath
        // before its flash, and the system goes under it (or a moment on, if the page never says)
        state.ship = jumpRun.step(dt);
        if (jumpRun.done && !j.coverBy) {
          j.coverBy = performance.now() + COVER_WAIT;
          j.clears = performance.now() / 1000 + clearAfter(0, JOIN);
          emit({ type: 'jumpCover', kind: state.kind, from: JOIN, strain: j.strainK ?? 0, onPeak: () => { j.covered = true; } });
        }
        if (!j.covered && !(j.coverBy && performance.now() >= j.coverBy)) return;
      } else {
        // pointing true, and away: faster and faster, the stars drawn out
        const q = orientOf(s, headQ);
        const want = spoolQ.setFromRotationMatrix(lookM.lookAt(ORIGIN, jumpDir, UP)); // (the nose, −z, along the course)
        q.slerp(want, 1 - Math.exp(-dt * 6));
        const e = shipEuler.setFromQuaternion(q, 'YXZ');
        state.ship = { ...s, heading: e.y, pitch: e.x, bank: -e.z, speed: s.speed + dt * (20 + k * 160), rate: 0, tipRate: 0, rollRate: 0 };
        const [fx, fz] = forward(state.ship.heading);
        const cp = Math.cos(state.ship.pitch);
        state.ship.x += fx * cp * state.ship.speed * dt;
        state.ship.z += fz * cp * state.ship.speed * dt;
        state.ship.y += Math.sin(state.ship.pitch) * state.ship.speed * dt;
      }
      if (j.flight || j.launch || k >= 1) {
        j.phase = 'tunnel';
        if (j.flight) j.phaseAt = jumpDoor.age;
        j.age = 0;
        state.world.group.visible = false;
        hunters?.clear();
        emit({ type: 'jump', phase: 'tunnel', to: j.to.id });
      }
      return;
    }
    if (j.phase === 'tunnel') {
      // Give an unready system the same grace in simulation time as before.
      // Only the advertised travel time advances through dropped frames.
      j.loadAge = (j.loadAge ?? 0) + dt;
      // the next system, built behind the tunnel (a frame in, so the flash is up first)
      if (!j.built && j.age > 0.12) {
        j.built = true;
        enter(j.to).then(() => (j.ready = true));
        if (state.world) state.world.group.visible = false;
      } else if (j.built && !j.dressed) {
        // (and its sky and environment the frame after, not in the same one)
        j.dressed = true;
        dressSystem(j.to);
      }
      const bitten = Boolean(j.interdicted && j.age >= j.cut);
      if (j.ready && j.dressed && (j.age >= j.dur || bitten)) {
        // out: off the new system's planet, on the side you came in from;
        // or, pulled out by the Interdictor's well, a long way short of it
        // (or out of the other black hole, after a fall: past its pull, facing the planet)
        const stop = j.out ? outOf(j.out) : arrival(j.to, j.from, Math.random, camera.aspect);
        const a = bitten ? dropPoint(stop) : stop;
        // (the gate home where you'll see it as you come out, bursting open as the way in does when a ship comes out of it)
        hangGate(a);
        gateArrive();
        // (no faster than the drive allows where it comes out: near a planet
        // that's under 46, and the ship was braked to a near stop in a
        // fraction of a second while the streaks still played)
        exhaust.clear();
        state.ship = { ...spawn(null, a), speed: Math.min(46, state.space.boostAt(a.x, a.y, a.z)) };
        camQOn = false;
        state.world.group.visible = true;
        j.phase = 'exit';
        if (j.flight) j.phaseAt = jumpDoor.age;
        // (out drawn long as the tunnel opens, snapping to size: from the hold point once let go, or the tunnel's end)
        if (j.launch) jumpRun.dropIn(Math.max(clearAfter(0, HOLD_AT), (j.clears ?? 0) - performance.now() / 1000), { first: state.cabK >= 0.5, length: (state.model?.size ?? 1) * LENGTH });
        else jumpRun.clear();
        j.age = 0;
        import('../../lib/clips').then((c) => c.playClip('hyperspaceExit', { keep: true }));
        props.onArrive?.(j.to.id, j.from.id);
        // (the page lets the site's jump go on out of its tunnel)
        emit({ type: 'jump', phase: 'out', to: j.to.id });
        emit({ type: 'arrive', id: j.to.id, from: j.from.id });
        if (bitten) bite(j);
        if (j.out) {
          // (thrown out of it: the glare, the jolt, and the crew's word)
          if (!reduced) {
            state.flare = Math.max(state.flare, 2.4);
            state.shake = Math.max(state.shake, felt('blastNear', 0.78));
            state.kick = 1;
          }
          emit({ type: 'event', id: 'holeout' });
        }
      } else if (j.loadAge > j.dur + 6 && !j.ready) j.ready = true; // (never stuck in there)
      return;
    }
    if (j.phase === 'exit') {
      const k = clamp01(j.age / JUMP.exit);
      // easing down out of it
      state.ship = step({ ...s, speed: Math.max(SHIP.cruise, s.speed - dt * 36) }, { throttle: 0.6 }, dt, state.space.solids, state.space).ship;
      if (k >= 1) {
        // (the first system's arrival, said as you come out into it)
        if (!j.from) emit({ type: 'arrive', id: j.to.id, from: null });
        state.jump = null;
        state.safeUntil = state.clock + SAFE;
        if (pendingSystem && pendingSystem !== state.sys.id) startJump(pendingSystem, 'link');
        pendingSystem = null;
      }
    }
  };

  // ── Flying ──
  const tractorPull = new THREE.Vector3();
  const candBuf = []; // (what the guns can lock on to: the hunters, the war’s, the capital ship’s parts and the other pilots, in one list, kept)
  // a black hole's hold, a frame of it (holeFlight.js): the ship drawn in, the crew's word, the shake and the
  // glare, breaking free; past its point of no return, the fall (true: it has you)
  const holeHold = (dt) => {
    const h = holeFlight.step(state.ship, dt);
    state.ship = h.ship;
    for (const e of h.events) emit(e);
    state.escFov = reduced ? 0 : h.fov;
    if (!reduced) {
      state.shake = Math.max(state.shake, h.shake);
      state.flare = Math.max(state.flare, h.flare);
    }
    if (!h.fall) return false;
    swallowed(h.fall);
    return true;
  };
  const fly = (dt, t) => {
    if (state.crash || (state.jump && state.jump.phase !== 'align')) holeFlight.step(null, dt, { off: true }); // (mid-jump or down: nothing pulls, its hum dies)
    if (state.crash) return (padRead = null), crashing(dt);
    // a controller, read once a flying frame: its presses with the galaxy's meanings (galaxy/pad.js), as their
    // keys, on a trip or a jump too; its sticks taking a trip, or a jump still coming round, off the autopilot
    padRead = readPad();
    // (the LB chord: B with LB held the big power; LB's tap the last target, on its release: lib/input/chord.js)
    const chordNow = padChord.step(padRead);
    padRead = chordNow.reading;
    for (const does of padPresses(padRead, padBefore, padOut, GALAXY_PRESSES)) if (does !== 'menu') padDo(does);
    for (const does of chordNow.says) padDo(does);
    // (↓ held: the gate home; a tap says to hold it)
    const homeHeld = holdStep(homePad, Boolean(padRead?.down) && flying() && !props.frozen, dt, GATE_HOLD);
    if (homeHeld) homeSays(homeHeld, capOf('flight', 'home', { hand: 'pad', family: padRead?.family }));
    // (RB: a tap the next target, on its release; held, what's on you: controls.js's holdTap)
    const rbSays = holdTap(rbHold, Boolean(padRead?.rb), dt);
    if (rbSays) targetSays(rbSays);
    padBefore = padRead;
    if ((state.auto || state.jump?.phase === 'align') && padSticks(padRead)) takeover();
    if (state.jump) {
      handsOff(); // (not the hand's flying: the keys start again after it, and no drag is left over)
      const input = jumpFrame(dt);
      shipToModel(dt, t, input ?? { throttle: 1 });
      return true;
    }
    let input;
    chasePilot();
    // the big ships moving through (the capital, the Interdictor): solids for the step, and for the autopilot to steer round
    const moving = solidsWith(NO_SHIPS, pieces?.solids, interdictor?.solids);
    if (state.auto) {
      handsOff();
      // (on super speed where it's wide open: space.js)
      const sp = state.auto.space ?? state.space;
      const a = autopilot(state.ship, state.auto.id, state.auto.park, sp, sp.overdriveAt ? sp.overdriveAt(state.ship.x, state.ship.y, state.ship.z) : 1, null, moving);
      input = a.input;
      if (a.done) {
        state.auto = null;
        emit({ type: 'parked' });
      }
    } else {
      input = steering(dt);
      // the nose follows the lock (sight.nudge: a nudge toward the lead,
      // as much as the lock-tracking setting allows, giving way to the stick)
      const f = sight.friction(state.ship, undefined, powers.aim(controls()).assist);
      input.turn *= f;
      input.climb *= f;
      const n = sight.nudge(state.ship, input, powers.aim(controls()).track);
      if (n) {
        input.turn = clamp(input.turn + n.turn, -1, 1);
        input.climb = clamp(input.climb + n.climb, -1, 1);
      }
    }
    input.surge = pickups.mods().boost; // (Overcharge: the boost and the pull-up both, ×1.35, on top of what's fitted, whoever's flying)
    if (state.keys.fire || state.fireBtn || state.pad?.fire || state.mouseFire || autoWants()) fire();
    // super speed: boosting well out from everything, the drive opens into the overdrive (space.js wideAlong)
    if (struck.ionHeld()) input.boost = false; // (an ion hit: no boost, and the pulse drive held down, till it wears off)
    // battle damage: the ship flies on what its systems have left (universe/struck.js, lib/combat/flight/shipDamage.js)
    input.worn = struck.worn();
    if (!input.worn.boost) input.boost = false;
    if (input.boost && input.throttle > 0 && !state.auto) {
      const f = forward(state.ship.heading);
      input.overdrive = state.space.overdriveAt(state.ship.x, state.ship.y, state.ship.z, [f[0], 0, f[1]]);
    }
    // (under the Interdictor's hold, or a battle's gravity wells still up, the sublight drive stays shut: the boost is the boost)
    const before = state.ship;
    solidsNow = solidsWith(state.space.solids, moving);
    const { ship: stepped, events } = step(state.ship, state.held || war?.interdicted || struck.ionHeld() ? { ...input, interdicted: true } : input, dt * state.catchUp, solidsNow, state.space); // (the wall clock's time on a slow device: handling.js)
    if (state.point) state.point = pointStep(state.point, stepped, dt * state.catchUp); // (a drag's aim, less what it turned)
    let ship = powers.afterStep(stepped, dt); // (Han's corkscrew: its sidestep)
    // the tractor beam (Alderaan's Death Star): drawn in, and harder the nearer
    const tr = state.world.tractor;
    if (tr) {
      tractorPull.set(tr.at.x - ship.x, tr.at.y - ship.y, tr.at.z - ship.z);
      const d = tractorPull.length();
      const k = clamp01((tr.reach - d) / (tr.reach - tr.r * 1.25));
      state.pull = k;
      if (k > 0) {
        const v = tractorPull.normalize().multiplyScalar((4 + 18 * k) * dt);
        ship = { ...ship, x: ship.x + v.x, y: ship.y + v.y, z: ship.z + v.z };
        if (!state.pullSaid && k > 0.15) {
          state.pullSaid = true;
          emit({ type: 'tractor' });
        }
        if (!reduced) state.shake = Math.max(state.shake, k * 0.25);
        // into its hangar: you're aboard
        if (d < tr.r * 1.18) {
          state.crash = { age: 0, id: 'deathstar', board: tr.board, from: new THREE.Vector3(ship.x, ship.y, ship.z), normal: new THREE.Vector3(ship.x - tr.at.x, ship.y - tr.at.y, ship.z - tr.at.z).normalize(), radius: tr.r, point: new THREE.Vector3(ship.x, ship.y, ship.z), fwd: forward(ship.heading), spin: [0.2, 0.1], impact: false, back: false, tractor: true };
          state.crash.age = CRASH.impact - 0.01;
          emit({ type: 'boarded' });
        }
      } else state.pullSaid = false;
    }
    // Scarif's shield: solid, but for the gate
    const sh = state.world.shield;
    if (sh) {
      const r = Math.hypot(ship.x, ship.y, ship.z);
      const r0 = Math.hypot(state.ship.x, state.ship.y, state.ship.z);
      const gate = state.world.gate;
      const through = gate && apart(ship.x, ship.y, ship.z, gate.at.x, gate.at.y, gate.at.z) < gate.hole + 2;
      if (!through && (r - sh.r) * (r0 - sh.r) < 0) {
        // thrown back off it: the shell lit where it was hit (a flash and a
        // ring out across it: bodies.js), the ship shaken and kicked back
        // the way it came, and the crew on it (once, then again a while on)
        const k = (r0 > sh.r ? sh.r + 0.8 : sh.r - 0.8) / r;
        ship = { ...ship, x: ship.x * k, y: ship.y * k, z: ship.z * k, speed: -ship.speed * 0.45 };
        state.world.body?.hit?.(tractorPull.set(ship.x, ship.y, ship.z).multiplyScalar(sh.r / Math.hypot(ship.x, ship.y, ship.z)));
        if (!reduced) {
          state.shake = Math.max(state.shake, felt('crash', 0.5));
          state.kick = Math.max(state.kick, 0.6);
          state.flare = Math.max(state.flare, 1.4);
        }
        emit({ type: 'bump', id: 'shield', hard: true });
        if (state.clock - state.shieldSaid > 45) {
          state.shieldSaid = state.clock;
          emit({ type: 'event', id: 'scarif-shield' });
        }
      }
    }
    ship = heldOffHulls(before, ship, events, dt * state.catchUp); // (kept out of the capitals' hulls: the galaxy's hulls design)
    state.ship = ship;
    // a black hole's pull, as the map's (holes.js): past its point of no return, the fall
    if (holeHold(dt)) return true;
    ship = state.ship;
    // into the gate home: the page takes you back to the universe (said once, not every frame you're in its mouth)
    if (throughGate(before, ship, state.gate) && state.clock - state.homeAt > 4) {
      state.homeAt = state.clock;
      state.auto = null;
      homeGate.flash();
      if (!reduced) {
        state.flare = Math.max(state.flare, 2);
        state.kick = 1;
      }
      emit({ type: 'home', to: HOME_GATE.to });
      return true;
    }
    // the star the nose is on, if it's on one; flying out of the system
    // with it there, you're on your way to it
    aimAt(ship);
    if (state.aim && !state.auto && !state.pull && Math.hypot(ship.x, ship.z) > state.space.edge - 10 && ship.speed > 1) {
      const [fx, fz] = forward(ship.heading);
      if (fx * ship.x + fz * ship.z > 0) startJump(state.aim.id, 'edge');
    }
    for (const e of events) {
      if (e.type === 'bump' && e.id === 'ds2-shield') state.world.shieldHit?.(ship);
      if (e.type === 'bump') emit({ ...e, force: knockForce(e, SHIP.crash) });
      else if (e.type !== 'crash') emit(e);
      else if (!state.crash) startCrash(e);
    }
    if (state.crash) return true;
    // scraping along something it's up against (a world, a hull, a rock: the ship's `touch`): its rasp, louder the
    // faster it slides, and a little shake, as the universe map's (its first touch is the bump's own jolt: handling.js's glance)
    const scrape = scrapeK(state.ship, SHIP.cruise);
    if (scrape && !scraper && engine) scraper = scrapeSound();
    scraper?.set(scrape);
    if (scrape && !reduced && Math.abs(state.ship.speed) > 0.3) state.shake = Math.max(state.shake, SCRAPE_SHAKE);
    // into another ship (shipHits.js): a glance, or a ram; a ghost (a power's) goes through
    if (!state.dive && !powers.mods.ghost) shipsHit(before, state.ship, dt);
    if (state.crash) return true;

    // a burst of speed, super speed and the drop back out, as the universe map's (flightRig.js: its travel, its slide
    // too, against this system's drive at the ship's tier)
    const look = feelSpeed(speedFeel, ship, input, { pulse: state.space.pulse ?? PULSE, dt, reduced, velocity: travelVelocity });
    if (look.lit) emit({ type: 'boost', first: state.boosts++ === 0 });
    feltBy(look, state);

    // at something: arriving, and leaving
    const now = atGoal(ship, state.space.goals, state.at);
    if (now !== state.at) {
      state.at = now;
      props.onAt?.(now);
      if (now) emit({ type: 'at', id: now });
      // a place found, the first time (places.js): the crew say so, and it pays
      const g = now && state.space.goals[now];
      if (g?.place && state.sys) {
        const first = finds.mark(state.sys.id, g.id);
        emit({ type: 'find', id: g.id, name: g.name, kind: g.kind, first, ...finds.count(state.sys.id) });
        if (first) {
          emit({ type: 'event', id: 'find' });
          emit({ type: 'earn', what: 'found', n: 1, side: 'galaxy' });
        }
      }
    }
    // the crew's word on super speed, the first time it's well past the sublight drive's
    if (!state.odSaid && ship.speed > (state.space.pulse ?? PULSE) * 1.25) {
      state.odSaid = true;
      emit({ type: 'event', id: 'overdrive' });
    }

    // the guns: the lock, the lead, whether a shot would bend onto it
    let cands = hunters?.targets ?? NO_TARGETS;
    const warCands = war?.targets ?? NO_TARGETS;
    const capitalCands = pieces?.destroyerHere ? pieces.targets : NO_TARGETS; // (the capital ship's shield parts, then its bridge)
    if (pilots.count || warCands.length || capitalCands.length) {
      candBuf.length = 0;
      for (const c of cands) candBuf.push(c);
      for (const c of warCands) candBuf.push(c);
      for (const c of capitalCands) candBuf.push(c);
      for (const c of pilots.targets) candBuf.push(c);
      cands = candBuf;
    }
    // (your friends, an ally pilot, your wing and your side of the battle: for a tap to lock and read, never the
    // guns' own pick nor any help onto them, lib/combat/flight/friends.js; in the lock's list only)
    friends.start();
    if (pilots.count) for (const m of pilots.mates) friends.add(`f:p:${m.id}`, m.at, null, 0.3, null, m.name);
    if (wingmen?.active) for (const w of wingmen.ships) if (w.alive) friends.add(`f:w:${w.id}`, w.pos, w.vel, w.type?.size, w.kind, 'Wingman');
    const ours = war?.battle;
    if (ours && ours.you?.team !== null && !ours.over) for (const f of ours.fighters) if (f.alive && f.team === ours.you.team) friends.add(`f:t:${f.id}`, f.pos, f.vel, f.size, f.kind, f.name);
    friends.done();
    if (friends.list.length) {
      if (cands !== candBuf) {
        candBuf.length = 0;
        for (const c of cands) candBuf.push(c);
        cands = candBuf;
      }
      for (const c of friends.list) candBuf.push(c);
    }
    foeBuf.length = 0; // (every foe, ungated, for the sight's find)
    for (const c of hunters?.targets ?? NO_TARGETS) if (!c.prey) foeBuf.push(c);
    for (const c of warCands) foeBuf.push(c);
    for (const c of capitalCands) foeBuf.push(c);
    lockWar = warCands;
    shotReach(arms().weapon, ship, sightIn); // (the line picked: its shot's speed and life)
    sightIn.muzzle = nextMuzzle(ship, muzzleOf(state.kind), -state.side, muzzleAt);
    if (sight.update(ship, cands, dt, sightIn) && state.shown && !document.hidden) lockSound();
    stepLauncher(state.missile, ship, arms().weapon, state.lockTarget, dt);
    state.missile.flew = true;
    missileLockSound(toneStep(state.missile, missileTone, dt), !state.shown || document.hidden || state.view === 'map');
    // a missile on you (lane 2, slice 6; lib/combat/flight/incoming.js): the nearest, for the HUD's mark and its warning,
    // and the warning's beat, quicker as it closes
    state.incoming = nearestOf(hunters?.incoming, ship);
    const warnHz = warnStep(warnMem, state.incoming ? state.incoming.dist : null, dt);
    if (warnHz && state.shown && !document.hidden) missileWarnSound(warnHz);
    sight.lean(state.bias, ship, dt, reduced);

    shipToModel(dt, t, input);
    if (!state.idleSaid && !state.auto && Math.abs(ship.speed) < 0.05 && state.shown && !document.hidden && performance.now() - state.lastInput > IDLE) {
      state.idleSaid = true;
      emit({ type: 'idle' });
    }
    return true;
  };
  // the model on the ship's pose, leaning into a turn and dipping its nose with the throttle, and its engines on the
  // stick, as the universe map's (flightRig.js); flat out through a jump's spool
  const shipToModel = (dt, t, input) => {
    const ship = state.ship;
    const m = state.model;
    poseShip(m, ship, input, { t, dt, reduced, roll: powers.roll });
    jumpRun.stepDrop(dt * state.catchUp, { first: state.cabK >= 0.5 });
    jumpRun.shape(m.group, noseOf(ship)); // (drawn out going into the jump and coming out of it: universe/jumpRun.js)
    if (jumpRun.look.shake > 0 && !reduced) state.shake = Math.max(state.shake, jumpRun.look.shake);
    const spool = state.jump && state.jump.phase !== 'align' ? 1 : 0;
    driveShip(m, exhaust, engine, ship, input, { spool, dt, streak: state.streak, warp: speedFeel.look.warp, on: state.shown && !props.frozen && !document.hidden });
  };

  // ── What goes on round you ──
  const onHunters = (e) => {
    if (e.type === 'hunted') {
      // (ace: the kind of the faction's ace, when it came along, for its own line)
      const ace = FACTIONS[e.faction]?.ace;
      if (!e.prey) emit({ type: 'hunted', faction: e.faction, ace: ace && e.kinds.includes(ace) ? ace : null });
    } else if (e.type === 'laser') struck.laser(e, diff().damage);
    else if (e.type === 'shaken') state.shakenUntil = state.clock + SHAKEN_FOR; // (a missile thrown off: the HUD's warning says so a moment, frame.js)
    else if (e.type === 'shot') emit(e);
    else if (e.type === 'escaped' || e.type === 'cleared') {
      // (the last of them rammed down: the crew's ram line for it)
      emit(e.type === 'cleared' && state.clock - rammedDownAt <= RAM_CLEARED ? { ...e, ram: true } : e);
      if (pieces?.destroyerHere && !hunters.active) pieces.leave();
    }
  };
  const later = [];
  // on the way somewhere (out in the open at speed), a pack comes in ahead of you
  const travelling = (s) => state.space.openness(s.x, s.y, s.z) > 0.5 && Math.abs(s.speed) > 30;
  // the director's events, played out (the universe map's `happen`, for
  // what the galaxy plays so far: roamRules.js's ROAM_EVENTS)
  const happen = (id, ship) => {
    const side = roam.side(state.sys, state.effects);
    if (!side || !hunters) return;
    const ambush = travelling(ship) ? { ahead: true } : {};
    const strength = { heat: state.heat, first: hunts === 0 };
    if (id === 'hunt') {
      const who = pickFaction(side, 'hunt');
      if (!who) return;
      hunts += 1;
      hunters.pack(who, ship, { ...ambush, ...strength });
    } else if (id === 'destroyer') {
      if (!pieces || !side.capitalShip) return;
      const d = pieces.destroyer(ship, side.capitalShip);
      if (!d) return;
      emit({ type: 'event', id: 'destroyer' });
      // its fighters launch a moment after it's here
      const who = pickFaction(side, 'capital') ?? pickFaction(side, 'hunt') ?? 'empire';
      later.push({ at: state.clock + 2.4, run: () => state.ship && !state.crash && !state.jump && hunters.pack(who, state.ship, { from: d.hangar, size: 3, ace: Math.random() < 0.35 }) });
    } else if (id === 'escort') {
      // your side's wing, come to fly with you a while
      if (!wingmen || wingmen.active || !side.escort?.length) return;
      wingmen.join(side.escort[Math.floor(Math.random() * side.escort.length)], ship, 2);
      emit({ type: 'hunted', faction: 'escort', ace: null });
    } else if (id === 'bounty') {
      // one hunter, tough and quick: Boba Fett in Slave I (its model, once
      // it's here: Vader stands in till then), IG-88, Bossk or Dengar
      const who = pickFaction(side, 'bounty');
      if (!who) return;
      if (who === 'fett' && !fleet.loaded('slave1')) {
        fleet.want(['slave1']);
        hunters.pack('empire', ship, { size: 1, ace: true, ...ambush });
      } else hunters.pack(who, ship, { size: 1, ace: false, ...ambush });
    }
  };
  // a pickup taken (pickups.js's step says what it gave): the deflectors back, the power cell's charge, the page told for its note
  const takeOne = (k) => {
    if (k.heal) state.shield = Math.min(100, state.shield + k.heal);
    if (k.charge) powers.pickup();
    emit({ type: 'pickup', kind: k.kind, name: PICKUPS[k.kind].name, line: PICKUPS[k.kind].line });
    if (!document.hidden) lockSound();
  };
  const fightStep = { n: 1, each: 0 }; // (the frame's fight, as steps: universe/handling.js's fightSteps)
  const adventure = (dt, t) => {
    state.clock += dt;
    const live = flying() && !state.crash && !state.jump && !props.frozen ? state.ship : null;
    // (the fight round the ship on the ship's clock, as the universe map's: a slow device's frame the wall clock's, in short steps, drawn on the last)
    fightSteps(dt, state.catchUp, fightStep);
    for (let i = 0; i < fightStep.n; i++) {
      const draw = i === fightStep.n - 1;
      // (Force Focus slows their clock; a ghost or a magnet rides on the ship they're handed)
      if (hunters) for (const e of hunters.update(fightStep.each * powers.mods.slow, t, powers.shipFor(live), draw)) onHunters(e);
      // the escort's shots, put on the hunters after you
      if (wingmen && (wingmen.active || live)) {
        const r = wingmen.update(fightStep.each, t, live, live ? hunters.targets.filter((o) => !o.prey) : [], { grudge: state.hitBy ?? null }, draw); // (the wing goes for the one that hit you last, as the map's: struck.js)
        for (const h of r.hits) {
          const got = hunters.damage(h.id, h.damage);
          if (got?.down) pops.hit({ point: got.at, normal: new THREE.Vector3(0, 1, 0), radius: got.size * 1.8 });
        }
      }
    }
    // (the capital ship that may jump in on this system's side, its model and hit shapes made ahead: setpieces.js)
    if (pieces && state.sys !== capitalWarmFor) {
      capitalWarmFor = state.sys;
      pieces.warm(roam.side(state.sys, state.effects)?.capitalShip ?? null);
    }
    let busy = pieces ? pieces.update(dt, t, camera) : false;
    if (interdictor) busy = interdictor.update(dt, t) || busy;
    if (war) {
      // (back from a death and safe: the battle's fire flies through you, as a power's ghost's does)
      const opts = powers.warOpts;
      if (state.clock < state.safeUntil) opts.ghost = true;
      // (flying a capital ship, the Destroyer: the other side's capital ships fire their heavy guns at you too)
      const w = war.update(dt, t, camera, live, { shield: state.shield, down: Boolean(state.crash), capital: (HULLS[state.kind]?.metres ?? 0) >= CAPITAL_METRES, ...opts });
      if (w.hurt && live) hurt(w.hurt, null, false, w.hurtFrom ?? null); // (the war's fire: where its last shot met you, warfront.js)
      powers.hold = Boolean(live && (w.ship || w.speedCap)); // (no portal out of a set piece's hold)
      // (a set piece's hold on the ship: kept inside a tunnel, slowed to fly it, caught in a reactor's blast)
      if (live && state.ship && !state.crash) {
        if (w.ship) state.ship = { ...state.ship, ...w.ship };
        if (w.speedCap && state.ship.speed > w.speedCap) state.ship = { ...state.ship, speed: w.speedCap + (state.ship.speed - w.speedCap) * Math.exp(-dt * 6) };
        if (w.kill) startDestroyed();
      }
      busy = w.busy || busy;
    }
    powers.frame(dt, live);
    unique.frame(dt);
    // the pickups: aged and drawn always, taken only while the ship's flying free (not in a jump, a crash or a dive: those clear them)
    const taken = pickups.step(props.frozen ? 0 : dt, state.ship ?? ORIGIN, { live: Boolean(live) && !state.dive });
    for (const k of taken) takeOne(k);
    pickupFx.sync(pickups.list, state.clock);
    if (pickupFx.busy) busy = true;
    if (live) {
      struck.mend(dt);
      if (state.clock - state.hitAt > state.stats.delay && state.shield < 100) state.shield = Math.min(100, state.shield + dt * 12 * state.stats.regen * diff().regen * struck.worn().regen);
      if (state.shield > 70) state.lowSaid = false;
      state.heat = Math.max(0, state.heat - dt / 45);
      // now and then something happens: the director, run on the system's
      // side (roam.js: whoever holds the system comes for you, the Empire
      // brings a Star Destroyer to launch them, a bounty hunter finds you)
      // (not in the middle of the war's battle: it's busy enough)
      sliver.update(dt, Boolean(hunters?.active)); // (a fight over, its sliver back)
      if (hunters && state.flown) {
        const busyHere = hunters.active || Boolean(pieces?.destroyerHere) || Boolean(state.held) || Boolean(war?.battle) || state.view === 'map';
        const fx = effectsNow();
        const id = roam.update(dt, { sys: state.sys, effects: fx, heat: state.heat + (fx?.heat ?? 0), busy: busyHere, travelling: travelling(live) });
        if (id) happen(id, live);
      }
      // the Interdictor's hold: its TIEs launch a moment after it's here, and
      // it lets go once they're gone, once you're out past the well, or once
      // it's had its go (interdiction.js); then it jumps away
      const h = state.held;
      if (h && hunters) {
        if (h.pack === 'coming' && state.clock - h.since >= INTERDICTION.launch) {
          h.pack = 'here';
          hunters.pack(h.faction, live, { from: { x: h.hangar[0], y: h.hangar[1], z: h.hangar[2] }, size: INTERDICTION.pack, ace: Math.random() < INTERDICTION.ace, interdict: true });
        } else if (h.pack === 'here' && !hunters.active) h.pack = 'gone';
        const why = holdLifts({ since: h.since, now: state.clock, pack: h.pack, inWell: inWell(live, h.at) });
        if (why) {
          state.held = null;
          emit({ type: 'wellclear', why });
        }
      }
      if (interdictor?.here && !state.held && !hunters?.active) {
        interdictor.leave();
        emit({ type: 'event', id: 'leave' });
      }
      for (let i = 0; i < later.length; ) {
        const l = later[i];
        if (state.clock < l.at) i++;
        else {
          later.splice(i, 1);
          l.run();
        }
      }
    } else later.length = 0;
    if (state.hurt > 0) {
      state.hurt = Math.max(0, state.hurt - dt * 2.2);
      busy = true;
    }
    film.hold(fightState() === 'critical' ? criticalVignette() : 0), post.vignette(film.step(dt).vignette); // (a hit's answer is the lens's, no red: lib/feel/film.js)
    fillShield();
    fillRadar();
    powers.place(props.powers?.current ?? null, flying() && !state.crash && !state.dive && !props.frozen && !state.jump);
    aids.place(props.aids?.current ?? null);
    return busy || Boolean(hunters?.count);
  };

  // ── The HUD (the page's markup, the universe map's classes) ──
  // the flight cluster's parts, filled into the HUD's record (the shields,
  // the line picked, the speed, the kills; flightHud.js writes them, and the
  // target's card from the lock, as the universe map's are); the pickups'
  // chips over it are the galaxy's own (cluster.js)
  // (the records, made once and filled each frame)
  const vitalsNow = { value: 100, max: 100, low: false };
  const clusterPart = { on: false, vitals: vitalsNow, arms: null, abilities: null };
  const speedPart = { v: 0, top: 1, boosting: false, set: null, nudging: false };
  const armsNow = { name: '', line: 'primary', index: 0, ammo: 0, max: 0, filling: 0 }; // (the record the cluster's arms are written into: armsView fills it each frame)
  const fillShield = () => {
    const on = flying() && !state.crash && !(state.jump && state.jump.phase !== 'align') && !props.frozen;
    const s = state.ship;
    clusterPart.on = on;
    vitalsNow.value = state.shield;
    vitalsNow.low = state.shield < 35;
    clusterPart.arms = state.kind ? armsView(arms(), armsNow) : null;
    readSpeed(speedPart, s, { held: state.boostOn, tune: state.auto ? null : flightStats(), hull: state.auto ? null : flightHull(), mods: pickups.mods().boost }); // (speedLook.js, the universe map's)
    speedPart.set = controls().throttle === 'set' ? throttleSet.set * cruiseOf(flightStats(), flightHull()) : null; // (the throttle set's mark: only with Set it)
    speedPart.nudging = speedPart.set !== null && throttleSet.nudging; // (the touch stick moving it: the readout says SET)
    frame.cluster = clusterPart;
    frame.speed = speedPart;
    frame.kills = state.kills;
    frame.autoFire = state.autoFire; // (assisted fire on: the AUTO lamp)
    frame.damage = struck.damage(); // (the four systems' lamps: runtime/hud/flight)
    frame.alt = null; // (the galaxy's space has no floor or ceiling)
    frame.wanted = null; // (nor its law)
    cluster.buffs(props.buffs?.current ?? null, on ? buffsNow() : NO_BUFFS);
  };
  // the radar: its contacts gathered and drawn, at most 20 times a second (radar.js keeps its records: nothing's made per tick)
  const radar = createRadar();
  let radarLock = null; // (the lock's id this tick)
  // (a neutral, a rock or a pack after someone else, as a neutral: its own ring, never a hostile's dot; targeting.js's sideOf)
  const addHostile = (c) => radar.add(c.id, sideOf(c) === 'neutral' ? 'neutral' : c.threat ? 'threat' : 'hostile', c.at, c.id === radarLock);
  const addAlly = (c) => radar.add(c.id, 'ally', c.at);
  const radarPart = { points: null, range: 0, dpr: 1 }; // (a tick's picture, for flightHud.js to draw)
  const fillRadar = () => {
    frame.radar = null; // (between ticks: the picture drawn last stays)
    if (!flying() || state.crash || props.frozen || (state.jump && state.jump.phase !== 'align')) return;
    if (!radar.due(state.clock)) return;
    radarLock = state.lockTarget?.id ?? null;
    radar.start(state.ship);
    for (const c of hunters?.targets ?? NO_TARGETS) addHostile(c);
    for (const c of war?.targets ?? NO_TARGETS) addHostile(c);
    if (pilots.count) {
      for (const c of pilots.targets) if (c.threat) addHostile(c);
      for (const c of pilots.mates) addAlly(c);
    }
    if (wingmen?.active) for (const w of wingmen.ships) if (w.alive) radar.add(w.id, 'ally', w.pos);
    const b = war?.battle;
    if (b && b.you?.team !== null && !b.over) for (const f of b.fighters) if (f.alive && f.team === b.you.team) radar.add(f.id, 'ally', f.seen ?? f.pos);
    for (const p of pickups.list) radar.add(p.id, 'pickup', p.at); // (a number: nothing's made for it each tick; it's never the lock)
    if (state.navGoal) radar.add('nav', 'goal', state.navGoal);
    radarPart.range = radar.range;
    radarPart.points = radar.points(radarPart.range);
    radarPart.dpr = Math.min(2, window.devicePixelRatio || 1);
    frame.radar = radarPart;
  };
  const placeStick = () => {
    const el = props.stick?.current;
    if (!el) return;
    const st = state.stick;
    if (!st?.on) {
      el.removeAttribute('data-on');
      return;
    }
    el.setAttribute('data-on', '');
    el.style.transform = `translate3d(${st.x}px, ${st.y}px, 0)`;
    const k = Math.min(1, (Math.hypot(st.dx, st.dy) * controls().drag) / STICK);
    const a = Math.atan2(st.dy, st.dx);
    el.style.setProperty('--kx', `${(Math.cos(a) * k * 28).toFixed(1)}px`);
    el.style.setProperty('--ky', `${(Math.sin(a) * k * 28).toFixed(1)}px`);
  };
  // the overlay (the kit's, runtime/hud/flight: frame.js's record filled from
  // hudIn each frame, flightHud.js writing it where the page put its markup)
  const frame = createFrame();
  const sightLayer = createSightLayer({ parent: scene, camera }); // (the pick's mark drawn in the picture, placed by the HUD's writer)
  const flightHud = createFlightHud({ distText, layer: sightLayer });
  const hudIn = { on: false, gun: false, foot: false, ship: null, hot: false, hit: false, kill: false, static: false, rect: null, tanHalf: 1, h: 1, lock: null, lockName: '', lockText: null, bracket: undefined, lead: null, life: AIM.life, missile: null, reduced: false, incoming: null, shaken: false, hitSide: null, cands: [], mates: null, to: null, goal: null, navMin: 34, navMax: 260 };
  const toIn = { id: null, name: '', at: null }; // (the pilot flown to, among the mates' arrows)
  // The HUD's goal for the plotted course: its name, light-years and bearing, worked out when the course or the system changes (the key),
  // its `at` moved with the ship each frame. "· J" only where there's a key to press.
  const courseKeep = { key: '', goal: null };
  const finePointer = () => typeof matchMedia !== 'function' || matchMedia('(pointer: fine)').matches;
  const courseGoal = (id) => {
    const key = `${id}>${state.sys?.id}`;
    if (courseKeep.key !== key) {
      const to = systemById(id);
      courseKeep.key = key;
      courseKeep.goal = to && state.sys ? { at: [0, 0, 0], dir: courseTo(state.sys, to), name: `Course: ${to.name}${finePointer() ? ' · J' : ''}`, text: `${lightYears(state.sys, to).toLocaleString('en-US')} ly`, reach: 0, way: true } : null;
    }
    return courseKeep.goal;
  };
  const placeHud = () => {
    const root = props.hud?.current ?? null;
    if (!root) return flightHud.place(null, frame);
    const s = state.ship;
    const on = flying() && !state.crash && !props.frozen && !(state.jump && state.jump.phase !== 'align');
    const v = hudIn;
    v.on = on;
    v.gun = !state.auto && !state.jump;
    v.foot = false;
    v.ship = s;
    v.hot = state.hot;
    v.hit = state.hitMark > 0;
    v.kill = state.killMark > 0;
    v.static = false;
    v.rect = rect;
    v.tanHalf = tanHalf;
    v.h = size.h;
    const tgt = on ? state.lockTarget : null;
    v.lock = tgt;
    v.lockName = tgt ? (tgt.name ?? NAMES[tgt.kind] ?? SHIP_INFO[tgt.kind]?.name ?? tgt.kind) : '';
    v.lockText = null;
    v.bracket = undefined;
    v.lead = state.lead;
    v.quality = sight.quality(); // (how far the lead is trusted: the pip's two halves, runtime/hud/flight)
    v.life = sightIn.life;
    v.missile = state.missile;
    v.incoming = state.incoming ?? null;
    v.shaken = state.clock < (state.shakenUntil ?? -1);
    hitIn.from = state.hitFromAt == null ? null : hitFrom;
    hitIn.age = state.clock - (state.hitFromAt ?? 0);
    v.hitSide = hitIn;
    v.reduced = reduced;
    // (the ones coming at you that you can't see: any target on you, hunters, the war's, a pilot whose shots have been landing)
    v.cands = sight.cands;
    // (your allies off the screen, and the pilot you're flying to, ally or not)
    v.mates = pilots.count ? pilots.mates : null;
    v.to = null;
    if (on && pilots.count && state.auto?.pilot) {
      const at = pilots.at(state.auto.pilot);
      if (at) {
        toIn.id = state.auto.pilot;
        toIn.name = state.auto.name ?? '';
        toIn.at = at;
        v.to = toIn;
      }
    }
    // the way to go: the jump's bearing while coming round onto it, else
    // wherever the autopilot's taking you
    let goal = null;
    if (on && state.jump) goal = { at: [s.x + state.jump.dir[0] * 2000, s.y + state.jump.dir[1] * 2000, s.z + state.jump.dir[2] * 2000], name: `Jump: ${state.jump.to.name}`, text: `${lightYears(state.jump.from, state.jump.to).toLocaleString('en-US')} ly`, reach: 0, way: true };
    else if (on && state.auto) {
      const g = (state.auto.space ?? state.space).goals[state.auto.id];
      if (g) goal = { at: g.at, name: g.name ?? state.auto.name ?? '', text: null, reach: g.reach ?? g.r, way: false };
    }
    // (else the course plotted on the galaxy map: the way to jump, as the jump's own bearing, till J goes)
    else if (on && props.course && props.course !== state.sys?.id) {
      const g = courseGoal(props.course);
      if (g) {
        g.at[0] = s.x + g.dir[0] * 2000;
        g.at[1] = s.y + g.dir[1] * 2000;
        g.at[2] = s.z + g.dir[2] * 2000;
        goal = g;
      }
    }
    state.navGoal = goal ? goal.at : null;
    v.goal = goal;
    v.lost = Boolean(state.crash); // (your ship lost: the fight's down, presence.js)
    fillFlight(frame, v, toScreen);
    flightHud.place(root, frame);
  };

  // ── Being online ──
  const onNet = (e) => {
    if (e.type === 'war' || e.type === 'fight') {
      war?.onNet(e);
      return;
    }
    if (e.type === 'hit') hurt(e.damage, e.from);
    else if (e.type === 'rammed') rammedBy(e);
    else if (e.type === 'hunterHit') {
      // another pilot's bolt into one of the hunters after you
      const r = hunters?.damage(e.id, e.damage);
      if (r) {
        landed(r, popDir.set(0, 1, 0));
        if (r.down) net?.helped?.(e.from, NAMES[r.kind] ?? 'hunter');
      }
    } else if (e.type === 'downed') {
      const at = pilots.at(e.id);
      if (at) pops.hit({ point: at, normal: new THREE.Vector3(0, 1, 0), radius: 0.55 });
      if (e.by && e.by === net?.selfId) {
        state.kills += 1;
        state.killMark = 1;
        const ram = state.clock - (pilotRammedAt.get(e.id) ?? -Infinity) <= GUARD.killWindow / 1000; // (yours by your ram: said as one)
        emit({ type: 'kill', kind: 'pilot', ...(ram ? { ram } : null) });
        pay('killPilot');
        state.shake = Math.max(state.shake, felt('kill', 0));
        feel.hitstop(HITSTOP.kill);
      }
    }
    ctx.invalidate();
  };
  const setNet = (client) => {
    if (client === net) return;
    netOff?.();
    net = client ?? null;
    netOff = net?.on(onNet) ?? null;
    war?.setNet(net);
  };

  // the hunters a system's side meets, made ahead (a pack arriving shouldn't stall a frame)
  const idle = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 60));
  const stocked = new Set();
  const stockUp = () => {
    const f = state.effects?.garrison ?? state.sys?.faction;
    if (reduced || !f || stocked.has(f) || !warmed) return;
    stocked.add(f);
    const want = Object.entries(AHEAD[f] ?? {});
    const next = () => {
      if (disposed) return;
      const job = want.find(([k, n]) => fleet.stocked(k) < n && !fleet.loaded(k) && fleet.builds(k));
      if (!job) return;
      const model = buildGalaxyShip(job[0]);
      singlePass(model.group);
      fleet.stock(job[0], model);
      idle(next);
    };
    idle(next);
  };

  // ── Frames ──
  const t0 = performance.now();
  const sunWorld = new THREE.Vector3();
  const toShip = new THREE.Vector3();
  const keyWay = new THREE.Vector3(); // (the way to the key, for the trace: eclipse.js)
  let first = true;
  let lastNow = 0;
  let lastFrame = 0; // (the wall clock at the last frame: the catch-up)
  // (`unseen`: a beat under a cover that hides the page whole, which the runtime says nobody sees (runtime.js):
  // stepped, its picture left out, as the universe map does)
  function render(ms, now, unseen = false) {
    if (import.meta.env.DEV) {
      // (the gap between this frame and the last, as the page saw it: a tab that was hidden shows as one long frame)
      if (lastNow) longest = Math.max(longest, now - lastNow);
      lastNow = now;
    }
    // (the map open in 3D: the holotable's drawn instead, and the flight waits)
    const held = holo.frame(ms, now, props.holo, size);
    if (held !== null) {
      hullShadow.sleep();
      return held;
    }
    // what's sized in screen pixels follows the ratio the scene is drawn at
    // (the runtime's quality softens it: ./drawnAt.js), and the planets'
    // detail follows the sharpness
    followDrawn();
    const wanted = capDetail ? 0 : post.sharpness;
    if (Math.abs(wanted - detail) >= 0.05) {
      detail = wanted;
      state.world?.setDetail(detail);
    }
    // (the frame as the game runs it: slowed through a hitstop; and how far its time is behind the wall clock's, which the
    // ship's step keeps up with on a slow device, as the universe map's: handling.js's catchUp)
    const dt = feel.step(ms / 1000);
    state.catchUp = catchUp(ms, lastFrame ? now - lastFrame : ms);
    lastFrame = now;
    const t = reduced ? 0 : (now - t0) / 1000;
    const wt = wall();
    if (!flying() && props.ship) setShip(props.ship);
    if (!state.ship && state.kind && state.sys && comeOut) {
      // a new pilot: out of hyperspace into the system you asked for, or,
      // just taken off from its planet (pages/GalaxySurface.jsx), climbing
      // away from it out of its air
      const launched = takeOff(state.sys);
      const a = launched ?? arrival(state.sys, null, Math.random, camera.aspect);
      if (!launched) {
        hangGate(a, Boolean(comeIn)); // (come out of the gate, it's behind you)
        gateArrive();
      }
      state.ship = { ...spawn(null, a), speed: reduced ? 0 : launched ? 30 : 46, pitch: launched ? 0.25 : 0 };
      camQOn = false;
      if (launched) emit({ type: 'launch' });
      else if (!reduced) {
        // (out of the gate's crossing the overlay has played the drop out of hyperspace: no lens kick of
        // the page's own, so the ship it hands over is the size it was; only the rush eased off)
        state.jump = { to: state.sys, from: null, phase: 'exit', age: 0, dir: [0, 0, -1], dur: 0, built: true, dressed: true, ready: true, crossed: Boolean(comeIn) };
      }
    }
    let moving = false;
    fightSteps(dt, state.catchUp, sightStep); // (this frame's fight, as adventure() will step it: the sight's lead is taken from where it carries the lock)
    if (state.dive && flying()) moving = stepDive(dt, t);
    else if (flying() && !props.frozen) moving = fly(dt, t);
    // (a frame the ship didn't fly, landed, on foot, put away: the missile lock lets go, and its note with it)
    if (state.missile.flew) state.missile.flew = false;
    else {
      state.incoming = null; // (and no missile's warning)
      if (state.missile.state !== 'none') {
        stepMissileLock(state.missile, null, 0);
        missileLockSound(LOCK_QUIET, true);
      }
    }
    if (!flying() || state.dive || props.frozen || state.crash) scraper?.set(0); // (no rasp but while it flies and scrapes)
    if (flying()) follow(dt);

    // the camera: behind the ship or in it, or watching a crash
    if (flying()) {
      const to = state.crash && !state.crash.back ? crashView() : jumpRun.view(seatView(), { first: state.cabK >= 0.5 }); // (a launch from behind: the camera stays, universe/jumpRun.js)
      let v = to;
      if (blendTo.k < 1) {
        blendTo.k = Math.min(1, blendTo.k + dt / blendTo.dur);
        const k = blendTo.k * blendTo.k * (3 - 2 * blendTo.k);
        viewBlend.target.copy(blendTo.from.target).lerp(to.target, k);
        viewBlend.quat.copy(blendTo.from.quat).slerp(to.quat, k);
        const da = Math.max(1e-4, blendTo.from.dist);
        const db = Math.max(1e-4, to.dist);
        viewBlend.dist = Math.exp(Math.log(da) + (Math.log(db) - Math.log(da)) * k);
        v = viewBlend;
      }
      view = v;
      applyView(v);
    } else {
      // no ship yet: looking at the planet from a way off
      const r = state.sys?.body?.r ?? 40;
      camera.position.set(r * 1.6, r * 0.7, r * 3.4);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
    }
    // into the cockpit and out of it (lib/flight/seatSwap.js): the camera
    // closes on the hull, the picture dims and blurs outward, the cockpit takes
    // the ship's place at the darkest frame, and the light comes back on you
    // sitting down. A cockpit still being built is waited for behind the ship
    // a moment, so the swap plays whole; and only your own V plays the way
    // out: a crash or a dive takes the camera off at once, the cockpit with it
    // (a view on its way from somewhere else, a respawn's, gets there before you sit down)
    const seatSwaps = flying() && !state.crash && !state.dive;
    const seatAsked = seatSwaps && seatFor(state.kind, state.view) === 'cockpit' && (state.cabK > 0 || blendTo.k >= 1);
    if (!seatAsked || state.cabK > 0) state.boardAt = null;
    else if (state.boardAt === null) state.boardAt = now;
    const cabWant = seatAsked && (state.cabK > 0 || boardNow({ ready: cabReady(), waitedMs: now - state.boardAt, reduced })) ? 1 : 0;
    const cabWas = state.cabK;
    const blinkWas = state.cabB;
    state.cabWant = cabWant;
    state.cabK = seatHold ?? (seatSwaps ? stepSeat(state.cabK, cabWant, dt, { reduced }) : 0);
    state.cabB = stepBlink(state.cabB, dt, { reduced });
    state.cabLean = stepLean(state.cabLean, state.boardAt !== null || (cabWant === 1 && state.cabK < 1), dt, { reduced });
    seat = seatLook(state.cabK, cabWant);
    if (flying() && !state.crash) state.model.group.visible = !seat.inside && !(state.jump?.phase === 'tunnel' && state.view === 'cockpit');
    seatLight = seat.light * blinkLook(state.cabB).light;
    const showCab = Boolean(cabReady() && flying() && seat.inside && !state.crash && blinkLook(state.cabB).shown);
    if (showCab && state.ship) {
      const s = state.ship;
      const longAccel = dt > 1e-4 ? (s.speed - cabPrevSpeed) / dt : 0;
      cabPrevSpeed = s.speed;
      let lockAngle = Infinity;
      if (state.lockTarget?.at) {
        const at = state.lockTarget.at;
        camP.set(at.x - s.x, at.y - s.y, at.z - s.z).applyQuaternion(orientOf(s, headQ).invert());
        lockAngle = Math.atan2(Math.hypot(camP.x, camP.y), -camP.z);
      }
      const firing = Boolean(state.keys.fire || state.fireBtn || state.pad?.fire || state.mouseFire || autoWants());
      cockpitFeel.step({
        rate: s.rate || 0,
        tipRate: s.tipRate || 0,
        accel: longAccel,
        boost: clamp01(state.streak || 0),
        turnRef: SHIP.turn,
        pitchRef: SHIP.pitch,
        accelRef: SHIP.accel * 2,
        firing,
        lockAngle,
        reduced,
        shake: feelSettings().shake,
      }, dt);
      camera.rotateY(cab.look.yaw + cockpitFeel.out.yaw);
      camera.rotateX(cab.look.pitch + cockpitFeel.out.pitch);
      camera.updateMatrixWorld();
    } else {
      cabPrevSpeed = state.ship?.speed ?? 0;
      cockpitFeel.reset();
    }
    const baseWant = flying() && seat.inside ? cabFov() : FOV;
    state.fovBase += (baseWant - state.fovBase) * (reduced ? 1 : 1 - Math.exp(-dt * 5));
    const spool = state.jump && state.jump.phase !== 'align' ? 1 : 0;
    // (and going in after the ship into a black hole, it widens as it goes; breaking free of one, its own: escape.js)
    const plunging = state.crash?.swallow ? plungeAt(state.crash.age) : 0;
    const fov = state.fovBase + (state.dive ? 34 * diveAt(state.dive, state.dive.age).k ** 2 : 0) + (reduced || !flying() ? 0 : lensOf({ kick: state.kick, esc: state.escFov, plunge: plunging }) + 14 * spool * (jumpRun.launching && state.jump?.phase === 'spool' ? jumpRun.look.fov / 14 : state.jump?.phase === 'spool' ? clamp01(state.jump.age / JUMP.spool) : state.jump?.phase === 'tunnel' ? 1 : state.jump?.crossed ? 0 : 1 - clamp01((state.jump?.age ?? 0) / JUMP.exit)));
    if (Math.abs(camera.fov - fov) > 0.005) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      tanHalf = Math.tan((fov * Math.PI) / 360);
    }
    state.kick = fadeKick(state.kick, dt);
    // every shake asked for this frame, as the feel's trauma (held at least
    // that: the map's shakes were a floor, held while a thing goes on)
    if (state.shake > 0) shakeAtLeast(feel, state.shake);
    state.shake = 0;
    const shakeScale = flying() && !seat.inside ? hullSize() * (state.model?.chase?.reach ?? 1) : 1;
    feel.setBaseFov(fov);
    feel.update(dt, camera, shakeScale);
    camera.updateMatrixWorld();
    const kicked = kick.step(dt); // (a hit's kick, after the shake, in degrees: lib/feel/kick.js)
    if (kicked.yaw || kicked.pitch) camera.rotateY(-kicked.yaw * THREE.MathUtils.DEG2RAD).rotateX(kicked.pitch * THREE.MathUtils.DEG2RAD).updateMatrixWorld();
    if (!flying() || state.crash || state.dive?.done) exhaust.set(0, 0, 0);
    exhaust.update(dt, t, camera);
    engines.update(t, camera, size.h * post.ratio);
    tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    if (state.flare > 1) {
      state.flare = fadeFlare(state.flare, dt);
      post.flare(flareShown(state.flare, Boolean(war?.on || hunters?.active))); // (held lower in a fight, as on every map: speedLook.js)
    }

    // the system: its moment playing out, its light
    const world = state.world;
    let worldBusy = false;
    if (world) {
      worldBusy = world.update(wt, dt, camera, state.ship);
      const evs = world.events;
      while (evs.length) {
        const e = evs.shift();
        if (!state.jump) emit(e);
      }
      // in the planet's shadow, the sun's gone
      let eclipse = 1;
      if (world.body && state.ship) {
        sunWorld.copy(world.sunLights[0].dir);
        toShip.set(state.ship.x, state.ship.y, state.ship.z);
        const along = toShip.dot(sunWorld);
        const off = toShip.addScaledVector(sunWorld, -along).length();
        const r = world.body.radius ?? 40;
        if (along < 0) eclipse = clamp01((off - r * 0.97) / (r * 0.08));
      }
      state.eclipse += (eclipse - state.eclipse) * clamp01(dt * 4);
      const light = state.eclipse;
      keys[0].intensity = GALAXY_KEY_BASE * light;
      keys[1].intensity = world.sunLights[1] ? 1.1 * light : 0;
      ambient.intensity = GALAXY_KEY_BASE * SPACE_LIGHTING.starlightFillRatio * (0.4 + 0.6 * light);
      if (world.body && state.sys) {
        const px = state.ship ? state.ship.x : camera.position.x;
        const py = state.ship ? state.ship.y : camera.position.y;
        const pz = state.ship ? state.ship.z : camera.position.z;
        const dist = Math.hypot(px, py, pz) || 1;
        const shine = computeDiskPlanetShine({
          archetype: resolvePlanetArchetype(state.sys),
          toPlanet: [-px / dist, -py / dist, -pz / dist],
          sunDir: world.sunLights[0].dir.toArray(),
          distance: dist,
          radius: world.body.radius ?? 40,
          keyIntensity: GALAXY_KEY_BASE,
          ringBoost: state.sys.body?.rings || state.sys.parent ? 0.8 : 0,
        });
        planetShine.position.set(shine.fromPlanet[0], shine.fromPlanet[1], shine.fromPlanet[2]);
        planetShine.color.setRGB(shine.color[0], shine.color[1], shine.color[2]);
        planetShine.groundColor.setRGB(0, 0, 0);
        planetShine.intensity = shine.intensity;
      } else {
        planetShine.intensity = 0;
      }
      // (and a point at a time on the hulls hullShadow.js teaches: the planet and its moons traced against the
      // sun's disc from each lit point, the key the ship's shadow took given back on them, eclipse.js)
      if (state.ship) {
        keyWay.subVectors(keys[0].position, keys[0].target.position).normalize();
        const trace = traceOf({ solids: world.solids, sunDir: world.sunLights[0].dir.toArray(), sunSize: world.sunLights[0].size, ship: [state.ship.x, state.ship.y, state.ship.z], most: castersFor(device().detail) });
        writeTrace(TRACED, trace, camera, keyWay.toArray(), keyFix([light, light, light]));
      } else TRACED.uSlTrace.value.set(0, 0);
    }
    const inTunnel = state.jump?.phase === 'tunnel';
    // (inside a level's area of its own, Kamino's storm, its dome is the sky: the galaxy's hidden)
    state.enclosed = Boolean(war?.enclosed?.(camera.position));
    sky.group.visible = !inTunnel && !state.enclosed;
    // (seen: the page has the galaxy up, uncovered by its veil, and no jump's tunnel held over it: the gate's arrival waits for it)
    const seen = props.live !== false && state.shown && !props.frozen && !document.hidden && !jumpHeld();
    homeGate.update(t, reduced ? 0 : dt, camera, !inTunnel && !state.enclosed, seen);
    if (state.enclosed || areaLook?.on) {
      if (state.enclosed) planetShine.intensity = 0;
      areaLook ??= createAreaLook({ scene, renderer, post, keys, ambient, url: assetUrl });
      areaLook.apply(state.enclosed ? war.area : null, camera);
    }
    if (state.aim && (!flying() || state.crash || state.jump || props.frozen)) aimAt(null);
    sky.focus(state.jump?.phase === 'align' ? state.jump.to.id : (state.aim?.id ?? null));
    sky.update(camera, t, { live: !reduced });
    if (skyStreaks) {
      skyStreaks.group.visible = !inTunnel && !state.enclosed;
      skyStreaks.update(dt);
    }
    models.update(t);
    bolts.update(dt);
    flashes.update(dt);
    struck.update(dt);
    speedFx.update(dt, speedFeel.look, { shown: flying() && !state.jump, velocity: travelVelocity, space: scene, camera }); // (none through a jump: the site's own is over it; poured toward where it's going)
    // (both, every frame: a portal's way in is the one and its way out the other, playing at once)
    const crashBusy = crashFx.update(dt, camera);
    const fxBusy = pops.update(dt, camera) || crashBusy;
    const adventuring = adventure(dt, t);
    const rounding = flyRounds(dt);
    const shooting = moveBolts(dt) || rounding;
    armory?.update(dt);
    // the speed: dust streaming past, the picture rushing out from the ship
    dustAmount = dustToward(dustAmount, state.ship?.speed ?? 0, !reduced && flying() && !inTunnel, dt, speedFeel.look.cruise);
    dust.update(camera.position, dustAmount, post.ratio);
    // (as much as the visitor's Flight motion blur says, as the universe map's: lib/videoLook.js's flightBlur)
    const flightBlur = !reduced && flying() ? video.flightBlur : 0;
    const rush = flightBlur * Math.max(rushOf(speedFeel.look), state.jump?.phase === 'spool' ? (jumpRun.launching ? jumpRun.k : clamp01(state.jump.age / JUMP.spool)) : 0);
    rushFrom(post, rush, { seat: seat.inside, ship: state.model?.group, camera, heading: speedFx.heading, least: seat.rush * flightBlur });
    hazeFrom(post, exhaust.plume, { camera, space: scene, t, shown: !reduced && flying() && !seat.inside }); // (the Engine burn's heat behind it)
    // (dimmed between the seats: the galaxy sets no exposure of its own)
    const lit = seatLight * film.now().exposure; // (dimmed between the seats, and a hull hit's dip: lib/feel/film.js)
    if (lit !== seatLit) post.exposure((seatLit = lit));
    // the edges' red and blue apart with the rush and a hit, as the universe map's (none at rest)
    post.aberration(flying() ? aberrationFor({ rush, hit: reduced ? 0 : state.hurt, tier, base: 0 }) * video.aberration : 0);
    if (state.hitMark > 0) state.hitMark = Math.max(0, state.hitMark - dt * 4);
    if (state.killMark > 0) state.killMark = Math.max(0, state.killMark - dt / 0.35);
    // the other pilots in this system
    if (net) {
      const s = flying() ? state.ship : null;
      // (hidden too while the page says you're somewhere you've not got to yet:
      // the pilots there would see you where you are, in the wrong system)
      const elsewhere = Boolean(props.system && state.sys && props.system !== state.sys.id);
      net.pose(s, { hidden: Boolean(state.crash || (state.jump && state.jump.phase !== 'align') || props.frozen || elsewhere || powers.hidden), boost: boostingAt(state.streak), safe: state.clock < state.safeUntil, shield: state.shield });
      net.pack?.(() => (s && !state.crash && !state.jump && !props.frozen && !elsewhere ? (hunters?.wire() ?? []) : []));
    }
    const piloting = pilots.update(dt, now, net, { project: toScreen, tags: props.tags?.current ?? null, locked: state.lockTarget?.peer ?? null, me: flying() ? state.ship : null, factions: net?.factions ?? null });
    placeHud();
    placeLabels();
    placeStars();
    if (showCab) cabFrame(dt, t);
    post.overlay(showCab ? cab.scene : null, camIn);
    // (the shade follows the suns through an eclipse; what's come in since, taken on now and then)
    house.follow({ adopt: houseFrames++ % 30 === 0 });
    // the system's black hole: its light traced round it close in, its meshes giving way (holeDraw.js)
    holeDraw.frame(camera, t, { shown: Boolean(state.world?.group.visible), reduced });
    // Fit after the ships and camera have moved. A hidden ship in the
    // cockpit still sees the shadow on a capital beside it.
    if (world?.group.visible && flying() && !inTunnel && !state.crash && !state.dive?.done) hullShadow.frame(camera, state.model?.group, models.slots, world.sunLights?.[0]?.size);
    else hullShadow.sleep();
    renderer.info.reset();
    // (not on a beat nobody sees, three in four under a jump's or a crossing's whole cover; its first frame always)
    if (first || !unseen) post.render(size.w, size.h);
    // a face of the live sky, from the ship as it was just drawn (none inside a level's own area, whose look owns
    // the environment, nor through a jump's tunnel, nor once the scene has been told to give up quality)
    const mirrored = liveSky.step(dt, {
      ready: Boolean(envOf) && sky.group.visible && !areaLook?.on && !capDetail,
      at: state.model?.group.position ?? camera.position,
      hide: [state.model?.group, dust.points, engines.mesh, engines.flames, ...(exhaust.meshes ?? []), exhaust.sparks?.mesh, speedFx.group],
    });
    if (mirrored) {
      // (the cached stand-in stays managed by iblRig and is released on dispose)
      scene.environment = mirrored;
      env = null;
    }
    if (first) {
      first = false;
      emit({ type: 'ready' });
    }
    if (props.frozen) return Boolean(state.crash?.through || (state.dive && !state.dive.done));
    return !reduced || moving || shooting || fxBusy || worldBusy || adventuring || piloting || speedFx.busy || bolts.busy || flashes.busy || powers.busy || net?.peers.size > 0 || Boolean(state.model?.modules?.easing) || cabWas !== state.cabK || blinkWas !== state.cabB || state.boardAt !== null || state.cabLean > 0 || state.kick > 0 || state.flare > 1 || state.hitMark > 0 || state.killMark > 0 || state.clock - (state.hitFromAt ?? -Infinity) < HIT_ARC || state.clock < (state.shakenUntil ?? -1) || Boolean(state.stick?.on || state.point || state.jump || state.pad); // (the reticle's marks, a hit's arc and the shaken word fade out on a resting map: lane 2's slice 7)
  }
  let dustAmount = 0;
  const cabFrame = (dt, t) => {
    const s = state.ship;
    const look = cab.look;
    let wantYaw = 0;
    if (state.lockTarget) {
      const at = state.lockTarget.at;
      camP.set(at.x - s.x, at.y - s.y, at.z - s.z).applyQuaternion(orientOf(s, headQ).invert());
      wantYaw += clamp(Math.atan2(-camP.x, -camP.z) * 0.2, -0.16, 0.16);
    }
    const settleEase = 1 - seat.settle;
    const k = 1 - Math.exp(-dt * 4);
    look.yaw += (wantYaw * settleEase - look.yaw) * k;
    // (your eyes rest a little down the cockpit's own look, on the controls and the space past them)
    const rest = cab.built.rest?.[1] ?? 0;
    const share = cab.built.restShare ?? REST_PITCH;
    look.pitch += (rest * share * settleEase - look.pitch) * k;
    camIn.projectionMatrix.copy(camera.projectionMatrix);
    camIn.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    const sway = reduced || feelSettings().shake === 0 ? 0 : 1;
    camIn.rotation.set(
      look.pitch + cockpitFeel.out.pitch + cab.toe[1] + sway * Math.sin(t * 0.7) * 0.003,
      look.yaw + cockpitFeel.out.yaw + cab.toe[0] + sway * Math.sin(t * 0.43) * 0.004,
      0,
    );
    // the controls go where you're flying it (seatControls.js), and your head settles into the seat as the swap ends
    cab.built.update(dt, t, { launching: false, t: 0, phase: null, throttle: 0, plan: cab.plan, look, fly: seatControls(s, SHIP, cabFly) });
    const cabLit = shipLight({ key: keys[0].position, keyColour: keys[0].color, keyIntensity: keys[0].intensity,
      fill: keys[1].position, fillColour: keys[1].color, fillIntensity: keys[1].intensity }, s);
    cab.built.applyLight?.({
      ...cabLit,
      shield: state.shield,
      boost: state.streak,
      hit: state.clock - state.hitAt,
      jump: state.jump?.phase === 'tunnel' ? 1 : 0,
      t, dt,
    });
    // and what its metal and glass reflect, taken again a face a frame when the light's moved
    const got = cab.probe?.step({ sky: cabSky, cabin: cab.scene, eye: camIn.position, key: cabLit.key.dir, at: state.clock, env: scene.environment, ship: s });
    if (got) cab.scene.environment = got;
    if (cab.built.eyeAt) cab.built.eyeAt(camIn.position);
    else camIn.position.set(...cab.built.eye);
    camIn.position.x += cockpitFeel.out.x;
    camIn.position.y += SIT.up * seat.settle + cockpitFeel.out.y;
    camIn.position.z += SIT.back * seat.settle + cockpitFeel.out.z;
    camIn.updateMatrixWorld();
  };

  // ── Keys ──
  const held = new Set(); // the flight keys down now
  // (a key read by its place, through the visitor's hands: lib/input, the hands' design)
  const hands = bindingsOf('flight', loadHands(globalThis.localStorage));
  const keyOf = (e) => {
    legends.learn(e); // (the visitor's own legend for that place, for the prompts: lib/input/legend.js)
    return pressOf('flight', hands, e.code, e.key) ?? '';
  };
  const onKeyDown = (e) => {
    setPadInUse(false); // (the keys again: the HUD and the help name them)
    if (!flying() || props.frozen || e.metaKey || e.ctrlKey || e.altKey) return;
    if (typeof e.key !== 'string') return; // (an autofill's keydown has none)
    const el = e.target;
    const key = keyOf(e);
    if (!keyFlies(el, key)) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    const onControl = el instanceof HTMLElement && el !== document.body && el.closest('button, a, [role="button"], [tabindex]:not([tabindex="-1"])');
    if (key === 'm') {
      e.preventDefault();
      if (!e.repeat) emit({ type: 'map' }); // (a held M closed the map once; its repeats mustn't open it again)
      return;
    }
    if (key === 'j') {
      e.preventDefault();
      heard();
      jumpKey();
      return;
    }
    if (key === 'v') {
      e.preventDefault();
      heard();
      setSeat(state.seat === 'cockpit' ? 'chase' : 'cockpit');
      return;
    }
    if (key === 'f') {
      e.preventDefault();
      heard();
      if (!e.repeat) fire();
      state.keys.fire = true;
      ctx.invalidate();
      return;
    }
    if (key === 'q' || (key === 't' && e.shiftKey)) {
      // the target before, round the nose (Q, or Shift+T)
      e.preventDefault();
      heard();
      state.cycle = -1;
      ctx.invalidate();
      return;
    }
    if (key === 't') {
      // T: a tap the next target round the nose, on its release; held, what's on you (controls.js's createTargetButton)
      e.preventDefault();
      targetKey.down(e.timeStamp);
      return;
    }
    if (key === 'g' || key === 'x') {
      e.preventDefault();
      if (!e.repeat) power(key === 'g' ? 'primary' : 'ultimate');
      return;
    }
    if (aids.key(key, e.repeat)) return e.preventDefault(), heard(); // (4 and 5: a fight's aids, aids.js)
    if (key === 'r' || key === '1' || key === '2' || key === '3') {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      pickWeapon(key === 'r' ? (e.shiftKey ? 'back' : 'next') : Number(key) - 1);
      return;
    }
    if (key === 'n') {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      toggleAutoFire();
      return;
    }
    if (key === 'y') {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      triggerCountermeasure();
      return;
    }
    if (key === ']') {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      triggerSubtarget(e.shiftKey ? -1 : 1);
      return;
    }
    if (key === '6') {
      e.preventDefault();
      if (e.repeat) return;
      heard();
      triggerWingOrder();
      return;
    }
    // the way home: U flies you into the gate from anywhere in the system, E beside it
    if (key === 'u') {
      e.preventDefault();
      homeKey.down(e.timeStamp); // (held: lib/input/holdButton.js)
      return;
    }
    if ((key === 'e' || (key === 'enter' && !onControl)) && state.at === HOME_GATE.id) {
      e.preventDefault();
      if (!e.repeat) goTo(HOME_GATE.id);
      return;
    }
    if ((key === 'e' || (key === 'enter' && !onControl)) && state.at) {
      e.preventDefault();
      emit({ type: 'action', id: state.at });
      return;
    }
    const k = KEYS[key];
    // (the arrows and Space fly even with a button focused, as on the universe
    // map, unless the control took them itself; Enter is the button's)
    if (!k || e.defaultPrevented) return;
    e.preventDefault();
    heard();
    if (k !== 'boost') takeover();
    held.add(key);
    state.keys[k] = true;
    if (k === 'boost' && !e.repeat) boostHold.press(); // (a tap between two frames still flips a toggle: lib/input/toggle.js)
    ctx.invalidate();
  };
  // (two keys to one control, Space and Shift to the boost: letting go of
  // one mustn't let go of the other's hold)
  const onKeyUp = (e) => {
    if (typeof e.key !== 'string') return;
    const key = keyOf(e);
    if (key === 't') targetKey.up(e.timeStamp); // (T let go: a tap's next target, unless held to what's on you)
    if (key === 'u') homeKey.up(e.timeStamp); // (U let go: a tap says to hold it)
    held.delete(key);
    const k = KEYS[key];
    if (!k) return;
    let still = false;
    for (const h of held) if (KEYS[h] === k) still = true;
    state.keys[k] = still;
  };
  const onBlur = () => {
    targetKey.cancel();
    state.pad = null;
    held.clear();
    state.keys = {};
    handsOff();
    state.boostBtn = false;
    state.climbBtn = 0;
    state.strafeBtn = 0;
    state.fireBtn = false;
  };
  // While a controller's plugged in, a timer looks at it (PAD_POLL ms, drawing nothing): it hears Start, the
  // flight menu's, opened and shut, since the menu holds the scene and no frame reads it then
  const PAD_POLL = 100;
  let padPoll = null;
  let pollBefore = null;
  const pollOut = [];
  const stopPadPoll = () => {
    if (padPoll) clearInterval(padPoll);
    padPoll = null;
  };
  const onPad = () => {
    if (padPoll) return;
    padPoll = setInterval(() => {
      const r = readPad();
      for (const does of padPresses(r, pollBefore, pollOut, GALAXY_PRESSES)) {
        if (does === 'menu') emit({ type: 'menu' });
      }
      pollBefore = r;
      // (while the menu holds the map, the flight's last reading kept up: what's still down as it shuts, the B or
      // the A that shut it, isn't a press to the flight; B backing out of the menu is the page's controller focus's,
      // games/PadNavigation.jsx: its Escape to the menu, a sub-page first)
      if (props.frozen) padBefore = r;
      if (padActive(r) && !props.frozen) ctx.invalidate();
    }, PAD_POLL);
  };
  const onPadGone = () => {
    if (!readPad()) stopPadPoll();
  };
  const onHidden = () => {
    syncJumpPause();
    if (document.hidden) missileLockSound(LOCK_QUIET, true); // (no frames while hidden: the held note mustn't ring on)
    engine?.set({ speed: 0, on: !document.hidden && state.shown });
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('gamepadconnected', onPad);
  window.addEventListener('gamepaddisconnected', onPadGone);
  if (readPad()) onPad(); // (one plugged in already)

  // ── Pointer: a drag steers; a tap on a hunter locks on, on something here flies you there ──
  const localXY = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const tapped = { x: 0, y: 0, z: 0 }; // (a tap's projection, kept)
  const pickGoal = (px, py) => {
    let best = null;
    for (const g of state.world?.goals ?? []) {
      toScreen(g.at[0], g.at[1], g.at[2], tapped);
      if (tapped.z <= 0.5) continue;
      const r = ((g.reach ?? g.r) / (tapped.z * tanHalf)) * (size.h / 2);
      const d = Math.hypot(px - tapped.x, py - tapped.y);
      if (d <= Math.max(Math.min(r * 0.6, 200), 22) && (!best || tapped.z < best.z)) best = { id: g.id, z: tapped.z };
    }
    return best?.id ?? null;
  };
  const goTo = (id) => {
    const s = state.ship;
    const g = state.space?.goals[id];
    if (!s || !g || state.crash || state.jump || state.dive || props.frozen) return false;
    if (state.at === id && !g.into) return false;
    heard();
    // (the gate home is flown into, to its middle: homeGate.js; anything else parked beside, clear of the big ships here now too)
    state.auto = { id, park: g.into ? intoGate(g, s) : parkBy(g, [s.x, s.y, s.z], solidsNow.length ? solidsNow : state.space.solids) };
    state.view = state.seat;
    state.lastInput = performance.now();
    if (!state.flown) {
      state.flown = true;
      emit({ type: 'launch' });
    }
    retarget(700);
    ctx.invalidate();
    return true;
  };
  // Flying to another pilot in this system (the roster's “Fly to”, through
  // the page): their goal, `pilot:<id>`, is a park behind them while
  // they're flying here in sight (pilots.js's pose), worked out again every
  // REAIM_MS as they move (chasePilot, each frame). False if they aren't
  const flyTo = (id) => {
    const s = state.ship;
    const pose = typeof id === 'string' ? pilots.pose(id) : null;
    const park = parkBehind(pose);
    if (!s || !park || !state.space || state.crash || state.jump || state.dive || props.frozen) return false;
    heard();
    state.auto = { id: `pilot:${id}`, park, pilot: id, name: pose.name, space: pilotSpace(state.space, id, pose), reaimAt: performance.now() + REAIM_MS };
    state.view = state.seat;
    state.lastInput = performance.now();
    if (!state.flown) {
      state.flown = true;
      emit({ type: 'launch' });
    }
    retarget(700);
    ctx.invalidate();
    return true;
  };
  // the trip given up before it's there (the stick taken back, Escape): the
  // page hears, for a trip to a pilot, so its follow is done
  const dropAuto = () => {
    const a = state.auto;
    state.auto = null;
    if (a?.pilot) emit({ type: 'arrived', id: a.id, done: false });
  };
  // each frame of a trip to a pilot, before the autopilot flies it: there
  // once within reach of them, or over if they're gone (offline, hidden,
  // off to another system), the autopilot off and their goal with it; else
  // re-aimed at where they are now, every REAIM_MS. The page notes it
  const chasePilot = () => {
    const a = state.auto;
    if (!a?.pilot) return;
    const pose = pilots.pose(a.pilot);
    const park = parkBehind(pose);
    if (!park) {
      state.auto = null;
      emit({ type: 'lost', id: a.id, name: a.name ?? null });
      return;
    }
    if (reached(state.ship, pose)) {
      state.auto = null;
      emit({ type: 'arrived', id: a.id, done: true, name: a.name ?? null });
      return;
    }
    const now = performance.now();
    if (now < a.reaimAt) return;
    a.reaimAt = now + REAIM_MS;
    a.park = park;
    a.space = pilotSpace(state.space, a.pilot, pose);
  };
  // (on a laptop a drag doesn't steer: dragSteers in universe/controls.js)
  const steersByDrag = dragSteers();
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (state.drag || props.frozen) return;
    const [x, y] = localXY(e);
    capturePointer(e, canvas);
    heard();
    const combatFire = e.pointerType === 'mouse' && e.button === 0 && combatCanAim() && !pickGoal(x, y);
    if (combatFire) state.mouseFire = true;
    state.drag = { id: e.pointerId, x, y, px: x, py: y, moved: 0, combatFire };
    ctx.invalidate();
  };
  const onMove = (e) => {
    const [x, y] = localXY(e);
    const d = state.drag;
    if (!d || d.id !== e.pointerId) {
      if (e.pointerType === 'mouse') {
        hoverAim = combatCanAim() ? cursorSteer(x, y, rect.w, rect.h, { invert: controls().invert, cx: rect.x + rect.w * 0.5, cy: rect.y + rect.h * 0.5 }) : null;
        if (hoverAim?.active) ctx.invalidate();
      }
      return;
    }
    d.moved = Math.max(d.moved, Math.hypot(x - d.x, y - d.y));
    if (d.moved < DRAG || !flying()) return;
    if (steersByDrag) {
      if (!state.stick) takeover();
      state.stick = { id: e.pointerId, x: d.x, y: d.y, dx: x - d.x, dy: y - d.y, on: true, pointer: e.pointerType };
      placeStick();
    } else {
      // a mouse drag points the nose (universe/controls.js's pointBy: it comes round by the angle the pointer moved),
      // while the hand has the ship: a brush of the trackpad ends no trip and calls off no jump
      const [px, py] = [d.px, d.py];
      d.px = x;
      d.py = y;
      if (!dragAims(e.pointerType) || state.auto || state.jump || state.crash || state.dive || props.frozen) return;
      if (!state.point) takeover();
      state.point = pointBy(state.point, x - px, y - py, (2 * tanHalf) / size.h, controls());
    }
    ctx.invalidate();
  };
  const endDrag = () => {
    state.drag = null;
    state.stick = null;
    state.mouseFire = false;
    if (state.point) state.point.held = false; // (let go: it finishes the turn)
    placeStick();
  };
  const onUp = (e) => {
    const d = state.drag;
    if (!d || d.id !== e.pointerId) return;
    endDrag();
    if (d.moved < DRAG && flying()) {
      const [x, y] = localXY(e);
      const hid = sight.pickAt(x, y, toScreen); // (any target under the point, or near it: the sight's)
      if (hid !== null) state.lock = { id: hid, out: 0, manual: true };
      else {
        const gid = pickGoal(x, y);
        if (gid) goTo(gid);
      }
    }
    ctx.invalidate();
  };
  const onCancel = (e) => {
    if (state.drag?.id !== e.pointerId) return;
    endDrag();
    ctx.invalidate();
  };
  const onLeave = (e) => {
    if (e.pointerType !== 'mouse' || state.drag) return;
    hoverAim = null;
    state.mouseFire = false;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('pointerleave', onLeave);

  // ── Start: the system asked for, every shader made before the first frame ──
  const start = systemById(props.system) ?? systemById('tatooine');
  // (the sky's bake shader, the one big one, starts linking now and the first bake waits for it, so that no bake after waits for a link, a jump's least of all)
  const prepared = sky.prepare();
  const built = enter(start);
  const dressed = prepared.then(() => {
    if (!disposed) dressSystem(start);
  });
  setSkills(props.skillFx, props.powerPicks);
  setShip(props.ship ?? null);
  setCores(props.tiers);
  setNet(props.net);
  war?.prepare();
  const spares = new THREE.Group();
  spares.visible = false;
  const stock = [];
  if (!reduced) {
    for (const k of Object.values(AHEAD[start.faction] ?? {}).length ? Object.keys(AHEAD[start.faction]) : []) {
      if (!fleet.builds(k)) continue;
      const made = buildGalaxyShip(k);
      spares.add(made.group);
      stock.push([k, made]);
    }
  }
  scene.add(spares);
  // (each counted on the veil's first stage as it's done: prepare)
  const readyParts = [built, dressed, warm(scene), post.composer ? precompilePasses(renderer, post.composer, camera) : null, post.precompileFinish?.(camera)];
  const ready = Promise.all(readyParts).then(() => {
    scene.remove(spares);
    if (disposed) return;
    for (const [k, model] of stock) fleet.stock(k, model);
    warmed = true;
    stocked.add(start.faction);
    stockUp();
  });

  if (import.meta.env.DEV) {
    window.__galaxy = () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      system: state.sys?.id,
      ship: state.ship && { ...state.ship },
      jump: state.jump && { to: state.jump.to.id, phase: state.jump.phase, age: +state.jump.age.toFixed(2) },
      longest: Math.round(longest),
      aim: state.aim?.id ?? null,
      at: state.at,
      auto: state.auto?.id ?? null,
      view: state.view,
      shield: +state.shield.toFixed(1),
      pull: +state.pull.toFixed(2),
      held: state.held && { pack: state.held.pack, for: +(state.clock - state.held.since).toFixed(1), inWell: state.ship ? inWell(state.ship, state.held.at) : null },
      jumps: interdiction.jumps,
      due: interdiction.due,
      hunters: hunters?.packs ?? [],
      lock: state.lock?.id ?? null,
      goals: state.world?.goals.map((g) => g.id),
      found: state.sys ? finds.count(state.sys.id) : null,
      wide: state.ship && state.space ? +state.space.wideAlong(state.ship.x, state.ship.y, state.ship.z).toFixed(2) : null,
      solids: state.space?.solids.length,
      war: war?.info ?? null,
      effects: state.effects ?? null,
      powers: powers.info,
      pickups: pickups.list.length,
      buffs: pickups.buffs().map((b) => b.kind),
    });
    // the ship put at `pose` (x, y, z, heading, pitch, bank), stopped, and the camera there behind it as it would be after
    // an arrival, not still easing to it: a check then sees the same view, however many frames it took to get there
    const pin = (pose) => {
      exhaust.clear();
      state.ship = { ...state.ship, ...pose, speed: 0, rate: 0, tipRate: 0, rollRate: 0 };
      state.auto = null;
      camQOn = false; // (the next follow() takes the ship's turn whole)
      blendTo.k = 1;
      state.bias.fill(0);
      cabPrevSpeed = state.ship.speed || 0;
      cockpitFeel.reset();
      state.streak = 0;
      speedFeel.reset();
      state.kick = 0;
      state.shake = 0;
      ctx.invalidate();
    };
    // one pickup of `kind` put `gap` dead ahead of the nose, for checking from a browser
    const dropAhead = (kind, gap = 12) => {
      const s = state.ship;
      if (!s) return null;
      const [fx, fz] = forward(s.heading);
      return pickups.drop({ x: s.x + fx * gap, y: s.y, z: s.z + fz * gap }, { ace: true, kind, shield: state.shield });
    };
    window.__galaxyDebug = { liveSky, engine: () => engine, throttleSet, fit: (raw) => setLoadout(raw), cores: (raw) => setCores(raw), skills: (fx) => setSkills(fx, state.picks), seatAt: (k = null) => ((seatHold = k), ctx.invalidate()), pickups, pieces, drop: dropAhead, THREE, scene, camera, renderer, post, state, models, hunters, pilots, arms, startJump, goTo, flyTo, net: () => net, pin, destroy: () => startDestroyed(), interdiction, finds, interdictor, war, wingmen, effects: () => state.effects, skyStreaks: () => skyStreaks, happen: (id) => state.ship && happen(id, state.ship), powers, power: (slot) => power(slot), charge: () => powers.fill(), ram: (gap = 6, kind = null) => {
      // one of the system's hunters (or `kind`) put `gap` dead ahead at your height, coming at you, for checking a ram from a browser
      const s = state.ship;
      if (!s || !hunters) return null;
      const faction = Object.keys(FACTIONS)[0];
      hunters.pack(faction, s, { size: 1, ace: false, ...(kind ? { kinds: [kind] } : {}) });
      const b = hunters.bodies.at(-1);
      if (!b) return null;
      const [fx, fz] = forward(s.heading);
      Object.assign(b.at, { x: s.x + fx * gap, y: s.y, z: s.z + fz * gap });
      Object.assign(b.prev, b.at);
      Object.assign(b.vel, { x: -fx * 8, y: 0, z: -fz * 8 });
      return b.key;
    } };
    window.__gltfStats = gltfStats; // { requests, parses }: the models asked for, and the files fetched and parsed for them
  }

  return {
    ready,
    // everything sent to the graphics chip before the galaxy's shown (the
    // runtime runs it behind the climb, or the page's loading screen): every
    // picture, shader and one draw of it all, a slice at a time
    // (lib/three/gpuWork)
    // The veil's three stages, as the universe map's (worlds/loadingSteps'
    // flightStages): the system built and dressed, part by part; your ship,
    // its own model in (the same bounded wait as the system’s models),
    // then first light, everything on the chip.
    async prepare(onProgress, { alive = () => true } = {}) {
      const step = shareSteps((v, s) => onProgress?.(v, s));
      const live = () => alive() && !disposed;
      step('world', 0, 'load');
      let done = 0;
      const pilot = startAhead([['pilot', () => shipIn]]);
      let loading = true;
      // Leave a share of the system’s bar for its fleet, props and recordings.
      // The shaders’ shorter wait must never cut the model queue loose.
      let ahead = 0;
      const report = () => loading && live() && step('world', (done + ahead) / (readyParts.length + 1), done === readyParts.length ? 'ahead' : 'load');
      const fetched = arrivalAhead({ tier, ship: props.ship, system: start.id, allegiance: props.allegiance, reduced, battle: war?.on, models }, (k) => {
        ahead = k;
        report();
      });
      for (const part of readyParts) Promise.resolve(part).then(() => {
        done++;
        report();
      }, () => {});
      await Promise.all([settleWithin(ready, 20000), fetched]);
      loading = false;
      if (!live()) return;
      step('ship', 0, 'ship');
      await pilot;
      if (!live()) return;
      step('ship', 1, 'ship');
      await prepareScene({ renderer, roots: [scene], scene, camera, target: post.target, render: () => post.render(64, 64), onProgress: (v, s) => step('prepare', v, s), alive: live });
    },
    // the war's battle here as warfront.js has it (WarHud.jsx, BattleEnd.jsx), or null
    warInfo: () => war?.info ?? null,
    // the ?debug panel's groups: the feel's numbers (runtime/module.js)
    tune: () => [...bloomGroups(post.bloom), ...feelGroups(feel)],
    resize(w, h) {
      size.w = Math.max(1, w);
      size.h = Math.max(1, h);
      followDrawn();
      measure();
    },
    render,
    update(next) {
      props = next;
      syncJumpPause();
      aids.place(next.aids?.current ?? null); // (hidden at once under a menu)
      if ((next.ship ?? null) !== state.kind) {
        state.loadout = readLoadout(next.loadout ?? STOCK_LOADOUT); // (a new ship comes in the paint it was left in)
      }
      setShip(next.ship ?? null);
      setLoadout(next.loadout);
      setCores(next.tiers); // (the crew's tiers, Mk I to V, as the universe map flies them)
      setSkills(next.skillFx, next.powerPicks);
      setNet(next.net);
      // the page asking for another system (a link, the URL): jump there, but
      // only when it asks anew (asking.js)
      const ask = asking(asked, next.system, { here: state.sys?.id, to: state.jump?.to.id, midJump: Boolean(state.jump && state.jump.phase !== 'align') });
      asked = ask.asked;
      if (ask.act === 'queue') pendingSystem = next.system;
      else if (ask.act === 'jump') startJump(next.system, 'link');
      if (next.frozen) {
        endDrag();
        held.clear();
        state.keys = {};
        engine?.set({ speed: 0, on: false });
      }
    },
    setVisible(on) {
      state.shown = on;
      syncJumpPause();
      if (!on) {
        hullShadow.sleep();
        engine?.set({ speed: 0, on: false });
      }
    },
    // a video control turned in the settings (lib/video.js): the bloom and
    // the multisampling taken live; the rest the panel offers a reload for
    onVideo(values) {
      video = universeVideo(values, qualityNow().level);
      applyVideo();
      ctx.invalidate();
    },
    // the runtime's quality: drawn softer through the post chain, a step at
    // a time, over a canvas that keeps its size (module.js's sharpness 'own': no
    // resize, so no cleared frame and the HUD stays crisp); at the floor
    // (past its last step), the glow and the grade go
    lowerQuality(level = STEPS.length) {
      hullShadow.setStep(level);
      // (each step the passes less sharp; the canvas keeps its size: module.js's `sharpness`)
      paced = STEPS[Math.min(level, STEPS.length - 1)];
      post.sharpness = video.fixedResolution ? 1 : paced;
      followDrawn();
      // (a fixed resolution is the visitor's: the floor doesn't take it, as on the universe map)
      if (level < STEPS.length || video.fixedResolution) return;
      floored = true;
      post.lite();
      capDetail = true;
      ctx.invalidate();
    },
    // a fight's aid from the crew's hold, the Cargo tab's (aids.js): aids.js's { ok, why, … }
    useAid(good) {
      return aids.spend(good);
    },
    // down on the planet you're over: true if the dive's begun (it ends with a 'dove' event)
    dive() {
      const s = state.ship;
      const r = state.sys?.body?.r;
      if (!s || !r || state.dive || state.crash || state.jump) return false;
      powers.cancel(); // (the ship's going down to the planet: no portal hop out of the dive)
      unique.clear();
      pickups.clear();
      state.dive = planDive(s, r);
      aimAt(null);
      ctx.invalidate();
      return true;
    },
    // what the next world is told as it takes over: where you were, and on what
    handoff() {
      return { from: 'galaxy', system: state.sys?.id ?? null, ship: state.kind ?? null, dove: Boolean(state.dive?.done) };
    },
    fire(down = true) {
      heard();
      state.fireBtn = down;
      if (down) fire();
      ctx.invalidate();
    },
    boost(on) {
      heard();
      state.boostBtn = on;
      if (on) takeover();
      ctx.invalidate();
    },
    seat() {
      heard();
      setSeat(state.seat === 'cockpit' ? 'chase' : 'cockpit');
    },
    // the crew's power ('primary', G) or the big one ('ultimate', X): whether it went
    power(slot) {
      return power(slot);
    },
    // the touch screen's Auto button: assisted fire on or off, as N does
    autoFire() {
      heard();
      toggleAutoFire();
    },
    countermeasure() {
      heard();
      triggerCountermeasure();
    },
    // the next line (the touch screen's Weapon button)
    weapon() {
      heard();
      pickWeapon('next');
    },
    // the touch Target button: down and up (a tap the next target; held, what's on you)
    target(down, at) {
      if (down) touchTarget.down(at);
      else touchTarget.up(at);
    },
    climb(way) {
      heard();
      state.climbBtn = way;
      if (way) takeover();
      ctx.invalidate();
    },
    // the touch screen's slide rocker: −1 held to slide left, 1 right, 0 let go (controls.js's steerInput, handling.js's strafeStep)
    strafe(way) {
      heard();
      state.strafeBtn = way;
      if (way) takeover();
      ctx.invalidate();
    },
    // Escape: stop flying itself, or coming round for a jump
    escape() {
      if (state.jump?.phase === 'align') {
        cancelJump('escape');
        return true;
      }
      if (state.auto) {
        dropAuto();
        return true;
      }
      return false;
    },
    // jump to another system (the page's galaxy map): false if it can't now
    jump(id) {
      return startJump(id, 'course');
    },
    // fly itself to something in this system, or to another pilot in it
    goTo,
    flyTo,
    // a space level's Starfighter Assault at this system (the page's
    // ?battle=starfighter: surface/missions/starfighterMaps.js has which), in
    // place of the war's battle, on `side`; you're put behind your side's
    // line. False if there's none here, or you're not here yet
    starfighter(id, { side = null } = {}) {
      const sf = starfighterAt(id);
      if (!war || !sf || state.sys?.id !== id || !state.ship) return false;
      sf.load().then(async ({ map, stages, air }) => {
        // (the bots' names: the bots lane's lists when they're on main, else the air rulebook's)
        const names = await loadNames(air);
        if (disposed || state.sys?.id !== id) return;
        const lv = levelOf(map, stages, air);
        lv.pilots = lv.sides.map((side) => listFor(names, side));
        const draw = drawSpaceLevel(scene, { pack: sf.pack, origin: stages.origin, packOrigin: sf.packOrigin, tier, renderer, area: stages.area ?? null, ships: lv.ships });
        if (!war.starfighter({ level: lv, side, draw, name: sf.name })) return;
        const team = war.info.team;
        if (team === null || !state.ship) return;
        // (your side's fighter kit, on its handling)
        const kit = playerKit(lv.kits?.[team] ?? []);
        state.flightKit = kit;
        state.flightTune = kit && air?.vehicles[kit.id] ? tuneFor(air.vehicles[kit.id], air.vehicles.xwing_t65).tune : null;
        const { pos, fwd } = war.battle.homeFor(team);
        exhaust.clear();
        state.ship = { ...spawn(null, { x: pos.x, y: pos.y, z: pos.z, heading: Math.atan2(-fwd.x, -fwd.z) }), speed: 0 };
        state.auto = null;
        retarget(900);
      });
      return true;
    },
    dispose() {
      holo.dispose();
      struck.dispose();
      missileLockSound(LOCK_QUIET, true);
      disposed = true;
      unsetJumpShip();
      unhearOut?.();
      engine?.stop();
      scraper?.stop();
      holeFlight.stop();
      holeDraw.dispose();
      dropCab();
      state.model?.dispose();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('gamepadconnected', onPad);
      window.removeEventListener('gamepaddisconnected', onPadGone);
      stopPadPoll();
      setPadInUse(false);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerleave', onLeave);
      props.stick?.current?.removeAttribute('data-on');
      for (const el of props.hud?.current?.children ?? []) el.removeAttribute('data-on');
      if (import.meta.env.DEV) delete window.__galaxy, delete window.__galaxyDebug, delete window.__gltfStats;
      disposeTree(spares);
      state.world?.dispose();
      powers.dispose();
      unique.dispose();
      pickupFx.dispose();
      crashFx.dispose();
      pops.dispose();
      hunters?.dispose();
      wingmen?.dispose();
      areaLook?.dispose();
      war?.dispose();
      pieces?.dispose();
      interdictor?.dispose();
      netOff?.();
      pilots.dispose();
      fleet.dispose();
      models.dispose();
      bolts.dispose();
      flashes.dispose();
      speedFx.dispose();
      sky.dispose();
      homeGate.dispose();
      jumpDoor.dispose();
      skyStreaks?.dispose();
      exhaust.dispose();
      engines.dispose();
      shots.dispose();
      hullShadow.dispose();
      disposeTree(scene);
      sightLayer.dispose();
      post.dispose();
      iblRig.dispose();
      liveSky.dispose();
      renderer.info.autoReset = autoReset;
      canvas.removeAttribute('aria-hidden');
      canvas.style.cursor = '';
    },
  };
}
