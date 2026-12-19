// The X-wing's seat (./xwing.js sits you in it): a bucket of worn, tufted
// leather on a steel pan, side bolsters, a headrest, rails to the floor;
// and the harness, two shoulder straps and a lap belt meeting at a buckle
// on your belly. With a pilot sat in it the straps are hung on the pilot's
// own bones (over the shoulders from the chest, across the lap from the
// hips), so they lean in with him; without one they lie loose on the seat.
//
//   seatParts(mats) → { group, hide }: the seat (its leather and its steel,
//     two draws) built round HIPS, where the hips of someone sat in it go;
//     `hide`, its leather
//   harness(bones, mats) → [Mesh]: the straps and the buckle on a pilot's
//     bones (the game's rig), or null where the bones aren't there
//   looseHarness(mats) → [Mesh]: the same, lying on the empty seat

import * as THREE from 'three';
import { painted, roundedBox } from '../kit';
import { unify } from './xwingDetail';
import { grain } from '../../../lib/three/grain';
import { scanned } from '../parts';

// where the hips go, sat back in it (the seat is built round this)
export const HIPS = [0, 0.44, 0.27];

// worn, tufted leather: a tile of four pads, seams sunk between them, rubbed
// paler where a back and a lap have sat on it for years
function leather() {
  return painted(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#3d3029';
      g.fillRect(0, 0, w, h);
      const n = 2;
      const s = w / n;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const x = i * s;
          const y = j * s;
          const gr = g.createRadialGradient(x + s / 2, y + s / 2, 4, x + s / 2, y + s / 2, s * 0.62);
          gr.addColorStop(0, '#6b564a');
          gr.addColorStop(0.55, '#4b3b32');
          gr.addColorStop(1, '#2a201b');
          g.fillStyle = gr;
          g.fillRect(x + 3, y + 3, s - 6, s - 6);
          // the stitches along each seam
          g.strokeStyle = 'rgba(190,170,140,0.35)';
          g.setLineDash([5, 5]);
          g.lineWidth = 1.5;
          g.strokeRect(x + 9, y + 9, s - 18, s - 18);
          g.setLineDash([]);
        }
      // creases and scuffs
      for (let k = 0; k < 60; k++) {
        const x = (k * 97) % w;
        const y = (k * 53 + (k % 7) * 31) % h;
        g.strokeStyle = `rgba(${k % 2 ? '140,120,100' : '20,14,10'},${0.12 + (k % 5) * 0.03})`;
        g.lineWidth = 1 + (k % 3);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 6 + (k % 11), y + ((k % 9) - 4));
        g.stroke();
      }
    },
    { repeat: [5, 5] },
  );
}

