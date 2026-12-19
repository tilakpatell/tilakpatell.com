import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as GPU from 'three/webgpu';
import { ASTRA } from './filmTone';
import { LEVEL, paintGain } from './hullLevel';
import * as glsl from './hullSurface';
import * as nodes from './hullSurfaceNodes';

function hull() {
  const root = new THREE.Group();
  const meshes = {};
  for (const name of ['Painted alloy', 'Drive casings', 'Service galleries', 'Warm lights']) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name, roughness: 0.5, metalness: 0.4 }));
    mesh.scale.setScalar(761);
    mesh.position.set(0, 12, 40);
    root.add(mesh);
    meshes[name] = mesh;
  }
  return { root, meshes };
}

// built to WGSL as three's own builder would, with no device in Node
function wgsl(mesh) {
  const r = new GPU.WebGPURenderer({ canvas: { style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null, width: 1, height: 1 } });
  r.hasFeature = () => false;
  r.backend.renderer = r;
  // (three r187 shares bind groups through the renderer's bindings, which init() makes: none here, so each group is its own)
  r._bindings = { getSharedBindGroup: (group) => group };
  const b = new GPU.WGSLNodeBuilder(mesh, r);
  b.material = mesh.material;
  b.camera = new THREE.PerspectiveCamera();
  b.scene = new THREE.Scene();
  b.lightsNode = r.lighting.getNode(b.scene, b.camera);
  b.build();
  return { vs: b.vertexShader, fs: b.fragmentShader };
}

describe('hullSurfaceNodes, the twin of hullSurface', () => {
  it('exports what hullSurface exports, but the GLSL string, and shares its numbers and switch', () => {
    expect(Object.keys(nodes).sort()).toEqual(Object.keys(glsl).filter((k) => k !== 'surfaceShader').sort());
    for (const k of ['SCARS', 'SURFACE', 'SURFACE_ON', 'fieldTone', 'scar', 'setHullLight', 'HARDPOINTS', 'turretAt']) expect(nodes[k], k).toBe(glsl[k]);
  });

  it('teaches the paint and the casings once, as node materials on their meshes, and nothing else', () => {
    const { root, meshes } = hull();
    const before = meshes['Painted alloy'].material;
    expect(nodes.plateHull(root)).toBe(3);
    expect(nodes.plateHull(root)).toBe(0);
    const m = meshes['Painted alloy'].material;
    expect(m.isMeshStandardNodeMaterial).toBe(true);
    expect(m.roughness).toBe(before.roughness); // (the file's own numbers, read through)
    expect(m.customProgramCacheKey()).toContain('|hullSurface');
    expect(meshes['Drive casings'].material.isNodeMaterial).toBe(true);
    expect(meshes['Service galleries'].material.isNodeMaterial).toBe(true);
    expect(meshes['Service galleries'].material.userData.hullSurface.uHsLayer.value).toBe(0); // (the level alone)
    expect(meshes['Warm lights'].material.isNodeMaterial).toBeFalsy();
  });

  it('takes the scene’s light as the GLSL does: one gain a hull, live', () => {
    const { root, meshes } = hull();
    nodes.plateHull(root, { white: ASTRA.exposure });
    const u = meshes['Painted alloy'].material.userData.hullSurface;
    expect(u.uHsGain.value).toBeCloseTo(paintGain(ASTRA.exposure), 12);
    expect(meshes['Drive casings'].material.userData.hullSurface.uHsGain).toBe(u.uHsGain);
    expect(nodes.setHullLight(root, 1.2)).toBeCloseTo(paintGain(1.2), 12);
    expect(u.uHsGain.value).toBeCloseTo(paintGain(1.2), 12);
    expect(u.uHsOn).toBe(glsl.SURFACE_ON);
    // the mesh's place in the hull's metres, as the GLSL's frame
    const e = u.uHsFrame.value.elements;
    expect([e[0], e[12], e[13], e[14]]).toEqual([761, 0, 12, 40]);
  });

  it('takes marks into the same uniforms the shader reads', () => {
    const { root, meshes } = hull();
    nodes.plateHull(root);
    expect(nodes.scar(root, { kind: 'scorch', at: [10, 60, -300], size: 12 })).toBe(true);
    const u = meshes['Painted alloy'].material.userData.hullSurface;
    expect(u.uHsScarCount.value).toBe(1);
    expect(u.uHsScars.value[0].toArray()).toEqual([10, 60, -300, 12]);
  });

  it('builds: the paint levelled after the vertex colours, the roughness and metal varied after their maps', () => {
    const { root, meshes } = hull();
    nodes.plateHull(root, { white: ASTRA.exposure });
    const { vs, fs } = wgsl(meshes['Painted alloy']);
    expect(vs).toMatch(/vHsPos/);
    expect(fs).toMatch(/vHsPos/);
    expect(fs).toMatch(/vHsNrm/);
    expect(fs).toMatch(/fwidth|dpdx/);
    expect(fs).toMatch(/for \(/); // (the marks)
    // the knee and the ceiling of hullLevel.js
    expect(fs).toContain('0.6');
    expect(fs).toContain(`${LEVEL.ceiling - LEVEL.knee}`);
    expect(fs.match(/for \(/g)).toHaveLength(1); // (the marks are read once, for the colour and the roughness both)
    // (a material it was not taught builds as three's own)
    expect(wgsl(new THREE.Mesh(new THREE.BoxGeometry(), new GPU.MeshStandardNodeMaterial())).fs).not.toMatch(/vHsPos/);
  });
});
