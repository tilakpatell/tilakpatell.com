// A crisp rim of light on a figure, in TSL: the edge of the body that turns away from the eye
// and toward a light behind it (a low sun, the Mountain's fire, the moon over a cold hall) lit
// the colour of that light, over what the scene's own lights already give it. It is the
// Fresnel of the surface, held to the side the light is on, times the albedo (a light that
// falls on cloth is the cloth's colour), added to the light leaving the surface (hookNodes'
// onLight), so it reads whatever the scene's exposure and tone map do after it.
//
//   createRim({ color, strength, power, edge }) → { uniforms, apply(root), aim(camera, subject), toward(dir) }
//     color: the light's colour; strength: its gain (HDR: 1 is a lit edge, 2 a bright one);
//     power: the Fresnel's tightness (2 wide, 5 a hairline); edge: how far round the body the light is
//     apply(root): every lit material under root, each once (a classic one takes the node twin
//       hookNodes' asNode makes, which a house's adopt puts on the object after)
//     aim(camera, subject): the light is behind the subject, as seen from the camera, and a little above
//     toward(dir): the light is in this world direction (from the subject toward the light)

import * as THREE from 'three';
import { cameraPosition, diffuseColor, dot, max, normalWorld, positionWorld, pow, smoothstep, uniform } from 'three/tsl';
import { asNode, onLight } from '../../../../lib/three/hookNodes';

const LIT = (m) => Boolean(m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshStandardNodeMaterial || m.isMeshLambertNodeMaterial || m.isMeshPhongNodeMaterial));

export function createRim({ color = 0xffd9a0, strength = 1.2, power = 3, edge = 0.5 } = {}) {
  const uniforms = {
    uRimColor: uniform(new THREE.Color(color)),
    uRimDir: uniform(new THREE.Vector3(0, 0.4, -1).normalize()),
    uRimStrength: uniform(strength),
  };
  const done = new WeakSet();
  const v = new THREE.Vector3();
  const patch = (m) => {
    if (!LIT(m) || done.has(m)) return;
    done.add(m);
    const t = asNode(m);
    onLight(
      t,
      (light) => {
        const n = normalWorld;
        const toEye = cameraPosition.sub(positionWorld).normalize();
        const fres = pow(max(dot(n, toEye), 0).oneMinus(), power);
        const side = smoothstep(-0.15, edge, dot(n, uniforms.uRimDir));
        const albedo = diffuseColor.rgb.mul(0.7).add(0.3);
        return light.add(uniforms.uRimColor.mul(albedo).mul(fres).mul(side).mul(uniforms.uRimStrength));
      },
      'middleearth:rim',
      uniforms,
    );
    t.needsUpdate = true;
  };
  return {
    uniforms,
    apply(root) {
      root?.traverse?.((o) => {
        if (!o.isMesh || !o.material) return;
        for (const m of [o.material].flat()) patch(m);
      });
    },
    aim(camera, subject) {
      // (from the subject toward the light: away from the camera, a little up)
      v.copy(subject.position ?? subject).sub(camera.position);
      v.y = 0;
      if (v.lengthSq() < 1e-6) v.set(0, 0, -1);
      v.normalize();
      v.y = 0.45;
      uniforms.uRimDir.value.copy(v).normalize();
    },
    toward(dir) {
      uniforms.uRimDir.value.copy(dir).normalize();
    },
  };
}
