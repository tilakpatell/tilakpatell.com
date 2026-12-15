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
import { BUILT, LENGTH } from './shipModels';
import { sizeOf } from './scale';
import { engineList } from './ships/looks';
import { createTrail } from './trail';
import { createExhaustSparks } from './exhaustSparks';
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
const BOOSTER = { core: '#fff6e2', life: 0.32 };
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
  let boosters = null;
  let plasma = null;
  let glow = null;
  let tier = 1;
  let throttle = 0;
  let boost = 0;
  let power = 1;
  let cleared = true;
  const local = new THREE.Matrix4();
  const toParent = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  const toEye = new THREE.Vector3();
  const nozzle = new THREE.Vector3();
  const stern = new THREE.Vector3();
  const plume = { from: new THREE.Vector3(), to: new THREE.Vector3(), radius: 0, k: 0, heat: 0 };
  // (half as many sparks on a weak device)
  const sparks = createExhaustSparks({ parent, density: small ? 0.5 : 1 });
  const was = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  let seen = false;

  function remove(bank) {
    if (!bank) return;
    engines.remove(bank.handle);
    for (const trail of bank.wakes) {
      trail?.mesh.removeFromParent();
      trail?.dispose();
    }
  }

  function bankFor(list, look) {
    if (!model || !list.length) return null;
    const handle = engines.add(kind, model.pivot, { list, aft: AFT, size: { z: BUILT } });
    // (a nozzle that's one section of a band, `wake: false`, leaves none: the band's few that do stand for it)
    const wakes = list.map((e) => {
      if (e.wake === false) return null;
      // (as long and as wide as the ship it trails: its kind's size, scale.js, the model's own for a garage build)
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

  function setNozzles(list) {
    remove(main);
    main = bankFor(list, WAKE[kind] ?? WAKE.falcon);
    tint();
  }

  function clear() {
    for (const bank of [main, boosters]) {
      if (bank) for (const trail of bank.wakes) trail?.clear();
    }
    sparks.clear();
    seen = false;
    cleared = true;
  }

  // (the main bank's flame, for the haze: its nozzles' middle, aft by the burn's reach of the cap's share of the ship)
  function placePlume(k) {
    const list = main?.list;
    plume.k = list?.length ? k : 0;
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
    plume.to.copy(plume.from).addScaledVector(stern, FLAME_CAP * BUILT * scale * burnReach(k) * (model.modules?.flame ?? 1));
  }

  function updateWake(bank, dt, t, amount, stretch) {
    if (!bank) return;
    for (let i = 0; i < bank.wakes.length; i++) {
      const trail = bank.wakes[i];
      if (!trail) continue;
      // Fitted boosters can move when their mounts settle against the loaded hull.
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
      remove(boosters);
      main = boosters = null;
      kind = nextKind;
      model = nextModel;
      throttle = boost = 0;
      power = 1;
      sparks.clear();
      seen = false;
      cleared = true;
      if (model) setNozzles(model.nozzles ?? HERO_ENGINES[kind] ?? []);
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
      if (list) setNozzles(list);
      plasma?.dispose();
      plasma = kind === 'cruiser' && cans?.length === 2
        ? cruiserPlasma(model.pivot, list.map((e) => e.at), BUILT / CRUISER_CAN.width, 1)
        : null;
    },
    fit(modules) {
      remove(boosters);
      boosters = null;
      // (each exhaust its own colour, fire and mouth: a booster's and a racing pipe's burn apart)
      if (modules?.nozzles?.length) {
        boosters = bankFor(
          modules.nozzles.map((at, i) => ({ at, r: modules.nozzleRadii?.[i] ?? 0.012, colour: modules.nozzleColors?.[i] ?? modules.boosterColor ?? '#ffb15c', style: modules.nozzleStyles?.[i] ?? modules.boosterStyle ?? 'rocket' })),
          BOOSTER,
        );
        if (boosters) engines.set(boosters.handle, { power: 0 });
      }
    },
    paint(paintGlow, engineTier = 1) {
      glow = paintGlow ?? null;
      tier = engineTier;
      tint();
    },
    set(drive, afterburner, enginePower = 1) {
      throttle = THREE.MathUtils.clamp(drive, 0, 1);
      boost = THREE.MathUtils.clamp(afterburner, 0, 1);
      power = THREE.MathUtils.clamp(enginePower, 0, 1);
    },
    update(dt, t, camera) {
      if (!model) return;
      // (nothing lit on a ship that isn't seen: hidden, or its stand-in veiled while its model comes, shipSwap.js)
      const lit = model.group.visible && model.pivot.visible ? power : 0;
      if (main) engines.set(main.handle, { throttle, boost, power: lit, reach: model.modules?.flame ?? 1 });
      if (boosters) engines.set(boosters.handle, { throttle: 1, boost, power: (main?.handle?.now?.boost ?? boost) * lit });
      // Keep the normal flame until the six sculpted layers are in memory.
      // The main bank still drives the engine glow, inertia and boost haze.
      const drive = main?.handle?.now?.throttle ?? throttle;
      const burn = main?.handle?.now?.boost ?? boost;
      const sculpted = plasma?.update(dt, drive, burn, lit, model.modules?.flame ?? 1, glow);
      if (plasma && main) main.handle.flame = !sculpted;
      if (!lit) {
        plume.k = 0;
        plume.heat = 0;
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
      updateWake(main, dt, t, (sculpted ? .08 : 1) * drive * (0.7 + 0.3 * burn) * lit, 1 + 1.3 * burn * (model.modules?.flame ?? 1));
      updateWake(boosters, dt, t, burn * lit, 1 + burn);
      // the ship's own motion, which its sparks are shed with (none across a jump)
      const shipLength = BUILT * stern.setFromMatrixColumn(local, 0).length();
      nozzle.setFromMatrixPosition(local);
      const jumped = seen && nozzle.distanceTo(was) > JUMPED * shipLength;
      if (jumped) sparks.clear();
      if (!seen || jumped) velocity.set(0, 0, 0);
      else if (dt > 0) velocity.copy(nozzle).sub(was).divideScalar(dt);
      was.copy(nozzle);
      seen = true;
      if (main && !sculpted) sparks.shed(main.sparks, dt, { local, throttle: drive, boost: burn, power: lit, lengths: main.handle.lengths, velocity, shipLength, rings: true });
      if (boosters) sparks.shed(boosters.sparks, dt, { local, throttle: 1, boost: burn, power: burn * lit, lengths: boosters.handle.lengths, velocity, shipLength, rings: false });
      sparks.update(dt, t, camera);
    },
    clear,
    plume,
    get colour() {
      return glow ?? main?.list[0].colour ?? '#8fd0ff';
    },
    get meshes() {
      return [...(main?.wakes ?? []), ...(boosters?.wakes ?? [])].filter(Boolean).map((trail) => trail.mesh);
    },
    sparks,
    dispose() {
      plasma?.dispose();
      plasma = null;
      remove(main);
      remove(boosters);
      sparks.dispose();
      main = boosters = model = null;
    },
  };
}
