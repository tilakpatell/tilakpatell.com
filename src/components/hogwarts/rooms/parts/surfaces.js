// The rooms' soft and plain surfaces, drawn in the shader: cloth (the
// upholstery, the hangings, the quilts and the cushions), dressed stone's
// grain and limewashed plaster. Each from where a point is in the room's own
// frame (a room's pieces are merged in it, the floor at y 0; the world's
// position, 2 km down, would cost the noise its precision), so a face of
// any size has it at the right scale with no stretching, seam or repeat.
//
// Before, the cloth wore the plaster scan small, which broke a face of one
// colour but read as clay, not cloth, and under a room's warm light an
// armchair or a quilt was still one colour.
//
// Cloth reads by three things a plain colour has none of: the weave at arm’s
// length (threads over and under, a few millimetres apart, faded out by the
// pixel’s own size before it can shimmer), the nap a hand has crushed one way
// and another (a soft mottle a hand or two across, lighter and darker), and
// the pile catching the light where the surface turns away from the eye
// (velvet’s and wool’s bright rim, where a painted face would only darken).
//
//   clothMaterial({ colour, weave, nap, sheen, rough, side }) → a material
//     weave: the thread’s spacing in metres (0.006: a wool upholstery; 0.004: a linen sheet)
//     nap: how far the mottle goes either way (0.2)   sheen: how bright the turned-away rim (0.35)
//     glow: a light behind it shining through (0: none; a lamp's scarf 0.6), its own colour deepened
//   (the room disposes it: it is not the kit’s)

import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { abs, color, dot, float, floor, fract, fwidth, max, mix, mx_fractal_noise_float, mx_noise_float, normalGeometry, normalView, positionGeometry, positionViewDirection, pow, sin, smoothstep, vec3 } from 'three/tsl';
import { onColor } from '../../../../lib/three/hookNodes';

export function clothMaterial({ colour = '#7a1c22', weave = 0.006, nap = 0.2, sheen = 0.35, rough = 0.95, side = THREE.FrontSide, glow = 0 } = {}) {
  const m = new MeshStandardNodeMaterial({ roughness: rough, metalness: 0, side });
  const p = positionGeometry;
  const n = abs(normalGeometry);
  // (the face’s own plane, as the brick’s: so the threads run square on any face, with no stretching)
  const u = n.x.greaterThan(n.z).select(p.z, p.x);
  const v = n.y.greaterThan(0.7).select(p.z, p.y);
  const k = Math.PI / weave;
  // over and under: in alternate squares the warp shows, in the others the weft
  const warp = abs(sin(u.mul(k)));
  const weft = abs(sin(v.mul(k)));
  const over = fract(floor(u.div(weave)).add(floor(v.div(weave))).mul(0.5)).greaterThan(0.25);
  const thread = over.select(weft.mul(0.6).add(warp.mul(0.4)), warp.mul(0.6).add(weft.mul(0.4)));
  // (the threads only where a pixel is a fraction of one: past that they would beat into stripes)
  const px = max(fwidth(u), fwidth(v));
  const fine = smoothstep(weave * 0.6, weave * 0.2, px);
  const threads = thread.sub(0.5).mul(0.45).mul(fine).add(1);
  // the nap: a crushed, uneven mottle, and a finer pile under it
  // (the noise keeps mostly within a fifth either side of nothing, so it is weighted up to give `nap` either way)
  const mottle = mx_fractal_noise_float(p.mul(5.5), 3).mul(nap * 2.5).add(1);
  const pile = mx_fractal_noise_float(p.mul(60), 2).mul(nap * 1.1).add(1);
  // creases where it has been sat on and pulled: thin dark lines wandering across it
  // (only here and there, where a mask a hand or two across lets them: all over, they read as a tooled pattern)
  const where = smoothstep(0.15, 0.55, mx_noise_float(p.mul(1.9).add(7.3)));
  const crease = float(1).sub(pow(float(1).sub(abs(mx_noise_float(p.mul(vec3(4.5, 7, 4.5))))), 14).mul(where).mul(0.3));
  // the rim where the pile turns from the eye: lighter, a little toward the cloth’s own colour lifted
  const facing = abs(dot(normalView, positionViewDirection));
  const rim = pow(float(1).sub(facing), 2.5).mul(sheen);
  const base = color(colour);
  m.colorNode = mix(base.mul(threads).mul(mottle).mul(pile).mul(crease), base.mul(1.9).add(0.04), rim);
  // (light through it comes out redder and deeper than it went in, brightest where the weave is thinnest)
  if (glow) m.emissiveNode = base.mul(base).mul(glow * 2.2).mul(float(2).sub(threads));
  m.roughnessNode = float(rough).sub(rim.mul(0.15));
  return m;
}

