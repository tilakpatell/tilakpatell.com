// The Central Finite Curve, a universe of its own (the design:
// docs/superpowers/specs/2026-12-09-the-curve-its-own-universe-design.md):
// Rick's cruiser flown as the universe map flies it (universe/ship.js's
// step, in the Curve's own space: space.js), inside the Curve's wall, under
// the show's sky, round the Citadel, the Curve's sun and the ten worlds
// (drawn by the map's own builders, as the map draws them). Travel is by
// Rick's portal gun (travel.js): J opens a portal to a place, flown
// through it the ship comes out beside it. Near a place and slow, E lands
// (the page goes to its address); U opens a portal home, out to the map.
//
// create(canvas, ctx) → { render(ms, now), resize(w, h), dispose(), …the page's calls }
// ctx.at: the place it opens beside (places.js's startOf).
// the page's calls (runtime's world.scene): jump(id), home(), land(), stick(x, y), press(key, on), where()
// What it tells the page (ctx.onEvent): { type: 'ready' }, { type: 'near',
// id, label } (id null when it's left), { type: 'line', who, text },
// { type: 'portal', to, open }, { type: 'cross' } (into the goo: the page's
// flash), { type: 'arrived', id }, { type: 'leave', to } (the page goes).

import * as THREE from 'three';
import { FOV, chaseDist } from '../universe/flight';
import { SHIP, noseOf, spawn, step } from '../universe/ship';
import { DEFAULTS, easeKeys, keyAxes, keyFlies } from '../universe/controls';
import { buildPlanet } from '../universe/planets';
import { citadelModel } from '../universe/citadelModel';
import { buildShip } from '../universe/shipModels';
import { takeShip } from '../universe/shipLoad';
import { byId } from '../universe/universes';
import { fromAngles } from '../../lib/flight/orient';
import { device } from '../../lib/device';
import { disposeTree } from '../../lib/three/renderer';
import { PLACES, SUN, placeById, startOf } from './places';
import { curveSpace } from './space';
import { flare, keepInside, nearness } from './rules';
import { bubbles } from './bubbles';
import { arrival, openPortal, portalGone, portalOpen, throughPortal } from './travel';
import { lineFor } from './lines';
import { createSky } from './sky';
import { createWall } from './wall';
import { createSun } from './sun';
import { createPortalDraw } from './portalDraw';

// the universe map's keys (universe/scene.js's KEYS), and the Curve's own
const KEYS = { w: 'up', s: 'down', a: 'a', d: 'd', arrowleft: 'left', arrowright: 'right', arrowup: 'pitchUp', arrowdown: 'pitchDown', ' ': 'boost', shift: 'boost' };
const FAR = 30000; // the camera's far plane: the sky is drawn just inside it
const LAND_AT = 3; // how near a place's middle it offers a landing, in its radii
const HOME = '/universe/rickmorty'; // out of the Curve: beside Rick and Morty's world on the map
const CROSS = 0.35; // seconds from into the goo to out the other side (the page's flash covers it)

