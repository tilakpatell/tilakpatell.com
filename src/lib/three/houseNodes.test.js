import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as glsl from './house';
import * as nodes from './houseNodes';
import { createGroundMap } from './groundmapNodes';
import { uniform } from 'three/tsl';
import { MeshLambertNodeMaterial } from 'three/webgpu';

const plain = (v) => (v?.toArray ? v.toArray() : v);

describe('houseNodes, the twin of house', () => {
  it('exports what house exports, but the GLSL string', () => {
    expect(Object.keys(nodes).sort()).toEqual(Object.keys(glsl).filter((k) => k !== 'houseShader').sort());
    expect(nodes.LOOK).toEqual(glsl.LOOK);
    for (const mood of [{ hemiSky: 0xcfe2ff, hemi: 1 }, { hemiSky: 0x223344, hemi: 0.3 }, { shadow: 0x123456 }]) expect(nodes.shadowFor(mood)).toBe(glsl.shadowFor(mood));
  });

  it('the same uniforms by name and value, set, lit and skied the same', () => {
    const look = { shadow: 0x5544aa, edge: [0.2, 0.7], fogLow: 0xffeedd };
    const a = glsl.createHouse(look);
    const n = nodes.createHouse(look);
    expect(Object.keys(n.uniforms).sort()).toEqual(Object.keys(a.uniforms).sort());
    const sun = new THREE.DirectionalLight(0xffeedd, 2);
    const hemi = new THREE.HemisphereLight(0xaaccff, 0x443322, 0.7);
    for (const h of [a, n]) {
      h.light({ sun, hemi });
      h.sky({ low: 0xffaa66, high: 0x2255aa, below: 0.8, sunDir: new THREE.Vector3(1, 1, 0) });
      h.set({ mix: 0.6 });
    }
    for (const k of Object.keys(a.uniforms)) expect(plain(n.uniforms[k].value)).toEqual(plain(a.uniforms[k].value));
    expect(n.toneMapping).toBe(a.toneMapping);
    expect(n.exposure).toBe(a.exposure);
  });

  it('adopts a scene: classic lit materials swapped for their node twins, shared ones once, each patched once', () => {
    const n = nodes.createHouse({ fog: false });
    const scene = new THREE.Scene();
    const shared = new THREE.MeshStandardMaterial();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
    expect(n.adopt(scene)).toBe(1);
    const [m1, m2, basic] = scene.children.map((o) => o.material);
    expect(m1.isNodeMaterial).toBe(true);
    expect(m2).toBe(m1);
    expect(basic.isNodeMaterial).toBeFalsy(); // (unlit: left as it was)
    expect(m1.userData.house).toBe(n.uniforms);
    expect(n.adopt(scene)).toBe(0);
    expect(m1.customProgramCacheKey()).toContain('house:nofog');
  });

  it('a material in the look, and the ground once given (its key follows)', () => {
    const n = nodes.createHouse();
    const m = n.material({ color: 0x336699 });
    expect(m.isMeshLambertNodeMaterial).toBe(true);
    expect(m.userData.house).toBe(n.uniforms);
    expect(m.customProgramCacheKey()).not.toContain('house:ground');
    const map = createGroundMap({ area: { x0: 0, z0: 0, w: 1, d: 1 }, size: 2, paint: () => 1 });
    n.ground(map, { height: 2, strength: 0.3, offset: 0.5 });
    expect(m.customProgramCacheKey()).toContain('house:ground');
    expect(n.uniforms.uGroundMap).toBe(map.uniforms.uGroundMap);
    expect(n.uniforms.uLookBounce.value.toArray()).toEqual([2, 0.3, 0.5]);
  });
  it('a standard one only on asking, in the look; without one the same Lambert', () => {
    const n = nodes.createHouse();
    expect(n.material({ standard: null }).isMeshLambertNodeMaterial).toBe(true);
    const std = n.material({ color: 0x336699, standard: { roughness: 0.3 } });
    expect(std.isMeshStandardNodeMaterial).toBe(true);
    expect(std.userData.house).toBe(n.uniforms);
    expect([std.roughness, std.metalness]).toEqual([0.3, 0]);
    expect(std.color.getHex()).toBe(0x336699);
    const g = glsl.createHouse().material({ color: 0x336699, standard: { roughness: 0.3 } });
    expect([g.roughness, g.metalness]).toEqual([std.roughness, std.metalness]);
  });

  it('the form in shade: tint and form the same on both, the flat shade asked for the same way', () => {
    const a = glsl.createHouse();
    const n = nodes.createHouse();
    const sun = new THREE.DirectionalLight(0xffeedd, 2);
    const hemi = new THREE.HemisphereLight(0xaaccff, 0x443322, 0.7);
    for (const h of [a, n]) {
      expect(h.uniforms.uLookForm.value.x).toBe(0);
      h.light({ sun, hemi });
      h.set({ shadow: 0x6655aa, form: 0.7 });
    }
    expect(plain(n.uniforms.uLookTint.value)).toEqual(plain(a.uniforms.uLookTint.value));
    expect(plain(n.uniforms.uLookForm.value)).toEqual(plain(a.uniforms.uLookForm.value));
    expect(n.uniforms.uLookForm.value.x).toBe(0.7);
  });

  it('a floor on baked floor light keeps the flat shade, keyed apart', () => {
    const n = nodes.createHouse({ fog: false });
    const floor = new MeshLambertNodeMaterial();
    floor.userData.floorShadow = {};
    const wall = new MeshLambertNodeMaterial();
    n.adopt(new THREE.Mesh(new THREE.BoxGeometry(), [floor, wall]));
    expect(floor.customProgramCacheKey()).toContain('house:look:flat');
    expect(wall.customProgramCacheKey()).not.toContain(':flat');
  });

  it('a sheen only on asking: a Phong in the look, its diffuse the Lambert’s; without one the same Lambert and key', () => {
    const n = nodes.createHouse();
    const plain = n.material({ color: 0x336699 });
    const again = n.material({ color: 0x336699, sheen: null });
    expect(plain.isMeshLambertNodeMaterial).toBe(true);
    expect(again.isMeshLambertNodeMaterial).toBe(true);
    expect(again.customProgramCacheKey()).toBe(plain.customProgramCacheKey());
    expect('sheen' in plain && plain.sheen !== undefined).toBe(false);
    const shiny = n.material({ color: 0x336699, sheen: { specular: 0x334455, shininess: 42 } });
    expect(shiny.isMeshPhongNodeMaterial).toBe(true);
    expect(shiny.isMeshPhongMaterial).toBe(true);
    expect(shiny.userData.house).toBe(n.uniforms);
    expect(shiny.specular.getHex()).toBe(0x334455);
    expect(shiny.shininess).toBe(42);
    expect(shiny.color.getHex()).toBe(0x336699);
    expect(shiny.customProgramCacheKey()).toContain('house');
    // (nodes for either: a specular and a shininess that vary over the surface)
    const k = uniform(new THREE.Color(0.2, 0.2, 0.2));
    const e = uniform(20);
    const varied = n.material({ sheen: { specular: k, shininess: e } });
    expect(varied.specularNode).toBe(k);
    expect(varied.shininessNode).toBe(e);
  });
  it('a roughness and a metalness only on asking: a standard material in the look, numbers or nodes', () => {
    const n = nodes.createHouse();
    const m = n.material({ color: 0x336699, standard: { roughness: 0.3, metalness: 0.2 } });
    expect(m.isMeshStandardNodeMaterial).toBe(true);
    expect(m.userData.house).toBe(n.uniforms);
    expect(m.roughness).toBe(0.3);
    expect(m.metalness).toBe(0.2);
    expect(m.color.getHex()).toBe(0x336699);
    expect(m.customProgramCacheKey()).toContain('house');
    const r = uniform(0.4);
    const k = uniform(1);
    const varied = n.material({ standard: { roughness: r, metalness: k } });
    expect(varied.roughnessNode).toBe(r);
    expect(varied.metalnessNode).toBe(k);
  });
});
