// Windows in the Curve, all on one mesh. Each little patch follows the wall’s
// curvature. Only the pixels a window covers have to draw the world inside.
import * as THREE from 'three';
import { BUBBLE_PALETTES } from './bubbles';
import { CURVE_EDGE } from './places';
import { LANDSCAPE } from './windowLandscape';

const VERT = `
attribute vec4 site;
attribute vec2 realm;
uniform float uRadius;
varying vec2 vFace;
varying vec2 vLook;
varying vec2 vRealm;
void main() {
  vec3 facing = site.xyz;
  vec3 east = normalize(cross(facing, vec3(0., 1., 0.)));
  vec3 up = cross(east, facing);
  vec2 q = position.xy;
  vec3 world = normalize(facing + (east * q.x + up * q.y) * site.w / uRadius) * uRadius;
  vec3 view = normalize(cameraPosition - world);
  vFace = q;
  vLook = vec2(dot(view, east), dot(view, up));
  vRealm = realm;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
}`;

const FRAG = `
uniform float uTime;
uniform vec3 uSky[5];
uniform vec3 uLand[5];
uniform vec3 uLip[5];
varying vec2 vFace;
varying vec2 vLook;
varying vec2 vRealm;
${LANDSCAPE}

void main() {
  int kind = int(vRealm.x + 0.5);
  float seed = vRealm.y;
  vec2 q = vFace;
  q.x += q.y * (seed - 0.5) * 0.48;
  q.x *= 1.10 + seed * 0.24;
  float rad = length(q);
  float angle = atan(q.y, q.x + 0.00001);
  float tide = uTime * 0.24 + seed * 18.;
  float edge = 0.97 + 0.026 * sin(3. * angle + tide) + 0.018 * sin(7. * angle - tide) + 0.009 * sin(13. * angle + tide);
  float d = rad - edge;
  float aa = max(fwidth(d), 0.001);
  if (d > 0.14 + aa) discard;
  vec3 sky = uSky[kind], land = uLand[kind], lip = uLip[kind];
  vec3 col = landscape(q, vLook, kind, seed, sky, land, lip);
  float interior = smoothstep(-0.12, -0.025, d);
  col *= 1. - 0.59 * interior;
  float rim = 1. - smoothstep(0.017, 0.031 + aa, abs(d + 0.016));
  float glint = smoothstep(-0.4, 0.8, dot(q, vec2(-0.65, 0.76)));
  col = mix(col, mix(sky, lip, 0.38 + 0.62 * glint), rim);
  float filament = 1. - smoothstep(0., 0.008 + aa, abs(d - 0.043 - 0.019 * sin(5. * angle - tide)));
  float arc = filament * smoothstep(-0.2, 0.55, sin(2. * angle + seed * 8. - tide));
  float outside = exp(-max(0., d) * 37.) * 0.30 + arc * 0.68;
  float cover = 1. - smoothstep(-aa, aa, d);
  gl_FragColor = vec4(mix(lip, col, cover), mix(outside, 1., cover));
  #include <colorspace_fragment>
}`;

export function createWindows(parent, list) {
  const patch = new THREE.PlaneGeometry(2.45, 2.45, 6, 6);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(patch.index);
  geo.setAttribute('position', patch.getAttribute('position'));
  geo.setAttribute('site', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [...b.dir, b.size])), 4));
  geo.setAttribute('realm', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b.palette, b.seed])), 2));
  geo.instanceCount = list.length;
  patch.dispose();
  const colours = (key) => BUBBLE_PALETTES.map((p) => new THREE.Color(p[key]));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uRadius: { value: CURVE_EDGE },
      uTime: { value: 0 },
      uSky: { value: colours('a') },
      uLand: { value: colours('b') },
      uLip: { value: colours('rim') },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'dimensional-windows';
  mesh.frustumCulled = false;
  mesh.renderOrder = -6;
  parent.add(mesh);
  return {
    update(t) { mat.uniforms.uTime.value = t; },
    dispose() {
      parent.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
