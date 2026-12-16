// The six original Blender meshes carry linear radiance, including values
// above one. Each bell has a different turbulent sheath, core and 149 sparks.
// Keep that silhouette and move the hot spots down it in nozzle coordinates.
import * as THREE from 'three';
import { loadBytes } from '../../lib/assetLoad';
import { exhaustOf, flicker, lightOf } from '../../lib/flight/exhaustSpec';

// The drawn jets keep their look; their physics is the exhaust spec's
// (lib/flight/exhaustSpec.js), as every other ship's: the throttle and the
// boost answer at the drive's spool (unless the caller hands them already
// spooled, as the flight map's engines do), the brightness flickers as the
// drive's turbulence does, and with `light` the jets light what's round them
// in the colour of their hottest gas, by how hard they burn.
const SPEC = exhaustOf('cruiser');
// (the lamp's strength at full throttle, in candela per square of the can's size: lights the saucer's rim and what's just behind it)
const LAMP = 40;

// How hard the sheath burns for a drive: as asked up to KNEE, a third of the rest over it. The six layers add, so at
// the cruise and the boost their sum was flat white from the can to half way down the jet and the sculpt's violet
// and cyan were gone; over the knee the jet now says its thrust by its length, its width and its flow, and keeps them.
const KNEE = 0.6;
export const heat = (drive) => (drive <= KNEE ? drive : KNEE + (drive - KNEE) / 3);

const vertexShader = /* glsl */ `
  uniform float flow;
  uniform float side;
  uniform float spark;
  varying vec3 energy;
  varying vec2 plane;
  varying vec2 sight;
  void main() {
    vec3 p = position;
    float y = max(0., p.y);
    float t = y / 3.44;
    float theta = atan(p.z, p.x);
    float wave = sin(y * 6.9 - flow + side + 2. * theta);
    float curl = sin(y * 11. - flow * 1.34 + 3. * theta);
    float hot = 1. + (.05 + .25 * t) * wave + .12 * curl;
    if (spark > .5) {
      // All sixteen vertices of each spark travel together.
      float phase = fract(floor(float(gl_VertexID) / 16.) * .618034 + flow * .084 + side);
      p.y += .88 * (phase - .5);
      hot *= smoothstep(.0, .18, phase) * (1. - smoothstep(.7, 1., phase)) * smoothstep(.05, .35, p.y);
    } else {
      p.xz *= 1. + t * (.12 * wave + .055 * curl);
      p.xz += t * .058 * vec2(sin(y * 4.9 - flow + side), cos(y * 4.5 - flow * .8 - side));
    }
    energy = color * hot;
    plane = normal.xz;
    vec4 eye = modelViewMatrix * vec4(p, 1.);
    // Only the direction across the jet matters, also when banked or
    // hundreds of thousands of scene units from the world origin.
    sight = vec2(dot(-eye.xyz, modelViewMatrix[0].xyz), dot(-eye.xyz, modelViewMatrix[2].xyz));
    gl_Position = projectionMatrix * eye;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float spark;
  uniform float power;
  uniform vec3 tint;
  varying vec3 energy;
  varying vec2 plane;
  varying vec2 sight;
  void main(){
    float density = abs(dot(normalize(plane + 1e-9), normalize(sight + 1e-9)));
    float strength = mix(.44 * density * density, 1., spark);
    // The original film transform rolls the brilliant cyan centre into
    // white. Keep cooler, less energetic streamers blue at the edges.
    vec3 light = energy;
    light += vec3(.79, .22, .13) * energy.g;
    light += vec3(.32, .28, .11) * max(0., energy.b - energy.g) * smoothstep(.018, .44, energy.g);
    vec3 c = 1. - exp(-light * strength * power * tint * 1.18);
    gl_FragColor = vec4(c, max(c.r, max(c.g, c.b)));
  }
`;

