import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createLibrary, glow } from './library';
import { createMaps, sizeOf } from './maps';
import { mirrorPose } from './mirror';
import { DETAIL_U, HOOKS, PLANAR_U, WEAR, createZone } from './room';
import { LEVELS, MIRROR } from './roomRules';

const ORDER = ['low', 'mid', 'high', 'ultra'];
// a place’s maps with nothing painted: under the tests there is no canvas, so the painter is a stand-in whose
// pictures are only their size (createMaps’ `paint`), and the clock one that steps five a reading
const place = (level = LEVELS.high) => {
  const asked = [];
  let clock = 0;
  const blank = (size) => ({ width: size, height: size });
  const paint = (name, size) => asked.push(`${name}@${size}`) && { size, colour: blank(size), normal: blank(size), orm: blank(size), cut: name === 'grate' ? blank(size) : null };
  const maps = createMaps({ tex: level.tex, deck: level.deck, paint, now: () => (clock += 5) });
  return { asked, maps, L: createLibrary(maps) };
};
// three’s own shader as the hook is handed it, and what the hook makes of it
const FRAGMENT = THREE.ShaderLib.physical.fragmentShader;
const compiled = (m) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: FRAGMENT };
  m.onBeforeCompile(shader, null);
  return shader;
};
const count = (text, mark) => text.split(mark).length - 1;
// every mark is in the text, each after the one before
const expectInOrder = (text, marks) =>
  marks.reduce((from, mark) => {
    const at = text.indexOf(mark, from + 1);
    expect(at, mark).toBeGreaterThan(from);
    return at;
  }, -1);
const hangar = (opts) => createZone('hangar', [-10, 0, -20], [10, 8, 20], [0, 3, 2], opts);

describe('the painted maps', () => {
  it('a tile is the level’s size, the deck its own, the lesser surfaces half, a fixed one its own texels', () => {
    const at = (name) => ORDER.map((l) => sizeOf(name, LEVELS[l])).join(' ');
    expect([at('deck'), at('wall'), at('hull'), at('fabric')]).toEqual(['512 1024 1024 2048', '512 1024 1024 1024', '256 512 512 512', '256 256 256 256']);
    // (no level given: 1,024, and the deck’s is the tile’s)
    expect([sizeOf('wall'), sizeOf('deck'), sizeOf('deck', { tex: 512 }), sizeOf('hull', { tex: 600 })]).toEqual([1024, 1024, 512, 300]);
    expect(() => sizeOf('nothing', LEVELS.high)).toThrow('no surface called nothing');
  });

  it('paint only what is asked for, once, at the level’s size, and free it with the place', () => {
    const { asked, maps } = place(LEVELS.ultra);
    expect(asked.length + maps.painted().length).toBe(0);
    const deck = maps.of('deck');
    const grate = maps.of('grate');
    expect(maps.of('deck')).toBe(deck);
    expect(asked).toEqual(['deck@2048', 'grate@512']);
    expect(maps.painted().map((p) => `${p.name} ${p.size} ${p.ms}`)).toEqual(['deck 2048 5', 'grate 512 5']);
    expect([deck.tile, deck.size, deck.alphaMap, grate.tile, grate.size]).toEqual([4, 2048, null, 1, 512]);
    // each picture a texture of its own, repeating; the colour in sRGB, the rest plain numbers
    const textures = [deck.map, deck.normalMap, deck.orm, grate.map, grate.normalMap, grate.orm, grate.alphaMap];
    expect(new Set(textures).size).toBe(7);
    for (const t of textures) expect([t.isCanvasTexture, t.wrapS, t.wrapT]).toEqual([true, THREE.RepeatWrapping, THREE.RepeatWrapping]);
    expect(textures.map((t) => t.image.width)).toEqual([2048, 2048, 2048, 512, 512, 512, 512]);
    expect(textures.map((t) => t.colorSpace === THREE.SRGBColorSpace)).toEqual([true, false, false, true, false, false, false]);
    expect(() => maps.of('nothing')).toThrow('no surface called nothing');
    let freed = 0;
    for (const t of textures) t.addEventListener('dispose', () => (freed += 1));
    maps.dispose();
    expect([freed, maps.painted().length, maps.of('deck') === deck, asked.length]).toEqual([7, 0, false, 3]);
  });
});

