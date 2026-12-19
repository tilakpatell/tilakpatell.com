// ./hullSurface.js on the node renderer: the Star Destroyer's paint read at
// the ship's size, the same layer in TSL, so a node scene (the galaxy's fleet
// and its flown ship, the surface) draws the hull at the level the classic
// scenes do, not a stop darker. Its numbers, its switch, a hull's light and
// its marks are ./hullPaint.js's, shared with the GLSL; this file builds the
// same lines from them as nodes (lib/three/hookNodes.js: color_fragment is
// onColor, roughnessmap_ and metalnessmap_fragment are setupVariants).
//
//   SCARS, SURFACE, SURFACE_ON, fieldTone, setHullLight, scar   ./hullPaint.js's
//   plateHull(root, { white })   swaps the hull's painted materials for their node twins and teaches them
//       the layer, once each → how many
//   HARDPOINTS, turretAt(root, id)   ./destroyerTurrets.js's
import * as THREE from 'three';
import { Fn, If, Loop, abs, clamp, dFdx, dFdy, distance, dot, exp, float, floor, fract, fwidth, max, metalness, min, mix, mod, normalGeometry, positionGeometry, roughness, select, smoothstep, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl';
import { asNode, follow, onColor, wrap } from './hookNodes';
import { LEVEL } from './hullLevel';
import { SCARS, SURFACE, SURFACE_ON, hullState, softOf } from './hullPaint';

export { SCARS, SURFACE, SURFACE_ON, blockTone, fieldTone, scar, setHullLight } from './hullPaint';
export { HARDPOINTS, turretAt } from './destroyerTurrets';

const LUMA = vec3(0.2126, 0.7152, 0.0722);
const hash = (p0) => {
  const p1 = fract(p0.mul(vec2(0.1031, 0.103)));
  const p = p1.add(dot(p1, p1.yx.add(33.33)));
  return fract(p.x.add(p.y).mul(p.y));
};
const noise = (p) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(f.mul(-2).add(3));
  const a = mix(hash(i), hash(i.add(vec2(1, 0))), u.x);
  const b = mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), u.x);
  return mix(a, b, u.y);
};
// a cell of a course of plates, each row set off from the last; .xy the cell, .z how far the eye is from seeing it
const cell = (q, size) => {
  const c0 = q.div(size);
  const c = vec2(c0.x.add(mod(floor(c0.y), 2).mul(0.5)), c0.y);
  const w = fwidth(c);
  return vec3(floor(c), smoothstep(0.35, 1, max(w.x, w.y)).oneMinus());
};
// hairline seam mask for a staggered course of plates, faded cleanly with fwidth so zero shimmer
const seamMask = (q, size) => {
  const c0 = q.div(size);
  const c = vec2(c0.x.add(mod(floor(c0.y), 2).mul(0.5)), c0.y);
  const w = max(fwidth(c), vec2(1e-4));
  const f = fract(c);
  const d = min(f, f.oneMinus());
  const e = smoothstep(vec2(0), max(w.mul(1.4), vec2(0.012)), d).oneMinus();
  const vis = smoothstep(0.14, 0.45, max(w.x, w.y)).oneMinus();
  return max(e.x, e.y).mul(vis);
};
// the paint's level against this scene's light (./hullLevel.js's paintLevel, its twin)
const paint = (a, gain) => {
  const g = a.mul(gain);
  const room = LEVEL.ceiling - LEVEL.knee;
  const eased = max(a, exp(g.sub(LEVEL.knee).div(room).negate()).oneMinus().mul(room).add(LEVEL.knee));
  return select(gain.lessThanEqual(1), a, select(g.lessThanEqual(LEVEL.knee), g, eased));
};
// the dark-grey spots, softened (./hullPaint.js's SURFACE.soften and softLum, its twin): order kept, tails brought in
const soften = (l, a, b) => {
  const r = l.mul(a.x).div(max(a.y, 1e-4));
  const under = max(r.oneMinus().mul(a.z).oneMinus(), a.w);
  const over = min(r.sub(1).mul(b.x).add(1), b.y);
  return select(a.y.lessThanEqual(0), l, select(r.lessThan(1), under, over).mul(a.y));
};

