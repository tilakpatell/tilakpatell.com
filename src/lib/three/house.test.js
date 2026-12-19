import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LOOK, PHYSICAL, createHouse, envLevel, houseOn, houseShader, shadowFor } from './house';
import { shownShader } from './light/develop';
import { createGroundMap } from './groundmap';

// three's chunks as this version has them (the lines the rewrite looks for)
const CHUNKS = {
  fog_fragment: '#ifdef USE_FOG\n\t#ifdef FOG_EXP2\n\t\tfloat fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );\n\t#else\n\t\tfloat fogFactor = smoothstep( fogNear, fogFar, vFogDepth );\n\t#endif\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif',
};

const SHADER = {
  vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
  fragmentShader: '#include <common>\nvoid main() {\n#include <opaque_fragment>\n#include <tonemapping_fragment>\n#include <fog_fragment>\n}',
};

// a stand-in for three's compile: the material's hook run on its shader
const compiled = (material, kind = 'meshlambert') => {
  const sh = { vertexShader: THREE.ShaderChunk[`${kind}_vert`], fragmentShader: THREE.ShaderChunk[`${kind}_frag`], uniforms: {} };
  material.onBeforeCompile(sh, null);
  return sh;
};

describe('the house look in the shader', () => {
  it('turns shade into the look’s colour after three’s own light, before the output', () => {
    const out = houseShader(SHADER, {}, CHUNKS);
    expect(out.swapped.look).toBe(true);
    const fs = out.fragmentShader;
    expect(fs).toContain('uniform vec3 uLookShadow;');
    // (the look sits just before the output line, after everything that lit the point)
    expect(fs.indexOf('vec3 lkFlat = ')).toBeLessThan(fs.indexOf('#include <opaque_fragment>'));
    expect(fs).toContain('outgoingLight = mix(');
    // (emissive is kept out of the litness and added back as it was)
    expect(fs).toContain('totalEmissiveRadiance');
    // (no division by nothing for a black albedo)
    expect(fs).toContain('max(lookLuma(lkAlbedo * uLookRef), 1e-4)');
    // (metals keep their own light)
    expect(fs).toMatch(/#ifdef STANDARD[\s\S]*metalnessFactor/);
  });

  it('colours the fog as the sky along the view ray', () => {
    const out = houseShader(SHADER, {}, CHUNKS);
    expect(out.swapped.fog).toBe(true);
    const fs = out.fragmentShader;
    expect(fs).not.toContain('#include <fog_fragment>');
    expect(fs).toContain('houseSky(');
    expect(fs).toContain('transpose(mat3(viewMatrix))');
    // (three's own fog factor, linear or exponential, is kept)
    expect(fs).toContain('smoothstep( fogNear, fogFar, vFogDepth )');
  });

  it('fogs by the air’s depth when the look is the air’s, and keeps the sky’s fog under FogExp2', () => {
    const out = houseShader(SHADER, { air: true }, CHUNKS);
    const fs = out.fragmentShader;
    expect(out.swapped.fog).toBe(true);
    expect(fs).toContain('uniform vec4 uLookAirRay;');
    // (what comes through, a colour at a time, and the sky in the place of the rest)
    expect(fs).toContain('exp(-lkDepth * lkD)');
    expect(fs).toContain('gl_FragColor.rgb, lkThrough );');
    expect(fs).toContain('#ifdef FOG_EXP2');
    // (a look that is not the air's has none of it)
    expect(houseShader(SHADER, {}, CHUNKS).fragmentShader).not.toContain('uLookAir');
    const house = createHouse({ air: true });
    house.air({ ray: [1e-5, 2e-5, 3e-5, 1 / 8000], mie: [2e-5, 1 / 1280], fade: 0.7, clear: 30000, eye: 120 });
    expect(house.uniforms.uLookAirRay.value.toArray()).toEqual([1e-5, 2e-5, 3e-5, 1 / 8000]);
    expect(house.uniforms.uLookAirMie.value.toArray()).toEqual([2e-5, 1 / 1280, 0.7, 30000]);
    expect(house.uniforms.uLookAirEye.value).toBe(120);
    expect(createHouse({}).uniforms.uLookAirRay).toBeUndefined();
  });

  it('leaves the fog alone when asked, or when the chunk isn’t what it expects', () => {
    expect(houseShader(SHADER, { fog: false }, CHUNKS).fragmentShader).toContain('#include <fog_fragment>');
    const odd = houseShader(SHADER, {}, { fog_fragment: 'something else' });
    expect(odd.swapped.fog).toBe(false);
    expect(odd.fragmentShader).toContain('#include <fog_fragment>');
    expect(odd.swapped.look).toBe(true);
  });

  it('leaves a shader with no output line alone', () => {
    const plain = { vertexShader: SHADER.vertexShader, fragmentShader: '#include <common>\nvoid main() { gl_FragColor = vec4(1.0); }' };
    const out = houseShader(plain, { fog: false }, CHUNKS);
    expect(out.swapped.look).toBe(false);
    expect(out.fragmentShader).toBe(plain.fragmentShader);
  });

  it('works against the chunks three actually ships', () => {
    for (const kind of ['meshlambert', 'meshphong', 'meshtoon', 'meshphysical']) {
      const out = houseShader({ vertexShader: THREE.ShaderChunk[`${kind}_vert`], fragmentShader: THREE.ShaderChunk[`${kind}_frag`] }, {}, THREE.ShaderChunk);
      // (the surface terms on the standard one alone: lighting engine v2, ./light/surface.js)
      expect(out.swapped, kind).toEqual({ look: true, fog: true, ground: false, surface: kind === 'meshphysical' });
    }
  });
});

describe('lighting engine v2’s surface terms on a standard material (./light/surface.js)', () => {
  const physical = () => houseShader({ vertexShader: THREE.ShaderChunk.meshphysical_vert, fragmentShader: THREE.ShaderChunk.meshphysical_frag }, {}, THREE.ShaderChunk).fragmentShader;
  it('widens the lobe by the normal map’s spread after three’s own roughness, and micro-shadows the direct light through three’s own term', () => {
    const fs = physical();
    expect(fs).toContain('float lkSpecularAA(float roughness, vec3 n)');
    expect(fs.indexOf('material.roughness = lkSpecularAA( material.roughness, normal );')).toBeGreaterThan(fs.indexOf('#include <lights_physical_fragment>'));
    expect(fs).toContain('#define RE_Direct RE_Direct_LkMicro');
    expect(fs.indexOf('#define RE_Direct RE_Direct_LkMicro')).toBeLessThan(fs.indexOf('#include <lights_fragment_begin>'));
    expect(fs).toContain('RE_Direct_Physical( lkLight,');
  });
  it('puts the bounce into the occlusion’s shade and fades the reflection under the horizon, after three’s occlusion', () => {
    const fs = physical();
    const at = fs.indexOf('#include <aomap_fragment>');
    expect(fs.indexOf('lkBounceGain( clamp( ambientOcclusion, 0.0, 1.0 ), material.diffuseContribution )')).toBeGreaterThan(at);
    expect(fs.indexOf('lkHorizon( reflect( - geometryViewDir, normal ), nonPerturbedNormal )')).toBeGreaterThan(at);
    // (a material whose shade lib/three/light/finish.js forms keeps its own bounce: the horizon alone)
    const own = houseShader({ vertexShader: THREE.ShaderChunk.meshphysical_vert, fragmentShader: THREE.ShaderChunk.meshphysical_frag }, { form: false }, THREE.ShaderChunk).fragmentShader;
    expect(own).not.toContain('lkBounceGain( clamp');
    expect(own).toContain('lkHorizon( reflect(');
  });
  it('leaves a Lambert as it was', () => {
    const fs = houseShader({ vertexShader: THREE.ShaderChunk.meshlambert_vert, fragmentShader: THREE.ShaderChunk.meshlambert_frag }, {}, THREE.ShaderChunk).fragmentShader;
    expect(fs).not.toContain('lkSpecularAA');
  });
});

describe('a world’s house', () => {
  it('patches every lit material under a root once, and nothing unlit', () => {
    const house = createHouse();
    const lambert = new THREE.MeshLambertMaterial();
    const standard = new THREE.MeshStandardMaterial();
    const basic = new THREE.MeshBasicMaterial();
    const shader = new THREE.ShaderMaterial();
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BufferGeometry(), lambert), new THREE.Mesh(new THREE.BufferGeometry(), [standard, basic]), new THREE.Mesh(new THREE.BufferGeometry(), shader));
    // (the same material twice, and a second adopt, still patch once)
    root.add(new THREE.Mesh(new THREE.BufferGeometry(), lambert));
    expect(house.adopt(root)).toBe(2);
    expect(house.adopt(root)).toBe(0);
    expect(lambert.userData.house).toBe(house.uniforms);
    expect(standard.userData.house).toBe(house.uniforms);
    expect(basic.userData.house).toBeUndefined();
    expect(shader.userData.house).toBeUndefined();
  });

  it('leaves the fog to a world that colours its own, when asked', () => {
    const house = createHouse({ fog: false });
    const m = new THREE.MeshLambertMaterial();
    house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), m));
    const sh = compiled(m);
    expect(sh.fragmentShader).toContain('#include <fog_fragment>');
    expect(sh.fragmentShader).toContain('uLookShadow');
  });

  it('takes on a copy of a material it already took, made later (the copy isn’t marked as taken)', () => {
    const house = createHouse();
    const m = new THREE.MeshLambertMaterial();
    house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), m));
    const copy = m.clone();
    expect(copy.userData.house).toBeUndefined();
    expect(house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), copy))).toBe(1);
  });

  it('chains a hook the material already had, and shares one set of uniforms', () => {
    const house = createHouse();
    const m = new THREE.MeshStandardMaterial();
    let ran = 0;
    m.onBeforeCompile = (sh) => {
      ran += 1;
      sh.uniforms.uMine = { value: 1 };
    };
    m.customProgramCacheKey = () => 'mine';
    house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), m));
    const sh = compiled(m, 'meshphysical');
    expect(ran).toBe(1);
    expect(sh.uniforms.uMine).toBeDefined();
    expect(sh.uniforms.uLookShadow).toBe(house.uniforms.uLookShadow);
    expect(sh.fragmentShader).toContain('uniform vec3 uLookShadow;');
    expect(m.customProgramCacheKey()).toBe('mine|house');
  });

  it('skips what asks to be left as it is', () => {
    const house = createHouse();
    const m = new THREE.MeshLambertMaterial();
    m.userData.noHouse = true;
    expect(house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), m))).toBe(0);
  });

  it('leaves the fog alone in a world whose fog is already the sky’s', () => {
    const house = createHouse({ fog: false });
    const m = house.material();
    const sh = compiled(m);
    expect(sh.fragmentShader).toContain('uLookShadow');
    expect(sh.fragmentShader).toContain('#include <fog_fragment>');
    expect(m.customProgramCacheKey()).toMatch(/\|house:nofog$/);
  });

  it('makes new materials already in the look', () => {
    const house = createHouse();
    const m = house.material({ color: 0x55aa33 });
    expect(m.isMeshLambertMaterial).toBe(true);
    expect(m.color.getHex()).toBe(0x55aa33);
    expect(compiled(m).fragmentShader).toContain('uLookShadow');
  });

  it('takes its full light from the world’s sun and sky', () => {
    const house = createHouse();
    const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, Math.PI);
    house.light({ sun, hemi });
    // (three's Lambert divides by pi: a white sun and sky of pi each give 1 and 1)
    expect(house.uniforms.uLookRef.value.r).toBeCloseTo(2, 5);
    house.light({ sun: null, hemi: null });
    expect(house.uniforms.uLookRef.value.r).toBeGreaterThan(0);
  });

  it('makes a standard one on asking, for a surface that takes a highlight; without asking, the same Lambert', () => {
    const house = createHouse();
    const plain = house.material({ color: 0x55aa33, standard: null });
    expect(plain.isMeshLambertMaterial).toBe(true);
    expect(plain.standard).toBeUndefined();
    const std = house.material({ color: 0x55aa33, standard: true });
    expect(std.isMeshStandardMaterial).toBe(true);
    expect(std.color.getHex()).toBe(0x55aa33);
    expect(std.roughness).toBe(0.6);
    expect(std.metalness).toBe(0);
    expect(std.userData.house).toBe(house.uniforms);
    expect(compiled(std, 'meshphysical').fragmentShader).toContain('uLookTint');
    const wet = house.material({ standard: { roughness: 0.2, metalness: 0.1 } });
    expect([wet.roughness, wet.metalness]).toEqual([0.2, 0.1]);
  });

  it('knows the sky’s own light, and tints what light a shaded point still takes by the shadow against it', () => {
    const house = createHouse({ shadow: 0x808080 });
    const shadow = house.uniforms.uLookShadow.value;
    // (no sky light given yet: nothing to measure shade's light against, so the flat shade)
    expect(house.uniforms.uLookForm.value.x).toBe(0);
    const sun = new THREE.DirectionalLight(0xffffff, Math.PI);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, Math.PI / 2);
    house.light({ sun, hemi });
    // (the sky alone gives an open face half of one; the tint is the shadow over that)
    expect(house.uniforms.uLookTint.value.r).toBeCloseTo(shadow.r / 0.5, 5);
    expect(house.uniforms.uLookForm.value.x).toBe(LOOK.form);
    expect(house.uniforms.uLookForm.value.y).toBe(LOOK.formFloor);
    expect(house.uniforms.uLookForm.value.z).toBe(LOOK.formCap);
    // (so the light an open face takes in shade, tinted, is the flat shade again)
    expect(0.5 * house.uniforms.uLookTint.value.g).toBeCloseTo(shadow.g, 5);
    // (a new shadow colour retints)
    house.set({ shadow: 0xffffff });
    expect(house.uniforms.uLookTint.value.b).toBeCloseTo(2, 5);
    // (a world asks for the flat shade)
    house.set({ form: 0 });
    expect(house.uniforms.uLookForm.value.x).toBe(0);
    house.set({ form: 0.5 });
    house.light({ sun, hemi: null });
    expect(house.uniforms.uLookForm.value.x).toBe(0);
    house.light({ sun, hemi });
    expect(house.uniforms.uLookForm.value.x).toBe(0.5);
  });

  it('gives shade its form in the shader: the flat shade and the tinted light, mixed by the form, capped', () => {
    const fs = houseShader(SHADER, {}, CHUNKS).fragmentShader;
    expect(fs).toContain('uniform vec3 uLookTint;');
    expect(fs).toContain('uniform vec3 uLookForm;');
    expect(fs).toContain('vec3 lkFlat = lkAlbedo * uLookShadow;');
    // (held between a floor and a cap, as shares of the flat: never black, never blown out)
    expect(fs).toContain('clamp(lkLight * uLookTint, lkFlat * uLookForm.y, lkFlat * uLookForm.z)');
    // (mix(light, mix(flat, formed, form), shade), written as the flat's blend and the formed's, mixed by the form)
    expect(fs).toContain('outgoingLight = mix(mix(lkLight, lkAlbedo * uLookShadow, lkShade), mix(lkLight, clamp(');
    expect(fs).toContain('lkShade), uLookForm.x) + totalEmissiveRadiance;');
    // (the flat shade alone, on asking: the line as it was)
    const flat = houseShader(SHADER, { form: false }, CHUNKS).fragmentShader;
    expect(flat).toContain('outgoingLight = mix(lkLight, lkAlbedo * uLookShadow, lkShade) + totalEmissiveRadiance;');
    expect(flat).not.toContain('uLookTint, ');
  });

  it('leaves a floor on baked floor light (lib/three/grounding) its own shade, the flat one, and keys it apart', () => {
    const house = createHouse();
    const floor = new THREE.MeshLambertMaterial();
    floor.userData.floorShadow = { uShadeMix: { value: 0.5 } };
    const wall = new THREE.MeshLambertMaterial();
    house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), [floor, wall]));
    expect(compiled(floor).fragmentShader).toContain('outgoingLight = mix(lkLight, lkAlbedo * uLookShadow, lkShade) + totalEmissiveRadiance;');
    expect(compiled(wall).fragmentShader).toContain('uLookTint, ');
    expect(floor.customProgramCacheKey()).toContain(':flat');
    expect(wall.customProgramCacheKey()).not.toContain(':flat');
  });

  it('leaves a material lib/three/light/finish.js taught its own form in shade', () => {
    const house = createHouse();
    const m = new THREE.MeshStandardMaterial();
    house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), m));
    Object.defineProperty(m.userData, 'spaceLight', { value: {}, enumerable: false });
    expect(compiled(m, 'meshphysical').fragmentShader).toContain('outgoingLight = mix(lkLight, lkAlbedo * uLookShadow, lkShade) + totalEmissiveRadiance;');
  });

  it('takes a look, whole or in part', () => {
    const house = createHouse({ edge: [0.2, 0.7] });
    expect(house.uniforms.uLookEdge.value.toArray()).toEqual([0.2, 0.7]);
    expect(house.uniforms.uLookMix.value).toBe(LOOK.mix);
    house.set({ shadow: 0xff0000, mix: 0.5 });
    expect(house.uniforms.uLookShadow.value.getHex()).toBe(0xff0000);
    expect(house.uniforms.uLookMix.value).toBe(0.5);
    expect(house.uniforms.uLookEdge.value.toArray()).toEqual([0.2, 0.7]);
    // (a colour given as a THREE.Color is copied, not kept)
    const c = new THREE.Color(0x00ff00);
    house.set({ fogLow: c });
    expect(house.uniforms.uLookFogLow.value).not.toBe(c);
    expect(house.uniforms.uLookFogLow.value.getHex()).toBe(0x00ff00);
  });

  it('sets the sky its fog is coloured by', () => {
    const house = createHouse();
    house.sky({ low: new THREE.Color(0x112233), high: new THREE.Color(0x445566), sunDir: new THREE.Vector3(0, 2, 0), halo: new THREE.Color(0.5, 0.4, 0.3) });
    expect(house.uniforms.uLookFogLow.value.getHex()).toBe(0x112233);
    expect(house.uniforms.uLookFogHigh.value.getHex()).toBe(0x445566);
    expect(house.uniforms.uLookSunDir.value.toArray()).toEqual([0, 1, 0]);
    expect(house.uniforms.uLookHalo.value.r).toBeCloseTo(0.5, 5);
  });

  it('uses one tone mapper, exposed to put mid-grey where ACES had it', () => {
    const house = createHouse();
    expect(house.toneMapping).toBe(THREE.NeutralToneMapping);
    expect(house.exposure).toBe(LOOK.exposure);
    expect(createHouse({ exposure: 1.1 }).exposure).toBe(1.1);
  });
});

