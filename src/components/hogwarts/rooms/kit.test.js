import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const { loadTexture, wear } = vi.hoisted(() => ({ loadTexture: vi.fn(), wear: vi.fn() }));
vi.mock('../../../lib/three/textures', () => ({ loadTexture }));
vi.mock('../../../lib/three/coreNodes', async (importOriginal) => ({
  ...await importOriginal(),
  loadCore: () => Promise.resolve(null),
  wear,
}));
const { createRoomKit, isSquare, tinted } = await import('./kit');

const meshes = (group) => group.children.filter((o) => o.isMesh);

describe('the room kit', () => {
  it('knows a piece whose every face is square to the world', () => {
    expect(isSquare(new THREE.BoxGeometry(2, 3, 1))).toBe(true);
    expect(isSquare(new THREE.BoxGeometry(2, 3, 1).rotateY(Math.PI / 2))).toBe(true);
    expect(isSquare(new THREE.BoxGeometry(2, 3, 1).rotateY(0.3))).toBe(false);
    expect(isSquare(new THREE.CylinderGeometry(1, 1, 2, 12))).toBe(false);
  });

  it('puts the square pieces of a scanned material on its square twin, the rest on the material', () => {
    const kit = createRoomKit({ tier: 'high' });
    kit.box('stone', 0, 0, 0, 4, 3, 0.5);
    kit.box('stone', 0, 0, 4, 4, 3, 0.5, { ry: Math.PI / 2 });
    kit.box('stone', 0, 0, 8, 4, 3, 0.5, { ry: 0.4 });
    kit.cyl('stone', 2, 0, 0, 0.3, 0.3, 3);
    // (a material that wears no scan keeps one bucket, whatever its pieces)
    kit.box('freestone', 0, 0, 0, 1, 1, 1);
    kit.cyl('freestone', 0, 0, 0, 0.3, 0.3, 1);
    const group = new THREE.Group();
    const { draws } = kit.build(group);
    expect(draws).toBe(3);
    const stone = meshes(group).filter((m) => m.material !== kit.mat('freestone'));
    expect(stone).toHaveLength(2);
    const [square, round] = stone[0].material === kit.mat('stone') ? [stone[1], stone[0]] : [stone[0], stone[1]];
    expect(round.material).toBe(kit.mat('stone'));
    expect(square.material).not.toBe(kit.mat('stone'));
    expect(square.material.color.getHex()).toBe(kit.mat('stone').color.getHex());
    // (the two square boxes on the twin: 2 × 12 triangles; the turned box and the column on the material)
    expect(square.geometry.index.count / 3).toBe(24);
    expect(kit.materials()).toContain(square.material);
  });

  it('makes no twin on low, where no scan is worn: a material a draw as before', () => {
    const kit = createRoomKit({ tier: 'low' });
    kit.box('stone', 0, 0, 0, 4, 3, 0.5);
    kit.cyl('stone', 2, 0, 0, 0.3, 0.3, 3);
    const group = new THREE.Group();
    expect(kit.build(group).draws).toBe(1);
    expect(meshes(group)[0].material).toBe(kit.mat('stone'));
  });

  it('loads only the selected floor colour on low and keeps the floor in one draw', async () => {
    const map = new THREE.Texture();
    loadTexture.mockResolvedValue(map);
    const kit = createRoomKit({ tier: 'low', lowColourScans: ['flags'] });
    kit.box('flags', 0, -0.3, 0, 20, 0.3, 40);
    kit.box('flags', 0, 0, -19, 20, 0.6, 2);
    kit.mat('masonry');
    await Promise.resolve();
    expect(kit.build(new THREE.Group()).draws).toBe(1);
    expect(loadTexture).toHaveBeenCalledExactlyOnceWith('/cc0/galaxy/tiles/color.webp', { wrap: true });
    expect(wear).toHaveBeenCalledWith(kit.mat('flags'), { map }, expect.objectContaining({ single: true }));
    kit.dispose();
  });

  it('tints the dressed stone, uncut, and a flight the kit does not merge; faintly where scans are worn', () => {
    const kit = createRoomKit({ tier: 'low' });
    kit.box('freestone', 0, 0, 0, 12, 1, 1);
    const group = new THREE.Group();
    const { triangles } = kit.build(group);
    // (a box of twelve triangles still: the dressed stone's tint is not cut into cells)
    expect(triangles).toBe(12);
    expect(meshes(group)[0].geometry.attributes.color).toBeTruthy();
    expect(kit.mat('freestone').vertexColors).toBe(true);
    const flight = tinted(new THREE.BoxGeometry(1.8, 3, 6), kit.mat('ashlar'));
    expect(flight.attributes.color.count).toBe(flight.attributes.position.count);
    // (on high, under the scan, the same tint at under half the strength; metal takes none)
    const high = createRoomKit({ tier: 'high' });
    expect(high.mat('ashlar').userData.tint.amp).toBeLessThan(kit.mat('ashlar').userData.tint.amp / 2);
    expect(tinted(new THREE.BoxGeometry(1, 1, 1), high.mat('ashlar')).attributes.color).toBeTruthy();
    expect(high.mat('iron').vertexColors).toBe(false);
  });
});
