// The errands' couriers in the street (./errands.js's COURIERS): each
// loaded once the street's other models are, stood at its stop on the main
// road's pavement, scaled to its height and turned to face the road; Pim
// rocks on its wheel and Unit Forty hums on its treads (they're not
// figures a rig takes), Odalie plays her idle clip. Nothing stands there
// till a model's loaded, and a model that won't load leaves its spot and its
// solid as they are.
//
//   buildCouriers({ gradientMap, aniso, tier, track }) → { group, load(), update(t, dt), dispose() }

import * as THREE from 'three';
import { gltfLoader } from '../../../../lib/three/gltf';
import { toonify } from '../../portal/toon';
import { COURIERS } from './errands';

const cut = (url, tier) => (tier === 'low' && url.startsWith('/models/gen3d/') ? url.replace(/\.glb$/, '.lo.glb') : url);

// a model stood on the ground at its stop: scaled to `height`, its feet at
// nought, its middle over the stop, facing `face`
function stand(model, c) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const k = size.y > 0 ? c.height / size.y : 1;
  const holder = new THREE.Group();
  model.scale.setScalar(k);
  model.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  holder.add(model);
  holder.position.set(c.stop.x, 0, c.stop.z);
  holder.rotation.y = c.face;
  holder.name = c.id;
  return holder;
}

export function buildCouriers({ gradientMap, aniso, tier = 'high', track } = {}) {
  const group = new THREE.Group();
  group.name = 'couriers';
  const stood = []; // { c, holder, mixer }
  let loaded = false;
  return {
    group,
    load() {
      if (loaded) return;
      loaded = true;
      const loader = gltfLoader();
      for (const c of COURIERS) {
        const load = Promise.all([loader.loadAsync(cut(c.model, tier)), c.clip ? loader.loadAsync(c.clip).catch(() => null) : null])
          .then(([g, clip]) => {
            const model = toonify(g.scene, { gradientMap, aniso, dispose: true });
            const holder = stand(model, c);
            let mixer = null;
            const idle = clip?.animations?.[0];
            if (idle) {
              mixer = new THREE.AnimationMixer(model);
              mixer.clipAction(idle).play();
            }
            group.add(holder);
            stood.push({ c, holder, mixer, base: holder.position.y });
          })
          .catch(() => {});
        track?.(load);
      }
    },
    update(t, dt) {
      for (const s of stood) {
        if (s.mixer) s.mixer.update(Math.min(dt, 0.1));
        // (the wheel rocks to and fro on its one wheel; the crate hums on its treads)
        else if (s.c.id === 'courier-wheel') s.holder.rotation.z = Math.sin(t * 2.2) * 0.06;
        else s.holder.position.y = s.base + Math.abs(Math.sin(t * 9)) * 0.012;
      }
    },
    dispose() {
      for (const s of stood) s.mixer?.stopAllAction();
      stood.length = 0;
    },
  };
}
