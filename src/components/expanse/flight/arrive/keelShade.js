// The ground of a hosted planet receives no shadow map. On a checked flat
// site, darken the ground beneath the wedge as it settles. Follow the same
// curvature as the depth leaves. At a few kilometres, d²/(2R) avoids
// losing precision in 1 - cos(d/R). Fade out at eye level, where even the
// small difference between that plane and the actual soil can be seen.
import * as THREE from 'three';
import { CAPITAL } from './capital';

export function keelShade(group, site, radius) {
  const geometry = new THREE.PlaneGeometry(CAPITAL.beam * 1.5, CAPITAL.length * 1.5, 12, 20);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // At several kilometres the ground and shade share a depth step.
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -16,
    uniforms: { uRise: { value: 0 }, uRadius: { value: radius ?? 0 } },
    vertexShader: `uniform float uRadius;
varying vec2 hull;
varying float above;
void main() {
  hull = (uv - 0.5) * vec2(1.5, -1.5);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec2 d = w.xz - cameraPosition.xz;
  if (uRadius > 0.0) w.y -= 0.5 * dot(d, d) / uRadius;
  above = cameraPosition.y - w.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `uniform float uRise;
varying vec2 hull;
varying float above;
void main() {
  float edge = max(abs(hull.y) - 0.5, abs(hull.x) - (hull.y + 0.5) * 0.5);
  float blur = mix(0.055, 0.23, uRise);
  float a = 0.38 * (1.0 - uRise) * (1.0 - smoothstep(-blur, blur, edge));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a * smoothstep(40.0, 140.0, above));
}`,
  });
  const shade = new THREE.Mesh(geometry, material);
  shade.name = 'flight-keel-shade';
  shade.position.set(site.x, site.ground + 1, site.z);
  shade.rotation.y = site.heading;
  shade.renderOrder = -1;
  group.add(shade);
  return {
    set(rise) {
      material.uniforms.uRise.value = Math.max(0, Math.min(1, rise / 500));
      shade.visible = rise < 500;
    },
    dispose() {
      shade.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
