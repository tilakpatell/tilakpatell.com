// The ship that rides a jump (a jump with a `ride`, jumps/styles.js): a copy
// of the one the page flies (lib/jumpShip.js; shipCopy.js copies it into this
// renderer’s own), banking gently, its engines alight. As the way out opens
// it flies on into the opening and is gone before the place beyond shows.
// Its engines burn as the page's do: its own engines' bank (lib/three/engineBank.js,
// copied with it by shipCopy.js), its thrust up as it weaves or flies on into
// the light, down as it brakes out of hyperspace; a plume (rideFlames.js) only
// for a kind that has one. A ship with no bank yet keeps a glow of the ride's own.
//
// Through hyperspace’s tunnel it rides ahead of the camera, low and to the
// left, lit by the tunnel round it, its materials their classic twins.
//
// Through a great portal (a crossing, crossing.js) it is the ship you were
// flying, a cutscene of it: drawn by the page’s own shaders on the page’s
// own numbers (shipCopy.js’s `same`), lit by the page’s own lights from
// where they lit it, reflecting what the page’s metal reflects (rideLook.js),
// as big as the page flies it, and seen as the page’s chase camera sees it,
// through a camera of its own with the chase view’s lens (crossing.js’s
// chasePlace), in a scene of its own drawn over the portal’s. Caught up with
// from a spark in the eye where the map’s shot left it (chaseAt), or there
// already where the page’s chase view had it, and on into the way out; or,
// into the galaxy, held there through the drop out of hyperspace, jolted as
// it brakes, and faded onto the page’s own ship in the same place
// (reversion.js, through crossingScene.js’s shipAt).
//
// rideShip(ship, look, { crossing }) → { holder, lights, key?, scene?, camera?,
//   prepare(renderer)?, screen()?, pictures(), update(t, clock, amount), dispose() } | null
//   (`ship` lib/jumpShip.js’s { object, engines, look }; `look` the tunnel’s,
//   scene.js, or the crossing’s (its engines’ colour); `crossing` { from,
//   name, aspect() }: the crossing’s join, which it is and the camera’s
//   aspect now; or null for the tunnel. The tunnel’s `key` is its light
//   ahead, for scene.js to join to the one picture: ./ridePicture.js. A crossing’s ship brings its own
//   `scene` and `camera`, to be drawn after the rest, and `prepare`, which
//   makes what it reflects before its shaders are made)

import * as THREE from 'three';
import { T, clamp, ease } from './timeline';
import { SHIP_NEAR, chasePlace, chaseAt, leaveAt, shipFrom } from './crossing';
import { METAL, copyShip } from './shipCopy';
import { rideLook } from './rideLook';
import { shipInTube } from './tunnelStage';
import { HULLS } from '../../data/hulls';
import { engineFlames } from './rideFlames';
import { exhaustOf, rgbOf } from '../../lib/flight/exhaustSpec';
import { ENGINE_KINDS, LEVELS, kindOf } from '../../lib/flight/engineKinds';

export { copyShip, ownMaterial } from './shipCopy';

const X_AXIS = new THREE.Vector3(1, 0, 0);

// Where it rides: low and left of the tunnel’s middle, clear of the far
// end’s light (tuned by eye). Its length is 1, or as much more as brings a
// narrow ship (the RV, seen from behind) up to SPAN across, about a fifth
// of a 16:9 view, but never past MOST, so its tail stays off the lens.
const PLACE = { x: -0.36, y: -0.4, z: -SHIP_NEAR };
const SPAN = 0.8;
const MOST = 1.8;
const FALCON_IN_TUBE = (34.75 / 100) * 2; // shipInTube(34.75), true tube length of the Falcon
const MIN_RIDE_DIST = 0.68;
// Smaller ships keep their true size in the tube (shipInTube), and the ride
// places them closer along -z so they read clearly (~15–22% of frame height)
// while keeping the Falcon and larger ships at SHIP_NEAR.
export function rideDistance(len) {
  if (!(len > 0)) return SHIP_NEAR;
  if (len >= FALCON_IN_TUBE) return Math.max(SHIP_NEAR, len * 1.55);
  return Math.max(MIN_RIDE_DIST, SHIP_NEAR * (len / FALCON_IN_TUBE) ** 0.82, len * 1.55);
}
// how far on it has flown by the time the way out has opened
const AWAY = -13;
// the engines’ glow, across, as a share of the ship’s length
const GLOW = 0.12;
const BANK = 0.035; // rad, subtle heroic slow cant in hyperspace
// the jolt as it drops out of hyperspace (reversion.js’s lurch, at its height): thrown this
// share of its distance nearer the camera, which brakes after it, this far down the screen
// (half-heights) and its nose this far down (rad), back at rest as it hands over
const LURCH = Object.freeze({ near: 0.09, dip: 0.035, nose: 0.07 });

