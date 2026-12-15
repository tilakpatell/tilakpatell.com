import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FILM, film, filmInverse } from './filmTone';
import { EXPOSURE, SUN, airSigma, keyLevel, shadowPlan } from './pictureRules';
import { guard, guardOf } from './frameGuard';
import { PICTURE_AIR_GLSL, PICTURE_LIGHT_GLSL, filmChunk, filmOn, joinPicture, pictureShader } from './picture';

const fakeRenderer = () => ({ toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.4, shadowMap: { enabled: false, type: THREE.BasicShadowMap } });
// a stand-in for three's compile: the material's hook run on its shader
const compiled = (material, kind) => {
  const sh = { vertexShader: THREE.ShaderChunk[`${kind}_vert`], fragmentShader: THREE.ShaderChunk[`${kind}_frag`], uniforms: {} };
  material.onBeforeCompile(sh, null);
  return sh;
};

describe('the film on the renderer', () => {
  it('is written into three’s own chunk as its custom mapper, at the renderer’s exposure, once', () => {
    const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
    const out = filmChunk(chunk);
    expect(out).toContain('vec3 pictureFilm(vec3 x)');
    expect(out).toContain('vec3 CustomToneMapping( vec3 color ) { return pictureFilm( color * toneMappingExposure ); }');
    for (const k of Object.values(FILM)) expect(out).toContain(String(k));
    expect(out.indexOf('uniform float toneMappingExposure;')).toBeLessThan(out.indexOf('pictureFilm('));
    expect(filmChunk(out)).toBe(out);
  });
  it('says so where three’s chunk is not as expected, and falls back to three’s filmic', () => {
    expect(filmChunk('vec3 Somebody( vec3 c ) { return c; }')).toBe(null);
    const renderer = fakeRenderer();
    expect(filmOn(renderer, { tonemapping_pars_fragment: 'other' })).toBe(false);
    expect(renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(renderer.toneMappingExposure).toBe(EXPOSURE);
  });
  it('sets the one exposure, whatever the world had', () => {
    const chunks = { tonemapping_pars_fragment: THREE.ShaderChunk.tonemapping_pars_fragment };
    const renderer = fakeRenderer();
    expect(filmOn(renderer, chunks)).toBe(true);
    expect(renderer.toneMapping).toBe(THREE.CustomToneMapping);
    expect(renderer.toneMappingExposure).toBe(EXPOSURE);
    expect(chunks.tonemapping_pars_fragment).toContain('pictureFilm');
  });
});

describe('a sky’s picture as light, in the shader', () => {
  it('is the film’s inverse over the one exposure, by the film’s own numbers', () => {
    // (the GLSL's arithmetic, run here)
    const light = (c) => {
      const y = Math.min(1, Math.max(0, c));
      const p = FILM.a - y * FILM.c;
      const q = FILM.b - y * FILM.d;
      return (-q + Math.sqrt(q * q + 4 * p * y * FILM.e)) / (2 * p) / Number(EXPOSURE.toFixed(6));
    };
    for (const c of [0.05, 0.18, 0.6, 1]) {
      expect(light(c)).toBeCloseTo(filmInverse(c) / EXPOSURE, 5);
      expect(film(light(c) * EXPOSURE)).toBeCloseTo(c, 5);
    }
    for (const k of [FILM.a, FILM.b, FILM.c, FILM.d, FILM.e, EXPOSURE.toFixed(6)]) expect(PICTURE_LIGHT_GLSL).toContain(String(k));
  });
});

describe('the air on a lit shader', () => {
  it('goes on every lit kind after three’s light and before its tone map', () => {
    for (const kind of ['meshlambert', 'meshphong', 'meshtoon', 'meshphysical']) {
      const out = pictureShader({ fragmentShader: THREE.ShaderChunk[`${kind}_frag`] });
      expect(out.swapped).toBe(true);
      const fs = out.fragmentShader;
      expect(fs).toContain('uniform float uPictureAir;');
      expect(fs.indexOf('#include <opaque_fragment>')).toBeLessThan(fs.indexOf('pcKept'));
      expect(fs.indexOf('pcKept')).toBeLessThan(fs.indexOf('#include <tonemapping_fragment>'));
    }
  });
  it('keeps e^(−σd) and puts the horizon’s light in the rest', () => {
    const fs = pictureShader({ fragmentShader: THREE.ShaderChunk.meshphysical_frag }).fragmentShader;
    expect(fs).toContain('float pcKept = exp(-uPictureAir * length(vViewPosition));');
    expect(fs).toContain('gl_FragColor.rgb = gl_FragColor.rgb * pcKept + pictureAir(pcDir) * (1.0 - pcKept);');
    expect(PICTURE_AIR_GLSL).toContain('mix(uPictureHorizon, uPictureSunSide, toward)');
  });
  it('leaves a shader it does not know as it was', () => {
    const src = 'void main() { gl_FragColor = vec4(1.0); }';
    expect(pictureShader({ fragmentShader: src })).toEqual({ fragmentShader: src, swapped: false });
  });
});

describe('joining the picture', () => {
  const world = () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xfff1dc, 9);
    const shared = new THREE.MeshStandardMaterial();
    const lit = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()));
    const sign = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    scene.add(sun, sun.target, lit, sign);
    return { scene, sun, lit, sign, shared };
  };

  it('takes the renderer to the film at the one exposure, and gives it back', () => {
    const renderer = fakeRenderer();
    const { scene, sun } = world();
    const picture = joinPicture({ renderer, scene, sun, shadows: false });
    expect(renderer.toneMappingExposure).toBe(EXPOSURE);
    expect(picture.exposure).toBe(EXPOSURE);
    expect(picture.film).toBe(true);
    picture.dispose();
    expect(renderer.toneMapping).toBe(THREE.NeutralToneMapping);
    expect(renderer.toneMappingExposure).toBe(1.4);
    expect(sun.intensity).toBe(9);
  });

  it('sets the key’s level from where the sun is and its cover, never from the world’s number', () => {
    const renderer = fakeRenderer();
    const { scene, sun } = world();
    const picture = joinPicture({ renderer, scene, sun, shadows: false, sunDir: new THREE.Vector3(0, 1, 0) });
    expect(sun.intensity).toBeCloseTo(SUN, 2);
    picture.set({ sunDir: new THREE.Vector3(1, 0.3, 0), cover: 0.5 });
    expect(sun.intensity).toBeCloseTo(keyLevel({ sinEl: 0.3 / Math.hypot(1, 0.3), cover: 0.5 }), 6);
    picture.set({ sunDir: new THREE.Vector3(1, -0.2, 0) });
    expect(sun.intensity).toBe(0);
    sun.intensity = 5;
    picture.follow(null);
    expect(sun.intensity).toBe(0);
  });

  it('puts the air on every lit material once, shared ones once, and leaves the unlit', () => {
    const renderer = fakeRenderer();
    const { scene, sun, shared, sign } = world();
    const picture = joinPicture({ renderer, scene, sun, shadows: false, visibility: 8000 });
    expect(picture.info().materials).toBe(2);
    expect(picture.adopt(scene)).toBe(0);
    expect(sign.material.userData.picture).toBeUndefined();
    const sh = compiled(shared, 'meshphysical');
    expect(sh.fragmentShader).toContain('pictureAir(pcDir)');
    expect(sh.uniforms.uPictureAir).toBe(picture.uniforms.uPictureAir);
    expect(picture.uniforms.uPictureAir.value).toBeCloseTo(airSigma(8000), 12);
    picture.set({ visibility: Infinity });
    expect(picture.uniforms.uPictureAir.value).toBe(0);
    expect(shared.customProgramCacheKey()).toContain('|picture');
    // (a copy is not in the picture until it is adopted)
    expect(shared.clone().userData.picture).toBeUndefined();
  });

  it('keeps a hook that was on a material before it', () => {
    const renderer = fakeRenderer();
    const { scene, sun, shared } = world();
    let ran = 0;
    shared.onBeforeCompile = () => (ran += 1);
    joinPicture({ renderer, scene, sun, shadows: false });
    compiled(shared, 'meshphysical');
    expect(ran).toBe(1);
  });

  it('makes a standard material, in the air', () => {
    const renderer = fakeRenderer();
    const { scene, sun } = world();
    const picture = joinPicture({ renderer, scene, sun, shadows: false });
    const m = picture.material({ color: 0x336699 });
    expect(m.isMeshStandardMaterial).toBe(true);
    expect(m.roughness).toBe(0.6);
    expect(m.userData.picture).toBe(picture.uniforms);
    expect(picture.material({ roughness: 0.2, metalness: 1 }).metalness).toBe(1);
  });

  it('casts the key’s shadow over a square round what is followed, on whole texels', () => {
    const renderer = fakeRenderer();
    const { scene, sun, lit, sign } = world();
    const dir = new THREE.Vector3(0.6, 0.64, 0.48).normalize();
    const picture = joinPicture({ renderer, scene, sun, tier: 'high', sunDir: dir });
    const plan = shadowPlan('high');
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(sun.castShadow).toBe(true);
    expect(sun.shadow.mapSize.x).toBe(plan.size);
    expect(sun.shadow.camera.right).toBe(plan.span);
    picture.cast(lit);
    picture.cast(sign);
    expect(lit.children.every((o) => o.castShadow && o.receiveShadow)).toBe(true);
    expect(sign.castShadow).toBe(false);
    const at = (focus) => {
      picture.follow(focus);
      return sun.target.position.clone();
    };
    const a = at(new THREE.Vector3(10, 0, 5));
    // (the light looks down its ray at the square's middle)
    expect(sun.position.clone().sub(sun.target.position).normalize().distanceTo(dir)).toBeLessThan(1e-6);
    // (a move of less than half a texel across the light's frame moves the square not at all)
    const right = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), 0);
    const here = new THREE.Vector3(10, 0, 5);
    const nudge = (Math.round(here.dot(right) / plan.texel) * plan.texel - here.dot(right)) * 0.5;
    const b = at(here.clone().addScaledVector(right, nudge));
    expect(b.distanceTo(a)).toBeLessThan(1e-6);
    const c = at(here.clone().addScaledVector(right, plan.texel * 3));
    expect(c.clone().sub(a).dot(right)).toBeCloseTo(plan.texel * 3, 6);
    picture.dispose();
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(sun.castShadow).toBe(false);
  });

  it('with no shadow asked for, still stands the key where the sun is', () => {
    const renderer = fakeRenderer();
    const { scene, sun } = world();
    const picture = joinPicture({ renderer, scene, sun, shadows: false, sunDir: new THREE.Vector3(0, 0.6, 0.8) });
    picture.follow(null);
    expect(sun.position.clone().normalize().y).toBeCloseTo(0.6);
    expect(renderer.shadowMap.enabled).toBe(false);
    expect(picture.info().sky).toBe(false);
  });

  it('in space keeps the full key from any side, hazes nothing and reaches only as far as its square', () => {
    const renderer = fakeRenderer();
    const { scene, sun } = world();
    const picture = joinPicture({ renderer, scene, sun, space: true, tier: 'high', visibility: 500, sunDir: new THREE.Vector3(0.2, -0.9, 0.3) });
    expect(sun.intensity).toBe(SUN);
    expect(picture.uniforms.uPictureAir.value).toBe(0);
    picture.set({ visibility: 100, cover: 0.5 });
    expect(picture.uniforms.uPictureAir.value).toBe(0);
    expect(sun.intensity).toBeCloseTo(SUN / 2, 12);
    picture.follow(new THREE.Vector3(0, 0, 0));
    expect(sun.shadow.camera.far).toBe(600 + shadowPlan('high').span * 2 + 200);
    expect(sun.position.clone().sub(sun.target.position).normalize().y).toBeCloseTo(-0.9 / Math.hypot(0.2, 0.9, 0.3), 6);
  });

  it('leaves the tone map to a scene whose own post maps through the film, and tells it the exposure', () => {
    const renderer = fakeRenderer();
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1;
    const { scene, sun } = world();
    const picture = joinPicture({ renderer, scene, sun, shadows: false, space: true, toneMap: false });
    expect(renderer.toneMapping).toBe(THREE.NoToneMapping);
    expect(renderer.toneMappingExposure).toBe(1);
    expect(picture.film).toBe(false);
    expect(picture.exposure).toBe(EXPOSURE);
    renderer.toneMappingExposure = 0.5;
    picture.dispose();
    expect(renderer.toneMappingExposure).toBe(0.5);
  });

  it('in space marks a material as the picture’s and leaves its shader alone: there is no air to put on it', () => {
    const renderer = fakeRenderer();
    const { scene, sun, shared } = world();
    const before = shared.onBeforeCompile;
    const picture = joinPicture({ renderer, scene, sun, shadows: false, space: true });
    expect(shared.userData.picture).toBe(picture.uniforms);
    expect(shared.onBeforeCompile).toBe(before);
    expect(picture.info().materials).toBe(2);
    expect(picture.adopt(scene)).toBe(0);
  });

  it('adopts what comes late through itself, so a scene that wraps adopt sees it', () => {
    const renderer = fakeRenderer();
    const { scene, sun } = world();
    let late = null;
    guard(renderer, { frame: () => {} });
    const held = guardOf(renderer);
    const real = held.adopt;
    held.adopt = (scn, fn) => {
      late = fn;
      return real.call(held, scn, fn);
    };
    const picture = joinPicture({ renderer, scene, sun, shadows: false, space: true });
    const seen = [];
    const own = picture.adopt;
    picture.adopt = (root) => {
      seen.push(root);
      return own(root);
    };
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    late(mesh);
    expect(seen).toEqual([mesh]);
    expect(mesh.material.userData.picture).toBe(picture.uniforms);
  });
});

