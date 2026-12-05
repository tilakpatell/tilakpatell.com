import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { REACH, createFigureCull, seen } from './figureCull';

describe('the cast drawn only where it can be seen', () => {
  it('always draws a figure beside the camera, whichever way it looks', () => {
    expect(seen(5, -5, 0, 'low')).toBe(true);
    expect(seen(13, 0, 13, 'low')).toBe(true);
  });

  it('draws none past its tier’s reach, and further on a stronger device', () => {
    expect(seen(REACH.low + 1, REACH.low + 1, 0, 'low')).toBe(false);
    expect(seen(REACH.low + 1, REACH.low + 1, 0, 'mid')).toBe(true);
    expect(REACH.low).toBeLessThan(REACH.mid);
    expect(REACH.high).toBeLessThan(REACH.ultra);
  });

  it('draws one ahead and in view, none behind or far off to the side', () => {
    expect(seen(100, 100, 0, 'low')).toBe(true);
    expect(seen(100, 80, 60, 'low')).toBe(true);
    expect(seen(100, -100, 0, 'low')).toBe(false);
    expect(seen(100, 20, 98, 'low')).toBe(false);
    // (room round it: a figure just out of frame still throws its shadow in)
    expect(seen(30, -5, 29.6, 'low')).toBe(false);
    expect(seen(20, 12, 15, 'low', 0.6)).toBe(true);
  });

  it('shows and hides the rigged meshes of a scene, and leaves their holders alone', () => {
    const scene = new THREE.Scene();
    const make = (x, z) => {
      const holder = new THREE.Group();
      holder.position.set(x, 0, z);
      const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
      holder.add(mesh);
      scene.add(holder);
      return { holder, mesh };
    };
    const ahead = make(0, -50);
    const behind = make(0, 80);
    const far = make(0, -5000);
    const hidden = make(0, -20);
    hidden.holder.visible = false;
    scene.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 9000);
    camera.updateMatrixWorld(true);
    const cull = createFigureCull(scene, { tier: 'mid' });
    cull.update(camera, 0);
    expect(ahead.mesh.visible).toBe(true);
    expect(behind.mesh.visible).toBe(false);
    expect(far.mesh.visible).toBe(false);
    expect(hidden.holder.visible).toBe(false);
    expect(cull.stats).toEqual({ figures: 4, drawn: 2 });
    // the camera turned round: the one behind comes back
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld(true);
    cull.update(camera, 0.016);
    expect(behind.mesh.visible).toBe(true);
    expect(ahead.mesh.visible).toBe(false);
  });
});
