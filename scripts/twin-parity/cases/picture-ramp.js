// The ramped standard material (lib/three/picture.js's material({ ramp }) and
// its node twin): a sphere, a knot and a floor on the one picture, its key
// and a lamp each stepped by the ramp, the shade left to the picture's own
// light (no hemisphere: a world on the picture keeps none). The key casts.
import * as THREE from 'three';
import * as PO from '../../../src/lib/three/picture.js';
import * as PN from '../../../src/lib/three/pictureNodes.js';

const ramped = (P, shadows) => ({ scene, camera, sun, renderer }) => {
  for (const l of scene.children.filter((c) => c.isHemisphereLight)) scene.remove(l);
  const picture = P.joinPicture({ renderer, scene, sun, shadows, span: 8 });
  const lamp = new THREE.PointLight(0xffb070, 6, 6, 2);
  lamp.position.set(-1.6, 0.8, 1.2);
  scene.add(lamp);
  const put = (geo, color, x, y, z) => {
    const m = new THREE.Mesh(geo, picture.material({ ramp: true, color, roughness: 0.55 }));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  put(new THREE.SphereGeometry(1, 48, 32), 0xd06a3a, -0.6, 0.2, 0);
  put(new THREE.TorusKnotGeometry(0.5, 0.18, 96, 16), 0x4a7ad0, 1.4, 0.3, -0.4);
  put(new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2), 0x8a8270, 0, -0.8, 0);
  camera.lookAt(0, 0, 0);
};

export default {
  'picture:ramp': { node: ramped(PN, false), classic: ramped(PO, false) },
  'picture:ramp:shadow': { node: ramped(PN, true), classic: ramped(PO, true) },
};
