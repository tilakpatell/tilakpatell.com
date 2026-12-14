// The Central Finite Curve, a universe of its own (the design:
// docs/superpowers/specs/2026-12-09-the-curve-its-own-universe-design.md):
// Rick's cruiser flown as the universe map flies it (the universe's flight
// rig, universe/shared/rig.js: ship.js's step in the Curve's own space,
// space.js, at the crew's tiers for the cruiser; the visitor's flight
// settings on the keys and the stick, controls.js's steerInput; the chase
// camera eased after the ship, the speed's feel, its lens, streaks and
// shake, the model's pose, its exhaust and its engine's sound, all the
// map's), inside the Curve's wall, under
// the show's sky, round the Citadel, the Curve's sun and the ten worlds
// (drawn by the map's own builders, as the map draws them). Travel is by
// Rick's portal gun (travel.js): J opens a portal to a place, flown
// through it the ship comes out beside it. Near a place and slow, E lands
// (the page goes to its address); U opens a portal home, out to the map.
// Come in from the map through the rift, it plays the crossing’s end
// (emergeOut.js): the cruiser shoots out of Rick’s portal, the camera
// swinging round behind it, and the stick is handed back; the portal stays
// open behind it, the way home (emergeOut.js’s homeFrom and keepHome).
//
// create(canvas, ctx) → { render(ms, now), resize(w, h), prepare(onProgress, { alive }), dispose(), …the page's calls }
// ctx.at: the place it opens beside (places.js's startOf); ctx.controls: the
// visitor's flight settings (universe/useControls.js's); ctx.tiers: the crew's
// tiers for the cruiser, Mk I to V (ships/tiers.js's tiersOf), both kept up
// to date by update(next).
// the page's calls (runtime's world.scene): jump(id), home(), land(), stick(x, y), press(key, on), where()
// What it tells the page (ctx.onEvent): { type: 'ready' }, { type: 'near',
// id, label } (id null when it's left), { type: 'line', who, text },
// { type: 'portal', to, open }, { type: 'cross' } (into the goo: the page's
// flash), { type: 'arrived', id }, { type: 'leave', to } (the page goes).

import * as THREE from 'three';
import { FLIGHT_FEEL, FOV, SHIP, camFollowK, catchUp, chaseViewOf, coreStats, createShipFollow, driveShip, feelSpeed, lensOf, newView, noseOf, padAxes, poseShip, pulsedSpace, readControls, shipEngine, spawn, step, steerInput, throttleMem } from '../universe/shared/rig';
import { createEngines, createShipExhaust } from '../universe/shared/flying';
import { statsOf } from '../universe/shared/fit';
import { buildPlanet } from '../universe/planets';
import { citadelModel } from '../universe/citadelModel';
import { buildShip } from '../universe/shipModels';
import { takeShip } from '../universe/shipLoad';
import { byId } from '../universe/universes';
import { device } from '../../lib/device';
import { audioContext } from '../../lib/audio';
import { createFeel } from '../../lib/three/feel';
import { createSpeedFeel, feltBy } from '../../lib/flight/speedFeel';
import { createSpeedFx } from '../../lib/three/speedFx';
import { disposeTree } from '../../lib/three/renderer';
import { setJumpShip } from '../../lib/jumpShip';
import { takeEmerge } from '../../lib/emerge';
import { CURVE_EDGE, PLACES, SUN, crashPlace, placeById, startOf } from './places';
import { curveSpace } from './space';
import { flare, keepInside, nearness } from './rules';
import { bubbles } from './bubbles';
import { arrival, homePull, openPortal, portalGone, portalOpen, throughPortal } from './travel';
import { lineFor } from './lines';
import { createSky } from './sky';
import { createWall } from './wall';
import { createSun } from './sun';
import { createPortalDraw } from './portalDraw';
import { createKeys } from './keys';
import { createCurveTraffic } from './traffic';
import { createHunt } from './hunt';
import { createCurveFleet } from './fleet';
import { createCurvePad } from './pad';
import { readPad } from '../games/pad';
import { createEmergeOut, flyOut, handsOn, homeBehind, homeFrom, keepHome, shotView } from './emergeOut';
import { settle } from '../../lib/settle';
import { prepareScene } from '../../lib/three/gpuWork';
import { shareSteps } from '../worlds/loadingSteps';

