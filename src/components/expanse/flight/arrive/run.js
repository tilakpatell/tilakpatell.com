// A generated planet's arrival in the flight (../module.js's): readied under the page's cover, then
// flown frame by frame. ./plan.js says where the ship and the camera are; this asks the ground for the
// strike, makes the plan on the heights drawn, waits for the hull, and draws the puffs and the furrow
// in the planet's colours (./look.js, lib/three/landingClassic.js's classicWith, no ship of its own:
// the flight's own is the one posed). A calm dive set down (kind 'land') is drawn as the landing's own
// smooth way down, its downwash in the ground's dust, its site ready and cleared as a crash's strike is.
// A skim throws spray off the water (./spray.js, in the puffs
// alone: lib/three/landing.js's puffsWith), its last puffs playing out after the hand-over.
//
// The ground: a crash streams round its strike while it falls, not round the ship, so the ground it
// strikes and ploughs is the finest there is, real leaves and never covers (groundCore's `under`: the
// finest wanted leaf under the focus drawn), and the plan is made again on them, the strike held.
// Its plough and its rest are cleared of clutter for the visit (./plan.js's clearingOf, groundCore's
// clear), set as it is first planned, before the finest leaves there come in, and again as it is
// made again.
// A smooth arrival streams round the ship as the flight does, its first pose's ground (none of it
// missing: groundCore's `holes`) in before the cover lifts. On Astra, where distant leaves are only for
// depth, only collision at the ship and its landing needs to be ready.
//
//   createArrivalRun({ want, spec, landing, ground, groundAt, flown, renderer, scene, tier, reduced,
//     cover, view, compile }) → {   (compile(object): its shaders made, the module's renderer's)
//     ready({ alive, progress, frame }) → Promise<arrival | null>: readied, all within prepare.js's
//       WITHIN, or given up (the flight's old start)
//     arrival: the arrival readied (or null)
//     focus(ship, phase) → { x, y, z }: where the ground streams round this frame
//     step(dt, at, arriving, ship) → { dt, look: { pos, look, up, fov, near } | null, snap }: the seconds the
//       chase eases by (the arrival's own while it flies), and the camera's view
//       relative to the origin while the arrival holds the camera; `snap` once, on the frame it lets go
//       (the chase put straight where it sits, no glide from where it last was)
//     info() → { want, kind, given, hit, T, still, drawn } (the checks'; drawn: its puffs and furrow
//       still in the scene, let go LET_GO.s after the hand-over or LET_GO.m away; or a skim's spray,
//       let go SPRAY.life after it)
//     dispose() }
//   want: the page's `arrival` prop, 'smooth' or 'crash' (anything else: none is made)

import * as THREE from 'three';
import { arrivalOf, clearingOf } from './plan';
import { lookOf } from './look';
import { WITHIN, givenUp, readyArrival } from './prepare';
import { CAPITAL, arrivalSite, capitalArrival, capitalDust } from './capital';
import { keelShade } from './keelShade';
import { WORKER } from '../groundCore';
import { classicWith } from '../../../../lib/three/landingClassic';
import { drawLandingWith, puffsWith } from '../../../../lib/three/landing';
import { SPRAY, sprayAt, sprayCap } from './spray';
import { chartOf } from '../../../../lib/land/flight/sphere';
import { paintAt } from '../../../../lib/land/flight/biomeTint';
import { nextFrame } from '../../../../lib/three/gpuWork';
import { FALCON } from '../../../../lib/landing';

// the flight's chase, as ../scene.js sits it (CHASE, of a worn ship's ../flownShip.js CHASE), and its lens
export const CHASE_VIEW = { back: 26 * 0.72, up: 7 * 0.72, fov: 62, near: 1 };
// ms an arrival made behind the map's dive may stop coming before it is given up (prepare.js's stall)
export const STALL = 30000;
const HULL = 17; // m: about the length of a hull the flight wears (the Falcon's FALCON.long)
const PLOUGH_LOOK = 4; // points along the plough checked for real leaves
// the furrow's vertices across, each on the ground: the finest leaf's triangles are 8 m, the furrow 9 m
// wide, and with two across the ground's folds rose through it up to 1.4 m (a hot dive on Biamiale's
// hills); nine, a metre apart, keep it within a tenth of a metre of the ground, at the same lift
export const FURROW_ACROSS = 9;
// the wreck's smoke thins over a minute and a half (lib/landing.js's smokeAt): its draw let go after
// that, or once the ship is this far from it
export const LET_GO = { s: 100, m: 5000 };

