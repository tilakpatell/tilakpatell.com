import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createLibrary } from './library';
import { sizeOf } from './maps';
import { mirrorPose } from './mirror';
import { PAD, createRoom, grainUniform, mirrorUniforms } from './room';

// a place’s maps with nothing painted: a texture a map, as the library and the room take them
const fakeMaps = () => {
  const made = [];
  return {
    made,
    of(name) {
      made.push(name);
      const t = () => new THREE.Texture();
      return { map: t(), normalMap: t(), orm: t(), alphaMap: name === 'grate' ? t() : null, tile: name === 'deck' ? 4 : 2, size: 64 };
    },
  };
};

const compiled = (m) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  m.onBeforeCompile(shader, null);
  return shader;
};

describe('the painted maps’ sizes', () => {
  it('halve on Low, hold the design to High under Mid’s ceiling, and double on Ultra under each surface’s most', () => {
    expect(['low', 'mid', 'high', 'ultra'].map((l) => sizeOf('deck', l))).toEqual([512, 1024, 2048, 2048]);
    expect(['low', 'mid', 'high', 'ultra'].map((l) => sizeOf('wall', l))).toEqual([512, 1024, 1024, 2048]);
    expect(['low', 'mid', 'high', 'ultra'].map((l) => sizeOf('hull', l))).toEqual([256, 512, 512, 1024]);
    expect(['low', 'mid', 'high', 'ultra'].map((l) => sizeOf('fabric', l))).toEqual([128, 256, 256, 256]);
    expect(() => sizeOf('nothing', 'high')).toThrow();
  });
});

describe('the library', () => {
  it('makes a look once, from its surface’s maps, and paints only what is asked for', () => {
    const maps = fakeMaps();
    const lib = createLibrary(maps);
    const deck = lib.get('deck');
    expect(lib.get('deck')).toBe(deck);
    expect(maps.made).toEqual(['deck']);
    expect(deck.isMeshStandardMaterial).toBe(true);
    expect(deck.roughnessMap).toBe(deck.metalnessMap);
    expect(deck.aoMap).toBe(deck.roughnessMap);
    expect([deck.roughness, deck.metalness]).toEqual([1, 1]);
    expect(deck.userData).toMatchObject({ tile: 4, floor: true, worldUV: false, env: 1 });
    expect(deck.userData.grain).toEqual([16, 0.1, 0.05]);
    expect(deck.normalScale.x).toBeCloseTo(1.1, 6);
  });

  it('a plain metal reads the shared micro-roughness; rubber and glass read nothing; a gloss is coated', () => {
    const maps = fakeMaps();
    const lib = createLibrary(maps);
    const chrome = lib.get('chrome');
    expect(maps.made).toEqual(['micro']);
    expect(chrome.map).toBe(null);
    expect(chrome.roughnessMap).toBeTruthy();
    expect([chrome.metalness, chrome.roughness]).toEqual([1, 0.14]);
    expect(lib.get('rubber').roughnessMap).toBe(null);
    expect(lib.get('rubber').userData.grain).toBe(null);
    const glass = lib.get('glass');
    expect([glass.transparent, glass.depthWrite, glass.side]).toEqual([true, false, THREE.DoubleSide]);
    expect(lib.get('blackGloss').clearcoat).toBe(1);
    expect(createLibrary(fakeMaps(), { coat: false }).get('blackGloss').isMeshPhysicalMaterial).toBeFalsy();
  });

  it('a grating’s holes are cut; a room’s walls are laid by the world; a lamp is unlit and past white', () => {
    const lib = createLibrary(fakeMaps());
    const grate = lib.get('grate');
    expect([grate.alphaTest, grate.side]).toEqual([0.5, THREE.DoubleSide]);
    const set = lib.room('walnut');
    expect(set.wall.userData).toMatchObject({ worldUV: true, env: 1.7, floor: false });
    expect(set.floor.userData.floor).toBe(true);
    const lamp = lib.glow('#ffffff', 5);
    expect(lamp.isMeshBasicMaterial).toBe(true);
    expect(lamp.color.r).toBeCloseTo(5, 6);
    expect(lib.glow('#ffffff', 5)).toBe(lamp);
    expect(() => lib.get('nothing')).toThrow();
    expect(() => lib.room('nothing')).toThrow();
  });
});

