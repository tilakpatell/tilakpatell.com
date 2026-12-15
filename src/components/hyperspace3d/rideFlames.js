// The ride ship's engine flames (rideShip.js): a plume out of each nozzle,
// besides its glow. Each is an open cone pointing back from the nozzle, drawn
// as light added to what is behind it: white-hot where it leaves the nozzle
// and down its middle, its engines' colour toward its tip and its edges,
// fading out along it, flickering. Seen from behind, as the chase camera
// mostly sees it, it is a hot disc going down into the cone; banked, its
// length shows.
//
// Its colour, its flicker and how fast it answers the push are the exhaust
// spec's (lib/flight/exhaustSpec.js) when the ship's kind is known: the
// colour its kind shows on screen, the drive's turbulence (noise that never
// repeats, never a loop), and its spool, longer the bigger the ship.
//
// engineFlames(root, engines, colour, length, { kind }) → { material, flames, update(clock, push), dispose() }
// root: the ship's copy, in its own frame (its nose −z, its back +z: the
// glows' frame). engines: [x, y, z] each, in that frame (lib/jumpShip.js's).
// colour: [r, g, b], sRGB. length: the ship's, in that frame. push, 0 … 1:
// how hard the engines burn (a cruise 0.2, the plume FLAME.long; weaving,
// flying on into the light, more, up to about three times as long; braking
// out of hyperspace, none, a stub). `material.opacity` is
// the flames' share, as the ship's fade sets every material's.

import * as THREE from 'three';
import { FLICKER_GLSL, exhaustOf, flicker } from '../../lib/flight/exhaustSpec';

// as shares of the ship's length: how long a plume is at a cruise, how wide at the nozzle
export const FLAME = Object.freeze({ long: 0.3, wide: 0.05, most: 1 });

const VERT = /* glsl */ `
varying float vAlong;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vAlong = position.z;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
uniform float uOpacity;
uniform float uTurb;
varying float vAlong;
${FLICKER_GLSL}
varying vec3 vNormal;
varying vec3 vView;
void main() {
  // (its middle, where the cone is seen end on, is its hottest)
  float face = abs(dot(normalize(vNormal), normalize(vView)));
  float core = pow(face, 1.6);
  // (turbulence: the spec's noise, carried down the jet at its own speed)
  float flick = 1.0 + uTurb * exhaustFlicker(uTime - vAlong * 0.6, 0.0);
  float body = pow(max(1.0 - vAlong, 0.0), 1.7) * flick;
  vec3 col = mix(vec3(1.0), uColor, smoothstep(0.05, 0.6, vAlong + (1.0 - core) * 0.45));
  float a = clamp(body * (0.3 + 0.7 * core) * uOpacity, 0.0, 1.0);
  gl_FragColor = vec4(col * 1.7, a);
  #include <colorspace_fragment>
}
`;

// light added to what is behind it, as much as its alpha (rideShip.js's glows' blending)
const ADDED = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

// a cone a unit long and a unit wide at its open base, the base at z = 0 and its point at z = 1
function coneGeometry() {
  const g = new THREE.ConeGeometry(1, 1, 14, 1, true);
  g.translate(0, 0.5, 0);
  g.rotateX(Math.PI / 2);
  return g;
}

export function engineFlames(root, engines, colour, length, { kind = null } = {}) {
  const spec = kind ? exhaustOf(kind) : null;
  const turbulence = spec?.turbulence ?? 0.08;
  const spool = spec?.spool ?? { up: 0.45, down: 0.8 };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uColor: { value: new THREE.Color().setRGB(colour[0], colour[1], colour[2], THREE.SRGBColorSpace) }, uTime: { value: 0 }, uOpacity: { value: 1 }, uTurb: { value: turbulence * 2 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
    ...ADDED,
  });
  const geometry = coneGeometry();
  const long = FLAME.long * length;
  const wide = FLAME.wide * length;
  const flames = [];
  for (const at of Array.isArray(engines) ? engines : []) {
    if (!Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite)) continue;
    const m = new THREE.Mesh(geometry, material);
    m.name = 'engine-flame';
    m.position.set(at[0], at[1], at[2]);
    m.scale.set(wide, wide, long);
    m.renderOrder = 1.6; // (over its own hull, with the glows)
    m.frustumCulled = false;
    root.add(m);
    flames.push(m);
  }
  // the push as the drive gives it: a critically damped follow at the
  // spool's time, quicker lighting up than dying down (engines.js's follow)
  let now = null;
  let last = null;
  return {
    material,
    flames,
    update(clock, push = 0.2) {
      const want = Math.min(Math.max(Number(push) || 0, 0), FLAME.most);
      const dt = last === null ? 0 : Math.min(Math.max(clock - last, 0), 0.1);
      last = clock;
      now = now === null ? want : now + (want - now) * (1 - Math.exp((-2 * dt) / (want > now ? spool.up : spool.down)));
      const p = now;
      material.uniforms.uTime.value = clock;
      material.uniforms.uOpacity.value = material.opacity * Math.min(1, 0.35 + p * 1.6);
      flames.forEach((m, i) => {
        const flutter = flicker(clock, i + 1, turbulence * 1.5);
        m.scale.z = Math.min(long * (0.45 + p * 2.75) * flutter, 0.98 * length); // (never as long as the ship, however it flickers)
        m.scale.x = m.scale.y = wide * (0.85 + 0.3 * Math.min(p, 1));
      });
    },
    dispose() {
      for (const m of flames) m.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