describe('the library', () => {
  it('makes a look once, from its surface’s maps, flagged for the builder and the room, and paints only what is worn', () => {
    const { asked, maps, L } = place();
    expect(asked.length + L.made().length).toBe(0);
    const deck = L.deck;
    expect(L.deck).toBe(deck);
    expect([...asked, ...L.made()]).toEqual(['deck@1024', 'deck']);
    const t = maps.of('deck');
    expect([deck.type, deck.name, deck.roughness, deck.metalness]).toEqual(['MeshStandardMaterial', 'deck', 1, 1]);
    for (const [slot, map] of Object.entries({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm })) expect(deck[slot], slot).toBe(map);
    expect(deck.normalScale.x).toBeCloseTo(1.1, 6);
    expect(deck.userData).toEqual({ shared: true, tile: 4, worldUV: false, planar: true });
    // a tint, a tile and a factor of a look’s own; a grating’s holes cut
    expect([L.hullLight.color.getHexString(), L.hullLight.map === L.hull.map, L.walnut.userData.tile, L.plating.metalness]).toEqual(['b9bec6', true, 1.2, 0.4]);
    expect([L.grate.alphaMap === maps.of('grate').alphaMap, L.grate.alphaTest, L.grate.side]).toEqual([true, 0.5, THREE.DoubleSide]);
    // a kind of room’s three: the walls and ceiling laid by the world, the floor mirrored, a grain and a share of the cube of its own kept
    expect(L.rm.bayB.wall).toBe(L.rm.bayB.wall);
    expect(L.rm.bayB.wall.userData).toEqual({ shared: true, tile: 2, worldUV: true, planar: false, detail: [8, 0.22, 0.1], envI: 1.7 });
    expect(L.rm.bayB.floor.userData).toEqual({ shared: true, tile: 2, worldUV: false, planar: true });
    expect([L.rm.bayB.wall.name, L.rm.bayB.ceil.userData.worldUV, Object.keys(L.rm).join()]).toEqual(['rm.bayB.wall', true, 'prom,bayA,bayB,bayC,bayD,deck']);
    expect(L.made()).toEqual(['deck', 'hullLight', 'hull', 'walnut', 'plating', 'grate', 'rm.bayB.wall', 'rm.bayB.floor', 'rm.bayB.ceil']);
    expect(maps.painted().map((p) => p.name)).toEqual(['deck', 'hull', 'planks', 'plating', 'grate', 'slats', 'ceil']);
    let freed = 0;
    deck.addEventListener('dispose', () => (freed += 1));
    t.map.addEventListener('dispose', () => (freed += 10));
    L.dispose();
    // (the materials freed; the maps are the maps’ to free)
    expect([freed, L.made().length]).toEqual([1, 0]);
  });

  it('a plain metal reads the shared micro-roughness; rubber and glass read nothing; a gloss is coated unless told not; a lamp is unlit, past white', () => {
    const { asked, maps, L } = place(LEVELS.low);
    const chrome = L.chrome;
    const micro = maps.of('micro');
    expect([chrome.map, chrome.metalnessMap, chrome.roughnessMap === micro.orm, chrome.normalMap === micro.normalMap]).toEqual([null, null, true, true]);
    expect([chrome.metalness, chrome.roughness, chrome.normalScale.x, L.leather.normalScale.x]).toEqual([1, 0.14, 0.25, 0.6]);
    expect([L.rubber.roughnessMap, L.rubber.normalMap, L.rubber.roughness, L.rubber.type]).toEqual([null, null, 0.85, 'MeshStandardMaterial']);
    const glass = L.glass;
    expect([glass.type, glass.transparent, glass.opacity, glass.depthWrite, glass.side, glass.normalMap]).toEqual(['MeshPhysicalMaterial', true, 0.24, false, THREE.DoubleSide, null]);
    expect(glass.userData).toEqual({ shared: true, tile: 0, worldUV: false, planar: false, envI: 1.6 });
    expect([L.blackGloss.type, L.blackGloss.clearcoat, L.blackGloss.clearcoatRoughness]).toEqual(['MeshPhysicalMaterial', 1, 0.06]);
    expect(createLibrary(maps, { coat: false }).blackGloss.type).toBe('MeshStandardMaterial');
    expect(asked).toEqual(['micro@256']);
    const lamp = glow('#ffffff', 5);
    expect([lamp.isMeshBasicMaterial, lamp.color.r, glow('#ffffff', 5) === lamp, glow('#ffffff') === lamp, glow('#ffffff').color.g]).toEqual([true, 5, true, false, 4]);
  });
});

