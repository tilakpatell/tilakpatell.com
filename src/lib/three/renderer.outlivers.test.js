import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// createRenderer lets go of three's DFG lookup table when it is disposed
// (lib/three/outlivers): the table, one a page, would otherwise keep the
// renderer, its canvas and its page. three's renderer is stood in for: the
// test has no WebGL.
const lut = new THREE.DataTexture(new Uint16Array(512), 16, 16);
const mat = new THREE.MeshStandardMaterial();
vi.mock('three', async (load) => {
  const real = await load();
  class WebGLRenderer {
    constructor() {
      this.debug = {};
      this.drawn = [];
      this.properties = { get: (m) => (m === mat ? { uniforms: { dfgLUT: { value: lut } } } : {}) };
    }
    render(scene) {
      this.drawn.push(scene);
    }
    setPixelRatio() {}
    getPixelRatio() {
      return 1;
    }
    setClearColor() {}
    setDrawingBufferSize() {}
    getContext() {
      return { getParameter: () => 4096, isContextLost: () => false };
    }
    forceContextLoss() {}
    dispose() {}
  }
  return { ...real, WebGLRenderer };
});

describe('createRenderer', () => {
  it('still draws what it is given, and lets go of the lookup table it drew with once disposed', async () => {
    const { createRenderer } = await import('./renderer');
    const canvas = { addEventListener() {}, removeEventListener() {} };
    const owned = createRenderer(canvas, { alpha: false });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), mat));
    const camera = new THREE.PerspectiveCamera();
    owned.renderer.render(scene, camera);
    expect(owned.renderer.drawn).toEqual([scene]);
    let freed = 0;
    lut.addEventListener('dispose', () => (freed += 1));
    owned.dispose();
    expect(freed).toBe(1);
  });
});
