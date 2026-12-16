// A home station’s inside, for the dock (dockScene.js): built in place of a
// trading station’s (homePlan.js’s rooms, the kit in the station’s own
// light, homeDress.js’s things in them), and the walk through its screen
// into the page.
//
// Into the page, from anywhere inside (R, the HUD’s pill, or E at the
// screen): your lead walks there by the rooms library’s way (nav.js), the
// doors opening for them as they go; from further than HOP.far, a blink
// first (the view to black and back, a third of a second) puts them a few
// steps short of the screen room’s door, so the walk is the door opening
// and the screen coming into sight, never a minute of corridor. At the
// screen they turn to face it,
// and the camera comes down off their shoulder to the screen, square on,
// until the page on it fills the view, the page rolled back up to its top
// as it comes, so what you see last is the page as it opens. Any walking
// key takes the walk back (the screen is still there to walk to).
//
//   buildHome(station, { tier, detail?, inside, renderer?, scene? }) → { layout, inside, dress, lamps, reflect, spots, solids, ready } | null
//     lamps: its light, homeLamps.js's (its looks under the rooms; its pool of real lights the dock's to put in
//     the scene); reflect: its reflections' room's colours where it names any (homeLights.js's reflectOf)
//     station: homeBays.js’s homeBerth station (home: its id, colour: its light); inside: createInside’s
//     own options (dockScene.js’s); solids: the props’ (the walker’s and the way’s), the kit’s are inside’s
//   STEP = { arrive, face, dolly }: metres from the stand it counts as there, seconds to face the screen,
//     seconds the camera takes to the screen
//   createStep() → { on, start(path), cancel(), steer(body, yaw, dt) → { dir, yaw, there }, dollyView(from, k, cam) }
//     path: route()’s points; steer: the way to the next point, and the yaw eased round to it (to the
//     screen once there); dollyView(from, k, { fov, aspect }): `from` (the view as the dolly starts)
//     eased to the screen filling the view, k 0 … 1, its top at the view’s top (where the page opens,
//     the picture the cover shows over the change lying on it: WayCover.jsx)
//   fillDistance(screen, { fov, aspect }) → metres from the screen at which it fills the view (its
//     width or its height, whichever leaves no wall showing)
//   HOP = { far, lead, out, hold, in }: the walk, metres, past which it blinks; how far short of the screen
//     room’s door it puts you; the blink’s seconds to black, held, and back
//   hopOf(path, from, room) → { at: { x, z, room, yaw }, rest } | null: where the blink puts you on a walk
//     into `room` that long, and the walk left from there; null for a walk short enough to watch
//   CUT = { out, hold, in }: the blink’s seconds when the dock goes from one place to another (the map to
//     the lift, the lift to the rooms, and back): a little longer than the walk’s, the eye given time to
//     let go of one place before the next
//   createBlink() → { mesh, on, start(cut, times = HOP), step(dt), place(camera), cancel(), dispose() }: the
//     black in front of the camera (drawn over everything, in the scene, so it is in the same frame as the
//     cut it hides); start it with the cut to make, step it each frame (the cut made once, on the first
//     frame it is black), place it once the camera has its place for the frame

import * as THREE from 'three';
import { buildLayout } from '../../../lib/rooms/layout';
import { createInside } from './insideScene';
import { createHomeDress } from './homeDress';
import { SCREEN, homeInteriorOf, homeThingsOf } from './homePlan';
import { createHomeLamps } from './homeLamps';
import { reflectOf } from './homeLights';
import { stationOf } from './home';

export const STEP = Object.freeze({ arrive: 0.35, face: 0.45, dolly: 1.35 });
export const HOP = Object.freeze({ far: 14, lead: 4, out: 0.14, hold: 0.06, in: 0.28 });
export const CUT = Object.freeze({ out: 0.2, hold: 0.12, in: 0.42 });
const TURN = 7; // the yaw’s ease, a second, while your lead is walked
const OVER = 1.01; // the screen a hair past the view’s edges at the end, so no frame shows

// the share of the map’s glare a station’s inside is drawn under (its `glare`), 1 for one that says nothing
export const glareOf = (station) => (station?.type === 'home' ? (stationOf(station.home)?.glare ?? 1) : 1);
// a station that lands its ships in its own hangar (hangarRun.js): its berth, or null
export const berthOf = (station) => (station?.type === 'home' ? (stationOf(station.home)?.berth ?? null) : null);

export function buildHome(station, { tier = 'high', detail = tier, inside: opts = {}, renderer = null, scene = null } = {}) {
  const plan = homeInteriorOf(station?.home);
  if (!plan) return null;
  const layout = buildLayout(plan);
  const glow = station.colour ?? '#cfe8ff';
  // (a station that stages its own rooms, home/index.js’s `staged`: the shell and its kit are not built under it)
  const staged = Boolean(stationOf(station.home)?.staged);
  const inside = createInside(layout, { family: 'own', tier, seed: plan.seed, ...opts, look: { glow }, shell: !staged });
  const things = homeThingsOf(station.home, plan);
  const dress = createHomeDress(station.home, { tier, detail, accent: glow, things, stage: { renderer, scene } });
  inside.root.add(dress.root);
  dress.shows((r) => inside.shows(r));
  const lamps = createHomeLamps(station.home, { tier, glow, plan, things });
  inside.root.add(lamps.root);
  const reflect = stationOf(station.home)?.grade?.reflect ? reflectOf(station.home, glow) : null;
  return { layout, inside, dress, lamps, reflect, spots: things.spots, solids: things.solids, ready: Promise.all([inside.ready, dress.ready]) };
}

