import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { boardOnHull } from './boarding';

describe('boarding the landed ship', () => {
  it('intercepts only pointer hits on the visible parked hull and detaches on departure', () => {
    let listener;
    const doc = {
      addEventListener: (_name, fn) => {
        listener = fn;
      },
      removeEventListener: (_name, fn) => {
        if (fn === listener) listener = null;
      },
    };
    const canvas = { ownerDocument: doc, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) };
    const camera = new THREE.PerspectiveCamera(45, 2, 0.1, 100);
    camera.position.z = 7;
    camera.updateMatrixWorld();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
    hull.updateMatrixWorld();
    const board = vi.fn();
    let parked = false;
    const remove = boardOnHull(THREE, canvas, camera, hull, () => parked, board);
    function click(x, detail = 1) {
      const ev = { clientX: x, clientY: 50, button: 0, detail, target: {}, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
      listener(ev);
      return ev;
    }
    expect(click(100).preventDefault).not.toHaveBeenCalled();
    parked = true;
    expect(click(8).preventDefault).not.toHaveBeenCalled();
    expect(click(100, 0).preventDefault).not.toHaveBeenCalled();
    expect(click(100).preventDefault).toHaveBeenCalled();
    hull.visible = false;
    expect(click(100).preventDefault).not.toHaveBeenCalled();
    expect(board).toHaveBeenCalledTimes(1);
    remove();
    expect(listener).toBeNull();
  });
});
