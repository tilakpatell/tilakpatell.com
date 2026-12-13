// The hero himself, made by hand in his own look (his friends' pictures):
// slim and lanky, warm brown skin, a head of thick wavy black hair swept up
// on top, thin rectangular glasses with dark frames, a faint moustache and a
// half-smile; in the party fit his friends asked for, an uncle's best: a
// shiny maroon and gold paisley shirt with a wide collar, tucked into
// high-waisted pleated grey trousers under a thick brown belt, a gold chain
// and a gold watch, white socks under brown sandals, and the hero's towel
// over his left shoulder. Jointed as ./herofolk.js's people are, so he
// dances every dance of ./hero.js's poseOf. (A model of him from the
// desktop's gen3d, tilakpatell/tilakpatell.com#1563, rigged on the crew's
// skeleton, is to stand in for this one.)
//
// createHeroBody() → { group, update(person, t), dispose }
// person: ./herofolk.js's row ({ x, y, z, face, kind, seed, walkT, scale })

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { poseOf } from './hero';
import { paint } from './herokit';
import { indexedPiece } from './heroshapes';

export const LOOK = {
  skin: 0x8f5a38,
  hair: 0x0b0806,
  trousers: 0x5f6066,
  belt: 0x4a2814,
  sandal: 0x5a3216,
  sock: 0xf3f1ec,
  towel: 0xf4efe4,
  frame: 0x1b1b1e,
  brow: 0x120c08,
  moustache: 0x3a2518,
  lip: 0x6a3328,
};
const WAIST = 0.95;

// the shirt's print: gold paisleys and dots on maroon
function paisley() {
  const t = paint(512, 512, (g, w, h) => {
    g.fillStyle = '#5e0b1c';
    g.fillRect(0, 0, w, h);
    const drop = (x, y, s, a, fill, line) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.scale(s, s);
      g.beginPath();
      g.moveTo(0, -38);
      g.bezierCurveTo(30, -30, 34, 18, 0, 34);
      g.bezierCurveTo(-26, 26, -22, -2, 0, 2);
      g.bezierCurveTo(14, 4, 10, -18, -4, -16);
      g.bezierCurveTo(-18, -24, -14, -38, 0, -38);
      g.fillStyle = fill;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = line;
      g.stroke();
      g.restore();
    };
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        const x = i * 128 + (j % 2) * 64 + 40;
        const y = j * 128 + 60;
        drop(x, y, 1.1, (i + j) * 0.9, '#c9952e', '#f6d27a');
        drop(x, y, 0.55, (i + j) * 0.9, '#8a1a2a', '#f6d27a');
        g.fillStyle = '#e9b949';
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.arc(x + 52 * Math.cos(k + i), y + 50 * Math.sin(k * 1.7 + j), 4, 0, Math.PI * 2);
          g.fill();
        }
      }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const lathe = (pts, segs = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), segs);
// a blob of curls: a ball pushed out and in by a few waves
function curls(r, detail, seed) {
  // Hair is solid colour, so there is no texture seam to keep between faces.
  const source = new THREE.IcosahedronGeometry(r, detail);
  source.deleteAttribute('normal');
  source.deleteAttribute('uv');
  const g = mergeVertices(source);
  source.dispose();
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    n.copy(v).normalize();
    const k = 1 + 0.09 * Math.sin(n.x * 17 + seed) * Math.sin(n.y * 13 + seed * 2) + 0.06 * Math.sin(n.z * 23 + n.x * 9 + seed * 3);
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 24, r, 6, false);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const sphere = (r, w = 12, h = 10) => new THREE.SphereGeometry(r, w, h);
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);