export function seatParts(mats, level = 'high') {
  const group = new THREE.Group();
  const map = leather();
  const hide = grain(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.5, roughness: 0.78, metalness: 0.02, color: 0xe8ddd2 }), 'cloth', { repeat: 6, strength: 0.7 });
  if (level === 'high' || level === 'ultra') {
    scanned(hide, 'leather', { level, repeat: 4 })
      .then((m) => m.color.set(0x8a6d5a))
      .catch(() => {});
  }
  const [hx, hy, hz] = HIPS;
  const pads = [
    // the cushion, its front up a little, and its bolsters
    roundedBox(0.36, 0.07, 0.4, 0.026, 2).rotateX(-0.06).translate(hx, hy - 0.115, hz - 0.06),
    roundedBox(0.06, 0.06, 0.38, 0.024, 2).rotateX(-0.06).translate(hx - 0.19, hy - 0.095, hz - 0.06),
    roundedBox(0.06, 0.06, 0.38, 0.024, 2).rotateX(-0.06).translate(hx + 0.19, hy - 0.095, hz - 0.06),
    // the back, reclined a touch, its bolsters, and the headrest
    roundedBox(0.36, 0.56, 0.08, 0.028, 2).rotateX(0.07).translate(hx, hy + 0.26, hz + 0.18),
    roundedBox(0.06, 0.46, 0.08, 0.024, 2).rotateX(0.07).translate(hx - 0.19, hy + 0.22, hz + 0.15),
    roundedBox(0.06, 0.46, 0.08, 0.024, 2).rotateX(0.07).translate(hx + 0.19, hy + 0.22, hz + 0.15),
    roundedBox(0.2, 0.15, 0.08, 0.03, 2).rotateX(0.07).translate(hx, hy + 0.62, hz + 0.21),
  ];
  group.add(new THREE.Mesh(unify(pads), hide));
  // the steel: the pan under the cushion, the shell behind the back, the
  // headrest's posts, the rails down to the floor
  const steel = [
    roundedBox(0.44, 0.024, 0.42, 0.008, 1).rotateX(-0.06).translate(hx, hy - 0.162, hz - 0.06),
    roundedBox(0.44, 0.6, 0.022, 0.008, 1).rotateX(0.07).translate(hx, hy + 0.24, hz + 0.235),
    new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8).translate(hx - 0.06, hy + 0.52, hz + 0.21),
    new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8).translate(hx + 0.06, hy + 0.52, hz + 0.21),
  ];
  // (its rails down to the floor: sat a little higher or lower, they reach it still)
  steel.push(
    new THREE.BoxGeometry(0.03, 0.34, 0.36).translate(hx - 0.15, 0.1, hz - 0.04),
    new THREE.BoxGeometry(0.03, 0.34, 0.36).translate(hx + 0.15, 0.1, hz - 0.04),
    new THREE.BoxGeometry(0.36, 0.02, 0.03).translate(hx, 0.13, hz - 0.2),
  );
  group.add(new THREE.Mesh(unify(steel), mats.frame));
  return { group, hide };
}

