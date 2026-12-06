// The flyable ships share their engine mouths between the attached jets and wake.
// Nozzles are authored in the hull pivot. Wake history lives in the space the ship flies through.
import * as THREE from 'three';
import { HERO_ENGINES, MOUNTED_ENGINES, capPlume } from './engines';
import { BUILT, LENGTH } from './shipModels';
import { engineList } from './ships/looks';
import { createTrail } from './trail';

const WAKE = {
  cruiser: { core: '#e6ffd2', life: 0.42, wobble: 1.3, sparks: 40 },
  falcon: { core: '#eef8ff', life: 0.45 },
  xwing: { core: '#fff0dc', life: 0.38 },
  rv: { core: '#fff0d8', life: 0.4 },
};
// the wake is a fine line of spent light behind the flame, half a nozzle wide: as wide as the jet it smeared it
const WAKE_WIDTH = 0.5;
const BOOSTER = { core: '#fff6e2', life: 0.32 };
const AFT = [0, 0, 1];
// The cruiser's cans: a flame as wide as a can's mouth, from just inside it,
// on the can's own axis. Its glow is not on that axis: it sits a can's radius
// behind the back rim and a third of a radius inboard and up (in the pivot,
// measured on the mounted model: the rim's middle ±0.1219, 0.0094, 0.1459,
// 0.0256 round; the glow ±0.1143, 0.0174, 0.1708). A flame from the glow
// shows a gap and burns off-centre in its can.
const CAN_R = 0.022;
const CAN_IN = new THREE.Vector3(0.0076, -0.008, -0.029); // (outboard: x mirrored by the can's side)

export function createShipExhaust({ parent, engines }) {
  let model = null;
  let kind = null;
  let main = null;
  let boosters = null;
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
      const trail = createTrail(capPlume({ ...look, length: LENGTH, width: WAKE_WIDTH * e.r * (e.heightRatio ?? 1) * LENGTH / BUILT }));
      trail.setColors(e.colour, look.core);
      parent.add(trail.mesh);
      return trail;
    });
    return { handle, list, look, wakes };
  }

  function tint() {
    if (!main) return;
    const list = engineList(main.list, tier, glow);
    engines.set(main.handle, { list });
    main.wakes.forEach((trail, i) => trail?.setColors(list[i].colour, main.look.core));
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
    cleared = true;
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
      remove(main);
      remove(boosters);
      main = boosters = null;
      kind = nextKind;
      model = nextModel;
      throttle = boost = 0;
      power = 1;
      cleared = true;
      if (model) setNozzles(model.nozzles ?? HERO_ENGINES[kind] ?? []);
    },
    mounted(cans) {
      if (!model) return;
      const list = cans?.length
        ? cans.map((can) => {
            const at = model.pivot.worldToLocal(can.getWorldPosition(new THREE.Vector3()));
            return { at: at.add(nozzle.set(Math.sign(at.x) * CAN_IN.x, CAN_IN.y, CAN_IN.z)).toArray(), r: CAN_R, colour: '#7dff9a' };
          })
        : MOUNTED_ENGINES[kind];
      if (list) setNozzles(list);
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
      const lit = model.group.visible ? power : 0;
      if (main) engines.set(main.handle, { throttle, boost, power: lit, reach: model.modules?.flame ?? 1 });
      if (boosters) engines.set(boosters.handle, { throttle: 1, boost, power: (main?.handle?.now?.boost ?? boost) * lit });
      if (!lit) {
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
      const drive = main?.handle?.now?.throttle ?? throttle;
      const burn = main?.handle?.now?.boost ?? boost;
      updateWake(main, dt, t, drive * (0.7 + 0.3 * burn) * lit, 1 + 1.3 * burn * (model.modules?.flame ?? 1));
      updateWake(boosters, dt, t, burn * lit, 1 + burn);
    },
    clear,
    get colour() {
      return glow ?? main?.list[0].colour ?? '#8fd0ff';
    },
    get meshes() {
      return [...(main?.wakes ?? []), ...(boosters?.wakes ?? [])].filter(Boolean).map((trail) => trail.mesh);
    },
    dispose() {
      remove(main);
      remove(boosters);
      main = boosters = model = null;
    },
  };
}