describe('a room', () => {
  const place = () => ({ mirror: mirrorUniforms(), grain: grainUniform(new THREE.Texture()) });

  it('gives a shared material one copy of its own, patched in the fragment shader alone', () => {
    const lib = createLibrary(fakeMaps());
    const room = createRoom({ min: [-10, 0, -20], max: [10, 8, 20], probe: [0, 3, 2], ...place() });
    const deck = room.wear(lib.get('deck'));
    expect(deck).not.toBe(lib.get('deck'));
    expect(room.wear(lib.get('deck'))).toBe(deck);
    expect(room.wear(deck)).toBe(deck);
    const s = compiled(deck);
    expect(s.vertexShader).toBe(THREE.ShaderLib.physical.vertexShader);
    // (each hook found its place in three’s shader: an upgrade that moves one fails here)
    for (const mark of [
      'uniform sampler2D tMirror',
      'uniform sampler2D tGrain',
      'grain_.b - 0.5',
      'grain_.xy * 2.0 - 1.0',
      'radiance = mix( radiance, mirror_, mshare_ )',
      'boxReflectAt',
      'boxReflect( transformDirectionByInverseViewMatrix',
    ])
      expect(s.fragmentShader, mark).toContain(mark);
    // (before three hands the radiance to the surface: its lights_fragment_end)
    expect(s.fragmentShader.indexOf('radiance = mix( radiance, mirror_')).toBeLessThan(s.fragmentShader.indexOf('#include <lights_fragment_end>'));
    expect(THREE.ShaderChunk.lights_fragment_end).toContain('RE_IndirectSpecular( radiance');
    expect(deck.defines).toMatchObject({ ROOM_MIRROR: '', ROOM_GRAIN: '' });
    expect(s.uniforms.tMirror).toBeTruthy();
    expect(s.uniforms.uGrain.value.toArray()).toEqual([16, 0.1, 0.05]);
    expect(s.uniforms.probeBoxed.value).toBe(1);
  });

  it('only a floor takes the mirror, and one mirror and one grain serve every room of a place', () => {
    const lib = createLibrary(fakeMaps());
    const shared = place();
    const a = createRoom({ min: [0, 0, 0], max: [4, 3, 4], probe: [2, 1.5, 2], ...shared });
    const b = createRoom({ min: [4, 0, 0], max: [8, 3, 4], probe: [6, 1.5, 2], ...shared });
    const wall = a.wear(lib.get('wall'));
    expect(wall.defines.ROOM_MIRROR).toBeUndefined();
    expect(wall.defines.ROOM_GRAIN).toBe('');
    expect(a.wear(lib.get('rubber')).defines.ROOM_GRAIN).toBeUndefined();
    const fa = compiled(a.wear(lib.get('gloss')));
    const fb = compiled(b.wear(lib.get('gloss')));
    expect(fa.uniforms.tMirror).toBe(fb.uniforms.tMirror);
    expect(fa.uniforms.tGrain).toBe(fb.uniforms.tGrain);
    expect(fa.uniforms.probeHalf).not.toBe(fb.uniforms.probeHalf);
    // (the same program for both rooms: the patch and its defines are the same text)
    expect(a.wear(lib.get('gloss')).customProgramCacheKey()).toBe(b.wear(lib.get('gloss')).customProgramCacheKey());
  });

  it('reads its cube as its own box, a little wider than the room, and wears it on every copy', () => {
    const lib = createLibrary(fakeMaps());
    const room = createRoom({ min: [-10, 0, -20], max: [10, 8, 20], probe: [0, 3, 2], env: 0.5, ...place() });
    expect(room.uniforms.probeHalf.value.toArray()).toEqual([10 + PAD, 4 + PAD, 20 + PAD]);
    expect(room.uniforms.probeAt.value.toArray()).toEqual([0, -1, 2]);
    expect(new THREE.Vector3(3, 2, 1).applyMatrix4(room.uniforms.probeToBox.value).toArray()).toEqual([3, -2, 1]);
    const wall = room.wear(lib.get('walnut.wall'));
    const cube = new THREE.Texture();
    room.setEnv(cube);
    expect(wall.envMap).toBe(cube);
    expect(wall.envMapIntensity).toBeCloseTo(1.7 * 0.5, 6);
    expect(room.contains(new THREE.Vector3(0, 1, 0))).toBe(true);
    expect(room.contains(new THREE.Vector3(11, 1, 0))).toBe(false);
    expect(room.contains(new THREE.Vector3(11, 1, 0), 2)).toBe(true);
    // a later copy wears the cube the room already has
    expect(room.wear(lib.get('hull')).envMap).toBe(cube);
  });

  it('adopts every mesh under a root, and leaves an unlit lamp as it is', () => {
    const lib = createLibrary(fakeMaps());
    const room = createRoom({ min: [0, 0, 0], max: [4, 3, 4], probe: [2, 1.5, 2], ...place() });
    const root = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BufferGeometry(), lib.get('hull'));
    const b = new THREE.Mesh(new THREE.BufferGeometry(), lib.glow('#fff0dc', 4.5));
    root.add(a, b);
    room.adopt(root);
    expect(a.material).toBe(room.wear(lib.get('hull')));
    expect(b.material).toBe(lib.glow('#fff0dc', 4.5));
    expect(room.materials().length).toBe(1);
  });
});

describe('the mirror’s camera', () => {
  it('is the eye turned over in the floor’s plane, looking at what the eye looks at, turned over', () => {
    const p = mirrorPose([1, 3, 2], [0, -0.6, -0.8], [0, 0.8, -0.6], 0);
    expect(p.eye).toEqual([1, -3, 2]);
    expect(p.look[0]).toBeCloseTo(1, 12);
    expect(p.look[1]).toBeCloseTo(-2.4, 12);
    expect(p.look[2]).toBeCloseTo(1.2, 12);
    expect(p.up[0]).toBeCloseTo(0, 12);
    expect(p.up[1]).toBeCloseTo(-0.8, 12);
    expect(p.up[2]).toBeCloseTo(-0.6, 12);
    // a floor a deck up: turned over in that plane
    expect(mirrorPose([0, 7, 0], [0, 0, -1], [0, 1, 0], 4).eye).toEqual([0, 1, 0]);
  });
});
