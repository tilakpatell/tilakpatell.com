import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { asNode } from '../../../../lib/three/hookNodes';
import { probeRoom } from './probe';

// a room: two meshes on one reflecting material, one on another, one that takes no probe
const room = (floor, wall, plain) => {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry();
  const meshes = [floor, floor, wall, plain].map((m) => new THREE.Mesh(geo, m));
  group.add(...meshes);
  return { group, meshes };
};
const reflecting = (name) => Object.assign(new THREE.MeshStandardMaterial({ name }), { userData: { reflect: true } });
// (the picture's maker stood in for: a probe is its texture and how it's let go)
const fake = () => {
  const envMap = new THREE.Texture();
  envMap.mapping = THREE.CubeUVReflectionMapping;
  envMap.isPMREMTexture = true;
  const probe = { envMap, freed: false, dispose: () => (probe.freed = true) };
  return probe;
};
const AT = { x: 0, y: 1, z: 0 };
const NODES = { isWebGPURenderer: true };

describe('a room’s reflection probe', () => {
  it('is nothing without a renderer, or on a chip that can’t take the picture', () => {
    const { group, meshes } = room(reflecting('floor'), reflecting('wall'), new THREE.MeshStandardMaterial());
    const shared = meshes.map((m) => m.material);
    expect(probeRoom(null, group, AT).envMap).toBeNull();
    const failed = probeRoom(NODES, group, AT, { make: () => { throw new Error('no half-float cube'); } });
    expect(failed.envMap).toBeNull();
    expect(meshes.map((m) => m.material)).toEqual(shared);
    failed.dispose();
  });

  it('goes on a copy of each reflecting material, one a material, and comes off again', () => {
    const floor = reflecting('floor');
    const wall = reflecting('wall');
    const plain = new THREE.MeshStandardMaterial();
    const { group, meshes } = room(floor, wall, plain);
    const probe = fake();
    const reflection = probeRoom({}, group, AT, { make: () => probe });
    expect(reflection.envMap).toBe(probe.envMap);
    const [a, b, c, d] = meshes.map((m) => m.material);
    expect(a).not.toBe(floor);
    expect(a).toBe(b);
    expect(c).not.toBe(wall);
    expect(d).toBe(plain);
    expect(a.envMap).toBe(probe.envMap);
    expect(c.envMap).toBe(probe.envMap);
    expect(floor.envMap).toBeNull();
    reflection.dispose();
    expect(meshes.map((m) => m.material)).toEqual([floor, floor, wall, plain]);
    expect(probe.freed).toBe(true);
  });

  // (the node renderer builds one graph for every material of a shape, and
  // the graph keeps the probe it was first built with: each room's copies
  // are keyed apart by a node of the room's own)
  it('is a node of the room’s own on the node renderer, so no room draws another’s', () => {
    const floor = reflecting('floor');
    const wall = reflecting('wall');
    const bay = room(floor, wall, new THREE.MeshStandardMaterial());
    const hall = room(floor, wall, new THREE.MeshStandardMaterial());
    const first = probeRoom(NODES, bay.group, AT, { make: fake });
    const second = probeRoom(NODES, hall.group, AT, { make: fake });
    const twin = (mesh) => asNode(mesh.material);
    const bayFloor = twin(bay.meshes[0]);
    const hallFloor = twin(hall.meshes[0]);
    expect(bayFloor.isNodeMaterial).toBe(true);
    expect(bayFloor.envNode?.isNode).toBe(true);
    expect(bayFloor.envNode.value).toBe(first.envMap);
    expect(hallFloor.envNode.value).toBe(second.envMap);
    // one node a room, for all its copies; another room's is another
    expect(twin(bay.meshes[2]).envNode).toBe(bayFloor.envNode);
    expect(hallFloor.envNode).not.toBe(bayFloor.envNode);
    // and the two floors' programs are keyed apart
    expect(hallFloor.customProgramCacheKey()).not.toBe(bayFloor.customProgramCacheKey());
    // the strength stays the material's own, read through the copy
    expect(bayFloor.envMap).toBe(first.envMap);
    first.dispose();
    second.dispose();
    expect(bay.meshes[0].material).toBe(floor);
  });

  it('leaves the classic renderer’s copies without a node', () => {
    const { group, meshes } = room(reflecting('floor'), reflecting('wall'), new THREE.MeshStandardMaterial());
    const reflection = probeRoom({}, group, AT, { make: fake });
    expect(meshes[0].material.isNodeMaterial).toBeUndefined();
    expect(meshes[0].material.envNode).toBeUndefined();
    reflection.dispose();
  });
});
