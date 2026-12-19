// The livery's workings without its look (./livery.js says what a paint job
// and the rim are): which materials take a paint, the uniforms the whole
// ship shares, and what set and rim write into them. How a material is
// taught them is handed in, `teach(material, uniforms) → the material that
// wears it`: livery.js's GLSL patch, or liveryNodes.js's node hooks (which
// hand back the material's node twin, so a mesh is given what comes back).
//
// createLiveryWith(teach, { light }) → { apply(root, fit, { clone, only }), set(paint),
//   rim({ colour, dir, key, back }), dispose() }
//   light: { key, fill, rim, back, grey }, how the hull takes the light (SHIP_PROFILE.light,
//   a hero ship's, unless it's given another: a capital ship's, capitalLight.js;
//   `back`, the starlight rim's strength, BACK where it gives none)
//   back: { dir (the way toward the key, in the world), strength (the key's
//   intensity) }, the key's own light round the edges as it comes from behind
//   the ship (livery.js says how), each frame; none, none of it
// complement(key) → [r, g, b]
// BACK: the starlight rim's strength, of the key's light

import * as THREE from 'three';
import { SHIP_PROFILE } from '../../lib/three/gltf';

const lit = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial));

const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// The key behind a ship lights a thin line round it, as a sun behind a
// spacecraft does in every film and in Squadrons (grazing light, scattered
// toward you off its edges): this much of the key's own light, at the most,
// on an edge that faces it straight behind the ship (livery.js's RIM)
export const BACK = 0.55;

// That line's shape: a thin Fresnel edge that carries the hull's own colour, not a
// glow laid over the ship. It rises only in the last EDGE_FROM of grazing
// (1 − n·v from EDGE_FROM to 1: the last ~15° to the silhouette, squared,
// so it starts as a hairline), times the surface's albedo, times
// BACK_EDGE: matched so a backlit X-wing's box reads no darker than the old
// wide term (graze⁴, colourless) did, till the ship-light lane's key and exposure
// work lets it come down. Measured 2026-12-16 on main after #2890: the X-wing at
// `far-rim`, High, the camera turned to face the star (camera·key 0.99), the
// ship's box mean (Rec. 709 of the sRGB bytes) 0.162 old, 0.144 at 2.4, 0.152
// at 4.8, 0.159 at 8, 0.162 at 9.5; front-lit, 0.148 at every value.
export const EDGE_FROM = 0.74;
export const BACK_EDGE = 9.5;

// The key's opposite hue at the key's own brightness: 1 − the key (taken at
// its brightest channel, so a dim key isn't read as a dark one), scaled back
// to the key's luminance. A white key has no opposite: a grey of its
// luminance.
export function complement(key) {
  const top = Math.max(key[0], key[1], key[2]);
  const l = luminance(key);
  if (top <= 0) return [0, 0, 0];
  const c = key.map((v) => 1 - v / top);
  const lc = luminance(c);
  if (lc < 1e-4) return [l, l, l];
  return c.map((v) => (v * l) / lc);
}

// A hull's own light in its shade, in open space (2026-12-16, the live fix "a ship's shade reads from the chase
// seat"): the irradiance, in the map's unit (the home key is 2.35), that a face turned to the fill's way takes,
// falling to none on a face turned from it (a wrap: half at the terminator). It stands for what a real hull has
// that the map's probe does not carry: the sky and nebulae's diffuse at the eye's exposure, light off the ship's own
// plating, and its running lights. The chase camera mostly sees the side away from the star, which had only the
// sky's floor (skyLevel.js, about 0.1): the X-wing's shade read 16 of 255 on the owner's GPU, 28 % of the hull under
// 40. One number, for the ship-light lead's lighting model to retune; rocks don't take it (they have no livery).
export const HULL_FILL = 0.35;

