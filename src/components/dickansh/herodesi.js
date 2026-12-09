// The party dressed as a Telugu festival, the way a mass hero's fans dress a
// town for his film's first day: on the east lawn a cutout of the King
// (his title ./names.js's, read as the boards are painted) eleven and a half metres high, in a gold frame on a plinth that
// says whose fans' association put it up (in Telugu and English), garlanded
// in marigolds the size of fists, with a scaffold beside it and a pot on a
// boom over his head: on each drop the fans pour milk over him (the
// palabhishekam), two bars of it, down his face and his chest. Inside the
// gate, either side of the carpet, two gangireddu, the decorated bulls of
// Sankranti: white, in quilts of patchwork set with mirrors and fringed with
// pompoms, their horns painted in bands and capped in brass with bells,
// peacock feathers between them, nodding yes on every beat. Mango-leaf torans
// and marigolds strung round the dance floor on the mirror ceiling's posts
// and inside the gate; along the lawn either side of the carpet, akasha
// deepam glowing on bamboo poles, and paper lanterns strung between them.
// Everything still is baked in the party's kit (./herokit.js: a draw a
// material); the bulls' heads are an instanced draw a material.
//
// buildDesi(kit, scene, { detail, fx, models }) → { update(dt, t, cue, beat), dispose }
//   (`models`: Meshy's bull, ./herogen.js, in place of the one made in code once it's in)
//   (call it before kit.build(scene); `fx(spec)` is ./heroset.js's (its spark pool), `beat` ./beatclock.js's)
//   (on low detail its pieces in about half the segments, ./heroshapes.js pieces({ coarse }), but the
//   bulls, round on every tier: they stand by the carpet, seen close as you walk in)
// Its places are ./partywalk.js's DESI, so the walk goes round the same things.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadModel } from './herogen';
import { cutout, flatten } from './herokit';
import { makeFx } from './herofx';
import { catenary } from './signs';
import { GATE_AT } from './granbyplan';
import { DESI, scaffoldOf } from './partywalk';
import { along, drapeGeometry, drapeProfile, onCloth, painted, pieces, rod, taperTube } from './heroshapes';
import { nameOf, upper } from './names';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const frameAt = (x, z, yaw, y = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), V(1, 1, 1));
// a pieces() collector's parts, put into the kit where `W` puts them
const bake = (kit, done, W) => {
  for (const [mat, geo] of done) {
    kit.addGeo(geo.applyMatrix4(W), mat, {});
    geo.dispose();
  }
};
const BULL_LENGTH = 2.5; // metres, nose to tail: the stand-in's
const MARIGOLD = [0xff8a00, 0xff8a00, 0xffc21a];
const POMPOMS = [0xd8102e, 0xffd23a, 0x1f8a3a, 0x1f45c0, 0xff4fa8, 0xff8a00];

// the gangireddu's quilt: patches of bright cotton, each with a mirror and a border of stitches
const quilt = () =>
  painted(256, 256, (g, w) => {
    const cols = ['#d81e5b', '#ffb01a', '#1f8a4a', '#1f45c0', '#7a1fa8', '#e8401a', '#14a0a0', '#ffd23a'];
    const n = 4;
    const s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = cols[(i * 3 + j * 5) % cols.length];
        g.fillRect(i * s, j * s, s, s);
        g.strokeStyle = '#fff4d6';
        g.setLineDash?.([4, 4]);
        g.lineWidth = 3;
        g.strokeRect(i * s + 5, j * s + 5, s - 10, s - 10);
        g.fillStyle = (i + j) % 2 ? '#ffd23a' : '#ffffff';
        g.beginPath();
        g.moveTo(i * s + s / 2, j * s + 12);
        g.lineTo(i * s + s - 12, j * s + s / 2);
        g.lineTo(i * s + s / 2, j * s + s - 12);
        g.lineTo(i * s + 12, j * s + s / 2);
        g.fill();
      }
  });