// Dressed stone's grain, for the smooth stone that wears no scan (the kit's `freestone`: the mouldings, the
// shafts, the Grand Staircase's flights and landings): a broad mottle a stone or two across, the fine speckle of
// a sandstone at arm's length (faded by the pixel's size, as the weave is), and faint beds through it. Two
// single-octave noises: cheaper than the scan read three ways that was taken off it for the frame's sake.
//   stoneGrain(material, { amp }) → the material, its colour grained (mid and up; low keeps the tint alone)
export function stoneGrain(material, { amp = 0.22 } = {}) {
  onColor(
    material,
    (d) => {
      const p = positionGeometry;
      const broad = mx_noise_float(p.mul(1.7)).mul(amp * 2.2);
      const bed = sin(p.y.mul(23).add(mx_noise_float(p.mul(0.9)).mul(4))).mul(amp * 0.22);
      const px = fwidth(p.x).add(fwidth(p.y)).add(fwidth(p.z));
      const speck = mx_noise_float(p.mul(38)).mul(amp * 1.2).mul(smoothstep(0.03, 0.006, px));
      return d.rgb.mul(broad.add(bed).add(speck).add(1));
    },
    'grain',
  );
  return material;
}

// Limewashed plaster, for a plastered wall or ceiling (mid and up; low keeps its tint): coat over coat of wash,
// so a broad, soft cloudiness lighter and darker a metre or two across; the trowel's sweeps under it, arcs a hand
// long; a hairline crack here and there; the smoke of lamps and fires darkening it toward the top, and boots and
// chair-backs scuffing its foot. From where a point is in the room's frame (the floor at y 0, `top` the
// ceiling), so a wall of any size has it at the right scale, with no repeat.
//   washed(material, { top, amp }) → the material
export function washed(material, { top = 3.2, amp = 1 } = {}) {
  onColor(
    material,
    (d) => {
      const p = positionGeometry;
      const y = p.y;
      // (MaterialX's noise keeps mostly within a fifth either side of nothing: hence the large weights)
      const cloud = mx_fractal_noise_float(p.mul(0.7), 3).mul(0.22 * amp);
      const coat = mx_noise_float(p.mul(2.4)).mul(0.35 * amp);
      // (the trowel: arcs, as a noise read along bands bent by another)
      const sweep = sin(p.x.add(p.z).mul(9).add(mx_noise_float(p.mul(1.3)).mul(6)).add(p.y.mul(5))).mul(mx_noise_float(p.mul(0.8)).max(0)).mul(0.08 * amp);
      // (a crack only where a sparse mask lets one run: everywhere, they were a net of veins)
      const crackAt = smoothstep(0.35, 0.6, mx_noise_float(p.mul(0.7).add(3.1)));
      const crack = pow(float(1).sub(abs(mx_noise_float(p.mul(vec3(1.6, 2.4, 1.6))))), 90).mul(crackAt).mul(0.3 * amp);
      const soot = smoothstep(top - 1.4, top, y).mul(0.22 * amp);
      const scuff = smoothstep(0.9, 0, y).mul(mx_noise_float(p.mul(4)).mul(0.5).add(0.6)).mul(0.22 * amp);
      return d.rgb.mul(float(1).add(cloud).add(coat).add(sweep).sub(crack).sub(soot).sub(scuff));
    },
    'limewash',
  );
  return material;
}