// a strap: a flat band `w` wide along a curve through `pts`, lying on the
// surface whose outward way at each point is `out(p)`
function strap(pts, w, out, segs = 24) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const pos = [];
  const nrm = [];
  const uv = [];
  const idx = [];
  const t = new THREE.Vector3();
  const side = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const p = curve.getPointAt(u);
    curve.getTangentAt(u, t);
    const o = out(p).normalize();
    side.crossVectors(t, o).normalize().multiplyScalar(w / 2);
    const lift = o.clone().multiplyScalar(0.004);
    for (const s of [-1, 1]) {
      pos.push(p.x + side.x * s + lift.x, p.y + side.y * s + lift.y, p.z + side.z * s + lift.z);
      nrm.push(o.x, o.y, o.z);
      uv.push(s < 0 ? 0 : 1, u * 6);
    }
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const webbing = () =>
  grain(
    new THREE.MeshStandardMaterial({
      map: painted(
        64,
        64,
        (g, w, h) => {
          g.fillStyle = '#4a4a3c';
          g.fillRect(0, 0, w, h);
          g.fillStyle = 'rgba(0,0,0,0.25)';
          for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
          g.fillStyle = 'rgba(200,190,150,0.35)';
          g.fillRect(4, 0, 2, h);
          g.fillRect(w - 6, 0, 2, h);
        },
        { repeat: [1, 1] },
      ),
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
    'cloth',
    { repeat: 4, strength: 0.6 },
  );

// the buckle: a round boss and its plate, where the four straps meet
const buckleGeo = () => unify([roundedBox(0.07, 0.06, 0.012, 0.008, 1), new THREE.CylinderGeometry(0.02, 0.02, 0.008, 20).rotateX(Math.PI / 2).translate(0, 0, 0.009)]);

// world points into a bone's own space, as a geometry hung on it
const onBone = (geo, bone) => {
  bone.updateWorldMatrix(true, false);
  return geo.applyMatrix4(new THREE.Matrix4().copy(bone.matrixWorld).invert());
};

export function harness(bones, mats) {
  const { Hips, Spine, Spine2, Neck, LeftArm, RightArm } = bones;
  if (!Hips || !Spine || !Spine2 || !Neck || !LeftArm || !RightArm) return null;
  const P = (b) => b.getWorldPosition(new THREE.Vector3());
  Hips.parent.updateWorldMatrix(true, true);
  const hips = P(Hips);
  const chest = P(Spine2);
  const belly = P(Spine);
  const neck = P(Neck);
  // (the torso's depth from its bones: the chest's front about 0.12 ahead of the spine's line)
  const fwd = new THREE.Vector3(0, 0, -1);
  const buckle = belly.clone().addScaledVector(fwd, 0.135).add(new THREE.Vector3(0, -0.02, 0));
  const torsoOut = (p) => {
    const axis = chest.clone().lerp(hips, THREE.MathUtils.clamp((chest.y - p.y) / Math.max(0.01, chest.y - hips.y), 0, 1));
    axis.y = p.y;
    return p.clone().sub(axis).add(new THREE.Vector3(0, p.y > chest.y + 0.05 ? 0.3 : 0, 0));
  };
  const straps = [];
  for (const [arm, sx] of [
    [LeftArm, -1],
    [RightArm, 1],
  ]) {
    const sh = P(arm);
    const over = new THREE.Vector3(sx * 0.07, 0, 0).add(sh.clone().lerp(neck, 0.55)).add(new THREE.Vector3(0, 0.055, 0));
    straps.push(
      strap(
        [
          over.clone().add(new THREE.Vector3(0, 0.02, 0.16)),
          over.clone().add(new THREE.Vector3(0, 0.025, 0.05)),
          over.clone().add(new THREE.Vector3(0, 0, -0.06)),
          chest.clone().add(new THREE.Vector3(sx * 0.075, -0.02, -0.125)),
          buckle.clone().add(new THREE.Vector3(sx * 0.02, 0.05, 0.0)),
        ],
        0.045,
        torsoOut,
      ),
    );
  }
  const lap = [];
  for (const sx of [-1, 1])
    lap.push(
      strap(
        [hips.clone().add(new THREE.Vector3(sx * 0.21, -0.02, 0.04)), hips.clone().add(new THREE.Vector3(sx * 0.17, 0.01, -0.07)), hips.clone().add(new THREE.Vector3(sx * 0.09, 0.0, -0.13)), buckle.clone().add(new THREE.Vector3(sx * 0.02, -0.02, 0.0))],
        0.05,
        (p) => p.clone().sub(hips).setY(0.45),
      ),
    );
  const mat = webbing();
  const top = new THREE.Mesh(onBone(unify(straps), Spine2), mat);
  const bottom = new THREE.Mesh(onBone(unify(lap), Hips), mat);
  const lock = new THREE.Mesh(onBone(buckleGeo().translate(buckle.x, buckle.y, buckle.z + 0.002), Spine), mats.chrome);
  Spine2.add(top);
  Hips.add(bottom);
  Spine.add(lock);
  return [top, bottom, lock];
}

export function looseHarness(mats) {
  const [hx, hy, hz] = HIPS;
  const mat = webbing();
  const straps = [];
  for (const sx of [-1, 1]) {
    // down the seat back from its top, and in across the cushion
    straps.push(
      strap(
        [
          [sx * 0.08, hy + 0.56, hz + 0.24],
          [sx * 0.08, hy + 0.5, hz + 0.135],
          [sx * 0.08, hy + 0.2, hz + 0.115],
          [sx * 0.06, hy + 0.02, hz + 0.07],
          [sx * 0.03, hy - 0.072, hz - 0.02],
        ].map((p) => new THREE.Vector3(...p)),
        0.045,
        (p) => new THREE.Vector3(0, p.y < hy ? 1 : 0.2, p.y < hy ? 0 : -1),
      ),
      strap(
        [
          [sx * 0.2, hy - 0.07, hz + 0.08],
          [sx * 0.15, hy - 0.077, hz - 0.03],
          [sx * 0.05, hy - 0.077, hz - 0.08],
        ].map((p) => new THREE.Vector3(...p)),
        0.05,
        () => new THREE.Vector3(0, 1, 0),
      ),
    );
  }
  const lock = new THREE.Mesh(buckleGeo().rotateX(-Math.PI / 2).translate(hx, hy - 0.07, hz - 0.06), mats.chrome);
  return [new THREE.Mesh(unify(straps), mat), lock];
}
