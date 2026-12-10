import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { fitTo, loadModel } from './herogen';

// the box a fit leaves, by putting its corners through it as loadModel does
const placed = (box, fit) => {
  const g = new THREE.BoxGeometry(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]).translate(
    (box.min[0] + box.max[0]) / 2,
    (box.min[1] + box.max[1]) / 2,
    (box.min[2] + box.max[2]) / 2,
  );
  g.rotateY(fit.turn).scale(fit.scale, fit.scale, fit.scale).translate(...fit.offset);
  g.computeBoundingBox();
  return g.boundingBox;
};

describe('the party’s Meshy models, stood on the ground', () => {
  const box = { min: [-0.44, -0.7, -0.95], max: [0.44, 0.7, 0.95] };

  it('stands one at the height asked, centred, on the ground', () => {
    const fit = fitTo(box, { height: 3 });
    const b = placed(box, fit);
    expect(b.min.y).toBeCloseTo(0, 5);
    expect(b.max.y).toBeCloseTo(3, 5);
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 5);
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 5);
  });

  it('or at the length asked, along z, whichever way it was turned', () => {
    const off = { min: [0.1, 2, -3], max: [0.9, 3.4, 0.8] };
    for (const turn of [0, Math.PI, Math.PI / 2]) {
      const b = placed(off, fitTo(off, { length: 2.3, turn }));
      expect(b.max.z - b.min.z).toBeCloseTo(2.3, 5);
      expect(b.min.y).toBeCloseTo(0, 5);
      expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 5);
      expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 5);
    }
  });

  it('has none to give where there’s no page to load it in', async () => {
    expect(await loadModel('party-elephant', { height: 3 })).toBeNull();
  });
});
