// A reflection probe that flies with one thing, drawn a cube face a frame
// (as Battlefront does) on the classic renderer: what is round it, the thing
// itself hidden, an environment behind; prefiltered by three once the six
// are in (a cube render target as scene.environment is made a PMREM of
// when it says it changed: needsPMREMUpdate). The design:
// docs/superpowers/specs/2026-12-11-space-light-design.md (B).
//
// Drawn after the frame's own drawing, so the scene's world matrices and the
// shadow map are this frame's: neither is worked out again for the probe.
// A turn of the cube (`turn`) puts its faces in a frame that turns with
// the world (the universe map's), so faces drawn frames apart agree, and
// the environment rotation that turns a map-axes environment turns it too.
//
//   FACES                    the faces in the order they're drawn
//   createFaceProbe(renderer, { size }) → {
//     texture                the cube (scene.environment once `ready`)
//     ready                  all six drawn at least once
//     face                   the next face to draw
//     draw(scene, { at, turn, near, far, layers, hide, background, backgroundTurn }) → the face drawn
//     dispose() }

import * as THREE from 'three';

export const FACES = [0, 1, 2, 3, 4, 5];

export function createFaceProbe(renderer, { size = 256 } = {}) {
  const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const cube = new THREE.CubeCamera(1, 1000, target);
  let lens = '';
  const me = {
    texture: target.texture,
    ready: false,
    face: 0,
    // one face of the probe at `at` (world), its cube turned `turn` about y
    draw(scene, { at, turn = 0, near = 1, far = 1000, layers = null, hide = [], background = null, backgroundTurn = 0 } = {}) {
      if (cube.coordinateSystem !== renderer.coordinateSystem) {
        cube.coordinateSystem = renderer.coordinateSystem;
        cube.updateCoordinateSystem();
      }
      const want = `${near}|${far}`;
      if (want !== lens) {
        lens = want;
        for (const c of cube.children) {
          c.near = near;
          c.far = far;
          c.updateProjectionMatrix();
        }
      }
      cube.position.copy(at);
      cube.rotation.set(0, turn, 0);
      cube.updateMatrixWorld(true);
      const face = me.face;
      const eye = cube.children[face];
      if (layers) eye.layers.mask = layers.mask;
      const shown = [];
      for (const o of hide) {
        if (o?.visible) {
          o.visible = false;
          shown.push(o);
        }
      }
      const was = {
        target: renderer.getRenderTarget(),
        face: renderer.getActiveCubeFace(),
        level: renderer.getActiveMipmapLevel(),
        autoClear: renderer.autoClear,
        shadows: renderer.shadowMap.autoUpdate,
        update: renderer.shadowMap.needsUpdate,
        matrices: scene.matrixWorldAutoUpdate,
        background: scene.background,
        backgroundTurn: scene.backgroundRotation.y,
      };
      try {
        renderer.autoClear = true;
        renderer.shadowMap.autoUpdate = false; // (this frame's map, drawn already)
        renderer.shadowMap.needsUpdate = false;
        scene.matrixWorldAutoUpdate = false; // (this frame's, worked out already)
        scene.background = background;
        scene.backgroundRotation.y = backgroundTurn;
        renderer.setRenderTarget(target, face);
        renderer.render(scene, eye);
      } finally {
        renderer.setRenderTarget(was.target, was.face, was.level);
        renderer.autoClear = was.autoClear;
        renderer.shadowMap.autoUpdate = was.shadows;
        renderer.shadowMap.needsUpdate = was.update;
        scene.matrixWorldAutoUpdate = was.matrices;
        scene.background = was.background;
        scene.backgroundRotation.y = was.backgroundTurn;
        for (const o of shown) o.visible = true;
      }
      me.face = (face + 1) % FACES.length;
      if (me.face === 0) {
        me.ready = true;
        target.texture.needsPMREMUpdate = true;
      }
      return face;
    },
    dispose() {
      target.dispose();
    },
  };
  return me;
}