export function create(canvas, ctx) {
  const { renderer } = ctx.rt.gfx;
  // (the device's detail: a lighter sky and lighter worlds under 'high', the map's own tiers)
  const detail = device().detail ?? device().tier;
  const small = detail === 'low' || detail === 'mid';
  const emit = (e) => ctx.onEvent?.(e);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, FAR);
  const space = curveSpace();

  // the light: the Curve's sun, from where it stands onto wherever the ship is (a
  // directional light, as the map's key is: the ships' liveries read one), and a
  // little everywhere so a night side isn't black
  scene.add(new THREE.AmbientLight('#8a86c8', 0.5));
  const sunLight = new THREE.DirectionalLight('#f4ffd8', 2.4);
  sunLight.position.set(...SUN.at);
  scene.add(sunLight, sunLight.target);

  const sky = createSky(scene, { small });
  const wall = createWall(scene, bubbles());
  const sun = createSun(scene);
  const portalDraw = createPortalDraw(scene);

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
  citadelModel(citadel, placeById('citadel').r / 18, owned).then(() => ctx.invalidate());

  // the ship: Rick's cruiser, its stand-in until the model's made
  const model = buildShip('cruiser', {});
  scene.add(model.group);
  let disposed = false;
  takeShip('cruiser')
    .then((c) => {
      if (!c?.group) return;
      if (disposed || !model.mount(c.group, { update: c.update, dispose: c.dispose, ownGlow: true, tint: c.tint })) c.dispose?.();
      ctx.invalidate();
    })
    .catch(() => {});

  const start = startOf(ctx.at);
  const state = {
    ship: spawn(null, arrival(start)),
    t: 0,
    keys: {},
    eased: {},
    stick: null,
    portal: null,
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

  // the keys (as the map's, never while typing in a field)
  const keyOf = (e) => KEYS[e.key.toLowerCase()];
  const down = (e) => {
    if (!keyFlies(e.target, e.key)) return;
    const k = keyOf(e);
    if (k) {
      state.keys[k] = true;
      e.preventDefault();
    }
  };
  const up = (e) => {
    const k = keyOf(e);
    if (k) state.keys[k] = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);

  const size = { w: 1, h: 1 };
  const shipQ = new THREE.Quaternion();
  const aim = new THREE.Vector3();

  const into = (to) => {
    if (state.crossing) return;
    state.crossing = { to, at: state.t + CROSS };
    emit({ type: 'cross' });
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
    emit({ type: 'arrived', id: place.id });
  };

  const fly = (dt) => {
    const input = keyAxes(state.keys, DEFAULTS);
    easeKeys(state.eased, input, dt, DEFAULTS);
    if (state.stick) {
      input.turn = Math.max(-1, Math.min(1, (input.turn || 0) + state.stick.x));
      input.climb = Math.max(-1, Math.min(1, (input.climb || 0) - state.stick.y));
    }
    if (state.keys.boost) input.boost = true;
    if (input.boost && input.throttle > 0) {
      const n = noseOf(state.ship);
      input.overdrive = space.overdriveAt(state.ship.x, state.ship.y, state.ship.z, n);
    }
    const before = state.ship;
    const moved = step(state.ship, input, dt, space.solids, space).ship;
    const kept = keepInside(moved);
    state.ship = kept.ship;
    if (kept.hit) {
      state.flareAt = kept.hit;
      state.flareBorn = state.t;
      if (!state.wallSaid) {
        state.wallSaid = true;
        say('wall');
      }
    }
    if (state.portal) {
      if (throughPortal(before, state.ship, state.portal, state.t)) into(state.portal.to);
      else if (portalGone(state.portal, state.t)) {
        state.portal = null;
        emit({ type: 'portal', to: null, open: false });
      }
    }
  };

  // within a few radii of a place and slow enough: its landing is offered
  const nearPlace = () => {
    const s = state.ship;
    if (Math.abs(s.speed) > SHIP.boost * 1.2) return null;
    for (const p of PLACES) if (Math.hypot(s.x - p.at[0], s.y - p.at[1], s.z - p.at[2]) < p.r * LAND_AT + 2) return p;
    return null;
  };

  const place = () => {
    const s = state.ship;
    const n = noseOf(s);
    const d = chaseDist({ speed: s.speed, boost: SHIP.boost });
    camera.position.set(s.x - n[0] * d, s.y - n[1] * d + d * 0.22, s.z - n[2] * d);
    aim.set(s.x + n[0] * 2, s.y + n[1] * 2, s.z + n[2] * 2);
    camera.lookAt(aim);
    model.group.position.set(s.x, s.y, s.z);
    shipQ.set(...fromAngles(s.heading, s.pitch || 0, s.bank || 0));
    model.group.quaternion.copy(shipQ);
    sunLight.target.position.set(s.x, s.y, s.z);
  };

  let saidReady = false;
  const render = (ms) => {
    const dt = Math.min(Math.max(ms / 1000, 0), 0.1);
    state.t += dt;
    const t = state.t;
    if (state.crossing) {
      if (t >= state.crossing.at) out();
    } else fly(dt);
    const near = nearPlace();
    if ((near?.id ?? null) !== (state.near?.id ?? null)) {
      state.near = near;
      emit({ type: 'near', id: near?.id ?? null, label: near?.label ?? null });
      if (near) say('land');
    }
    place();
    const s = state.ship;
    sky.update(camera, t);
    wall.update(t, s, nearness(Math.hypot(s.x, s.y, s.z)), state.flareAt, flare(t - state.flareBorn));
    sun.update(t, camera);
    for (const w of worlds) w.update?.(t, camera);
    if (state.portal) portalDraw.show(state.portal, portalOpen(state.portal, t), t);
    else portalDraw.hide();
    model.update?.(t);
    renderer.setRenderTarget(null);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.render(scene, camera);
    if (!saidReady) {
      saidReady = true;
      emit({ type: 'ready' });
      say('arrive');
    }
    return true;
  };

  const api = {
    jump(id) {
      const p = placeById(id);
      if (!p || state.crossing) return false;
      state.portal = openPortal(state.ship, p.id, state.t);
      emit({ type: 'portal', to: p.id, open: true });
      say('portal');
      return true;
    },
    home() {
      if (state.crossing) return false;
      state.portal = openPortal(state.ship, 'home', state.t);
      emit({ type: 'portal', to: 'home', open: true });
      say('home');
      return true;
    },
    land() {
      if (!state.near) return false;
      emit({ type: 'leave', to: state.near.to });
      return true;
    },
    stick(x, y) {
      state.stick = x || y ? { x, y } : null;
    },
    press(key, on) {
      if (Object.values(KEYS).includes(key)) state.keys[key] = on;
    },
    where: () => ({ ...state.ship, near: state.near?.id ?? null, portal: state.portal ? { ...state.portal } : null }),
  };
  if (import.meta.env?.DEV) {
    window.__CURVE__ = {
      ...api,
      state,
      teleport: (x, y, z, heading = 0, pitch = 0) => (state.ship = { ...spawn(null, { x, y, z, heading }), pitch }),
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
    dispose() {
      disposed = true;
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      sky.dispose();
      wall.dispose();
      sun.dispose();
      portalDraw.dispose();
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
