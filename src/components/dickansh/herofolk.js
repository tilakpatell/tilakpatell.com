// The party’s people: everyone at the mansion drawn at once, a part of the
// body a draw (every head one draw, every left-and-right forearm one), each
// person posed each frame from their dance (./hero.js poseOf). Who wears what
// is given; the marble dancers are all marble, head to foot.
//
// createFolk(rows, { coarse }) → { group, put(i, { x, z, face, kind }), update(t), dispose }
//   (`coarse`, for low detail: every body part in about half the triangles)
// rows: [{ x, z, face, kind, seed, shirt, legs, skin, hair, marble, belly,
//   shades, towel, tiger, hold: 'camera' | 'dhol' | 'mic' | 'flag' | null, y, scale, blob,
//   dress, drawn }]
// (`drawn: false`: a row someone else draws, the Meshy crowd (./herocrowd.js);
// it keeps its place, its dance and its shadow underfoot here, and no body)
// (a dress, ./herodress.js: what they wear as the birthday video has the
// people round him: a lehenga's flared skirt, a saree's and its pallu, a
// kurta's or a sherwani's tail, in silk with a border at the hem and gold
// butas; a veil, a bun or a braid with jasmine, gold at the neck and the
// waist, a drummer's strap. Each a draw for everyone who wears one.)
// (a tiger: puli vesham, painted orange head to foot in black stripes, bare-armed)
// (a flag: a tall pole in the right hand and a big white flag waving from it,
// as the dancers either side of the carpet had them the night he came in)
// (face nought looks down +z; y lifts someone onto a stage)

import * as THREE from 'three';
import { dressRow } from './herodress';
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
    dhol: new THREE.CylinderGeometry(0.21, 0.21, 0.56, k(16)).rotateZ(Math.PI / 2),
    mic: new THREE.CylinderGeometry(0.025, 0.015, 0.2, 8),
    pole: new THREE.CylinderGeometry(0.014, 0.014, 2.4, 6).translate(0, 1.1, 0),
    flag: new THREE.PlaneGeometry(1.1, 1.5, 6, 1).translate(0.56, 1.45, 0),
    // the skirts, a metre long from the waist (each scaled to its own length and reach)
    // (a lehenga sits at the hip, then falls in flared panels, a ripple at each seam;
    // a saree's and a kurta's hang nearly straight)
    bell: skirt((t) => 0.165 + 0.045 * Math.min(1, t / 0.18) + 0.36 * t ** 1.7, k(28), k(12), 14, 0.035),
    tube: skirt((t) => 0.165 + 0.09 * t, k(18), k(6)),
    pallu: new THREE.BoxGeometry(0.24, 0.7, 0.012),
    veil: new THREE.CylinderGeometry(0.15, 0.3, 0.8, k(14), 1, true, Math.PI / 2, Math.PI).translate(0, -0.22, -0.02),
    bun: new THREE.SphereGeometry(0.062, k(10), k(8)).translate(0, 0.07, -0.12),
    braid: new THREE.CylinderGeometry(0.032, 0.016, 0.56, k(8)).translate(0, -0.28, 0),
    jasmine: new THREE.CylinderGeometry(0.024, 0.024, 0.3, k(8)).translate(0.022, -0.15, 0.006),
    necklace: new THREE.TorusGeometry(0.1, 0.013, k(6), k(18)).rotateX(Math.PI / 2),
    belt: new THREE.TorusGeometry(0.178, 0.02, k(6), k(22)).rotateX(Math.PI / 2),
    strap: new THREE.BoxGeometry(0.055, 0.66, 0.02),
  };
}

// a skirt: its profile turned round, `r(t)` its radius t of the way from the waist to the hem
// (`ripple`: how many folds round it, and how deep at the hem, in metres)
function skirt(r, around, down, folds = 0, depth = 0) {
  const pts = [];
  for (let i = 0; i <= down; i++) pts.push(new THREE.Vector2(r(i / down), -i / down));
  const g = new THREE.LatheGeometry(pts, around);
  if (folds) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const t = -pos.getY(i);
      const a = Math.atan2(x, z);
      const k = 1 + (depth * t * t * Math.sin(a * folds)) / Math.max(0.1, Math.hypot(x, z));
      pos.setXYZ(i, x * k, pos.getY(i), z * k);
    }
    g.computeVertexNormals();
  }
  return g;
}

