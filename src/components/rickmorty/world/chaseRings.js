// The chase's rings over the street (./games/chase.js's course): glow
// markers, as the doors' rings are (./fx.js), not props a model would stand
// for. Built by ./street.js: in its noInk at build (the scene keeps that
// list from the first time the street's shown) and see-through, so the
// ground's light bake passes them by. Shown only while the cruiser flies:
// the ring to fly through next bright and pulsing, the rest faint, the ones
// flown hidden. With them, while a run's on, the ghost: the best run's
// cruiser (its path kept by ./arcadeBests.js as tp-c137-ghost) flown again
// at the run's own clock, a see-through glow of a saucer, a marker as the
// rings are; gone past the end of its path, and read afresh at each start.
//
//   createChaseRings(rings, { ghost }) → { group, rings, ghost, noInk, update(t, chase, flying), dispose() }
//     ghost: () → { t, path } | null, the kept run (the browser's own save by default)

import * as THREE from 'three';
import { hot } from '../stage';
import { local } from '../../../lib/hooks';
import { arcadeBests } from './arcadeBests';
import { COURSE, TUNING, ghostAt } from './games/chase';

const LOOK = { next: 0.75, pulse: 0.2, rate: 6, rest: 0.25, tube: 0.22 };

const keptGhost = () => arcadeBests(local).ghost();

// the ghost's saucer: a flat disc and a dome, one see-through glow
function ghostSaucer() {
  const mat = new THREE.MeshBasicMaterial({ color: hot(0xbff8ff, 1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.32 });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 8), mat);
  disc.scale.set(2.3, 0.42, 2.3);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  dome.position.y = 0.2;
  const g = new THREE.Group();
  g.name = 'chase-ghost';
  g.add(disc, dome);
  g.visible = false;
  return { group: g, parts: [disc, dome], mat };
}

export function createChaseRings(rings = COURSE, { ghost: readGhost = keptGhost } = {}) {
  const group = new THREE.Group();
  group.name = 'chase-rings';
  group.visible = false;
  const geo = new THREE.TorusGeometry(TUNING.r, LOOK.tube, 8, 48);
  const meshes = rings.map((r) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hot(0x9dff5a, 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: LOOK.rest }));
    m.position.set(r.x, r.y, r.z);
    m.rotation.y = r.yaw; // (its hole along the way through)
    group.add(m);
    return m;
  });
  const ghost = ghostSaucer();
  group.add(ghost.group);
  let kept = null; // the run flown again, read at each start
  let was = 'idle';
  return {
    group,
    rings: meshes,
    ghost: ghost.group,
    noInk: [...meshes, ...ghost.parts],
    update(t, chase, flying) {
      group.visible = Boolean(flying && chase);
      const phase = group.visible ? chase.phase : 'idle';
      if (phase === 'run' && was !== 'run') kept = readGhost();
      was = phase;
      const at = phase === 'run' && kept ? ghostAt(kept.path, chase.t) : null;
      ghost.group.visible = Boolean(at);
      if (at) {
        ghost.group.position.set(at.x, at.y, at.z);
        ghost.group.rotation.y = at.yaw;
      }
      if (!group.visible) return;
      const next = chase.phase === 'run' ? chase.next : 0;
      for (let i = 0; i < meshes.length; i++) {
        const m = meshes[i];
        m.visible = i >= next;
        m.material.opacity = i === next ? LOOK.next + LOOK.pulse * Math.sin(t * LOOK.rate) : LOOK.rest;
      }
    },
    dispose() {
      geo.dispose();
      for (const m of meshes) m.material.dispose();
      for (const m of ghost.parts) m.geometry.dispose();
      ghost.mat.dispose();
    },
  };
}
