// A fractured Scottish crag in TSL, for any ground that is steep rock: the castle's cliff over the Black Lake,
// its knolls, the highlands' faces. Pure nodes (no GLSL): it reads a world position and the face's normal and
// answers an albedo, a bent normal, a crevice occlusion and a dampness, all weighted by the caller's mask, so
// the lake, the snowdrifts, the paved courtyards and the viaduct's deck (what the caller keeps out of the mask)
// stay as smooth as they were.
//
//   ledges     stepped basalt/granite strata: every few metres a flat tread and a dark undercut, by a warped
//              height, so a face is a stair of beds and not a stretched slope
//   crags      3D Voronoi cells drawn tall (vertical fractures): the cell's own random facet tilts the light,
//              and the gap between the nearest two seeds (f2 − f1, its gradient the direction from one seed
//              to the other) cuts the dark joints between them
//   relief     ridged fbm with its analytic gradient, the broad shoulders and buttresses
//   weather    rain streaks running down the face (wet, darker), moss in the crevices and on the treads,
//              scree darkening toward the waterline
//
//   createJaggedCliff({ tier }) → { shade(position, normal, { mask, keep, base }) → { albedo, normal, ao, wet, tread },
//     seed (the uniform), dispose() }
//     position, normal: world-space nodes (normal a unit vector); mask 0…1 how much the rock is rock here;
//     keep 0…1 how much is left smooth (snow, paving); base: the water's height (0)

import * as THREE from 'three';
import { abs, dot, float, floor, fract, length, mix, normalize, select, sign, smoothstep, uniform, vec3 } from 'three/tsl';
import { noiseWith } from '../../../lib/three/noiseNodes';

// basalt, a dark blue-black; granite, a warm weathered grey; moss and lichen; the wet face (linear colour)
const BASALT = new THREE.Color(0x3d4048);
const GRANITE = new THREE.Color(0xa49a88);
const MOSS = new THREE.Color(0x2c3a1a);
const LICHEN = new THREE.Color(0xa7a272);
const SCREE = new THREE.Color(0x5d5a54);
const col = (c) => vec3(c.r, c.g, c.b);

export const LEDGE = { rate: 0.34, tread: [0.62, 0.78, 0.9, 1] }; // (a bed every 1/rate ≈ 3 m)
export const FRACTURE = { scale: [0.55, 0.17, 0.55], joint: 0.16 }; // (cells ≈ 1.8 m across, 6 m tall)

