// The things at the party, each a builder that puts its still parts in the
// kit (./herokit.js, baked into a few draws) and hands back what moves:
// the disco ball and the mirrorball ceiling, the LED cubes, the giant disco
// mushrooms, the dancing tube men, the giant spinning shades, the golden
// dancing horse, the champagne tower, the award trophies, the karaoke and
// confession microphones, the heart arch and the proposal stage, the
// breakup bench, the rain-dance platform, the wedding mandap, the dosa
// station and the stalls beside it, the wind machine, the confetti cannons,
// the temple elephant and the DJ’s lift.
//
// Each: (kit, scene, at, …) → { update?(dt, t), … }

import * as THREE from 'three';
import { garland } from './mansion';
import { heartGeometry, neonSign } from './herokit';

const put = (obj, scene, p, ry = 0) => {
  obj.position.set(...p);
  obj.rotation.y = ry;
  scene.add(obj);
  return obj;
};
const hsl = new THREE.Color();

export function discoBall(kit, scene, [x, y, z], r = 1.6) {
  const mirror = kit.mat('mirror', { color: 0xffffff, metalness: 1, roughness: 0.12, flatShading: true, envMapIntensity: 2.2 });
  const ball = put(new THREE.Mesh(kit.keep(new THREE.IcosahedronGeometry(r, 4)), mirror), scene, [x, y, z]);
  kit.add('cyl', kit.mat('chain', { color: 0x888888, metalness: 1, roughness: 0.4 }), { p: [x, y + 8, z], s: [0.05, 16 - r * 2, 0.05] });
  return { ball, update: (dt) => (ball.rotation.y += dt * 0.6) };
}

