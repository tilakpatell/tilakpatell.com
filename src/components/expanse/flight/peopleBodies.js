// The living cast's peoples drawn in the planet flight (./peopleRules.js
// says which body, how big and which clip): past a body's `near` its far cut
// is one more instanced draw beside the rest of the life, with its colours in
// its vertices; within it, the whole model with its maps, its rig and its
// clips, one copy an actor, so each keeps its own clip and phase. As the
// Imperial patrols are drawn (./lifeScene.js's patrol), and in the same draw.
//
//   peopleDraw(plan, root, draw) → { begin(), show(matrix, who), count(), dispose() } | null
//     draw: lifeScene's pool ({ geometry, mesh }), its geometry swapped for the far cut once it's here
//     who: { id, dt } (an actor's id and the frame's seconds): show() returns false until the model's here

import * as THREE from 'three';
import { cloneScene, loadGLTF } from '../../../lib/three/gltfCache';
import { modelGeometry as unpackMesh } from './wonderModels';
import { PEOPLE_BODY, clipFor, fitOf } from './peopleRules';

// (whole models kept at once: as many as stand near you in a busy place)
const KEEP = 24;

const box = new THREE.Box3();
const size = new THREE.Vector3();
const mid = new THREE.Vector3();
const was = new THREE.Vector3();
const now = new THREE.Vector3();

// a model stood at its true size: on its feet at y = 0 (a figure), or centred (one that floats)
function stand(object, plan) {
  box.setFromObject(object, true);
  box.getSize(size);
  box.getCenter(mid);
  const s = fitOf(plan, size.toArray());
  const holder = new THREE.Group();
  object.position.set(-mid.x, PEOPLE_BODY[plan].height ? -box.min.y : -mid.y, -mid.z);
  holder.scale.setScalar(s);
  holder.add(object);
  return holder;
}

export function peopleDraw(plan, root, draw) {
  const body = PEOPLE_BODY[plan];
  if (!body || typeof window === 'undefined') return null;
  let dead = false;
  // the far cut: the pool's geometry, once it's here (the empty one draws nothing till then)
  loadGLTF(body.far)
    .then((file) => {
      const got = file && unpackMesh(file.scene);
      if (dead || !got?.geometry.attributes.color) return;
      const g = got.geometry;
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
      g.computeBoundingBox();
      g.boundingBox.getSize(size);
      g.boundingBox.getCenter(mid);
      const s = fitOf(plan, size.toArray());
      g.translate(-mid.x, body.height ? -g.boundingBox.min.y : -mid.y, -mid.z).scale(s, s, s);
      draw.geometry.dispose();
      draw.geometry = draw.mesh.geometry = g;
    })
    .catch(() => {});

  // the whole model and its clips, asked for the first time one comes near
  let template = null;
  let requested = false;
  const clips = {};
  const copies = new Map(); // actor id → { group, mixer, action, clip, last }
  const seen = new Set();
  const ask = () => {
    requested = true;
    loadGLTF(body.url)
      .then((file) => {
        if (!file || dead) return;
        template = file;
      })
      .catch(() => {});
    for (const [name, url] of Object.entries(body.clips ?? {}))
      if (url)
        loadGLTF(url)
          .then((file) => {
            if (!dead && file?.animations?.[0]) clips[name] = file.animations[0];
          })
          .catch(() => {});
  };
  const copyOf = (id) => {
    let c = copies.get(id);
    if (c) return c;
    const object = stand(cloneScene(template), plan);
    // (the armour a heavy wears is hidden till the variation module shows it)
    object.traverse((o) => o.userData?.kit && o.userData.hidden && (o.visible = false));
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.add(object);
    root.add(group);
    c = { group, mixer: body.clips ? new THREE.AnimationMixer(object) : null, action: null, clip: null, last: null, phase: (id.length * 0.37) % 1 };
    copies.set(id, c);
    return c;
  };
  return {
    begin() {
      seen.clear();
    },
    show(matrix, who = {}) {
      if (!requested) ask();
      if (!template || who.id === undefined) return false;
      const c = copyOf(String(who.id));
      seen.add(String(who.id));
      // its pace from where it was last frame
      now.setFromMatrixPosition(matrix);
      const dt = who.dt ?? 0;
      const speed = c.last && dt > 0 ? was.copy(c.last).sub(now).length() / dt : 0;
      c.last = (c.last ?? new THREE.Vector3()).copy(now);
      const want = clipFor(plan, speed);
      if (c.mixer && want && clips[want] && c.clip !== want) {
        const next = c.mixer.clipAction(clips[want]);
        next.reset().play();
        if (c.action) next.crossFadeFrom(c.action, 0.25, false);
        else next.time = c.phase * clips[want].duration;
        c.action = next;
        c.clip = want;
      }
      c.mixer?.update(dt);
      c.group.matrix.copy(matrix);
      c.group.matrixWorldNeedsUpdate = true;
      c.group.visible = true;
      return true;
    },
    // (those not shown this frame are hidden, and let go of once they're out of the band for good)
    end() {
      for (const [id, c] of copies) {
        if (seen.has(id)) continue;
        c.group.visible = false;
        c.last = null;
        // (past KEEP copies, one not shown this frame is let go of: its clone and its mixer)
        if (copies.size > KEEP) {
          c.mixer?.stopAllAction();
          c.group.removeFromParent();
          copies.delete(id);
        }
      }
    },
    count: () => seen.size,
    dispose() {
      dead = true;
      for (const c of copies.values()) {
        c.mixer?.stopAllAction();
        c.group.removeFromParent();
      }
      copies.clear();
    },
  };
}
