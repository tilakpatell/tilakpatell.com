// The tunnel behind Rick’s portal on the classic renderer: Houdini’s doubly
// periodic fluid (./core.js says what its atlas holds) wrapped round the
// tube from ./geometry.js and flown through, painted through the same six
// colours as the face, so riding through it reads as the same goo the door
// is made of. ./tunnelNodes.js is its twin on the node renderer.
//
// The wall comes at you at `uSpeed` metres a second and winds a little as it
// goes; its frames step along their own optical flow; the pigment paints the
// abyssal emerald of the cavern walls, the electric chartreuse and acid-yellow
// ribbons through it, and its curl glints; rings of light rush past; further
// off the wall is seen through more of the goo; and toward `uMouth` metres it
// rises to the far mouth’s own light, so the tube meets the portal down the
// end with no dark ring between. The same shoulder as the face keeps it green.
//
//   createPortalTunnelMaterial({ blue, level, len, rad, mouth, speed, renderer })
//     → { material, uniforms, update(t, opts), dispose }
//     uniforms: uTime, uFade, uBlue, uSpeed, uLen, uRad, uMouth, uExit (0 … 1: the
//     far mouth rushing in), and the atlas’s
//   PORTAL_TUNNEL_GLSL: tn_goo and tn_proc, for a shader of its own; PORTAL_WALL_GLSL
//     (portalWall: the wall's colour at a point), or PORTAL_TUNNEL_SAMPLER_GLSL, with the samplers

import * as THREE from 'three';
import { TUNNEL_DOMAIN, TUNNEL_FLOW_TOP } from './core';
import { atlasRamp, placeholderTexture, portalLevel } from './assets';
import { PORTAL_FACE_GLSL } from './face';
import { takeTunnel, tunnelUniforms, tunnelUpdate } from './shared';

export const PORTAL_TUNNEL_GLSL = /* glsl */ `
#define TN_FLOW ${String((2 * TUNNEL_FLOW_TOP) / TUNNEL_DOMAIN)}
// the wall's fluid between two frames, wrapped round its tile both ways
vec3 tn_goo(vec2 tuv, float fa, float fb, float k, out float glint) {
  vec2 luv = fract(tuv);
  vec3 fl = texture2D(uTunnelFlow, sw_cell(fa, luv)).rgb;
  vec2 vel = (fl.rg - 0.5) * TN_FLOW;
  vec3 A = texture2D(uTunnel, sw_cell(fa, fract(luv - vel * k))).rgb;
  vec3 B = texture2D(uTunnel, sw_cell(fb, fract(luv + vel * (1.0 - k)))).rgb;
  glint = mix(fl.b, texture2D(uTunnelFlow, sw_cell(fb, luv)).b, k);
  return mix(A, B, k);
}
// before the atlas has come: three arms wound down the wall, their grain folded by their turning
vec4 tn_proc(float around, float flow, float t) {
  float a = around * 6.2831853;
  float wound = a + flow * 0.045 - t * 0.6;
  vec2 q = vec2(cos(wound), sin(wound)) * 1.4 + vec2(flow * 0.035, -t * 0.3);
  float n = sw_fbm(q);
  float n2 = sw_fbm(q * 3.0 + vec2(n * 1.7, t * 0.25));
  float arms = sin(a * 3.0 + flow * 0.11 - t * 2.2 + n * 5.0) * 0.5 + 0.5;
  float pig = smoothstep(0.2, 0.85, arms * 0.46 + n * 0.3 + n2 * 0.24);
  return vec4(0.25 + 0.75 * pig, 1.0, pig, pow(1.0 - abs(2.0 * n2 - 1.0), 7.0) * pig);
}`;

// The wall's colour at a point of it, for a shader of its own (the crossing's
// tunnel): `around` 0 … 1 round it, `flow` metres along it (time folded in),
// `tile` the metres one tile spans; linear, before the shoulder. The host
// declares `uniform sampler2D uTunnel, uTunnelFlow;` with PORTAL_FACE_GLSL
// and PORTAL_TUNNEL_GLSL before it, or takes PORTAL_TUNNEL_SAMPLER_GLSL whole.
export const PORTAL_WALL_GLSL = /* glsl */ `
vec3 portalWall(float around, float flow, float tile, float t, float blue, float hasAtlas) {
  vec3 fr = sw_frame(t, 0.0);
  float glint;
  vec3 S = tn_goo(vec2(around * 2.0 - t * 0.04, flow / tile), fr.x, fr.y, fr.z, glint);
  if (hasAtlas < 0.999) {
    vec4 P = tn_proc(around, flow, t);
    S = mix(P.rgb, S, hasAtlas);
    glint = mix(P.a, glint, hasAtlas);
  }
  vec3 col = sw_ramp(S.b, blue) * (0.45 + 0.7 * smoothstep(0.2, 0.9, S.r)) * 1.15;
  return col + sw_stop(5, blue) * glint * glint * 0.5;
}`;
export const PORTAL_TUNNEL_SAMPLER_GLSL = /* glsl */ `
uniform sampler2D uTunnel, uTunnelFlow;
${PORTAL_FACE_GLSL}
${PORTAL_TUNNEL_GLSL}
${PORTAL_WALL_GLSL}
`;

