// The flight's scene, apart from the ground: a sky dome in the planet's
// colours, a sun and the sky's light, the ship, and the chase camera behind
// it. The ship is a code-built wedge until the module hands it the one the
// visitor flies round the map (`wear`: the universe's, through its face),
// which then flies, lands and parks in the wedge's place. Everything is drawn relative to the floating
// origin (rt.origin): the module hands `place` the ship in world metres and
// the origin's `at`, so nothing the renderer sees is ever far from 0. On
// foot, `look` hands it the walker's view instead (./walker.js's, already
// less the origin): `place` still puts the ship, its sun and what goes on
// round it where they are, and the camera where the walker's view is, with
// the universe's lens on foot (FOOT_FOV), its near plane well inside the
// 0.35 m the walker's camera may stand over the ground; `look(null)` gives the
// chase back. `seat(true)` flies it from the cockpit instead (V,
// lib/viewMode): the camera under the canopy, looking down the nose and
// banking as the ship does, the ship itself not drawn; the chase is worked
// out all the while, so `seat(false)` eases back to it where it would be.
//
//   createFlightScene({ spec, palette, tier }) → { scene, camera, sun, hemi, ship
//     (the Object3D), sky (the dome), envSky (the dome's material as the light bakes it),
//     air (the fog's sky: { low, high, sunDir, below?, halo? }),
//     skyLook (a generated planet’s sky as numbers, ./skyLook.js; null on authored worlds), place(ship, at, dt), look(view | null) (view: { pos, look, up, fov?, near? }),
//     landmarks: { solidsAt(x, z, y), hit(ship) } (./landmarkScene.js's, the POIs' buildings),
//     sight() → { boom, ndc, clear, buried, chase, aim } (the checks': the camera against the ship),
//     setFloor(fn) (the chase camera kept CAM_CLEAR over fn(x, z, y, pad?), the scene's metres: the ground and
//     what stands on it, and brought in along its boom where they stand between it and the ship, boomIn,
//     no nearer than its hull reaches, turning to the ship as it comes in),
//     seat(on), wear(model, { scale, rest, chase }) → { fit(), off() }, resize(w, h),
//     dispose() }
//   wear: `model` (nose down −z, about its middle) drawn `scale` times its size in
//     the wedge's place, its lowest point `rest` m under the ship's own (where the
//     ground is once it's parked), the chase camera `chase` times as far behind it (a
//     ship smaller than the wedge fills the picture as the wedge did); fit() again when
//     its shape changes, off() the wedge and its chase back

import * as THREE from 'three';
import { creased, grain } from '../../../lib/three/grain';
import { forwardOf } from './flightRules';
import { LAUNCH } from '../../../lib/land/flight/launch';
import { createLandmarks } from './landmarkScene';
import { withLife } from './lifeScene';
import { withOccurrences } from './occurrenceScene';
import { SKY_R, skyDome, sunDirOf } from './dome';
import { createNightSky } from './nightSky';
import { createSky, shownOf } from './sky';
import { dayOf, skyLookOf } from './skyLook';
import { moonsSeen } from './moonsSeen';
import { terrainView } from '../../../lib/land/flight/quadtree';
import { touchScreen } from './water';
import { localClimate, visibility } from './weathering';
import { starOf, starPlace } from './star';
import { nightChart } from './astraNight';
import { FOOT_FOV } from '../../universe/shared/foot';
import { easeView, hidden, mixPose } from '../../../lib/viewMode';

