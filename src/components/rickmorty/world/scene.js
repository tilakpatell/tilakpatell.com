// Dimension C-137, the world, in WebGL: the Smiths' street (./street.js),
// the rooms and the alien street (registered in LAZY below,
// built the first time it's entered), Morty
// walking about as the rigged Meshy Morty, and Rick's space cruiser, parked
// in the driveway or flown with Morty at the wheel. Toon-shaded like the
// show (portal/toon.js: flat colour, one step of shadow), a clean line round
// the cast only and no film grade (./look.js), on lib/stage3d's renderer with
// lib/device's budget, drawn less sharp while frames come late (the
// runtime's pace, through ../stage's lowerQuality: ./module.js).
//
// It draws what the component hands it each frame and decides nothing;
// ./rules.js has the rules.
//
// createRmWorld(rt, { looks, entry, planetId, track }) resolves to { render(state, ms),
// resize(w, h), dispose(), lost, fx(type, data), act(area, name, ...args),
// info(), ensureArea(id), hasArea(id), loading() (how many loads are still
// going: an area being built, a figure being fetched), project(x, y, z) }, where state is
// { area, morty: { x, z, face, speed, running }, flying, cruiser: { x, z, y,
// yaw, speed, bank }, camYaw, camPitch, near: { link, hotspot }, done, fed:
// { x, y, z, yaw, mode } (the Federation's patrol ship, as ./ship.js flies it),
// and in Total Rickall sight (the line Morty aims along, ./interiors/rickall.js's
// sight(): the camera goes on it, `back` behind its start, as that file's
// view() has it) and rickall ({ game, aim, hide }, for the house to draw),
// talk ({ id, n, hold, x, z }: Morty's word to someone, while it plays; his
// head turns to them, and theirs to him), emote (lib/emote.js's readEmote
// of his: played on him once), bolts, boltHits (his shots in flight,
// ./rmShots.js's, and where any ended this frame) and first (V: out of his
// eyes, or from the cruiser's seat, rather than from behind) }.
//
// Morty's body: his feet paced to the ground he covers, tucked up in a jump
// (./living.js's stepMotion, locomotion.js), a glance about now and then
// while he stands, a reaction asked with layer 'auto' on his upper half while
// he moves, and a short one on his whole body cut as soon as he moves (so
// control never waits on a clip). The others online play the emotes they
// strike, their feet paced by the motion they send (an older client's
// without it walk as they always did).

import * as THREE from 'three';
import { createStage, disposeTree } from '../stage';
import { createHouse, shadowFor } from '../../../lib/three/house';
import { budget, device } from '../../../lib/device';
import { toon, toonify } from '../portal/toon';
import { createMeshyCast } from '../portal/meshyCast';
import { createGhosts } from '../../middleearth/towns/ghosts';
import { groundWorld } from '../../../lib/three/groundwork';
import { defaultLook } from '../wardrobe/looks';
import { bodyAsset, bodyKind, dress, withWardrobe } from '../wardrobe/wear';
import { cruiserPlasma } from '../cruiserPlasma';
import { CANS, CREW, TALL, glassDome } from '../cruiser3d';
import { ARCADE, AREAS, BUILDINGS, CEILING, CRUISER, FURNITURE, HOTSPOTS, LINKS, MORTY, OUTDOOR, ROAD, ROAD_Y, TREES, behindYaw, camBlocked, supportAt, wallsIn } from './rules';
import { gentleRamp, kitMaterials } from './kit';
import { ANNEX_LIGHT, ANNEX_SKY, STREET_LIGHT, STREET_SKY, SUN_DIR, makeSky } from './sky';
import { houseSky } from './houseSky';
import { createFx, portalFace } from './fx';
import { createBoltMeshes } from '../../../lib/three/combat/bolts';
import { gltfLoader } from '../../../lib/three/gltf';
import { inkReach } from '../../../lib/three/ink';
import { applyEmote } from '../../../lib/emote';
import { EYES as EYE_H, createGlance, stepMotion } from './living';
import { easeView, eyesPose, hidden, mixPose } from '../../../lib/viewMode';
import { createFeel, feelGroups } from '../../../lib/three/feel';
import { wireImpacts } from '../../../lib/three/impacts';
import { createImpacts, impactGroups } from '../../../lib/impact';
import { createSpring, springGroups } from '../../../lib/spring';
import { BLOOMS, CAST_INK, PLAIN } from './look';
import { BOOT_AREA, modelsForArea, softwareMoonRatio, doorsNear, keepPlaces, toFree } from './boot';
import { linkTarget } from './dimensions/destinations';
import { DT_CAP } from './move';
import { createRest } from './rest';
import { prefersReducedMotion } from '../../../lib/hooks';
import { createLandingAir } from './airDraw';

export { kitMaterials };

// Each area's builder: (kit) → { group, update?(t, dt, state, camera),
// noInk?: Object3D[], light?: { sun: [colour, intensity], hemi: [sky,
// ground, intensity], fog: [colour, near, far] | null, background }, dispose?,
// actions?: { [name]: (...args) => any } } (or a promise of one). actions are
// what the component can ask of an area once it's built, through
// api.act(area, name, ...args) (the arcade's setBoard(best)). noInk is what the
// street's ground-light bake passes by (a sky, glows, marks on the floor).
// Its group is drawn at the area's own place in
// rules.js's AREAS and shown only while Morty is there. An area with no
// builder gets a plain lit room (or, outdoors, plain ground under a sky).
// The kit: { renderer, models (the toon-painted GLBs by name), cast, need(names,
// { clips }) (the cast loaded once each, however many ask), track(promise) (a
// load the builder doesn't wait for, such as a figure fetched once its room is
// up, counted in api.loading() all the same), mats (kitMaterials), tier,
// camera, fit (lib/device's budget), portal(w, h, opts) (a portal in a doorway w × h: ./fx.js's portalFace) }.
// The rooms add theirs here, a line each. Only the street is built before
// the first frame; a room is built the first time it's wanted, as a LAZY
// place is (./boot.js: behind its door's fade, or as Morty nears the door).
// Only import the part of the world whose door opened or whose page loaded.
export const LAZY = {
  street: () => import('./street').then((m) => m.buildStreet),
  house: () => import('./interiors').then((m) => m.buildHouse),
  upstairs: () => import('./interiors').then((m) => m.buildUpstairs),
  school: () => import('./interiors').then((m) => m.buildSchoolRoom),
  garage: () => import('./interiors').then((m) => m.buildGarage),
  arcade: () => import('./arcade').then((m) => m.buildArcade),
  basement: () => import('./interiors/basement').then((m) => m.buildBasement),
  mindblowers: () => import('./interiors/mindblowers').then((m) => m.buildMindBlowers),
  oval: () => import('./interiors/oval').then((m) => m.buildOval),
  diner: () => import('./interiors/diner').then((m) => m.buildDiner),
  annex: () => import('./annex').then((m) => m.buildAnnex),
  wong: () => import('./interiors/wong').then((m) => m.buildWong),
  // Szechuan Palace, through its door on the town's shop row (./interiors/szechuan.js), with the sauce rush
  szechuan: () => import('./interiors/szechuan').then((m) => m.buildSzechuan),
  // The Herpson, the town's cinema, through its door on the shop row (./interiors/herpson.js), with its reel
  herpson: () => import('./interiors/herpson').then((m) => m.buildHerpson),
  // the multiverse's destinations, through the garage portal as it's dialled (./dimensions/)
  customs: () => import('./dimensions/customs').then((m) => m.buildCustoms),
  squanch: () => import('./dimensions/squanch').then((m) => m.buildSquanch),
  gazorpazorp: () => import('./dimensions/gazorpazorp').then((m) => m.buildGazorpazorp),
  birdworld: () => import('./dimensions/birdworld').then((m) => m.buildBirdworld),
  fantasy: () => import('./dimensions/fantasy').then((m) => m.buildFantasy),
  microverse: () => import('./dimensions/microverse').then((m) => m.buildMicroverse),
  anatomy: () => import('./dimensions/anatomy').then((m) => m.buildAnatomy),
  needful: () => import('./dimensions/needful').then((m) => m.buildNeedful),
  jerryboree: () => import('./dimensions/jerryboree').then((m) => m.buildJerryboree),
  purge: () => import('./dimensions/purge').then((m) => m.buildPurge),
  pluto: () => import('./dimensions/pluto').then((m) => m.buildPluto),
  gearworld: () => import('./dimensions/gearworld').then((m) => m.buildGearworld),
  vindicators: () => import('./dimensions/vindicators').then((m) => m.buildVindicators),
  simulation: () => import('./dimensions/simulation').then((m) => m.buildSimulation),
  storytrain: () => import('./dimensions/storytrain').then((m) => m.buildStorytrain),
  fortress: () => import('./dimensions/fortress').then((m) => m.buildFortress),
  froopyland: () => import('./dimensions/froopyland').then((m) => m.buildFroopyland),
  nimbus: () => import('./dimensions/nimbus').then((m) => m.buildNimbus),
  gromflomites: () => import('./dimensions/gromflomites').then((m) => m.buildGromflomites),
  heistcon: () => import('./dimensions/heistcon').then((m) => m.buildHeistcon),
  snakeplanet: () => import('./dimensions/snakeplanet').then((m) => m.buildSnakeplanet),
  nuptia: () => import('./dimensions/nuptia').then((m) => m.buildNuptia),
  gloopynoops: () => import('./dimensions/gloopynoops').then((m) => m.buildGloopynoops),
  resort: () => import('./dimensions/resort').then((m) => m.buildResort),
  schwifty: () => import('./dimensions/schwifty').then((m) => m.buildSchwifty),
  evilrick: () => import('./dimensions/evilrick').then((m) => m.buildEvilrick),
  cronenberg: () => import('./dimensions/cronenberg').then((m) => m.buildCronenberg),
  blooddome: () => import('./dimensions/blooddome').then((m) => m.buildBlooddome),
  prison: () => import('./dimensions/prison').then((m) => m.buildPrison),
  cablestudio: () => import('./dimensions/cable').then((m) => m.buildCable),
  dream: () => import('./dimensions/dream').then((m) => m.buildDream),
  agency: () => import('./dimensions/agency').then((m) => m.buildAgency),
  meeseeksgolf: () => import('./dimensions/meeseeks').then((m) => m.buildMeeseeks),
  vat: () => import('./dimensions/vat').then((m) => m.buildVat),
  dim35c: () => import('./dimensions/dim35c').then((m) => m.buildDim35c),
  frundles: () => import('./dimensions/frundles').then((m) => m.buildFrundles),
};