const UNIFORMS = /* glsl */ `
uniform sampler2D uTunnel, uTunnelFlow;
uniform float uTime, uFade, uBlue, uHasAtlas, uSpeed, uLen, uRad, uMouth, uExit;
`;

const VERT = /* glsl */ `
varying vec2 vUv;
varying float vZ;
varying vec3 vView, vNrm;
void main() {
  vUv = uv;
  vZ = -position.z; // metres ahead of the tube's near end
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  vNrm = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
${UNIFORMS}
${PORTAL_FACE_GLSL}
${PORTAL_TUNNEL_GLSL}
varying vec2 vUv;
varying float vZ;
varying vec3 vView, vNrm;
void main() {
  float flow = vZ + uTime * uSpeed; // (flown through: the wall comes at you)
  float tile = 3.14159265 * uRad;   // (two tiles round the near end)
  vec2 tuv = vec2(vUv.x * 2.0 + vZ * 0.012 - uTime * 0.04, flow / tile);
  vec3 fr = sw_frame(uTime, 0.0);
  float glint;
  vec3 S = tn_goo(tuv, fr.x, fr.y, fr.z, glint);
  if (uHasAtlas < 0.999) {
    vec4 P = tn_proc(vUv.x, flow, uTime);
    S = mix(P.rgb, S, uHasAtlas);
    glint = mix(P.a, glint, uHasAtlas);
  }
  float rel = S.r;
  float pig = S.b;
  vec3 hot = sw_stop(5, uBlue);
  vec3 col = sw_ramp(pig, uBlue) * (0.45 + 0.7 * smoothstep(0.2, 0.9, rel)) * 1.15;
  col += hot * glint * glint * 0.5;
  // a wet sheen where the wall turns from you
  vec3 V = normalize(-vView);
  col += sw_stop(3, uBlue) * pow(1.0 - clamp(abs(dot(normalize(vNrm), V)), 0.0, 1.0), 3.0) * 0.12 * smoothstep(0.4, 0.9, rel);
  // further off, the wall is seen through more of the goo: its light gathers to one green
  float near = 1.0 - smoothstep(30.0, 95.0, vZ);
  col = mix(mix(sw_stop(1, uBlue), sw_stop(2, uBlue), 0.5) * 0.9, col, 0.4 + 0.6 * near);
  // rings of its light rushing past
  float rr = (fract(flow / 16.0 + pig * 0.06) - 0.5) / 0.05;
  col += mix(sw_stop(3, uBlue), sw_stop(4, uBlue), 0.5) * (exp(-rr * rr) * 0.5 + exp(-abs(rr) * 0.45) * 0.1) * (0.3 + 0.7 * near);
  // and the far mouth's light, rising to its own at the mouth: no dark ring between the wall and the portal
  float exitK = smoothstep(uMouth * 0.5, uMouth, vZ);
  col = mix(col, mix(sw_stop(4, uBlue), hot, 0.55) * (1.25 + 0.2 * uExit), exitK);
  gl_FragColor = vec4(sw_peak(col) * uFade, 1.0);
  #include <colorspace_fragment>
}`;

export function createPortalTunnelMaterial({ atlas = true, blue = false, level, len = 150, rad = 4.6, mouth = null, speed = 42, renderer = null } = {}) {
  const ramp = atlasRamp();
  const uniforms = {
    ...tunnelUniforms((value) => ({ value }), { blue, len, rad, mouth, speed }),
    uTunnel: { value: placeholderTexture() },
    uTunnelFlow: { value: placeholderTexture() },
    uHasAtlas: ramp,
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, side: THREE.BackSide, toneMapped: false });
  const stop = !atlas ? () => {} : takeTunnel(portalLevel(level), renderer, (set) => {
    uniforms.uTunnel.value = set.tunnel;
    uniforms.uTunnelFlow.value = set.flow;
  }, ramp);
  return {
    material,
    uniforms,
    update: tunnelUpdate(uniforms),
    dispose() {
      stop();
      material.dispose();
    },
  };
}
