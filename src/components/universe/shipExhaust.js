// The flyable ships share their engine mouths between the attached jets and wake,
// and what each sheds by whose ship it is (exhaustSparks.js: a fire's
// embers, a Star Wars drive's flare, Rick's portal fluid).
// Nozzles are authored in the hull pivot. Wake history lives in the space the ship flies through.
// `plume` says where the main engines' flame lies, in that space, for the
// boost's heat haze (rush.js, drawn by the post): { from (the nozzles'
// middle), to (down the flame: further the harder it boosts, as the burn
// reaches), radius (how far the nozzles spread, and a nozzle more), k (how
// hard it boosts, as the flames have got to; 0 unlit), heat (how bright the
// main bank burns: the throttle's flame, more with the boost; 0 unlit: the
// engines' light, universe/spaceLight.js) }.
import * as THREE from 'three';
import { CRUISER_CAN, FLAME_CAP, HERO_ENGINES, MOUNTED_ENGINES, burnReach, capPlume } from './engines';
import { exhaustOf, lightOf, plumeIn } from '../../lib/flight/exhaustSpec';
import { kindOf, shimmerAt } from '../../lib/flight/engineKinds';
import { mouthLights, thrust, trails } from '../../lib/flight/nozzle';
import { BUILT, LENGTH } from './shipModels';
import { sizeOf } from './scale';
import { engineList } from './ships/looks';
import { createTrail } from './trail';
import { createExhaustSparks } from './exhaustSparks';
import { applyImperialManeuver } from '../../lib/three/imperial';
import { cruiserPlasma } from '../rickmorty/shared/exhaust';
import { themeFor } from './exhaustSparkRules';

const WAKE = {
  cruiser: { core: '#ebf9ff', life: 0.42, wobble: 1.3, sparks: 40 },
  falcon: { core: '#eef8ff', life: 0.45 },
  xwing: { core: '#fff0dc', life: 0.38 },
  rv: { core: '#fff0d8', life: 0.4 },
  destroyer: { core: '#f2faff', life: 0.5 },
};
// the wake is a fine line of spent light behind the flame, half a nozzle wide: as wide as the jet it smeared it
const WAKE_WIDTH = 0.5;
const AFT = [0, 0, 1];
// The mounted saucer spans BUILT across. Its glow sprites mark the
// centres of the can rims, with the flame starting just inside each rim.
const CAN_R = CRUISER_CAN.radius * BUILT / CRUISER_CAN.width;

// (a ship that moves further than this many of its lengths in a frame has jumped: its sparks don't streak across the gap)
const JUMPED = 40;

