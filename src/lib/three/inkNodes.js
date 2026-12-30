// ink.js on the node renderer: inverted hull and rim light as node materials
// and hooks (./hookNodes.js). Shared normal smoothing and hull attachment live
// in ./inkCore.js (free of GLSL).

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Discard, If, attribute, clamp, diffuseColor, dot, normalLocal, normalView, normalize, positionGeometry, positionViewDirection, pow, transformNormalToView, uniform } from 'three/tsl';
import { asNode, onColor, onLight, onPosition, wrap } from './hookNodes';
import { INK, attachInkHull, smoothNormals } from './inkCore';

export { smoothNormals };

export function inkHull(root, width, { clipY = null, color = INK, sink = 0 } = {}) {
  const mat = new MeshBasicNodeMaterial({ color, side: THREE.BackSide });
  onPosition(
    mat,
    (p) => {
      normalLocal.assign(attribute('inkNormal', 'vec3'));
      return p;
    },
    `ink-${width.toFixed(4)}-${clipY}${sink > 0 ? `-sink-${sink.toFixed(4)}` : ''}`,
  );
  wrap(
    mat,
    'setupPositionView',
    (pv) => {
      const out = pv.add(normalize(transformNormalToView(normalLocal)).mul(width));
      return sink > 0 ? out.add(normalize(out).mul(sink)) : out;
    },
    'ink:push',
  );
  if (clipY != null) {
    onColor(
      mat,
      () => {
        If(positionGeometry.y.toVarying('vInkY').greaterThan(clipY), () => {
          Discard();
        });
        return null;
      },
      'ink:clip',
    );
  }
  return attachInkHull(root, mat);
}

export function rimToon(material, { color = 0xffffff, power = 3, strength = 0.35 } = {}) {
  const m = asNode(material);
  const rim = { rimColor: uniform(new THREE.Color(color)), rimPower: uniform(power), rimStrength: uniform(strength) };
  m.userData.rim = rim;
  onLight(
    m,
    (light) => light.add(rim.rimColor.mul(diffuseColor.rgb).mul(pow(clamp(dot(normalView, positionViewDirection), 0, 1).oneMinus(), rim.rimPower)).mul(rim.rimStrength)),
    'rim',
    rim,
  );
  return m;
}
