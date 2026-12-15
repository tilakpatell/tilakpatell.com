// A jump's ship, and a crossing's traffic, in the one picture
// (lib/three/picture.js; docs/superpowers/HANDOFF-one-picture.md): drawn
// through the film at the one exposure, lit by one key that casts a real
// shadow, and in the shade by nothing but the light round it, a dome drawn
// as it shows, turned into the light that photographs as that. Out in
// space (`space`): no ground under it and no air.
//
// What lights it:
//   - in hyperspace's tunnel, the tunnel: its walls round it (tunnel.js's
//     colours, as they show: an ultramarine body, its lit facets and its
//     ribbons, darker behind) and, ahead, the violet glow round its small
//     white heart, which is the key: the light the ship is flying into;
//   - through a great portal, the map's star (rideShip.js's mapLights, the
//     key) and the dark of space, the portal's light ahead in its colour.
//
//   tunnelDome(look) → a ShaderMaterial, the tunnel as its light comes from all round
//   portalDome(rim) → a ShaderMaterial, space with the portal ahead in `rim` ([r, g, b])
//   ridePicture({ renderer, scene, sun, crossing, rim, tier, span }) → lib/three/picture.js's
//     joinPicture handle, joined in space, `sun` the key (its direction from its place toward its
//     target is where the light comes from); `crossing` a crossing's name (its dome the portal's,
//     in `rim`), else the tunnel's
//   heartFlicker(clock) → the heart's light now, of its whole, 0.7 … 1

import * as THREE from 'three';
import { joinPicture } from '../../lib/three/picture';
import { device } from '../../lib/device';
import { TUNNEL_LOOK } from './tunnel';

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// (down the tunnel is −z, as the camera looks: a is the cosine off it)
const TUNNEL_FRAG = /* glsl */ `
uniform vec3 uDeep, uMid, uAzure, uViolet, uCore;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float a = -d.z;
  float round6 = 0.5 + 0.5 * sin(6.0 * atan(d.y, d.x));
  vec3 wall = mix(uMid, uAzure, 0.25 + 0.35 * round6);
  vec3 c = mix(uDeep, wall, smoothstep(-0.9, 0.2, a));
  c = mix(c, uViolet, smoothstep(0.82, 0.96, a));
  c = mix(c, uCore, smoothstep(0.975, 0.997, a));
  gl_FragColor = vec4(c, 1.0);
}`;

const PORTAL_FRAG = /* glsl */ `
uniform vec3 uSpace, uRim;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float a = -d.z;
  gl_FragColor = vec4(uSpace + uRim * 0.85 * smoothstep(0.78, 0.97, a), 1.0);
}`;

const vec = (c) => new THREE.Vector3(c[0], c[1], c[2]);
const dome = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: DOME_VERT, fragmentShader, uniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false });

export const tunnelDome = (look = TUNNEL_LOOK) =>
  dome(TUNNEL_FRAG, {
    uDeep: { value: vec(look.deep) },
    uMid: { value: vec(look.mid) },
    uAzure: { value: vec(look.azure) },
    uViolet: { value: vec(look.violet) },
    uCore: { value: vec(look.core) },
  });

// (scene.js's SPACE, the deep blue-black behind the stars)
const SPACE = [3 / 255, 7 / 255, 18 / 255];
export const portalDome = (rim = [1, 1, 1]) => dome(PORTAL_FRAG, { uSpace: { value: vec(SPACE) }, uRim: { value: vec(rim) } });

// the heart's flicker (rideShip.js's rim had it), laid on the key after the picture sets its level
export const heartFlicker = (clock) => 0.85 + 0.15 * Math.sin(clock * 11) * Math.sin(clock * 6.3 + 1);

const TIER = { low: 'low', mid: 'mid', high: 'high', ultra: 'ultra' };

export function ridePicture({ renderer, scene, sun, crossing = null, rim = null, tier = TIER[device().detail] ?? 'high', span = null }) {
  const material = crossing ? portalDome(rim ?? [1, 1, 1]) : tunnelDome();
  const at = sun.target?.position ?? new THREE.Vector3();
  const sunDir = sun.position.clone().sub(at).normalize();
  const picture = joinPicture({ renderer, scene, tier, sun, sunDir, dome: { material, drawn: 'picture' }, space: true, span });
  const dispose = picture.dispose;
  return Object.assign(picture, {
    dispose() {
      dispose();
      material.dispose();
    },
  });
}