// a ring of truss over the floor, small mirror balls hanging from it all round
export function mirrorCeiling(kit, scene, [x, y, z], radius = 10, count = 28) {
  const truss = kit.mat('truss', { color: 0x9aa0a8, metalness: 0.9, roughness: 0.35 });
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    kit.add('box', truss, { p: [x + Math.cos(a) * radius, y, z + Math.sin(a) * radius], r: [0, -a, 0], s: [0.35, 0.35, (Math.PI * 2 * radius) / 32 + 0.05] });
  }
  for (const s of [-1, 1]) for (const t of [-1, 1]) kit.add('box', truss, { p: [x + s * radius * 0.71, y / 2, z + t * radius * 0.71], s: [0.3, y, 0.3] });
  const mirror = kit.mat('mirror');
  const im = new THREE.InstancedMesh(kit.keep(new THREE.IcosahedronGeometry(0.45, 2)), mirror, count);
  const m = new THREE.Matrix4();
  const balls = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = radius * (i % 2 ? 0.92 : 0.6);
    const drop = 1.2 + (i % 3) * 0.9;
    balls.push([x + Math.cos(a) * r, y - drop, z + Math.sin(a) * r]);
    kit.add('cyl', kit.mat('chain'), { p: [x + Math.cos(a) * r, y - drop / 2, z + Math.sin(a) * r], s: [0.02, drop, 0.02] });
  }
  scene.add(im);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  return {
    update(dt, t) {
      balls.forEach((b, i) => im.setMatrixAt(i, m.compose(p.set(...b), q.setFromEuler(e.set(0, t * 0.8 + i, 0)), one)));
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

export function ledCubes(kit, scene, n, place) {
  const mat = kit.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const im = new THREE.InstancedMesh(kit.keep(new THREE.BoxGeometry(1, 1, 1)), mat, n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const spots = Array.from({ length: n }, (_, i) => place(i));
  scene.add(im);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  return {
    update(dt, t) {
      spots.forEach((c, i) => {
        p.set(c[0], c[1] + Math.sin(t * 0.8 + i) * 0.6, c[2]);
        q.setFromEuler(e.set(t * 0.7 + i, t * 0.9 + i * 2, 0));
        im.setMatrixAt(i, m.compose(p, q, s.setScalar(c[3] ?? 1.2)));
        hsl.setHSL((t * 0.08 + i * 0.13) % 1, 1, 0.55).multiplyScalar(2.6);
        im.setColorAt(i, hsl);
      });
      im.instanceMatrix.needsUpdate = true;
      im.instanceColor.needsUpdate = true;
    },
  };
}

// giant mushrooms with caps that glow, all pulsing to the one beat
export function discoMushrooms(kit, spots) {
  const stem = kit.mat('mushStem', { color: 0xf0e6d8, roughness: 0.6 });
  const cap = kit.glow('mushCap', 0xff2fa0, 1.6);
  const dots = kit.glow('mushDots', 0xfff1c4, 3);
  for (const [x, z, s] of spots) {
    kit.add('cyl', stem, { p: [x, 1.6 * s, z], s: [0.7 * s, 3.2 * s, 0.7 * s] });
    kit.add('half', cap, { p: [x, 3.1 * s, z], s: [3.6 * s, 2.2 * s, 3.6 * s] });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      kit.add('sphere', dots, { p: [x + Math.cos(a) * 1.25 * s, 3.65 * s, z + Math.sin(a) * 1.25 * s], s: 0.32 * s });
    }
  }
  return {
    update(dt, t) {
      const beat = Math.pow(Math.abs(Math.sin(t * Math.PI * 2.133)), 4);
      cap.color.setHSL((t * 0.05) % 1, 1, 0.5).multiplyScalar(1.2 + beat * 1.6);
    },
  };
}

// the inflatable men by the drive, flailing as the fans under them blow
export function tubeMen(kit, scene, spots) {
  const SEG = 9;
  const ARM = 4;
  const per = SEG + ARM * 2;
  const mat = kit.keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
  const im = new THREE.InstancedMesh(kit.keep(new THREE.CylinderGeometry(0.32, 0.32, 0.62, 10).translate(0, 0.31, 0)), mat, spots.length * per);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = [0xff2a2a, 0xffd21a, 0x22c3ff, 0x3aff6a, 0xff4fd8, 0xff8a00];
  const base = kit.mat('fanBox', { color: 0x222222, roughness: 0.6 });
  spots.forEach(([x, z], k) => {
    kit.add('box', base, { p: [x, 0.35, z], s: [1, 0.7, 1] });
    hsl.set(colors[k % colors.length]);
    for (let i = 0; i < per; i++) im.setColorAt(k * per + i, hsl);
  });
  scene.add(im);
  const m = new THREE.Matrix4();
  const step = new THREE.Matrix4();
  const arm = new THREE.Matrix4();
  const e = new THREE.Euler();
  return {
    update(dt, t) {
      spots.forEach(([x, z], k) => {
        m.makeTranslation(x, 0.7, z);
        let i = k * per;
        for (let s = 0; s < SEG; s++) {
          const bend = Math.sin(t * 5 + s * 0.7 + k * 2) * 0.16 + Math.sin(t * 2.3 + k) * 0.08;
          im.setMatrixAt(i++, m);
          step.makeRotationFromEuler(e.set(bend * 0.6, 0, bend));
          m.multiply(new THREE.Matrix4().makeTranslation(0, 0.6, 0)).multiply(step);
          if (s === SEG - 3) {
            for (const side of [-1, 1]) {
              arm.copy(m).multiply(new THREE.Matrix4().makeRotationZ(side * (1.3 + Math.sin(t * 7 + k + side) * 0.7)));
              for (let a = 0; a < ARM; a++) {
                im.setMatrixAt(i++, arm);
                arm.multiply(new THREE.Matrix4().makeTranslation(0, 0.55, 0)).multiply(new THREE.Matrix4().makeRotationZ(Math.sin(t * 9 + a + k) * 0.5));
              }
            }
          }
        }
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}

export function giantShades(kit, scene, at, size = 6) {
  const g = new THREE.Group();
  const frame = kit.mat('shadesFrame', { color: 0xffd23a, metalness: 1, roughness: 0.2 });
  const lens = kit.mat('shadesLens', { color: 0x111018, metalness: 0.8, roughness: 0.05 });
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(kit.keep(new THREE.CylinderGeometry(size * 0.22, size * 0.2, 0.2, 28).rotateX(Math.PI / 2).scale(1.25, 0.9, 1)), lens);
    l.position.x = s * size * 0.3;
    g.add(l);
    const rim = new THREE.Mesh(kit.keep(new THREE.TorusGeometry(size * 0.25, 0.12, 8, 32).scale(1.15, 0.85, 1)), frame);
    rim.position.x = s * size * 0.3;
    g.add(rim);
    const arm = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(0.15, 0.15, size * 0.6)), frame);
    arm.position.set(s * size * 0.58, size * 0.08, -size * 0.3);
    g.add(arm);
  }
  const bridge = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(size * 0.16, 0.14, 0.14)), frame);
  bridge.position.y = size * 0.08;
  g.add(bridge);
  put(g, scene, at);
  kit.add('cyl', frame, { p: [at[0], at[1] - size * 0.6, at[2]], s: [0.25, size * 0.8, 0.25] });
  return { update: (dt) => (g.rotation.y += dt * 0.9) };
}

// a golden horse on a plinth, prancing
export function dancingHorse(kit, scene, at) {
  const gold = kit.mat('gold', { color: 0xe6b04a, metalness: 1, roughness: 0.22 });
  kit.add('box', kit.mat('plinth', { color: 0x2a1410, roughness: 0.6 }), { p: [at[0], 0.8, at[2]], s: [4, 1.6, 2.4] });
  const horse = new THREE.Group();
  const part = (geo, p, r = [0, 0, 0]) => {
    const mesh = new THREE.Mesh(kit.keep(geo), gold);
    mesh.position.set(...p);
    mesh.rotation.set(...r);
    horse.add(mesh);
    return mesh;
  };
  part(new THREE.CapsuleGeometry(0.55, 1.4, 6, 14).rotateZ(Math.PI / 2), [0, 1.6, 0]);
  part(new THREE.CapsuleGeometry(0.28, 0.9, 4, 10), [0.95, 2.3, 0], [0, 0, -0.6]);
  part(new THREE.CapsuleGeometry(0.22, 0.55, 4, 10).rotateZ(Math.PI / 2), [1.45, 2.8, 0], [0, 0, -0.5]);
  part(new THREE.ConeGeometry(0.08, 0.25, 6), [1.25, 3.15, 0.12]);
  part(new THREE.ConeGeometry(0.08, 0.25, 6), [1.25, 3.15, -0.12]);
  part(new THREE.CapsuleGeometry(0.06, 0.9, 4, 8), [-1.15, 1.55, 0], [0, 0, 0.9]);
  const legs = [];
  for (const [lx, lz] of [
    [0.7, 0.3],
    [0.7, -0.3],
    [-0.7, 0.3],
    [-0.7, -0.3],
  ]) {
    const hip = new THREE.Group();
    hip.position.set(lx, 1.4, lz);
    horse.add(hip);
    const leg = new THREE.Mesh(kit.keep(new THREE.CylinderGeometry(0.11, 0.08, 1.1, 8).translate(0, -0.55, 0)), gold);
    hip.add(leg);
    legs.push(hip);
  }
  put(horse, scene, [at[0], 1.6, at[2]], at[3] ?? 0);
  return {
    update(dt, t) {
      const b = t * Math.PI * 2.133;
      horse.rotation.z = Math.sin(b / 2) * 0.12;
      horse.position.y = 1.6 + Math.abs(Math.sin(b / 2)) * 0.25;
      legs.forEach((l, i) => (l.rotation.z = Math.sin(b / 2 + (i < 2 ? 0 : Math.PI)) * 0.5));
    },
  };
}

export function champagneTower(kit, scene, [x, z]) {
  const glass = kit.mat('coupe', { color: 0xdff4ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.5 });
  const fizz = kit.glow('champagne', 0xffd77a, 1.3);
  kit.add('cyl', kit.mat('cloth', { color: 0xf8f4ea, roughness: 0.9 }), { p: [x, 0.5, z], s: [3.4, 1, 3.4] });
  const coupe = kit.keep(new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(0.14, 0), new THREE.Vector2(0.02, 0.03), new THREE.Vector2(0.02, 0.18), new THREE.Vector2(0.26, 0.26), new THREE.Vector2(0.3, 0.3)], 14));
  const levels = 6;
  for (let l = 0; l < levels; l++) {
    const n = levels - l;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const px = x + (i - (n - 1) / 2) * 0.5;
        const pz = z + (j - (n - 1) / 2) * 0.5;
        const py = 1 + l * 0.3;
        kit.addGeo(coupe, glass, { p: [px, py, pz] });
        kit.add('cyl', fizz, { p: [px, py + 0.24, pz], s: [0.42, 0.05, 0.42] });
      }
  }
  const bottle = kit.mat('bottle', { color: 0x123a22, roughness: 0.15, metalness: 0.3 });
  kit.add('cyl', bottle, { p: [x + 0.1, 3.3, z], r: [0, 0, 2.2], s: [0.22, 0.8, 0.22] });
  kit.add('cyl', kit.mat('foil', { color: 0xe8c45a, metalness: 1, roughness: 0.3 }), { p: [x - 0.25, 3.0, z], r: [0, 0, 2.2], s: [0.1, 0.3, 0.1] });
}

