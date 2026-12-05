// The hero's bones, made better than Meshy's rig leaves them (called by
// scripts/meshy-dickansh.mjs's bake, on the rigged model once it's on its new
// atlas). Meshy's 24 bones skin his sherwani's skirt to his thighs, so a
// raised knee lifts the coat with it and a stride tears it up the middle; the
// 2017 game's people carry cloth bones (their `*_Phys*`) for what hangs off
// them. So he gets a ring of cloth bones under the hips, `Skirt_F` round to
// `Skirt_FR`, and the coat from the hips down to its hem is skinned to the
// hips and the ring (more to the ring the lower it hangs) in place of the
// thighs: src/components/dickansh/herorig.js swings them on springs, pushed
// out by the thighs and flared by a turn. And the skin weights are smoothed
// over the surface first, as a rigger would paint them, softening Meshy's
// creases at the elbows and the armpits and the dhoti’s web between the legs.
//
//   rigHero(doc, { bones = 6, passes = 3 }) → { hem, hip, bones, coat }
//     the hem's and the hips' heights in metres, the bones added, the
//     vertices moved onto the coat's bones (measured, for the bake to print)
//
// Pure helpers, tested beside it: smoothstep, hemOf(slices), skirtShare(angle, n).
// The bones carry their swing in their extras ({ skirt: { out, axis, drop } }:
// which way is out from the body and the axis it swings out about, in the
// hips' frame; how far the hem hangs below them), so the run time needn't
// work them out again.

import * as THREE from 'three';

export const SKIRT = ['F', 'FL', 'BL', 'B', 'BR', 'FR']; // from the front (+z) round to his left (+x)
const ARM = /Shoulder|Arm|Hand/;
const LEG = /UpLeg|Leg$|Foot|ToeBase/;
const SLICE = 0.01; // metres

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The hem: going up from the shins, the first height where the body's
// widest is wider than the legs' by `step` (the coat flares out over them),
// two slices running. slices: [{ y, r }] the widest a slice reaches from
// the body's middle, low to high; legs: the band the legs are measured in.
export function hemOf(slices, { legs = [0.25, 0.45], step = 0.035 } = {}) {
  const band = slices
    .filter((s) => s.y >= legs[0] && s.y <= legs[1])
    .map((s) => s.r)
    .sort((a, b) => a - b);
  if (!band.length) return null;
  const leg = band[Math.floor(band.length / 2)];
  for (let i = 0; i + 1 < slices.length; i++) if (slices[i].y > legs[1] && slices[i].r > leg + step && slices[i + 1].r > leg + step) return { y: slices[i].y, leg };
  return null;
}

// A point's share of each of the ring's two bones nearest it, by its angle
// round the body (0 at the front, toward his left): [[bone, share], [bone, share]]
export function skirtShare(angle, n = SKIRT.length) {
  const f = ((((angle / (Math.PI * 2)) % 1) + 1) % 1) * n;
  const k = Math.floor(f) % n;
  const t = f - Math.floor(f);
  return [
    [k, 1 - t],
    [(k + 1) % n, t],
  ];
}