const FOV = 62; // the same lens from hover to full burn, in the chase and the seat
// m: the lens's near plane, chasing and on foot. The walker's camera is held only 0.35 m over
// the ground (walker.js's GROUND_CLEAR), so on foot the near plane is well inside that, its
// corners too, or the ground in front of the lens is cut away (the galaxy's walk draws from 0.12)
const NEAR = { chase: 1, foot: 0.1 };
// (hand: the pilot's eyes, in the ship's own metres: under the canopy, its nose down −z)
const SEAT = [0, 0.8, -0.9];
const CHASE = { back: 26, up: 7 }; // m: the chase camera behind the ship and over it
const CAM_CLEAR = 1.5; // m the chase camera keeps over the ground and the clutter under it (setFloor)
// the boom from the ship to the chase camera, read at BOOM.steps points: where the ground or a rock
// stands across it, the camera comes in to just short of it, never nearer the ship than its hull's
// reach (its longest half, measured as it is worn) and the lens's near plane, BOOM.min m at the least
// (and stays in, BOOM.hold s after the last thing across it, so a run low through trees doesn't pump it
// in and out); brought in or lifted, it turns from the way ahead to the ship, so the ship stays in frame
export const BOOM = { steps: 16, min: 4, hold: 0.6 };
export const FOG = { near: 1500, far: 21000 }; // m: the far ground melts into the sky before the last leaves end

// the ship: a wedge of a hull, swept wings, a canopy and two engines, about
// 12 m nose to tail, its nose down −z (forwardOf's yaw 0)
function shipModel(c, tier) {
  const g = new THREE.Group();
  const mat = (hex, extra = {}) => grain(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, metalness: 0.1, ...extra }), 'metal', { tier });
  const hull = new THREE.Mesh(creased(new THREE.ConeGeometry(1.4, 12, 4)), mat(c.hull));
  hull.rotation.x = -Math.PI / 2;
  hull.rotation.y = Math.PI / 4;
  hull.scale.set(1, 1, 0.55);
  g.add(hull);
  const wing = new THREE.BufferGeometry();
  // a swept triangle, flat, from the hull's middle back
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1.5, 7, 0, 4.5, 0, 0, 5, 0, 0, -1.5, 0, 0, 5, -7, 0, 4.5], 3));
  wing.setAttribute('uv', new THREE.Float32BufferAttribute([0.5, 0, 1, 0.9, 0.5, 1, 0.5, 0, 0.5, 1, 0, 0.9], 2));
  wing.computeVertexNormals();
  const wings = new THREE.Mesh(wing, mat(c.wing, { side: THREE.DoubleSide }));
  wings.position.y = -0.2;
  g.add(wings);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), mat(c.canopy, { roughness: 0.2 }));
  canopy.scale.set(0.9, 0.6, 1.8);
  canopy.position.set(0, 0.6, -0.5);
  g.add(canopy);
  for (const x of [-1.3, 1.3]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.4, 16), mat(c.wing));
    engine.rotation.x = Math.PI / 2;
    engine.position.set(x, 0, 4.6);
    g.add(engine);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: c.glow }));
    glow.position.set(x, 0, 5.81);
    g.add(glow);
  }
  return g;
}

// the eye brought in along the boom from the ship (x, y, z) to just short of the first point
// inside what `floor(x, z, y)` stands (a height over that point, or NaN), `least` m from the
// ship at the nearest; left where nothing does
export function boomIn(eye, x, y, z, floor, least = BOOM.min) {
  const dx = eye.x - x, dy = eye.y - y, dz = eye.z - z;
  const len = Math.hypot(dx, dy, dz);
  if (!(len > least)) return false;
  const near = least / len;
  for (let i = 1; i <= BOOM.steps; i++) {
    const t = i / BOOM.steps;
    if (t < near) continue;
    const py = y + dy * t;
    const f = floor(x + dx * t, z + dz * t, py);
    if (!(Number.isFinite(f) && py < f)) continue;
    // Five bisection steps narrow the contact point from ~1.7 m steps to ~0.05 m on a 27 m boom.
    let lo = Math.max(near, (i - 1) / BOOM.steps);
    let hi = t;
    for (let b = 0; b < 5; b++) {
      const mid = (lo + hi) * 0.5;
      const my = y + dy * mid;
      const mf = floor(x + dx * mid, z + dz * mid, my);
      if (Number.isFinite(mf) && my < mf) hi = mid;
      else lo = mid;
    }
    eye.set(x + dx * lo, y + dy * lo, z + dz * lo);
    return true;
  }
  return false;
}

