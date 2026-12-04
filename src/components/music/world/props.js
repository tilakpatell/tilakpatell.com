// What the courtyard has that no model was made for, built here from turned
// and flat shapes: the jal tarang (china bowls of water in an arc on a cloth,
// its two sticks beside them) and the kirtan codex (a book open on a rehal,
// the folding stand a scripture is read from, on a low chowki). The bowls
// follow the raga the room is tuned to (../jalTarangRules.js: which notes,
// how much water in each), and a struck bowl's water rings.
//
//   createProps({ scene, aniso }) → { mats, bowls(list), strike(index), update(dt), dispose() }
//
// `mats` are each one's materials, for the glow an instrument has as it sounds.

import * as THREE from 'three';
import { INSTRUMENTS, JAL, bowlSpots, seatFor } from './layout';
import { many, painted, placed, rand, turned } from './make';

const MOST = 22; // bowls, for a raga that takes both forms of two notes
const RINGS = 10;

// a bowl of radius 1 at the rim: a foot, a round belly, a thin lip
const BOWL = [[0, 0.06], [0.34, 0.06], [0.36, 0], [0.42, 0], [0.44, 0.07], [0.72, 0.22], [0.93, 0.46], [1, 0.72], [0.97, 0.72], [0.9, 0.47], [0.69, 0.25], [0.4, 0.13], [0, 0.11]];
// the inside's radius at a height (both of radius 1), for the water's edge
const insideAt = (y) => (y < 0.25 ? 0.4 + ((y - 0.13) / 0.12) * 0.29 : y < 0.47 ? 0.69 + ((y - 0.25) / 0.22) * 0.21 : 0.9 + ((y - 0.47) / 0.25) * 0.07);

// blue-and-white china: a band of cobalt round the belly, a line at the lip
// (the lathe's picture runs foot to lip up the outside, then down the inside)
const china = (aniso) =>
  painted(
    256,
    128,
    (c, w, h) => {
      c.fillStyle = '#f3f0e8';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#1f3f8f';
      // (canvas rows from the top: the inside's lip, the outside's lip, the belly's band, its foot line)
      c.fillRect(0, h * 0.36, w, 2);
      c.fillRect(0, h * 0.455, w, 3);
      c.fillRect(0, h * 0.68, w, 4);
      for (let k = 0; k < 16; k++) {
        const x = (k + 0.5) * (w / 16);
        c.beginPath();
        c.ellipse(x, h * 0.585, 5, 7, 0, 0, Math.PI * 2);
        c.fill();
        c.fillRect(x - 0.75, h * 0.5, 1.5, 14);
      }
    },
    { aniso },
  );

// a page of a handwritten gutko: ruled lines of ink, a rubric in red, a border
const page = (aniso, seed) =>
  painted(
    256,
    320,
    (c, w, h) => {
      const r = rand(seed);
      c.fillStyle = '#efe2c2';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = '#8f2420';
      c.lineWidth = 3;
      c.strokeRect(12, 12, w - 24, h - 24);
      c.lineWidth = 1;
      c.strokeRect(18, 18, w - 36, h - 36);
      for (let y = 40, row = 0; y < h - 30; y += 17, row++) {
        // a kirtan's refrain and its verse numbers are written in red
        c.fillStyle = row % 6 === 0 ? '#9a2a1e' : '#2a1c14';
        let x = 30;
        // the line the letters hang from, word by word
        while (x < w - 44) {
          const len = 14 + r() * 34;
          c.fillRect(x, y, Math.min(len, w - 30 - x), 1.6);
          for (let k = x + 2; k < Math.min(x + len, w - 30) - 2; k += 4 + r() * 3) c.fillRect(k, y + 1, 1.5 + r() * 2.5, 3 + r() * 6);
          x += len + 6;
        }
      }
    },
    { aniso },
  );