function layers(buffer) {
  const meshes = [];
  let offset = 0;
  while (offset < buffer.byteLength) {
    const [count, length, spark] = new Uint32Array(buffer, offset, 3);
    const x = new Float32Array(buffer, offset + 12, 1)[0];
    offset += 16;
    if (!count || !length || spark > 1 || !Number.isFinite(x) || offset + 24 * count + 2 * length > buffer.byteLength) throw new Error('Invalid exhaust');
    const position = new Float32Array(buffer, offset, count * 3);
    const radiance = new Float32Array(buffer, offset + count * 12, count * 3);
    const indices = new Uint16Array(buffer, offset + count * 24, length);
    meshes.push({ position, radiance, indices, spark, x });
    offset += 24 * count + 2 * length;
  }
  if (meshes.length !== 6) throw new Error('Incomplete exhaust');
  return meshes;
}

// The ship's hull points +Z, its mounted flight-map pivot points -Z.
// `unit` converts one metre in the original Blender scene to this frame.
export function cruiserPlasma(parent, mouths, unit, aft, load = loadBytes, { spooled = false, light = false } = {}) {
  const root = new THREE.Group();
  const now = { throttle: null, boost: 0, t: 0 };
  const follow = (key, want, dt) => {
    if (now[key] === null) return (now[key] = want);
    const tau = want > now[key] ? SPEC.spool.up : SPEC.spool.down;
    return (now[key] += (want - now[key]) * (1 - Math.exp((-2 * dt) / tau)));
  };
  const lamp = light ? new THREE.PointLight(0xffffff, 0, 0, 2) : null;
  if (lamp) {
    lamp.name = 'Cruiser exhaust light';
    lamp.position.fromArray(mouths.reduce((a, m) => a.map((v, i) => v + m[i] / mouths.length), [0, 0, 0]));
    lamp.position.z += aft * unit * 0.6; // (out behind the cans, where the jets burn)
    parent.add(lamp);
  }
  root.name = 'Cruiser exhaust';
  root.visible = false;
  const flow = { value: 0 };
  const power = { value: 0 };
  const white = new THREE.Color();
  const tint = { value: new THREE.Color() };
  let gone = false;
  const ready = load('/games/meshy/cruiser-plasma.bin').then((buffer) => {
    if (gone) return false;
    for (const { position, radiance, indices, spark, x } of layers(buffer)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(radiance, 3));
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      geo.computeVertexNormals();
      const material = new THREE.ShaderMaterial({
        vertexShader, fragmentShader, transparent: true, vertexColors: true,
        depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        uniforms: { flow, power, tint, side: { value: x }, spark: { value: spark } },
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.userData.noPaint = mesh.userData.noInk = true;
      mesh.position.fromArray(mouths.find(([cx]) => cx * x * aft < 0) ?? mouths[0]);
      mesh.rotation.set(-Math.PI / 2, aft > 0 ? Math.PI : 0, 0, 'YXZ');
      root.add(mesh);
    }
    parent.add(root);
    return true;
  }).catch(() => false);
  return {
    ready,
    update(dt, wantThrottle, wantBoost, lit, reach = 1, paint = null) {
      if (!root.parent) return false;
      const step = Math.min(.1, Math.max(0, dt));
      now.t += step;
      const throttle = spooled ? wantThrottle : follow('throttle', wantThrottle, step);
      const boost = spooled ? wantBoost : follow('boost', wantBoost, step);
      root.visible = lit > .01;
      if (lamp) {
        const glow = lightOf(SPEC.rim, root.visible ? lit * (throttle + boost) : 0, SPEC.drive);
        lamp.color.setRGB(...glow.colour, THREE.SRGBColorSpace);
        lamp.intensity = glow.strength * LAMP * unit * unit * flicker(now.t, 5, SPEC.turbulence);
      }
      if (!root.visible) return true;
      flow.value += step * (5 + 8 * throttle + 5 * boost);
      power.value = lit * heat(.34 + .66 * throttle + .36 * boost) * flicker(now.t, 1, SPEC.turbulence);
      tint.value.set(paint ?? 0xffffff).lerp(white, .44);
      const length = Math.min(1.52, (.21 + .79 * throttle + .42 * boost) * reach);
      const width = unit * (.79 + .21 * throttle + .12 * boost);
      for (const m of root.children) m.scale.set(width, unit * length, width);
      return true;
    },
    dispose() {
      gone = true;
      root.removeFromParent();
      lamp?.removeFromParent();
      lamp?.dispose();
      for (const m of root.children) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
