// The Terminal’s three breakers (the things-to-do lane’s showing of its use spots, places/homeDo.js),
// composed into home/terminalScene.js’s scene. A breaker box on a wall at each of terminal.js’s
// breaker spots (the Meshy box, scripts/meshy-home-do.mjs, with a lever built here since it is
// thrown; a box built in code until the model is in, or if it never comes), its lamp red till it is
// in, green once it is. What is thrown is the store’s (homeDo.at('terminal')), so it is as you left
// it on another visit. No light of its own: the lamps glow, unlit.
//
//   createBreakers({ tier, things, inRoom, keep, load, doing }) → { ready, update(dt), use(spot),
//     offers(spot), dispose() }
//   LEVER = { off, on, time }: the lever’s angles, radians (up, down), and the seconds a throw takes
//   breakerUrl(tier) → the box’s file, by the quality level’s cut

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { creased, grain } from '../../../../lib/three/grain';
import { ASIDE } from './terminal';

export const LEVER = Object.freeze({ off: -0.9, on: 0.9, time: 0.28 });
const CUTS = Object.freeze({ ultra: 'hq', high: 'hq', mid: '', low: 'lo' });
export const breakerUrl = (tier = 'high') => `/models/universe/home/do/breaker${CUTS[tier] ?? ''}.glb`;
const BOX = Object.freeze({ w: 0.5, h: 0.95, d: 0.12, y: 1.15 }); // the box built in code, and how high every box hangs (its foot)
const SIZE = 1.3; // every box drawn this much bigger than made, its lever and lamp clear of your lead’s head: it is read over a shoulder
const DOWN = new THREE.Color('#ff3b2f');
const UP = new THREE.Color('#5dffa0');

const tinted = (g, colour) => {
  const c = new THREE.Color(colour);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

export function createBreakers({ tier = 'high', things, inRoom, keep, load, doing }) {
  const spots = things.spots.filter((s) => s.kind === 'use' && s.use.startsWith('breaker-'));
  const lowTier = tier === 'low';
  const seg = lowTier ? 12 : 20;
  const steel = keep(grain(new THREE.MeshStandardMaterial({ color: '#2a2f38', metalness: 0.75, roughness: 0.42 }), 'metal', { tier }));
  const painted = keep(grain(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.4 }), 'metal', { tier }));

  // ── the breakers ──
  // the lever: a steel arm out of the slot and a red grip across its end, one mesh
  const arm = tinted(new THREE.CylinderGeometry(0.018, 0.018, 0.24, seg).rotateX(Math.PI / 2).translate(0, 0, 0.12), '#c9ced6');
  const grip = tinted(new THREE.CapsuleGeometry(0.03, 0.14, 6, seg).rotateZ(Math.PI / 2).translate(0, 0, 0.25), '#d8402c');
  const leverGeo = keep(mergeGeometries([arm, grip], false));
  arm.dispose();
  grip.dispose();
  const boxGeo = keep(creased(new THREE.BoxGeometry(BOX.w, BOX.h, BOX.d).translate(0, BOX.h / 2, BOX.d / 2)));
  const lampGeo = keep(new THREE.SphereGeometry(0.026, 16, 12));
  const lampMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, Math.max(1, spots.length));
  lamps.name = 'terminal-breaker-lamps';
  lamps.frustumCulled = false;
  inRoom('hall', lamps);
  const m4 = new THREE.Matrix4();
  const colour = new THREE.Color();
  // the lever in the slot at the box’s middle, the lamp on the lens near its top
  const place = (b, i, h, d) => {
    b.lever.position.set(0, h * 0.5, d - 0.035);
    const out = (d - 0.004) * SIZE;
    lamps.setMatrixAt(i, m4.makeScale(SIZE, SIZE, SIZE).setPosition(b.at[0] + b.out[0] * out, BOX.y + h * 0.745 * SIZE, b.at[1] + b.out[1] * out));
    lamps.instanceMatrix.needsUpdate = true;
  };
  const breakers = spots.map((s, i) => {
    const nx = s.x - s.px;
    const nz = s.z - s.pz;
    // (the box is a step along the wall from where you face: terminal.js’s ASIDE)
    const bx = s.px - (Math.abs(nx) > Math.abs(nz) ? 0 : ASIDE);
    const bz = s.pz - (Math.abs(nx) > Math.abs(nz) ? ASIDE : 0);
    const group = new THREE.Group();
    group.name = `terminal-${s.use}`;
    group.position.set(bx, BOX.y, bz);
    group.rotation.y = Math.atan2(nx, nz);
    group.scale.setScalar(SIZE);
    const body = new THREE.Mesh(boxGeo, steel);
    const lever = new THREE.Mesh(leverGeo, painted);
    group.add(body, lever);
    inRoom('hall', group);
    const l = Math.hypot(nx, nz) || 1;
    const b = { spot: s, at: [bx, bz], group, body, lever, out: [nx / l, nz / l], k: doing?.seen('use', s.use) ? 1 : 0, glow: 0 };
    b.glow = b.k;
    lever.rotation.x = LEVER.off + (LEVER.on - LEVER.off) * b.k;
    place(b, i, BOX.h, BOX.d);
    return b;
  });
  let gone = false;
  // (the Meshy box in place of the one built here, once it is in: stood on its foot, its back to the wall)
  const ready = spots.length
    ? Promise.resolve(load(breakerUrl(tier)))
        .then((gltf) => {
          if (gone || !gltf?.scene) return;
          const size = new THREE.Box3().setFromObject(gltf.scene);
          breakers.forEach((b, i) => {
            const model = gltf.scene.clone(true);
            model.position.set(-(size.min.x + size.max.x) / 2, -size.min.y, -size.min.z);
            b.group.remove(b.body);
            b.group.add(model);
            b.body = model;
            place(b, i, size.max.y - size.min.y, size.max.z - size.min.z);
          });
        })
        .catch(() => undefined)
    : Promise.resolve();

  const paint = () => {
    breakers.forEach((b, i) => {
      colour.copy(DOWN).lerp(UP, b.glow).multiplyScalar(1.4 + 0.5 * b.glow);
      lamps.setColorAt(i, colour);
    });
    if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
  };
  paint();

  return {
    ready,
    update(dt) {
      let dirty = false;
      breakers.forEach((b) => {
        const want = doing?.seen('use', b.spot.use) ? 1 : 0;
        if (b.k !== want) {
          // (thrown: down fast, with a little past it and back)
          b.k = Math.abs(want - b.k) < 0.002 ? want : b.k + Math.sign(want - b.k) * Math.min(Math.abs(want - b.k), dt / LEVER.time);
          const over = Math.sin(b.k * Math.PI) * 0.12;
          b.lever.rotation.x = LEVER.off + (LEVER.on - LEVER.off) * (b.k * b.k * (3 - 2 * b.k)) + over * want;
        }
        const glow = b.k >= 1 ? 1 : 0;
        if (b.glow !== glow) (b.glow = glow), (dirty = true);
      });
      if (dirty) paint();
    },
    // (a breaker in stays in: the prompt no longer offers it)
    offers: (spot) => !(spot.use.startsWith('breaker-') && doing?.seen('use', spot.use)),
    use(spot) {
      if (!spot.use.startsWith('breaker-')) return undefined;
      if (doing?.seen('use', spot.use)) return false;
      const left = breakers.filter((b) => b.spot.use !== spot.use && !doing?.seen('use', b.spot.use)).length;
      return left ? { say: `${spot.sign} is in · ${left === 1 ? 'One' : 'Two'} to go` } : undefined;
    },
    dispose() {
      gone = true;
      lamps.dispose();
    },
  };
}