// how far a ship's hull reaches from its own place: its box's longest half
export function reachOf(box) {
  return Math.max(-box.min.x, box.max.x, -box.min.y, box.max.y, -box.min.z, box.max.z, 0);
}

// (`hdr`: the scene is drawn into a frame of scene light and mapped by a later pass, ./module.js's
// chain: the dome writes the light that maps to its colours at the exposure in `shown`)
export function createFlightScene({ spec, palette, tier = 'mid', renderer = null, hdr = false }) {
  const p = spec.palette;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR.chase, SKY_R * 1.2);
  // (a galaxy world's own suns, as its ground has them: drawn in the sky, and lighting it)
  // (met at night, its sun is down: what stands in its sky and lights it is the night's own key, a moon)
  const suns = !spec.astra && spec.night?.key ? [spec.night.key] : spec.suns?.length ? spec.suns : null;
  // a generated planet's own sky, at the hour of the spot it is charted round (./skyLook.js,
  // drawn by ./sky.js): its air, its light and its fog are that look's. Authored worlds keep the
  // dome, the light and the fog they always had
  const source = starPlace(spec);
  const star = starOf(spec, source), moons = moonsSeen(spec);
  // (the sky at an hour: `noon` the spot under the sun then, ./skyLook.js's noonAt; none: the visit's own)
  const lookFor = (noon) => skyLookOf(spec, { star, moons, noon });
  const skyLook = lookFor();
  const chart = skyLook && tier !== 'low' ? nightChart(spec, source) : null;
  // (a planet that turns will come to its night: its stars are made with the sky, not at dusk)
  const shown = hdr ? { value: 1 } : null;
  const own = skyLook ? createSky(skyLook, { tier, renderer, chart, turning: Number.isFinite(dayOf(spec).period), shown }) : null;
  const sky = own ? own.mesh : skyDome(p.skyLow ?? p.low, p.skyHigh ?? palette[3], suns ? { suns } : null, shown);
  scene.add(sky);
  // (an authored world met at night: its stars and its other moons on the dome, ./nightSky.js)
  const nightSky = !own && spec.night ? createNightSky({ radius: SKY_R * 0.96, tier, seed: spec.seed, moons: spec.night.moons ?? [] }) : null;
  if (nightSky) sky.add(nightSky);
  // the sky as ./flightLight.js bakes it into the light: a generated planet's without its sun's
  // disc; the authored gradient without its suns, on the dome's own colours (an occurrence's tint
  // reaches both)
  const plain = own ? null : skyDome(p.skyLow ?? p.low, p.skyHigh ?? palette[3]);
  plain?.geometry.dispose();
  const envSky = own ? own.envMaterial : plain.material;
  if (!own) Object.assign(envSky.uniforms, { uLow: sky.material.uniforms.uLow, uHigh: sky.material.uniforms.uHigh });
  // (a planet may have its own haze: Coruscant's dusk closes in sooner)
  const reach = skyLook?.reach ?? 1;
  const range = terrainView(spec.round ? spec : null, tier, touchScreen());
  const sightFor = (r) => visibility(spec, r, Math.min(38000, range * .93), range > 24576);
  const sight = sightFor(reach);
  scene.fog = new THREE.Fog(new THREE.Color(skyLook ? skyLook.low : (p.skyLow ?? p.low)), sight.near, sight.far);
  const night = skyLook ? null : (spec.night ?? null);
  const hemi = skyLook
    ? new THREE.HemisphereLight(new THREE.Color(skyLook.light.sky), new THREE.Color(skyLook.light.ground), skyLook.light.skyStrength)
    : night
      ? // (an authored world met at night: a dim cool sky over the warm light its city throws up from below)
        new THREE.HemisphereLight(new THREE.Color(night.sky), new THREE.Color(night.ground), night.skyStrength)
      : new THREE.HemisphereLight(new THREE.Color(p.skyHigh ?? palette[3]).lerp(new THREE.Color('#ffffff'), 0.4), new THREE.Color(p.rock), 1.7);
  // (the sky's light strong enough that a mountain's face turned from the sun
  // still shows its rock: at 1.1 the Misty Mountains' shade was near black)
  scene.add(hemi);
  const sun = skyLook
    ? new THREE.DirectionalLight(new THREE.Color(skyLook.light.colour), skyLook.light.strength)
    : new THREE.DirectionalLight(new THREE.Color(suns ? suns[0].color : palette[5]).lerp(new THREE.Color('#ffffff'), suns ? 0.3 : 0.6), night ? night.moon : 2.2);
  // low and to one side: long light across the ridges (or where the world's own sun is; on a
  // generated planet, where its hour puts it, the moons' light by night)
  const sunDir = skyLook ? new THREE.Vector3(...skyLook.light.dir) : suns ? sunDirOf(suns[0]) : new THREE.Vector3(0.55, 0.45, -0.7).normalize();
  // what the house skyLook's fog takes for its sky (module.js hands it on): the dome's own
  // numbers on a generated planet, the planet's two colours on authored worlds. Both in the screen's
  // numbers, since the fog mixes after the tone map: handed the scene's, the far ground fogged
  // darker than the dome it met, a band along the horizon
  const air = own
    ? { ...own.air, sunDir: own.sunDir }
    : { low: shownOf(p.skyLow ?? p.low), high: shownOf(p.skyHigh ?? palette[3]), sunDir };
  sun.position.copy(sunDir).multiplyScalar(1000);
  scene.add(sun, sun.target);
  // (a second sun, Tatooine's: its own, weaker light from where it is; on a generated planet of
  // a binary, its brightest companion over the horizon, ./skyLook.js's `light.second`)
  const lit2 = skyLook?.light.second ?? null;
  const second = suns?.[1] ? new THREE.DirectionalLight(new THREE.Color(suns[1].color), 0.8) : lit2 ? new THREE.DirectionalLight(new THREE.Color(lit2.colour), lit2.strength) : null;
  const secondDir = suns?.[1] ? sunDirOf(suns[1]) : lit2 ? new THREE.Vector3(...lit2.dir) : null;
  if (second) scene.add(second, second.target);
  // (the ship's place, which `place` moves: the wedge in it, or the ship it wears)
  const ship = new THREE.Group();
  ship.name = 'flight-ship';
  const wedge = shipModel({ hull: palette[1], wing: palette[2], canopy: palette[4], glow: palette[6] }, tier);
  ship.add(wedge);
  const wedgeReach = reachOf(new THREE.Box3().setFromObject(wedge));
  let carrier = null;
  let hull = wedgeReach; // m the ship's hull reaches from its place (the boom's nearest, less the near plane)
  scene.add(ship);
  const box = new THREE.Box3();
  const part = new THREE.Box3();
  let chaseBy = 1; // (how far behind the chase sits, of CHASE: a worn ship's own)
  let floor = null; // (x, z) → what the chase camera keeps over, in the scene's metres (setFloor)
  // (the POIs' buildings, streamed in round the ship: ./landmarkScene.js)
  const landmarks = createLandmarks(scene, { spec });

  const eye = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const boom = new THREE.Vector3();
  const want = new THREE.Vector3();
  const look = new THREE.Vector3();
  let primed = false;
  let held = Infinity; // m the boom is held in to, and for how many seconds more (BOOM.hold)
  let holdFor = 0;
  let clearH = 0; // smoothed extra clearance above hard safety floor (f + 0.35)
  let aim = 0; // (0 to 1: how far the chase looks at the ship, not the way ahead, brought in or lifted)
  let clock = 0; // s, the clouds' drift
  let foot = null; // the walker's view, while on foot
  let seated = false; // from the cockpit (V)
  let seatK = 0; // the blend: 0 the chase, 1 the seat
  const seatAt = new THREE.Vector3();
  const seatUp = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const lens = (fov, near) => {
    if (camera.fov === fov && camera.near === near) return;
    camera.fov = fov;
    camera.near = near;
    camera.updateProjectionMatrix();
  };

  const climate = localClimate(skyLook, sky, scene.fog, sun, air);
  let clearFar = sight.far; // the hour's own reach, before any weather
  // (the planet's life rides on the view: lifeScene.js; what happens round it: occurrenceScene.js)
  return withOccurrences(spec, withLife(spec, {
    scene,
    camera,
    sun,
    hemi,
    ship,
    sky,
    envSky,
    // ({ value }: the exposure the dome's light is worked back from, set before each draw; null drawn straight to the canvas)
    shown,
    fronts: own?.fronts,
    climate,
    lookFor,
    // (the fog's far on a clear day at this hour: what the air's fog reads the weather's haze against)
    clearFar: () => clearFar,
    // The hour has moved (./module.js, as the planet turns): the sky asked again for the spot now
    // under the sun, and everything that was made from the look takes the new one: the dome, the
    // sun's and the sky's light, the fog's sky and its reach. The look object stays the one the
    // rest of the flight holds; its weather (the cover the climate has eased it to) is kept.
    relook(noon) {
      if (!own) return null;
      const now = lookFor(noon);
      const live = skyLook.clouds.cover;
      Object.assign(skyLook, now, { weathering: skyLook.weathering, clouds: { ...now.clouds, cover: live } });
      own.set(skyLook);
      hemi.color.set(now.light.sky);
      hemi.groundColor.set(now.light.ground);
      hemi.intensity = now.light.skyStrength;
      sun.color.set(now.light.colour);
      sun.intensity = now.light.strength;
      sunDir.set(...now.light.dir);
      if (second && !suns && now.light.second) {
        second.color.set(now.light.second.colour);
        second.intensity = now.light.second.strength;
        secondDir.set(...now.light.second.dir);
      } else if (second && !suns) second.intensity = 0;
      scene.fog.color.set(now.low);
      const far = sightFor(now.reach);
      clearFar = far.far;
      climate?.rebase({ near: far.near, far: far.far, light: now.light.strength, glare: now.sun?.glow ?? 0, veil: now.clouds.veil });
      if (!climate) Object.assign(scene.fog, far);
      return skyLook;
    },
    sunDir,
    // the sky as the fog sees it; on a generated planet `skyLook` is its whole sky (./skyLook.js)
    air,
    skyLook,
    // the POIs' buildings round the ship: what a walker goes round, and whether the ship flies into one
    landmarks: { solidsAt: (x, z, y) => landmarks.solidsAt(x, z, y), hit: (s) => landmarks.hit(s) },
    // for the checks: the camera as drawn last (the chase's or a view's), how far it is from the ship,
    // where the ship's place falls in the picture (normalised, ±1 at the edges, z under 1 in front),
    // and whether anything `floor` holds stands on the line between them, past the hull's own reach
    sight() {
      camera.updateMatrixWorld();
      const at = ship.position;
      const p = at.clone().project(camera);
      const from = camera.position;
      const d = from.distanceTo(at);
      let clear = true;
      for (let i = 1; floor && i < BOOM.steps; i++) {
        const t = i / BOOM.steps;
        if ((1 - t) * d < hull) break;
        const q = from.clone().lerp(at, t);
        const f = floor(q.x, q.z, q.y, 0);
        if (Number.isFinite(f) && q.y < f) {
          clear = false;
          break;
        }
      }
      const buried = Boolean(floor) && floor(at.x, at.z, at.y, 0) > at.y;
      return { boom: d, ndc: [p.x, p.y, p.z], clear, buried, chase: !foot, aim };
    },
    // what the chase camera keeps CAM_CLEAR over: (x, z, y, pad?) in the scene's metres → the top of
    // what holds that point (the ground's, else a rock's or a tree's, `pad` wider; the module's own pad left
    // out), or NaN for none
    setFloor(fn) {
      floor = typeof fn === 'function' ? fn : null;
    },
    // the ship at (world − at), the camera chasing it, the sky and the sun
    // round the camera
    place(s, at, dt = 0) {
      const x = s.x - at[0], y = s.y - at[1], z = s.z - at[2];
      ship.position.set(x, y, z);
      if (carrier) {
        const { root, site } = carrier;
        root.position.set(site.x - at[0], site.keel - at[1], site.z - at[2]);
      }
      euler.set(s.pitch, s.yaw, -s.roll);
      ship.quaternion.setFromEuler(euler);
      // (the seat's blend runs on foot too: back in the ship, the view is the one it was left in;
      // out of it, the parked ship is a thing to walk round, and drawn)
      seatK = easeView(seatK, seated, dt);
      ship.visible = Boolean(foot) || !hidden(seatK);
      if (foot) {
        camera.position.fromArray(foot.pos);
        camera.up.fromArray(foot.up);
        camera.lookAt(look.fromArray(foot.look));
        // (a view may bring its own lens: an arrival's camera, far off the ground, keeps the chase's near plane)
        lens(foot.fov ?? FOOT_FOV, foot.near ?? NEAR.foot);
      } else {
        const [fx, fy, fz] = forwardOf(s);
        want.set(x - fx * CHASE.back * chaseBy, y - fy * CHASE.back * chaseBy + CHASE.up * chaseBy, z - fz * CHASE.back * chaseBy);
        // Carry the boom with the ship. Only the ship can jump: on a long boom
        // the camera itself travels hundreds of metres in an ordinary turn.
        if (!primed || anchor.distanceTo(ship.position) > 400) {
          eye.copy(want);
          holdFor = 0;
          clearH = 0;
        } else {
          eye.copy(boom).add(ship.position).lerp(want, dt > 0 ? 1 - Math.exp(-dt * 6) : 1);
        }
        // (the ship never hidden behind a rock: in at once to short of whatever stands across the boom,
        // back out on the chase's own lag; then never inside the ground or a rock, over the top of
        // whatever stands under it, `floor`'s)
        const least = Math.max(BOOM.min, hull + NEAR.chase + 0.5);
        // (a ship resting inside a tree or a rock: no line from it is clear, so the boom stays out)
        const buried = Boolean(floor) && floor(x, z, y, 0) > y;
        const pulled = Boolean(floor) && !buried && boomIn(eye, x, y, z, floor, least);
        if (pulled) {
          held = eye.distanceTo(ship.position);
          holdFor = BOOM.hold;
        } else if (holdFor > 0) {
          holdFor -= dt;
          const d = eye.distanceTo(ship.position);
          if (d > held) eye.sub(ship.position).multiplyScalar(held / d).add(ship.position);
        }
        const f = floor?.(eye.x, eye.z, eye.y);
        const hard = Number.isFinite(f) ? f + 0.35 : -Infinity;
        const extra = CAM_CLEAR - 0.35;
        const lifted = Number.isFinite(f) && eye.y < f + CAM_CLEAR;
        const wantExtra = lifted ? extra : 0;
        if (primed && dt > 0) clearH += (wantExtra - clearH) * (1 - Math.exp(-dt * 12));
        else clearH = wantExtra;
        if (lifted && eye.y < hard + clearH) eye.y = hard + clearH;
        anchor.copy(ship.position);
        boom.subVectors(eye, anchor);
        // (kept off where it wanted to be: looking the more at the ship the further, eased both ways)
        const off = pulled || lifted || holdFor > 0 ? Math.min(1, eye.distanceTo(want) / (Math.hypot(CHASE.back, CHASE.up) * chaseBy)) : 0;
        aim = primed && dt > 0 ? aim + (off - aim) * (1 - Math.exp(-dt * 4)) : off;
        primed = true;
        camera.position.copy(eye);
        camera.up.set(0, 1, 0);
        look.set(x + fx * 40, y + fy * 40 + 2, z + fz * 40);
        if (aim > 0) look.lerp(ship.position, aim);
        // from the seat: the chase above blended to the pilot's eyes, the
        // lens banking with the ship
        if (seatK > 0) {
          seatAt.fromArray(SEAT).applyQuaternion(ship.quaternion).add(ship.position);
          const to = mixPose({ pos: eye.toArray(), look: look.toArray() }, { pos: seatAt.toArray(), look: [seatAt.x + fx * 40, seatAt.y + fy * 40, seatAt.z + fz * 40] }, seatK);
          camera.position.fromArray(to.pos);
          camera.up.lerp(seatUp.set(0, 1, 0).applyQuaternion(ship.quaternion), seatK * seatK * (3 - 2 * seatK)).normalize();
          look.fromArray(to.look);
        }
        camera.lookAt(look);
        lens(FOV, NEAR.chase);
      }
      sky.position.copy(camera.position);
      clock += dt;
      own?.tick(clock, camera.position, at);
      sun.target.position.copy(ship.position);
      sun.position.copy(ship.position).addScaledVector(sunDir, 1000);
      if (second) {
        second.target.position.copy(ship.position);
        second.position.copy(ship.position).addScaledVector(secondDir, 1000);
      }
      landmarks.update(s, at, dt);
    },
    hideStandIn() {
      wedge.visible = false;
    },
    // (back, where the ship can't be had at all: flownShip.js)
    showStandIn() {
      wedge.visible = true;
    },
    wear(model, { scale = 1, rest = 0, chase = 1, site = null } = {}) {
      // A held Destroyer stays on the chart while the fighter has the chase.
      // The bay light belongs to its keel, independent of the moving pilot.
      const root = site ? new THREE.Group() : ship;
      if (site) {
        root.name = 'flight-carrier';
        root.rotation.y = site.heading;
        const lamp = new THREE.PointLight(0xdfe8ff, 320, 45);
        lamp.position.set(0, LAUNCH.height + 10, LAUNCH.bay);
        root.add(lamp);
        carrier = { root, site };
        scene.add(root);
      }
      const worn = new THREE.Group();
      worn.name = 'flight-ship-worn';
      worn.scale.setScalar(scale);
      worn.add(model);
      // (measured where it stands alone, level: the ship may be banked as it comes; by what
      // shows of it, a stand-in put away left out, and not by a figure aboard, whose skin's
      // own bounds are no guide)
      const fit = () => {
        worn.removeFromParent();
        worn.position.set(0, 0, 0);
        worn.updateMatrixWorld(true);
        box.makeEmpty();
        // (a Destroyer's built frame is hidden until its hull file mounts, heroShip.js: its parts still give
        // the camera its reach, so the model's own switch is not read, only what is hidden inside it)
        const shown = (o) => {
          for (let p = o; p && p !== model; p = p.parent) if (!p.visible) return false;
          return true;
        };
        worn.traverse((o) => {
          if (!o.isMesh || o.isSkinnedMesh || !o.geometry || !shown(o)) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
        });
        if (Number.isFinite(box.min.y)) {
          worn.position.y = -(site ? 0 : rest) - box.min.y;
          box.translate(new THREE.Vector3(0, worn.position.y, 0));
          if (!site) {
            hull = reachOf(box);
            // A capital ship replacing the wedge would put the old eye inside its hull.
            if (boom.length() < hull + NEAR.chase) primed = false;
          }
        }
        root.add(worn);
      };
      fit();
      if (!site) {
        wedge.visible = false;
        chaseBy = chase;
      }
      return {
        fit,
        off() {
          worn.removeFromParent();
          worn.remove(model);
          if (site) {
            root.removeFromParent();
            carrier = null;
            return;
          }
          wedge.visible = true;
          chaseBy = 1;
          hull = wedgeReach;
        },
      };
    },
    // on foot: the camera at the walker's view (less the origin) from the next place; null, the chase again
    look(view) {
      foot = view;
    },
    // from the cockpit, or the chase again
    seat(on) {
      seated = Boolean(on);
    },
    // the origin moved: what's kept between frames moves with it
    shift([dx, , dz]) {
      anchor.x -= dx;
      anchor.z -= dz;
    },
    resize(w, h) {
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    dispose() {
      landmarks.dispose();
      own?.dispose();
      envSky.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m?.dispose();
      });
    },
  }));
}
