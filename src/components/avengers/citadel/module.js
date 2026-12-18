// The Citadel at the End of Time, the world module (the design,
// docs/superpowers/specs/2026-12-13-marvel-citadel-design.md, §4.4; lane M4:
// the first stretch). On the runtime's node renderer: the shelf you stand on,
// the causeway's three flights up the asteroid, the carved front whose doors
// open by themselves, and the hall whose floor is a clock and over which the
// pendulum swings. Every solid thing is a model made for it
// (../manifest.js, ./world/places.js) or rock made by rule (./world/rock.js).
//
// Props: { reduced }. The world tells the page 'place' { name } as you move
// between the stretch's parts, 'doors' { open } as they open and close, and
// 'arrived' { hall } the first time you stand in the hall.
//
// window.__MV_CITADEL__ (in development) holds the world, for the checks:
// world.teleport({ x, z, yaw }), world.state.

import * as THREE from 'three';
import { device } from '../../../lib/device';
import { gen3dUrl } from '../../../lib/three/gen3d';
import { copy } from '../../../lib/three/gltf';
import { nextFrame } from '../../../lib/three/gpuWork';
import { warmUntilQuiet } from '../../../lib/three/warmNodes';
import { createPress } from '../../../lib/press';
import { WORLD_MB } from '../../worlds/worlds';
import { LOOK } from './look';
import { PLAN, crossesDoors, groundAt, inHall, pieceAt } from './rules/plan';
import { doorDistance, doorStep, leafAngle, passable } from './rules/doors';
import { WALK, ahead, look, startWalk, stepWalk } from './rules/walk';
import { buildPlaces } from './world/build';
import { solidsOf } from './world/places';
import { buildAsteroid, buildHall, rockMaterial } from './world/rock';
import { createSky, fogOf } from './world/sky';
import { createHero } from './world/hero';

export const ROUTE = '/avengers/citadel';

export const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  act: ['KeyE', 'Enter'],
};

// which part of the stretch you are on, by the plan's piece
// The cut a tier loads: the top one on high and ultra (4096 maps for a hero),
// the plain one on mid, the light one on low (the owner's word:
// docs/decisions/2026-12-13-the-citadel-loads-its-top-cuts-on-high.md).
export const cutFor = (detail) => (detail === 'ultra' || detail === 'high' ? 'high' : detail === 'low' ? 'low' : 'mid');

export const placeName = (x, z) => {
  if (inHall(x, z)) return 'The hall';
  const p = pieceAt(x, z);
  if (!p) return 'The causeway';
  if (p.id === 'shelf') return 'The shelf';
  if (p.id === 'terrace' || p.id === 'threshold') return 'The doors';
  return 'The causeway';
};

const STICK_RUN = 0.92;
const CAMERA = { back: 5.2, up: 1.9, look: 1.5 };

