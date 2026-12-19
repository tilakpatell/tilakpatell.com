import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { HOLO_SHIP_MODELS, holoModelSpec, loadHoloShip, normalizeHoloModel } from './holoShips';

function makeBowMesh(axis = '+z', offsetY = 0) {
  const g = new T.BoxGeometry(2, 1, 6);
  if (axis === '+x' || axis === '-x') g.rotateY(Math.PI / 2);
  g.translate(0, offsetY, 0);
  // Attach vertex hull colours to confirm they get stripped for clean hologram tinting.
  const count = g.attributes.position.count;
  g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(count * 3).fill(0.1), 3));
  return new T.Mesh(g, new T.MeshBasicMaterial());
}

describe('real-ship GLB hologram loader and normaliser', () => {
  it('registers imperial far cuts and galaxy LOD models for every key warship and fighter', () => {
    expect(holoModelSpec('destroyer')?.url).toBe('/models/imperial/star-destroyer.far.glb');
    expect(holoModelSpec('tie')?.url).toBe('/models/imperial/tie-fighter.far.glb');
    expect(holoModelSpec('interceptor')?.url).toBe('/models/imperial/tie-interceptor.far.glb');
    expect(holoModelSpec('tiebomber')?.url).toBe('/models/imperial/tie-bomber.far.glb');
    expect(holoModelSpec('tieadvanced')?.url).toBe('/models/imperial/tie-advanced.far.glb');
    expect(holoModelSpec('moncal')?.url).toBe('/models/galaxy/lod/moncal.glb');
    expect(holoModelSpec('nebulon')?.url).toBe('/models/galaxy/lod/nebulon.glb');
    expect(holoModelSpec('corvette')?.url).toBe('/models/galaxy/lod/corvette.glb');
    expect(holoModelSpec('xwing')?.url).toBe('/models/galaxy/lod/xwing.glb');
    expect(holoModelSpec('falcon')?.url).toBe('/models/galaxy/lod/falcon.glb');
    expect(holoModelSpec('shuttle')?.url).toBe('/models/galaxy/lod/shuttle.glb');
    expect(holoModelSpec('destroyer')?.edgeDeg).toBe(34);
    expect(holoModelSpec('moncal')?.edgeDeg).toBe(36);
    expect(holoModelSpec('nebulon')?.edgeDeg).toBe(30);
    expect(holoModelSpec('corvette')?.edgeDeg).toBe(30);
    expect(holoModelSpec('venator')?.edgeDeg).toBe(32);
    expect(holoModelSpec('executor')?.edgeDeg).toBe(34);
    // All registered models keep explicit finite nose rotations and crisp edge thresholds.
    for (const spec of Object.values(HOLO_SHIP_MODELS)) {
      expect(typeof spec.url).toBe('string');
      expect(Number.isFinite(spec.noseToNegZ)).toBe(true);
      expect(spec.edgeDeg).toBeGreaterThanOrEqual(30);
    }
    expect(holoModelSpec('nonexistent-ship')).toBeNull();
  });

  it('normalises length to unit 1 along −Z, strips vertex colours, bakes UVs and creates EdgesGeometry', () => {
    const src = new T.Group();
    src.add(makeBowMesh('+z', 1.5));

    const entry = normalizeHoloModel(src, { noseToNegZ: Math.PI, edgeDeg: 22 });
    expect(entry).not.toBeNull();
    const box = entry.geometry.boundingBox;
    const size = box.getSize(new T.Vector3());
    expect(size.z).toBeCloseTo(1, 5);
    expect(size.x).toBeCloseTo(2 / 6, 5);
    expect(size.y).toBeCloseTo(1 / 6, 5);
    const center = box.getCenter(new T.Vector3());
    expect(center.x).toBeCloseTo(0, 5);
    expect(center.y).toBeCloseTo(0, 5);
    expect(center.z).toBeCloseTo(0, 5);
    expect(entry.centerOffset[1]).toBeCloseTo(1.5 / 6, 5);
    expect(entry.geometry.getAttribute('color')).toBeUndefined();
    expect(entry.geometry.getAttribute('normal')).toBeDefined();
    expect(entry.geometry.getAttribute('uv')).toBeDefined();
    expect(entry.edges.isBufferGeometry).toBe(true);
    expect(entry.edges.getAttribute('position').count).toBeGreaterThan(0);

    entry.geometry.dispose();
    entry.edges.dispose();
  });

  it('rotates side-facing (+X) source meshes cleanly onto bow −Z before measuring length', () => {
    const src = new T.Group();
    src.add(makeBowMesh('+x', 0));
    const entry = normalizeHoloModel(src, { noseToNegZ: Math.PI / 2, edgeDeg: 21 });
    expect(entry.size[2]).toBeCloseTo(1, 5);
    expect(entry.size[0]).toBeCloseTo(2 / 6, 5);
    entry.geometry.dispose();
    entry.edges.dispose();
  });

  it('returns null safely in Node when no loader is injected and resolves injected GLTFs', async () => {
    expect(await loadHoloShip('destroyer')).toBeNull();
    const loaded = await loadHoloShip('xwing', {
      load: async () => {
        const g = new T.Group();
        g.add(makeBowMesh('+z'));
        return { scene: g };
      },
    });
    expect(loaded).not.toBeNull();
    expect(loaded.size[2]).toBeCloseTo(1, 5);
    loaded.geometry.dispose();
    loaded.edges.dispose();
  });
});
