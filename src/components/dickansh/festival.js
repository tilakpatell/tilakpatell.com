// What a festival day adds to the gateway's courtyard (./gateway.js): a
// toran of mango leaves strung across the arch's doorway, a banana plant
// tied either side of it (no South Indian doorway is dressed without the
// two), the temple's brass flag mast with its bells, and a tiffin cart
// under a striped awning with a dosa on the tawa and filter coffee in steel
// tumblers. The toran is drawn here, a few cones in one painted mesh, and
// the cart's board is one of ./signs.js's; the banana plants, the mast and
// the cart are Meshy's models (public/models/dickansh/gate/, made by
// scripts/meshy-gate.mjs), stood by ./gateway.js where these say.
//
// build({ arch }) → { group, ready, dispose } (`arch`: the doorway's
//   { halfWidth, lintel }, metres)
// PLANTS [[x, z]], MAST { x, z }, CART { x, z, turn }: where they stand

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORDS, paintSign } from './signs';
import { tint } from './terrace';
import { rng } from './textures';

const ARCH_FRONT = 1.42; // the arch's face, where its garlands hang
export const PLANTS = [
  [-4.9, 1.0],
  [4.9, 1.0],
];
export const MAST = { x: -8.8, z: 10.5 };
export const CART = { x: 8.6, z: 11, turn: -0.6 };

export function build({ arch }) {
  const group = new THREE.Group();
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const r = rng(303);
  const matte = [];

  // the toran: a string, and mango leaves hung from it point down, green and a few gone yellow
  const TORAN = { y: arch.lintel - 0.04, half: arch.halfWidth - 0.1, leaves: 26 };
  matte.push(tint(new THREE.CylinderGeometry(0.012, 0.012, TORAN.half * 2, 5).rotateZ(Math.PI / 2).translate(0, TORAN.y, ARCH_FRONT), 0xc9b98a));
  for (let i = 0; i < TORAN.leaves; i++) {
    const x = -TORAN.half + ((i + 0.5) / TORAN.leaves) * TORAN.half * 2;
    const len = 0.34 + r() * 0.1;
    const leaf = new THREE.ConeGeometry(0.06, len, 5).rotateX(Math.PI).scale(1, 1, 0.18);
    matte.push(tint(leaf.rotateZ((r() - 0.5) * 0.25).translate(x, TORAN.y - len / 2, ARCH_FRONT), i % 6 === 2 ? 0xb9a52a : i % 2 ? 0x2f7a2a : 0x3f9232));
  }

  const painted = new THREE.Mesh(keep(mergeGeometries(matte)), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })));
  painted.castShadow = true;
  painted.receiveShadow = true;
  matte.forEach((g) => g.dispose());
  group.add(painted);

  // the cart's board, along the awning's front edge
  const boardMat = keep(new THREE.MeshStandardMaterial({ color: 0xc0202c, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
  const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.9, 0.44)), boardMat);
  const stall = new THREE.Group();
  stall.position.set(CART.x, 0, CART.z);
  stall.rotation.y = CART.turn;
  board.position.set(0, 2.02, 0.62);
  stall.add(board);
  group.add(stall);
  const ready = paintSign({
    w: 1024,
    h: 236,
    bg: '#c0202c',
    edge: '#ffe08a',
    lines: [
      { ...WORDS.tiffin, y: 96, size: 104, stroke: '#4a060c' },
      { en: 'HOT DOSA  ·  IDLI  ·  FILTER COFFEE', y: 186, size: 36, color: '#fff1c4', weight: 600 },
    ],
  })
    .then((tex) => {
      keep(tex);
      boardMat.color.set(0xffffff);
      boardMat.map = tex;
      boardMat.emissiveMap = tex;
      boardMat.emissiveIntensity = 0.35;
      boardMat.needsUpdate = true;
    })
    .catch(() => {});

  return {
    group,
    ready,
    dispose() {
      for (const d of disposables) d.dispose?.();
    },
  };
}