export default {
  id: 'mv-citadel',
  shading: 'nodes',
  mb: WORLD_MB[ROUTE],
  label: 'The Citadel at the End of Time: a black house carved from an asteroid, a causeway climbing to its doors, a hall whose floor is a clock.',
  async create(rt, props = {}) {
    const reduced = Boolean(props.reduced);
    const tier = rt.quality?.tier ?? 'high';
    const built = (value, step) => rt.events?.emit?.('prepare', { module: 'mv-citadel', value, step });
    const scene = new THREE.Scene();
    scene.fog = fogOf();
    const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 4000);
    const renderer = rt.gfx?.renderer ?? null;

    const sky = createSky({ tier });
    scene.add(sky.group);
    const rock = rockMaterial({ tier });
    scene.add(buildAsteroid(rock.material), buildHall(rock.material));
    built(0.1, 'load');

    // the models: each its cut for this device (lib/three/gen3d), a copy of its own for
    // each place (the runtime's cache hands every ask for a URL the one scene, so
    // `fresh` would copy only the first: a sentinel placed six times needs six)
    const detail = cutFor(device().detail);
    const load = async (name) => {
      const scene = (await rt.assets?.gltf?.(gen3dUrl(name, detail)))?.scene;
      return scene ? copy(scene) : null;
    };
    const stage = new THREE.Group();
    stage.name = 'citadel';
    scene.add(stage);
    const [parts] = await Promise.all([buildPlaces({ load, group: stage, onShare: (k) => built(0.1 + 0.75 * k, 'load') }), rock.dress()]);
    const hero = createHero(scene);
    built(0.88, 'load');

    rt.input?.bind?.(KEYS);
    const solids = solidsOf();
    const hop = createPress();
    const s = { walk: startWalk(PLAN.spawn, PLAN.spawn.heading), open: 0, t: 0, place: null, open1: null, arrived: false, stick: { x: 0, y: 0 }, jump: false };
    const walkWorld = {
      groundAt,
      solids,
      // the front is a wall, but for its doorway, and the doorway too while the doors are shut
      blocked: (x0, z0, x1, z1) => crossesDoors(z0, z1) && (Math.abs(x1) > PLAN.doors.width / 2 - WALK.radius || !passable(s.open)),
    };
    let held = [];
    const tell = (type, data = {}) => {
      if (held) held.push([type, data]);
      else rt.events?.emit?.(type, data);
    };

    const passes = [{ kind: 'render', scene, camera }, ...(tier === 'low' ? [] : [{ kind: 'bloom', ...LOOK.bloom }]), { kind: 'output' }];
    const post = rt.gfx?.post?.(passes) ?? null;

    const eye = new THREE.Vector3();
    const aim = new THREE.Vector3();
    const placeCamera = () => {
      const w = s.walk;
      const [ax, az] = ahead(w.yaw);
      const back = CAMERA.back * Math.cos(w.pitch);
      eye.set(w.x - ax * back, w.y + CAMERA.up - Math.sin(w.pitch) * CAMERA.back, w.z - az * back);
      // kept inside the nave when you are in it, and over whatever is under it outside
      if (inHall(w.x, w.z)) {
        eye.x = Math.max(PLAN.hall.x[0] + 1, Math.min(PLAN.hall.x[1] - 1, eye.x));
        eye.y = Math.min(PLAN.doors.y + PLAN.hall.height - 4, eye.y);
      }
      const under = groundAt(eye.x, eye.z);
      if (under !== null) eye.y = Math.max(eye.y, under + 0.6);
      camera.position.copy(eye);
      aim.set(w.x, w.y + CAMERA.look, w.z);
      camera.lookAt(aim);
    };
    placeCamera();

    const world = {
      ready: Promise.all([rt.gfx?.compile?.(scene, camera), hero.ready]),
      async prepare(onProgress, { alive = () => true } = {}) {
        let skipped = false;
        const off = rt.events?.on?.('prepare-skip', (e) => e?.module === 'mv-citadel' && (skipped = true));
        try {
          await warmUntilQuiet({ renderer, draw: () => world.draw(), roots: [scene], alive: () => alive() && !skipped, frame: nextFrame, onLeft: (left, most) => onProgress(0.9 + 0.08 * (most > 0 ? 1 - left / most : 1), 'shaders') });
        } finally {
          off?.();
        }
      },
      resize(w, h) {
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      },
      step(dt, input) {
        const d = Math.min(0.05, dt ?? 0);
        s.t += d;
        const on = (name) => Boolean(input?.action?.(name));
        const drag = input?.pointer?.drag;
        if (drag && (drag.dx || drag.dy)) s.walk = look(s.walk, drag.dx, drag.dy);
        const stick = input?.stick && (input.stick.x || input.stick.y) ? input.stick : s.stick;
        const pushed = Math.hypot(stick.x, stick.y);
        // the jump lands (lib/press): pressed a moment before the feet touch, or a
        // moment after running off an edge, it still goes
        if (input?.pressed?.has?.('Space') || s.jump) hop.press();
        s.jump = false;
        hop.ground(!s.walk.air, d);
        s.walk = stepWalk(s.walk, { forward: (on('forward') ? 1 : 0) - (on('back') ? 1 : 0) - stick.y, strafe: (on('right') ? 1 : 0) - (on('left') ? 1 : 0) + stick.x, run: on('run') || pushed > STICK_RUN, jump: hop.take(), coyote: true }, d, walkWorld);
        // a fall off the edge: back on the shelf, as the cloud gives nobody up
        if (s.walk.y < -60) {
          s.walk = startWalk(PLAN.spawn, PLAN.spawn.heading);
          hero.turn(PLAN.spawn.heading);
        }
        // the doors
        const was = passable(s.open);
        s.open = doorStep(s.open, doorDistance(s.walk), d, { reduced });
        const angle = leafAngle(s.open);
        parts.doors.left.rotation.y = angle;
        parts.doors.right.rotation.y = -angle;
        if (passable(s.open) !== was) tell('doors', { open: passable(s.open) });
        // the pendulum: a slow swing, still under reduced motion
        const p = PLAN.pendulum;
        parts.pendulum.rotation.x = reduced ? 0 : Math.sin((s.t * 2 * Math.PI) / p.period) * p.swing;
        rock.uniforms.time.value = reduced ? 0 : s.t;
        sky.uniforms.time.value = reduced ? 0 : s.t;
        hero.place(s.walk, d);
        const name = placeName(s.walk.x, s.walk.z);
        if (name !== s.place) {
          s.place = name;
          tell('place', { name });
        }
        if (!s.arrived && inHall(s.walk.x, s.walk.z) && s.walk.z < PLAN.doors.z - 4) {
          s.arrived = true;
          tell('arrived', { hall: true });
        }
        placeCamera();
        sky.follow(camera, s.walk);
      },
      draw(f) {
        const r = f?.renderer ?? renderer;
        if (post) post.render();
        else r?.render(scene, camera);
      },
      wants: () => true,
      attached() {
        const out = held ?? [];
        held = null;
        for (const [type, data] of out) rt.events?.emit?.(type, data);
      },
      anchor: () => s.walk,
      // the page's touch stick and jump button
      stick(x, y) {
        s.stick = { x, y };
      },
      jump() {
        s.jump = true;
      },
      teleport({ x, z, yaw = s.walk.yaw }) {
        s.walk = startWalk({ x, z, y: groundAt(x, z) ?? 0 }, yaw);
        hero.turn(yaw);
        placeCamera();
      },
      get state() {
        return { ...s.walk, open: s.open, place: s.place };
      },
      scene,
      camera,
      dispose() {
        hero.dispose();
        rt.input?.unbind?.();
        scene.traverse((o) => {
          if (o.isMesh && (o.name === 'hall' || o.parent?.name === 'asteroid')) o.geometry.dispose();
        });
        rock.material.dispose();
        if (import.meta.env?.DEV && typeof window !== 'undefined' && window.__MV_CITADEL__?.world === world) delete window.__MV_CITADEL__;
      },
    };
    if (import.meta.env?.DEV && typeof window !== 'undefined') window.__MV_CITADEL__ = { world };
    return world;
  },
};