// The cruiser's headlights, which are its eyes (the saucer's, in the hull's
// frame: its nose is +z): where each is, and how far round it looks out
const EYES = [
  { x: -0.79, y: 0.845, z: 1.75, turn: -0.5 },
  { x: 0.79, y: 0.845, z: 1.75, turn: 0.5 },
];
const EYES_STANDIN = EYES.map((e) => ({ ...e, y: 0.95, z: 1.45 }));

// The actions that are settings, not questions or events (the arcade's board
// of bests): asked of an area not built yet, kept and given it once it is.
const KEPT_ACTS = new Set(['setBoard']);
// The actions that only ask (the page's, every frame: who's here, a meter's
// charge, where the goal is): they change nothing drawn, so a world held
// under a panel stays at rest through them (./rest.js). Any other is a
// thing done, and the next frame is drawn.
const ASKS = new Set(['npcs', 'residents', 'people', 'bodies', 'posed', 'meter', 'seedsLeft', 'rushGoal', 'freeze-takes']);

// the models the world loads (public/models/c137/), shared with the builders by name
const MORTY_H = 1.7; // how tall Morty stands here
const SAUCER = 2.4; // the cruiser's height (it's 5 m across): cruiser3d.js's saucer, bigger
const K = SAUCER / TALL; // and its measurements to match
const SEAT_UP = 0.55; // (hand: the pilot's eyes over the cruiser's middle, from the seat (V), m)
// how far round the camera may swing (radians) to get out from behind a piece of furniture
const SWING = [0.5, 1, 1.5, 2, 2.6];
const ROOM_LIGHT = { sun: [0xfff1dc, 0.7], hemi: [0xfff4e6, 0x8a7a68, 1.7], fog: null, background: 0x15110d };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Morty's short reactions on his whole body, cut once he moves
const CUT_ON_MOVE = new Set(['cheer', 'happy', 'scared', 'hit', 'taunt', 'shoot', 'wave', 'dance', 'drink']);
const V = new THREE.Vector3();
const TMP = new THREE.Vector3();
const EAR_DIR = new THREE.Vector3(); // (the way the camera looks, for where a knock is heard from)

