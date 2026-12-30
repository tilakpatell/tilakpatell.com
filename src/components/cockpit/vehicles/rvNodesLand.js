// rv.js on the node renderer: the sky, the land’s haze and the world
// outside the windshield (the mesas, the scrub, the power line and the
// fences), the shapes copied line for line. What differs, and why:
// - The sky dome’s ShaderMaterial (SKY_VERT, SKY_FRAG) is a basic node
//   material whose colourNode is SKY_FRAG line for line, and the land’s
//   haze below the horizon (LAND_FRAG) the same; the uniforms are uniform
//   nodes under the GLSL’s names, on `material.uniforms`, so the frame code
//   writes `.value` as before. The ShaderMaterial’s defaults are kept: no
//   fog, one pass.
// - hazy()’s onBeforeCompile (the distance haze before the tone mapping)
//   is an onLight hook (lib/three/hookNodes.js) on the light leaving the
//   surface, keyed as the GLSL’s program was; its `rush` (the map read with
//   a bias, the blur of speed) is the material’s colourNode, and its
//   `extra` takes that colour and gives it back changed (the ground’s
//   large-scale variation) where the GLSL’s took the shader. A classic
//   material (a model’s) is hazed as its node twin, which hazy returns: the
//   caller puts it on the model in the original’s place.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, asin, atan, clamp, degrees, dot, exp, float, materialColor, materialReference, max, mix, normalize, positionLocal, positionView, pow, select, sin, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';
import { asNode, onLight } from '../../../lib/three/hookNodes';
import { DUSK_SINK } from './rvNodesKit';
import { SKY } from './rvCabHero';

export { FENCE_PERIOD, PERIOD, fences, horizonColour, powerLine, scatter } from './rvNodesKit';
export { mesaGeometry } from './rvMesa';

// ── the sky ──

// The sky: the photographed evening sky (range-compressed in the file, as
// the games store it), sinking as the sun goes down; the dusk after it, the
// night, the sun itself, far ranges along the horizon, and the haze the
// land fades into. `uLift` is the RV rising: the far ranges go, and the
// land’s haze (landMaterial, below the horizon) is all that’s left of the
// ground. SKY_FRAG’s photo() and ridge(), as nodes.
const photoOf = (u, d, map = u.uPhoto, sink = u.uSink) => {
  const el = degrees(asin(clamp(d.y, -1, 1))).add(sink);
  const pu = atan(d.z, d.x).div(6.2831853).add(0.5).add(u.uShift);
  const pv = float(1).sub(float(90).sub(clamp(el, -11, 90)).div(SKY.span));
  const l = pow(map.sample(vec2(pu, clamp(pv, 0.002, 0.998))).rgb, vec3(2.2));
  return l.div(max(vec3(1).sub(l), vec3(0.004)));
};
const ridge = (a) =>
  float(0.004).add(
    float(0.011).mul(
      float(0.5)
        .add(sin(a.mul(3).add(1.3)).mul(0.3))
        .add(sin(a.mul(7).add(2.1)).mul(0.16))
        .add(abs(sin(a.mul(19).add(0.4))).mul(0.08))
        .add(abs(sin(a.mul(43).add(2.7))).mul(0.04)),
    ),
  );

