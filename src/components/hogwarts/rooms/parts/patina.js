// What makes a room's masonry read as old stone and not a tan wallpaper, drawn in the shader from where a point
// is in the room's own frame (as surfaces.js): a macro patina a few metres across (warm sandstone here, cool grey
// there, a green-black damp at the foot), mortar joints in running bond that darken the scan's own, the dark that
// soot and a thousand years of candle-smoke lay up under the cornice and in the corners, and a gloss that runs
// out of the joints. Plus the scan's packed ARM map (r occlusion, g roughness) bound where the loader has it.
//
//   masonryPatina(material, { course }) → the material (mid and up; `course` a block's height in metres, 0.32)
//   plankFloor(material, { width }) → the material, laid as boards `width` m across with dark seams, stagger-jointed, each its own tone
//   armOnto(material, arm, metres) → the material, its roughness and occlusion those of the scan's ARM map (read triplanar)

import { abs, float, floor, fract, fwidth, hash, max, mix, mx_fractal_noise_float, mx_noise_float, normalGeometry, positionGeometry, smoothstep, texture, vec3 } from 'three/tsl';
import { onColor } from '../../../../lib/three/hookNodes';

export function masonryPatina(material, { course = 0.32 } = {}) {
  onColor(
    material,
    (d) => {
      const p = positionGeometry;
      const n = abs(normalGeometry);
      // (the plane of the face: along it, across it)
      const u = n.x.greaterThan(n.z).select(p.z, p.x);
      const broad = mx_fractal_noise_float(p.mul(vec3(0.33, 0.21, 0.33)).add(vec3(4.1, 0, 7.7)), 3).mul(0.5).add(0.5);
      const warm = mix(vec3(0.86, 0.9, 0.98), vec3(1.1, 1.0, 0.86), smoothstep(0.3, 0.75, broad));
      // running bond: a joint every `course` up, the vertical ones offset a half block each course
      const row = p.y.div(course);
      const block = u.div(course * 2.4).add(floor(row).mul(0.5));
      const px = fwidth(row).add(fwidth(block));
      const edge = abs(fract(row).sub(0.5)).mul(2); // 1 at a joint
      const edgeV = abs(fract(block).sub(0.5)).mul(2);
      const mortar = max(smoothstep(0.9, 0.98, edge), smoothstep(0.93, 0.985, edgeV)).mul(smoothstep(0.5, 0.1, px));
      // soot under the cornice and in the high corners, damp at the foot
      const high = smoothstep(5, 11, p.y).mul(0.4);
      const foot = smoothstep(1.6, 0.0, p.y).mul(0.3);
      const stain = mx_noise_float(p.mul(vec3(2.2, 0.35, 2.2))).mul(0.5).add(0.5);
      const dark = float(1).sub(mortar.mul(0.38)).sub(high.mul(stain.add(0.4))).sub(foot.mul(stain));
      return d.rgb.mul(warm).mul(dark.max(0.25));
    },
    'room:patina',
    {},
  );
  return material;
}

export function armOnto(material, arm, metres = 2.5) {
  const tex = texture(arm);
  const w = abs(normalGeometry).pow(4);
  const k = w.div(w.x.add(w.y).add(w.z).max(1e-4));
  const p = positionGeometry.div(metres);
  const at = tex.sample(p.zy).mul(k.x).add(tex.sample(p.xz).mul(k.y)).add(tex.sample(p.xy).mul(k.z));
  const base = float(material.roughness);
  material.roughnessNode = base.mul(at.g.div(0.85).clamp(0.7, 1.2)).clamp(0.3, 1);
  onColor(material, (d) => d.rgb.mul(at.r.mul(0.6).add(0.4)), 'room:arm', { tex });
  material.needsUpdate = true;
  return material;
}

// a floor of boards along x: a seam between each, butt joints staggered a plank to the next, every board its own
// tone, the grain run along it, a waxed gloss on the faces and none in the seams
export function plankFloor(material, { width = 0.18, length = 1.4 } = {}) {
  onColor(
    material,
    (d) => {
      const p = positionGeometry;
      const row = p.z.div(width);
      const id = floor(row);
      const along = p.x.div(length).add(hash(id.add(7.1)).mul(3));
      const board = floor(along);
      const cell = hash(id.mul(31.7).add(board.mul(5.3)));
      const edge = max(smoothstep(0.9, 0.99, abs(fract(row).sub(0.5)).mul(2)), smoothstep(0.985, 0.998, abs(fract(along).sub(0.5)).mul(2)));
      const px = fwidth(row);
      const seam = edge.mul(smoothstep(0.6, 0.15, px));
      const grain = mx_noise_float(vec3(p.x.mul(3.5), row.mul(9), cell.mul(40))).mul(0.12).add(1);
      return d.rgb.mul(cell.mul(0.5).add(0.78)).mul(grain).mul(float(1).sub(seam.mul(0.7)));
    },
    'room:planks',
    {},
  );
  material.roughnessNode = float(material.roughness);
  return material;
}