export function trophies(kit, scene, [x, z], ry = 0) {
  const gold = kit.mat('gold');
  kit.add('box', kit.mat('velvet', { color: 0x5a0610, roughness: 0.8 }), { p: [x, 0.5, z], r: [0, ry, 0], s: [6, 1, 1.6] });
  const cup = kit.keep(new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(0.3, 0), new THREE.Vector2(0.3, 0.12), new THREE.Vector2(0.07, 0.2), new THREE.Vector2(0.07, 0.55), new THREE.Vector2(0.32, 0.7), new THREE.Vector2(0.42, 1.1), new THREE.Vector2(0.44, 1.2)], 18));
  for (let i = 0; i < 5; i++) {
    const off = (i - 2) * 1.15;
    const s = i === 2 ? 1.5 : 1;
    kit.addGeo(cup, gold, { p: [x + Math.cos(ry) * off, 1, z - Math.sin(ry) * off], s });
    kit.add('sphere', gold, { p: [x + Math.cos(ry) * off, 1 + 1.35 * s, z - Math.sin(ry) * off], s: 0.3 * s });
  }
}

export function microphone(kit, scene, [x, z], h = 1.6, s = 1, y = 0) {
  const metal = kit.mat('micMetal', { color: 0x202020, metalness: 0.9, roughness: 0.3 });
  const grille = kit.mat('micGrille', { color: 0xc0c4cc, metalness: 1, roughness: 0.35 });
  kit.add('cyl', metal, { p: [x, y + 0.03 * s, z], s: [0.6 * s, 0.06 * s, 0.6 * s] });
  kit.add('cyl', metal, { p: [x, y + (h * s) / 2, z], s: [0.05 * s, h * s, 0.05 * s] });
  kit.add('cyl', metal, { p: [x, y + h * s + 0.12 * s, z], s: [0.09 * s, 0.3 * s, 0.09 * s] });
  kit.add('sphere', grille, { p: [x, y + h * s + 0.34 * s, z], s: 0.24 * s });
}

