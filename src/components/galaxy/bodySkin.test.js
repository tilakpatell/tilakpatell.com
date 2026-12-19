import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FAMILIES, LOOKS, buildBody } from './bodies';
import { buildBody as buildNodeBody } from './nodes/bodies';
import { anisotropyFor } from '../../lib/three/textures';
import { surfaceFrag } from './bodyShaders';
import { ORBIT_SKIN, SKIN_FINE, SKIN_HD, SKIN_FRAG, skinBytes, skinFile, skinMixAt, skinRelief, withSkin } from './bodySkin';

// each family's surface shader as main drew it before the skins (sha-256,
// first 16 hex): a planet without a skin compiles exactly what it did
// (2026-12-06, lane P1's second round: lush gained its #ifdef LIGHTS, which no canon look sets, and
// moon its generated face, every term 0 on a canon moon: their text moved, what a canon world draws did
// not, docs/superpowers/evidence/planets-unique/round-2/; its third, gas its generated giant's ovals,
// pole hexagon and bands' wander, 0 on every canon giant, …/round-3/; its fifth, the ovals each their own
// size and whiteness and a round vortex inside the hexagon, …/round-5/)
// (2026-12-09: every family's night side lit by the sky, lib/three/nightSide.js: its text moved by
// that alone, the old text back byte for byte with it taken out)
// (2026-12-14: the night side dark, nightSide.js's share a fiftieth: its text moved by that number alone)
// (2026-12-15: the night side black, the share nought: the one line `const vec3 NIGHT_LIGHT = …` moved, to zeros, and nothing else)
// (2026-12-19: the live GLSL lighting loop dropped the 0.018/0.012 night ambient floor to 0.0,
// added #define BODY_MOON for Hapke/Lommel-Seeliger and opposition surge, #define BODY_GAS for
// Minnaert limb softening, and Fresnel ocean glint. SUN_LINE, CLOUD_LINE and CLOUD_OCT stay verbatim
// for bodySkin.js. The same day, bodyFamilyShaders.js's desert, ice, lush, lava and moon gained
// jagged rocky terrain: ridged multifractals, Voronoi crags and, on the desert, a second band of
// strata, talus and cracked salt, beside that lighting change; city and gas moved by the lighting alone.)
const BEFORE = { desert: 'da528dfcb860d535', ice: '75bc3fd51e0fe0c0', lush: '5c3f973ea5422e80', city: '729adf9ef87e1b07', lava: '6b94f566e21f6fab', gas: '630b1e15f92ec8bb', moon: '4c6ad61757eb1335' };
// and with a skin, as it was before an orbit map's lava could glow: a painted
// look compiles exactly what it did
const SKINNED_BEFORE = { desert: 'a388b7e22b5b7ff9', ice: '9d232602ec6bb4b2', lush: '85748d28295ba125', city: 'fa179eb424bb1505', lava: '138310b46d04befc', gas: 'cdec0b2bcee5017b', moon: '70701823bcd37fb2' };
const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);

// a skin as the import writes one, and a loader that hands back a texture a call
const SKIN = { color: 'textures/galaxy/planets/endor/color', normal: 'textures/galaxy/planets/endor/normal', clouds: 'textures/galaxy/planets/endor/clouds', atmo: '#88aacc', atmoScale: 0.5, tiles: 2, seas: 0.4 };
const fakeLoad = () => {
  const asked = [];
  const load = (url, opts) => {
    const t = new THREE.Texture();
    t.disposed = false;
    t.dispose = () => (t.disposed = true);
    asked.push({ url, opts, t });
    return Promise.resolve(t);
  };
  return { asked, load };
};
const settle = () => new Promise((r) => setTimeout(r, 0));
const CALLS = ['  #ifdef SKIN\n  skin(P, s);\n  #endif\n', '  #ifdef SKIN\n  skinClouds(P, s, thick);\n  #endif\n'];

describe('the surface shader without a skin', () => {
  it('is byte for byte what it was', () => {
    for (const [f, d] of Object.entries(FAMILIES)) expect(hash(surfaceFrag(f, d.slots)), f).toBe(BEFORE[f]);
  });

  it('with one, gains the chunk and its two calls, and nothing else moves', () => {
    const plain = surfaceFrag('lush', FAMILIES.lush.slots);
    const skinned = surfaceFrag('lush', FAMILIES.lush.slots, { skin: true });
    expect(skinned).toContain(SKIN_FRAG);
    for (const c of CALLS) expect(skinned).toContain(c);
    expect(CALLS.reduce((s, c) => s.replace(c, ''), skinned.replace(`${SKIN_FRAG}\n`, ''))).toBe(plain);
    expect(() => withSkin('void main() {}')).toThrow(/moved/);
  });
});

