// A person of the living cast drawn on their people's model, on the node
// renderer: castLook.js's plan (drawOf, shipDrawOf) put on a copy of the
// model, so one file a people makes every one of them (the design's "What
// they look like"; the models are scripts/meshy-peoples.mjs's).
//
//   dressFigure(root, plan) → { root, dispose }   root: one person's copy
//     (SkeletonUtils' clone of the people's figure: bones of its own). The
//     build's bones scaled, and the whole figure; each kit:<name> piece
//     (userData.kit, from the file's extras: the loader strips a node
//     name's dots and colons) shown when the plan wears it; every mesh's
//     material a copy of its own, tinted and scarred (castMaterial)
//   paintShip(root, plan) → { root, dispose }   the pilot's ship: the
//     palette's first two colours (its hull and its trim), a burn for each
//     scorch, its parts (userData.kit) shown or not
//   castMaterial(material, { tint, scars }, { gear }) → a node material
//     The tint mask is the texture's own colours: the file's three main
//     colours (material.userData.castMask, sRGB bytes, written by the
//     cut) each stand for a part of the body (skin, straps, the bright
//     accent), and each texel takes the tint of the one it is nearest to,
//     softly, at its own brightness over that colour's, so the folds,
//     plates and wear the model was painted with stay. With no castMask
//     the material keeps its colours (amount 0). `gear`: a kit piece, its
//     tints the palette's straps and accent (armour isn't skin).
//     A scar is a line in the geometry's own rest space (positionGeometry:
//     before skinning, so it stays on the body as it moves): a raised pale
//     red weal; a burn (kind 1) a charred patch. At most SCARS of them. A
//     scar's place is a fraction of the geometry's box on each axis (0 at
//     its least, 1 at its most), its length and width fractions of the
//     box's height, so one table of marks fits a people whatever units its
//     file is in (`box`: the geometry's bounding box, else a unit box).
//   SCARS: 4
//
// Each copy's materials are its own (a dozen people are a dozen draws of
// their body; past thirty to sixty a tablet wants lib/three/crowd.js's
// texture of bones instead, the research's note): dispose() frees them.

import * as THREE from 'three';
import { clamp, dot, exp, float, length, max, mix, positionGeometry, smoothstep, step, uniform, vec3 } from 'three/tsl';
import { asNode, onColor } from './hookNodes';

export const SCARS = 4;
const LUMA = vec3(0.2126, 0.7152, 0.0722);
// (how sharply a texel is told to one colour or another: its distance squared, in linear colour, times this)
const SHARP = 60;

const fromBytes = (rgb) => new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);

export function castMaterial(material, { tint, scars = [] }, { gear = false, box = null } = {}) {
  const mask = material.userData?.castMask;
  const m = asNode(material.clone());
  const centres = [0, 1, 2].map((i) => uniform(mask?.[i] ? fromBytes(mask[i]) : new THREE.Color(0, 0, 0)));
  const want = gear ? [tint[1], tint[1], tint[2]] : tint;
  const tints = [0, 1, 2].map((i) => uniform(new THREE.Color(want[i])));
  const amount = uniform(mask ? 1 : 0);
  const min = box?.min ?? new THREE.Vector3(0, 0, 0);
  const size = box ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(1, 1, 1);
  const marks = Array.from({ length: SCARS }, (_, i) => {
    const s = scars[i];
    return {
      at: uniform(new THREE.Vector3(...(s?.at ?? [0, 0, 0])).multiply(size).add(min)),
      dir: uniform(new THREE.Vector3(...(s?.dir ?? [0, 1, 0])).normalize()),
      half: uniform(((s?.len ?? 0) / 2) * size.y),
      width: uniform((s?.width ?? 0) * size.y),
      kind: uniform(s?.kind === 'burn' ? 1 : 0),
    };
  });
  onColor(
    m,
    (diffuse) => {
      const own = diffuse.rgb;
      const lum = dot(own, LUMA);
      // (each of the three colours' pull on this texel, and what it becomes under that one's tint)
      const pulls = centres.map((c) => exp(length(own.sub(c)).pow(2).mul(-SHARP)));
      const sum = pulls[0].add(pulls[1]).add(pulls[2]).add(1e-4);
      const under = centres.map((c, i) => tints[i].mul(clamp(lum.div(max(dot(c, LUMA), 0.02)), 0, 1.6)));
      let col = mix(own, under[0].mul(pulls[0]).add(under[1].mul(pulls[1])).add(under[2].mul(pulls[2])).div(sum), amount);
      for (const s of marks) {
        const rel = positionGeometry.sub(s.at);
        const along = clamp(dot(rel, s.dir), s.half.negate(), s.half);
        const off = length(rel.sub(s.dir.mul(along)));
        // (a scar with no width is none: step keeps smoothstep(0, 0, x) from counting)
        const there = float(1).sub(smoothstep(s.width.mul(0.35), s.width, off)).mul(step(1e-5, s.width));
        const tone = dot(col, LUMA);
        const weal = vec3(0.55, 0.2, 0.17).mul(tone.mul(1.6).add(0.25));
        const char = col.mul(0.12).add(vec3(0.03, 0.02, 0.015));
        col = mix(col, mix(weal, char, s.kind), there.mul(0.85));
      }
      return col;
    },
    'castLook',
    [...centres, ...tints, amount, ...marks.flatMap((s) => [s.at, s.dir, s.half, s.width, s.kind])],
  );
  m.userData.castLook = { centres, tints, amount, scars: marks };
  return m;
}

function inKit(o) {
  for (let p = o; p; p = p.parent) if (p.userData?.kit) return true;
  return false;
}

function dress(root, plan, show) {
  const made = [];
  root.traverse((o) => {
    if (o.userData?.kit) o.visible = show.includes(o.userData.kit);
    if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    o.material = castMaterial(o.material, plan, { gear: inKit(o), box: o.geometry.boundingBox });
    made.push(o.material);
  });
  return { root, dispose: () => made.forEach((m) => m.dispose()) };
}

export function dressFigure(root, plan) {
  root.traverse((o) => {
    const s = o.isBone && plan.bones?.[o.name];
    if (s) o.scale.fromArray(s);
  });
  root.scale.multiplyScalar(plan.scale ?? 1);
  return dress(root, plan, plan.show ?? []);
}

export function paintShip(root, plan) {
  // (a scorch is a burn as wide as it is long: a patch, not a line)
  const scars = (plan.scorch ?? []).map((s) => ({ kind: 'burn', at: s.at, dir: [1, 0, 0], len: 0, width: s.size }));
  // (a hull's three commonest colours are its plates' greys: the brightest takes the hull's
  // colour too, or the palette's accent, an eye's or a stripe's, would paint the whole ship)
  return dress(root, { tint: [plan.tint[0], plan.tint[1], plan.tint[0]], scars }, plan.show ?? []);
}
