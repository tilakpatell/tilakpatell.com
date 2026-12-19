// Renders your parked/patrolling Star Destroyer flagship in Universe space
// after you launch a fighter or character ship out of its ventral hangar bay.
// Reuses the shared Imperial Star Destroyer model from glbFleet.js (zero extra
// downloads, zero new shaders).

import * as THREE from 'three';
import { DESTROYER_LENGTH } from './bayLaunch';

export function createFlagshipAnchor(parent, { fleet } = {}) {
  const anchor = new THREE.Group();
  anchor.name = 'flagship-destroyer-anchor';
  anchor.visible = false;
  parent?.add(anchor);

  let model = null;
  let active = false;

  const ensureModel = () => {
    if (!fleet) return null;
    if (model && !model.model && fleet.loaded?.('destroyer')) {
      model.group.removeFromParent();
      model.dispose?.();
      model = null;
    }
    if (!model) {
      fleet.want?.(['destroyer']);
      model = fleet.make('destroyer');
      const fit = model.fit ?? 1 / Math.max(model.size?.x ?? 1, model.size?.y ?? 1, model.size?.z ?? 1);
      // Fleet models face +z; rotate half round so anchor’s (pitch, heading, −bank) matches hero ship pose.
      model.group.rotation.set(0, Math.PI, 0);
      model.group.scale.setScalar(DESTROYER_LENGTH * fit);
      anchor.add(model.group);
    }
    return model;
  };

  return {
    get active() {
      return active;
    },
    place(flagship) {
      if (!flagship) {
        this.clear();
        return;
      }
      active = true;
      anchor.visible = true;
      const m = ensureModel();
      anchor.position.set(flagship.x, flagship.y ?? 0, flagship.z);
      anchor.rotation.set(flagship.pitch || 0, flagship.heading || 0, -(flagship.bank || 0), 'YXZ');
      m?.update?.(0);
    },
    update(flagship, t = 0) {
      if (!flagship || !active) return;
      const m = ensureModel();
      anchor.visible = true;
      anchor.position.set(flagship.x, flagship.y ?? 0, flagship.z);
      anchor.rotation.set(flagship.pitch || 0, flagship.heading || 0, -(flagship.bank || 0), 'YXZ');
      m?.update?.(t);
    },
    clear() {
      active = false;
      anchor.visible = false;
    },
    dispose() {
      this.clear();
      if (model) {
        model.group.removeFromParent();
        model.dispose?.();
        model = null;
      }
      anchor.removeFromParent();
    },
  };
}