// looks: the wardrobe's ({ rick, morty }): Morty's is the one he wears here
export async function createRmWorld(rt, { looks = null, entry = null, planetId = null, track: stages = null } = {}) {
  const initialArea = entry?.area ?? BOOT_AREA;
  const dev = device();
  const tier = dev.tier;
  const fit = budget();
  const soft = softwareMoonRatio(planetId, dev) !== undefined;
  const stage = createStage(rt, { soft, shadows: true, fov: 55, near: 0.3, far: 1000, exposure: 1.05, bloom: BLOOMS.street, autoReset: false, track: stages }); // (counted over the whole frame, every pass)
  // the shake (lib/three/feel: trauma², still under reduced motion) and the
  // knocks (a hard landing, the cruiser's bump) by the hit law, a thud where
  // it was, heard from the camera
  const feel = createFeel({ baseFov: 55 });
  // his landing's squash, on a spring kicked by how fast he came down (his
  // own hop's 5.4 m/s squashes him about 6%), on top of the crouch his
  // locomotion gives a landing; about his feet
  const squash = createSpring({ k: 120, c: 8, max: 0.3 });
  const SQUASH_KICK = 0.25;
  let landed = null; // the step he last landed on, so a frame drawn twice kicks once
  const hits = createImpacts();
  const EAR = { position: [0, 0, 0], forward: [0, 0, -1] };
  const knocks = wireImpacts({
    rules: hits,
    shake: (k) => feel.trauma(k),
    listener: () => {
      const cam = stage.camera;
      cam.getWorldDirection(EAR_DIR);
      EAR.position = [cam.position.x, cam.position.y, cam.position.z];
      EAR.forward = [EAR_DIR.x, EAR_DIR.y, EAR_DIR.z];
      return EAR;
    },
  });
  const { renderer, scene, camera } = stage;
  // (the house tone mapper, the stage's own, keeps the show's flat bright
  // colours bright: the exposure was tuned under it, so the house's own
  // ACES-matching lift isn't taken; ./look.js)
  // the house look (lib/three/house): one shadow colour on everything, from
  // each area's sky light, and fog the colour of the sky where there's fog
  const house = createHouse();
  house.sky({ low: STREET_SKY.low, high: STREET_SKY.top, below: 1, sunDir: SUN_DIR });
  stage.grade(PLAIN);

  // ── light ──
  const hemi = new THREE.HemisphereLight(0xd6f0ff, 0x6a9a4a, 1.3);
  const sun = new THREE.DirectionalLight(0xfff3df, 2.4);
  const sunDir = SUN_DIR; // (the sky's sun is where the light comes from)
  sun.castShadow = stage.shadows; // (the stage's, not the shared renderer's as it stands between frames)
  sun.shadow.mapSize.set(fit.shadowMap, fit.shadowMap);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  const fx = createFx();
  let bolts = null; // the tracer and impact art is needed when a blaster is drawn
  scene.add(fx.group);
  const mats = kitMaterials(renderer);

  // ── the models and the cast ──
  const loader = gltfLoader();
  // (figures out of view aren't drawn: a skinned mesh's bounds don't follow its pose)
  const cast = createMeshyCast(withWardrobe({ cull: true, ink: CAST_INK })); // (any body the wardrobe has, for Morty; the show's line round each)
  // what's still coming (an area being built, a figure being fetched), counted
  // so the QA scripts can wait till a place has all it loads: api.loading()
  let loads = 0;
  const track = (p) => {
    loads++;
    const done = () => loads--;
    p.then(done, done);
    return p;
  };
  // each of the cast loaded once, however many builders ask, at the same time
  // or not; every ask's clips reach the cast, which adds those a figure
  // hasn't got yet to the one it has (an ask asked before is the same load)
  const asked = new Map(); // name and clips → the load
  const need = (names, { clips = ['idle', 'walk', 'run'] } = {}) =>
    Promise.all(
      names.map((n) => {
        const key = `${n}:${[...clips].sort().join(',')}`;
        if (!asked.has(key)) asked.set(key, track(cast.load(null, [n], { clips })));
        return asked.get(key);
      }),
    );
  // An area requests only its own shared models when its builder runs.
  const models = new Map();
  const fetchModel = (n) =>
    loader.loadAsync(`/models/c137/${n}.glb`).then(
      (g) => {
        const o = toonify(g.scene, { gradientMap: gentleRamp(), aniso: fit.aniso, dispose: true });
        if (stage.disposed) disposeTree(o); // (arrived after the world went)
        else models.set(n, o);
      },
      () => models.set(n, null),
    );
  const modelLoads = new Map();
  const loadModel = (name) => {
    if (!modelLoads.has(name)) modelLoads.set(name, fetchModel(name));
    return modelLoads.get(name);
  };

  // ── the areas ──
  const kit = { renderer, models, cast, need, track, mats, tier, camera, fit, portal: portalFace, adopt: (o) => house.adopt(o) };
  const areas = {};
  const kept = {}; // settings asked of an area before it's built: area → name → args (api.act)
  // an area's builder (a lazy one's fetched first), and if it fails, or its
  // chunk won't load, a plain one in its place; null if the world's been
  // disposed meanwhile (what was built goes with it)
  const build = async (id) => {
    const plain = OUTDOOR.includes(id) ? plainGround : plainRoom;
    let a = null;
    try {
      const [make] = await Promise.all([
        LAZY[id]?.() ?? plain,
        ...modelsForArea(id).map(loadModel),
        id === 'street' ? need(['cruiser'], { clips: [] }) : null,
      ]);
      if (stage.disposed) return null;
      a = await make(kit, id);
    } catch (err) {
      if (stage.disposed) return null;
      if (import.meta.env.DEV) console.warn(`C-137: the ${id} builder failed`, err);
      a = plain(kit, id);
    }
    if (stage.disposed) {
      a.dispose?.();
      disposeTree(a.group);
      return null;
    }
    a.group.visible = false;
    scene.add(a.group);
    areas[id] = a;
    for (const [name, args] of Object.entries(kept[id] ?? {})) if (a.actions && Object.hasOwn(a.actions, name)) a.actions[name](...args);
    return a;
  };
  await Promise.all([
    build(initialArea),
    need(['morty', bodyAsset(looks?.morty ?? defaultLook('morty'))], { clips: ['idle', 'walk', 'run', 'sit'] }),
  ]);

  // ── Morty, walking, and sat at the cruiser's wheel, as the wardrobe has him ──
  let look = looks?.morty ?? defaultLook('morty');
  const makeMorty = (l) => cast.make(bodyKind(l)) ?? cast.make('morty');
  let morty = makeMorty(look) ?? standInMorty();
  morty.group.scale.setScalar(MORTY_H / (morty.height ?? MORTY_H));
  scene.add(morty.group);
  let undress = dress(morty, look);
  const mortyShadow = fx.blob(0.55);
  // Morty's body between frames: his last step and his frame (for his feet),
  // his glance about, the emote on him, whether his head's on something,
  // whether he's moving
  const mb = { prev: null, frame: { forward: new THREE.Vector3(0, 0, 1), up: new THREE.Vector3(0, 1, 0) }, glance: createGlance({ seed: 137 }), shown: null, looking: false, moving: false };

  // others online in the street (RmWorld's useTravellers), as the Middle-earth
  // towns and the Avengers compound show theirs: each a Morty from another
  // dimension, pale and shimmering, with their name over him. In the street
  // or a room, whichever you're in (only those in it are listed; up in the
  // cruiser they're not shown), and nothing here touches them, nor they
  // anything here.
  const ghosts = createGhosts({
    height: (x, z) => (shown === 'street' && Math.abs(z - ROAD.z) < ROAD.w / 2 ? ROAD_Y : 0),
    make: () => {
      const c = cast.make('morty');
      const fig = c ?? standInMorty();
      fig.group.scale.setScalar(MORTY_H / (fig.height ?? MORTY_H));
      fig.group.rotation.y = Math.PI / 2; // (a ghost's face, like Morty's, is measured from +x; a figure faces +z)
      const group = new THREE.Group();
      group.add(fig.group);
      // (a Meshy Morty's mesh and materials are the cast's: not the ghost's to dispose)
      return c ? { group, top: MORTY_H, morty: c, shared: true, dispose: () => c.mixer?.stopAllAction() } : { group, top: MORTY_H, morty: fig };
    },
    animate: (f, t, p, dt) => {
      // (paced by the motion they send, in their figure's units; an older client's by their speed, as ever)
      const move = clamp(((p.motion?.speed ?? p.speed) ?? (p.moving ? MORTY.walk : 0)) / MORTY.run, 0, 1);
      const k = f.morty.group?.scale.x || 1;
      if (p.motion) f.morty.update?.(t, move, 0, { dt, motion: { speed: p.motion.speed / k, side: p.motion.side / k, turn: p.motion.turn } });
      else f.morty.update?.(t, move, 0);
      // the emote they've struck, played once (none from an older client)
      f.shown = applyEmote(f.morty, p.emote, f.shown);
    },
    tag: 0.34,
    halo: 0.9,
  });
  scene.add(ghosts.group);

  const cruiser = new THREE.Group();
  cruiser.rotation.order = 'YXZ';
  const hull = new THREE.Group();
  hull.position.y = -SAUCER / 2;
  cruiser.add(hull);
  let saucer = null;
  let jets;
  // Morty at the wheel (where cruiser3d.js sits Rick), sat, as big as he'd be beside him
  const seatPilot = (l) => {
    const p = makeMorty(l);
    if (!p) return null;
    p.group.scale.setScalar((CREW.morty[0] * K) / p.height);
    p.group.position.set(CREW.rick[1] * K, CREW.y * K, CREW.z * K);
    // (sat through his animator: his own sat clip, breathing as he flies)
    const seated = p.base?.('sit', { fade: 0 });
    hull.add(p.group);
    // The sat clip places the feet first. Fit its hips at the wheel, in
    // the cruiser's frame even if the street has moved it in the meantime.
    Promise.resolve(seated).then(() => {
      if (p.group.parent !== hull) return;
      p.update?.(0, 0, 0, { dt: 0 });
      const hips = p.group.getObjectByName('Hips');
      if (!hips) return;
      const at = hull.worldToLocal(hips.getWorldPosition(new THREE.Vector3()));
      p.group.position.add(new THREE.Vector3(CREW.rick[1], CREW.hips, CREW.z).multiplyScalar(K).sub(at));
    });
    p.undress = dress(p, l);
    return p;
  };
  let pilot = null;
  // the exhaust cans' glow, at the back
  const glowMat = new THREE.SpriteMaterial({ map: fx.spot, color: new THREE.Color(0x62cfff).multiplyScalar(2.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const glows = CANS.map(([x, y, z]) => {
    const g = new THREE.Sprite(glowMat);
    g.position.set(x * K, y * K, z * K);
    hull.add(g);
    return g;
  });
  let eyes = null;
  const cruiserShadow = fx.blob(2.1);

  // the doors' rings and where a hotspot is
  let marks = [];
  const hotspots = new Map(HOTSPOTS.map((h) => [h.id, h]));

  // ── the camera ──
  const cam = { at: new THREE.Vector3(), look: new THREE.Vector3(), area: null, flying: null, k: 0 };
  const want = { at: new THREE.Vector3(), look: new THREE.Vector3() };
  // how far from the head to the camera it can go before it's inside a
  // building or a tree (outdoors, and at a place outdoors what stands there:
  // ./rules.js's camBlocked), or through a wall or into the furniture
  // (indoors), as a share
  const solid = { street: BUILDINGS, annex: [ARCADE] };
  const parked = { x: 0, z: 0, on: false }; // the cruiser, while it stands in the street
  // a room's furniture as boxes, turned as they stand (each a little bigger,
  // but by less than Morty's radius, so where he stands is never inside one)
  const pieces = {};
  for (const f of FURNITURE) (pieces[f.area] ??= []).push({ x: f.x, z: f.z, hw: f.w / 2 + 0.3, hd: f.d / 2 + 0.3, top: f.h + 0.3, c: Math.cos(f.turn), s: Math.sin(f.turn) });
  const inPiece = (area, x, y, z) => {
    const list = pieces[area];
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (y > f.top) continue; // (over a table or a bed, the camera can look down past it)
      const dx = x - f.x;
      const dz = z - f.z;
      if (Math.abs(dx * f.c - dz * f.s) < f.hw && Math.abs(dx * f.s + dz * f.c) < f.hd) return true;
    }
    return false;
  };
  // what's at (x, y, z): 0 nothing, 1 something, 2 the parked cruiser (which
  // the camera can rise over), 3 a piece of furniture or a place's trunk,
  // privy or the like (which it can swing round)
  const blocked = (area, x, y, z) => {
    if ((solid[area] ?? []).some((b) => y < b.roof + 0.5 && Math.abs(x - b.x) < b.w / 2 + 0.35 && Math.abs(z - b.z) < b.d / 2 + 0.35)) return 1;
    if (inPiece(area, x, y, z) || camBlocked(area, x, y, z)) return 3;
    if (area !== 'street') return 0;
    if (TREES.some((tr) => y < 8 * tr.s && Math.hypot(x - tr.x, z - tr.z) < 0.45 * tr.s + 0.35)) return 1;
    if (!parked.on) return 0;
    // its hull, and the dome on it
    const d = Math.hypot(x - parked.x, z - parked.z);
    return (d < CRUISER.radius + 0.3 && y < SAUCER * 0.8) || (d < CRUISER.radius * 0.68 && y < SAUCER * 1.17) ? 2 : 0;
  };
  const crossesWall = (area, ax, az, bx, bz) =>
    wallsIn(area).some(([x0, z0, x1, z1, , low]) => {
      if (low) return false;
      const d1 = (bx - ax) * (z0 - az) - (bz - az) * (x0 - ax);
      const d2 = (bx - ax) * (z1 - az) - (bz - az) * (x1 - ax);
      const d3 = (x1 - x0) * (az - z0) - (z1 - z0) * (ax - x0);
      const d4 = (x1 - x0) * (bz - z0) - (z1 - z0) * (bx - x0);
      return d1 * d2 < 0 && d3 * d4 < 0;
    });
  // where the walking camera wants to be, `turn` round Morty (indoors, kept in the room)
  const aim = (area, m, turn, pitch, dist) => {
    want.at.set(m.x + Math.sin(turn) * Math.cos(pitch) * dist, eyeY + 1.5 + Math.sin(pitch) * dist, m.z + Math.cos(turn) * Math.cos(pitch) * dist);
    if (OUTDOOR.includes(area)) return;
    const a = AREAS[area];
    want.at.x = clamp(want.at.x, a.x0 + 0.3, a.x1 - 0.3);
    want.at.z = clamp(want.at.z, a.z0 + 0.3, a.z1 - 0.3);
    want.at.y = Math.min(want.at.y, CEILING[area] - 0.25);
  };
  let hitBy = 0; // what clearance() last stopped at
  const clearance = (area, from, to) => {
    const N = 16;
    hitBy = 0;
    for (let i = 1; i <= N; i++) {
      const k = i / N;
      const x = from.x + (to.x - from.x) * k;
      const y = from.y + (to.y - from.y) * k;
      const z = from.z + (to.z - from.z) * k;
      hitBy = blocked(area, x, y, z) || (!OUTDOOR.includes(area) && crossesWall(area, from.x, from.z, x, z) ? 1 : 0);
      if (hitBy) return Math.max(0.2, (i - 1) / N);
    }
    return 1;
  };

  // ── per-area light ──
  let shown = null;
  const fog = new THREE.Fog(0xffffff, 1e4, 2e4); // one, so a room without fog doesn't recompile every shader
  scene.fog = fog;
  // the weather over a landing (./airDraw.js): fewer particles on the low tier, none under reduced motion
  // (the weather's share of the picture's exposure, over whatever else has set it: ./airDraw.js's ambientOf)
  let airK = 1;
  const airExposure = (k) => {
    renderer.toneMappingExposure *= k / airK;
    airK = k;
  };
  const landingAir = createLandingAir(scene, { small: tier === 'low' || soft, reduced: prefersReducedMotion() });
  const showArea = (id) => {
    if (!areas[id]) {
      ensureArea(id); // (a lazy one, or a plain one, built on the way in)
      return false;
    }
    if (id === BOOT_AREA) equipStreet(areas[id]);
    for (const [k, a] of Object.entries(areas)) a.group.visible = k === id;
    const L = areas[id].light ?? (OUTDOOR.includes(id) ? ANNEX_LIGHT : ROOM_LIGHT);
    sun.color.set(L.sun[0]);
    sun.intensity = L.sun[1];
    hemi.color.set(L.hemi[0]);
    hemi.groundColor.set(L.hemi[1]);
    hemi.intensity = L.hemi[2];
    if (L.fog) {
      fog.color.set(L.fog[0]);
      fog.near = L.fog[1];
      fog.far = L.fog[2];
    } else {
      fog.near = 1e4;
      fog.far = 2e4;
    }
    scene.background = L.background != null ? new THREE.Color(L.background) : null;
    // (one of the ten worlds: its weather over the light just set, ./airDraw.js)
    landingAir.show(id, areas[id], { sun, fog, expose: airExposure });
    // the house look follows the area's light (and takes on whatever's
    // been built or brought in since: patched once each)
    const sky = houseSky(id, areas[id], { outdoor: OUTDOOR, street: STREET_SKY, annex: ANNEX_SKY });
    if (sky) house.sky({ low: sky.low, high: sky.top, below: 1 });
    house.light({ sun, hemi });
    house.set({ shadow: shadowFor({ hemiSky: hemi.color.getHex(), hemi: hemi.intensity }), fogMix: L.fog && sky ? 1 : 0 });
    for (const [, mark] of marks) mark.visible = false;
    marks = LINKS.filter((l) => l.area === id).map((l) => {
      const y = id === 'street' && Math.abs(l.z) < ROAD.w / 2 ? ROAD_Y : 0;
      const mark = fx.marks.get(l.id) ?? fx.markAt(l.id, l.x, y, l.z);
      mark.visible = true;
      return [l.id, mark];
    });
    house.adopt(scene);
    shown = id;
    return true;
  };

  // ── the street's floor light, baked when it's first shown (after Bruno
  // Simon's folio: lib/three/groundwork): soft shadows and sky occlusion on
  // the lawns, the walks and the road, a bounce off the grass, a soft blob
  // under Morty, and no shadow pass. The rooms keep their own light. ──
  let floorLight = null;
  const equipStreet = (street) => {
    if (eyes) return;
    saucer = cast.prop('cruiser', SAUCER);
    if (saucer) {
      hull.add(saucer);
      glassDome(saucer);
      jets = cruiserPlasma(hull, CANS.map((p) => p.map((v) => v * K)), 3.54 * K / 8.532, -1, undefined, { light: true });
    } else hull.add(standInSaucer(mats));
    pilot = seatPilot(look);
    eyes = shipEyes(hull, saucer ? EYES : EYES_STANDIN);
    street.group.add(cruiser);
    if (!street.floor) return;
    const S = AREAS.street;
    const held = stage.hold();
    try {
      floorLight = groundWorld({
        renderer,
        scene,
        floor: street.floor,
        area: { x0: S.x0, z0: S.z0, w: S.x1 - S.x0, d: S.z1 - S.z0 },
        sun,
        casters: [street.group],
        skip: [street.sky?.dome, ...(street.noInk ?? []), cruiser, ghosts.group, fx.group].filter(Boolean),
        movers: [{ object: morty.group, size: [0.9, 0.9], contact: mortyShadow }],
        shade: 0x24402a,
        tier,
        auto: true,
        clip: true,
      });
    } finally {
      if (held) stage.giveBack();
    }
  };

  // The runtime's prepare uploads, compiles and draws this first area in
  // its own light. A door compiles only the newly built area behind its fade.
  if (entry) {
    morty.group.position.set(entry.x, 0, entry.z);
    const yaw = behindYaw(entry.face);
    camera.position.set(entry.x + 5 * Math.sin(yaw), 2.5, entry.z + 5 * Math.cos(yaw));
    camera.lookAt(entry.x, 1.5, entry.z);
    sun.target.position.copy(morty.group.position);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 70);
  }
  showArea(initialArea);

  // ── an area built later ──
  // (a lazy one, the first time it's wanted): built once, however many ask
  // (the same promise each time), then its shaders compiled with its own
  // light as the rest were, the area on screen put back in the same moment,
  // so no frame is drawn in between
  // Two steps: fetched and made (fetchArea, all a prefetch asks: a compile
  // holds the stage's frames, which on the street would be a freeze), then
  // compiled (ensureArea, behind the door's fade). Only a compiled area is
  // shown, or counted by hasArea.
  const making = { [initialArea]: Promise.resolve(areas[initialArea]) };
  const building = { [initialArea]: Promise.resolve() };
  const compiled = new Set([initialArea]);
  const seen = { [initialArea]: 0 }; // each area built, and when it was last shown or asked for (./boot.js's toFree)
  const fetchArea = (id) => {
    if (!making[id]) seen[id] = performance.now();
    return (making[id] ??= areas[id] ? Promise.resolve(areas[id]) : track(build(id).then((a) => (freeOld(), a))));
  };
  const ensureArea = (id) =>
    (building[id] ??= track(
      fetchArea(id).then((a) => {
        if (!a || stage.lost || stage.disposed) return undefined;
        const was = shown;
        showArea(id);
        const done = stage.precompile(a.group);
        if (was) showArea(was);
        else shown = null;
        return done.then(() => {
          compiled.add(id);
        });
      }),
    ));
  const prefetched = { has: (id) => Object.hasOwn(making, id) }; // (for ./boot.js's doorsNear)
  let nearTick = 0;

  // ── the dial, and the places let go ──
  // Where the portal gun is set (RmWorld's setDial): the garage portal leads
  // there, so its place is what's fetched near the portal, and setting the
  // dial fetches it at once. On a tablet the places built are held to a few
  // (./boot.js's keepPlaces), the least recently seen let go as another is
  // made: what of it nothing else in the scene still uses (a figure's
  // geometry, a kit material) is freed, and it's built anew if he goes back.
  let dial = null;
  const resolve = (l) => {
    if (planetId && l.id === `${planetId}-portal`) return { ...l, page: true };
    return dial == null ? l : linkTarget(l, dial);
  };
  const dialPlace = () => {
    if (dial == null) return null;
    const l = resolve(LINKS.find((k) => k.id === 'garage-portal'));
    return l.page ? null : l.to;
  };
  const keep = keepPlaces(dev);
  const freeArea = (id) => {
    const a = areas[id];
    if (!a) return;
    a.dispose?.();
    scene.remove(a.group);
    // (only what nothing left in the scene uses)
    const used = new Set();
    const note = (m) => {
      used.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) used.add(v);
    };
    scene.traverse((o) => {
      if (o.geometry) used.add(o.geometry);
      for (const m of [o.material].flat()) if (m) note(m);
    });
    a.group.traverse((o) => {
      if (o.userData.shared) return;
      if (o.geometry && !used.has(o.geometry)) o.geometry.dispose();
      for (const m of [o.material].flat()) {
        if (!m || used.has(m)) continue;
        for (const v of Object.values(m)) if (v?.isTexture && !used.has(v)) v.dispose();
        m.dispose();
      }
    });
    delete areas[id];
    delete making[id];
    delete building[id];
    delete seen[id];
    compiled.delete(id);
  };
  const freeOld = () => {
    if (keep === Infinity || stage.disposed) return;
    const settled = Object.fromEntries(Object.entries(seen).filter(([id]) => areas[id] && (compiled.has(id) || !building[id])));
    for (const id of toFree(settled, keep, { current: shown, pinned: [dialPlace()].filter(Boolean) })) freeArea(id);
  };
  const setDial = (id, { fetch = false } = {}) => {
    dial = id;
    const place = dialPlace();
    if (fetch && place) fetchArea(place);
  };

  // ── the ink past a pixel ──
  // Each figure's line (lib/three/ink's hull) is a second draw of it: where
  // the line would be under a pixel wide (inkReach, at the picture's height
  // in pixels and the lens as it is), it isn't drawn. The lines are found
  // again every two seconds (figures come and go); each is judged by its own
  // width, from where it stood in the last frame.
  let inks = [];
  let inksAt = -Infinity;
  let inkShown = 0;
  const hideFarInk = () => {
    const at = performance.now();
    if (at - inksAt > 2000) {
      inks = [];
      scene.traverse((o) => o.userData.ink && o.userData.inkWidth > 0 && inks.push(o));
      inksAt = at;
    }
    const px = stage.size.h * stage.ratio;
    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    inkShown = 0;
    for (const h of inks) {
      const e = h.matrixWorld.elements;
      const reach = inkReach(h.userData.inkWidth, camera.fov, px);
      h.visible = (e[12] - cx) ** 2 + (e[13] - cy) ** 2 + (e[14] - cz) ** 2 <= reach * reach;
      if (h.visible) inkShown++;
    }
  };

  // ── each frame ──
  // (its pace is the runtime's: ./module.js)
  const pending = []; // effects asked for, for the next frame
  let t = 0;
  let mortyY = 0;
  let groundY = 0; // the ground under him (the road's a little lower)
  let standY = 0; // what he stands on over it, eased: the camera's level, which doesn't bob with his jumps
  let eyeY = 0;
  let craftY = CRUISER.hover;
  let aimBack = null; // how far behind his shoulder the aiming camera is, eased out (null: not aiming)
  // ── held still under a panel (./rest.js) ──
  // Held, nothing here moves, so a frame drawn again is the same picture: it
  // isn't drawn, and the canvas keeps the last. One is drawn as the hold
  // begins and whenever what it shows differs: the area, where he, the
  // cruiser and the camera are, the canvas's size and sharpness, the look he
  // wears (the wardrobe shows it on him), a load come in, a floor light
  // baked. What the builders bring in on their own (the street's vehicles,
  // a few seconds after it's up) is caught by a count of what's in the
  // scene, taken every few held frames. With others online it's drawn on:
  // they walk while he waits.
  const rest = createRest();
  const restKey = [];
  let restTick = 0;
  let inScene = 0;
  const countScene = () => {
    let n = 0;
    scene.traverse((o) => {
      n += o.visible ? 3 : 1;
    });
    return n;
  };
  const keyOf = (state, area) => {
    if (restTick++ % 20 === 0) inScene = countScene();
    const m = state.morty;
    const c = state.cruiser;
    const k = restKey;
    let i = 0;
    k[i++] = area;
    k[i++] = m.x;
    k[i++] = m.y;
    k[i++] = m.z;
    k[i++] = m.face;
    k[i++] = state.camYaw;
    k[i++] = state.camPitch;
    k[i++] = Boolean(state.first);
    k[i++] = Boolean(state.flying);
    k[i++] = c?.x;
    k[i++] = c?.y;
    k[i++] = c?.z;
    k[i++] = c?.yaw;
    k[i++] = state.near?.link;
    k[i++] = state.near?.hotspot;
    k[i++] = state.done;
    k[i++] = stage.size.w;
    k[i++] = stage.size.h;
    k[i++] = stage.ratio;
    k[i++] = stage.quality;
    k[i++] = renderer.domElement.width; // (the canvas made a new size is a canvas wiped)
    k[i++] = renderer.domElement.height;
    k[i++] = morty;
    k[i++] = pilot;
    k[i++] = loads;
    k[i++] = models.size;
    k[i++] = inScene;
    k[i++] = floorLight?.stats.baked;
    k.length = i;
    return k;
  };
  // (a fight, a shot or an effect in hand, or anyone else here: drawn on)
  const busy = (state) => pending.length > 0 || state.travellers?.length > 0 || Boolean(state.sight || state.rickall || state.bolts?.length || state.boltHits?.length);

  const render = (state, ms = 16) => {
    if (stage.lost || stage.disposed) return;
    // (held: something's open over the world that it waits for, the list of
    // things to do say; nothing in it moves on, and once drawn so it isn't
    // drawn again till something it shows changes: above)
    const dt = state.held ? 0 : Math.min(DT_CAP, ms / 1000); // (the sim's own cap, ./move.js)
    t += dt;
    const area = state.area ?? 'street';
    if (area !== shown && !compiled.has(area)) {
      ensureArea(area); // (one not built yet, or not compiled: built and compiled on the way in, and drawn once it is)
      return;
    }
    if (area !== shown) {
      if (!showArea(area)) return;
      seen[area] = performance.now();
    }
    const resting = Boolean(state.held) && !busy(state);
    const key = resting ? keyOf(state, area) : null;
    if (rest.still(resting, key)) {
      renderer.info.reset(); // (this frame drew nothing: info() says so)
      return;
    }
    // the rooms behind the doors he's near, fetched and made ahead of him (./boot.js), a look every few frames
    if (!state.flying && ++nearTick % 8 === 0) for (const id of doorsNear(LINKS, { area, x: state.morty.x, z: state.morty.z }, prefetched, undefined, resolve)) fetchArea(id);
    const jump = cam.area !== area || cam.flying !== !!state.flying;
    const outdoors = area === 'street';

    // Morty
    const m = state.morty;
    const ground = outdoors && Math.abs(m.z - ROAD.z) < ROAD.w / 2 ? ROAD_Y : 0;
    groundY = jump ? ground : groundY + (ground - groundY) * Math.min(1, dt * 14);
    const stand = supportAt(area, m.x, m.z, m.y ?? 0);
    standY = jump ? stand : standY + (stand - standY) * Math.min(1, dt * 6);
    mortyY = groundY + (m.y ?? 0);
    eyeY = groundY + standY;
    ghosts.update(state.travellers ?? [], t, dt);
    // (out of his own eyes, V, he isn't drawn: the blend the camera made of it, below, a frame on)
    morty.group.visible = !state.flying && !hidden(cam.k);
    // (his figure's units to the world's: its own scale, kept before the squash first moves it)
    const mk = (morty.group.userData.unsquashed ??= morty.group.scale.y) || 1;
    if (m.land > 0 && m !== landed) {
      landed = m;
      squash.kick(m.land * SQUASH_KICK);
    }
    const sq = state.flying ? 0 : squash.step(dt);
    morty.group.scale.set(mk * (1 + sq / 2), mk * (1 - sq), mk * (1 + sq / 2));
    // (lowered for the crouch his landing's put him in: locomotion bends his knees, this keeps his feet down)
    morty.group.position.set(m.x, mortyY - (morty.anim?.loco.drop ?? 0) * mk, m.z);
    morty.group.rotation.y = (m.face ?? 0) + Math.PI / 2;
    // his feet by the ground he covers (put somewhere new, none), tucked up off the ground in a jump
    const was = mb.prev;
    mb.prev = { x: m.x, z: m.z, yaw: morty.group.rotation.y };
    const motion = jump || state.flying ? stepMotion(null, mb.prev, dt) : stepMotion(was, mb.prev, dt, { scale: mk });
    motion.air = Math.max(0, (m.y ?? 0) - stand);
    mb.moving = Math.hypot(motion.speed, motion.side) * mk > 0.5;
    mb.frame.forward.set(Math.sin(mb.prev.yaw), 0, Math.cos(mb.prev.yaw));
    // (a short reaction on his whole body is cut once he moves: he's never held up by a clip)
    if (mb.moving && CUT_ON_MOVE.has(morty.anim?.playing('full'))) morty.stop?.(0.15);
    morty.update?.(t, clamp((m.speed ?? 0) / MORTY.run, 0, 1), 0, { dt, motion, frame: mb.frame });
    // what he's struck from the wheel, once; nothing up in the cruiser
    mb.shown = applyEmote(morty, state.flying ? null : (state.emote ?? null), mb.shown);
    // his head: on whom he's talking to, else, stood about, a glance off to one side now and then
    const glance = mb.glance.step(dt, !state.flying && !state.sight && !state.talk && !state.emote && !mb.moving && !motion.air);
    let look = null;
    if (state.talk && !state.flying) look = V.set(state.talk.x, mortyY + EYE_H, state.talk.z);
    else if (glance != null) look = V.set(m.x + Math.sin(mb.prev.yaw + glance) * 4, mortyY + EYE_H, m.z + Math.cos(mb.prev.yaw + glance) * 4);
    if (look || mb.looking) {
      morty.look?.(look);
      mb.looking = Boolean(look);
    }
    mortyShadow.visible = morty.group.visible;
    mortyShadow.position.set(m.x, groundY + stand + 0.02, m.z);

    // the cruiser: in the street only; its pilot only while flying; its
    // height eased over the step its floor makes at a roof's edge
    const c = state.cruiser;
    // (flown from its seat, V, it isn't drawn either: nothing of it in the way)
    cruiser.visible = outdoors && !!c && !(state.flying && hidden(cam.k));
    if (c && outdoors) {
      craftY = jump ? c.y : craftY + (c.y - craftY) * Math.min(1, dt * (c.y > craftY ? 10 : 4));
      const bob = Math.sin(t * 2.2) * (state.flying ? 0.12 : 0.05);
      cruiser.position.set(c.x, craftY + 0.15 + bob, c.z);
      cruiser.rotation.set(-clamp((c.vy ?? 0) * 0.03, -0.22, 0.22), c.yaw ?? 0, -(c.bank ?? 0));
      // its eyes: on Morty while it's parked, ahead while it flies, narrowed flat out
      eyes.update(t, dt, state.flying ? null : m, Math.abs(c.speed ?? 0) / CRUISER.top);
      if (pilot) {
        pilot.group.visible = !!state.flying;
        pilot.update?.(t, 0, 0, { dt });
      }
      glowMat.opacity = 0.7 + Math.sin(t * 19) * 0.15;
      for (let i = 0; i < glows.length; i++) {
        glows[i].visible = !!state.flying;
        glows[i].scale.setScalar(0.5 + Math.sin(t * 13 + i * 2) * 0.05);
      }
      jets?.update(dt, clamp(Math.abs(c.speed ?? 0) / CRUISER.top, 0, 1), 0, state.flying ? 1 : 0);
      const hy = cruiser.position.y;
      cruiserShadow.visible = true;
      cruiserShadow.position.set(c.x, Math.abs(c.z - ROAD.z) < ROAD.w / 2 ? ROAD_Y + 0.03 : 0.03, c.z);
      cruiserShadow.scale.setScalar(clamp(1 - (hy - 1.4) / 40, 0.4, 1));
      cruiserShadow.material.opacity = clamp(0.4 - (hy - 1.4) / 60, 0.08, 0.4);
    } else cruiserShadow.visible = false;
    parked.on = !!c && outdoors && !state.flying;
    if (parked.on) {
      parked.x = c.x;
      parked.z = c.z;
    }

    // the rings at the doors, the marker over what you're next to
    const link = state.near?.link;
    for (let i = 0; i < marks.length; i++) marks[i][1].userData.near = marks[i][0] === link;
    const spot = state.near?.hotspot && hotspots.get(state.near.hotspot);
    fx.pin.visible = !!spot && spot.area === area && !state.flying;
    if (fx.pin.visible) {
      fx.pin.position.x = spot.x;
      fx.pin.position.z = spot.z;
      fx.pin.userData.y = 2.3 + (spot.y ?? 0);
    }

    // the camera: behind Morty at the component's yaw, chasing the cruiser,
    // or (in Total Rickall) on the line he aims along, behind his shoulder,
    // so the crosshair in the middle of the screen is on it; pulled in along
    // it in front of anyone standing there (in at once, so it's never in
    // them; back out gently, so it doesn't jump as he turns past them), in
    // front of a wall or a piece of furniture, and never out of the room
    if (!state.sight) aimBack = null;
    if (state.flying && c && outdoors) {
      const fx0 = Math.sin(c.yaw);
      const fz = Math.cos(c.yaw);
      want.at.set(c.x - fx0 * 12.5, craftY + 4.6, c.z - fz * 12.5);
      want.look.set(c.x + fx0 * 6, craftY + 0.2, c.z + fz * 6);
    } else if (state.sight) {
      const s = state.sight;
      aimBack = aimBack === null || s.back < aimBack ? s.back : aimBack + (s.back - aimBack) * Math.min(1, dt * 5);
      V.set(s.x, groundY + s.y, s.z);
      want.look.set(V.x + s.dx * 4, V.y + s.dy * 4, V.z + s.dz * 4);
      want.at.set(V.x - s.dx * aimBack, V.y - s.dy * aimBack, V.z - s.dz * aimBack);
      const a = AREAS[area];
      let k = clearance(area, V, want.at);
      const inside = (q) => q.x > a.x0 + 0.25 && q.x < a.x1 - 0.25 && q.z > a.z0 + 0.25 && q.z < a.z1 - 0.25 && q.y < CEILING[area] - 0.2;
      for (let i = 0; i < 12 && k > 0.05 && !inside(TMP.lerpVectors(V, want.at, k)); i++) k -= 0.08;
      want.at.lerpVectors(V, want.at, Math.max(0.05, k));
    } else {
      const yaw = state.camYaw ?? behindYaw(m.face ?? 0);
      const pitch = clamp(state.camPitch ?? 0.17, -0.25, 1.2);
      const dist = outdoors || OUTDOOR.includes(area) ? 5.6 : 3.6;
      // (looking a little over his head, so more of the street is in view)
      want.look.set(m.x, Math.min(eyeY + 1.75, CEILING[area] - 0.2), m.z);
      // indoors: kept in the room first, then pulled in front of whatever's in the way
      aim(area, m, yaw, pitch, dist);
      let k = clearance(area, want.look, want.at);
      // backed up against a piece of furniture: round to the side that's clear
      // (the side the camera is on now, first) rather than into it
      if (hitBy === 3 && k < 0.5) {
        const now = Math.atan2(cam.at.x - m.x, cam.at.z - m.z) - yaw;
        const side = Math.sin(now) < 0 ? -1 : 1;
        let best = k;
        let bestYaw = yaw;
        for (let i = 0; i < SWING.length && best < 0.5; i++)
          for (let j = 0; j < 2; j++) {
            const dir = j ? -side : side;
            aim(area, m, yaw + dir * SWING[i], pitch, dist);
            const k2 = clearance(area, want.look, want.at);
            if (k2 > best + 1e-3) {
              best = k2;
              bestYaw = yaw + dir * SWING[i];
            }
          }
        aim(area, m, bestYaw, pitch, dist);
        k = clearance(area, want.look, want.at);
      }
      // only the parked cruiser in the way: up over it, rather than in close
      for (let i = 0; i < 8 && hitBy === 2; i++) {
        want.at.y += 0.75;
        k = clearance(area, want.look, want.at);
      }
      if (k < 1) want.at.lerpVectors(want.look, want.at, k);
      want.at.y = Math.max(want.at.y, eyeY + 0.4);
    }
    // (aiming, it's kept on the line, so what's under the crosshair is what he'd hit)
    const ease = jump || state.sight ? 1 : 1 - Math.exp(-dt * (state.flying ? 4.5 : 10));
    cam.at.lerp(want.at, ease);
    cam.look.lerp(want.look, ease);
    cam.area = area;
    cam.flying = !!state.flying;
    // out of Morty's eyes, or from the cruiser's seat (V, lib/viewMode): the
    // blend from behind to there, looking where the walking camera's yaw and
    // lift point (its lift at rest is a level look) or along the cruiser's
    // nose. Total Rickall's aim and an emote are watched from behind.
    cam.k = easeView(cam.k, Boolean(state.first) && !state.sight && !state.emote, dt);
    if (cam.k > 0) {
      const from =
        state.flying && c && outdoors
          ? eyesPose([c.x, cruiser.position.y + SEAT_UP, c.z], c.yaw, clamp((c.vy ?? 0) * 0.03, -0.22, 0.22) - 0.06, { ahead: 0.3 })
          : eyesPose([m.x, mortyY + EYE_H, m.z], (state.camYaw ?? behindYaw(m.face ?? 0)) + Math.PI, 0.17 - (state.camPitch ?? 0.17));
      const at = mixPose({ pos: cam.at.toArray(), look: cam.look.toArray() }, from, cam.k);
      camera.position.fromArray(at.pos);
      camera.lookAt(at.look[0], at.look[1], at.look[2]);
    } else {
      camera.position.copy(cam.at);
      camera.lookAt(cam.look);
    }
    feel.update(dt, camera);

    // the sun's shadows follow whoever you are
    const focus = state.flying && c ? V.set(c.x, 0, c.z) : V.set(m.x, 0, m.z);
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(sunDir, 70);
    sun.castShadow = renderer.shadowMap.enabled;

    // effects asked for since the last frame, where everyone is now
    for (let i = 0; i < pending.length; i++) fire(pending[i][0], pending[i][1]);
    pending.length = 0;
    areas[area].update?.(t, dt, state, camera);
    landingAir.step(dt, t, camera, stage.size.h * stage.ratio);
    if (fx.portal.visible) fx.portal.rotation.y = Math.atan2(camera.position.x - fx.portal.position.x, camera.position.z - fx.portal.position.z);
    fx.update(dt, t);
    if (!bolts && (state.sight || state.bolts?.length || state.boltHits?.length)) {
      bolts = createBoltMeshes(scene, { pool: 16, flashes: 6 });
    }
    if (bolts) {
      bolts.sync(state.bolts ?? []);
      for (const at of state.boltHits ?? []) bolts.flash(at);
      bolts.update(dt);
    }
    floorLight?.update();
    hideFarInk();
    renderer.info.reset();
    stage.render(ms);
    // (a frame the stage held back, its shaders still compiling, is asked for again)
    if (resting && renderer.info.render.calls > 0) rest.drawn(key);
    else rest.missed();
  };

  const fire = (type, d) => {
    const m = morty.group.position;
    // (a task done in flight bursts over the cruiser he's in, not where he got in)
    if (type === 'done') {
      const o = cam.flying ? cruiser.position : m;
      fx.burst(o.x, o.y + 2.1, o.z, 110, 4.5);
    }
    else if (type === 'portal') {
      const p = d.at ?? { x: m.x, z: m.z };
      fx.openPortal(p.x, p.z, 0);
    } else if (type === 'board') {
      fx.ring(cruiser.position.x, 0, cruiser.position.z, 0x9dff5a, 3.5, 0.6);
      fx.burst(cruiser.position.x, cruiser.position.y + 0.6, cruiser.position.z, 40, 3);
    } else if (type === 'land') fx.ring(cruiser.position.x, 0, cruiser.position.z, 0xf2efe6, 6, 0.9);
    // a shot in Total Rickall: sparks where it hit, and a ring on the floor under them
    else if (type === 'shot') {
      fx.burst(d.x, d.y, d.z, d.parasite ? 70 : 30, d.parasite ? 3.2 : 1.6);
      fx.ring(d.x, 0, d.z, d.parasite ? 0x9dff5a : 0xff4d5e, 2.2, 0.5);
    }
  };
  const fxEvent = (type, d = {}) => {
    if (pending.length < 16) pending.push([type, d]);
  };

  // a new look from the wardrobe: Morty made again in it, where he was, and
  // at the wheel
  const setLooks = async (next) => {
    const l = next?.morty;
    if (!l || JSON.stringify(l) === JSON.stringify(look)) return;
    look = l;
    await need([bodyAsset(l)], { clips: ['idle', 'walk', 'run', 'sit'] });
    if (stage.disposed || look !== l) return;
    const was = morty;
    const fresh = makeMorty(l);
    if (fresh) {
      undress();
      fresh.group.scale.setScalar(MORTY_H / fresh.height);
      fresh.group.position.copy(was.group.position);
      fresh.group.rotation.copy(was.group.rotation);
      fresh.group.visible = was.group.visible;
      was.group.removeFromParent();
      scene.add(fresh.group);
      floorLight?.untrack(was.group);
      floorLight?.track(fresh.group, [0.9, 0.9], { contact: mortyShadow });
      morty = fresh;
      undress = dress(morty, l);
      Object.assign(mb, { prev: null, shown: null, looking: false });
    }
    if (pilot) {
      pilot.undress?.();
      pilot.group.removeFromParent();
    }
    if (eyes) pilot = seatPilot(l);
    rest.touch(); // (the wardrobe's open over him: drawn in what he's put on)
  };

  const api = {
    get ground() { return import.meta.env.DEV ? floorLight : null; }, // for the QA scripts
    house: import.meta.env.DEV ? house : null, // for the QA scripts
    air: () => (import.meta.env.DEV ? landingAir.state() : null), // (the weather as drawn, for the QA scripts: ./airDraw.js)
    render,
    prepare: stage.prepare, // (everything sent to the graphics chip before it's seen: ../stage)
    resize: stage.resize,
    fx: fxEvent,
    // a knock of `force` at [x, y, z] (the hit law: a thud, and its shake); a shake of its own
    hit: (force, at) => knocks.onHit(force, at),
    shake: (k) => feel.trauma(k),
    // (./feedback.js's: a hitstop the sim's dt takes through timeScale, an FOV punch; neither moves the camera under reduced motion)
    hitstop: (ms) => feel.hitstop(ms),
    punch: (deg) => feel.punch(deg),
    timeScale: (dt) => feel.scale(dt),
    // behind ?debug: the stage's bloom, the feel, the hit law, and what the page adds (the jump's press)
    tune: (groups = []) => stage.tune([...feelGroups(feel), ...impactGroups(hits), ...springGroups(squash, 'landing squash'), ...groups]),
    setLooks,
    ensureArea,
    setDial,
    hasArea: (id) => compiled.has(id),
    loading: () => loads,
    // where (x, y, z) is on the canvas, in CSS pixels from its top left, as
    // the last frame drew it; null if it's behind the camera
    project(x, y, z) {
      TMP.set(x, y, z).project(camera);
      if (TMP.z > 1) return null;
      return { x: ((TMP.x + 1) / 2) * stage.size.w, y: ((1 - TMP.y) / 2) * stage.size.h };
    },
    // one of the shared clips on Morty (meshyCast.js's play): a cheer, a hit, a
    // shot; layer 'auto' is his upper half while he moves (his legs keep
    // walking), his whole body while he stands
    play: (clip, opts) => morty.play?.(clip, opts?.layer === 'auto' ? { ...opts, layer: mb.moving ? 'upper' : 'full' } : opts) ?? Promise.resolve(false),
    // an area builder's own action, if it has one (the arcade's setBoard(best)); nothing otherwise
    // (a setting asked of an area not built yet, KEPT_ACTS, is kept and given it once it is)
    canSeeResident: (area, from, to) => !crossesWall(area, from.x, from.z, to.x, to.z),
    act(area, name, ...args) {
      if (!areas[area] && KEPT_ACTS.has(name)) (kept[area] ??= {})[name] = args;
      const actions = areas[area]?.actions;
      if (!ASKS.has(name)) rest.touch(); // (an area told to do or show something while he's held: drawn)
      return actions && Object.hasOwn(actions, name) ? actions[name](...args) : undefined;
    },
    info() {
      const i = renderer.info;
      return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, quality: stage.quality, ink: inkShown, tier, models: [...models.keys()].filter((n) => models.get(n)), cast: !!saucer };
    },
    get lost() {
      return stage.lost;
    },
    // (the module's: the renderer held the stage's way round a frame, the
    // governor's level, the canvas's ratio)
    stage,
    dispose() {
      if (stage.disposed) return;
      floorLight?.dispose();
      for (const a of Object.values(areas)) a.dispose?.();
      ghosts.dispose();
      // models a builder never put in the scene
      for (const o of models.values()) if (o && !o.parent) disposeTree(o);
      fx.dispose();
      landingAir.dispose();
      bolts?.dispose();
      glowMat.dispose();
      jets?.dispose();
      saucer?.traverse((o) => o.userData.glass?.dispose());
      cast.dispose();
      mats.dispose();
      stage.dispose();
      if (import.meta.env.DEV && window.__C137__?.api === api) delete window.__C137__;
    },
  };
  if (import.meta.env.DEV) window.__C137__ = { ...(window.__C137__ ?? {}), api, scene };
  return api;
}

