// A home station’s inside, for the dock (dockScene.js): built in place of a
// trading station’s (homePlan.js’s rooms, the kit in the station’s own
// light, homeDress.js’s things in them), and the walk through its screen
// into the page.
//
// Into the page, from anywhere inside (O, the HUD’s pill, or E at the
// screen): your lead walks there by the rooms library’s way (nav.js), the
// doors opening for them as they go; at the screen they turn to face it,
// and the camera comes down off their shoulder to the screen, square on,
// until the page on it fills the view, the page rolled back up to its top
// as it comes, so what you see last is the page as it opens. Any walking
// key takes the walk back (the screen is still there to walk to).
//
//   buildHome(station, { tier, inside }) → { layout, inside, dress, spots, solids, ready } | null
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

import { buildLayout } from '../../../lib/rooms/layout';
import { createInside } from './insideScene';
import { createHomeDress } from './homeDress';
import { SCREEN, homeInteriorOf, homeThingsOf } from './homePlan';

export const STEP = Object.freeze({ arrive: 0.35, face: 0.45, dolly: 1.35 });
const TURN = 7; // the yaw’s ease, a second, while your lead is walked
const OVER = 1.01; // the screen a hair past the view’s edges at the end, so no frame shows

export function buildHome(station, { tier = 'high', inside: opts = {} } = {}) {
  const plan = homeInteriorOf(station?.home);
  if (!plan) return null;
  const layout = buildLayout(plan);
  const glow = station.colour ?? '#cfe8ff';
  const inside = createInside(layout, { family: 'own', tier, seed: plan.seed, ...opts, look: { glow } });
  const dress = createHomeDress(station.home, { tier, accent: glow });
  inside.root.add(dress.root);
  dress.shows((r) => inside.shows(r));
  const things = homeThingsOf(station.home, plan);
  return { layout, inside, dress, spots: things.spots, solids: things.solids, ready: Promise.all([inside.ready, dress.ready]) };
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