export function createProps({ scene, aniso = 1 }) {
  const group = new THREE.Group();
  scene.add(group);
  const dispose = [];

  // ── the jal tarang ──
  const seat = seatFor('jaltarang');
  const cloth = new THREE.MeshStandardMaterial({ color: '#27356e', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
  {
    // the cloth the bowls stand on, so none slides or rings against the stone
    const g = new THREE.RingGeometry(JAL.arc - 0.2, JAL.arc + 0.2, 40, 1, -JAL.spread - 0.14, (JAL.spread + 0.14) * 2);
    const mat = new THREE.Mesh(g, cloth);
    // (a ring is made standing, its angles from +x; laid flat, +x is still where the player looks)
    mat.rotation.set(-Math.PI / 2, seat.yaw + Math.PI / 2, 0, 'YXZ');
    mat.position.set(seat.x, 0.007, seat.z);
    mat.receiveShadow = true;
    group.add(mat);
    // an aasan to sit on
    const aasan = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.035, 0.72), new THREE.MeshStandardMaterial({ color: '#8f2420', roughness: 0.95 }));
    aasan.position.set(seat.x - 0.05, 0.018, seat.z);
    aasan.receiveShadow = true;
    group.add(aasan);
    // the two sticks, laid down by the right knee
    const stick = new THREE.CylinderGeometry(0.006, 0.0045, 0.34, 6).rotateZ(Math.PI / 2);
    group.add(many(stick, new THREE.MeshStandardMaterial({ color: '#c9a36a', roughness: 0.6 }), [placed(seat.x + 0.42, 0.012, seat.z + 0.3, { turn: 0.5 }), placed(seat.x + 0.45, 0.012, seat.z + 0.36, { turn: 0.32 })]));
  }
  const chinaMap = china(aniso);
  const chinaMat = new THREE.MeshStandardMaterial({ map: chinaMap, roughness: 0.16, side: THREE.DoubleSide, emissive: new THREE.Color('#ffcf8a'), emissiveMap: chinaMap, emissiveIntensity: 0 });
  const bowlMesh = new THREE.InstancedMesh(turned(BOWL, 28), chinaMat, MOST);
  bowlMesh.castShadow = true;
  bowlMesh.receiveShadow = true;
  bowlMesh.frustumCulled = false;
  const waterMat = new THREE.MeshStandardMaterial({ color: '#7fb2b8', roughness: 0.04, envMapIntensity: 1.5, transparent: true, opacity: 0.82 });
  const waterMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), waterMat, MOST);
  waterMesh.frustumCulled = false;
  group.add(bowlMesh, waterMesh);
  let waters = []; // each bowl's water: [x, y, z, radius]
  const setBowls = (list) => {
    const n = Math.min(MOST, list.length);
    const spots = bowlSpots(n);
    // (a raga of many notes crowds the arc: no bowl wider than its share of it)
    const share = n > 1 ? Math.hypot(spots[1][0] - spots[0][0], spots[1][1] - spots[0][1]) * 0.47 : 1;
    waters = [];
    for (let k = 0; k < n; k++) {
      const [x, z] = spots[k];
      const r = Math.min(share, JAL.small + (JAL.big - JAL.small) * list[k].size);
      bowlMesh.setMatrixAt(k, placed(x, 0.012, z, { turn: k * 1.3, scale: r }));
      const level = 0.2 + 0.46 * list[k].fill;
      const w = [x, 0.012 + level * r, z, insideAt(level) * r];
      waters.push(w);
      waterMesh.setMatrixAt(k, placed(w[0], w[1], w[2], { scale: [w[3], 1, w[3]] }));
    }
    bowlMesh.count = waterMesh.count = n;
    bowlMesh.instanceMatrix.needsUpdate = waterMesh.instanceMatrix.needsUpdate = true;
  };
  // the rings a stroke sends across the water, lent out in turn
  const ringGeo = new THREE.RingGeometry(0.8, 1, 28).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d8').multiplyScalar(1.6), transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false;
    group.add(m);
    return { m, age: 1, r: 0 };
  });
  let nextRing = 0;
  const strike = (index) => {
    const w = waters[index];
    if (!w) return null;
    const ring = rings[nextRing++ % RINGS];
    ring.m.position.set(w[0], w[1] + 0.002, w[2]);
    ring.r = w[3];
    ring.age = 0;
    ring.m.visible = true;
    return w;
  };

  // ── the codex ──
  const pages = [];
  {
    const at = INSTRUMENTS.codex;
    const reader = seatFor('codex');
    const book = new THREE.Group();
    book.position.set(at.x, 0, at.z);
    // (built to be read from +z; turned to face whoever sits at it)
    book.rotation.y = Math.atan2(reader.x - at.x, reader.z - at.z);
    group.add(book);
    const wood = new THREE.MeshStandardMaterial({ color: '#5a2f18', roughness: 0.55 });
    const add = (mesh, x, y, z, rot = [0, 0, 0]) => {
      mesh.position.set(x, y, z);
      mesh.rotation.set(...rot);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      book.add(mesh);
      return mesh;
    };
    // a low chowki, a cloth over it
    const top = 0.26;
    add(new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.04, 0.56), wood), 0, top - 0.02, 0);
    const leg = turned([[0, 0], [0.035, 0], [0.04, 0.03], [0.022, 0.07], [0.04, 0.13], [0.03, 0.2], [0.04, top - 0.04], [0, top - 0.04]], 10);
    for (const [x, z] of [[-0.33, -0.22], [0.33, -0.22], [-0.33, 0.22], [0.33, 0.22]]) add(new THREE.Mesh(leg, wood), x, 0, z);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.006, 0.4), new THREE.MeshStandardMaterial({ color: '#b3245a', roughness: 0.9 })), 0, top + 0.003, 0);
    // the rehal: two boards crossed, hinged where they meet, the book in the V above
    const slope = 0.62;
    const board = new THREE.BoxGeometry(0.56, 0.02, 0.4);
    const mid = top + 0.006 + Math.sin(slope) * 0.28;
    for (const s of [-1, 1]) add(new THREE.Mesh(board, wood), 0, mid, 0, [0, 0, s * slope]);
    // the book's two halves lying on the boards' upper arms, the text block and the page over it
    const paper = new THREE.MeshStandardMaterial({ color: '#e4d6b4', roughness: 0.9 });
    for (const s of [-1, 1]) {
      const half = new THREE.Group();
      half.position.set(0, mid, 0);
      half.rotation.z = s * slope;
      book.add(half);
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.028, 0.33), paper);
      block.position.set(s * 0.135, 0.026, 0);
      block.castShadow = true;
      half.add(block);
      const map = page(aniso, s < 0 ? 41 : 73);
      dispose.push(map);
      const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissive: new THREE.Color('#ffcf8a'), emissiveMap: map, emissiveIntensity: 0 });
      pages.push(mat);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.225, 0.32), mat);
      face.rotation.x = -Math.PI / 2;
      face.position.set(s * 0.135, 0.0405, 0);
      half.add(face);
    }
    // a ribbon in the gutter to keep the place, and an aasan to read from
    add(new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, 0.44), new THREE.MeshStandardMaterial({ color: '#c99a3c', roughness: 0.6 })), 0, mid + 0.03, 0.03);
    const aasan = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.035, 0.72), new THREE.MeshStandardMaterial({ color: '#8f2420', roughness: 0.95 }));
    aasan.position.set(reader.x, 0.018, reader.z);
    aasan.receiveShadow = true;
    group.add(aasan);
  }

  return {
    group,
    mats: { jaltarang: [chinaMat], codex: pages },
    bowls: setBowls,
    strike,
    update(dt) {
      for (const ring of rings) {
        if (!ring.m.visible) continue;
        ring.age += dt / 0.8;
        if (ring.age >= 1) {
          ring.m.visible = false;
          continue;
        }
        const s = ring.r * (0.25 + 0.75 * ring.age);
        ring.m.scale.set(s, 1, s);
        ring.m.material.opacity = 0.85 * (1 - ring.age) ** 1.5;
      }
    },
    dispose() {
      chinaMap.dispose();
      for (const t of dispose) t.dispose();
    },
  };
}