// u: { uPhoto (a texture node, or none), uHasPhoto, uShift, uSink, uDusk,
// uNight, uSunK, uLift, uTint, uSun, uSunCol, uHaze }, uniform nodes; and
// where the dusk's rendered sky came, uPhotoDusk (its texture node) and uHasDusk
export function skyMaterial(u) {
  // (vDir: the dome’s own position, its direction from your eye)
  const d = normalize(positionLocal);
  const h = d.y;
  const dir = normalize(d.xz.add(vec2(1e-5)));
  const toward = max(dot(dir, normalize(u.uSun.xz)), 0);
  const plain = mix(vec3(0.95, 0.66, 0.42), vec3(0.24, 0.38, 0.66), smoothstep(0, 0.5, h));
  // (no photograph, no texture to read: the GLSL’s other side of uHasPhoto)
  const day = u.uPhoto?.isTextureNode ? select(u.uHasPhoto.greaterThan(0.5), photoOf(u, d).mul(u.uTint), plain) : plain;
  // dusk: the afterglow low where the sun went, violet over it, blue up high
  const glow = mix(vec3(0.42, 0.16, 0.12), vec3(1.15, 0.42, 0.13), pow(toward, 3));
  let dusk = mix(glow, vec3(0.16, 0.11, 0.27), smoothstep(0, 0.2, h));
  dusk = mix(dusk, vec3(0.03, 0.045, 0.12), smoothstep(0.12, 0.65, h));
  // (rendered, the sun just down, sinking on with the evening; else painted)
  if (u.uPhoto?.isTextureNode && u.uPhotoDusk?.isTextureNode) dusk = select(u.uHasDusk.greaterThan(0.5), photoOf(u, d, u.uPhotoDusk, u.uSink.sub(DUSK_SINK)).mul(mix(vec3(1), u.uTint, 0.3)).mul(0.55), dusk);
  const night = mix(vec3(0.028, 0.04, 0.09).add(vec3(0.05, 0.022, 0.018).mul(pow(toward, 4))), vec3(0.003, 0.005, 0.016), smoothstep(0, 0.4, h));
  let c = mix(day, mix(day.mul(0.22), dusk, 0.85), u.uDusk);
  c = mix(c, night, u.uNight);
  const sd = max(dot(d, normalize(u.uSun)), 0);
  c = c.add(u.uSunCol.mul(u.uSunK).mul(smoothstep(0.99993, 0.99997, sd).mul(26).add(pow(sd, 900).mul(3)).add(pow(sd, 60).mul(0.35)).add(pow(sd, 8).mul(0.1))));
  // far ranges along the horizon, then the haze
  const a = atan(d.x, d.z.negate());
  const rh = ridge(a);
  const keep = float(1).sub(u.uLift);
  c = mix(c, u.uHaze.mul(0.8), float(1).sub(smoothstep(rh.sub(0.0015), rh.add(0.0015), h)).mul(keep));
  c = mix(c, u.uHaze, float(1).sub(smoothstep(-0.004, 0.07, h)).mul(0.55).mul(keep));
  // from up high: the air along the horizon, faintly lit, over the dark land
  c = c.add(vec3(0.012, 0.02, 0.05).mul(u.uLift).mul(exp(max(h, 0).negate().mul(26))));
  const m = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  m.forceSinglePass = true; // (a ShaderMaterial's)
  m.colorNode = vec4(c, 1);
  m.uniforms = u;
  return m;
}

// Everything below the horizon, in the land's own haze: the colour the ground
// fades to with distance. Drawn over the sky and its stars and under the
// land, so wherever the ground ends (its edge, the far end of the view) there
// is no seam, and no star shows through from under the world. As the RV
// rises (`uLift`) the haze stands a little higher: the air along the horizon.
// u: { uHaze, uLift }, the sky’s own
export function landMaterial(u) {
  const h = normalize(positionLocal).y;
  const a = float(1).sub(smoothstep(float(-0.004).sub(u.uLift.mul(0.012)), float(0.002).add(u.uLift.mul(0.06)), h));
  const m = new MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false });
  m.forceSinglePass = true;
  m.colorNode = vec4(u.uHaze, a);
  m.uniforms = u;
  return m;
}

// ── the world outside ──

// Distance haze over the land's materials, in linear light before the tone
// mapping, the colour shared (it follows the time of day). `rush`: the
// surface is one that scrolls under you (the ground, the road).
// haze: { color, k, rush }, uniform nodes; extra(colour, material) → the
// surface’s colour changed, or nothing. Returns the material hazed: the one
// given, or a classic one’s node twin.
export function hazy(material, haze, key, extra, { rush = false } = {}) {
  const mat = asNode(material);
  // what rushes by under the wheels is read from a coarser copy of its
  // picture the faster it goes (the blur of speed), so its grain doesn't
  // crawl or strobe from frame to frame in the time-lapse
  let colour = rush && mat.map ? materialReference('color', 'color').mul(texture(mat.map).bias(haze.rush)) : null;
  if (extra) colour = extra(colour ?? materialColor, mat) ?? colour;
  if (colour) mat.colorNode = colour;
  onLight(
    mat,
    (light) => {
      const hz = float(1).sub(exp(positionView.length().negate().mul(haze.k)));
      return mix(light, haze.color, hz.mul(hz).mul(float(3).sub(hz.mul(2))));
    },
    `rv-haze-${key}${rush ? '-rush' : ''}`,
    haze,
  );
  return mat;
}
