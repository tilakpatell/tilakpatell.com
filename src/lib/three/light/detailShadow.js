// A second cascade for a rigid mesh, in its parent's frame. Only the
// geometry that casts the fine detail is drawn again. The main map still
// sees everything, including other objects casting across this one.
// Both see the same key. Take the darker visibility once, so an overhang
// never doubles the shade. The map's finish already expanded the loop.

import * as THREE from 'three';
import { createHeroShadow } from './heroShadow';

const ANGLE = 0.018;
const COOLDOWN = 2;

const READ = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
const WHEN = '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SL_PCSS ) )'; // (./starShadow.js's kernel has the comparing read too)
const VERTEX = `
${WHEN}
uniform mat4 uDetailMatrix;
uniform float uDetailNormal;
varying vec4 vDetailCoord;
#endif`;
const PLACE = `
${WHEN}
vDetailCoord = uDetailMatrix * (worldPosition + vec4(shadowWorldNormal * uDetailNormal, 0.0));
#endif`;
const FRAGMENT = `
${WHEN}
varying vec4 vDetailCoord;
uniform sampler2DShadow uDetailDepth;
uniform vec3 uDetailPCF;
float detailVisibility(float strength) {
  if (uDetailPCF.x <= 0.0 || vDetailCoord.z < 0.0) return 1.0;
#ifdef SL_PCSS
  return slDetailShadow(uDetailDepth, vec2(uDetailPCF.x), strength, uDetailPCF.y, uDetailPCF.z, vDetailCoord);
#else
  return getShadow(uDetailDepth, vec2(uDetailPCF.x), strength, uDetailPCF.y, uDetailPCF.z, vDetailCoord);
#endif
}
#else
float detailVisibility(float strength) { return 1.0; }
#endif`;

function patch(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader
    .replace('#include <shadowmap_pars_vertex>', `#include <shadowmap_pars_vertex>${VERTEX}`)
    .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>${PLACE}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>${FRAGMENT}`)
    .replace(READ, `min( ${READ}, detailVisibility( directionalLightShadow.shadowIntensity ) )`);
}

function depthTarget(size) {
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(size, size, { depthTexture: depth, format: THREE.RedFormat });
}

// The Imperial II packs the bridge tower and the deck it shadows in
// the one plating mesh. In the file’s metre frame its windows stand at
// (0, 288, 500), its tower reaching 347 m.
export function createDeckShadow(renderer, key) {
  const centre = new THREE.Vector3(0, 170, 440);
  const radius = 320;
  // A shadow camera, never another light in the scene.
  const local = new THREE.DirectionalLight();
  local.target.position.copy(centre);
  const fit = createHeroShadow(local);
  const { shadow } = local;
  const pass = new THREE.Scene();
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const uniforms = {
    uDetailMatrix: { value: new THREE.Matrix4() },
    uDetailNormal: { value: 0 },
    uDetailDepth: { value: null },
    uDetailPCF: { value: new THREE.Vector3() },
  };
  const inv = new THREE.Matrix4();
  const dir = new THREE.Vector3();
  const last = new THREE.Vector3();
  const targetAt = new THREE.Vector3();
  let target = null;
  let caster = null;
  let since = COOLDOWN;

  function recast(size) {
    const was = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const mip = renderer.getActiveMipmapLevel();
    local.position.copy(centre).addScaledVector(dir, radius * 2);
    fit.setSize(size);
    fit.fit(centre, radius);
    shadow.updateMatrices(local);
    target ??= depthTarget(size);
    target.setSize(size, size);
    try {
      renderer.setRenderTarget(target);
      if (!renderer.autoClear || renderer.autoClearDepth === false) renderer.clearDepth();
      renderer.render(pass, shadow.camera);
      last.copy(dir);
    } finally {
      renderer.setRenderTarget(was, face, mip);
    }
  }

  function dispose() {
    target?.dispose();
    target = null;
    uniforms.uDetailDepth.value = null;
    uniforms.uDetailPCF.value.x = 0;
    if (caster) pass.remove(caster);
    caster = null; // geometry belongs to the source
    last.set(0, 0, 0);
    since = COOLDOWN;
    depth.dispose();
  }

  return {
    patch: (sh) => patch(sh, uniforms),
    draw(source, outerSize) {
      const size = Math.min(outerSize, 2048);
      if (!source) {
        if (target) dispose();
        return;
      }
      source.updateWorldMatrix(true, false);
      const frame = source.parent.matrixWorld;
      inv.copy(frame).invert();
      dir.setFromMatrixPosition(key.matrixWorld).sub(targetAt.setFromMatrixPosition(key.target.matrixWorld)).transformDirection(inv);
      if (!caster) {
        caster = new THREE.Mesh(source.geometry, depth);
        caster.matrixAutoUpdate = false;
        pass.add(caster);
      }
      since += 1;
      // Ignore turns under ANGLE (~1 deg) and hold angle-triggered recasts for COOLDOWN frames.
      // Translation alone never changes what the star sees.
      const must = !target || target.width !== size || caster.geometry !== source.geometry || !caster.matrix.equals(source.matrix) || last.lengthSq() === 0;
      if (must || (since >= COOLDOWN && dir.angleTo(last) > ANGLE)) {
        caster.geometry = source.geometry;
        caster.matrix.copy(source.matrix);
        caster.matrixWorldNeedsUpdate = true;
        last.set(0, 0, 0);
        recast(size);
        since = 0;
      }
      uniforms.uDetailMatrix.value.multiplyMatrices(shadow.matrix, inv);
      uniforms.uDetailNormal.value = shadow.normalBias * frame.getMaxScaleOnAxis();
      uniforms.uDetailDepth.value = target.depthTexture;
      uniforms.uDetailPCF.value.set(size, shadow.bias, shadow.radius);
    },
    dispose,
  };
}