// the universe map's keys (universe/scene.js's KEYS), and the Curve's own
const KEYS = { w: 'up', s: 'down', a: 'a', d: 'd', arrowleft: 'left', arrowright: 'right', arrowup: 'pitchUp', arrowdown: 'pitchDown', ' ': 'boost', shift: 'boost' };
const FAR = 30000; // the camera's far plane: the sky is drawn just inside it
const LAND_AT = 3; // how near a place's middle it offers a landing, in its radii
const HOME = '/universe/rickmorty'; // out of the Curve: beside Rick and Morty's world on the map
const CROSS = 0.35; // seconds from into the goo to out the other side (the page's flash covers it)
const KIND = 'cruiser'; // Rick's, whoever's crew is flying it
const RING_NEAR = 900; // how near the Citadel its saucers' rings are drawn
const GAZORPAZORP = placeById('gazorpazorp'); // (where the Gazorpians hunt)
const PLAIN = readControls(null); // (the flight settings as they come, till the page's are in)

export function create(canvas, ctx) {
  const { renderer } = ctx.rt.gfx;
  // (the device's detail: a lighter sky and lighter worlds under 'high', the map's own tiers)
  const detail = device().detail ?? device().tier;
  const small = detail === 'low' || detail === 'mid';
  const reduced = Boolean(ctx.reduced);
  let props = ctx;
  const emit = (e) => ctx.onEvent?.(e);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, FAR);
  scene.add(camera); // (it carries the speed's streaks)
  // what the cruiser flies like: its own Mk I made over by the crew's tiers
  // for it (ships/profiles.js's coreStats), stock otherwise, as on the map; and
  // the Curve's space at its pulse drive's tier (ship.js's pulsedSpace)
  const plain = curveSpace();
  let tiersAt = null;
  let stats = null;
  let space = plain;
  const restat = (tiers) => {
    const key = JSON.stringify(tiers ?? {});
    if (key === tiersAt) return;
    tiersAt = key;
    const core = coreStats(KIND, tiers ?? {});
    stats = statsOf(KIND, undefined, null, null, undefined, core);
    space = pulsedSpace(plain, core.pulse);
    exhaust.paint(null, tiers?.engines ?? 1);
  };
  const controls = () => props.controls ?? PLAIN;

  // the light: the Curve's sun, from where it stands onto wherever the ship is (a
  // directional light, as the map's key is: the ships' liveries read one), and a
  // cool sky and violet ground bounce so the shaded side still shows its form
  scene.add(new THREE.HemisphereLight('#c5e9e8', '#7470a7', 1.0));
  const sunLight = new THREE.DirectionalLight('#fff0b6', 2.35);
  sunLight.position.set(...SUN.at);
  scene.add(sunLight, sunLight.target);

  const sky = createSky(scene, { small });
  const wall = createWall(scene, bubbles());
  const sun = createSun(scene);
  const portalDraw = createPortalDraw(scene);
  // its people and ships: the traffic through its portals, the Council's rings
  // round the Citadel and the Gazorpians' hunt (traffic.js, hunt.js, fleet.js)
  const traffic = createCurveTraffic();
  const hunt = createHunt();
  const fleet = createCurveFleet(scene, { renderer });

  // the worlds, as the map draws them, each lit from the Curve's sun
  const worlds = [];
  for (const p of PLACES) {
    if (p.id === 'citadel') continue;
    const u = byId(p.id);
    if (!u) continue;
    const toSun = new THREE.Vector3(...SUN.at).sub(new THREE.Vector3(...p.at)).normalize();
    const w = buildPlanet(u, { small }, { sun: toSun, tier: detail === 'ultra' ? 'high' : detail });
    w.group.position.set(...p.at);
    scene.add(w.group);
    worlds.push(w);
  }
  // the Citadel, as the map's model (drawn for a radius of 18: deepspace.js)
  const citadel = new THREE.Group();
  scene.add(citadel);
  const owned = [];
  const citadelIn = citadelModel(citadel, placeById('citadel').r / 18, owned).then(() => ctx.invalidate()); // (prepare waits on it)

  // the ship: Rick's cruiser, its stand-in until the model's made, its
  // exhaust and its engine's sound as on the map (shipExhaust.js, sounds.js)
  const model = buildShip(KIND, {});
  scene.add(model.group);
  // (the ship the crossing home takes with it, through Rick's portal home: hyperspace3d/rideShip.js, lib/jumpShip.js)
  // (and its portal, where it shows and on its clock, so Rick’s portal home takes it up there and swirls on from it:
  // hyperspace3d/crossingScene.js)
  const unsetJumpShip = setJumpShip(() => ({ object: model.pivot, engines: model.engines, portal: { t: state.t, frame: portalDraw.onScreen(camera) } }));
  const engines = createEngines({ parent: scene, max: 32, steps: small ? 8 : 18 });
  const exhaust = createShipExhaust({ parent: scene, engines, small });
  exhaust.mount(KIND, model);
  restat(ctx.tiers);
  let disposed = false;
  // (prepare waits on it, the veil kept up till it's in: ten seconds at most, as the map waits on its own)
  const shipBy = performance.now() + 10000;
  const shipIn = takeShip(KIND)
    .then((c) => {
      if (!c?.group) return;
      if (disposed || !model.mount(c.group, { update: c.update, drive: c.drive, dispose: c.dispose, ownGlow: true, tint: c.tint })) c.dispose?.();
      else exhaust.mounted(c.engines);
      ctx.invalidate();
    })
    .catch(() => {});
  // (the engine's heard from the visitor's first key or touch: a browser lets no sound start before one)
  let engine = null;
  const heard = () => {
    audioContext();
    if (!engine && !disposed) engine = shipEngine(KIND);
  };
  window.addEventListener('keydown', heard);
  window.addEventListener('pointerdown', heard);

  const start = startOf(ctx.at);
  const first = spawn(null, arrival(start));
  // (come in through the rift, the crossing’s end is the Curve’s to play: the ship held in Rick’s portal till
  // the overlay’s way out begins, then out of it; taken here, once, where the ship is placed: lib/emerge.js)
  const cameIn = takeEmerge('rift');
  let emerging = createEmergeOut(cameIn, first, { reduced });
  let leftHome = false; // (the portal it came out of handed over as the way home: once)
  const state = {
    ship: first,
    t: 0,
    stick: null,
    shake: 0, // the shake asked for this frame (the speed's jolt and rumble: speedFeel.js's feltBy)
    flare: 1,
    streak: 0,
    surge: 0,
    catchUp: 1, // the ship's step kept on the wall clock on a slow device (handling.js's catchUp)
    portal: cameIn && reduced ? homeBehind(first, 0) : null, // (with less motion no shot: the way home stands behind it)
    crossing: null, // { to, at }: into the goo, out the other side at `at`
    flareAt: null,
    flareBorn: -99,
    wallSaid: false,
    near: null,
    lines: 0,
  };
  const say = (kind) => {
    const l = lineFor(kind, state.lines++);
    if (l) emit({ type: 'line', who: l[0], text: l[1] });
  };

  // the keys (as the map's, let go when the window loses focus: keys.js)
  const activeDialog = () => [...document.querySelectorAll('[aria-modal="true"], [data-pad-menu], #guide-panel')].filter((el) => el.getClientRects().length).at(-1);
  const held = createKeys(KEYS, { blocked: () => document.hidden || !document.hasFocus() || props.padState?.current?.blocked || Boolean(activeDialog()) });
  const samplePad = createCurvePad();
  let gamepad = null;

  const size = { w: 1, h: 1 };
  // the camera, the speed's feel and the shake, the map's (flightRig.js,
  // lib/flight/speedFeel.js, lib/three/speedFx.js, lib/three/feel.js)
  const camQ = new THREE.Quaternion();
  const followShip = createShipFollow(camQ);
  let camQOn = false; // (off: put straight onto the ship's way round, next frame)
  const view = newView();
  const back = new THREE.Vector3();
  const speedFeel = createSpeedFeel();
  const speedFx = createSpeedFx({ small });
  camera.add(speedFx.group);
  const travelVelocity = [0, 0, 0];
  const feel = createFeel({ calm: reduced, offset: FLIGHT_FEEL.offset });
  feel.set({ decay: FLIGHT_FEEL.decay, roll: FLIGHT_FEEL.roll });
  // the hands on the stick, the map's (controls.js's steerInput): the keys
  // eased in, the throttle the settings may set, and the touch stick as a
  // controller's (its x the turn, its y the nose, inverted if the settings say)
  const ease = { turn: 0, climb: 0 };
  const throttleSet = throttleMem();
  const thumbs = { throttle: 0, turn: 0, climb: 0, roll: 0, strafe: 0 };

  const into = (to) => {
    if (state.crossing) return;
    state.crossing = { to, at: state.t + CROSS };
    // (home, the page's crossing takes the ship to the map itself: `home` where)
    emit({ type: 'cross', to, ...(to === 'home' ? { home: HOME } : {}) });
  };
  const out = () => {
    const { to } = state.crossing;
    state.crossing = null;
    state.portal = null;
    if (to === 'home') {
      emit({ type: 'leave', to: HOME });
      return;
    }
    const place = startOf(to);
    state.ship = { ...spawn(null, arrival(place)), speed: SHIP.cruise };
    camQOn = false;
    emit({ type: 'arrived', id: place.id });
  };

  const steering = (dt) => {
    const c = controls();
    let pad = gamepad ? padAxes(gamepad, c) : null;
    if (state.stick) {
      thumbs.turn = state.stick.x;
      thumbs.climb = -state.stick.y * (c.invert ? -1 : 1);
      pad = thumbs;
    }
    const input = steerInput({ keys: held.keys, ease, throttle: throttleSet, boost: Boolean(held.keys.boost || gamepad?.a), pad, padRaw: gamepad, c, dt });
    input.tune = stats;
    if (input.boost && input.throttle > 0) {
      const n = noseOf(state.ship);
      input.overdrive = space.overdriveAt(state.ship.x, state.ship.y, state.ship.z, n);
    }
    return input;
  };

  // (`coast`: the throttle the rift’s shot leaves it with, kept while the pilot sets none: emergeOut.js)
  let landing = false;
  const landAt = (place, approach) => {
    if (!place || landing || state.crossing) return false;
    landing = true;
    emit({ type: 'leave', to: place.to, approach });
    return true;
  };
  const fly = (dt, coast = 0) => {
    const input = steering(dt);
    if (coast > 0 && input.throttle === 0) input.throttle = coast;
    if (!reduced && input.throttle === 0 && homePull(state.ship, state.portal, state.t)) input.throttle = 1;
    const before = state.ship;
    const moved = step(state.ship, input, dt * state.catchUp, space.solids, space); // (the wall clock's time on a slow device)
    const kept = keepInside(moved.ship);
    state.ship = kept.ship;
    if (moved.events.length && landAt(crashPlace(moved.events), 'crash')) return input;
    if (kept.hit) {
      state.flareAt = kept.hit;
      state.flareBorn = state.t;
      if (!state.wallSaid) {
        state.wallSaid = true;
        say('wall');
      }
    }
    if (state.portal) {
      state.portal = keepHome(state.portal, state.ship, state.t); // (the portal home left behind: emergeOut.js)
      if (throughPortal(before, state.ship, state.portal, state.t)) into(state.portal.to);
      else if (portalGone(state.portal, state.t)) {
        state.portal = null;
        emit({ type: 'portal', to: null, open: false });
      }
    }
    // a burst of speed, super speed and the drop back out, as on the map
    feltBy(feelSpeed(speedFeel, state.ship, input, { pulse: space.pulse ?? SHIP.pulse, dt, reduced, velocity: travelVelocity }), state);
    return input;
  };

  // within a few radii of a place and slow enough: its landing is offered
  const nearPlace = () => {
    const s = state.ship;
    if (Math.abs(s.speed) > SHIP.boost * 1.2) return null;
    for (const p of PLACES) if (Math.hypot(s.x - p.at[0], s.y - p.at[1], s.z - p.at[2]) < p.r * LAND_AT + 2) return p;
    return null;
  };

  // behind the ship, its way round eased after the ship's (flight.js's
  // camFollowK, the settings' Camera), further back the faster it goes
  // (or where the rift’s shot has it, drawn on the chase view, so the chase view takes over with no jump)
  const place = (input, dt, pose = null) => {
    const s = state.ship;
    followShip(s, camFollowK(controls().camera, false), dt * state.catchUp, !camQOn || reduced);
    camQOn = true;
    chaseViewOf(s, camQ, { pace: speedFeel.look.pace, streak: state.streak, surge: state.surge }, view);
    if (pose) shotView(pose, s, camQ, view, camera);
    else {
      camera.quaternion.copy(view.quat);
      camera.position.copy(view.target).addScaledVector(back.set(0, 0, 1).applyQuaternion(view.quat), view.dist);
    }
    poseShip(model, s, input, { t: state.t, reduced });
    driveShip(model, exhaust, engine, s, input, { dt, boosting: state.streak > 0.3, on: !state.crossing && !document.hidden });
    sunLight.target.position.set(s.x, s.y, s.z);
  };
  const IDLE = Object.freeze({ throttle: 0, turn: 0, climb: 0, boost: false });
  // the rift’s shot while the pilot’s hands are off it: the ship held in the goo, then out at its rush (emergeOut.js’s
  // flyOut), its speed felt as any flight’s is; the model’s throttle and burner the shot’s
  const shoot = (shot, dt) => {
    if (shot.s !== null) state.ship = flyOut(state.ship, shot.s, shot.step, stats);
    feltBy(feelSpeed(speedFeel, state.ship, IDLE, { pulse: space.pulse ?? SHIP.pulse, dt, reduced, velocity: travelVelocity }), state);
    return shot.drive;
  };

  let saidReady = false;
  // (straight to the screen, untoned: the runtime's renderer is shared, so
  // each frame sets it so, and prepare before its shaders are made for it)
  const toScreen = () => {
    renderer.setRenderTarget(null);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  };
  let lastFrame = 0;
  const render = (ms, now = performance.now()) => {
    const dt = Math.max(ms, 0) / 1000;
    state.catchUp = catchUp(ms, lastFrame ? now - lastFrame : ms);
    lastFrame = now;
    state.t += dt;
    const t = state.t;
    const panels = props.padState?.current ?? {};
    const dialog = activeDialog();
    const blocked = document.hidden || !document.hasFocus() || panels.blocked || Boolean(dialog);
    if (blocked) {
      held.clear();
      state.stick = null;
    }
    const reading = samplePad(readPad(), blocked, panels.menu && (!dialog || dialog.matches('.hud-pause')));
    gamepad = reading.pad;
    for (const action of Object.keys(reading.presses)) emit({ type: 'pad', action });
    let input = IDLE;
    const padHands = gamepad && (gamepad.lx || gamepad.ly || gamepad.rx || gamepad.ry || gamepad.a || gamepad.lt);
    const shot = emerging?.frame(dt * state.catchUp, handsOn(held.keys, state.stick || padHands)) ?? null;
    if (emerging && !shot) emerging = null;
    if (shot?.began) say('arrive');
    // (the pilot has the stick: the portal it came out of is the way home now, the scene’s own open portal,
    // unless the gun or U has opened another already)
    if (shot && !shot.held && !leftHome) {
      leftHome = true;
      if (!state.portal && !state.crossing) {
        state.portal = homeFrom(shot.portal, t);
        emit({ type: 'portal', to: 'home', open: true });
      }
    }
    if (state.crossing) {
      if (t >= state.crossing.at) out();
    } else if (shot?.held) input = shoot(shot, dt);
    else input = fly(dt, shot?.coast ?? 0);
    const near = nearPlace();
    if ((near?.id ?? null) !== (state.near?.id ?? null)) {
      state.near = near;
      emit({ type: 'near', id: near?.id ?? null, label: near?.label ?? null });
      if (near) say('land');
    }
    place(input, dt, shot?.pose);
    // the lens widening with the speed, and the speed's shake on top (none with reduced motion: the feel's calm)
    const fov = FOV + (reduced ? 0 : lensOf({ look: speedFeel.look }));
    if (Math.abs(camera.fov - fov) > 0.005) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (state.shake > 0) {
      const left = feel.state().trauma;
      if (state.shake > left) feel.trauma(state.shake - left);
      state.shake = 0;
    }
    if (feel.state().trauma > 0) {
      feel.setBaseFov(camera.fov);
      feel.update(dt, camera);
    }
    camera.updateMatrixWorld();
    speedFx.update(dt, speedFeel.look, { shown: !state.crossing, velocity: travelVelocity, space: scene, camera });
    exhaust.update(dt, t, camera);
    engines.update(t, camera, size.h * renderer.getPixelRatio());
    const s = state.ship;
    const sceneryTime = reduced ? 0 : t;
    sky.update(camera, sceneryTime);
    wall.update(sceneryTime, s, nearness(Math.hypot(s.x, s.y, s.z)), state.flareAt, flare(t - state.flareBorn));
    sun.update(sceneryTime, camera);
    for (const w of worlds) w.update?.(t, camera);
    const nose = noseOf(s);
    traffic.update(dt, t, s, nose, PLACES, CURVE_EDGE);
    const pack = hunt.update(dt, t, s, nose, { home: GAZORPAZORP, away: Boolean(state.crossing) || landing });
    if (pack.said) say(`hunt-${pack.said}`);
    fleet.update(t, { trips: traffic.live, ringNear: Math.hypot(s.x, s.y, s.z) < RING_NEAR, hunt: pack });
    if (state.portal) portalDraw.show(state.portal, portalOpen(state.portal, t), sceneryTime, state.portal.to === 'home'); // (home: its tunnel down through it)
    else if (shot?.portal && !leftHome) portalDraw.show(shot.portal, shot.k, sceneryTime); // (the rift’s, the ship coming out of it, till it’s the way home)
    else portalDraw.hide();
    toScreen();
    renderer.render(scene, camera);
    if (!saidReady) {
      saidReady = true;
      emit({ type: 'ready' });
      if (!emerging) say('arrive'); // (come in through the rift, as the overlay opens onto it)
      if (state.portal) emit({ type: 'portal', to: state.portal.to, open: true }); // (the way home behind it, with less motion)
    }
    return true;
  };

  const api = {
    jump(id) {
      const p = placeById(id);
      if (!p || state.crossing || emerging?.take() === false) return false;
      state.portal = openPortal(state.ship, p.id, state.t);
      emit({ type: 'portal', to: p.id, open: true });
      say('portal');
      return true;
    },
    home() {
      if (state.crossing || emerging?.take() === false) return false;
      state.portal = openPortal(state.ship, 'home', state.t);
      emit({ type: 'portal', to: 'home', open: true });
      say('home');
      return true;
    },
    land() {
      return landAt(state.near, 'land');
    },
    stick(x, y) {
      state.stick = x || y ? { x, y } : null;
    },
    press(key, on) {
      held.set(key, on);
    },
    // (with the way its nose points and the Gazorpians on it, for the console's chart: CurveChart.jsx)
    where: () => ({ ...state.ship, near: state.near?.id ?? null, portal: state.portal ? { ...state.portal } : null, nose: noseOf(state.ship), hunt: hunt.state.ships.map((s) => s.at) }),
  };
  if (import.meta.env?.DEV) {
    window.__CURVE__ = {
      ...api,
      state,
      traffic,
      hunt,
      keys: held.keys,
      teleport: (x, y, z, heading = 0, pitch = 0) => {
        state.ship = { ...spawn(null, { x, y, z, heading }), pitch };
        camQOn = false;
        emerging?.dispose();
        emerging = null;
      },
      scene,
      renderer,
    };
  }

  return {
    ...api,
    resize(w, h) {
      size.w = Math.max(1, w);
      size.h = Math.max(1, h);
      camera.aspect = size.w / size.h;
      camera.updateProjectionMatrix();
    },
    render,
    // The veil's stages, as the universe map's (worlds/loadingSteps'
    // flightStages, Curve.jsx's veil): the Curve made, the Citadel's model
    // in (the worlds are drawn on the spot); your ship, the cruiser's own
    // model in; then first light, everything sent to the graphics chip a
    // slice at a time (lib/three/gpuWork), so nothing's shown half made.
    async prepare(onProgress, { alive = () => true } = {}) {
      const step = shareSteps((v, s) => onProgress?.(v, s));
      const live = () => alive() && !disposed;
      step('world', 0, 'load');
      await Promise.all([settle(citadelIn, 20000), settle(fleet.ready, 10000)]);
      if (!live()) return;
      step('world', 1, 'load');
      step('ship', 0, 'ship');
      await settle(shipIn, Math.max(0, shipBy - performance.now()));
      if (!live()) return;
      step('ship', 1, 'ship');
      toScreen();
      await prepareScene({ renderer, roots: [scene], scene, camera, render: () => renderer.render(scene, camera), onProgress: (v, s) => step('prepare', v, s), alive: live });
    },
    // the page's props anew: the visitor's flight settings, read as they're used, and the crew's tiers
    update(next) {
      props = next;
      restat(next.tiers);
    },
    dispose() {
      disposed = true;
      emerging?.dispose();
      unsetJumpShip();
      window.removeEventListener('keydown', heard);
      window.removeEventListener('pointerdown', heard);
      engine?.stop();
      engine = null;
      held.dispose();
      speedFx.dispose();
      exhaust.dispose();
      engines.dispose();
      sky.dispose();
      wall.dispose();
      sun.dispose();
      portalDraw.dispose();
      fleet.dispose();
      for (const w of worlds) {
        scene.remove(w.group);
        disposeTree(w.group);
      }
      for (const m of owned) m.dispose?.();
      disposeTree(citadel);
      model.dispose?.();
      scene.clear();
      if (import.meta.env?.DEV && window.__CURVE__?.scene === scene) delete window.__CURVE__;
    },
  };
}