// the plinth's flex: whose fans put him up
const flex = () =>
  painted(1024, 128, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#7a0a14');
    bg.addColorStop(0.5, '#c8102e');
    bg.addColorStop(1, '#7a0a14');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd23a';
    g.lineWidth = 6;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd23a';
    g.font = "800 50px 'Noto Sans Telugu', sans-serif";
    g.fillText(`${nameOf('kingTe')} అభిమాన సంఘం`, w / 2, h * 0.34);
    g.fillStyle = '#ffffff';
    g.font = "900 38px 'Arial Black', Impact, sans-serif";
    g.fillText(`${upper('king')} FANS ASSOCIATION · GRANBY CT`, w / 2, h * 0.76);
  });

// a gangireddu, still parts, its own space (forward +z, on the ground)
function bullBody(P, M) {
  const W = M.white;
  P.add(W, 'sphere', { p: [0, 1.12, 0], s: [0.5, 0.55, 1.0] });
  P.add(W, 'sphere', { p: [0, 1.15, 0.62], s: [0.5, 0.58, 0.5] });
  P.add(W, 'sphere', { p: [0, 1.12, -0.68], s: [0.46, 0.5, 0.5] });
  P.add(W, 'sphere', { p: [0, 1.6, 0.55], s: [0.27, 0.32, 0.32] });
  P.add(W, 'sphere', { p: [0, 1.32, 1.0], s: [0.27, 0.32, 0.42] });
  P.add(W, 'sphere', { p: [0, 0.86, 0.95], s: [0.08, 0.36, 0.36] });
  for (const s of [-1, 1])
    for (const [z0, z1] of [[0.68, 0.7], [-0.72, -0.78]]) {
      rod(P, W, [s * 0.27, 1.0, z0], [s * 0.27, 0.12, z1], 0.085);
      P.add(W, 'ball', { p: [s * 0.27, 0.5, (z0 + z1) / 2], s: 0.095 });
      P.add(M.dark, 'cyl', { p: [s * 0.27, 0.06, z1], s: [0.1, 0.12, 0.1] });
    }
  P.add(W, taperTube([[0, 1.4, -1.12], [0, 1.0, -1.25], [0, 0.55, -1.22]], 0.04, 0.025, 10, 6).geo);
  P.add(M.dark, 'cone', { p: [0, 0.45, -1.22], r: [Math.PI, 0, 0], s: [0.05, 0.2, 0.05] });
  // its quilt, sequinned, a gold band at each end; bells round its neck
  const at = drapeProfile({ rx: 0.6, ry: 0.62, y0: 1.3, arc: 1.75, hem: 0.72, flare: 0.06 });
  const [z0, z1] = [-1.05, 0.78];
  P.add(M.quilt, drapeGeometry(at, z0, z1, 32, 8));
  for (const z of [z0, z1]) P.add(M.gold, taperTube(Array.from({ length: 25 }, (_, i) => at(i / 24)).map((p) => [p.x + p.nx * 0.01, p.y + p.ny * 0.01, z]), 0.025, 0.025, 40, 5).geo);
  for (let row = 0; row < 8; row++) for (let k = 0; k < 6; k++) onCloth(P, M.mirror, at, 0.08 + row * 0.12, z0 + 0.18 + (k + (row % 2) * 0.5) * 0.27, 0.03);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    P.add(M.gold, 'ball', { p: [0.3 * Math.sin(a), 1.28 + 0.36 * Math.cos(a), 1.12 + 0.1 * (1 - Math.cos(a))], s: 0.045 });
  }
  return at;
}

