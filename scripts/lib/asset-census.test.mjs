import { describe, expect, it } from 'vitest';
import { STYLES, styleOf, trisTarget, flatIn, familyOf, topOfFamily, areaOf, capsIn, deficit, exrSize, fixFor, hdrSize, isCut, kindOf, ktx2Size, loadersOf, mapKind, mapsSummary, memMiB, refsIn, score, seenOf } from './asset-census.mjs';

describe('what the census reads', () => {
  it('takes models, pictures and skies, and leaves Battlefront and the classic page out', () => {
    expect(kindOf('models/galaxy/venator.glb')).toBe('model');
    expect(kindOf('hq/tex/brick/color.webp')).toBe('texture');
    expect(kindOf('hq/sky/noon/env.hdr')).toBe('env');
    expect(kindOf('cc0/lab.exr')).toBe('env');
    expect(kindOf('textures/galaxy/bf2017/light/hoth/a.hdr')).toBe(null);
    expect(kindOf('models/galaxy/bf2017/crew/vader.glb')).toBe(null);
    expect(kindOf('photos/rome.webp')).toBe(null);
    expect(kindOf('portrait.webp')).toBe(null);
    expect(kindOf('games/credits.json')).toBe(null);
  });
  it('knows a lighter or far cut from its full file', () => {
    expect(isCut('games/meshy/cruiser.lo.glb')).toBe(true);
    expect(isCut('models/galaxy/surface/palm.lod1.glb')).toBe(true);
    expect(isCut('hq/tex/brick/color-sm.webp')).toBe(true);
    expect(isCut('games/meshy/cruiser.glb')).toBe(false);
    expect(isCut('games/meshy/cruiser-hq.webp')).toBe(false);
    expect(isCut('textures/galaxy/planets/naboo/color-mid.webp')).toBe(true);
  });
  it('knows which file of a family is its top', () => {
    const dir = ['textures/universe/earth.webp', 'textures/universe/earth-sm.webp', 'textures/universe/earth-hq.webp', 'textures/universe/marvel-xl.ktx2', 'textures/universe/marvel.webp'];
    expect(topOfFamily('textures/universe/earth-hq.webp', dir)).toBe(true);
    expect(topOfFamily('textures/universe/earth.webp', dir)).toBe(false);
    expect(topOfFamily('textures/universe/marvel.webp', dir)).toBe(false);
    expect(topOfFamily('textures/universe/marvel-xl.ktx2', dir)).toBe(true);
    const glbs = ['models/hogwarts/cast/snape.glb', 'models/hogwarts/cast/snape.hq.glb', 'models/hogwarts/cast/snape.lo.glb'];
    expect(topOfFamily('models/hogwarts/cast/snape.glb', glbs)).toBe(false);
    expect(topOfFamily('models/hogwarts/cast/snape.hq.glb', glbs)).toBe(true);
    expect(familyOf('models/universe/home/bayhq.glb')).toEqual({ stem: 'models/universe/home/bay', rung: 4 });
  });
  it('names a loose map by its slot', () => {
    expect(mapKind('textures/office/carpet_normal.webp')).toBe('normal');
    expect(mapKind('hq/tex/brick/nor_gl.webp')).toBe('normal');
    expect(mapKind('textures/office/carpet_rough.webp')).toBe('roughness');
    expect(mapKind('hq/tex/brick/arm.webp')).toBe('orm');
    expect(mapKind('textures/office/carpet_color.webp')).toBe('color');
    expect(mapKind('hq/sky/noon/env.hdr')).toBe('env');
  });
});