export function createJaggedCliff({ tier = 'high' } = {}) {
  const seed = uniform(new THREE.Vector3(5.3, 1.7, 9.1));
  const high = tier === 'high' || tier === 'ultra';
  const mid = tier !== 'low';
  const { noise, fbmd, hash33 } = noiseWith(seed, { octaves: 4 });
  const scale = vec3(...FRACTURE.scale);

  // the seeds of the nearest two cells: f1, f2, their points and the nearest's cell, over the 27 around p
  const cells = (p) => {
    const ip = floor(p);
    const f1 = float(9).toVar();
    const f2 = float(9).toVar();
    const c1 = vec3(0).toVar();
    const c2 = vec3(0).toVar();
    const id = vec3(0).toVar();
    for (let z = -1; z <= 1; z++)
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          const cell = ip.add(vec3(x, y, z));
          const pt = cell.add(hash33(cell).mul(0.84).add(0.08));
          const d = length(p.sub(pt));
          const closer = d.lessThan(f1).toVar();
          const between = d.lessThan(f2).toVar();
          c2.assign(select(closer, c1, select(between, pt, c2)));
          f2.assign(select(closer, f1, select(between, d, f2)));
          id.assign(select(closer, cell, id));
          c1.assign(select(closer, pt, c1));
          f1.assign(select(closer, d, f1));
        }
    return { f1, f2, c1, c2, id };
  };

  function shade(position, normal, { mask = float(1), keep = float(0), base = float(0) } = {}) {
    const p = position;
    const n = normalize(normal);
    const weight = mask.mul(float(1).sub(keep));
    // (a horizontal wobble of the beds, so they run up and down the face and pinch out, as a real crag's do)
    const warp = noise(p.mul(vec3(0.045, 0.02, 0.045))).mul(2.6).add(noise(p.mul(vec3(0.14, 0.05, 0.14))).mul(0.8));
    const s = p.y.mul(LEDGE.rate).add(warp);
    const f = fract(s);
    const bed = floor(s);
    // the tread: a flat shelf facing up just under the lip; the undercut: a dark overhang under it
    const tread = smoothstep(LEDGE.tread[0], LEDGE.tread[1], f).mul(smoothstep(LEDGE.tread[3], LEDGE.tread[2], f));
    const under = smoothstep(0.0, 0.1, f).mul(smoothstep(0.34, 0.1, f));
    const wall = smoothstep(0.55, 0.15, n.y.abs()); // (the face is near vertical here: the ledge reads on cliffs, not on lawns)
    const tilt = vec3(0, 1, 0).mul(tread.mul(1.5).sub(under.mul(0.55))).mul(wall).toVar();

    // the vertical fractures: tall cells whose own facet turns the light, and the joints between them
    const q = p.add(vec3(0, bed.mul(0.7), 0)).add(noise(p.mul(0.31)).mul(0.5)).mul(scale);
    let crack = float(0);
    let facetPaint = float(0.5);
    if (mid) {
      const v = cells(q);
      const t = v.f2.sub(v.f1);
      const gap = smoothstep(0, FRACTURE.joint, t); // (0 in a joint, 1 on a cell's face)
      crack = gap.oneMinus();
      const grad = normalize(v.c1.sub(q)).sub(normalize(v.c2.sub(q))).mul(scale); // (∇(f2 − f1): the way out of the joint)
      const facet = hash33(v.id).mul(2).sub(1).mul(vec3(1, 0.55, 1));
      facetPaint = dot(facet, normalize(vec3(0.4, 0.9, 0.5))).mul(0.5).add(0.5);
      tilt.addAssign(facet.mul(0.5).mul(wall));
      tilt.addAssign(grad.mul(crack.mul(2.6)));
    }

    // the broad relief: ridged fbm and its gradient, the shoulders and the buttresses
    const rd = fbmd(p.mul(0.16), float(high ? 4 : 3), float(0.5));
    const ridged = float(1).sub(abs(rd.x.mul(2)));
    tilt.addAssign(rd.yzw.mul(sign(rd.x).negate().mul(0.9)));
    // (fine grit, one octave of it, close up)
    const grit = fbmd(p.mul(2.1), float(2), float(0.5));
    tilt.addAssign(grit.yzw.mul(0.16));

    // n' = n − the tilt's part along the face: bumped, then kept honest
    const bent = normalize(n.sub(tilt.sub(n.mul(dot(tilt, n))).mul(0.55)));
    const normalOut = normalize(mix(n, bent, weight));

    // rain streaks down the face: long in y, narrow across, and the damp near the water
    const streak = noise(p.mul(vec3(1.9, 0.09, 1.9)));
    const run = smoothstep(0.25, 0.7, streak).mul(wall.max(0.2));
    const spray = smoothstep(7, 0.4, p.y.sub(base));
    const wet = run.mul(0.7).add(spray.mul(0.85)).min(1);

    // colour: beds of basalt and granite, the tops of the beds lichened, the joints and treads mossed
    const stripe = noise(vec3(p.x.mul(0.05), s.mul(0.9), p.z.mul(0.05))).mul(0.5).add(0.5).mul(0.6).add(hash33(vec3(bed, 3.1, 7.7)).x.mul(0.4));
    const tone = stripe.mul(0.62).add(noise(p.mul(0.4)).mul(0.5).add(0.5).mul(0.3)).add(facetPaint.mul(0.25)).saturate();
    const rock = mix(col(BASALT), col(GRANITE), smoothstep(0.25, 0.85, tone).mul(0.8).add(ridged.mul(0.1)));
    const lichen = smoothstep(0.55, 0.9, noise(p.mul(0.9)).mul(0.5).add(0.5)).mul(tread.max(0.15)).mul(0.5);
    const moss = tread.mul(0.55).add(crack.mul(0.75)).mul(smoothstep(0.1, 0.6, noise(p.mul(0.55)).mul(0.5).add(0.5))).saturate();
    const alb = mix(mix(rock, col(LICHEN), lichen), col(MOSS), moss.mul(0.55)).toVar();
    // the foot: scree and silt grey the rock, a lighter band of dried salt-grey above the wet
    const foot = smoothstep(11, 0.5, p.y.sub(base));
    alb.assign(mix(alb, col(SCREE).mul(tone.mul(0.6).add(0.6)), foot.mul(0.6)));
    alb.mulAssign(float(1).sub(wet.mul(0.38)));
    // the occlusion: the joints, the undercuts, the folds of the broad relief
    const ao = float(1).sub(crack.mul(0.62)).sub(under.mul(wall).mul(0.35)).sub(float(1).sub(ridged).mul(0.12)).saturate();
    alb.mulAssign(mix(float(1), ao, 0.9));
    return { albedo: alb, normal: normalOut, ao: mix(float(1), ao, weight), wet: wet.mul(weight), tread: tread.mul(wall), weight };
  }

  return {
    seed,
    shade,
    dispose() {},
  };
}