export function createLiveryWith(teach, { light = SHIP_PROFILE.light } = {}) {
  const shared = {
    paintHull: { value: new THREE.Color() },
    paintTrim: { value: new THREE.Color() },
    paintOn: { value: 0 },
    uRimColour: { value: new THREE.Color(0, 0, 0) },
    uRimDir: { value: new THREE.Vector3(0, 1, 0) },
    uRimStrength: { value: light.rim },
    uFillScale: { value: light.fill / light.key },
    // (how much of the fill's colour it takes out, toward its own brightness: none on a hero ship; a capital's grey plating, capitalLight.js)
    uFillGrey: { value: Math.min(1, Math.max(0, light.grey ?? 0)) },
    uBackColour: { value: new THREE.Color(0, 0, 0) },
    uBackDir: { value: new THREE.Vector3(0, 1, 0) },
    // (HULL_FILL as a radiance, E / π, on in space: rim()'s `shade`)
    uHullFill: { value: 0 },
  };
  const backK = light.back ?? BACK;
  const grey = Math.min(1, Math.max(0, light.grey ?? 0));
  const noPaint = { value: 0 };
  const copies = [];
  // (a material taught in place but handed back as another, its node twin:
  // the next mesh that shares it is given the same one)
  const taught = new WeakMap();
  return {
    apply(root, fit, { clone = false, only = null, shade = null } = {}) {
      const uniforms = {
        ...shared,
        paintFit: { value: new THREE.Vector4(fit.mid, fit.marks[0], fit.marks[1], fit.keep) },
        paintDark: { value: new THREE.Vector4(...(fit.dark ?? [0, 0.001, 0]), 0) },
        // (how far red leads green and blue, of the brightest, where a texel becomes a marking: the X-wing's pale
        // stripe texels are too washed out for the saturation's band; none past 1, so a fit without it is as it was)
        paintRed: { value: new THREE.Vector2(...(fit.red ?? [2, 3])) },
      };
      const shadeUniforms = shade ? { ...uniforms, paintOn: noPaint } : null;
      const one = (m) => {
        if (taught.has(m)) return taught.get(m);
        const paint = !only || only.test(m.name);
        const litOnly = !paint && Boolean(shade && shade.test(m.name));
        if (!lit(m) || m.userData.painted || (!paint && !litOnly)) return m;
        const p = teach(clone ? m.clone() : m, paint ? uniforms : shadeUniforms);
        if (clone) copies.push(p);
        else if (p !== m) taught.set(m, p);
        return p;
      };
      root.traverse((o) => {
        if (!o.isMesh || o.userData.noPaint || o.userData.ink) return;
        o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      });
      return root;
    },
    // a paint from paint.js (the factory's has no hull: the texture as it is)
    set(paint) {
      shared.paintOn.value = paint?.hull ? 1 : 0;
      if (!paint?.hull) return;
      shared.paintHull.value.set(paint.hull);
      shared.paintTrim.value.set(paint.trim);
    },
    // the light on its edges (lighting.js's fill), each frame
    // (`there`: how much of a fill there is to light an edge, 0 … 1. The key's complement is that fill's tint, so
    // with no fill, one star out in space, it lights nothing: at 1 whatever the fill it drew cyan faces on a hull
    // under a warm key, from the way of a light that was not there)
    rim({ colour, dir, key, back = null, shade = 0, there = 1 }) {
      shared.uHullFill.value = (HULL_FILL / Math.PI) * Math.max(0, shade);
      if (Array.isArray(colour)) shared.uRimColour.value.setRGB(colour[0], colour[1], colour[2]);
      else shared.uRimColour.value.copy(colour);
      if (key) {
        const c = complement(Array.isArray(key) ? key : [key.r, key.g, key.b]);
        const r = shared.uRimColour.value;
        const t = Math.max(0, Math.min(1, there));
        r.setRGB((r.r + c[0] * t) / 2, (r.g + c[1] * t) / 2, (r.b + c[2] * t) / 2);
      }
      // (greyed as the fill is, by light.grey: half the fill's colour and half the key's cool complement, it was the
      // blue a capital ship's underside took, its whole face grazing toward the fill seen from below)
      if (grey > 0) {
        const r = shared.uRimColour.value;
        const l = 0.2126 * r.r + 0.7152 * r.g + 0.0722 * r.b;
        r.setRGB(r.r + (l - r.r) * grey, r.g + (l - r.g) * grey, r.b + (l - r.b) * grey);
      }
      if (Array.isArray(dir)) shared.uRimDir.value.set(dir[0], dir[1], dir[2]);
      else shared.uRimDir.value.copy(dir);
      // (the key's light, its colour as the key is, from behind)
      const bc = shared.uBackColour.value;
      if (!back || !key) bc.setRGB(0, 0, 0);
      else {
        const k = backK * Math.max(0, back.strength ?? 1);
        if (Array.isArray(key)) bc.setRGB(key[0] * k, key[1] * k, key[2] * k);
        else bc.copy(key).multiplyScalar(k);
        if (Array.isArray(back.dir)) shared.uBackDir.value.set(back.dir[0], back.dir[1], back.dir[2]);
        else shared.uBackDir.value.copy(back.dir);
      }
    },
    dispose() {
      for (const m of copies) m.dispose();
      copies.length = 0;
    },
  };
}