describe('a ramped material on the picture', () => {
  const world = () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    scene.add(sun);
    return { scene, sun };
  };
  it('is a standard one, its direct diffuse stepped by its ramp, its specular three’s, still in the air', () => {
    const { scene, sun } = world();
    const picture = joinPicture({ renderer: fakeRenderer(), scene, sun, shadows: false });
    const m = picture.material({ ramp: [0.1, 0.5, 1], color: 0xff8844 });
    expect(m.isMeshStandardMaterial).toBe(true);
    expect(Array.from(m.userData.pictureRamp).map((v) => +v.toFixed(3))).toEqual([0.1, 0.5, 1]);
    const sh = compiled(m, 'meshphysical');
    expect(sh.fragmentShader).toContain('float pictureRamp( float nl )');
    expect(sh.fragmentShader).toContain('pictureRamp( dot( geometryNormal, directLight.direction ) ) * directLight.color');
    expect(sh.fragmentShader).toContain('reflectedLight.directSpecular += irradiance * specularBRDF');
    expect(sh.fragmentShader).toContain('pictureAir(');
    expect(m.customProgramCacheKey()).toMatch(/\|ramp:0\.1\d*,0\.5,1.*\|picture/);
    expect(picture.material({ ramp: [0.2, 1] }).customProgramCacheKey()).not.toBe(m.customProgramCacheKey());
    picture.dispose();
  });
  it('is as it was with no ramp', () => {
    const { scene, sun } = world();
    const picture = joinPicture({ renderer: fakeRenderer(), scene, sun, shadows: false });
    const m = picture.material({ color: 0xff8844 });
    expect(m.userData.pictureRamp).toBeUndefined();
    expect(compiled(m, 'meshphysical').fragmentShader).not.toContain('pictureRamp');
    picture.dispose();
  });
});