// ── stand-ins and plain areas ──

// A room with nothing in it yet: floor and walls, at the area's place, lit
// by the room light (no lamp of its own: a light more or less makes every
// material's shader change).
function plainRoom(kit, id) {
  const a = AREAS[id];
  const group = new THREE.Group();
  const w = a.x1 - a.x0;
  const d = a.z1 - a.z0;
  const cx = (a.x0 + a.x1) / 2;
  const cz = (a.z0 + a.z1) / 2;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), kit.mats.floor(0xc4a77a));
  floor.position.set(cx, -0.05, cz);
  floor.receiveShadow = true;
  group.add(floor);
  const wallMat = kit.mats.wall(0xe9dfc8);
  for (const [x, z, ww, dd] of [[cx, a.z0, w, 0.2], [cx, a.z1, w, 0.2], [a.x0, cz, 0.2, d], [a.x1, cz, 0.2, d]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.8, dd), wallMat);
    wall.position.set(x, 1.4, z);
    wall.receiveShadow = true;
    group.add(wall);
  }
  return { group, light: ROOM_LIGHT };
}

// Outdoors with nothing built yet: ground under its own sky.
function plainGround(kit, id) {
  const a = AREAS[id];
  const group = new THREE.Group();
  const sky = makeSky(560, id === 'street' ? STREET_SKY : { ...ANNEX_SKY, moons: 1 }); // (the annex's builder draws its own moons; this one borrows the sky's)
  group.add(sky.dome);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), kit.mats.floor(id === 'street' ? 0x62b347 : 0x7b5aa6));
  ground.position.set((a.x0 + a.x1) / 2, 0, (a.z0 + a.z1) / 2);
  ground.receiveShadow = true;
  group.add(ground);
  return { group, noInk: [sky.dome], light: id === 'street' ? STREET_LIGHT : ANNEX_LIGHT, update: (t, dt, s, camera) => sky.update(t, camera) };
}

