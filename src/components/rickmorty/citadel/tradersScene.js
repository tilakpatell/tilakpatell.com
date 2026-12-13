// The traders as they stand (./traders.js's TRADERS, the couriers' own
// models: ../world/town/couriersScene.js loads them the same way in C-137),
// on one level: each loaded once that level's people are, stood at its spot
// scaled to its height and turned as it says; Pim rocks on its wheel, Unit
// Forty hums on its treads, Odalie plays her idle clip. Nothing stands till
// a model's loaded; one that won't load is left out.
//
//   buildTraders({ where, tier }) → { group, load(), update(t, dt), dispose() }

import * as THREE from 'three';
import { gltfLoader } from '../../../lib/three/gltf';
import { toonify } from '../portal/toon';
import { TRADERS } from './traders';

const cut = (url, tier) => (tier === 'low' && url.startsWith('/models/gen3d/') ? url.replace(/\.glb$/, '.lo.glb') : url);

function stand(model, t) {
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const k = size.y > 0 ? t.height / size.y : 1;
  const holder = new THREE.Group();
  model.scale.setScalar(k);
  model.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  holder.add(model);
  holder.position.set(t.x, 0, t.z);
  holder.rotation.y = t.face;
  holder.name = t.id;
  return holder;
}

export function buildTraders({ where, tier = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = `traders-${where}`;
  const stood = [];
  const residents = [];
  let loaded = false;
  return {
    group,
    residents,
    load() {
      if (loaded) return;
      loaded = true;
      const loader = gltfLoader();
      for (const t of TRADERS.filter((x) => x.where === where)) {
        Promise.all([loader.loadAsync(cut(t.model, tier)), t.clip ? loader.loadAsync(t.clip).catch(() => null) : null])
          .then(([g, clip]) => {
            const model = toonify(g.scene, { dispose: true });
            const holder = stand(model, t);
            let mixer = null;
            const idle = clip?.animations?.[0];
            if (idle) {
              mixer = new THREE.AnimationMixer(model);
              mixer.clipAction(idle).play();
            }
            group.add(holder);
            residents.push({ id: t.id, name: t.name, position: holder.position, available: () => holder.visible, trader: true, line: 'I have a parcel going out.' });
            stood.push({ t, holder, mixer, base: holder.position.y });
          })
          .catch(() => {});
      }
    },
    update(time, dt) {
      for (const s of stood) {
        if (s.mixer) s.mixer.update(Math.min(dt, 0.1));
        else if (s.t.id === 'courier-wheel') s.holder.rotation.z = Math.sin(time * 2.2) * 0.06;
        else s.holder.position.y = s.base + Math.abs(Math.sin(time * 9)) * 0.012;
      }
    },
    dispose() {
      for (const s of stood) s.mixer?.stopAllAction();
      stood.length = 0;
      group.removeFromParent();
    },
  };
}