// its head, its own space: the face, the painted horns capped in brass, peacock feathers between them
function bullHead(P, M) {
  const W = M.white;
  P.add(W, 'sphere', { p: [0, -0.1, 0.32], r: [0.45, 0, 0], s: [0.19, 0.2, 0.4] });
  P.add(W, 'sphere', { p: [0, 0.05, 0.08], s: [0.21, 0.2, 0.2] });
  P.add(M.muzzle, 'sphere', { p: [0, -0.3, 0.62], s: [0.15, 0.13, 0.15] });
  for (const s of [-1, 1]) {
    P.add(W, 'sphere', { p: [s * 0.25, 0.02, 0.1], r: [0, 0, s * 0.4], s: [0.16, 0.05, 0.08] });
    P.add(M.dark, 'ball', { p: [s * 0.16, 0.0, 0.28], s: 0.03 });
    const curve = new THREE.CatmullRomCurve3([V(s * 0.12, 0.12, 0.06), V(s * 0.2, 0.35, 0.04), V(s * 0.3, 0.55, 0), V(s * 0.33, 0.74, -0.02)]);
    [M.red, M.green, M.yellow].forEach((mat, k) => {
      const pts = Array.from({ length: 5 }, (_, i) => curve.getPointAt((k + i / 4) / 3).toArray());
      P.add(mat, taperTube(pts, lerp(0.07, 0.03, k / 3), lerp(0.07, 0.03, (k + 1) / 3), 6, 8).geo);
    });
    const tipAt = curve.getPointAt(1);
    along(P, M.gold, 'cone', tipAt.toArray(), curve.getTangentAt(1).toArray(), [0.04, 0.14, 0.04]);
    P.add(M.gold, 'ball', { p: [tipAt.x, tipAt.y - 0.08, tipAt.z + 0.02], s: 0.035 });
  }
  // the crown of peacock feathers, and the gold plate on its brow with a mirror in it
  for (let k = -3; k <= 3; k++) {
    const a = k * 0.2;
    const top = [Math.sin(a) * 0.42, 0.2 + Math.cos(a) * 0.62, 0.0];
    rod(P, M.green, [0, 0.18, 0.06], top, 0.012);
    P.add(M.peacock, 'disc', { p: top, s: [0.055, 0.075, 1] });
  }
  P.add(M.gold, 'disc', { p: [0, 0.08, 0.29], r: [-0.5, 0, 0], s: 0.1 });
  P.add(M.mirror, 'disc', { p: [0, 0.08, 0.3], r: [-0.5, 0, 0], s: 0.045 });
}