describe('the light the ground bounces up', () => {
  const GROUNDED = {
    vertexShader: '#include <common>\nvoid main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n#include <project_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <opaque_fragment>\n}',
  };

  it('tints the albedo of low, downward faces toward the ground’s colour under them, before the light', () => {
    const out = houseShader(GROUNDED, { fog: false, ground: true }, CHUNKS);
    expect(out.swapped.ground).toBe(true);
    expect(out.vertexShader).toContain('varying vec3 vLookPos;');
    expect(out.vertexShader).toContain('vLookN = mat3(modelMatrix) * ln;');
    expect(out.vertexShader).toMatch(/USE_INSTANCING[\s\S]*instanceMatrix \* lp/);
    const fs = out.fragmentShader;
    expect(fs).toContain('uniform sampler2D uGroundMap;');
    expect(fs).toContain('groundHeight(vLookPos.xz)');
    expect(fs.indexOf('groundColour(vLookPos.xz)')).toBeGreaterThan(fs.indexOf('#include <color_fragment>'));
    expect(fs.indexOf('groundColour(vLookPos.xz)')).toBeLessThan(fs.indexOf('vec3 lkFlat = '));
  });

  it('declares the ground once when the floor is already painted by the map', () => {
    const painted = { ...GROUNDED, fragmentShader: GROUNDED.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGroundMap;\nvec3 groundColour(vec2 xz) { return vec3(1.0); }') };
    const fs = houseShader(painted, { fog: false, ground: true }, CHUNKS).fragmentShader;
    expect(fs.split('uniform sampler2D uGroundMap;').length).toBe(2);
  });

  it('bounces nothing without a ground', () => {
    const out = houseShader(GROUNDED, { fog: false }, CHUNKS);
    expect(out.swapped.ground).toBe(false);
    expect(out.fragmentShader).not.toContain('groundColour');
    expect(out.vertexShader).not.toContain('vLookPos');
  });

  it('works against the chunks three actually ships', () => {
    for (const kind of ['meshlambert', 'meshphysical']) {
      const out = houseShader({ vertexShader: THREE.ShaderChunk[`${kind}_vert`], fragmentShader: THREE.ShaderChunk[`${kind}_frag`] }, { ground: true }, THREE.ShaderChunk);
      expect(out.swapped, kind).toEqual({ look: true, fog: true, ground: true, surface: kind === 'meshphysical' });
    }
  });

  it('takes a world’s ground map, and its materials compile with it from then on', () => {
    const house = createHouse();
    const m = new THREE.MeshLambertMaterial();
    house.adopt(new THREE.Mesh(new THREE.BufferGeometry(), m));
    expect(m.customProgramCacheKey()).toMatch(/\|house$/);
    const map = createGroundMap({ size: 2, area: { x0: 0, z0: 0, w: 10, d: 10 }, paint: () => 1 });
    const version = m.version;
    house.ground(map, { height: 2, strength: 0.4 });
    // (already patched: told to compile again, now with the ground)
    expect(m.version).toBeGreaterThan(version);
    expect(m.customProgramCacheKey()).toMatch(/\|house:ground$/);
    expect(house.uniforms.uGroundMap.value).toBe(map.texture);
    expect(house.uniforms.uLookBounce.value.toArray()).toEqual([2, 0.4, 0.6]);
    const sh = compiled(m);
    expect(sh.fragmentShader).toContain('groundColour(vLookPos.xz)');
    expect(sh.uniforms.uGroundRect).toBe(map.uniforms.uGroundRect);
    map.dispose();
  });
});

describe('a world put on the house look in one call', () => {
  const world = () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    const hemi = new THREE.HemisphereLight(0x88aaff, 0x443322, 1);
    const m = new THREE.MeshStandardMaterial();
    scene.add(sun, hemi, new THREE.Mesh(new THREE.BoxGeometry(), m));
    return { scene, sun, hemi, m, renderer: { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.2 } };
  };

  it('sets the tone mapper, lifts the exposure, and adopts what is there', () => {
    const w = world();
    const house = houseOn(w);
    expect(w.renderer.toneMapping).toBe(THREE.NeutralToneMapping);
    expect(w.renderer.toneMappingExposure).toBeCloseTo(1.2 * LOOK.exposure, 6);
    expect(w.m.userData.house).toBe(house.uniforms);
  });

  it('keeps a world’s exposure where it was tuned under Neutral already', () => {
    const w = world();
    houseOn({ ...w, keepExposure: true });
    expect(w.renderer.toneMappingExposure).toBe(1.2);
  });

  it('follows the world’s light: full light, and a shadow from the sky light', () => {
    const w = world();
    const house = houseOn(w);
    w.hemi.color.set(0x112244);
    w.hemi.intensity = 0.5;
    house.follow();
    expect(house.uniforms.uLookShadow.value.getHex()).toBe(shadowFor({ hemiSky: 0x112244, hemi: 0.5 }));
    // (a white sun of 2 and the sky light's red at 0.5, over pi)
    expect(house.uniforms.uLookRef.value.r).toBeCloseTo((2 + new THREE.Color(0x112244).r * 0.5) / Math.PI, 5);
    // (anything new in the scene adopted when asked)
    const late = new THREE.MeshLambertMaterial();
    w.scene.add(new THREE.Mesh(new THREE.BoxGeometry(), late));
    house.follow({ adopt: true });
    expect(late.userData.house).toBe(house.uniforms);
  });
});