export function createArrivalRun({ want, capital = null, workers = null, tell = () => {}, spec, landing, ground, groundAt, flown, renderer, scene, tier = 'mid', reduced = false, cover = null, view = CHASE_VIEW, compile = null }) {
  const big = !spec.soft && (capital === 'hover' || capital === 'setdown');
  if (!big && ((!landing?.start) || (want !== 'smooth' && want !== 'crash'))) return null;
  let site = null;
  let deployed = null;
  let dust = null;
  let shade = null;
  let announce = false;
  let arrival = null;
  let drawn = null; // the puffs and the furrow (lib/three/landing.js's), a crash's
  const group = new THREE.Group();
  group.name = 'flight-arrival';
  let held = false; // the arrival holds the camera
  let strike = null; // a crash's strike or a set-down's site, held as the plan is made again
  let way = null; // and a set-down's way in
  let lastT = null;
  let since = 0; // seconds since the arrival let the camera go: its drawing let go at LET_GO
  let spray = null; // a skim's spray (./spray.js), in the puffs alone
  let sprayLast = null; // the arrival's moment at its last step: after the hand-over no puff is born past it
  let sprayAfter = 0; // s since the hand-over: the spray's last puffs play out SPRAY.life, then it goes
 // the arrival's seconds at the last step: the chase eased by them, as the ship moves by them

  const make = (opts = {}) => arrivalOf({ outcome: want, landing, spec, groundAt, water: spec.water ?? null, scale: HULL / FALCON.long, view: { back: view.back, up: view.up, fov: view.fov }, reduced, ...opts });

  // the finest ground under the strike and along its plough: real leaves, the finest wanted there
  const groundIn = (a) => {
    const [hx, hz] = a.hit;
    const r = a.plan.rest.at;
    const d = ground.depthUnder(hx, hz);
    if (d < 0 || !ground.stats().under) return false;
    for (let i = 1; i <= PLOUGH_LOOK; i++) {
      const k = i / PLOUGH_LOOK;
      if (ground.depthUnder(hx + (r[0] - hx) * k, hz + (r[2] - hz) * k) < d) return false;
    }
    return true;
  };

  // The hull may load before the worker picks a site, or after. Start
  // fitting the fighter as soon as the decision is in, alongside the ground.
  const deploy = (berth) => {
    if (!berth) return null;
    site = berth;
    deployed = flown.deploy(site);
    announce = capital === 'setdown' && site.mode === 'hover';
    if (site.mode === 'setdown') ground.clear?.([{ a: [site.x, site.z], r: CAPITAL.length * 0.6 }]);
    return capitalArrival(site, reduced, flown.chase);
  };
  const berth = async (_, signal) => {
    const key = 'berth';
    const place = { start: landing?.start ?? [0, 0], yaw: landing?.yaw ?? 0 };
    if (!workers) return deploy(arrivalSite(capital, place, groundAt, spec.water, spec.pois));
    const cancel = () => workers.cancel?.(WORKER, key);
    signal.addEventListener('abort', cancel, { once: true });
    try {
      const reply = await workers.request(WORKER, { key, type: 'berth', spec, landing: place, mode: capital, priority: -3 });
      return !signal.aborted && reply?.site ? deploy(reply.site) : null;
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  };

  const steps = [
    { name: 'plan', run: big ? berth : () => make() },
    {
      // the ground in round where the arrival is watched from: a crash's strike, its finest leaves under
      // it and its plough, or a set-down's site; a smooth one flown on, its first pose, 900 m up, with
      // nothing missing in the view
      name: 'ground',
      run: async (a, signal, beat) => {
        const crash = a.kind === 'crash' || a.kind === 'land';
        if (crash) strike = a.hit;
        if (a.kind === 'land') way = a.way;
        // (a crash's plough and rest, or a set-down's site, cleared of clutter before the leaves there
        // come in: it comes to rest in the open, not inside a crown or a rock)
        if (crash) ground.clear?.(clearingOf(a));
        const first = a.at(0).ship;
        const at = crash ? { x: a.hit[0], y: first.y, z: a.hit[1] } : first;
        // Astra already draws the landscape. Its distant depth meshes can
        // finish streaming in flight once collision at the focus is ready.
        const ready = () => {
          const { holes, leaves, under } = ground.stats();
          return leaves > 0 && (spec.hosted ? under : holes === 0) && (!crash || groundIn(a));
        };
        // (each change in what the ground holds is word that it is still coming: prepare.js's stall)
        let held = '';
        while (!ready()) {
          if (signal?.aborted) return null;
          ground.update(at);
          const { holes, leaves, under } = ground.stats();
          const now = `${leaves},${holes},${under}`;
          if (now !== held) beat?.();
          held = now;
          await nextFrame();
        }
        if (!crash) return a;
        // (a crash made again on the heights drawn, the strike held where it was, so its clearing is
        // the first one's but for the slew: set again, not waited on, since groundCore's `stale`
        // counts the kit's models coming in too, which would hold the cover past WITHIN)
        const again = make({ strike, way });
        if (again) ground.clear?.(clearingOf(again));
        return again ?? null;
      },
    },
    {
      name: 'hull',
      run: async (a) => {
        await Promise.all([flown.ready, deployed]);
        return big ? capitalArrival(site, reduced, flown.chase) : a;
      },
    },
  ];

  // the puffs and the furrow: in a group the origin moves, the planet's colours
  const dress = (a) => {
    if (a.kind === 'setdown') {
      shade = keelShade(group, a.site, spec.hosted ? spec.round?.radius : null);
      if (!reduced) dust = puffsWith(classicWith(lookOf(spec, { cover })), { scene: group, tier });
      scene.add(group);
      compile?.(group);
      return;
    }
    if (a.kind === 'skim' && spec.water && !reduced) {
      const look = lookOf(spec, { cover });
      // (the spray as the puffs' 'dust' kind in the water's colour, not a kind of its own: the same
      // material as a crash's puffs, so no shader of its own to make)
      spray = puffsWith(classicWith({ ...look, dust: look.spray, near: SPRAY.near }), { scene: group, tier });
      scene.add(group);
      compile?.(group);
      return;
    }
    if ((a.kind !== 'crash' && a.kind !== 'land') || !a.landing) return;
    let paint = null;
    // Astra supplies its own surface palette. Only the site's layered
    // terrain has a sphereField for the biome paint sampler.
    if (spec.round && !spec.hosted) {
      const chart = chartOf(spec.round.at, spec.round.radius);
      paint = paintAt(spec, chart.toDir(a.hit[0], a.hit[1]));
    }
    const look = lookOf(spec, { cover, ground: paint });
    drawn = drawLandingWith(classicWith(look), { scene: group, renderer, landing: a.landing, outcome: a.kind === 'land' ? 'smooth' : 'crash', ground: groundAt, tier, ship: false, plan: a.plan, across: FURROW_ACROSS });
    drawn?.start();
    // (with motion calmed the wreck is found at rest: its smoke already rising)
    if (drawn && a.T <= 0) {
      drawn.seek(a.plan.T);
      drawn.step(0);
    }
    scene.add(group);
    // (their shaders made under the cover, what is hidden till the strike too: never mid-frame)
    if (compile) {
      const hidden = [];
      group.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
      compile(group);
      for (const o of hidden) o.visible = false;
    }
  };

  return {
    get arrival() {
      return arrival;
    },
    async ready({ alive = () => true, progress = null, from = 0, to = 0.7, wait } = {}) {
      // (a hosted world and a Star Destroyer's are made behind the map's dive, which holds while they come: no
      // time between the steps, only a stall. Any other is readied under the page's own cover, kept short)
      const time = spec.hosted || big ? { stall: STALL } : { within: WITHIN };
      let got = await readyArrival(steps, { alive, ...time, progress, from, to, ...(wait ? { wait } : {}) });
      // A missed worker deadline must never put a 1,600 m hull into the
      // ordinary free-flight start. Keep an already checked berth or hold.
      if (!got && big && alive()) {
        got = site ? capitalArrival(site, reduced, flown.chase) : deploy(arrivalSite('hover', landing, groundAt, spec.water));
      }
      arrival = got;
      if (got) dress(got);
      return got;
    },
    focus(ship, phase) {
      if (phase === 'arrive' && (arrival?.kind === 'crash' || arrival?.kind === 'land') && strike) return { x: strike[0], y: ship.y, z: strike[1] };
      return ship;
    },
    step(dt, at, arriving, ship = null) {
      group.position.set(-at[0], -at[1], -at[2]);
      // The warm-up draw is still behind the cover. Wait for a live frame.
      if (announce && dt > 0) {
        announce = false;
        tell('toast', { text: 'No flat site in reach, so the ship is holding above the ground and launching a fighter.' });
      }
      if (shade && ship) shade.set(ship.y - arrival.end.ship.y);
      if (dust) {
        if (!arriving) since += dt;
        if (since >= 3) {
          dust.dispose();
          dust = null;
        } else dust.set(capitalDust(arrival, arriving?.t ?? arrival.T + since, dust.count));
      }
      if (drawn) {
        if (arriving) {
          since = 0;
          drawn.seek(arriving.t);
          drawn.step(0);
        } else {
          since += dt;
          const far = ship && arrival?.hit ? Math.hypot(ship.x - arrival.hit[0], ship.z - arrival.hit[1]) > LET_GO.m : false;
          if (since > LET_GO.s || far) {
            drawn.dispose();
            drawn = null;
            group.removeFromParent();
          } else drawn.after(dt);
        }
      }
      if (spray) {
        const o = { water: spec.water, scale: HULL / FALCON.long, cap: sprayCap(spray.count) };
        if (arriving) {
          sprayLast = arriving.t;
          spray.set(sprayAt(arrival, arriving.t, o));
        } else if (sprayLast != null && sprayAfter <= SPRAY.life) {
          sprayAfter += dt;
          spray.set(sprayAt(arrival, sprayLast + sprayAfter, { ...o, until: sprayLast }));
        } else {
          spray.dispose();
          spray = null;
          if (!drawn) group.removeFromParent();
        }
      }
      // (the arrival flies on the wall clock: the chase eases by the same seconds, not the frame's, which
      // the runtime caps, or a slow frame leaves the camera hundreds of metres behind a diving ship)
      const span = arriving && lastT != null ? Math.max(0, arriving.t - lastT) : dt;
      lastT = arriving ? arriving.t : null;
      const cam = arriving?.camera;
      if (cam) {
        held = true;
        // Keep the wide lens clear of a mountain beyond the ship's footprint.
        const floor = big ? Math.max(groundAt(cam.at[0], cam.at[2]), spec.water?.level ?? -Infinity) : NaN;
        const y = Number.isFinite(floor) ? Math.max(cam.at[1], floor + 4) : cam.at[1];
        return { dt: span, look: { pos: [cam.at[0] - at[0], y - at[1], cam.at[2] - at[2]], look: [cam.look[0] - at[0], cam.look[1] - at[1], cam.look[2] - at[2]], up: [0, 1, 0], fov: cam.fov ?? view.fov, near: view.near }, snap: false };
      }
      const snap = held;
      held = false;
      return { dt: span, look: null, snap };
    },
    info: () => ({ want, kind: arrival?.kind ?? null, given: givenUp(), hit: arrival?.hit ?? null, T: arrival?.T ?? null, still: arrival?.still ?? null, drawn: Boolean(drawn || spray || dust) }),
    dispose() {
      shade?.dispose();
      shade = null;
      dust?.dispose();
      dust = null;
      drawn?.dispose();
      drawn = null;
      spray?.dispose();
      spray = null;
      group.removeFromParent();
    },
  };
}

