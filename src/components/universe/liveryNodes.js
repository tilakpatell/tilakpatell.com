// livery.js on the node renderer: the same paint job and rim, the same
// workings (./liveryCore.js) and uniforms, taught as node hooks
// (lib/three/hookNodes.js) where livery.js swaps three's chunks:
//
//   map_fragment's paint           onColor (diffuseColor once the texture's read)
//   emissivemap_fragment's rim     onLight (added to the light out, as the emissive is: the fill's rim, the
//                                  key's thin edge from behind and the hull's own fill in its shade)
//   the fill's light, scaled       onDirect (the directional light from the rim's way)
//
// A classic material comes back as its node twin, on the mesh in its
// place. Every material a livery teaches reads one node a uniform, so they
// share their programs as the GLSL's did.
//
// createLivery({ light }) → { apply(root, fit, { clone, only }), set(paint),
//   rim({ colour, dir, key, back }), dispose() }
// complement(key) → [r, g, b]

import { cameraViewMatrix, clamp, diffuseColor, dot, max, metalness, min, mix, normalView, normalize, positionViewDirection, pow, select, smoothstep, vec3, vec4 } from 'three/tsl';
import { asNode, follow, isSun, onColor, onDirect, onLight } from '../../lib/three/hookNodes';
import { BACK_EDGE, EDGE_FROM, createLiveryWith } from './liveryCore';

export { complement } from './liveryCore';

// one uniform node a { value } (the core's are shared by the whole ship)
const nodes = new WeakMap();
const held = (holder) => {
  if (!nodes.has(holder)) nodes.set(holder, follow(holder));
  return nodes.get(holder);
};

function teach(material, uniforms) {
  const m = asNode(material);
  const u = Object.fromEntries(Object.entries(uniforms).map(([k, h]) => [k, held(h)]));
  // after the texture's been read into diffuseColor (linear)
  onColor(
    m,
    (diffuse) => {
      const bare = diffuse.rgb;
      const lum = dot(bare, vec3(0.2126, 0.7152, 0.0722));
      const top = max(bare.r, max(bare.g, bare.b));
      const sat = select(top.greaterThan(0.0001), min(bare.r, min(bare.g, bare.b)).div(top).oneMinus(), 0);
      const redLead = select(top.greaterThan(0.0001), bare.r.sub(max(bare.g, bare.b)).div(top), 0);
      const marked = max(max(smoothstep(u.paintFit.y, u.paintFit.z, sat), smoothstep(u.paintRed.x, u.paintRed.y, redLead)), u.paintDark.z.mul(smoothstep(u.paintDark.x, u.paintDark.y, lum).oneMinus()));
      const shade = clamp(pow(lum.div(u.paintFit.x), 0.7), 0.3, 1.5);
      const coat = min(mix(u.paintHull, u.paintTrim, marked).mul(shade), vec3(1));
      return select(u.paintOn.greaterThan(0), mix(bare, coat, u.paintOn.mul(smoothstep(u.paintFit.w.mul(0.5), u.paintFit.w, lum))), bare);
    },
    'paint',
    u,
  );
  // with the emissive: the edges (n·v grazing, cubed) that face the rim's light
  // and the key's own light round them from behind (livery.js)
  const rimV = () => normalize(cameraViewMatrix.mul(vec4(u.uRimDir, 0)).xyz);
  const backV = () => normalize(cameraViewMatrix.mul(vec4(u.uBackDir, 0)).xyz);
  onLight(
    m,
    (light) => {
      const graze = clamp(dot(normalView, positionViewDirection), 0, 1).oneMinus();
      const edge = pow(graze, 3);
      const thin = smoothstep(EDGE_FROM, 1, graze);
      let back = u.uBackColour.mul(BACK_EDGE).mul(diffuseColor.rgb).mul(thin.mul(thin)).mul(clamp(dot(backV(), positionViewDirection).negate(), 0, 1)).mul(clamp(dot(normalView, backV()).add(0.35), 0, 1));
      // (metal's own reflection already gives that edge: livery.js)
      if (m.isMeshStandardMaterial) back = back.mul(metalness.oneMinus());
      // (the hull's own light in its shade, liveryCore.js's HULL_FILL: from the fill's way, wrapped to none on the far
      // side, on paint and metal alike: livery.js's)
      const fill = diffuseColor.rgb.mul(u.uHullFill).mul(clamp(dot(normalView, rimV()).mul(0.5).add(0.5), 0, 1));
      return light.add(u.uRimColour.mul(u.uRimStrength).mul(edge).mul(max(0, dot(normalView, rimV())))).add(back).add(fill);
    },
    'paint:rim',
  );
  // the directional light that comes from the rim's way (the fill), scaled
  onDirect(
    m,
    (input, call) => {
      if (!isSun(input.lightNode)) return call();
      const isFill = dot(input.lightDirection, rimV()).greaterThan(0.9999);
      const k = select(isFill, u.uFillScale, 1);
      // (greyed as livery.js's: its colour toward its own brightness, by uFillGrey, the fill only)
      const grey = select(isFill, u.uFillGrey, 0);
      const c = input.lightColor;
      return call({ ...input, lightColor: mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), grey).mul(k) });
    },
    'paint:fill',
  );
  m.userData.painted = true;
  // (its uniform nodes, for a look in: kept out of a clone's copy of userData)
  Object.defineProperty(m.userData, 'paint', { value: u, enumerable: false, configurable: true });
  return m;
}

export const createLivery = (o) => createLiveryWith(teach, o);
