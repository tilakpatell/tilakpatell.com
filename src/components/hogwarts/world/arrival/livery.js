// The train's paint as painted metal (the station's engine, tender and
// carriages, ./train.js): what a coat of enamel over riveted plate looks
// like at arm's length, worked out from where a point is on the train, no
// picture read. On the carriages the panels between the window bays,
// their beading standing proud and a moulding along the waist; on the
// engine and tender rows of rivets along the lower plates and a seam
// every metre or so; on both the enamel a little rougher and duller
// toward the rails, where the soot and the spray from the wheels settle,
// and faint streaks running down from the panels' heads. On the black of
// the frames and the smokebox only the soot and the streaks. The relief
// is a bump from the height's own change across the pixel (Mikkelsen's
// surface gradient, as three's bump map does it for a picture), so it
// costs a few sums a pixel, not a fetch. (Heights are 0…1, a bead or a
// rivet's head standing at 1.)
//
//   livery(material, { kind: 'carriage' | 'engine' | 'soot', rail, carriage: { x0, repeat, first, pitch, floor, sill, head } })
//     → the material, its colour, roughness and normal made of nodes (rail: the rails' top, y in the set's frame)

import { abs, clamp, dFdx, dFdy, faceDirection, float, fract, materialColor, materialRoughness, max, normalGeometry, normalView, positionGeometry, positionView, sin, smoothstep, vec2 } from 'three/tsl';

// a raised line (1 on it, 0 off it) a distance d from its middle, w wide, its shoulders soft over e
const line = (d, w, e = 0.006) => float(1).sub(smoothstep(w * 0.5, w * 0.5 + e, d));
// the distance to the nearest of a run of lines every `pitch` along v
const toNearest = (v, pitch) => abs(fract(v.div(pitch).add(0.5)).sub(0.5)).mul(pitch);

// the normal bent by a height field (metres) under the pixel: Mikkelsen's surface gradient, in view space
function bent(height, k) {
  const dH = vec2(dFdx(height), dFdy(height)).mul(k);
  const sx = dFdx(positionView);
  const sy = dFdy(positionView);
  const n = normalView;
  const r1 = sy.cross(n);
  const r2 = n.cross(sx);
  const det = sx.dot(r1).mul(faceDirection);
  const grad = det.sign().mul(dH.x.mul(r1).add(dH.y.mul(r2)));
  return det.abs().mul(n).sub(grad).normalize();
}

export function livery(material, { kind = 'engine', rail = 0, carriage = null } = {}) {
  const p = positionGeometry;
  const up = p.y.sub(rail); // m above the rails
  // (the train's sides: the faces that look across the track, not its roof, its ends or its boiler's top)
  const side = smoothstep(0.6, 0.9, abs(normalGeometry.z));
  // the soot and the spray: duller and rougher toward the rails, gone by the cant rail
  const grime = smoothstep(2.6, 0.5, up);
  // streaks run down from the panels' heads: a few faint ones a metre, longer toward the bottom
  // (on the sides only: across a smokebox's face, lit, they read as stripes)
  const streak = sin(p.x.mul(23.7)).mul(sin(p.x.mul(7.1).add(1.3))).mul(0.5).add(0.5).pow(3).mul(smoothstep(3.2, 1.2, up)).mul(side);
  let height = float(0);
  let groove = float(0);
  if (kind === 'carriage' && carriage) {
    const c = carriage;
    // (each carriage's own frame along the train: the same bays on every one)
    const local = p.x.sub(c.x0).mod(c.repeat).sub(c.repeat);
    const bay = toNearest(local.add(c.first), c.pitch);
    const lower = smoothstep(c.floor + 0.02, c.floor + 0.06, up).mul(smoothstep(c.sill - 0.02, c.sill - 0.08, up));
    const upper = smoothstep(c.head + 0.04, c.head + 0.08, up);
    // the beading round each panel under the windows, the waist moulding, the panels over them
    const waist = line(abs(up.sub((c.floor + c.sill) / 2 + 0.12)), 0.035);
    const beads = max(line(bay, 0.03), waist).mul(lower).add(line(bay, 0.03).mul(upper));
    height = beads;
    groove = line(abs(bay.sub(0.03)), 0.006, 0.003).mul(lower.add(upper));
  } else if (kind === 'engine') {
    // rivets: rows along the lower plates (the tender's and the cab's), each a domed head 2.4 cm across
    const low = smoothstep(2.3, 2.15, up).mul(smoothstep(0.45, 0.6, up));
    const rx = fract(p.x.div(0.09)).sub(0.5).mul(0.09);
    const ry = fract(up.div(0.42)).sub(0.5).mul(0.42);
    const head = float(1).sub(smoothstep(0.006, 0.012, vec2(rx, ry).length())).mul(low);
    const seam = line(toNearest(p.x, 1.08), 0.008, 0.003).mul(low);
    height = head;
    groove = seam;
  }
  // (the relief and the fine lines only as near as they can be seen whole: further off they would shimmer, a line
  // narrower than a pixel lit and unlit frame to frame)
  const near = smoothstep(30, 10, positionView.z.negate());
  height = height.mul(side).mul(near);
  groove = groove.mul(side).mul(near);
  const shade = float(1).sub(grime.mul(0.22)).sub(streak.mul(0.04)).sub(groove.mul(0.45));
  material.colorNode = materialColor.mul(clamp(shade, 0.3, 1));
  material.roughnessNode = clamp(materialRoughness.add(grime.mul(0.3)).add(streak.mul(0.06)).add(groove.mul(0.2)), 0.04, 1);
  if (kind !== 'soot') material.normalNode = bent(height, 0.5);
  material.userData.livery = kind;
  return material;
}