// a heart for an arch, strung with bulbs, the proposal stage under it
export function heartArch(kit, scene, [x, z], ry = 0) {
  const red = kit.glow('heartRed', 0xff1a3c, 1.5);
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 80; i++) {
    const t = (i / 80) * Math.PI * 2;
    // the heart curve, standing six metres high
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(new THREE.Vector3(hx * 0.2, hy * 0.2 + 3.6, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  g.add(new THREE.Mesh(kit.keep(new THREE.TubeGeometry(curve, 160, 0.16, 8, true)), red));
  g.add(kit.beads(curve.getSpacedPoints(60).map((p) => p.add(new THREE.Vector3(0, 0, 0.18))), [0xfff1c4, 0xffd0dc], 0.09, 3));
  put(g, scene, [x, 0, z], ry);
  const stage = kit.mat('stageWhite', { color: 0xf6f0ea, roughness: 0.5 });
  kit.add('cyl', stage, { p: [x, 0.3, z + 1.5], s: [7, 0.6, 7] });
  kit.add('cyl', kit.mat('petalCarpet', { color: 0xc8102e, roughness: 0.9 }), { p: [x, 0.62, z + 1.5], s: [5.4, 0.04, 5.4] });
  // the ring, in its box, open
  kit.add('box', kit.mat('velvet'), { p: [x + 0.6, 1.1, z + 1.5], s: [0.3, 0.2, 0.3] });
  kit.add('ring', kit.mat('gold'), { p: [x + 0.6, 1.3, z + 1.5], s: 0.3 });
  kit.add('sphere', kit.glow('diamond', 0xd8f4ff, 3), { p: [x + 0.6, 1.47, z + 1.5], s: 0.07 });
  microphone(kit, scene, [x - 1.4, z + 2.2], 1.6);
  return { at: new THREE.Vector3(x, 1.5, z + 1.5) };
}

export function heartsBalloons(kit, scene, spots) {
  const red = kit.mat('balloonRed', { color: 0xe0103a, roughness: 0.25, metalness: 0.1 });
  const geo = kit.keep(heartGeometry(1, 0.35));
  const hearts = spots.map(([x, y, z], i) => {
    const h = put(new THREE.Mesh(geo, red), scene, [x, y, z]);
    kit.add('cyl', kit.mat('string', { color: 0xffffff }), { p: [x, y / 2, z], s: [0.01, y, 0.01] });
    return { h, y, k: i };
  });
  return {
    update(dt, t) {
      for (const o of hearts) {
        o.h.position.y = o.y + Math.sin(t * 0.9 + o.k) * 0.15;
        o.h.rotation.y = Math.sin(t * 0.5 + o.k) * 0.6;
      }
    },
  };
}

export function breakupBench(kit, scene, [x, z], ry = 0) {
  const wood = kit.mat('benchWood', { color: 0x6a4a2e, roughness: 0.8 });
  const iron = kit.mat('iron', { color: 0x1a1a1a, roughness: 0.5, metalness: 0.6 });
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  for (let i = 0; i < 3; i++) kit.add('box', wood, { p: at(0, 0.5, -0.25 + i * 0.22), r: [0, ry, 0], s: [2.2, 0.06, 0.18] });
  for (let i = 0; i < 2; i++) kit.add('box', wood, { p: at(0, 0.8 + i * 0.22, -0.42), r: [0, ry, 0], s: [2.2, 0.16, 0.05] });
  for (const dx of [-0.95, 0.95]) kit.add('box', iron, { p: at(dx, 0.35, -0.1), r: [0, ry, 0], s: [0.08, 0.7, 0.7] });
  // the one street lamp, and its puddle of light
  kit.add('cyl', iron, { p: at(1.8, 2.2, -0.4), s: [0.12, 4.4, 0.12] });
  kit.add('box', iron, { p: at(1.4, 4.4, -0.4), r: [0, ry, 0], s: [0.9, 0.08, 0.08] });
  kit.add('cone', kit.glow('lampGlow', 0xfff0c0, 3), { p: at(1.0, 4.25, -0.4), s: [0.5, 0.35, 0.5] });
  const light = new THREE.PointLight(0xffe2a0, 10, 9, 1.6);
  light.position.set(...at(1.0, 3.9, -0.4));
  scene.add(light);
  return { rainAt: at(0, 0, 0) };
}

export function rainDance(kit, scene, [x, z]) {
  const deck = kit.mat('rainDeck', { color: 0x2a3a4a, roughness: 0.15, metalness: 0.3 });
  const pipe = kit.mat('pipe', { color: 0xb0b6be, metalness: 0.9, roughness: 0.3 });
  kit.add('cyl', deck, { p: [x, 0.2, z], s: [10, 0.4, 10] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    kit.add('cyl', pipe, { p: [x + Math.cos(a) * 4.5, 3.2, z + Math.sin(a) * 4.5], s: [0.14, 6.4, 0.14] });
  }
  kit.add('ring', pipe, { p: [x, 6.4, z], r: [Math.PI / 2, 0, 0], s: [9, 9, 2] });
  kit.add('box', pipe, { p: [x, 6.4, z], s: [9, 0.12, 0.12] });
  kit.add('box', pipe, { p: [x, 6.4, z], s: [0.12, 0.12, 9] });
}

export function mandap(kit, scene, [x, z], ry = 0) {
  const pillar = kit.mat('mandapPillar', { color: 0xf2d38a, metalness: 0.6, roughness: 0.35 });
  const cloth = kit.mat('mandapCloth', { color: 0xc8102e, roughness: 0.8, side: THREE.DoubleSide });
  const cream = kit.mat('mandapCream', { color: 0xfff4dc, roughness: 0.8, side: THREE.DoubleSide });
  kit.add('box', kit.mat('stageWhite'), { p: [x, 0.35, z], r: [0, ry, 0], s: [8, 0.7, 8] });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      kit.add('cyl', pillar, { p: [x + sx * 3.4, 3, z + sz * 3.4], s: [0.45, 4.6, 0.45] });
      kit.add('sphere', pillar, { p: [x + sx * 3.4, 5.4, z + sz * 3.4], s: 0.6 });
      scene.add(garland(kit, new THREE.Vector3(x + sx * 3.4, 5, z + sz * 3.4), new THREE.Vector3(x + sx * 3.4, 0.8, z + sz * 3.4), 0.1));
    }
  kit.add('box', cloth, { p: [x, 5.6, z], r: [0, ry, 0], s: [7.6, 0.3, 7.6] });
  kit.add('cone', cream, { p: [x, 6.6, z], r: [0, Math.PI / 4, 0], s: [10.4, 2, 10.4] });
  for (const [a, b] of [
    [
      [-3.4, -3.4],
      [3.4, -3.4],
    ],
    [
      [3.4, -3.4],
      [3.4, 3.4],
    ],
    [
      [3.4, 3.4],
      [-3.4, 3.4],
    ],
    [
      [-3.4, 3.4],
      [-3.4, -3.4],
    ],
  ])
    scene.add(garland(kit, new THREE.Vector3(x + a[0], 5.2, z + a[1]), new THREE.Vector3(x + b[0], 5.2, z + b[1]), 1));
  // the fire in the middle
  kit.add('box', kit.mat('brass'), { p: [x, 0.95, z], s: [0.9, 0.5, 0.9] });
  kit.add('cone', kit.glow('flame'), { p: [x, 1.5, z], s: [0.5, 0.8, 0.5] });
  const fire = new THREE.PointLight(0xff8a30, 12, 10, 1.6);
  fire.position.set(x, 2, z);
  scene.add(fire);
  return { update: (dt, t) => (fire.intensity = 10 + Math.sin(t * 13) * 2 + Math.sin(t * 7.3) * 2) };
}

// the dosa station: a counter, a tawa with dosas on it, the batter, the chutneys
export function dosaStation(kit, scene, [x, z], ry = 0) {
  const steel = kit.mat('steel', { color: 0xc8ccd2, metalness: 1, roughness: 0.3 });
  const tawa = kit.mat('tawa', { color: 0x151515, metalness: 0.6, roughness: 0.5 });
  const dosa = kit.mat('dosa', { color: 0xd99a3a, roughness: 0.7 });
  const counter = kit.mat('counter', { color: 0x7a0a14, roughness: 0.6 });
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  kit.add('box', counter, { p: at(0, 0.5, 0), r: [0, ry, 0], s: [6, 1, 1.6] });
  kit.add('box', steel, { p: at(0, 1.02, 0), r: [0, ry, 0], s: [6.1, 0.05, 1.7] });
  kit.add('cyl', tawa, { p: at(-1, 1.1, 0), s: [1.6, 0.08, 1.6] });
  for (let i = 0; i < 4; i++) kit.add('cone', dosa, { p: at(0.8 + i * 0.55, 1.2, 0.1), r: [0, ry, Math.PI / 2], s: [0.35, 1.1, 0.35] });
  for (const [dx, hex] of [
    [-2.5, 0xf2ede2],
    [-2.1, 0xd94a1e],
    [-1.7, 0x3a8a3a],
  ]) {
    kit.add('cyl', steel, { p: at(dx, 1.12, 0.45), s: [0.34, 0.14, 0.34] });
    kit.add('cyl', kit.mat(`chutney${hex}`, { color: hex, roughness: 0.6 }), { p: at(dx, 1.19, 0.45), s: [0.3, 0.02, 0.3] });
  }
  // the canopy over it
  for (const dx of [-3, 3]) kit.add('cyl', steel, { p: at(dx, 1.6, -0.7), s: [0.08, 3.2, 0.08] });
  kit.add('box', kit.mat('awning', { color: 0xffc21a, roughness: 0.7 }), { p: at(0, 3.25, -0.2), r: [0.25, ry, 0], s: [6.4, 0.1, 2], order: 'YXZ' });
  const sign = neonSign(kit, [{ text: 'LIVE DOSA', color: '#ffb020' }], { w: 4.4, h: 1.1, frame: '#ff3a3a' });
  put(sign, scene, at(0, 4.1, -0.6), ry);
  return { tawa: new THREE.Vector3(...at(-1, 1.2, 0)), cook: at(-1, 0, -0.9) };
}

// a stall beside it: filter coffee, or tender coconuts
export function stall(kit, scene, [x, z], ry, word, hex, what) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  kit.add('box', kit.mat(`stall${hex}`, { color: hex, roughness: 0.6 }), { p: at(0, 0.5, 0), r: [0, ry, 0], s: [3.2, 1, 1.4] });
  if (what === 'coffee') {
    const brass = kit.mat('brass');
    for (let i = 0; i < 5; i++) {
      kit.add('cyl', brass, { p: at(-1 + i * 0.5, 1.07, 0), s: [0.3, 0.12, 0.3] });
      kit.add('cyl', brass, { p: at(-1 + i * 0.5, 1.25, 0), s: [0.16, 0.3, 0.16] });
    }
  } else {
    const green = kit.mat('coconutGreen', { color: 0x5a8a2a, roughness: 0.6 });
    for (let i = 0; i < 12; i++) kit.add('sphere', green, { p: at(-1.2 + (i % 6) * 0.48, 1.2 + Math.floor(i / 6) * 0.38, (Math.floor(i / 6) - 0.5) * 0.3), s: 0.45 });
  }
  const sign = neonSign(kit, [{ text: word, color: '#7affd0' }], { w: 3.2, h: 0.8, frame: '#22c3ff' });
  put(sign, scene, at(0, 2.6, -0.5), ry);
  for (const dx of [-1.5, 1.5]) kit.add('cyl', kit.mat('steel'), { p: at(dx, 1.1, -0.6), s: [0.06, 2.2, 0.06] });
}

// a long table laid with banana leaves, a meal on each
export function bananaLeafTable(kit, [x, z], ry = 0, seats = 8) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  const len = seats * 1.1;
  kit.add('box', kit.mat('tableWood', { color: 0x5a3a22, roughness: 0.7 }), { p: at(0, 0.75, 0), r: [0, ry, 0], s: [len, 0.08, 1.4] });
  for (const dx of [-len / 2 + 0.3, len / 2 - 0.3]) for (const dz of [-0.55, 0.55]) kit.add('box', kit.mat('tableWood'), { p: at(dx, 0.37, dz), s: [0.1, 0.74, 0.1] });
  const leaf = kit.mat('bananaLeaf');
  const foods = [0xf2ede2, 0xe8b23a, 0xd94a1e, 0x7a4a1e, 0x3a8a3a];
  for (let i = 0; i < seats; i++)
    for (const side of [-0.35, 0.35]) {
      const dx = -len / 2 + 0.55 + i * 1.1;
      kit.add('box', leaf, { p: at(dx, 0.8, side), r: [0, ry, 0], s: [0.9, 0.01, 0.55] });
      foods.forEach((hex, k) => kit.add('sphere', kit.mat(`food${hex}`, { color: hex, roughness: 0.7 }), { p: at(dx - 0.3 + k * 0.15, 0.83, side + (k % 2 ? 0.1 : -0.08)), s: [0.12, 0.05, 0.12] }));
    }
}