export function createShipExhaust({ parent, engines, small = false }) {
  let model = null;
  let kind = null;
  let main = null;
  let plasma = null;
  let glow = null;
  let tier = 1;
  let throttle = 0;
  let boost = 0;
  let power = 1;
  let strafe = 0;
  let hover = 0;
  let yaw = 0;
  let pitch = 0;
  let engineHealth = 1;
  let cleared = true;
  const local = new THREE.Matrix4();
  const toParent = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const toEye = new THREE.Vector3();
  const nozzle = new THREE.Vector3();
  const stern = new THREE.Vector3();
  // (`mouths`: each nozzle as a light of its own in that space, nozzle.js's mouthLights: { at, r, reach, strength })
  const plume = { from: new THREE.Vector3(), to: new THREE.Vector3(), radius: 0, k: 0, heat: 0, mouths: [] };
  const lit = new THREE.Color(); // (the flame's light, its colour: `colour`)
  // (half as many sparks on a weak device)
  const sparks = createExhaustSparks({ parent, density: small ? 0.5 : 1 });
  const was = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  let seen = false;

  function remove(bank, keepWakes = null) {
    if (!bank) return;
    engines.remove(bank.handle);
    for (const trail of bank.wakes) {
      if (!trail || keepWakes?.has(trail)) continue;
      trail.mesh.removeFromParent();
      trail.dispose();
    }
  }

  function bankFor(list, look, prev = null) {
    if (!model || !list.length) return null;
    const handle = engines.add(kind, model.pivot, { list, aft: AFT, size: { z: BUILT } });
    if (prev?.handle) {
      // Carry the spooled spring state and flow phase across the model swap.
      const old = prev.handle;
      handle.throttle = old.throttle;
      handle.boost = old.boost;
      handle.power = old.power;
      handle.reach = old.reach;
      handle.colour = old.colour;
      handle.kick = old.kick;
      handle.surge = old.surge;
      handle.plumeFlow = old.plumeFlow;
      if (old.seed !== undefined) handle.seed = old.seed;
      if (old.now) handle.now = { throttle: old.now.throttle, boost: old.now.boost, rate: { ...old.now.rate }, flow: old.now.flow };
    }
    // (a nozzle that’s one section of a band, `wake: false`, leaves none: the band’s few that do stand for it)
    // (and a capital ship leaves none at all: the owner, 2026-12-15, “a star destroyer does not have a tail either”: nozzle.js’s trails)
    const tail = trails(exhaustOf(kind).metres) && !handle.bank; // (and a ship on the bank leaves none: no engine kind has a trail, engineKinds.js)
    const reuse = Boolean(prev && prev.wakes.length === list.length && prev.wakes.every((w, i) => Boolean(w) === Boolean(list[i].wake !== false && tail)));
    const wakes = list.map((e, i) => {
      if (e.wake === false || !tail) return null;
      if (reuse) {
        prev.wakes[i].setColors(e.colour, look.core);
        return prev.wakes[i];
      }
      // (as long and as wide as the ship it trails: its kind’s size, scale.js, the model’s own for a garage build)
      const long = LENGTH * (model.size ?? sizeOf(kind));
      const trail = createTrail(capPlume({ ...look, length: long, width: WAKE_WIDTH * e.r * (e.heightRatio ?? 1) * long / BUILT }, long));
      trail.setColors(e.colour, look.core);
      parent.add(trail.mesh);
      return trail;
    });
    return { handle, list, look, wakes, sparks: sparks.bank(list, list.map((e) => themeFor(kind, e.style))) };
  }

  function tint() {
    if (!main) return;
    const list = engineList(main.list, tier, glow);
    engines.set(main.handle, { list });
    main.wakes.forEach((trail, i) => trail?.setColors(list[i].colour, main.look.core));
    sparks.paint(main.sparks, list.map((e) => e.colour));
  }

  function setNozzles(list, preserve = false) {
    const prev = preserve ? main : null;
    const next = bankFor(list, WAKE[kind] ?? WAKE.falcon, prev);
    const kept = prev && next ? new Set(next.wakes.filter(Boolean)) : null;
    remove(main, kept);
    main = next;
    tint();
  }

  function clear() {
    if (main) for (const trail of main.wakes) trail?.clear();
    sparks.clear();
    seen = false;
    cleared = true;
  }

  // (the main bank's flame, for the haze: its nozzles' middle, aft by the burn's reach of the cap's share of the ship)
  function placePlume(k) {
    const list = main?.list;
    // (the heat shimmer behind it is its kind's in the air round it: none in vacuum, engineKinds.js. Till 2026-12-16
    // it wavered the picture at every boost in space, hardest over the stern itself: the owner, “the acceleration
    // effect is making the back of the ships weird”)
    plume.k = list?.length ? k * shimmerAt(kindOf(kind) ?? 'ion', engines.air ?? 0) : 0;
    if (!list?.length) return;
    plume.from.set(0, 0, 0);
    for (const e of list) plume.from.add(nozzle.fromArray(e.at));
    plume.from.divideScalar(list.length);
    let spread = 0;
    for (const e of list) spread = Math.max(spread, nozzle.fromArray(e.at).distanceTo(plume.from) + e.r * (e.heightRatio ?? 1));
    const scale = stern.setFromMatrixColumn(local, 0).length();
    plume.radius = spread * scale;
    plume.from.applyMatrix4(local);
    stern.set(...AFT).transformDirection(local);
    plume.to.copy(plume.from).addScaledVector(stern, FLAME_CAP * BUILT * scale * burnReach(k));
  }

  // each nozzle's light, carried from the pivot's space into the parent's (its radius and reach by the pivot's scale)
  const mouthAt = new THREE.Vector3();
  function placeMouths(list, power) {
    const lights = mouthLights(list, power, AFT);
    const scale = mouthAt.setFromMatrixColumn(local, 0).length();
    plume.mouths.length = lights.length;
    lights.forEach((l, i) => {
      const m = (plume.mouths[i] ??= { at: new THREE.Vector3(), r: 0, reach: 0, strength: 0 });
      m.at.fromArray(l.at).applyMatrix4(local);
      m.r = l.r * scale;
      m.reach = l.reach * scale;
      m.strength = l.strength * scale * scale;
    });
  }

  function updateWake(bank, dt, t, amount, stretch) {
    if (!bank) return;
    for (let i = 0; i < bank.wakes.length; i++) {
      const trail = bank.wakes[i];
      if (!trail) continue;
      nozzle.fromArray(bank.list[i].at).applyMatrix4(local);
      stern.fromArray(bank.list[i].aft ?? AFT).transformDirection(local);
      toEye.copy(eye).sub(nozzle).normalize().cross(stern);
      // End-on the volume shows the bright engine mouth. The thin wake reads from the side.
      const side = THREE.MathUtils.smoothstep(toEye.length(), 0.45, 0.85);
      trail.update(dt, t, nozzle, amount * side, eye, stretch, stern);
    }
  }

  return {
    mount(nextKind, nextModel) {
      plasma?.dispose();
      plasma = null;
      remove(main);
      main = null;
      kind = nextKind;
      model = nextModel;
      throttle = boost = 0;
      strafe = hover = yaw = pitch = 0;
      power = 1;
      engineHealth = 1;
      sparks.clear();
      seen = false;
      cleared = true;
      if (model) setNozzles(model.nozzles ?? HERO_ENGINES[kind] ?? []); // (a hull may name its own mouths)
    },
    mounted(cans) {
      if (!model) return;
      const list = cans?.length
        ? cans.map((can) => {
            const at = model.pivot.worldToLocal(can.getWorldPosition(new THREE.Vector3()));
            at.z -= 0.002;
            return { at: at.toArray(), r: CAN_R, colour: CRUISER_CAN.colour };
          })
        : MOUNTED_ENGINES[kind];
      if (list) setNozzles(list, true);
      plasma?.dispose();
      plasma = kind === 'cruiser' && cans?.length === 2
        ? cruiserPlasma(model.pivot, list.map((e) => e.at), BUILT / CRUISER_CAN.width, 1, undefined, { spooled: true })
        : null;
    },
    paint(paintGlow, engineTier = 1) {
      glow = paintGlow ?? null;
      tier = engineTier;
      tint();
    },
    set(drive, afterburner, enginePower = 1, maneuver = null) {
      throttle = THREE.MathUtils.clamp(drive, 0, 1);
      boost = THREE.MathUtils.clamp(afterburner, 0, 1);
      power = THREE.MathUtils.clamp(enginePower, 0, 1);
      if (maneuver) {
        strafe = THREE.MathUtils.clamp(maneuver.strafe ?? 0, -1, 1);
        hover = THREE.MathUtils.clamp(maneuver.hover ?? 0, -1, 1);
        yaw = THREE.MathUtils.clamp(maneuver.yaw ?? 0, -1, 1);
        pitch = THREE.MathUtils.clamp(maneuver.pitch ?? 0, -1, 1);
      } else {
        strafe = hover = yaw = pitch = 0;
      }
    },
    update(dt, t, camera) {
      if (!model) return;
      // (nothing lit on a ship that isn't seen: hidden, or its stand-in veiled while its model comes, shipSwap.js)
      const lit = model.group.visible && model.pivot.visible ? power : 0;
      if (main) engines.set(main.handle, { throttle, boost, power: lit, reach: 1 });
      if (kind === 'destroyer' && main?.handle?.bank) applyImperialManeuver(main.handle.bank, { strafe, hover, yaw, pitch }, engineHealth, { lit: lit > 0 });
      // Keep the normal flame until the six sculpted layers are in memory.
      // The main bank still drives the engine glow, inertia and boost haze.
      const drive = main?.handle?.now?.throttle ?? throttle;
      const burn = main?.handle?.now?.boost ?? boost;
      // (the cruiser's own sculpted jets, as long as the air round them lets them be: exhaustSpec.js's plumeIn)
      const sculpted = plasma?.update(dt, drive, burn, lit, plumeIn('cruiser', engines.air ?? 0).length, glow);
      if (plasma && main) main.handle.flame = !sculpted;
      if (!lit) {
        plume.k = 0;
        plume.heat = 0;
        plume.mouths.length = 0;
        if (!cleared) clear();
        return;
      }
      cleared = false;
      // Sample after ship banking, map rotation and camera follow have all run for this frame.
      model.pivot.updateWorldMatrix(true, false);
      toParent.copy(parent.matrixWorld).invert();
      local.multiplyMatrices(toParent, model.pivot.matrixWorld);
      eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(toParent);
      // (the wake goes by where the flames have got to, not the throttle: it grows with them)
      placePlume(burn * lit);
      plume.heat = main?.list?.length ? drive * (0.7 + 0.3 * burn) * lit : 0;
      // (a ship whose engines are a bank lights its own hull, a light a nozzle, in its own shader: none from the pool)
      plume.banked = Boolean(main?.handle?.bank);
      placeMouths(plume.banked ? [] : main?.list, thrust(drive, burn) * lit);
      if (main?.handle.bank) for (const trail of main.wakes) trail?.clear(); // (a ship on the bank leaves no wake, its bank found once its model loaded)
      else updateWake(main, dt, t, (sculpted ? .08 : 1) * drive * (0.7 + 0.3 * burn) * lit, 1 + 1.3 * burn);
      // the ship's own motion, which its sparks are shed with (none across a jump)
      const shipLength = BUILT * stern.setFromMatrixColumn(local, 0).length();
      nozzle.setFromMatrixPosition(local);
      const jumped = seen && nozzle.distanceTo(was) > JUMPED * shipLength;
      if (jumped) sparks.clear();
      if (!seen || jumped) velocity.set(0, 0, 0);
      else if (dt > 0) velocity.copy(nozzle).sub(was).divideScalar(dt);
      was.copy(nozzle);
      seen = true;
      if (main && !sculpted && trails(exhaustOf(kind).metres) && !main.handle.bank) sparks.shed(main.sparks, dt, { local, throttle: drive, boost: burn, power: lit, lengths: main.handle.lengths, velocity, shipLength, rings: true });
      sparks.update(dt, t, camera);
    },
    clear,
    plume,
    // the flame as a light on its hull and what's near (spaceLight.js): between its hot core and its rim (exhaustSpec.js's lightOf)
    // the engines' health in a fight (struck.damage().engines, 1 whole … 0): a banked ship's nozzles dim by it,
    // stutter under a half and lose a bell under a quarter (lib/three/engineBank.js's dimsOf)
    damaged(health) {
      engineHealth = health;
      main?.handle.bank?.damaged(health);
    },
    get colour() {
      const rim = glow ?? main?.list[0].colour ?? '#8fd0ff';
      const [r, g, b] = lightOf(rim, plume.heat || 1, kind ? exhaustOf(kind).drive : 'ion').colour;
      return `#${lit.setRGB(r, g, b, THREE.SRGBColorSpace).getHexString()}`;
    },
    get meshes() {
      return (main?.wakes ?? []).filter(Boolean).map((trail) => trail.mesh);
    },
    sparks,
    dispose() {
      plasma?.dispose();
      plasma = null;
      remove(main);
      sparks.dispose();
      main = model = null;
    },
  };
}