describe('a world with its own tone map and an ambient light (the universe map)', () => {
  it('leaves the tone mapping alone, and takes its shade from the ambient light', () => {
    const scene = new THREE.Scene();
    const key = new THREE.DirectionalLight(0xffffff, 2);
    const ambient = new THREE.AmbientLight(0xb8c4ff, 0.4);
    scene.add(key, ambient, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    const renderer = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1 };
    const house = houseOn({ renderer, scene, sun: key, ambient, toneMap: false, look: { fog: false } });
    expect(renderer.toneMapping).toBe(THREE.NoToneMapping);
    expect(renderer.toneMappingExposure).toBe(1);
    expect(house.uniforms.uLookShadow.value.getHex()).toBe(shadowFor({ hemiSky: 0xb8c4ff, hemi: 0.4 }));
    // (full light: the key and the ambient, over pi)
    expect(house.uniforms.uLookRef.value.g).toBeCloseTo((2 + new THREE.Color(0xb8c4ff).g * 0.4) / Math.PI, 5);
  });
});

describe('a world lit by an HDR environment', () => {
  // a 4 x 2 equirect: a blue sky over a dark ground, floats
  const equirect = () => {
    const data = new Float32Array(4 * 2 * 4);
    for (let i = 0; i < 4; i++) data.set([0.4, 0.6, 1.2, 1], i * 4); // the top row (the sky)
    for (let i = 4; i < 8; i++) data.set([0.1, 0.08, 0.05, 1], i * 4); // the bottom (the ground)
    const t = new THREE.DataTexture(data, 4, 2, THREE.RGBAFormat, THREE.FloatType);
    return t;
  };

  it('measures the light an environment gives, its mean radiance, the sky weighted by its area', () => {
    const level = envLevel(equirect());
    expect(level.r).toBeCloseTo(0.25, 2);
    expect(level.b).toBeCloseTo(0.625, 2);
  });

  it('counts it in the full light, and takes the shade’s hue from it', () => {
    const scene = new THREE.Scene();
    scene.environment = equirect();
    scene.environmentIntensity = 2;
    const sun = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(sun, new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    const renderer = { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1 };
    const house = houseOn({ renderer, scene, sun, env: { texture: scene.environment, intensity: () => scene.environmentIntensity } });
    // (the environment's mean, at its intensity, is the full light where the sun is out)
    expect(house.uniforms.uLookRef.value.b).toBeCloseTo(0.625 * 2, 2);
    const shade = house.uniforms.uLookShadow.value;
    expect(shade.b).toBeGreaterThan(shade.r);
  });
});

describe('an environment that changes (a game\u2019s sky swapped for another)', () => {
  it('is measured again when its picture changes', () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(sun);
    const pic = (v) => new THREE.DataTexture(new Float32Array([v, v, v, 1, v, v, v, 1]), 2, 1, THREE.RGBAFormat, THREE.FloatType);
    const env = { texture: pic(0.5), intensity: 1 };
    const house = houseOn({ renderer: { toneMappingExposure: 1 }, scene, sun, env });
    expect(house.uniforms.uLookRef.value.r).toBeCloseTo(0.5, 3);
    env.texture = pic(2);
    house.follow();
    expect(house.uniforms.uLookRef.value.r).toBeCloseTo(2, 3);
  });

  it('keeps a world’s own shade, pinned, until it hands it back to the sky', () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 0);
    scene.add(sun);
    const pic = (v) => new THREE.DataTexture(new Float32Array([v, v, v, 1, v, v, v, 1]), 2, 1, THREE.RGBAFormat, THREE.FloatType);
    const env = { texture: pic(0.5), intensity: 1 };
    const house = houseOn({ renderer: { toneMappingExposure: 1 }, scene, sun, env });
    const fromSky = house.uniforms.uLookShadow.value.clone();
    house.shade(0x202040);
    env.intensity = 2;
    house.follow();
    const own = new THREE.Color(0x202040);
    expect(house.uniforms.uLookShadow.value.equals(own)).toBe(true);
    house.shade(null);
    env.intensity = 1;
    house.follow();
    expect(house.uniforms.uLookShadow.value.equals(fromSky)).toBe(true);
  });

  it('starts pinned when its look gives a shadow', () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 0);
    const pic = new THREE.DataTexture(new Float32Array([1, 1, 1, 1, 1, 1, 1, 1]), 2, 1, THREE.RGBAFormat, THREE.FloatType);
    const house = houseOn({ renderer: { toneMappingExposure: 1 }, scene, sun, env: { texture: pic, intensity: 1 }, look: { shadow: 0x334455 } });
    expect(house.uniforms.uLookShadow.value.equals(new THREE.Color(0x334455))).toBe(true);
  });

  it('reads the level lib/hdri measured off a PMREM’s source, which has no pixels of its own', () => {
    const pmrem = new THREE.Texture();
    expect(envLevel(pmrem)).toBe(null);
    pmrem.userData.level = new THREE.Color(0.3, 0.3, 0.4);
    expect(envLevel(pmrem).b).toBeCloseTo(0.4, 5);
  });
});