describe('how close it is seen, and how far short it falls', () => {
  it('puts the hero ship, the stations, the planets and the skies first', () => {
    expect(seenOf('games/meshy/cruiser.glb').weight).toBe(5);
    expect(seenOf('models/universe/stations/hub.glb').weight).toBe(5);
    expect(seenOf('textures/galaxy/planets/hoth.webp').weight).toBe(5);
    expect(seenOf('hq/sky/noon/env.hdr').cls).toBe('sky');
    expect(seenOf('hq/tex/brick/color.webp').cls).toBe('ground and walls');
    expect(seenOf('models/middleearth/cast/gimli.glb').cls).toBe('character at talking distance');
    expect(seenOf('games/meshy/crowd/rick.glb').cls).toBe('crowd at a distance');
    expect(seenOf('textures/galaxy/sky/hoth-probe-64-px.hdr').cls).toBe('light probe');
    expect(seenOf('menu/ships/cruiser.webp').weight).toBe(1);
    expect(seenOf('kit/space/planet.glb').cls).toBe('kit piece');
    expect(trisTarget('games/meshy/rick.glb')).toBe(50000);
    expect(trisTarget('games/meshy/cruiser.glb')).toBe(200000);
    expect(trisTarget('hq/tex/brick/color.webp')).toBe(0);
    expect(seenOf('hq/sky/noon/env.hdr').weight).toBeGreaterThan(seenOf('games/meshy/cruiser.glb').weight);
  });
  it('counts the doublings a map is short of its target', () => {
    expect(deficit(4096, 4096)).toBe(0);
    expect(deficit(8192, 4096)).toBe(0);
    expect(deficit(1024, 4096)).toBe(2);
    expect(deficit(256, 4096)).toBe(4);
    expect(deficit(0, 4096)).toBe(6);
  });
  it('ranks by how it is seen times what it lacks, and a cut, a clip file or an orphan not at all', () => {
    const base = { kind: 'model', tris: 200000, normal: true, mr: true, loaders: ['src/a.js'] };
    const hero = score({ ...base, file: 'games/meshy/cruiser.glb', maxMap: 1024 });
    const prop = score({ ...base, file: 'models/hogwarts/props/stand.glb', maxMap: 256 });
    expect(hero).toBe(10);
    expect(prop).toBe(4);
    expect(score({ ...base, file: 'models/middleearth/cast/gimli.glb', maxMap: 1024, normal: false, mr: false })).toBe(14);
    // a figure of 12,500 triangles is two doublings short of 50,000: one point more
    expect(score({ ...base, file: 'models/middleearth/cast/gimli.glb', maxMap: 1024, normal: false, mr: false, tris: 12500 })).toBe(18);
    // a hero ship's maps at 4K are no fix on 25,000 triangles (three doublings short, held to two points)
    expect(score({ ...base, file: 'games/meshy/saucer.glb', maxMap: 4096, tris: 25000 })).toBe(7.5);
    expect(score({ ...base, file: 'games/meshy/cruiser.lo.glb', maxMap: 256, cut: true })).toBe(0);
    expect(score({ ...base, file: 'games/meshy/act-bow.glb', maxMap: 0, clip: true })).toBe(0);
    expect(score({ ...base, file: 'games/meshy/cruiser.glb', maxMap: 256, loaders: [] })).toBe(0);
  });
  it('sorts each into the fix it wants', () => {
    const r = (o) => fixFor({ kind: 'model', normal: false, mr: false, loaders: ['x'], caps: [], ...o });
    expect(r({ file: 'models/middleearth/cast/gimli.glb', maxMap: 1024 })).toMatch(/made again in high definition, with PBR maps at 4K/);
    expect(r({ file: 'models/middleearth/cast/gimli.glb', maxMap: 4096 })).toMatch(/enable_pbr/);
    expect(r({ file: 'models/middleearth/cast/gimli.glb', maxMap: 4096, normal: true, mr: true, tris: 60000 })).toBe('none needed');
    expect(r({ file: 'models/middleearth/cast/gimli.glb', maxMap: 4096, normal: true, mr: true, tris: 12000 })).toMatch(/high definition \(its mesh too coarse\)/);
    expect(r({ file: 'models/middleearth/cast/gimli.glb', maxMap: 4096, tris: 12000 })).toMatch(/high definition, with PBR maps/);
    expect(r({ file: 'kit/space/planet.glb', maxMap: 32 })).toMatch(/palette/);
    expect(r({ kind: 'texture', file: 'hq/tex/brick/color.webp', maxMap: 1024 })).toMatch(/CC0 PBR/);
    expect(r({ kind: 'env', file: 'hq/sky/noon/env.hdr', maxMap: 512 })).toMatch(/HDRI/);
    expect(r({ file: 'x/y.glb', maxMap: 512, caps: ['anisotropy 1'] })).toMatch(/runtime cut/);
    expect(r({ file: 'x/y.glb', maxMap: 512, loaders: [] })).toBe('nothing loads it');
  });
});