export function buildDesi(kit, scene, { detail = 'high', fx, models = false } = {}) {
  const low = detail === 'low';
  const fxScale = low ? 0.4 : detail === 'mid' ? 0.7 : 1;
  const keepTex = (t) => (t ? kit.keep(t) : null);
  const quiltTex = keepTex(quilt());
  const M = {
    white: kit.mat('bullWhite', { color: 0xf2eee6, roughness: 0.75 }),
    muzzle: kit.mat('bullMuzzle', { color: 0x9a8a84, roughness: 0.7 }),
    dark: kit.mat('bullDark', { color: 0x16110e, roughness: 0.5 }),
    gold: kit.mat('desiGold', { color: 0xffc94a, metalness: 0.9, roughness: 0.25, emissive: 0x6a3a00, emissiveIntensity: 0.55 }),
    mirror: kit.mat('desiMirror', { color: 0xf4f6ff, metalness: 1, roughness: 0.06, emissive: 0x9aa8c0, emissiveIntensity: 0.6, side: THREE.DoubleSide }),
    quilt: kit.mat('bullQuilt', { color: quiltTex ? 0xffffff : 0xd81e5b, map: quiltTex, roughness: 0.8, side: THREE.DoubleSide }),
    red: kit.mat('hornRed', { color: 0xd8102e, roughness: 0.4 }),
    green: kit.mat('hornGreen', { color: 0x1f8a3a, roughness: 0.4 }),
    yellow: kit.mat('hornYellow', { color: 0xffc21a, roughness: 0.4 }),
    peacock: kit.mat('bullPeacock', { color: 0x1aa6a0, emissive: 0x0a2a5a, emissiveIntensity: 0.6, roughness: 0.5, side: THREE.DoubleSide }),
    leaf: kit.mat('mangoLeaf', { color: 0x2f7a2a, roughness: 0.6, side: THREE.DoubleSide }),
    twine: kit.mat('twine', { color: 0xc99a4a }),
    bamboo: kit.mat('bamboo', { color: 0xc9a86a, roughness: 0.8 }),
    steel: kit.mat('scaffoldSteel', { color: 0x8a9098, metalness: 0.8, roughness: 0.4 }),
    plank: kit.mat('plank', { color: 0x7a5530, roughness: 0.9 }),
    plinth: kit.mat('cutoutPlinth', { color: 0x7a0a14, roughness: 0.6 }),
    board: kit.mat('cutoutBack', { color: 0x2a1c12, roughness: 0.9 }),
    man: kit.mat('fanSkin', { color: 0x7a4a2a, roughness: 0.7 }),
    shirt: kit.mat('fanShirt', { color: 0xffd23a, roughness: 0.8 }),
    lungi: kit.mat('fanLungi', { color: 0xf3eee2, roughness: 0.8 }),
  };
  const small = []; // marigolds, pompoms: [Vector3, hex]
  const big = []; // the cutout's garlands' flowers

  // ---- the gangireddu ----
  // (made in code, the stand-in until Meshy's bull is in, `models`: ./herogen.js)
  const standIn = new THREE.Group();
  standIn.name = 'bulls';
  scene.add(standIn);
  const bodies = [];
  const trim = []; // (its pompoms and its garland's flowers)
  const heads = DESI.bulls.map((b) => {
    const W = frameAt(b.x, b.z, b.face);
    kit.shade(b.x + Math.sin(b.face) * 0.2, b.z + Math.cos(b.face) * 0.2, 1.5, 2.9, b.face); // (its shadow on the lawn)
    const P = pieces(); // (round on every tier: they stand beside the carpet, seen close as you walk in)
    const at = bullBody(P, M);
    for (const [mat, geo] of P.done()) bodies.push([mat, geo.applyMatrix4(W)]);
    // pompoms along its quilt's hem, a garland of marigolds round its neck
    let k = 0;
    for (const s of [0, 1]) for (let z = -1.0; z <= 0.74; z += 0.12) trim.push([V(at(s).x * 1.04, 0.66, z).applyMatrix4(W), POMPOMS[k++ % POMPOMS.length]]);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      trim.push([V(0.34 * Math.sin(a), 1.36 + 0.4 * Math.cos(a), 1.02 + 0.14 * (1 - Math.cos(a))).applyMatrix4(W), MARIGOLD[i % 3]]);
    }
    const node = new THREE.Object3D();
    node.rotation.order = 'YXZ'; // (its nod about its own axis, after its turn)
    node.position.set(0, 1.42, 1.18).applyMatrix4(W);
    node.rotation.y = b.face;
    return node;
  });
  // (their bodies' plain materials in a few draws, as the kit's are: ./herokit.js flatten())
  const byMat = new Map();
  for (const [mat, geo] of bodies) byMat.set(mat, [...(byMat.get(mat) ?? []), geo]);
  for (const [mat, geo] of flatten([...byMat].map(([mat, geos]) => [mat, mergeGeometries(geos, false)]), { exact: !low, keep: kit.keep })) {
    const mesh = new THREE.Mesh(kit.keep(geo), mat);
    mesh.matrixAutoUpdate = false;
    standIn.add(mesh);
  }
  for (const geos of byMat.values()) for (const g of geos) g.dispose();
  standIn.add(kit.beads(trim.map(([p]) => p), trim.map(([, h]) => h), 0.085));
  const headParts = pieces(); // (and their heads)
  bullHead(headParts, M);
  // (their plain materials in a few draws, as the kit's are: ./herokit.js flatten())
  const headMeshes = flatten(headParts.done(), { exact: !low, keep: kit.keep }).map(([mat, geo]) => {
    const im = new THREE.InstancedMesh(geo, mat, heads.length);
    scene.add(im);
    return im;
  });

  // Meshy's bull in their places once it's in, the stand-in put away (its head no longer nods)
  let real = null;
  let gone = false;
  if (models)
    loadModel('party-bull', { detail, length: BULL_LENGTH }).then((got) => {
      if (!got || gone) return got?.geometry.dispose();
      real = new THREE.InstancedMesh(got.geometry, got.material, DESI.bulls.length);
      real.name = 'bulls (Meshy)';
      DESI.bulls.forEach((b, i) => real.setMatrixAt(i, frameAt(b.x, b.z, b.face)));
      scene.add(real);
      standIn.visible = false;
      for (const im of headMeshes) im.visible = false;
    });

  // ---- the King's cutout, its plinth, its frame, its garlands, its scaffold ----
  const c = DESI.cutout;
  const CW = frameAt(c.x, c.z, c.face);
  const mid = c.base + c.h / 2;
  const headY = mid + 0.312 * c.h; // (where his head is on the board: ./herokit.js drawHero's)
  const shoulder = { x: 0.293 * c.w, y: mid + 0.21 * c.h };
  const opts = { top: `JAI ${upper('nick')} · MASS JATHARA`, name: upper('king'), sub: `${nameOf('kingTe')} · 1ST DAY 1ST SHOW`, w: c.w, h: c.h, sword: true, gesture: true, ray: '#7a1fd8' };
  let board;
  try {
    board = cutout(kit, opts);
  } catch {
    board = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(c.w, c.h)), kit.mat('cutoutPlain', { color: 0xff7a1e, roughness: 0.6 }));
  }
  board.position.set(0, mid, 0.03).applyMatrix4(CW);
  board.rotation.y = c.face;
  scene.add(board);
  const flexTex = keepTex(flex());
  if (flexTex) {
    const f = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(c.w + 0.6, c.base - 0.1)), kit.keep(new THREE.MeshStandardMaterial({ map: flexTex, emissive: 0xffffff, emissiveMap: flexTex, emissiveIntensity: 0.4, roughness: 0.6 })));
    f.position.set(0, c.base / 2, 0.61).applyMatrix4(CW);
    f.rotation.y = c.face;
    scene.add(f);
  }
  {
    const P = pieces({ coarse: low });
    P.add(M.plinth, 'box', { p: [0, c.base / 2, -0.1], s: [c.w + 0.8, c.base, 1.4] });
    P.add(M.gold, 'box', { p: [0, c.base - 0.03, 0.6], s: [c.w + 0.82, 0.07, 0.04] });
    P.add(M.board, 'box', { p: [0, mid, -0.06], s: [c.w + 0.24, c.h + 0.24, 0.08] });
    for (const s of [-1, 1]) {
      P.add(M.gold, 'box', { p: [0, mid + s * (c.h / 2 + 0.08), 0.05], s: [c.w + 0.34, 0.16, 0.08] });
      P.add(M.gold, 'box', { p: [s * (c.w / 2 + 0.08), mid, 0.05], s: [0.16, c.h + 0.34, 0.08] });
      rod(P, M.steel, [s * c.w * 0.3, 0, -2.4], [s * c.w * 0.3, mid + c.h * 0.25, -0.12], 0.06); // (its props behind)
    }
    bake(kit, P.done(), CW);
  }
  // the garlands: a great loop from his shoulders, roses and jasmine inside it, swags along the top
  const strand = (list, a, b, sag, bulge, r, hexes) => {
    const n = Math.max(6, Math.round(a.distanceTo(b) * (1 + (sag * 2.4) / a.distanceTo(b)) / (r * 1.7)));
    catenary(a, b, sag, n).forEach((p, i) => {
      const k = i / n;
      list.push([V(p.x, p.y, p.z + bulge * 4 * k * (1 - k)).applyMatrix4(CW), hexes[i % hexes.length]]);
    });
  };
  strand(big, V(-shoulder.x, shoulder.y, 0.3), V(shoulder.x, shoulder.y, 0.3), 3.4, 0.45, 0.17, [0xff8a00, 0xff8a00, 0xffc21a, 0xff8a00, 0xff8a00, 0xf6f1e6]);
  strand(big, V(-shoulder.x + 0.3, shoulder.y - 0.1, 0.28), V(shoulder.x - 0.3, shoulder.y - 0.1, 0.28), 2.7, 0.35, 0.15, [0xc8102e, 0xf6f1e6]);
  for (let k = 0; k < 3; k++) strand(big, V(-c.w / 2 + (k * c.w) / 3, c.base + c.h + 0.1, 0.2), V(-c.w / 2 + ((k + 1) * c.w) / 3, c.base + c.h + 0.1, 0.2), 0.75, 0.1, 0.12, MARIGOLD);
  for (const s of [-1, 1]) for (let y = c.base + 0.4, k = 0; y < c.base + c.h; y += 0.26, k++) big.push([V(s * (c.w / 2 + 0.2), y, 0.14).applyMatrix4(CW), MARIGOLD[k % 3]]);

  // the scaffold beside him: a tower of pipes, a ladder, a platform with a fan on it, a boom over his head and the pot
  const sc = scaffoldOf(c);
  const SW = frameAt(sc.x, sc.z, c.face);
  {
    const P = pieces({ coarse: low });
    const top = sc.top;
    for (const x of [-0.7, 0.7]) for (const z of [-0.7, 0.7]) rod(P, M.steel, [x, 0, z], [x, top + 1.1, z], 0.035);
    for (let y = 1.8; y < top; y += 1.8)
      for (const s of [-1, 1]) {
        rod(P, M.steel, [-0.7, y, s * 0.7], [0.7, y, s * 0.7], 0.03);
        rod(P, M.steel, [s * 0.7, y, -0.7], [s * 0.7, y, 0.7], 0.03);
        rod(P, M.steel, [s * 0.7, y - 1.8, -0.7], [s * 0.7, y, 0.7], 0.025);
      }
    P.add(M.plank, 'box', { p: [0, top, 0], s: [1.6, 0.08, 1.6] });
    for (const s of [-1, 1]) {
      rod(P, M.steel, [-0.7, top + 1.0, s * 0.7], [0.7, top + 1.0, s * 0.7], 0.03);
      rod(P, M.plank, [s * 0.25, 0, 0.8], [s * 0.25, top, 0.8], 0.035);
    }
    for (let y = 0.3; y < top; y += 0.3) rod(P, M.plank, [-0.25, y, 0.8], [0.25, y, 0.8], 0.022);
    // (the boom, from the platform out over his head; the pot on its rope, tipped)
    const reachX = -(c.w / 2 + 1.2) + 0.3; // (his head's x, from the scaffold)
    const boomY = top + 0.9;
    const potZ = 0.6 - 0.5; // (in front of the board: the scaffold stands half a metre out)
    rod(P, M.steel, [-0.7, boomY, 0.1], [reachX, boomY, potZ], 0.045);
    rod(P, M.steel, [-0.7, top + 0.1, 0.1], [reachX * 0.45, boomY, potZ * 0.5], 0.03);
    rod(P, M.twine, [reachX, boomY, potZ], [reachX, headY + 1.45, potZ], 0.012);
    P.add(M.gold, 'sphere', { p: [reachX, headY + 1.3, potZ], r: [0, 0, 0.7], s: [0.26, 0.22, 0.26] });
    rod(P, M.gold, [reachX, headY + 1.3, potZ], [reachX - 0.26, headY + 1.2, potZ], 0.08);
    // a fan up on the platform, hauling on the rope, a yellow shirt for his hero
    rod(P, M.lungi, [0.1, top, 0], [0.1, top + 0.8, 0], 0.14);
    rod(P, M.shirt, [0.1, top + 0.8, 0], [0.1, top + 1.35, 0], 0.17);
    P.add(M.man, 'ball', { p: [0.1, top + 1.56, 0], s: 0.12 });
    rod(P, M.man, [0.0, top + 1.25, 0], [-0.55, top + 1.55, 0.05], 0.045);
    rod(P, M.man, [0.2, top + 1.25, 0], [-0.5, top + 1.4, 0.1], 0.045);
    bake(kit, P.done(), SW);
  }
  // the milk, poured from the pot over his head and down him
  const n = (k) => Math.round(2 * k * fxScale); // (twice what it was: the owner wants it everywhere)
  const own = [];
  const addFx = fx ?? ((spec) => {
    const o = makeFx(spec);
    own.push(o);
    scene.add(o.points);
    return o;
  });
  const normal = V(Math.sin(c.face), 0, Math.cos(c.face));
  const spout = V(0.02, headY + 1.17, 0.6).applyMatrix4(CW); // (the pot's lip: the scaffold's boom holds it there)
  const pour = addFx({ count: n(480), kind: 'fountain', shape: 'glow', size: 0.13, from: () => spout.toArray(), color: (i) => (i % 3 ? 0xfffdf4 : 0xf1e6cc), life: 1.5, rate: 1.3, wind: normal.clone().multiplyScalar(-0.8).toArray(), glow: 1.05, seed: 120 });
  const drip = addFx({ count: n(300), kind: 'fall', shape: 'glow', size: 0.1, from: () => [0, 0, 0], color: (i) => (i % 2 ? 0xfaf6ec : 0xffffff), box: [1.3, headY - c.base - 0.6, 0.04], rate: 2.6, glow: 1, seed: 121 });
  drip.points.position.copy(V(0, c.base + 0.1, 0.16).applyMatrix4(CW));
  drip.points.rotation.y = c.face;
  pour.points.visible = drip.points.visible = false;

  // ---- torans and marigolds: round the floor on the mirror ceiling's posts, and inside the gate ----
  const toranLine = (a, b, sag) => {
    const pts = catenary(a, b, sag, Math.max(8, Math.round(a.distanceTo(b) / 0.3)));
    kit.addGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.018, 5, false), M.twine, {});
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
    pts.slice(1, -1).forEach((p, i) => {
      if (i % 4 === 2) small.push([V(p.x, p.y - 0.12, p.z), MARIGOLD[i % 3]]);
      else kit.add('cone', M.leaf, { p: [p.x, p.y - 0.28, p.z], r: [Math.PI, yaw, 0], order: 'YXZ', s: [0.16, 0.5, 0.03] });
    });
    // (and a string of marigolds swagged under it)
    catenary(V(a.x, a.y - 0.6, a.z), V(b.x, b.y - 0.6, b.z), sag * 1.3, Math.round(a.distanceTo(b) / 0.2)).forEach((p, i) => small.push([p, MARIGOLD[i % 3]]));
  };
  for (const s of [-1, 1]) toranLine(V(s * 10.4, 5.0, 2), V(s * 10.4, 5.0, 14), 0.9);
  for (const z of [2, 14]) toranLine(V(-10.4, 5.4, z), V(10.4, 5.4, z), 1.6);
  toranLine(V(-4, 6.1, GATE_AT - 0.7), V(4, 6.1, GATE_AT - 0.7), 0.3);
  for (let x = -3.6; x <= 3.61; x += 0.45) for (let y = 6.15, k = 0; y > 5.0 + 0.3 * Math.cos(x); y -= 0.16, k++) small.push([V(x, y, GATE_AT - 0.72), MARIGOLD[k % 3]]);

  // ---- akasha deepam on bamboo poles, paper lanterns strung between them ----
  const lanterns = [kit.glow('lanternSaffron', 0xff8a1e, 2.4), kit.glow('lanternPink', 0xff4f9a, 2.2), kit.glow('lanternYellow', 0xffd23a, 2.2)];
  const lampGlow = kit.glow('akashaDeepam', 0xffb347, 3.2);
  for (const [x, z] of DESI.poles) {
    kit.add('cyl', M.bamboo, { p: [x, 3.1, z], s: [0.12, 6.2, 0.12] });
    kit.add('sphere', lampGlow, { p: [x, 6.45, z], s: 0.24 });
    for (const y of [6.28, 6.62]) kit.add('ring', M.gold, { p: [x, y, z], r: [Math.PI / 2, 0, 0], s: 0.44 });
    for (let k = 0; k < 4; k++) kit.add('cyl', M.gold, { p: [x + Math.sin((k * TAU) / 4) * 0.22, 6.45, z + Math.cos((k * TAU) / 4) * 0.22], s: [0.015, 0.36, 0.015] });
    kit.add('cone', M.red, { p: [x, 6.82, z], s: [0.32, 0.26, 0.32] });
  }
  if (!low)
    for (const x of [16, -16]) {
      const poles = DESI.poles.filter(([px]) => px === x).sort((p, q) => p[1] - q[1]);
      for (let i = 0; i + 1 < poles.length; i++) {
        const a = V(x, 5.1, poles[i][1]);
        const b = V(x, 5.1, poles[i + 1][1]);
        const pts = catenary(a, b, 0.7, 24);
        kit.addGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.014, 4, false), M.twine, {});
        for (let k = 1; k <= 3; k++) {
          const p = pts[k * 6];
          kit.add('sphere', lanterns[(i + k) % 3], { p: [p.x, p.y - 0.42, p.z], s: [0.36, 0.46, 0.36] });
          for (const dy of [-0.1, -0.74]) kit.add('cyl', M.red, { p: [p.x, p.y + dy, p.z], s: [0.15, 0.06, 0.15] });
          kit.add('cone', M.gold, { p: [p.x, p.y - 0.9, p.z], r: [Math.PI, 0, 0], s: [0.05, 0.22, 0.05] });
          kit.add('cyl', M.twine, { p: [p.x, p.y - 0.05, p.z], s: [0.01, 0.1, 0.01] });
        }
      }
    }

  scene.add(kit.beads(small.map(([p]) => p), small.map(([, h]) => h), 0.085));
  scene.add(kit.beads(big.map(([p]) => p), big.map(([, h]) => h), 0.16));

  const quiet = (t) => {
    const beat = (t * 128) / 60;
    return { bpm: 128, beat, phase: beat % 1, hit: Math.max(0, 1 - (beat % 1) * 3), drop: false };
  };
  const m = new THREE.Matrix4();
  let wasDrop = false;
  let pourUntil = -1;
  const update = (dt, t, cue, beat) => {
    const b = beat ?? quiet(t);
    const party = !cue || cue.phase === 'party';
    const drop = party && !!b.drop;
    // the milk: two bars of it from the top of each drop
    if (drop && !wasDrop) pourUntil = t + (8 * 60) / clamp(b.bpm || 128, 60, 200);
    wasDrop = drop;
    pour.points.visible = drip.points.visible = party && t < pourUntil;
    // the bulls nod yes on the beat, and lean their heads to the bar
    heads.forEach((node, i) => {
      const hit = clamp(b.hit ?? 0, 0, 1);
      node.rotation.set(0.04 * Math.sin(t * 1.3 + i) + 0.2 * hit ** 1.5, DESI.bulls[i].face, 0.07 * Math.sin((Math.PI * (b.beat ?? t * 2)) / 2 + i * Math.PI));
      node.updateMatrix();
      m.copy(node.matrix);
      for (const im of headMeshes) im.setMatrixAt(i, m);
    });
    for (const im of headMeshes) im.instanceMatrix.needsUpdate = true;
    for (const o of own) o.uniforms.time.value = t;
  };
  update(0, 0);

  return {
    update,
    dispose() {
      gone = true;
      scene.remove(standIn);
      if (real) {
        scene.remove(real);
        real.geometry.dispose();
        real.dispose();
      }
      for (const im of headMeshes) {
        scene.remove(im);
        im.geometry.dispose();
        im.dispose();
      }
      for (const o of own) o.dispose();
    },
  };
}