describe('the physical look', () => {
  it('leaves three’s own light, under the filmic tone mapper at the world’s exposure', () => {
    const house = createHouse({ ...PHYSICAL });
    expect(house.physical).toBe(true);
    expect(house.uniforms.uLookMix.value).toBe(0);
    expect(house.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(house.exposure).toBe(1);
  });

  it('makes a standard material unless told otherwise', () => {
    const house = createHouse({ ...PHYSICAL });
    expect(house.material().isMeshStandardMaterial).toBe(true);
    expect(house.material({ standard: null }).isMeshLambertMaterial).toBe(true);
    expect(createHouse().material().isMeshLambertMaterial).toBe(true);
  });

  it('keeps a world’s exposure as it set it', () => {
    const renderer = { toneMapping: THREE.NoToneMapping, toneMappingExposure: 1.2 };
    houseOn({ renderer, scene: new THREE.Scene(), look: { ...PHYSICAL } });
    expect(renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(renderer.toneMappingExposure).toBeCloseTo(1.2, 6);
  });
});

describe('a physical world drawn into a frame of scene light', () => {
  it('turns the fog’s sky, given in the screen’s numbers, into the light that maps to it: the air before the tone map', () => {
    const plain = houseShader(SHADER, { air: true }, CHUNKS).fragmentShader;
    const lit = houseShader(SHADER, { air: true, hdr: true }, CHUNKS).fragmentShader;
    expect(plain).not.toContain('shownLight');
    expect(plain).not.toContain('uLookExposure');
    expect(lit).toContain('uniform float uLookExposure;');
    expect(lit).toContain('vec3 shownLight(vec3 c, float exposure)');
    // (both fogs: three's own factor under FogExp2, the air's depth otherwise)
    expect(lit.split('shownLight(houseSky(lkDir), uLookExposure)').length).toBe(3);
    expect(lit).not.toContain(', houseSky(lkDir), uLookFogMix)');
  });

  it('is asked for by the look, under the physical one only, and names its programs apart', () => {
    const house = createHouse({ ...PHYSICAL, hdr: true, air: true });
    expect(house.uniforms.uLookExposure.value).toBe(1);
    const m = new THREE.MeshStandardMaterial();
    house.adopt(new THREE.Mesh(undefined, m));
    expect(m.customProgramCacheKey()).toContain(':hdr');
    expect(compiled(m, 'meshphysical').fragmentShader).toContain('shownLight(houseSky(lkDir), uLookExposure)');
    // (the illustrated look maps its own tone on the material: nothing to turn back)
    expect(createHouse({ hdr: true }).uniforms.uLookExposure).toBeUndefined();
    expect(createHouse({ ...PHYSICAL }).uniforms.uLookExposure).toBeUndefined();
  });

  it('turns an unlit material kept from the tone map into the light that maps to its colour, and leaves the rest', () => {
    const house = createHouse({ ...PHYSICAL, hdr: true });
    const glow = new THREE.MeshBasicMaterial({ toneMapped: false });
    const mapped = new THREE.MeshBasicMaterial();
    const own = new THREE.ShaderMaterial({ toneMapped: false });
    for (const m of [glow, mapped, own]) house.adopt(new THREE.Mesh(undefined, m));
    const sh = compiled(glow, 'meshbasic');
    expect(sh.fragmentShader).toContain('gl_FragColor.rgb = displayLight(gl_FragColor.rgb, uLookExposure);');
    expect(sh.fragmentShader).not.toContain('#include <tonemapping_fragment>');
    expect(sh.uniforms.uLookExposure).toBe(house.uniforms.uLookExposure);
    expect(glow.customProgramCacheKey()).toContain('house:shown');
    expect(mapped.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
    expect(own.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
    // (drawn straight to the canvas: left as it was)
    const direct = new THREE.MeshBasicMaterial({ toneMapped: false });
    createHouse({ ...PHYSICAL }).adopt(new THREE.Mesh(undefined, direct));
    expect(direct.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
    expect(shownShader({ fragmentShader: 'void main() {}' }).swapped).toBe(false);
  });
});
