// The fan cutouts that go up outside a cinema on release day, all four of
// them Pushpa: each picture in a painted plywood frame (red, a gold bead
// round it, a crest on top), lashed to a bamboo scaffold behind, a garland
// along its top and down its sides, and two floodlights on the ground
// throwing light up its face (the picture is brighter at its foot and
// fades up, as a flood lights it). The scaffolds and frames of all four are
// two draws, the pictures one each.
//
// cutouts({ keep, flowers }) → { group }

import * as THREE from 'three';
import { CORE } from '../../lib/three/core';
import { sharpen } from '../../lib/three/textures';
import { bamboo, bench, box, cyl, rbox } from './craft';

const SPOTS = [
  { x: -14, z: -3.5, ry: 0.5, h: 12, src: '/dickansh/posters/pushpa-01.webp' },
  { x: 14, z: -3.5, ry: -0.5, h: 12, src: '/dickansh/posters/pushpa-04.webp' },
  { x: -22, z: -12, ry: 0.6, h: 14, src: '/dickansh/posters/pushpa-06.webp' },
  { x: 22, z: -12, ry: -0.6, h: 14, src: '/dickansh/posters/pushpa-03.webp' },
];
const FOOT = 1.2; // the picture's foot above the ground

// (a flood from below: the picture brighter low down, as the floodlights light it)
function floodlit(material) {
  material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.6 + 2.2 * pow(1.0 - vMapUv.y, 2.2);');
  };
  material.customProgramCacheKey = () => 'dk-floodlit';
  return material;
}

export function cutouts({ keep, flowers }) {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const b = bench({ wood: CORE.wood?.metres ?? 2 });
  const m4 = new THREE.Matrix4();
  for (const c of SPOTS) {
    const w = c.h * (2 / 3);
    const mark = b.marks();
    // the scaffold: uprights, cross pieces, two raking braces (behind the
    // picture and seen from across the courtyard: a node every metre and a
    // half or two is enough to say bamboo, where one every 0.7 m cost 40,000
    // triangles for the four)
    for (const px of [-w / 2 + 0.4, 0, w / 2 - 0.4]) for (const pz of [-0.35, -1.6]) b.add('wood', 0xc4a064, bamboo([px, 0, pz], [px, c.h + FOOT + 0.3, pz], 0.075, 1.6));
    for (let y = 1.0; y < c.h + FOOT; y += 2.1) for (const pz of [-0.35, -1.6]) b.add('wood', 0xb8955a, bamboo([-w / 2, y, pz], [w / 2, y, pz], 0.06, 2.2));
    for (const s of [-1, 1]) b.add('wood', 0xb8955a, bamboo([s * (w / 2 - 0.4), 0, -3.4], [s * (w / 2 - 0.4), c.h * 0.7, -1.6], 0.065, 1.8));
    // the frame: a board behind, red rails with a gold bead, a crest on top
    b.add('paint', 0x2a1a10, box(w + 0.5, c.h + 0.5, 0.08, 0, FOOT + c.h / 2, -0.1));
    for (const [fw, fh, fx, fy] of [
      [w + 0.7, 0.35, 0, FOOT + c.h + 0.1],
      [w + 0.7, 0.35, 0, FOOT - 0.1],
      [0.35, c.h + 0.5, -w / 2 - 0.1, FOOT + c.h / 2],
      [0.35, c.h + 0.5, w / 2 + 0.1, FOOT + c.h / 2],
    ]) {
      b.add('paint', 0xb3122e, rbox(fw, fh, 0.16, fx, fy, 0, 0.04));
      b.add('paint', 0xe8b44c, rbox(fw > fh ? fw - 0.1 : 0.08, fw > fh ? 0.08 : fh - 0.1, 0.05, fx, fy, 0.09, 0.02));
    }
    b.add('paint', 0xb3122e, new THREE.CircleGeometry(1.1, 24, 0, Math.PI).scale(1.3, 1, 1).translate(0, FOOT + c.h + 0.25, 0.02));
    b.add('paint', 0xe8b44c, new THREE.TorusGeometry(1.05, 0.06, 5, 20, Math.PI).scale(1.3, 1, 1).translate(0, FOOT + c.h + 0.25, 0.06));
    // the floodlights: a can on a foot, its lens alight, tipped up at the picture
    for (const s of [-1, 1]) {
      b.add('paint', 0x1c1c1e, cyl(0.22, 0.26, 0.4, 0, 0, 0, 12).rotateX(-0.9).translate(s * w * 0.28, 0.35, 1.6), box(0.5, 0.2, 0.4, s * w * 0.28, 0.1, 1.7));
      b.add('glow', 0xfff1c8, new THREE.CircleGeometry(0.2, 12).rotateX(-0.9 - Math.PI / 2).translate(s * w * 0.28, 0.5, 1.48));
    }
    m4.makeRotationY(c.ry).setPosition(c.x, 0, c.z);
    b.move(mark, m4);
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m4);
    // the garland: across the top in a swag, and down both sides
    flowers.swag('marigold', at(-w / 2, FOOT + c.h + 0.1, 0.25), at(w / 2, FOOT + c.h + 0.1, 0.25), 0.9, 0.2, 1.6);
    for (const s of [-1, 1]) flowers.strand('mixed', at((s * w) / 2 + s * 0.1, FOOT + c.h, 0.25), c.h - 0.3, 0.2, 1.4);

    const tex = keep(loader.load(c.src));
    sharpen(tex, { color: true });
    const mat = keep(floodlit(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.09 })));
    const board = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, c.h)), mat);
    board.position.set(0, FOOT + c.h / 2, 0.0);
    const holder = new THREE.Group();
    holder.position.set(c.x, 0, c.z);
    holder.rotation.y = c.ry;
    holder.add(board);
    group.add(holder);
  }
  const mats = {
    wood: keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })),
    paint: keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })),
    glow: keep(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
  };
  mats.glow.color.setScalar(3);
  for (const surface of b.surfaces()) {
    const mesh = b.mesh(surface, mats[surface], keep, { indexed: true });
    mesh.castShadow = surface !== 'glow';
    group.add(mesh);
  }
  return { group };
}