// Morty in shapes, if his model won't load: yellow shirt, blue trousers.
function standInMorty() {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const part = (geo, color, x, y, z) => {
    const mesh = new THREE.Mesh(geo, toon(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    body.add(mesh);
    return mesh;
  };
  const legs = [-0.12, 0.12].map((x) => part(new THREE.CapsuleGeometry(0.1, 0.5, 4, 8), 0x3b5fa8, x, 0.38, 0));
  part(new THREE.CapsuleGeometry(0.24, 0.36, 4, 10), 0xf2d23c, 0, 0.98, 0);
  const arms = [-1, 1].map((s) => {
    const a = part(new THREE.CapsuleGeometry(0.07, 0.45, 4, 8), 0xf2d23c, s * 0.3, 1.0, 0);
    a.rotation.z = s * 0.25;
    return a;
  });
  part(new THREE.SphereGeometry(0.27, 16, 12), 0xf6d2b0, 0, 1.48, 0);
  part(new THREE.IcosahedronGeometry(0.29, 1), 0x6b3a1e, 0, 1.56, -0.05).scale.set(1, 0.8, 1);
  // his eyes: white, round, a dot in each
  for (const s of [-1, 1]) {
    part(new THREE.SphereGeometry(0.075, 10, 8), 0xffffff, s * 0.09, 1.5, 0.23);
    part(new THREE.SphereGeometry(0.02, 6, 4), 0x111111, s * 0.09, 1.5, 0.3);
  }
  return {
    group,
    body,
    height: 1.78,
    update(t, move) {
      legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 9 + i * Math.PI) * 0.5 * move));
      arms.forEach((a, i) => (a.rotation.x = -Math.sin(t * 9 + i * Math.PI) * 0.5 * move));
      body.position.y = Math.abs(Math.sin(t * 9)) * 0.05 * move;
    },
  };
}