export function rigHero(doc, { bones = SKIRT.length, passes = 3 } = {}) {
  const root = doc.getRoot();
  const skin = root.listSkins()[0];
  const prim = root.listMeshes()[0].listPrimitives()[0];
  const joints = skin.listJoints();
  const index = new Map(joints.map((j, i) => [j.getName(), i]));
  const worldOf = (node) => new THREE.Matrix4().fromArray(node.getWorldMatrix());
  const at = (name) => new THREE.Vector3().setFromMatrixPosition(worldOf(joints[index.get(name)]));
  const hipsNode = joints[index.get('Hips')];
  const hips = at('Hips');
  const hip = (at('LeftUpLeg').y + at('RightUpLeg').y) / 2;

  const P = prim.getAttribute('POSITION').getArray();
  const JA = prim.getAttribute('JOINTS_0');
  const WA = prim.getAttribute('WEIGHTS_0');
  const n = P.length / 3;
  const J0 = joints.length;
  const J = J0 + bones;
  const arm = joints.map((j) => ARM.test(j.getName()));
  const leg = joints.map((j) => LEG.test(j.getName()));
  const H = index.get('Hips');

  // the surface welded by place (the atlas splits it along its charts' seams:
  // a seam's two sides must move as one)
  const ids = new Map();
  const group = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    if (!ids.has(k)) ids.set(k, ids.size);
    group[i] = ids.get(k);
  }
  const G = ids.size;
  const W = new Float32Array(G * J); // each point's weight on each bone
  const at3 = new Float32Array(G * 3);
  const seen = new Uint8Array(G);
  const ja = [];
  const wa = [];
  for (let i = 0; i < n; i++) {
    const g = group[i];
    if (seen[g]) continue;
    seen[g] = 1;
    JA.getElement(i, ja);
    WA.getElement(i, wa);
    for (let k = 0; k < 4; k++) W[g * J + ja[k]] += wa[k];
    at3.set([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], g * 3);
  }
  // who's next to whom, along the triangles' edges
  const links = Array.from({ length: G }, () => new Set());
  const idx = prim.getIndices().getArray();
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = group[idx[t + e]];
      const b = group[idx[t + ((e + 1) % 3)]];
      if (a === b) continue;
      links[a].add(b);
      links[b].add(a);
    }
  const smooth = (times, only = null) => {
    const next = new Float32Array(W.length);
    for (let pass = 0; pass < times; pass++) {
      next.set(W);
      for (let g = 0; g < G; g++) {
        if ((only && !only(g)) || !links[g].size) continue;
        const k = 0.5 / links[g].size;
        for (let j = 0; j < J; j++) {
          let sum = 0;
          for (const o of links[g]) sum += W[o * J + j];
          next[g * J + j] = W[g * J + j] * 0.5 + sum * k;
        }
      }
      W.set(next);
    }
  };
  smooth(passes);

  // the hem: the widest of each slice of the body below the hips (the hands left out)
  const widest = new Map();
  for (let g = 0; g < G; g++) {
    let a = 0;
    for (let j = 0; j < J0; j++) if (arm[j]) a += W[g * J + j];
    const y = at3[g * 3 + 1];
    if (a > 0.3 || y > hip) continue;
    const s = Math.floor(y / SLICE);
    widest.set(s, Math.max(widest.get(s) ?? 0, Math.hypot(at3[g * 3] - hips.x, at3[g * 3 + 2] - hips.z)));
  }
  const slices = [...widest].sort((a, b) => a[0] - b[0]).map(([s, r]) => ({ y: s * SLICE, r }));
  const found = hemOf(slices, { legs: [hip * 0.28, hip * 0.48] });
  if (!found) throw new Error('hero-rig: no hem found (the coat never flares out over the legs)');
  const hem = found.y;

  // the coat from the hips to the hem onto the hips and the ring, more to the ring the lower
  let coat = 0;
  for (let g = 0; g < G; g++) {
    const [x, y, z] = [at3[g * 3], at3[g * 3 + 1], at3[g * 3 + 2]];
    let a = 0;
    for (let j = 0; j < J0; j++) if (arm[j]) a += W[g * J + j];
    const c = smoothstep(hem - 0.03, hem + 0.01, y) * (1 - smoothstep(hip + 0.04, hip + 0.1, y)) * (1 - smoothstep(0.1, 0.3, a));
    if (c <= 0) continue;
    coat++;
    const s = Math.pow(Math.min(1, Math.max(0, (hip - y) / (hip - hem))), 1.4);
    const ring = skirtShare(Math.atan2(x - hips.x, z - hips.z), bones);
    const row = W.subarray(g * J, g * J + J);
    const was = Float32Array.from(row);
    // (the thighs' share onto the hips)
    const near = Float32Array.from(row);
    for (let j = 0; j < J0; j++)
      if (leg[j]) {
        near[H] += near[j];
        near[j] = 0;
      }
    for (let j = 0; j < J; j++) row[j] = (1 - s) * near[j];
    for (const [k, share] of ring) row[J0 + k] += s * share;
    for (let j = 0; j < J; j++) row[j] = c * row[j] + (1 - c) * was[j];
  }
  // (a pass over the hem, so the coat and the dhoti part softly)
  smooth(1, (g) => Math.abs(at3[g * 3 + 1] - hem) < 0.06);

  // the ring's bones: at the hip joints' height in the middle of the body,
  // turned as the hips are, so they swing about the hips' own frame
  const Mh = worldOf(hipsNode);
  const hq = new THREE.Quaternion();
  Mh.decompose(new THREE.Vector3(), hq, new THREE.Vector3());
  const toHips = hq.clone().invert();
  const pivot = new THREE.Vector3(hips.x, hip, hips.z);
  const D = Mh.clone().setPosition(pivot);
  const local = Mh.clone().invert().multiply(D);
  const t = new THREE.Vector3();
  local.decompose(t, new THREE.Quaternion(), new THREE.Vector3());
  const ibm = skin.getInverseBindMatrices();
  const mats = Array.from(ibm.getArray());
  const bind = D.clone().invert().toArray();
  for (let k = 0; k < bones; k++) {
    const th = (k / bones) * Math.PI * 2;
    const out = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
    const axis = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0));
    const node = doc
      .createNode(`Skirt_${SKIRT[k] ?? k}`)
      .setTranslation(t.toArray())
      .setRotation([0, 0, 0, 1])
      .setScale([1, 1, 1])
      .setExtras({ skirt: { out: out.applyQuaternion(toHips).toArray(), axis: axis.applyQuaternion(toHips).normalize().toArray(), drop: hip - hem } });
    hipsNode.addChild(node);
    skin.addJoint(node);
    mats.push(...bind);
  }
  ibm.setArray(new Float32Array(mats));

  // back onto the vertices: four bones each, the strongest, summing to one
  const jn = new Uint8Array(n * 4);
  const wn = new Float32Array(n * 4);
  const order = Array.from({ length: J }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    const g = group[i];
    const row = W.subarray(g * J, g * J + J);
    const top = order.slice().sort((a, b) => row[b] - row[a]).slice(0, 4);
    const sum = top.reduce((s, j) => s + Math.max(0, row[j]), 0) || 1;
    top.forEach((j, k) => {
      jn[i * 4 + k] = j;
      wn[i * 4 + k] = Math.max(0, row[j]) / sum;
    });
  }
  JA.setArray(jn).setNormalized(false);
  WA.setArray(wn).setNormalized(false);
  return { hem, hip, bones, coat, leg: found.leg };
}