export function fillDistance(screen, { fov = 60, aspect = 16 / 9 } = {}) {
  const t = Math.tan(((fov * Math.PI) / 180) / 2);
  const byH = screen.h / 2 / t;
  const byW = screen.w / 2 / (t * aspect);
  return Math.min(byH, byW) / OVER;
}

const smooth = (k) => k * k * (3 - 2 * k);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createStep() {
  let path = null;
  let i = 0;
  return {
    get on() {
      return Boolean(path);
    },
    start(p) {
      path = p?.length ? p : null;
      i = 0;
    },
    cancel() {
      path = null;
    },
    // the way to the next point of the path, and the yaw turned toward it; once at its end, toward the screen
    steer(body, yaw, dt) {
      if (!path) return { dir: { x: 0, z: 0 }, yaw, there: false };
      while (i < path.length - 1 && Math.hypot(path[i].x - body.x, path[i].z - body.z) < STEP.arrive) i++;
      const p = path[i];
      const dx = p.x - body.x;
      const dz = p.z - body.z;
      const d = Math.hypot(dx, dz);
      const last = i === path.length - 1;
      if (last && d < STEP.arrive) {
        const want = 0; // (the screen is on the room’s north wall: facing −z)
        const turned = yaw + wrap(want - yaw) * Math.min(1, dt * TURN);
        return { dir: { x: 0, z: 0 }, yaw: turned, there: Math.abs(wrap(want - turned)) < 0.03 };
      }
      // (slowing for the last metre, so it stops on its mark and doesn’t overrun it)
      const k = last ? Math.min(1, d / 1.2) : 1;
      const want = Math.atan2(-dx, -dz);
      return { dir: { x: (dx / d) * k, z: (dz / d) * k }, yaw: yaw + wrap(want - yaw) * Math.min(1, dt * TURN), there: false };
    },
    dollyView(from, k, cam, at = { x: 0, y: SCREEN.y, z: 0 }) {
      const e = smooth(Math.min(1, Math.max(0, k)));
      const dist = fillDistance(SCREEN, cam);
      // (the view’s half height there; where the screen is taller than the view, its top kept at the view’s top)
      const half = dist * Math.tan((((cam?.fov ?? 60) * Math.PI) / 180) / 2);
      const y = at.y + Math.max(0, SCREEN.h / 2 - half);
      const to = { pos: [at.x, y, at.z + dist], look: [at.x, y, at.z] };
      const mix = (a, b) => a.map((v, j) => v + (b[j] - v) * e);
      return { pos: mix(from.pos, to.pos), look: mix(from.look, to.look), up: [0, 1, 0] };
    },
  };
}

const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function hopOf(path, from, room) {
  if (!path?.length || !from || from.room === room) return null;
  // (the door into the screen room: the last point before the walk's first point in it)
  const k = path.findIndex((p) => p.room === room);
  if (k < 1) return null;
  const door = path[k - 1];
  const back = k > 1 ? path[k - 2] : from;
  let d = 0;
  let was = from;
  for (let i = 0; i < k; i++) (d += apart(was, path[i])), (was = path[i]);
  const run = apart(back, door);
  const lead = Math.min(HOP.lead, run);
  if (d - lead < HOP.far || run < 0.01) return null;
  const ux = (back.x - door.x) / run;
  const uz = (back.z - door.z) / run;
  const at = { x: door.x + ux * lead, z: door.z + uz * lead, room: door.room, yaw: Math.atan2(ux, uz) };
  return { at, rest: path.slice(k - 1) };
}

export function createBlink() {
  const material = new THREE.MeshBasicMaterial({ color: '#05070a', transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.name = 'home-blink';
  mesh.renderOrder = 1e6;
  mesh.frustumCulled = false;
  mesh.visible = false;
  let t = -1;
  let cut = null;
  let tm = HOP;
  const dir = new THREE.Vector3();
  return {
    mesh,
    get on() {
      return t >= 0;
    },
    start(then, times = HOP) {
      t = 0;
      cut = then;
      tm = times;
    },
    step(dt) {
      if (t < 0) return;
      t += Math.min(dt, 0.1);
      let a;
      if (cut && t >= tm.out) {
        // (the cut on the first frame that reaches black, however long the frame: the frame drawn is all black)
        const then = cut;
        cut = null;
        t = tm.out;
        then();
        a = 1;
      } else if (cut) a = smooth(t / tm.out);
      else a = 1 - smooth(Math.min(1, Math.max(0, t - tm.out - tm.hold) / tm.in));
      if (!cut && t >= tm.out + tm.hold + tm.in) t = -1;
      material.opacity = t < 0 ? 0 : a;
      mesh.visible = t >= 0;
    },
    place(camera) {
      if (!mesh.visible || !camera) return;
      // (a hand’s breadth in front of the eye, past the near plane, and wide enough to fill any view from there:
      // in the station’s metres or the map’s units alike)
      const d = Math.max(0.2, (camera.near ?? 0) * 2);
      camera.getWorldDirection(dir);
      mesh.position.copy(camera.position).addScaledVector(dir, d);
      mesh.quaternion.copy(camera.quaternion);
      mesh.scale.setScalar(d * 10);
      mesh.updateMatrixWorld();
    },
    cancel() {
      t = -1;
      cut = null;
      material.opacity = 0;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