describe('skinMixAt', () => {
  it('is 1 far out, 0 in the air, and eases between', () => {
    expect(skinMixAt(10, 1.06)).toBe(1);
    expect(skinMixAt(1.06 * 1.5, 1.06)).toBe(1);
    expect(skinMixAt(1.06, 1.06)).toBe(0);
    expect(skinMixAt(1.01, 1.06)).toBe(0);
    expect(skinMixAt(1.06 * 1.25, 1.06)).toBeCloseTo(0.5, 5);
  });
});

describe('skinFile', () => {
  it('names the tier’s file, none on low', () => {
    expect(skinFile('a/color', 'mid')).toBe('a/color-mid.webp');
    expect(skinFile('a/color', 'high')).toBe('a/color-high.webp');
    expect(skinFile('a/normal', 'ultra', 'normal')).toBe('a/normal-ultra.ktx2');
    expect(skinFile('a/clouds', 'ultra', 'clouds')).toBe('a/clouds-ultra.webp');
    expect(skinFile('a/rings', 'ultra', 'rings')).toBe('a/rings-mid.webp');
    expect(skinFile('a/color', 'low')).toBeNull();
    expect(skinFile(undefined, 'high')).toBeNull();
  });
});

describe('a skinned body', () => {
  const look = { ...LOOKS.endor, skin: SKIN };

  it('loads its maps on high and none on low, and frees each with the body', async () => {
    const hi = fakeLoad();
    const b = buildBody(look, { r: 30, tier: 'high', load: hi.load });
    await settle();
    expect(hi.asked.map((a) => [a.url, a.opts.color])).toEqual([
      ['/textures/galaxy/planets/endor/color-high.webp', true],
      ['/textures/galaxy/planets/endor/normal-high.webp', false],
      ['/textures/galaxy/planets/endor/clouds-high.webp', false],
    ]);
    const mat = b.group.children[0].material;
    expect(Object.keys(mat.defines)).toEqual(expect.arrayContaining(['SKIN', 'SKIN_NORMAL', 'SKIN_CLOUDS', 'SKIN_SEAS']));
    expect(mat.uniforms.uSkinColor.value).toBe(hi.asked[0].t);
    // (round the planet, not over the poles)
    expect([hi.asked[0].t.wrapS, hi.asked[0].t.wrapT]).toEqual([THREE.RepeatWrapping, THREE.ClampToEdgeWrapping]);
    expect(mat.uniforms.uSkinK.value.toArray()).toEqual([2, 1, 1, 0.4]);
    b.dispose();
    expect(hi.asked.every((a) => a.t.disposed)).toBe(true);

    const lo = fakeLoad();
    const l = buildBody(look, { r: 30, tier: 'low', load: lo.load });
    await settle();
    expect(lo.asked).toEqual([]);
    expect(l.group.children[0].material.defines.SKIN).toBeUndefined();
    l.dispose();
  });

  it('wraps once round by default, as the game does', async () => {
    const { load } = fakeLoad();
    const b = buildBody({ ...LOOKS.bespin, skin: { color: 'b/color' } }, { r: 30, tier: 'ultra', load });
    const u = b.group.children[0].material.uniforms;
    expect([u.uSkinK.value.x, u.uSkinC.value.x]).toEqual([1, 1]);
    b.dispose();
  });

  it('shows from orbit and gives way in the air, its air’s colour with it', async () => {
    const { load } = fakeLoad();
    const b = buildBody(look, { r: 30, tier: 'ultra', load });
    const u = b.group.children[0].material.uniforms;
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 300);
    b.update(1, camera);
    expect(u.uSkinMix.value).toBe(0); // (nothing until the colour is in)
    await settle();
    b.update(2, camera);
    expect(u.uSkinMix.value).toBe(1);
    expect(u.uAtmo.value.getHexString()).toBe('88aacc');
    expect(u.uAtmoP.value.z).toBeCloseTo(LOOKS.endor.atmo.density * 0.5, 6);
    camera.position.set(0, 0, 30.5);
    b.update(3, camera);
    expect(u.uSkinMix.value).toBe(0);
    expect(u.uAtmo.value.getHexString()).toBe(new THREE.Color(LOOKS.endor.atmo.color).getHexString());
    expect(u.uAtmoP.value.z).toBe(LOOKS.endor.atmo.density);
    b.dispose();
  });

  it('frees a map that lands after the body is gone', async () => {
    const { asked, load } = fakeLoad();
    const b = buildBody(look, { r: 30, tier: 'high', load });
    b.dispose();
    await settle();
    expect(asked.length).toBe(3);
    expect(asked.every((a) => a.t.disposed)).toBe(true);
  });

  it('draws rings alone, the ground left procedural, once their strip is in', async () => {
    const { asked, load } = fakeLoad();
    const b = buildBody({ ...LOOKS.geonosis, skin: { rings: 'x/rings', ringsAt: [1.35, 2.3] } }, { r: 30, tier: 'high', load });
    expect(b.reach).toBeCloseTo(30 * 2.3, 6);
    expect(b.group.children[0].material.defines.SKIN).toBeUndefined();
    await settle();
    expect(asked.map((a) => a.url)).toEqual(['/x/rings-mid.webp']);
    const ring = b.group.children.find((c) => c.geometry?.type === 'RingGeometry');
    expect(ring.visible).toBe(true);
    expect(ring.material.map).toBe(asked[0].t);
    // (across the strip: inner edge to outer; down it: the way round)
    const uv = ring.geometry.attributes.uv;
    expect([uv.getX(0), uv.getX(129), uv.getY(128)]).toEqual([0, 1, 8]);
    b.dispose();
    expect(asked.every((a) => a.t.disposed)).toBe(true);
  });

  it('a body with no skin asks for nothing', async () => {
    const { asked, load } = fakeLoad();
    buildBody('mustafar', { r: 30, tier: 'ultra', load }).dispose();
    await settle();
    expect(asked).toEqual([]);
  });
});

