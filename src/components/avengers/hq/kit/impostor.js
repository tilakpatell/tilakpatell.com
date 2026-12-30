// Impostors: a detailed model photographed once, at load, into a texture, then
// drawn far away as a card that turns to face the camera. A forest of
// Poly Haven firs costs a few hundred triangles and one draw call per kind,
// and looks like the real model because it is a picture of it.

import * as THREE from 'three';

// A forest of cards for one baked impostor (from loadImpostor): `points` are
// [x, y, z, height, flip, shade]. Each card turns about its upright axis to
// face the camera and is lit through its normal map, so the scene's sun lights
// the forest from the right side.
export function impostorForest(imp, points, { fog = true } = {}) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const lit = !!imp.normalMap;
  const mat = lit
    ? new THREE.MeshStandardMaterial({ map: imp.map, normalMap: imp.normalMap, alphaTest: 0.5, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.7, fog })
    : new THREE.MeshBasicMaterial({ map: imp.texture ?? imp.map, alphaTest: 0.45, side: THREE.DoubleSide, fog });
  mat.alphaToCoverage = true;
  mat.onBeforeCompile = (shader) => {
    // the card's own frame: facing the camera across the ground
    const basis = /* glsl */ `
      vec4 basePos = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float sx = length(instanceMatrix[0].xyz) * sign(instanceMatrix[0].x + 1e-6);
      float sy = length(instanceMatrix[1].xyz);
      vec3 toCam = cameraPosition - basePos.xyz;
      toCam.y = 0.0;
      toCam = normalize(toCam + vec3(1e-5, 0.0, 0.0));
      vec3 cardRight = vec3(toCam.z, 0.0, -toCam.x);
    `;
    if (lit) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <defaultnormal_vertex>',
        basis + /* glsl */ `
      vec3 transformedNormal = normalize((viewMatrix * vec4(toCam, 0.0)).xyz);
      `,
      );
    } else shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', basis + '#include <begin_vertex>');
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `
      vec3 world = basePos.xyz + cardRight * position.x * sx + vec3(0.0, position.y * sy, 0.0);
      vec4 mvPosition = viewMatrix * vec4(world, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      `,
    );
  };
  const inst = new THREE.InstancedMesh(geo, mat, points.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  points.forEach(([x, y, z, height, flip = 1, shade = 1], i) => {
    // the card is span wide and span tall for a model `height` tall
    const k = height / imp.height;
    s.set(imp.span * k * flip, imp.span * k, 1);
    m.compose(p.set(x, y, z), q, s);
    inst.setMatrixAt(i, m);
    inst.setColorAt(i, c.setRGB(shade * 0.98, shade, shade * 0.94));
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.frustumCulled = false;
  inst.castShadow = false;
  inst.receiveShadow = false;
  return inst;
}

// The forest's shadows: the same cards turned to face the sun instead of the
// camera, so what the sun sees of each tree is its picture's silhouette, and
// drawn only into the sun's shadow map. three's shadow pass draws a card with
// its own depth material (the picture and its alpha cut copied across, not
// this material's hook), so the hook below folds every card to nothing in the
// picture you see and leaves the shadow whole. `sun` is the direction to the
// sun; the cards stand as impostorForest's do.
export function impostorShadows(imp, points, sun) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const mat = new THREE.MeshBasicMaterial({ map: imp.map ?? imp.texture, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = vec4(0.0, 0.0, -2.0, 1.0); // (shadow only: nothing in the view)');
  };
  mat.customProgramCacheKey = () => 'impostor-shadow';
  const inst = new THREE.InstancedMesh(geo, mat, points.length);
  const yaw = Math.atan2(sun.x, sun.z);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  points.forEach(([x, y, z, height, flip = 1], i) => {
    const k = height / imp.height;
    s.set(imp.span * k * flip, imp.span * k, 1);
    inst.setMatrixAt(i, m.compose(p.set(x, y, z), q, s));
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  inst.castShadow = true;
  inst.receiveShadow = false;
  inst.name = 'tree-shadows';
  return inst;
}