export function createHeroBody() {
  const own = [];
  const keep = (x) => (own.push(x), x);
  const M = {
    skin: keep(new THREE.MeshStandardMaterial({ color: LOOK.skin, roughness: 0.55 })),
    shirt: keep(new THREE.MeshStandardMaterial({ map: keep(paisley()), roughness: 0.32, metalness: 0.18 })),
    trousers: keep(new THREE.MeshStandardMaterial({ color: LOOK.trousers, roughness: 0.82 })),
    crease: keep(new THREE.MeshStandardMaterial({ color: 0x46474c, roughness: 0.9 })),
    belt: keep(new THREE.MeshStandardMaterial({ color: LOOK.belt, roughness: 0.45 })),
    gold: keep(new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: 1, roughness: 0.22 })),
    sock: keep(new THREE.MeshStandardMaterial({ color: LOOK.sock, roughness: 0.95 })),
    sandal: keep(new THREE.MeshStandardMaterial({ color: LOOK.sandal, roughness: 0.6 })),
    towel: keep(new THREE.MeshStandardMaterial({ color: LOOK.towel, roughness: 1 })),
    hair: keep(new THREE.MeshStandardMaterial({ color: LOOK.hair, roughness: 0.62 })),
    frame: keep(new THREE.MeshStandardMaterial({ color: LOOK.frame, roughness: 0.3, metalness: 0.8 })),
    lens: keep(new THREE.MeshStandardMaterial({ color: 0xdfeeff, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.22, depthWrite: false })),
    white: keep(new THREE.MeshStandardMaterial({ color: 0xf4f0ea, roughness: 0.3 })),
    iris: keep(new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.15 })),
    brow: keep(new THREE.MeshStandardMaterial({ color: LOOK.brow, roughness: 0.9 })),
    moustache: keep(new THREE.MeshStandardMaterial({ color: LOOK.moustache, roughness: 0.95 })),
    lip: keep(new THREE.MeshStandardMaterial({ color: LOOK.lip, roughness: 0.5 })),
  };
  M.shirt.map.repeat.set(3, 2);

  // a joint, and what it carries: each material's pieces made one mesh
  const joint = (parent, x, y, z, parts = []) => {
    const j = new THREE.Group();
    j.position.set(x, y, z);
    parent.add(j);
    const byMat = new Map();
    for (const [geo, mat] of parts) {
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat).push(indexedPiece(geo));
    }
    for (const [mat, list] of byMat) {
      const mesh = new THREE.Mesh(keep(mergeGeometries(list, false)), mat);
      for (const g of list) g.dispose();
      mesh.castShadow = true;
      j.add(mesh);
    }
    return j;
  };

  const group = new THREE.Group();
  group.name = 'hero';
  const root = new THREE.Group();
  group.add(root);

  // the hips: the trousers' high waist, the belt and its buckle
  const pelvis = joint(root, 0, WAIST, 0, [
    [lathe([[0.128, -0.14], [0.136, -0.04], [0.13, 0.07]]).scale(1, 1, 0.72), M.trousers],
    [lathe([[0.133, 0.04], [0.134, 0.085]], 24).scale(1, 1, 0.74), M.belt],
    [at(box(0.05, 0.036, 0.012), 0, 0.062, 0.1), M.gold],
    // the pleats either side of the fly
    ...[-1, 1].map((s) => [at(box(0.004, 0.1, 0.006), s * 0.05, -0.02, 0.092), M.crease]),
  ]);

  // the legs: the trousers to just over the ankle, the socks, the sandals
  const legs = [0, 1].map((s) => {
    const side = s === 0 ? 1 : -1;
    const hip = joint(root, side * 0.088, WAIST - 0.03, 0, [
      [lathe([[0.084, 0.02], [0.081, -0.18], [0.067, -0.43]]).scale(1, 1, 0.92), M.trousers],
      [at(box(0.004, 0.4, 0.006), 0, -0.21, 0.077), M.crease],
    ]);
    const knee = joint(hip, 0, -0.43, 0, [
      [lathe([[0.068, 0.02], [0.061, -0.2], [0.066, -0.35]]), M.trousers],
      [at(box(0.004, 0.33, 0.006), 0, -0.17, 0.064), M.crease],
      [lathe([[0.043, -0.33], [0.045, -0.4], [0.042, -0.42]]), M.sock],
    ]);
    joint(knee, 0, -0.42, 0, [
      // the foot in its sock, on the sole, under the straps
      [at(new THREE.CapsuleGeometry(0.04, 0.15, 4, 10).rotateX(Math.PI / 2).scale(1.05, 0.72, 1), 0, -0.03, 0.05), M.sock],
      [at(box(0.098, 0.022, 0.26), 0, -0.06, 0.05), M.sandal],
      [at(box(0.1, 0.018, 0.035), 0, -0.012, 0.09), M.sandal],
      [at(box(0.1, 0.018, 0.03), 0, -0.016, 0.02), M.sandal],
      [at(box(0.016, 0.03, 0.016), side * -0.022, -0.03, 0.15), M.sandal],
    ]);
    return { hip, knee };
  });

  // the body: the shirt, its wide collar open at the neck, the chain, the buttons, the towel
  const chest = joint(root, 0, WAIST, 0, [
    [lathe([[0.122, -0.03], [0.128, 0.08], [0.132, 0.2], [0.146, 0.34], [0.152, 0.43], [0.128, 0.5], [0.06, 0.535]], 24).scale(1, 1, 0.66), M.shirt],
    // the skin in the collar's V
    [at(new THREE.ConeGeometry(0.05, 0.13, 3).rotateZ(Math.PI).scale(1, 1, 0.25), 0, 0.46, 0.086), M.skin],
    ...[-1, 1].map((s) => [at(box(0.1, 0.012, 0.075), s * 0.06, 0.5, 0.06, 0.5, s * 0.5, s * -0.35), M.shirt]),
    [tube([[-0.05, 0.51, 0.05], [-0.03, 0.44, 0.09], [0, 0.41, 0.1], [0.03, 0.44, 0.09], [0.05, 0.51, 0.05]], 0.006), M.gold],
    [at(sphere(0.012, 8, 6), 0, 0.405, 0.102), M.gold],
    ...[0.34, 0.26, 0.18, 0.1].map((y) => [at(sphere(0.007, 6, 5), 0, y, 0.098 - (0.34 - y) * 0.05), M.gold]),
    // the towel over the left shoulder, front and back
    [at(box(0.11, 0.26, 0.014), 0.11, 0.38, 0.088, -0.12, 0, 0.08), M.towel],
    [at(box(0.115, 0.02, 0.18), 0.12, 0.505, 0, 0, 0, -0.25), M.towel],
    [at(box(0.11, 0.26, 0.014), 0.11, 0.38, -0.084, 0.12, 0, 0.08), M.towel],
  ]);

  // the head: the face, the glasses, the hair
  const skull = lathe([[0, -0.078], [0.04, -0.074], [0.068, -0.05], [0.087, -0.008], [0.095, 0.045], [0.093, 0.1], [0.078, 0.15], [0.046, 0.178], [0, 0.186]], 28).scale(1, 1, 1.1);
  const head = joint(chest, 0, 0.66, 0, [
    [skull, M.skin],
    [at(new THREE.CylinderGeometry(0.043, 0.048, 0.12, 12), 0, -0.08, -0.01), M.skin],
    ...[-1, 1].map((s) => [at(sphere(0.038).scale(1, 0.85, 0.7), s * 0.052, -0.005, 0.064), M.skin]),
    ...[-1, 1].map((s) => [at(sphere(0.028).scale(0.42, 1, 0.72), s * 0.093, 0.045, 0), M.skin]),
    [at(sphere(0.017, 16, 10).scale(0.8, 1.55, 1.4), 0, 0.045, 0.107, -0.22), M.skin],
    [at(sphere(0.019).scale(1.35, 0.72, 0.85), 0, 0.022, 0.1), M.skin],
    // the eyes, the brows, the moustache, the half-smile
    ...[-1, 1].flatMap((s) => [
      [at(sphere(0.014).scale(1.15, 0.7, 0.5), s * 0.035, 0.07, 0.093), M.white],
      [at(sphere(0.0075, 8, 6), s * 0.034, 0.069, 0.1), M.iris],
      [at(box(0.042, 0.009, 0.012), s * 0.036, 0.094, 0.098, 0, 0, s * -0.12), M.brow],
    ]),
    [at(box(0.046, 0.005, 0.008), 0, 0.004, 0.103), M.moustache],
    [tube([[-0.024, -0.013, 0.098], [-0.006, -0.019, 0.104], [0.012, -0.017, 0.103], [0.026, -0.008, 0.097]], 0.0032), M.lip],
    // thin rectangular glasses: two frames, the bridge, the arms back to the ears
    ...[-1, 1].flatMap((s) => {
      const x = s * 0.036;
      return [
        [at(box(0.046, 0.003, 0.003), x, 0.083, 0.111), M.frame],
        [at(box(0.046, 0.003, 0.003), x, 0.056, 0.111), M.frame],
        [at(box(0.003, 0.03, 0.003), x - 0.023, 0.0695, 0.111), M.frame],
        [at(box(0.003, 0.03, 0.003), x + 0.023, 0.0695, 0.111), M.frame],
        [at(box(0.003, 0.003, 0.11), s * 0.094, 0.078, 0.056, 0, s * -0.12, 0), M.frame],
        [at(new THREE.PlaneGeometry(0.044, 0.026), x, 0.0695, 0.112), M.lens],
      ];
    }),
    [at(box(0.026, 0.003, 0.003), 0, 0.076, 0.114), M.frame],
    // the hair: close at the sides and back, piled up in curls on top and swept to one side
    [at(new THREE.SphereGeometry(0.1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1, 1.02, 1.12), 0, 0.09, -0.006, -0.32), M.hair],
    [at(curls(0.098, 4, 1.3).scale(1, 0.62, 1.04), 0.008, 0.165, 0.004, -0.12, 0, -0.1), M.hair],
    [at(curls(0.05, 3, 4.1), -0.035, 0.168, 0.062), M.hair],
    [at(curls(0.046, 3, 2.2), 0.03, 0.18, 0.058), M.hair],
    [at(curls(0.04, 3, 5.7), 0.058, 0.15, 0.05), M.hair],
    [at(curls(0.06, 3, 3.3).scale(1.2, 0.8, 1), 0, 0.12, -0.075), M.hair],
  ]);

  // the arms: the long sleeves, the cuffs, the hands, the watch on the left wrist
  const arms = [0, 1].map((s) => {
    const side = s === 0 ? 1 : -1;
    const out = new THREE.Group();
    out.position.set(side * 0.19, 0.48, 0);
    chest.add(out);
    const fwd = joint(out, 0, 0, 0, [
      [at(sphere(0.06).scale(1, 0.9, 0.85), 0, -0.01, 0), M.shirt],
      [lathe([[0.056, 0], [0.05, -0.29]]), M.shirt],
    ]);
    const elbow = joint(fwd, 0, -0.29, 0, [
      [lathe([[0.049, 0.01], [0.043, -0.2], [0.045, -0.235]]), M.shirt],
      [at(new THREE.CylinderGeometry(0.03, 0.032, 0.03, 10), 0, -0.245, 0), M.skin],
      ...(s === 0 ? [[at(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 14), 0, -0.248, 0), M.gold], [at(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 14).rotateX(Math.PI / 2), 0, -0.248, 0.034), M.gold]] : []),
    ]);
    joint(elbow, 0, -0.26, 0, [
      [at(box(0.07, 0.085, 0.028), 0, -0.04, 0), M.skin],
      ...[0, 1, 2, 3].map((f) => [at(new THREE.CapsuleGeometry(0.0085, 0.045, 3, 6), -0.025 + f * 0.0165, -0.105 + Math.abs(f - 1.5) * 0.006, 0.004), M.skin]),
      [at(new THREE.CapsuleGeometry(0.01, 0.035, 3, 6), side * -0.04, -0.05, 0.012, 0, 0, side * 0.6), M.skin],
    ]);
    return { out, fwd, elbow };
  });

  const pose = {}; // (his pose, written in place each frame: ./hero.js poseOf)
  return {
    group,
    update(p, t) {
      const o = poseOf(p.kind ?? 'disco', p.walkT ?? t, p.seed ?? 0.5, pose);
      const scale = p.heroScale ?? 1.03;
      root.position.set(p.x, (p.y ?? 0) + o.bob * scale, p.z);
      root.rotation.set(0, p.face ?? 0, 0);
      root.scale.setScalar(scale);
      pelvis.rotation.set(0, o.twist * 0.3, o.sway * 0.5);
      legs.forEach(({ hip, knee }, s) => {
        hip.rotation.set(-o.hip[s], 0, (s === 0 ? 1 : -1) * 0.04);
        knee.rotation.set(o.knee[s], 0, 0);
      });
      chest.rotation.set(o.lean, o.twist, o.sway, 'YZX');
      head.rotation.set(o.nod, 0, -o.sway * 0.5);
      arms.forEach(({ out, fwd, elbow }, s) => {
        out.rotation.set(0, 0, (s === 0 ? 1 : -1) * o.out[s]);
        fwd.rotation.set(-o.fwd[s], 0, 0);
        elbow.rotation.set(-o.elbow[s], 0, 0);
      });
    },
    dispose() {
      for (const x of own) x.dispose?.();
      own.length = 0;
    },
  };
}