// silk: each instance's own colour, a border of another at the hem (a skirt,
// down its length: v) or along both long edges (a pallu: u), thin gold lines
// either side of it, and gold butas over the body where its instance says
function silk(mode) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aBorder;\nattribute float aButa;\nvarying vec3 vBorder;\nvarying float vButa;\nvarying vec2 vSilk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBorder = aBorder;\nvButa = aButa;\nvSilk = uv;');
    const edge = mode === 'hem' ? '1.0 - vSilk.y' : 'min(vSilk.x, 1.0 - vSilk.x)';
    const band = mode === 'hem' ? '0.16' : '0.2';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBorder;\nvarying float vButa;\nvarying vec2 vSilk;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float e = ${edge};
  vec3 gold = vec3(0.89, 0.66, 0.2);
  // (the pleats, a soft fall of light and dark round the skirt)
  diffuseColor.rgb *= 0.9 + 0.1 * sin(vSilk.x * 6.2832 * 18.0);
  if (vButa > 0.5 && e > ${band} + 0.03) {
    vec2 c = vec2(vSilk.x * 34.0, vSilk.y * 11.0);
    c.x += step(1.0, mod(floor(c.y), 2.0)) * 0.5;
    vec2 f = fract(c) - 0.5;
    float d = length(f * vec2(1.0, 1.5) + vec2(0.0, f.x * 0.6));
    diffuseColor.rgb = mix(diffuseColor.rgb, gold, smoothstep(0.24, 0.18, d));
  }
  if (e < ${band}) diffuseColor.rgb = vBorder;
  float line = abs(e - ${band});
  diffuseColor.rgb = mix(diffuseColor.rgb, gold, smoothstep(0.018, 0.008, line) + step(e, 0.02));
}`,
      );
  };
  mat.customProgramCacheKey = () => `folk-silk-${mode}`;
  return mat;
}

// the dhol's barrel: dark wood laced end to end with pale rope in a zigzag
export function ropeMap() {
  const W = 128;
  const H = 64;
  const data = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      const tri = Math.abs(((u * 10) % 2) - 1);
      const rope = Math.abs(v - (0.1 + 0.8 * tri)) < 0.045 || v < 0.07 || v > 0.93;
      const grain = 0.85 + 0.15 * Math.sin(u * 90 + Math.sin(v * 7) * 3);
      const c = rope ? [222, 205, 168] : [Math.round(122 * grain), Math.round(70 * grain), Math.round(34 * grain)];
      data.set([...c, 255], (y * W + x) * 4);
    }
  const t = new THREE.DataTexture(data, W, H);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// the flags: white, a gold border and a gold fringe along the fly
export function flagMap() {
  const S = 64;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const edge = Math.min(x, y, S - 1 - y);
      const fringe = x > S - 6 && (y >> 1) % 2 === 0;
      const gold = (edge >= 2 && edge < 5) || fringe;
      data.set(gold ? [226, 177, 60, 255] : [251, 248, 242, 255], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(data, S, S);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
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
  const rope = ropeMap();
  const flagTex = flagMap();
  const dholMat = new THREE.MeshStandardMaterial({ map: rope, roughness: 0.6 });
  const dholHead = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.8 });
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.85, side: THREE.DoubleSide });
  const hemSilk = silk('hem');
  const edgeSilk = silk('edge');
  const gold = new THREE.MeshStandardMaterial({ color: 0xe2b13c, roughness: 0.3, metalness: 0.85 });
  const veilMat = new THREE.MeshStandardMaterial({ color: 0xfff6e2, roughness: 0.9, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
  const jasmineMat = new THREE.MeshStandardMaterial({ color: 0xfffdf0, roughness: 0.8, emissive: 0x2a2a22 });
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
    ...dressRow(r),
    i,
    kind: r.kind ?? 'disco',
    seed: r.seed ?? i * 1.37,
    face: r.face ?? 0,
    y: r.y ?? 0,
    scale: r.scale ?? 1,
  }));
  // (a row that isn't drawn, `drawn: false`, keeps its place, its dance and its shadow: someone else draws it)
  const drawn = people.filter((p) => p.drawn !== false);
  drawn.forEach((p, j) => (p.j = j));
  const nb = drawn.length;
  const with_ = (key, val) => drawn.filter((p) => (val ? p[key] === val : p[key]));
  const shaded = with_('shades');
  const toweled = with_('towel');
  const cams = with_('hold', 'camera');
  const dhols = with_('hold', 'dhol');
  const mics = with_('hold', 'mic');
  const flags = with_('hold', 'flag');
  const bells = with_('skirt', 'bell');
  const tubes = with_('skirt', 'tube');
  const pallus = with_('pallu');
  const veils = with_('veil');
  const buns = with_('bun');
  const braids = with_('braid');
  const golds = with_('gold');
  const straps = with_('strap');
  const P = {
    torso: part(geo.torso, mat, nb),
    pelvis: part(geo.pelvis, mat, nb),
    head: part(geo.head, mat, nb),
    neck: part(geo.neck, mat, nb),
    hair: part(geo.hair, mat, nb),
    upper: part(geo.upper, mat, nb * 2),
    fore: part(geo.fore, mat, nb * 2),
    hand: part(geo.hand, mat, nb * 2),
    thigh: part(geo.thigh, mat, nb * 2),
    shin: part(geo.shin, mat, nb * 2),
    shoe: part(geo.shoe, dark, nb * 2),
    shades: part(geo.shades, shiny, shaded.length),
    towel: part(geo.towel, towelMat, toweled.length),
    camera: part(geo.camera, camMat, cams.length),
    lens: part(geo.lens, camMat, cams.length),
    dhol: part(geo.dhol, [dholMat, dholHead, dholHead], dhols.length),
    mic: part(geo.mic, shiny, mics.length),
    pole: part(geo.pole, camMat, flags.length),
    flag: part(geo.flag, flagMat, flags.length),
    bell: part(geo.bell, hemSilk, bells.length),
    tube: part(geo.tube, hemSilk, tubes.length),
    pallu: part(geo.pallu, edgeSilk, pallus.length * 2),
    veil: part(geo.veil, veilMat, veils.length),
    bun: part(geo.bun, mat, buns.length),
    braid: part(geo.braid, mat, braids.length),
    jasmine: part(geo.jasmine, jasmineMat, braids.length),
    necklace: part(geo.necklace, gold, golds.length),
    belt: part(geo.belt, gold, golds.length),
    strap: part(geo.strap, mat, straps.length),
  };
  const c = new THREE.Color();
  const tint = (im, i, hex) => im.setColorAt(i, c.set(hex));
  // (every part in the crowd's material carries whether its instance is a tiger's)
  for (const im of parts) if (im.material === mat) im.geometry.setAttribute('aTiger', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, im.count)), 1));
  const stripe = (im, i) => (im.geometry.attributes.aTiger.array[i] = 1);
  for (const p of drawn) {
    const h = Math.floor(p.seed * 997) >>> 0;
    const paint = p.marble ? MARBLE : p.tiger ? TIGER : null;
    const skin = paint ?? p.skin ?? SKIN[h % SKIN.length];
    const shirt = paint ?? p.shirt ?? SHIRT[(h >>> 3) % SHIRT.length];
    const legs = paint ?? p.legs ?? LEGS[(h >>> 6) % LEGS.length];
    const hair = paint ?? p.hair ?? 0x17100c;
    if (p.tiger) {
      for (const key of ['torso', 'pelvis', 'head', 'neck', 'hair']) stripe(P[key], p.j);
      for (const s of [0, 1]) for (const key of ['upper', 'fore', 'hand', 'thigh', 'shin']) stripe(P[key], p.j * 2 + s);
    }
    tint(P.torso, p.j, shirt);
    tint(P.pelvis, p.j, legs);
    tint(P.head, p.j, skin);
    tint(P.neck, p.j, skin);
    tint(P.hair, p.j, hair);
    for (let s = 0; s < 2; s++) {
      tint(P.upper, p.j * 2 + s, p.short || p.tiger ? skin : shirt);
      tint(P.fore, p.j * 2 + s, skin);
      tint(P.hand, p.j * 2 + s, skin);
      tint(P.thigh, p.j * 2 + s, legs);
      tint(P.shin, p.j * 2 + s, legs);
    }
  }
  // the silks: each one's colour, its border's and whether it's worked in gold
  const silkOf = (im, list, per = 1) => {
    const border = new Float32Array(Math.max(1, list.length * per) * 3);
    const buta = new Float32Array(Math.max(1, list.length * per));
    list.forEach((p, i) => {
      for (let s = 0; s < per; s++) {
        tint(im, i * per + s, p.cloth);
        c.set(p.border).toArray(border, (i * per + s) * 3);
        buta[i * per + s] = p.buta ? 1 : 0;
      }
    });
    im.geometry.setAttribute('aBorder', new THREE.InstancedBufferAttribute(border, 3));
    im.geometry.setAttribute('aButa', new THREE.InstancedBufferAttribute(buta, 1));
  };
  silkOf(P.bell, bells);
  silkOf(P.tube, tubes);
  silkOf(P.pallu, pallus, 2);
  const hairOf = (p) => p.hair ?? 0x17100c;
  buns.forEach((p, i) => tint(P.bun, i, hairOf(p)));
  braids.forEach((p, i) => tint(P.braid, i, hairOf(p)));
  straps.forEach((p, i) => tint(P.strap, i, p.strap));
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
  // (their own matrix, never `tmp`: `tmp.copy(k).multiply(at(…))` builds in `tmp`, and an `at` that
  // wrote there too made it the step squared, every prop on it left at the world's origin)
  const step = new THREE.Matrix4();
  const at = (x, y, z) => step.makeTranslation(x, y, z);
  const rot = (x, y, z, order = 'XYZ') => step.makeRotationFromEuler(e.set(x, y, z, order));
  // where each person's extras sit in their parts' lists
  const indexIn = new Map();
  for (const [tag, list] of [['s', shaded], ['t', toweled], ['c', cams], ['d', dhols], ['m', mics], ['f', flags], ['b', bells], ['u', tubes], ['p', pallus], ['v', veils], ['n', buns], ['r', braids], ['g', golds], ['x', straps]]) list.forEach((p, i) => indexIn.set(`${tag}${p.j}`, i));
  // (each person's places in the shared draws, worked out once: a key built a frame for each is garbage a frame)
  for (const p of people) if (p.j != null) p.ix = Object.fromEntries([...'stcdmfbupvnrgx'].map((tag) => [tag, indexIn.get(`${tag}${p.j}`)]));

  const pose = {}; // (one pose, written in place for each person in turn: ./hero.js poseOf)
  const pose1 = (p, t) => {
    const o = poseOf(p.kind, p.walkT ?? t, p.seed, pose);
    root.compose(v.set(p.x, p.y + o.bob * p.scale, p.z), q.setFromEuler(e.set(0, p.face, 0)), sc.setScalar(p.scale));
    // the hips and legs
    m.copy(root).multiply(at(0, WAIST, 0)).multiply(rot(0, o.twist * 0.3, o.sway * 0.5));
    P.pelvis.setMatrixAt(p.j, m);
    if (p.skirt) {
      // (a turn throws a lehenga's hem out, as the dancers' did on the carpet)
      const twirl = p.skirt === 'bell' ? Math.min(0.22, Math.abs(o.twist) * 0.4 + Math.abs(o.sway) * 0.2) : 0;
      const reach = (p.flare ?? 1) * (1 + twirl);
      const at0 = p.skirt === 'bell' ? p.ix.b : p.ix.u;
      (p.skirt === 'bell' ? P.bell : P.tube).setMatrixAt(at0, tmp.copy(m).multiply(j.makeScale(reach, p.len ?? 0.93, reach)));
    }
    if (p.gold) P.belt.setMatrixAt(p.ix.g, tmp.copy(m).multiply(at(0, -0.02, 0)));
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      j.copy(root).multiply(at(side * 0.09, WAIST - 0.03, 0)).multiply(rot(-o.hip[s], 0, side * 0.04));
      P.thigh.setMatrixAt(p.j * 2 + s, j);
      k.copy(j).multiply(at(0, -0.43, 0)).multiply(rot(o.knee[s], 0, 0));
      P.shin.setMatrixAt(p.j * 2 + s, k);
      P.shoe.setMatrixAt(p.j * 2 + s, tmp.copy(k).multiply(at(0, -0.42, 0)));
    }
    // the body above the waist
    torso.copy(root).multiply(at(0, WAIST, 0)).multiply(rot(o.lean, o.twist, o.sway, 'YZX'));
    m.copy(torso);
    if (p.belly) m.scale(belly);
    P.torso.setMatrixAt(p.j, m);
    m.copy(torso).multiply(at(0, 0.66, 0)).multiply(rot(o.nod, 0, -o.sway * 0.5));
    P.head.setMatrixAt(p.j, m);
    P.neck.setMatrixAt(p.j, m);
    P.hair.setMatrixAt(p.j, m);
    if (p.veil) P.veil.setMatrixAt(p.ix.v, m);
    if (p.bun) P.bun.setMatrixAt(p.ix.n, m);
    if (p.shades) P.shades.setMatrixAt(p.ix.s, m);
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      j.copy(torso).multiply(at(side * (p.belly ? 0.25 : 0.2), 0.48, 0)).multiply(rot(0, 0, side * o.out[s])).multiply(rot(-o.fwd[s], 0, 0));
      P.upper.setMatrixAt(p.j * 2 + s, j);
      k.copy(j).multiply(at(0, -0.29, 0)).multiply(rot(-o.elbow[s], 0, 0));
      P.fore.setMatrixAt(p.j * 2 + s, k);
      k.multiply(at(0, -0.26, 0));
      P.hand.setMatrixAt(p.j * 2 + s, k);
      if (s === 1) {
        if (p.hold === 'camera') {
          const c0 = p.ix.c;
          P.camera.setMatrixAt(c0, tmp.copy(k).multiply(at(0, -0.06, 0.04)));
          P.lens.setMatrixAt(c0, tmp.copy(k).multiply(at(0, -0.06, 0.12)));
        } else if (p.hold === 'mic') P.mic.setMatrixAt(p.ix.m, tmp.copy(k).multiply(at(0, -0.02, 0.06)).multiply(rot(1.2, 0, 0)));
        else if (p.hold === 'flag') {
          // (held upright whatever the arm does, swung side to side; the cloth turns on its pole)
          const f0 = p.ix.f;
          v.setFromMatrixPosition(k);
          j.copy(root).invert().multiply(tmp.makeTranslation(v.x, v.y, v.z));
          m.copy(root).multiply(at(j.elements[12], j.elements[13] - 0.6, j.elements[14])).multiply(rot(0, 0, Math.sin(t * 2.2 + p.seed) * 0.35));
          P.pole.setMatrixAt(f0, m);
          P.flag.setMatrixAt(f0, tmp.copy(m).multiply(rot(0, Math.sin(t * 3.1 + p.seed * 2) * 0.6, 0)));
        }
      }
    }
    if (p.braid) {
      const r0 = p.ix.r;
      j.copy(torso).multiply(at(0, 0.66, -0.12)).multiply(rot(0.12 - o.lean * 0.6, 0, 0));
      P.braid.setMatrixAt(r0, j);
      P.jasmine.setMatrixAt(r0, j);
    }
    if (p.gold) P.necklace.setMatrixAt(p.ix.g, tmp.copy(torso).multiply(at(0, 0.52, 0.03)).multiply(rot(-0.45, 0, 0)));
    if (p.strap) P.strap.setMatrixAt(p.ix.x, tmp.copy(torso).multiply(at(0, 0.3, 0.125)).multiply(rot(0, 0, 0.72)));
    if (p.pallu) {
      // (across the chest from the right hip to the left shoulder, and down the back from there)
      const p0 = p.ix.p * 2;
      P.pallu.setMatrixAt(p0, tmp.copy(torso).multiply(at(-0.01, 0.28, 0.13)).multiply(rot(0, 0, -0.62)));
      P.pallu.setMatrixAt(p0 + 1, tmp.copy(torso).multiply(at(-0.1, 0.24, -0.13)).multiply(rot(0.08 - o.lean * 0.5, 0, 0.12)));
    }
    if (p.towel) P.towel.setMatrixAt(p.ix.t, tmp.copy(torso).multiply(at(-0.17, 0.5, 0)));
    if (p.hold === 'dhol') P.dhol.setMatrixAt(p.ix.d, tmp.copy(torso).multiply(at(0, 0.12, 0.3)));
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
        if (p.j != null) pose1(p, t);
        blob1(p);
      }
      for (const im of parts) im.instanceMatrix.needsUpdate = true;
      blobs.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const g of Object.values(geo)) g.dispose();
      for (const x of [mat, dark, shiny, towelMat, camMat, dholMat, dholHead, flagMat, rope, flagTex, hemSilk, edgeSilk, gold, veilMat, jasmineMat, blobGeo, blobMat, blobTex]) x.dispose();
      for (const im of parts) im.dispose();
      blobs.dispose();
    },
  };
}