describe('where it is loaded, and what the loader does to it', () => {
  const index = [
    { file: 'src/components/curve/ship.js', refs: refsIn("load('/games/meshy/cruiser.glb')") },
    { file: 'src/components/galaxy/crew.js', refs: refsIn('const u = `/models/galaxy/crew/${name}.glb`;') },
    { file: 'src/components/dickansh/tex.js', refs: refsIn("const DIR = '/dickansh/tex/';") },
  ];
  it('reads plain paths, template prefixes and folders out of source text', () => {
    expect(refsIn("a('/models/x/y.glb'); b(\"/hq/tex/\"); c(`/kit/${k}.glb`)")).toEqual([
      { path: 'models/x/y.glb', prefix: false },
      { path: 'hq/tex/', prefix: true },
      { path: 'kit/', prefix: true },
    ]);
  });
  it('finds a file by its exact name, by its lighter cut, or under a prefix', () => {
    expect(loadersOf('games/meshy/cruiser.glb', index)).toEqual(['src/components/curve/ship.js']);
    expect(loadersOf('games/meshy/cruiser.lo.glb', index)).toEqual(['src/components/curve/ship.js']);
    expect(loadersOf('models/galaxy/crew/luke.glb', index)).toEqual(['src/components/galaxy/crew.js']);
    expect(loadersOf('dickansh/tex/wood/color.webp', index)).toEqual(['src/components/dickansh/tex.js']);
    expect(loadersOf('models/nowhere/x.glb', index)).toEqual([]);
  });
  it('names the world a source file belongs to', () => {
    expect(areaOf('src/components/hogwarts/world/a.js')).toBe('hogwarts');
    expect(areaOf('src/lib/three/gltf.js')).toBe('shared');
    expect(areaOf('public/kit/space/index.json')).toBe('manifest: kit/space');
  });
  it('flags the runtime cuts that throw detail away, and not a pixel-art planet', () => {
    expect(capsIn('fitTextures(scene, 512)')).toEqual(['fixed fit cap']);
    expect(capsIn('t.anisotropy = 1;')).toEqual(['anisotropy 1']);
    expect(capsIn('t.magFilter = THREE.NearestFilter; t.anisotropy = 1;')).toEqual([]);
    expect(capsIn('o.material = new THREE.MeshStandardMaterial({ map: src.map ?? null, color: 1 })')).toEqual(['material swap keeps colour only']);
    expect(capsIn('new THREE.MeshStandardMaterial({ map: m.map, normalMap: m.normalMap })')).toEqual([]);
  });
  it('names what flattens a model’s light in code', () => {
    expect(flatIn('const house = createHouse(look); house.adopt(scene);')).toEqual(['house look']);
    expect(flatIn('new THREE.MeshLambertMaterial({ map })')).toEqual(['Lambert or toon']);
    expect(flatIn('new THREE.MeshStandardMaterial({ map, normalMap })')).toEqual([]);
  });
  it('marks each row with its world’s style, a drawn design never a pass', () => {
    expect(styleOf('models/galaxy/venator.glb')).toBe('starwars');
    expect(styleOf('models/imperial/tie-fighter.glb')).toBe('starwars');
    expect(styleOf('games/meshy/gromflomite.glb', 'rickmorty')).toBe('rickmorty');
    expect(styleOf('models/c137/rm/gazorp-ship.glb')).toBe('rickmorty');
    expect(styleOf('games/meshy/rollout/vehicon.glb', 'cybertron')).toBe('photoreal');
    expect(styleOf('models/mario64/king.glb')).toBe('owner');
    expect(styleOf('models/middleearth/cast/gimli.glb', 'middleearth')).toBe('photoreal');
    expect(styleOf('hq/sky/noon/env.hdr', 'avengers, mario64')).toBe('photoreal');
    expect(styleOf('hq/tex/grass/color.webp', 'mario64')).toBe('owner');
    expect(STYLES.rickmorty).toMatch(/full PBR maps/);
  });
  it('sums a model’s maps a slot at a time', () => {
    expect(mapsSummary([{ slot: 'baseColor', w: 256, h: 256 }, { slot: 'baseColor', w: 512, h: 256 }, { slot: 'normal', w: 128, h: 128 }])).toBe('baseColor 512 ×2, normal 128');
  });
});

describe('sizes from headers, and memory on the chip', () => {
  it('reads KTX2, Radiance HDR and OpenEXR sizes', () => {
    const k = Buffer.alloc(32);
    Buffer.from([0xab, 0x4b, 0x54, 0x58]).copy(k, 0);
    k.writeUInt32LE(4096, 20);
    k.writeUInt32LE(2048, 24);
    expect(ktx2Size(k)).toEqual([4096, 2048]);
    expect(hdrSize('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 256 +X 512\n')).toEqual([512, 256]);
    const name = Buffer.from('dataWindow\0box2i\0');
    const e = Buffer.alloc(name.length + 4 + 16);
    name.copy(e, 0);
    [0, 0, 2047, 1023].forEach((v, i) => e.writeInt32LE(v, name.length + 4 + i * 4));
    expect(exrSize(e)).toEqual([2048, 1024]);
  });
  it('puts an 8K RGBA8 map with mips at about 341 MiB, and a block-compressed one at a quarter', () => {
    expect(memMiB(8192, 8192)).toBe(341.3);
    expect(memMiB(8192, 8192, { mips: false })).toBe(256);
    expect(memMiB(8192, 8192, { bpp: 1 })).toBe(85.3);
  });
});
