// A landing uses the ship and wardrobe selected on the map. The untouched
// Falcon carries its own paint and lights; every fit or garage build takes
// the map's dressing path, including C-137's crew, toon ramp and outlines.
import { Box3, Group, Vector3 } from 'three';
import { FULL } from '../../lib/heroFile';
import { disposeTree } from '../../lib/three/renderer';
import { dressShip, shipMaps, takeShip } from '../universe/shared/dress';
import { STOCK_LOADOUT } from '../universe/shared/hangar';
import { heroFile, loadHeroModel } from '../universe/shared/hull';

// Flight effects are drawn by the arrival scene. Fitting the hull still
// runs the exact same materials, modules and seats as the universe map.
const noTrails = { mount() {}, mounted() {}, fit() {}, paint() {} };

export function stockFalcon(dress) {
  return dress?.kind === 'falcon' && !dress.build &&
    Object.entries(dress.loadout ?? {}).every(([key, value]) => value === STOCK_LOADOUT[key]) &&
    Object.values(dress.tiers ?? {}).every(tier => !(tier > 1));
}

function centered(root, turn) {
  const group = new Group();
  const holder = new Group();
  holder.rotation.y = turn;
  holder.add(root);
  holder.updateMatrixWorld(true);
  // A mounted ship keeps its stand-in hidden inside it. Measure the
  // geometry that is drawn so the extra hull cannot move the camera.
  const bounds = new Box3();
  const part = new Box3();
  holder.traverseVisible(node => {
    if (!node.isMesh) return;
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
    part.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
    bounds.union(part);
  });
  holder.position.copy(bounds.getCenter(new Vector3())).negate();
  group.add(holder);
  return group;
}

export async function openArrivalShip(dress) {
  if (!dress?.kind) return null;
  if (stockFalcon(dress)) {
    const model = await loadHeroModel(heroFile('falcon', FULL, dress.level));
    if (model) {
      const drive = model.getObjectByName('Drive')?.material;
      const strength = drive?.emissiveIntensity;
      const power = k => { if (drive) drive.emissiveIntensity = strength * k; };
      const group = centered(model, 0);
      return {
        group, stockFalcon: true, park(on) { power(on ? 0 : 1); }, seated() {}, setThrottle: power, update() {},
        dispose() {
          group.removeFromParent();
          // The asset cache owns geometry and maps. Only copy materials
          // belong to this appearance.
          const own = new Set();
          model.traverse(node => { if (node.material) for (const m of [].concat(node.material)) own.add(m); });
          for (const material of own) material.dispose();
        },
      };
    }
  }
  const textures = await shipMaps(dress.level).catch(() => ({}));
  const dressed = dressShip({
    kind: dress.kind, T: textures, build: dress.build, looks: dress.looks,
    loadout: { ...STOCK_LOADOUT, ...dress.loadout }, tiers: dress.tiers,
    exhaust: noTrails, take: takeShip, prepare() {},
  });
  const { model } = dressed;
  const mounted = await dressed.ready;
  const group = centered(model.group, Math.PI);
  return {
    group, stockFalcon: false,
    park: on => model.park(on),
    seated: on => mounted?.made?.seated?.(on),
    setThrottle: k => model.setThrottle(k),
    update: t => model.update(t),
    dispose() {
      group.removeFromParent();
      dressed.dispose();
      disposeTree(model.group, { keepShared: true });
    },
  };
}
