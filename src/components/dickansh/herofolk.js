// The party’s people: everyone at the mansion drawn at once, a part of the
// body a draw (every head one draw, every left-and-right forearm one), each
// person posed each frame from their dance (./hero.js poseOf). Who wears what
// is given; the marble dancers are all marble, head to foot.
//
// createFolk(rows, { coarse }) → { group, put(i, { x, z, face, kind }), update(t), dispose }
//   (`coarse`, for low detail: every body part in about half the triangles)
// rows: [{ x, z, face, kind, seed, shirt, legs, skin, hair, marble, belly,
//   shades, towel, tiger, hold: 'camera' | 'dhol' | 'mic' | 'flag' | null, y, scale, blob }]
// (a tiger: puli vesham, painted orange head to foot in black stripes, bare-armed)
// (a flag: a tall pole in the right hand and a big white flag waving from it,
// as the dancers either side of the carpet had them the night he came in)
// (face nought looks down +z; y lifts someone onto a stage)

import * as THREE from 'three';
import { poseOf } from './hero';

const SKIN = [0x8d5a3b, 0xa46a45, 0xb97c54, 0x7a4a2e, 0xc68d62, 0x6b3f26];
const SHIRT = [0xc81e2c, 0xe8b23a, 0x1f6f5c, 0x2a4fa8, 0xf2ede2, 0x7a2f8f, 0xd9631e, 0x2d8a8a, 0xff3fa4, 0x101010];
const LEGS = [0x1c2233, 0x3a2f28, 0x2b3a2e, 0x4a4f5c, 0xf2ede2, 0x101010];
const MARBLE = 0xece6dc;
const TIGER = 0xf08a1a;

// the tigers' stripes, in the crowd's one material: a black band round each
// part of a painted body, wavering, where its instance is marked
function paintStripes(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTiger;\nvarying float vTiger;\nvarying vec3 vPart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTiger = aTiger;\nvPart = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTiger;\nvarying vec3 vPart;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\nif (vTiger > 0.5) {\n  float band = fract(vPart.y * 11.0 + sin(vPart.x * 31.0 + vPart.z * 23.0) * 0.22);\n  diffuseColor.rgb *= mix(1.0, 0.06, smoothstep(0.66, 0.7, band) * smoothstep(0.94, 0.9, band));\n}',
      );
  };
  mat.customProgramCacheKey = () => 'folk-tiger';
}
const WAIST = 0.95;

function shapes(coarse = false) {
  const k = (n) => (coarse ? Math.max(4, Math.round(n * 0.6)) : n);
  const limb = (r0, r1, len) => new THREE.CylinderGeometry(r0, r1, len, k(10)).translate(0, -len / 2, 0);
  return {
    torso: new THREE.CapsuleGeometry(0.17, 0.3, k(4), k(12)).scale(1.12, 1, 0.72).translate(0, 0.27, 0),
    pelvis: new THREE.CapsuleGeometry(0.15, 0.08, k(4), k(12)).scale(1.05, 1, 0.75).translate(0, -0.02, 0),
    head: new THREE.SphereGeometry(0.11, k(16), k(12)).scale(0.95, 1.12, 1).translate(0, 0.05, 0),
    hair: new THREE.SphereGeometry(0.118, k(16), k(10), 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.98, 1.1, 1.02).rotateX(-0.35).translate(0, 0.07, -0.01),
    neck: new THREE.CylinderGeometry(0.05, 0.055, 0.12, k(8)).translate(0, -0.08, 0),
    upper: limb(0.055, 0.046, 0.29),
    fore: limb(0.044, 0.036, 0.26),
    hand: new THREE.SphereGeometry(0.045, k(8), k(6)).scale(0.8, 1.1, 0.6).translate(0, -0.03, 0),
    thigh: limb(0.085, 0.064, 0.43),
    shin: limb(0.06, 0.045, 0.42),
    shoe: new THREE.BoxGeometry(0.1, 0.07, 0.24).translate(0, -0.035, 0.05),
    shades: new THREE.BoxGeometry(0.2, 0.045, 0.03).translate(0, 0.07, 0.1),
    towel: new THREE.BoxGeometry(0.12, 0.5, 0.36).translate(0, -0.18, 0),
    camera: new THREE.BoxGeometry(0.16, 0.11, 0.1),
    lens: new THREE.CylinderGeometry(0.035, 0.04, 0.08, k(10)).rotateX(Math.PI / 2),
    dhol: new THREE.CylinderGeometry(0.2, 0.2, 0.5, k(14)).rotateZ(Math.PI / 2),
    mic: new THREE.CylinderGeometry(0.025, 0.015, 0.2, 8),
    pole: new THREE.CylinderGeometry(0.014, 0.014, 2.4, 6).translate(0, 1.1, 0),
    flag: new THREE.PlaneGeometry(1.1, 1.5, 6, 1).translate(0.56, 1.45, 0),
  };
}