export function windMachine(kit, scene, at, ry = 0) {
  const metal = kit.mat('fanMetal', { color: 0x2a2e34, metalness: 0.7, roughness: 0.4 });
  const cage = kit.mat('fanCage', { color: 0x9aa0a8, metalness: 1, roughness: 0.3 });
  kit.add('box', metal, { p: [at[0], 0.6, at[2]], r: [0, ry, 0], s: [1.6, 1.2, 1.2] });
  kit.add('cyl', metal, { p: [at[0], 1.6, at[2]], s: [0.15, 1.4, 0.15] });
  const head = new THREE.Group();
  head.add(new THREE.Mesh(kit.keep(new THREE.TorusGeometry(1.2, 0.06, 8, 40)), cage));
  const blades = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(0.3, 1.05, 0.04).translate(0, 0.55, 0)), metal);
    b.rotation.z = (i / 4) * Math.PI * 2;
    b.rotation.y = 0.35;
    blades.add(b);
  }
  head.add(blades);
  put(head, scene, [at[0], 2.5, at[2]], ry);
  return { update: (dt) => (blades.rotation.z += dt * 22) };
}

export function confettiCannon(kit, at, aim) {
  const metal = kit.mat('cannon', { color: 0x2a2a30, metalness: 0.8, roughness: 0.3 });
  const band = kit.mat('cannonBand', { color: 0xffd23a, metalness: 1, roughness: 0.3 });
  kit.add('box', metal, { p: [at[0], at[1] + 0.3, at[2]], s: [0.9, 0.6, 0.9] });
  kit.add('cyl', metal, { p: [at[0], at[1] + 1.2, at[2]], r: aim, s: [0.5, 1.6, 0.5] });
  kit.add('cyl', band, { p: [at[0], at[1] + 1.5, at[2]], r: aim, s: [0.56, 0.12, 0.56] });
}