// A saucer in shapes, if its model won't load: hull, rim and dome.
function standInSaucer(mats) {
  const g = new THREE.Group();
  const hullMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 0.9, 0.9, 24), mats.toon(0xa0a6ad));
  hullMesh.position.y = 0.75;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.glass);
  dome.position.y = 1.2;
  for (const o of [hullMesh, dome]) {
    o.castShadow = true;
    g.add(o);
  }
  return g;
}

// The cruiser's eyes: its headlights, pale yellow and glowing, with dark
// pupils. update(t, dt, at, fast): they turn to look at `at` ({ x, z }, Morty)
// or ahead, blink now and then, and narrow as `fast` (its share of top speed)
// nears one.
function shipEyes(hull, spots) {
  const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2b8).multiplyScalar(1.25) });
  const black = new THREE.MeshBasicMaterial({ color: 0x15121a });
  const ball = new THREE.SphereGeometry(0.24, 16, 10);
  const dot = new THREE.SphereGeometry(0.11, 12, 8);
  const eyes = spots.map((e) => {
    const g = new THREE.Group();
    g.position.set(e.x, e.y, e.z);
    g.rotation.y = e.turn;
    const w = new THREE.Mesh(ball, white);
    w.scale.z = 0.55;
    const p = new THREE.Mesh(dot, black);
    p.position.z = 0.12;
    p.scale.z = 0.4;
    g.add(w, p);
    hull.add(g);
    return { g, p, turn: e.turn };
  });
  const look = { x: 0, y: 0 };
  const v = new THREE.Vector3();
  let blinkAt = 3;
  return {
    update(t, dt, at, fast) {
      // where to look, in the hull's frame: Morty, or straight ahead
      let wx = 0;
      let wy = 0;
      if (at) {
        hull.updateWorldMatrix(true, false);
        v.set(at.x, 1.2, at.z);
        hull.worldToLocal(v);
        const d = Math.hypot(v.x, v.z) || 1;
        wx = clamp(v.x / d, -1, 1);
        wy = clamp((v.y - 0.9) / d, -0.6, 0.6);
        if (v.z < -0.5) wx = Math.sign(wx || 1); // (behind it: as far round as it goes)
      }
      look.x += (wx - look.x) * Math.min(1, dt * 6);
      look.y += (wy - look.y) * Math.min(1, dt * 6);
      // a blink every few seconds
      if (t > blinkAt + 0.16) blinkAt = t + 2.5 + ((Math.sin(t * 12.9898) * 43758.5453) % 1 + 1) * 2.2;
      const shut = t > blinkAt ? 0.08 : 1;
      const open = shut * (1 - clamp((fast - 0.6) / 0.4, 0, 1) * 0.5);
      for (const e of eyes) {
        e.g.scale.y = open;
        e.p.position.x = look.x * 0.11 - Math.sin(e.turn) * 0.03;
        e.p.position.y = look.y * 0.1;
      }
    },
  };
}