// the soft dark on the ground under someone, as the light at a party falls
// from overhead (the spots, the ball): it stands them on the floor, the LED
// floor's lights too, where a shadow from a lamp could never show
function blobMap() {
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.min(1, Math.hypot(x + 0.5 - S / 2, y + 0.5 - S / 2) / (S / 2));
      const k = Math.min(1, Math.max(0, (d - 0.22) / 0.78)); // (dark right under them, soft to its edge)
      const a = Math.round(255 * (1 - k * k * (3 - 2 * k)));
      data.set([a, a, a, 255], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(data, S, S);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createFolk(rows, { coarse = false } = {}) {
  const n = rows.length;
  const geo = shapes(coarse);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  paintStripes(mat);
  const dark = new THREE.MeshStandardMaterial({ color: 0x15100d, roughness: 0.5 });
  const shiny = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.08, metalness: 0.6 });
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.95 });
  const camMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4, metalness: 0.4 });
  const dholMat = new THREE.MeshStandardMaterial({ color: 0xb3122e, roughness: 0.5 });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.85, side: THREE.DoubleSide });
  const group = new THREE.Group();
  const parts = [];
  // one draw for a part of everyone (or of everyone who has one)
  const part = (g, m, count) => {
    const im = new THREE.InstancedMesh(g, m, Math.max(1, count));
    im.count = count;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    group.add(im);
    parts.push(im);
    return im;
  };
  const people = rows.map((r, i) => ({
    ...r,
    i,
    kind: r.kind ?? 'disco',
    seed: r.seed ?? i * 1.37,
    face: r.face ?? 0,
    y: r.y ?? 0,
    scale: r.scale ?? 1,
  }));
  const with_ = (key, val) => people.filter((p) => (val ? p[key] === val : p[key]));
  const shaded = with_('shades');
  const toweled = with_('towel');
  const cams = with_('hold', 'camera');
  const dhols = with_('hold', 'dhol');
  const mics = with_('hold', 'mic');
  const flags = with_('hold', 'flag');
  const P = {
    torso: part(geo.torso, mat, n),
    pelvis: part(geo.pelvis, mat, n),
    head: part(geo.head, mat, n),
    neck: part(geo.neck, mat, n),
    hair: part(geo.hair, mat, n),
    upper: part(geo.upper, mat, n * 2),
    fore: part(geo.fore, mat, n * 2),
    hand: part(geo.hand, mat, n * 2),
    thigh: part(geo.thigh, mat, n * 2),
    shin: part(geo.shin, mat, n * 2),
    shoe: part(geo.shoe, dark, n * 2),
    shades: part(geo.shades, shiny, shaded.length),
    towel: part(geo.towel, towelMat, toweled.length),
    camera: part(geo.camera, camMat, cams.length),
    lens: part(geo.lens, camMat, cams.length),
    dhol: part(geo.dhol, dholMat, dhols.length),
    mic: part(geo.mic, shiny, mics.length),
    pole: part(geo.pole, camMat, flags.length),
    flag: part(geo.flag, flagMat, flags.length),
  };
  const c = new THREE.Color();
  const tint = (im, i, hex) => im.setColorAt(i, c.set(hex));
  // (every part in the crowd's material carries whether its instance is a tiger's)
  for (const im of parts) if (im.material === mat) im.geometry.setAttribute('aTiger', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, im.count)), 1));
  const stripe = (im, i) => (im.geometry.attributes.aTiger.array[i] = 1);
  for (const p of people) {
    const h = Math.floor(p.seed * 997) >>> 0;
    const paint = p.marble ? MARBLE : p.tiger ? TIGER : null;
    const skin = paint ?? p.skin ?? SKIN[h % SKIN.length];
    const shirt = paint ?? p.shirt ?? SHIRT[(h >>> 3) % SHIRT.length];
    const legs = paint ?? p.legs ?? LEGS[(h >>> 6) % LEGS.length];
    const hair = paint ?? p.hair ?? 0x17100c;
    if (p.tiger) {
      for (const key of ['torso', 'pelvis', 'head', 'neck', 'hair']) stripe(P[key], p.i);
      for (const s of [0, 1]) for (const key of ['upper', 'fore', 'hand', 'thigh', 'shin']) stripe(P[key], p.i * 2 + s);
    }
    tint(P.torso, p.i, shirt);
    tint(P.pelvis, p.i, legs);
    tint(P.head, p.i, skin);
    tint(P.neck, p.i, skin);
    tint(P.hair, p.i, hair);
    for (const s of [0, 1]) {
      tint(P.upper, p.i * 2 + s, p.short || p.tiger ? skin : shirt);
      tint(P.fore, p.i * 2 + s, skin);
      tint(P.hand, p.i * 2 + s, skin);
      tint(P.thigh, p.i * 2 + s, legs);
      tint(P.shin, p.i * 2 + s, legs);
    }
  }
  for (const im of parts) if (im.instanceColor) im.instanceColor.needsUpdate = true;

  // everyone's shadow underfoot, one draw (a row's `blob` sizes it when the row itself isn't drawn)
  const blobTex = blobMap();
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: blobTex, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, Math.max(1, n));
  blobs.count = n;
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  blobs.frustumCulled = false;
  group.add(blobs);
  const bm = new THREE.Matrix4();
  const bp = new THREE.Vector3();
  const bs = new THREE.Vector3();
  const bq = new THREE.Quaternion();
  const blob1 = (p) => {
    const r = 1.1 * (p.blob ?? p.scale);
    blobs.setMatrixAt(p.i, bm.compose(bp.set(p.x, p.y + 0.03, p.z), bq, bs.set(r, 1, r)));
  };

  // the joints, as matrices
  const root = new THREE.Matrix4();
  const torso = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const j = new THREE.Matrix4();
  const k = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3(1, 1, 1);
  const v = new THREE.Vector3();
  const belly = new THREE.Vector3(1.28, 1, 1.45);
  const at = (x, y, z) => tmp.makeTranslation(x, y, z);
  const rot = (x, y, z, order = 'XYZ') => tmp.makeRotationFromEuler(e.set(x, y, z, order));
  // where each person's extras sit in their parts' lists
  const indexIn = new Map();
  for (const [tag, list] of [['s', shaded], ['t', toweled], ['c', cams], ['d', dhols], ['m', mics], ['f', flags]]) list.forEach((p, i) => indexIn.set(`${tag}${p.i}`, i));

  const pose1 = (p, t) => {
    const o = poseOf(p.kind, p.walkT ?? t, p.seed);
    root.compose(v.set(p.x, p.y + o.bob * p.scale, p.z), q.setFromEuler(e.set(0, p.face, 0)), sc.setScalar(p.scale));
    // the hips and legs
    m.copy(root).multiply(at(0, WAIST, 0)).multiply(rot(0, o.twist * 0.3, o.sway * 0.5));
    P.pelvis.setMatrixAt(p.i, m);
    for (const s of [0, 1]) {
      const side = s === 0 ? 1 : -1;
      j.copy(root).multiply(at(side * 0.09, WAIST - 0.03, 0)).multiply(rot(-o.hip[s], 0, side * 0.04));
      P.thigh.setMatrixAt(p.i * 2 + s, j);
      k.copy(j).multiply(at(0, -0.43, 0)).multiply(rot(o.knee[s], 0, 0));
      P.shin.setMatrixAt(p.i * 2 + s, k);
      P.shoe.setMatrixAt(p.i * 2 + s, tmp.copy(k).multiply(at(0, -0.42, 0)));
    }
    // the body above the waist
    torso.copy(root).multiply(at(0, WAIST, 0)).multiply(rot(o.lean, o.twist, o.sway, 'YZX'));
    m.copy(torso);
    if (p.belly) m.scale(belly);
    P.torso.setMatrixAt(p.i, m);
    m.copy(torso).multiply(at(0, 0.66, 0)).multiply(rot(o.nod, 0, -o.sway * 0.5));
    P.head.setMatrixAt(p.i, m);
    P.neck.setMatrixAt(p.i, m);
    P.hair.setMatrixAt(p.i, m);
    if (p.shades) P.shades.setMatrixAt(indexIn.get(`s${p.i}`), m);
    for (const s of [0, 1]) {
      const side = s === 0 ? 1 : -1;
      j.copy(torso).multiply(at(side * (p.belly ? 0.25 : 0.2), 0.48, 0)).multiply(rot(0, 0, side * o.out[s])).multiply(rot(-o.fwd[s], 0, 0));
      P.upper.setMatrixAt(p.i * 2 + s, j);
      k.copy(j).multiply(at(0, -0.29, 0)).multiply(rot(-o.elbow[s], 0, 0));
      P.fore.setMatrixAt(p.i * 2 + s, k);
      k.multiply(at(0, -0.26, 0));
      P.hand.setMatrixAt(p.i * 2 + s, k);
      if (s === 1) {
        if (p.hold === 'camera') {
          const c0 = indexIn.get(`c${p.i}`);
          P.camera.setMatrixAt(c0, tmp.copy(k).multiply(at(0, -0.06, 0.04)));
          P.lens.setMatrixAt(c0, tmp.copy(k).multiply(at(0, -0.06, 0.12)));
        } else if (p.hold === 'mic') P.mic.setMatrixAt(indexIn.get(`m${p.i}`), tmp.copy(k).multiply(at(0, -0.02, 0.06)).multiply(rot(1.2, 0, 0)));
        else if (p.hold === 'flag') {
          // (held upright whatever the arm does, swung side to side; the cloth turns on its pole)
          const f0 = indexIn.get(`f${p.i}`);
          v.setFromMatrixPosition(k);
          j.copy(root).invert().multiply(tmp.makeTranslation(v.x, v.y, v.z));
          m.copy(root).multiply(at(j.elements[12], j.elements[13] - 0.6, j.elements[14])).multiply(rot(0, 0, Math.sin(t * 2.2 + p.seed) * 0.35));
          P.pole.setMatrixAt(f0, m);
          P.flag.setMatrixAt(f0, tmp.copy(m).multiply(rot(0, Math.sin(t * 3.1 + p.seed * 2) * 0.6, 0)));
        }
      }
    }
    if (p.towel) P.towel.setMatrixAt(indexIn.get(`t${p.i}`), tmp.copy(torso).multiply(at(-0.17, 0.5, 0)));
    if (p.hold === 'dhol') P.dhol.setMatrixAt(indexIn.get(`d${p.i}`), tmp.copy(torso).multiply(at(0, 0.12, 0.3)));
  };

  return {
    group,
    people,
    // move someone, or change their dance (the hero walking in, the flash mob)
    put(i, change) {
      Object.assign(people[i], change);
    },
    update(t) {
      for (const p of people) {
        pose1(p, t);
        blob1(p);
      }
      for (const im of parts) im.instanceMatrix.needsUpdate = true;
      blobs.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const g of Object.values(geo)) g.dispose();
      for (const x of [mat, dark, shiny, towelMat, camMat, dholMat, flagMat, blobGeo, blobMat, blobTex]) x.dispose();
      for (const im of parts) im.dispose();
      blobs.dispose();
    },
  };
}