describe('a room', () => {
  it('leans on lines three’s own shader still has, each once: an upgrade that moves one fails here', () => {
    for (const k of ['pars', 'rough', 'normal', 'end', 'maps']) expect(count(FRAGMENT, HOOKS[k]), k).toBe(1);
    expect([count(THREE.ShaderChunk.lights_fragment_maps, HOOKS.lightmap), count(THREE.ShaderChunk.lights_fragment_maps, HOOKS.ibl)]).toEqual([1, 1]);
    expect([count(THREE.ShaderChunk.envmap_physical_pars_fragment, HOOKS.unboxed), count(THREE.ShaderChunk.normal_fragment_maps, HOOKS.scaled)]).toEqual([1, 1]);
    // (the cube’s ray is boxed where a surface’s reflection is read, three r187’s PMREM cube at the roughness’s mip; the mirror
    // is mixed into what three then hands the surface)
    expectInOrder(THREE.ShaderChunk.envmap_physical_pars_fragment, ['vec3 getIBLRadiance(', HOOKS.unboxed, 'textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) )']);
    expect(THREE.ShaderChunk.lights_fragment_end).toContain('RE_IndirectSpecular( radiance');
  });

  it('gives a shared material one copy of its own, patched in the fragment shader alone', () => {
    const { L } = place();
    const zone = hangar();
    const deck = zone.own(L.deck);
    expect(deck).not.toBe(L.deck);
    expect(zone.own(L.deck)).toBe(deck);
    expect(zone.own(deck)).toBe(deck);
    // (the library’s own is left as it was made, for the next room)
    expect([L.deck.userData.shared, L.deck.userData.keepEnv, L.deck.defines.BOX_ENV, L.deck.onBeforeCompile === deck.onBeforeCompile]).toEqual([true, undefined, undefined, false]);
    expect(deck.userData).toEqual({ shared: false, tile: 4, worldUV: false, planar: true, detail: [16, 0.1, 0.05], keepEnv: true });
    expect(deck.defines).toMatchObject({ BOX_ENV: '', USE_PLANAR: '', USE_DETAIL: '' });
    const s = compiled(deck);
    const f = s.fragmentShader;
    expect(s.vertexShader).toBe(THREE.ShaderLib.physical.vertexShader);
    expect([HOOKS.pars, HOOKS.normal, HOOKS.rough, HOOKS.end].map((line) => count(f, line))).toEqual([0, 0, 1, 1]);
    // the room’s box, declared after what it reads and before three’s own reading of the cube, which it bends
    expectInOrder(f, ['varying vec3 vViewPosition;', '#ifdef BOX_ENV', 'uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uProbePos;', 'vec3 boxProject( vec3 dir ) {', 'vec3 getIBLRadiance(']);
    expectInOrder(f, ['vec3 getIBLRadiance(', HOOKS.unboxed, '#ifdef BOX_ENV', 'reflectVec = boxProject( reflectVec );', 'textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) )']);
    // the fine grain on the roughness and the colour, then leaning the normal
    expectInOrder(f, [HOOKS.rough, '#ifdef USE_DETAIL', 'roughnessFactor = clamp( roughnessFactor + ( dt_.b - 0.5 ) * uDetail.z, 0.04, 1.0 );', '#include <metalnessmap_fragment>']);
    expectInOrder(f, ['#include <metalnessmap_fragment>', HOOKS.scaled, 'mapN.xy += ( dt_.xy * 2.0 - 1.0 ) * uDetail.y;', 'normal = normalize( tbn * mapN );']);
    // the mirror, each of its taps, before three hands the radiance to the surface
    expectInOrder(f, ['#ifdef LIGHTMAP_RGBM', 'iblIrradiance += lmx_ * lmx_ * ( LIGHTMAP_RGBM * lightMapIntensity );', '#ifndef LIGHTMAP_RGBM', HOOKS.ibl, '#ifdef USE_PLANAR', 'radiance = mix( radiance, min( pc_, vec3(', HOOKS.end]);
    // (a baked room’s lightmap in place of the cube’s diffuse fill: three’s own chunk, read once)
    expect([count(f, HOOKS.maps), count(f, HOOKS.lightmap), count(f, HOOKS.ibl)]).toEqual([0, 1, 1]);
    expect([count(f, 'reflectVec = boxProject('), count(f, 'textureLod( tPlanar,')]).toEqual([1, MIRROR.taps.length]);
    expect(Object.keys(s.uniforms).sort().join()).toBe('tDetail,tPlanar,uBoxMax,uBoxMin,uDetail,uPlanarMatrix,uPlanarStrength,uProbePos');
    expect(['uBoxMin', 'uBoxMax', 'uProbePos', 'uDetail'].flatMap((k) => s.uniforms[k].value.toArray())).toEqual([-10, 0, -20, 10, 8, 20, 0, 3, 2, 16, 0.1, 0.05]);
  });

  it('only a floor takes the mirror, only what has a normal map the grain, and a lamp is left as it is', () => {
    const { L } = place();
    const zone = hangar();
    const defines = (m) => ['BOX_ENV', 'USE_PLANAR', 'USE_DETAIL'].filter((k) => zone.own(m).defines[k] === '').join(' ');
    expect([L.gloss, L.wall, L.chrome, L.rubber, L.glass].map(defines)).toEqual(['BOX_ENV USE_PLANAR USE_DETAIL', 'BOX_ENV USE_DETAIL', 'BOX_ENV USE_DETAIL', 'BOX_ENV', 'BOX_ENV']);
    // the grain by the tile and whether it is walked on, unless the look has its own; none where there is no normal map, or it says none
    const grain = (m) => `${zone.own(m).userData.detail}`;
    expect([L.gloss, L.wall, L.chrome, L.rm.bayD.wall, L.rubber].map(grain)).toEqual(['8,0.1,0.05', '16,0.3,0.12', '4,0.3,0.12', '10,0.5,0.1', 'undefined']);
    const bare = Object.assign(new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture() }), { userData: { detail: false } });
    // (one that is not the library’s is patched where it is)
    expect(zone.own(bare)).toBe(bare);
    expect([defines(bare), bare.userData]).toEqual(['BOX_ENV', { detail: false, keepEnv: true }]);
    for (const m of [L.gloss, L.wall, L.rubber, L.glass, bare]) expect(zone.own(m).userData.keepEnv, m.name).toBe(true);
    const lamp = glow('#fff0dc', 4.5);
    expect(zone.own(lamp)).toBe(lamp);
    expect([lamp.defines, lamp.userData.keepEnv, zone.own(null), zone.mats.has(lamp), zone.mats.size]).toEqual([undefined, undefined, null, false, 7]);
  });

  it('wears a scanned surface where its wear has a cause: a floor by its walls and its ways, a wall at its foot; the old looks as they were', async () => {
    const blank = (size) => ({ width: size, height: size });
    const paint = (name, size) => ({ size, colour: blank(size), normal: blank(size), orm: blank(size), cut: null });
    const maps = createMaps({ paint, decode: () => Promise.resolve({ close() {} }) });
    const L = createLibrary(maps);
    const zone = hangar();
    const [deck, wall, old] = [zone.own(L.sDeck), zone.own(L.sWall), zone.own(L.deck)];
    expect([deck.defines.USE_WEAR, deck.defines.WEAR_FLOOR, wall.defines.USE_WEAR, wall.defines.WEAR_FLOOR, old.defines.USE_WEAR]).toEqual(['', '', '', undefined, undefined]);
    const set = L.roomSet('sWall', 'sDeck', 0xffffff, { wallTile: 4, floorTile: 4 });
    const painted = L.roomSet('wall', 'deck');
    expect([set.wall.userData.wear, set.floor.userData.wear, set.ceil.userData.wear, painted.wall.userData.wear, painted.floor.userData.wear]).toEqual(['wall', 'floor', undefined, undefined, undefined]);
    const f = compiled(deck);
    expectInOrder(f.fragmentShader, ['uniform vec3 uWear;', HOOKS.rough, '#ifdef USE_DETAIL', '#ifdef USE_WEAR', 'diffuseColor.rgb *= 1.0 - grime_;', '#include <metalnessmap_fragment>']);
    expect(f.uniforms.uWear.value.toArray()).toEqual([...WEAR.floor]);
    expect(compiled(wall).uniforms.uWear.value.toArray()).toEqual([...WEAR.wall]);
    expect(compiled(old).uniforms.uWear).toBeUndefined();
  });

  it('one mirror and one grain serve every room of a page, each room its own box, wherever it is stood', () => {
    const { L } = place();
    const a = createZone('a', [0, 0, 0], [4, 3, 4], [2, 1.5, 2]);
    const b = createZone('b', [4, 0, 0], [8, 3, 4], [6, 1.5, 2]);
    const fa = compiled(a.own(L.gloss));
    const fb = compiled(b.own(L.gloss));
    expect(a.own(L.gloss)).not.toBe(b.own(L.gloss));
    for (const k of ['tPlanar', 'uPlanarMatrix', 'uPlanarStrength']) expect(fa.uniforms[k] === fb.uniforms[k] && fa.uniforms[k] === PLANAR_U[k], k).toBe(true);
    expect(fa.uniforms.tDetail === fb.uniforms.tDetail && fa.uniforms.tDetail === DETAIL_U.tDetail).toBe(true);
    expect([fa.uniforms.uBoxMin === fb.uniforms.uBoxMin, fa.uniforms.uBoxMin.value.x, fb.uniforms.uBoxMin.value.x, fb.uniforms.uProbePos.value.x]).toEqual([false, 0, 4, 6]);
    // (the same hook and the same text for both rooms: one program)
    expect([a.own(L.gloss).onBeforeCompile === b.own(L.gloss).onBeforeCompile, fa.fragmentShader === fb.fragmentShader]).toEqual([true, true]);
    // stood elsewhere, a quarter turn about the upright and a move: the box and the cube’s point as read move, its own stay
    const zone = hangar();
    const s = compiled(zone.own(L.gloss));
    zone.place(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(100, 0, 0));
    const read = ['uBoxMin', 'uBoxMax', 'uProbePos'].flatMap((k) => s.uniforms[k].value.toArray());
    read.forEach((v, i) => expect(v).toBeCloseTo([80, 0, -10, 120, 8, 10, 102, 3, 0][i], 9));
    expect(zone.probeAt).toBe(s.uniforms.uProbePos.value);
    expect([...zone.min.toArray(), ...zone.max.toArray(), ...zone.probe.toArray()]).toEqual([-10, 0, -20, 10, 8, 20, 0, 3, 2]);
  });

  it('wears its cube on every material of its own, by each one’s share and the room’s, and knows who stands in it', () => {
    const { L } = place();
    const zone = hangar({ envIntensity: 0.5, exposure: 1.1 });
    expect([zone.name, zone.group.name, zone.exposure, zone.envIntensity, zone.env, hangar().exposure, hangar().envIntensity]).toEqual(['hangar', 'hangar', 1.1, 0.5, null, 1, 1]);
    const worn = [L.deck, L.rm.bayB.wall, L.glass, new THREE.MeshStandardMaterial()].map((m) => zone.own(m));
    const versions = worn.map((m) => m.version);
    const cube = new THREE.Texture();
    zone.setEnv(cube);
    expect(zone.env).toBe(cube);
    worn.forEach((m, i) => {
      expect(m.envMap, m.name).toBe(cube);
      expect(m.envMapIntensity, m.name).toBeCloseTo([0.5, 0.85, 0.8, 0.5][i], 9);
      expect(m.version, m.name).toBeGreaterThan(versions[i]);
    });
    expect([L.deck.envMap, L.glass.envMap]).toEqual([null, null]);
    // (its floor plan, a pad wider when asked, and under its roof)
    const at = (x, y, z, pad) => zone.contains(new THREE.Vector3(x, y, z), pad);
    expect([at(0, 1, 0), at(9.9, 1, 19.9), at(11, 1, 0), at(0, 1, -21), at(0, 7.9, 0), at(0, 12, 0)]).toEqual([true, true, false, false, true, false]);
    expect([at(11, 1, 0, 2), at(0, 1, -21, 2), at(13, 1, 0, 2), at(0, 12, 0, 5)]).toEqual([true, true, false, true]);
  });

  it('gives every mesh under its group the room’s material, a mesh of several each of them', () => {
    const { L } = place();
    const zone = hangar();
    const lamp = glow('#fff0dc', 4.5);
    const one = new THREE.Mesh(new THREE.BufferGeometry(), L.hull);
    const many = new THREE.Mesh(new THREE.BufferGeometry(), [L.hull, lamp, L.deck]);
    zone.group.add(one, new THREE.Group().add(many));
    zone.localize();
    zone.localize();
    expect(one.material).not.toBe(L.hull);
    [one.material, ...many.material].forEach((m, i) => expect(m).toBe([zone.own(L.hull), zone.own(L.hull), lamp, zone.own(L.deck)][i]));
    // (asked twice, nothing is copied twice)
    expect([...zone.mats.keys()].map((m) => m.name)).toEqual(['hull', 'deck']);
  });
});

describe('the mirror’s camera', () => {
  it('is the eye turned over in the floor’s plane, looking at what the eye looks at, turned over', () => {
    const p = mirrorPose([1, 3, 2], [0, -0.6, -0.8], [0, 0.8, -0.6], 0);
    expect(p.eye).toEqual([1, -3, 2]);
    [...p.look, ...p.up].forEach((v, i) => expect(v).toBeCloseTo([1, -2.4, 1.2, 0, -0.8, -0.6][i], 12));
    // a floor a deck up: turned over in that plane; no height given: the plane at nought
    expect(mirrorPose([0, 7, 0], [0, 0, -1], [0, 1, 0], 4).eye).toEqual([0, 1, 0]);
    expect(mirrorPose([0, 7, 0], [0, 0, -1], [0, 1, 0]).eye).toEqual([0, -7, 0]);
  });
});