// a baked orbit map as the planet flight's bake hands one over: row 0 the
// north pole, alpha 0 under water, and its relief a normal map's tilt
const bakedMap = (width, height, rows, relief = null) => {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) rgba.set(rows[j], (j * width + i) * 4);
  return { width, height, rgba, biome: new Uint8Array(width * height), relief };
};
const rowOf = (bytes, width, j) => Array.from(bytes.slice(j * width * 4, (j + 1) * width * 4));
const RED = [255, 0, 0, 255];
const BLUE = [0, 0, 255, 0];

describe('an orbit map as a skin', () => {
  it('passes through the two ready buffers from the close orbit workers without copying them', () => {
    const map = { width: 2, height: 2, skinReady: true, rgba: new Uint8Array(16), relief: new Uint8Array(16) };
    map.rgba.set([12, 27, 58, 255, 220, 182, 71, 0]);
    map.relief.set([108, 224, 128, 255]);
    expect(skinBytes(map)).toBe(map.rgba);
    expect(skinRelief(map)).toBe(map.relief);
    expect(skinRelief({ ...map, relief: null })).toBeNull();
    expect(map.rgba[3]).toBe(255);
    expect(map.relief[1]).toBe(224);
  });

  it('keeps anisotropy, mip filtering and both original arrays in the two renderers', async () => {
    const map = { width: 8, height: 4, skinReady: true, rgba: new Uint8Array(128), relief: new Uint8Array(128) };
    for (const build of [buildBody, buildNodeBody]) {
      const body = build('moon-grey', { r: 30, tier: 'high', orbit: { map: Promise.resolve(map) } });
      await settle();
      const uniforms = body.surface.material.uniforms;
      for (const [name, bytes, space] of [['uSkinColor', map.rgba, THREE.SRGBColorSpace], ['uSkinNormal', map.relief, THREE.NoColorSpace]]) {
        const t = uniforms[name].value;
        expect(t.image.data).toBe(bytes);
        expect(t.colorSpace).toBe(space);
        expect(t.anisotropy).toBe(anisotropyFor(16));
        expect([t.generateMipmaps, t.minFilter, t.magFilter]).toEqual([true, THREE.LinearMipmapLinearFilter, THREE.LinearFilter]);
      }
      body.dispose();
    }
  });

  it('lays a baked map as the skin reads it', () => {
    const map = bakedMap(4, 2, [RED, BLUE]);
    const out = skinBytes(map);
    expect(out).toBeInstanceOf(Uint8Array);
    expect(out.length).toBe(4 * 2 * 4);
    // (the south pole first, as the texture's row 0; the water's alpha the skin's wet)
    expect(rowOf(out, 4, 0)).toEqual([0, 0, 255, 255].concat([0, 0, 255, 255], [0, 0, 255, 255], [0, 0, 255, 255]));
    expect(rowOf(out, 4, 1)).toEqual([255, 0, 0, 0].concat([255, 0, 0, 0], [255, 0, 0, 0], [255, 0, 0, 0]));
    expect(Array.from(map.rgba.slice(0, 4))).toEqual(RED); // (the map itself left as it was)
  });

  it('turns the relief over the same way, and has none to give without one', () => {
    const relief = new Uint8Array(4 * 2 * 4);
    for (let i = 0; i < 4; i++) {
      relief.set([10, 20, 128, 255], i * 4);
      relief.set([200, 90, 128, 255], (4 + i) * 4);
    }
    const out = skinRelief(bakedMap(4, 2, [RED, BLUE], relief));
    expect(rowOf(out, 4, 0).slice(0, 4)).toEqual([200, 90, 128, 255]);
    expect(rowOf(out, 4, 1).slice(0, 4)).toEqual([10, 20, 128, 255]);
    expect(skinRelief(bakedMap(4, 2, [RED, BLUE]))).toBeNull();
  });

  // the planet flight's orbit-map test copies these two lines to prove its
  // bake decodes as the height's own gradient and lies where the skin reads
  // it: they pin the copies to the shader
  it('decodes a relief as the orbit bake writes it', () => {
    expect(SKIN_FRAG).toContain('\n  g = -(east * n.x + cross(P, east) * n.y * uSkinK.z) * uSkinK.y;\n');
  });

  it('reads the map where the bake lays it', () => {
    expect(SKIN_FRAG).toContain('\n  return vec2(atan(P.z, -P.x) / 6.2831853, 1.0 - acos(clamp(P.y, -1.0, 1.0)) / 3.14159265);\n');
  });

  it('splices the glow only when asked', () => {
    for (const [f, d] of Object.entries(FAMILIES)) expect(hash(surfaceFrag(f, d.slots, { skin: true })), f).toBe(SKINNED_BEFORE[f]);
    const plain = surfaceFrag('lava', FAMILIES.lava.slots);
    expect(withSkin(plain)).toBe(surfaceFrag('lava', FAMILIES.lava.slots, { skin: true }));
    expect(withSkin(plain, { glow: null })).toBe(withSkin(plain));
    const hot = withSkin(plain, { glow: 3.5 });
    expect(hot).not.toContain('s.emit *= 1.0 - k;');
    expect(hot).toContain('\n  s.emit = mix(s.emit, c.rgb * smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a) * 3.5, k);\n');
    // (a whole number is still a float to GLSL)
    expect(withSkin(plain, { glow: 3 })).toContain(' * 3.0, k);');
    // (and nothing else moves)
    expect(hot.replace('s.emit = mix(s.emit, c.rgb * smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a) * 3.5, k);', 's.emit *= 1.0 - k;')).toBe(withSkin(plain));
  });

  // an orbit map is a few hundred texels round its world: its land takes a
  // grain as fine as the pixel, and a painted skin (and the glow) none of it
  it('splices the fine grain only when asked', () => {
    const plain = surfaceFrag('lush', FAMILIES.lush.slots);
    expect(withSkin(plain, { fine: false })).toBe(withSkin(plain));
    const fine = withSkin(plain, { fine: true });
    expect(fine).not.toBe(withSkin(plain));
    expect(fine).toContain('uniform vec2 uSkinTexel;');
    expect(fine).toContain(`fbmd(P * ${SKIN_FINE.f.toFixed(1)} + 17.3, octs(${SKIN_FINE.f.toFixed(1)}), 0.55)`);
    // (both lookups move together, or the relief would slide off its colour)
    expect(fine.split('gSkinUv + skinJit(P)')).toHaveLength(3);
    // (the grain is the land's: the map's smooth part, its water, keeps its glint)
    expect(fine).toContain('float fineK = fade(');
    expect(fine).toContain('(1.0 - smoothstep(uSkinK.w - 0.06, uSkinK.w + 0.06, c.a))');
    // (and it goes with the glow, each leaving the other's lines alone)
    const both = withSkin(plain, { fine: true, glow: 3.5 });
    expect(both).toContain('uniform vec2 uSkinTexel;');
    expect(both).not.toContain('s.emit *= 1.0 - k;');
    expect(surfaceFrag('lush', FAMILIES.lush.slots, { skin: true, fine: true })).toBe(fine);
  });

  // High and Ultra under an orbit map: the family's own relief and tone under the map, fractal
  // coasts, a highlight on ice, wet shore and sea, and clouds shaded by their own body. Low and
  // Mid, a painted skin and every world without a map compile what they did
  it('splices the high-definition work only on an orbit map’s fine path, and only when asked', () => {
    const plain = surfaceFrag('lush', FAMILIES.lush.slots);
    const fine = withSkin(plain, { fine: true });
    expect(withSkin(plain, { fine: true, hd: false })).toBe(fine);
    expect(withSkin(plain, { hd: true })).toBe(withSkin(plain)); // (a painted skin: none of it)
    const hd = withSkin(plain, { fine: true, hd: true });
    expect(hd).not.toBe(fine);
    // (the family's own ground, kept before the map takes over, and brought back under it)
    expect(hd).toContain('vec3 famG = s.grad;');
    expect(hd).toContain(`g += famG * (${SKIN_HD.relief.toFixed(2)} * under);`);
    expect(hd).toContain('float under = smoothstep(');
    // (both lookups moved together, by the fine wander too, or the relief would slide off its colour)
    expect(hd).toContain('vec2 gJ = skinJit(P) + skinWander(P);');
    expect(hd.split('gSkinUv + gJ')).toHaveLength(3);
    expect(SKIN_HD.wander).toBeLessThanOrEqual(SKIN_FINE.warp); // (finer than the wide bends, never a second map)
    // (one coast for the wet, the grain and the gloss)
    expect(hd).toContain('float ca = skinCoast(P, c.a);');
    expect(hd.match(/smoothstep\(uSkinK\.w - 0\.06, uSkinK\.w \+ 0\.06, c\.a\)/g)).toBeNull();
    // (the highlight and the clouds' body ride on the light's own lines)
    expect(hd).toContain('+ gGloss * skinGgx(N, L, V, gRough)');
    expect(hd).toContain('* skinCloudBody(s.shade, s.cloud)');
    // (an ice world's land is ice whatever its colour; no other family's)
    expect(surfaceFrag('ice', FAMILIES.ice.slots, { skin: true, fine: true, hd: true })).toContain('ice = max(ice, landK * 0.8);');
    expect(hd).not.toContain('ice = max(ice');
    expect(hd).not.toContain('ICY_LINE');
    for (const family of ['desert', 'ice', 'lush', 'lava', 'moon']) {
      const f = surfaceFrag(family, FAMILIES[family].slots, { skin: true, fine: true, hd: true });
      expect(f, family).toContain('skinGgx');
      expect(surfaceFrag(family, FAMILIES[family].slots, { skin: true, fine: true }), family).not.toContain('skinGgx');
    }
  });

  it('keeps the family’s ground under the map a detail, the highlight where the thing has one', () => {
    expect(SKIN_HD.relief).toBeGreaterThan(0);
    expect(SKIN_HD.relief).toBeLessThanOrEqual(1);
    expect(SKIN_HD.tone).toBeLessThanOrEqual(0.5);
    // (it comes in as a texel grows past a pixel, all of it by a few)
    expect(SKIN_HD.from).toBeGreaterThanOrEqual(0.5);
    expect(SKIN_HD.to).toBeGreaterThan(SKIN_HD.from);
    // (ice is rougher than wet shore, the sea smoothest; dry land takes none)
    expect(SKIN_HD.rough.sea).toBeLessThan(SKIN_HD.rough.wet);
    expect(SKIN_HD.rough.wet).toBeLessThan(SKIN_HD.rough.ice);
    expect(SKIN_HD.cloudShade).toBeLessThan(0.5);
  });

  it('keeps the grain a detail, never a second map', () => {
    // 256 texels round a world is a texel every 2π/256 of a radius: the grain starts about there
    expect(SKIN_FINE.f).toBeGreaterThan(1 / ((2 * Math.PI) / 256) / 2);
    expect(SKIN_FINE.colour).toBeLessThan(0.5);
    expect(SKIN_FINE.jitter).toBeLessThanOrEqual(1);
    // (the wide bends: a few texels at most, or the map would leave the ground it was baked from,
    // and wider than the grain, or they would be noise and not a coast)
    expect(SKIN_FINE.warp * 1.4).toBeLessThanOrEqual(8); // (of 256 round the smallest map: a thirtieth of the way round, at the very most)
    expect(SKIN_FINE.warpAt).toBeLessThan(SKIN_FINE.f / 2);
  });

  // 0.672 is the red, in linear light, that every lava planet's bake writes
  // its lava in (the planet flight's orbit-map test pins it there); 1.7 is
  // the universe's bloom threshold (its look's bloom), which a galaxy test
  // can't import. Over it, the lava glows from orbit as the lava family's own
  // melt does
  it('lifts an orbit map’s lava over the bloom', () => {
    expect(ORBIT_SKIN.glow * 0.672).toBeGreaterThan(1.7);
    expect(ORBIT_SKIN).toEqual({ fade: 0.6, normal: 0.35, seas: 0.5, glow: 3.5 });
  });
});