// The engines’ glow: a soft round light, white, tinted by its sprite’s colour.
function glowPicture() {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
      const a = Math.max(0, 1 - r) ** 2.2;
      data.set([255, 255, 255, Math.round(a * 255)], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// light added to the tunnel’s, as much as the glow’s alpha (a sprite’s
// shader leaves its colour unmultiplied), the canvas’s alpha never past 1
const added = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

const rgb = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

// The tunnel's key (./ridePicture.js joins it to the one picture): the light
// at its far end, its small white heart, the ship flying into it. Aimed at
// a mark of its own where the ship rides (the picture moves its key's
// target with the shadow's square), never at the ship.
function tunnelKey(look, place = PLACE) {
  const key = new THREE.DirectionalLight(rgb(look?.core ?? look?.pale ?? [1, 1, 1]), 1);
  key.target = new THREE.Object3D();
  key.target.position.set(place.x, place.y, place.z);
  key.position.set(place.x + 0.5, place.y + 1.1, place.z - 14);
  return key;
}

// The map's key (universe/scene.js: '#fff8f0', from up on the left and
// toward the eye, post.js's LIGHT), as the camera sees it, aimed at the
// middle: a crossing's key in the one picture (./ridePicture.js), which
// lights its traffic. The map's fill and ambient went with the map's own
// join (#2563); the portal's light is its dome's (ridePicture.js's portalDome).
export function mapLights() {
  const key = new THREE.DirectionalLight('#fff8f0', 1);
  key.position.set(-0.6, 0.62, 0.48);
  return [key];
}

// the engines' colour: the one its kind shows on screen (the exhaust spec's),
// whatever light it flies through; a ship of no known kind takes the look's
function engineColour(ship, look) {
  return ship?.kind ? rgbOf(exhaustOf(ship.kind).rim) : look.engine;
}

// the engines: a soft round light at each nozzle, in its kind’s colour
function engineGlows(root, engines, colour, size) {
  const glowMat = new THREE.SpriteMaterial({ map: glowPicture(), color: rgb(colour), transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false, ...added });
  for (const at of Array.isArray(engines) ? engines : []) {
    if (!Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite)) continue;
    const s = new THREE.Sprite(glowMat);
    // (half its size behind the nozzle, toward the eye: in its plane, the
    // hull’s back and the glow fought over every pixel)
    s.position.set(at[0], at[1], at[2] + size / 2);
    s.scale.setScalar(size);
    s.renderOrder = 1.6; // (over its own hull)
    s.frustumCulled = false;
    root.add(s);
  }
  return glowMat;
}

// How hard the engines burn (the ride's push: a cruise 0.2, boosting 1, braking 0)
// as the bank's thrust (engineKinds.js's LEVELS): idle to cruise, cruise to boost.
export function levelOf(push) {
  const p = clamp(Number(push) || 0);
  return p <= 0.2 ? LEVELS.idle + ((LEVELS.cruise - LEVELS.idle) * p) / 0.2 : LEVELS.cruise + ((LEVELS.boost - LEVELS.cruise) * (p - 0.2)) / 0.8;
}

// The ride ship's engines. Where the page's ship has a bank (lib/three/engineBank.js), the copy carries its own
// (shipCopy.js): the same glow on the same faces, its thrust set here, and a plume only for a kind that has one
// (engineKinds.js: an ion drive has none). Only a ship with no bank yet keeps the ride's own glow and plume.
function rideEngines(copy, ship, look, length) {
  const engine = engineColour(ship, look);
  const bank = copy.bank ?? null;
  const row = ENGINE_KINDS[kindOf(bank?.kind ?? ship?.kind) ?? ''] ?? null;
  const glowMat = bank ? null : engineGlows(copy.root, ship.engines, engine, GLOW * length);
  const flames = bank && !row?.plume ? null : engineFlames(copy.root, ship.engines, engine, length, { kind: ship.kind });
  return {
    bank,
    materials: [...(glowMat ? [[glowMat, 1]] : []), ...(flames ? [[flames.material, 1]] : [])],
    pictures: () => (glowMat ? [glowMat.map] : []),
    update(clock, push) {
      bank?.set(levelOf(push));
      flames?.update(clock, push);
    },
    dispose() {
      glowMat?.map.dispose();
      glowMat?.dispose();
      flames?.dispose();
    },
  };
}

// faded, not hidden, so its shaders still link with the rest (a compile
// passes over what's hidden); unseen till its first update says how much of
// it shows: a frame drawn before then (the check of the shaders in
// development) would show it whole over the page it's leaving
function fader(materials, holder) {
  for (const [m] of materials) m.opacity = 0;
  let shown = -1;
  return (fade) => {
    if (Math.abs(fade - shown) <= 1e-3) return;
    shown = fade;
    for (const [m, base] of materials) m.opacity = base * fade;
    holder.visible = fade > 1e-3;
  };
}

// A ship still veiled (its own model not yet on: universe/shipSwap.js hides its
// pivot over the built stand-in) rides as nothing: the stand-in is never the
// first of it a player sees, in a tunnel either.
export function rideShip(ship, look, { crossing = null } = {}) {
  if (ship?.object?.visible === false) return null;
  return crossing ? crossShip(ship, look, crossing) : tunnelShip(ship, look);
}

function tunnelShip(ship, look) {
  const copy = copyShip(ship?.object);
  if (!copy) return null;
  const { root, length, width, centre } = copy;
  // its size: its true length in the tube where its kind's is known (tunnelStage.js's shipInTube: an
  // X-wing 13.4 m, the Falcon 34.75 m, in a tube of 100 m), else as wide as PLACE's span; its middle
  // where the holder is
  const true_ = shipInTube(HULLS[ship?.kind]?.metres);
  const targetLen = true_ ?? Math.min(Math.max(1, (SPAN * length) / Math.max(width, 1e-6)), MOST);
  const k = targetLen / length;
  root.scale.setScalar(k);
  root.position.copy(centre).multiplyScalar(-k);
  // (after the stars, under the flash: scene.js’s order. A group sets the
  // order of all under it, so the ship’s groups keep the scene’s)
  root.traverse((o) => {
    o.renderOrder = o.isGroup ? 0 : 1.5 + o.renderOrder; // (its glass after the rest: shipCopy.js’s GLASS)
  });
  const engines = rideEngines(copy, ship, look, length);

  const dist = rideDistance(targetLen);
  const ratio = dist / SHIP_NEAR;
  const place = { x: PLACE.x * ratio, y: PLACE.y * ratio, z: -dist };
  const span = Math.min(2, Math.max(0.25, Math.max(targetLen, width * k) * 0.9));

  const holder = new THREE.Object3D(); // (not a group: its order is its parts’)
  holder.add(root);
  holder.position.set(place.x, place.y, place.z);

  // Lit by the tunnel, in the one picture (scene.js joins it, ./ridePicture.js):
  // its walls round it and, ahead, the heart it's flying into, the key. Never
  // switched off (a light more or less is another shader): it fades by its
  // materials instead.
  const key = tunnelKey(look, place);
  // and the walls as they pass (ridePicture.js's wallPass): two lights taking turns
  const walls = [0, 1].map(() => {
    const l = new THREE.DirectionalLight(rgb(look.azure ?? look.pale), 0);
    l.target = holder;
    return l;
  });
  const lights = [key, ...walls];
  const fade = fader([...copy.materials, ...engines.materials], holder);

  return {
    holder,
    lights,
    key,
    span,
    engines,
    // the tunnel's light on it this frame (tunnelStage.js's `light`), at the level the picture set
    // the key (`base`): the heart's on the key, the walls' on the two passing lights
    lightBy(light, base) {
      key.intensity = base * light.key.level;
      walls.forEach((l, i) => {
        const { dir, level, colour } = light.walls[i] ?? { dir: [0, 0, -1], level: 0 };
        l.position.set(holder.position.x + dir[0] * 10, holder.position.y + dir[1] * 10, holder.position.z + dir[2] * 10);
        if (colour) l.color.setRGB(colour[0], colour[1], colour[2], THREE.LinearSRGBColorSpace);
        l.intensity = base * level;
      });
    },
    // every picture it draws, for the renderer to send ahead of its first frame
    pictures: () => [...copy.pictures, ...engines.pictures()],
    // `t` ms along the jump, `clock` the tunnel’s own seconds, `amount` how
    // much of the tunnel is there (it comes in with it, under the flash)
    update(t, clock, amount) {
      const out = t > T.tunnel ? clamp((t - T.tunnel) / (T.end - T.tunnel)) : 0;
      const rush = ease(clamp(out / 0.28));
      const roll = BANK * Math.sin(clock * 0.45);
      const humX = 0.002 * Math.sin(clock * 17.3);
      const humY = 0.002 * Math.cos(clock * 13.7);
      // locked on its hyperspace rail; accelerates straight down -z and clears before the opening reveals the page's own ship
      holder.position.set(place.x + humX * ratio, place.y + humY * ratio, place.z + (AWAY - SHIP_NEAR) * Math.max(1, ratio) * rush);
      holder.rotation.set(0.015, 0, roll);
      const clearOut = out >= 0.24 ? 0 : 1 - ease(clamp((out - 0.06) / 0.18));
      fade(amount * clearOut);
      // (a cruise through the tunnel, opened up as it flies on into the way out)
      engines.update(clock, 0.25 + 0.75 * rush);
    },
    dispose() {
      holder.removeFromParent();
      for (const l of lights) {
        l.removeFromParent();
        l.dispose();
      }
      engines.dispose();
      copy.dispose();
    },
  };
}

// Through a great portal: the page’s ship as its chase camera sees it
// (above). Its place is in the page’s own units, a chase view’s length off;
// crossing.js’s ride units (the spark’s SHIP_FAR, the traffic’s lanes) are
// SHIP_NEAR to that length.
function crossShip(ship, look, crossing) {
  const place = chasePlace();
  const frame = new THREE.Quaternion().setFromAxisAngle(X_AXIS, place.pitch);
  const lit = rideLook(ship, { frame });
  const copy = copyShip(ship?.object, { same: true, adjust: lit.adjust, metal: METAL });
  if (!copy) {
    lit.dispose();
    return null;
  }
  const { root, length } = copy;
  // as big as the page flies it, turned about its pivot as the page turns it
  root.scale.setScalar(ship.object.getWorldScale(new THREE.Vector3()).x || 1);
  const engines = rideEngines(copy, ship, look, length);
  const holder = new THREE.Object3D();
  holder.add(root);

  const scene = new THREE.Scene();
  scene.add(holder, ...lit.lights);
  scene.environmentIntensity = lit.intensity;
  const camera = new THREE.PerspectiveCamera(place.fov, 1, 0.01, 400);
  const tan = Math.tan(THREE.MathUtils.degToRad(place.fov / 2));
  const unit = place.depth / SHIP_NEAR; // (the page’s units to a ride unit)
  const fade = fader([...copy.materials, ...engines.materials], holder);
  const bank = new THREE.Quaternion();
  const turn = new THREE.Euler();
  let pose = null;
  // where it is on the screen and how big, half-heights (for the fire at it: crossingBolts.js)
  const span = (copy.width * root.scale.x) / 2;
  const seen = { x: 0, y: 0, half: [0, 0], shown: 0 };
  // under fire (crossingBolts.js): knocked aside by a bolt let through, a
  // flick of its roll toward a bolt as the deflector goes up, a weave while
  // the fire’s on; springs on its place (half-heights) and its roll, settling
  const kick = { x: 0, vx: 0, y: 0, vy: 0, r: 0, vr: 0 };
  let evading = 0;
  let evadeTo = 0;
  let lastClock = null;
  // optional tunnel lighting override (lightBy({ key, walls }, base)): pre-added for Star Wars gate crossings so shaders compile once
  const baseLights = lit.lights.map((l) => [l, l.intensity]);
  const baseEnv = lit.intensity;
  let tunnelLights = null;
  const ensureTunnelLights = () => {
    if (tunnelLights) return tunnelLights;
    const tKey = tunnelKey(look);
    tKey.intensity = 0;
    const tWalls = [0, 1].map(() => {
      const l = new THREE.DirectionalLight(rgb(look?.azure ?? look?.pale ?? [0.6, 0.8, 1]), 0);
      l.target = holder;
      return l;
    });
    const tHemi = new THREE.HemisphereLight(0x6eb8ff, 0x1a3e9c, 0);
    scene.add(tKey, tKey.target, ...tWalls, tHemi);
    tunnelLights = { key: tKey, walls: tWalls, hemi: tHemi };
    return tunnelLights;
  };
  if (crossing?.name === 'gate' || crossing?.name === 'gatehome') ensureTunnelLights();

  return {
    holder,
    lights: [],
    engines,
    scene,
    camera,
    // what its metal reflects, made on the overlay’s renderer before its shaders are
    async prepare(renderer) {
      const env = await lit.environment(renderer).catch(() => null);
      if (env) scene.environment = env;
    },
    pictures: () => [...copy.pictures, ...engines.pictures()],
    // where it is on the screen now ({ x, y } from the middle, `half` its half size across and up,
    // half-heights), and how much of it shows
    screen: () => seen,
    // optional tunnel light override for gate crossings inside the blue tunnel
    lightBy(light, base = 1.5) {
      if (!light) {
        for (const [l, intensity] of baseLights) l.intensity = intensity;
        scene.environmentIntensity = baseEnv;
        if (tunnelLights) {
          tunnelLights.key.intensity = 0;
          tunnelLights.hemi.intensity = 0;
          for (const l of tunnelLights.walls) l.intensity = 0;
        }
        return;
      }
      const tl = ensureTunnelLights();
      for (const [l] of baseLights) l.intensity = 0;
      scene.environmentIntensity = baseEnv * 0.72;
      const keyLevel = light.key?.level ?? 0;
      tl.hemi.intensity = Math.min(2.6, base * 1.45 * Math.max(0.45, keyLevel));
      if (light.key?.dir) tl.key.position.set(holder.position.x + light.key.dir[0] * 10, holder.position.y + Math.max(0.35, light.key.dir[1]) * 10, holder.position.z + light.key.dir[2] * 10);
      if (light.key?.colour) tl.key.color.setRGB(light.key.colour[0], light.key.colour[1], light.key.colour[2], THREE.LinearSRGBColorSpace);
      tl.key.intensity = base * keyLevel;
      tl.walls.forEach((l, i) => {
        const { dir, level, colour } = light.walls?.[i] ?? { dir: [0, 0, -1], level: 0 };
        // lift and bring wall lights slightly camera-side so upper hull, dish and mandibles catch rich blue hyperspace reflections
        const wy = Math.max(0.38, dir[1] + 0.35);
        const wz = i === 0 ? Math.max(0.35, dir[2] + 0.45) : dir[2];
        l.position.set(holder.position.x + dir[0] * 10, holder.position.y + wy * 10, holder.position.z + wz * 10);
        if (colour) l.color.setRGB(colour[0], colour[1], colour[2], THREE.LinearSRGBColorSpace);
        l.intensity = base * 2.15 * level;
      });
    },
    // the ship held where the chase view has it, not flown on into the way out, while the crossing
    // drops out of hyperspace onto the page’s own (reversion.js): fn(t) → { fade, lurch } as it
    // does, null till then (it rides as ever, but stays)
    fly(fn) {
      pose = typeof fn === 'function' ? fn : null;
    },
    // the fire’s say: 'hit' (a bolt let through), 'turned' (one deflected), 'raise' (the deflector up),
    // `dir` the way the bolt came (ride units, toward the ship), null for none
    react(how, dir = null) {
      const [dx, dy] = Array.isArray(dir) ? dir : [0, 0];
      const side = dx > 0.05 ? 1 : dx < -0.05 ? -1 : Math.sign(kick.r) || 1;
      if (how === 'hit') {
        kick.vx += 0.55 * (dx || side * 0.4);
        kick.vy += 0.4 * dy - 0.12;
        kick.vr -= 4.5 * side;
      } else if (how === 'turned') {
        kick.vx += 0.12 * dx;
        kick.vr -= 1.4 * side;
      } else if (how === 'raise') kick.vr += 5.5 * side;
    },
    // how much it weaves, 0 … 1: all of it while the fire’s on (crossingScene.js)
    evade(k) {
      evadeTo = clamp(Number(k) || 0);
    },
    update(t, clock, amount) {
      const step = lastClock === null ? 0 : Math.min(0.05, Math.max(0, clock - lastClock));
      lastClock = clock;
      // (critically damped: back to rest with no overshoot to speak of)
      const spring = (x, v, w) => {
        const a = -w * w * kick[x] - 2 * w * kick[v];
        kick[v] += a * step;
        kick[x] += kick[v] * step;
      };
      spring('x', 'vx', 7);
      spring('y', 'vy', 7);
      spring('r', 'vr', 9);
      evading += (evadeTo - evading) * Math.min(1, step * 1.5);
      const held = pose?.(t) ?? null;
      // (on into the light as the hold ends where the page plays the way out, gone as it opens; kept where
      // the crossing holds it through its drop out of hyperspace)
      const out = pose ? 0 : leaveAt(t);
      const on = ease(out);
      const jolt = held?.lurch ?? 0;
      // (the weave: an S either way, banked into as a ship turning is, its roll the way it slides)
      const wx = evading * 0.075 * Math.sin(clock * 1.15);
      const wy = evading * 0.03 * Math.sin(clock * 1.9 + 0.6);
      const wroll = -evading * 0.075 * 1.15 * Math.cos(clock * 1.15) * 3.2;
      const roll = BANK * Math.sin(clock * 0.45) + wroll + kick.r;
      const humX = 0.002 * Math.sin(clock * 17.3);
      const humY = 0.002 * Math.cos(clock * 13.7);
      // caught up with: its place on the screen, as far off as it is (crossing.js)
      const { side, depth } = chaseAt(t, crossing.from, crossing.name);
      const [ex, ey] = shipFrom(t, crossing.name, crossing.aspect?.(), crossing.from);
      // (where on the screen, half-heights: from the eye to the chase view’s own place)
      const sx = ex * (1 - side) + (humX + wx + kick.x) * side;
      const sy = ey * (1 - side) + (place.eye + humY + wy + kick.y - LURCH.dip * jolt) * side;
      // and on into the way out, ahead down its view to the light it’s flying into
      const d = depth * unit * (1 + 6 * on) * (1 - LURCH.near * jolt);
      holder.position.set(sx * (1 - on) * tan * d, sy * (1 - on) * tan * d, -d);
      const across = span / (d * tan);
      seen.x = sx * (1 - on);
      seen.y = sy * (1 - on);
      seen.half = [across, across * 0.42];
      bank.setFromEuler(turn.set(0.015 - LURCH.nose * jolt, 0, roll));
      holder.quaternion.copy(frame).multiply(bank);
      seen.shown = amount * (held ? held.fade : 1 - ease(out));
      fade(seen.shown);
      // (a cruise; harder as it weaves under fire and as it flies on into the light; cut as it brakes)
      engines.update(clock, (0.2 + 0.45 * evading + 0.8 * on) * (1 - jolt));
    },
    dispose() {
      holder.removeFromParent();
      if (tunnelLights) {
        for (const l of [tunnelLights.key, tunnelLights.key.target, tunnelLights.hemi, ...tunnelLights.walls]) {
          l.removeFromParent();
          l.dispose?.();
        }
      }
      lit.dispose();
      engines.dispose();
      copy.dispose();
    },
  };
}