// the temple elephant, in its gold caparison, by the gate
export function elephant(kit, [x, z], ry = 0) {
  const grey = kit.mat('elephant', { color: 0x6a6460, roughness: 0.85 });
  const gold = kit.mat('gold');
  const red = kit.mat('velvet');
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const at = (dx, y, dz) => [x + dx * c + dz * s, y, z - dx * s + dz * c];
  kit.add('sphere', grey, { p: at(0, 2.6, 0), s: [4.2, 3, 2.6] });
  kit.add('sphere', grey, { p: at(2.3, 3.4, 0), s: [1.9, 2, 1.8] });
  for (const dz of [-0.9, 0.9]) kit.add('sphere', grey, { p: at(2.0, 3.5, dz), r: [0, ry, 0], s: [0.3, 1.8, 1.3] });
  for (let i = 0; i < 5; i++) kit.add('cyl', grey, { p: at(3.1 + i * 0.12, 2.6 - i * 0.45, 0), s: [0.36 - i * 0.04, 0.55, 0.36 - i * 0.04] });
  for (const dz of [-0.25, 0.25]) kit.add('cone', kit.mat('tusk', { color: 0xf6f0e0 }), { p: at(2.9, 2.6, dz), r: [0, 0, -2.2], s: [0.12, 0.9, 0.12] });
  for (const dx of [-1.3, 1.3]) for (const dz of [-0.75, 0.75]) kit.add('cyl', grey, { p: at(dx, 0.75, dz), s: [0.75, 1.5, 0.75] });
  // the caparison on its face, and the cloth over its back
  kit.add('box', gold, { p: at(3.12, 3.5, 0), r: [0, ry, 0.15], s: [0.1, 1.4, 0.9] });
  kit.add('box', red, { p: at(0, 3.6, 0), r: [0, ry, 0], s: [2.4, 1.3, 2.75] });
  kit.add('box', gold, { p: at(0, 3.0, 0), r: [0, ry, 0], s: [2.5, 0.12, 2.8] });
}

// the DJ’s booth, on a lift that brings him up from under the stage
export function djBooth(kit, scene, at, ry) {
  const lift = new THREE.Group();
  const black = kit.mat('booth', { color: 0x0d0d10, roughness: 0.4 });
  const front = kit.glow('boothFront', 0x8a2be2, 2);
  const deck = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(3.4, 1.1, 1.2)), black);
  deck.position.y = 0.55;
  lift.add(deck);
  const face = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(3.2, 0.8)), front);
  face.position.set(0, 0.55, 0.61);
  lift.add(face);
  for (const dx of [-0.9, 0.9]) {
    const plate = new THREE.Mesh(kit.keep(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 24)), kit.mat('platter', { color: 0x333333, metalness: 0.8, roughness: 0.3 }));
    plate.position.set(dx, 1.13, 0);
    lift.add(plate);
  }
  put(lift, scene, at, ry);
  return { lift, base: at[1] };
}