// The layer's nodes for one material: what the colour and the variants read.
function layer(u) {
  const pos = varying(u.frame.mul(vec4(positionGeometry, 1)).xyz, 'vHsPos');
  const nrm = varying(u.frame.mul(vec4(normalGeometry, 0)).xyz.normalize(), 'vHsNrm');
  const on = u.on.greaterThan(0.5);
  // a face's own plane: the deck and the belly by the hull's length and beam, a wall by its length and height
  const q = select(abs(nrm.y).greaterThan(0.5), pos.zx, vec2(pos.z, pos.y.mul(2).add(pos.x.mul(0.37))));
  const a = cell(q, vec2(...SURFACE.field));
  const b = cell(q.add(7.3), vec2(...SURFACE.plate));
  const k = cell(q.add(41.9), vec2(...SURFACE.block));
  const sl = cell(q.add(17.5), vec2(...SURFACE.slab));
  // (a material taught the level alone, `layer` 0, keeps its own tone and roughness and takes no grime or marks)
  const tone = mix(float(1), a.z.mul(SURFACE.fieldDepth).mul(hash(a.xy).sub(0.5)).add(b.z.mul(SURFACE.plateDepth).mul(hash(b.xy.add(19.7)).sub(0.5))).add(k.z.mul(SURFACE.blockDepth).mul(hash(k.xy.add(53.1)).sub(0.5))).add(sl.z.mul(SURFACE.slabDepth).mul(hash(sl.xy.add(89.3)).sub(0.5))).add(1), u.layer.mul(0.2));
  // grime: subtle cool charcoal weathering, hairline seam cavity AO, and faint turret/reactor darkening
  const edge = max(seamMask(q, vec2(...SURFACE.field)), seamMask(q.add(17.5), vec2(...SURFACE.slab)));
  const g0 = noise(q.div(vec2(210, 130))).mul(0.6).add(noise(q.div(vec2(140, 9)).add(3.1)).mul(0.4));
  const turretBand = smoothstep(60, 140, pos.z).mul(smoothstep(420, 520, pos.z).oneMinus()).mul(smoothstep(135, 195, abs(pos.x))).mul(smoothstep(235, 295, abs(pos.x)).oneMinus());
  const reactorSoot = smoothstep(420, 680, pos.z).mul(smoothstep(220, 340, abs(pos.x)).oneMinus()).mul(0.015);
  const grime = clamp(smoothstep(0.42, 0.85, g0).mul(SURFACE.grime).add(edge.mul(SURFACE.seamAO)).add(turretBand.mul(0.014).add(reactorSoot).mul(noise(q.div(26)))), 0, 0.09).mul(u.layer);
  // how charred the paint is here: 0 clean, 1 burnt through
  const burn = Fn(() => {
    const s = float(0).toVar();
    Loop(SCARS, ({ i }) => {
      If(i.lessThan(u.count), () => {
        const k = u.scars.element(i);
        const d = distance(pos, k.xyz).div(max(abs(k.w), 0.001));
        const ragged = d.add(noise(pos.zx.mul(0.9).add(k.xy)).sub(0.5).mul(0.35)).add(noise(pos.zy.mul(3.1).add(k.yz)).sub(0.5).mul(0.2));
        s.assign(max(s, smoothstep(0.45, 1, ragged).oneMinus()));
      });
    });
    return s;
  })();
  const dnx = dFdx(nrm);
  const dny = dFdy(nrm);
  const specAA = min(float(0.22), dot(dnx, dnx).add(dot(dny, dny)).mul(SURFACE.specAA));
  const rough = a.z.mul(SURFACE.rough[0]).mul(hash(a.xy.add(77.7)).sub(0.5)).add(b.z.mul(SURFACE.rough[1]).mul(hash(b.xy.add(3.3)).sub(0.5))).add(grime.mul(0.5));
  // (each made once in the shader, read by the colour and then by the roughness and metal: settle() assigns both at the
  // top of the fragment's stack, before the colour's branch on `on`. Built first inside that branch, three r187 builds
  // them again where the roughness reads them, outside it, and the marks' loop ran twice)
  const burnV = float(0).toVar('hsBurn');
  const roughV = float(0).toVar('hsRough');
  const settle = () => {
    burnV.assign(select(on, burn.mul(u.layer), float(0)));
    roughV.assign(select(on, rough.mul(u.layer).add(specAA), float(0)));
  };
  return { on, tone, grime, burn: burnV, rough: roughV, settle };
}

function teach(m, own) {
  const L = layer(own.nodes);
  onColor(
    m,
    (dc) => {
      L.settle();
      const raw = dc.rgb;
      const lum0 = max(dot(raw, LUMA), 1e-5);
      const c = raw.mul(soften(lum0, own.nodes.softA, own.nodes.softB).div(lum0));
      const lum = max(dot(c, LUMA), 1e-5);
      // (its hue as the file has it: the level alone moves)
      const levelled = c.mul(paint(lum, own.nodes.gain).div(lum)).mul(L.tone).mul(L.grime.oneMinus());
      const out = mix(levelled, vec3(0.022, 0.02, 0.019), L.burn.mul(0.94));
      return select(L.on, out, raw);
    },
    'hullSurface',
    own.nodes,
  );
  wrap(m, 'setupVariants', (out) => {
    roughness.assign(clamp(mix(roughness.add(L.rough), 0.95, L.burn), 0.38, 1));
    metalness.assign(metalness.mul(L.burn.oneMinus()));
    return out;
  });
}

export function plateHull(root, { white = null } = {}) {
  if (!root?.isObject3D) return 0;
  const scars = hullState(root, { white });
  let taught = 0;
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const list = [].concat(o.material);
    const swapped = list.map((m0) => {
      if (!(m0?.isMeshStandardMaterial || m0?.isMeshStandardNodeMaterial) || !SURFACE.level.test(m0.name ?? '')) return m0;
      const m = asNode(m0);
      if (m.userData.hullSurface) return m;
      // (the mesh's place in the hull's own metres, whatever the hull is mounted in)
      const own = { uHsFrame: { value: new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld) }, uHsOn: SURFACE_ON, uHsLayer: { value: SURFACE.names.test(m0.name ?? '') ? 1 : 0 }, uHsGain: scars.uHsGain, uHsScars: scars.uHsScars, uHsScarCount: scars.uHsScarCount };
      const [softA, softB] = softOf(m0.name ?? '');
      own.uHsSoftA = { value: softA };
      own.uHsSoftB = { value: softB };
      own.nodes = { frame: uniform(own.uHsFrame.value), on: follow(SURFACE_ON, 'float'), layer: uniform(own.uHsLayer.value), gain: follow(scars.uHsGain, 'float'), scars: uniformArray(scars.uHsScars.value, 'vec4'), count: follow(scars.uHsScarCount, 'int'), softA: uniform(softA), softB: uniform(softB) };
      Object.defineProperty(own, 'nodes', { enumerable: false });
      teach(m, own);
      Object.defineProperty(m.userData, 'hullSurface', { value: own, enumerable: false, configurable: true });
      taught++;
      return m;
    });
    o.material = Array.isArray(o.material) ? swapped : swapped[0];
  });
  return taught;
}

