import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as glsl from './picture';
import * as nodes from './pictureNodes';
import { EXPOSURE, MEASURE, SUN, airSigma, keyLevel, shadowPlan } from './pictureRules';

const plain = (v) => (v?.toArray ? v.toArray() : v);
const fakeLibrary = () => {
  const fns = new Map();
  return { addToneMapping: (fn, k) => fns.set(k, fn), getToneMappingFunction: (k) => fns.get(k) ?? null, fns };
};
const fakeRenderer = (library = fakeLibrary()) => ({ library, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.4, shadowMap: { enabled: false, type: THREE.BasicShadowMap } });
const world = () => {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1dc, 9);
  const shared = new THREE.MeshStandardMaterial();
  const lit = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), shared), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial()));
  const sign = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  scene.add(sun, sun.target, lit, sign);
  return { scene, sun, lit, sign };
};

describe('pictureNodes, the twin of picture', () => {
  it('exports what picture exports but its GLSL, with the film and the sky’s light as nodes', () => {
    const strings = ['PICTURE_AIR_GLSL', 'PICTURE_LIGHT_GLSL', 'filmChunk', 'pictureShader'];
    const own = ['filmNode', 'pictureLight', 'rowsUp'];
    expect(Object.keys(nodes).filter((k) => !own.includes(k)).sort()).toEqual(Object.keys(glsl).filter((k) => !strings.includes(k)).sort());
    for (const k of own) expect(typeof nodes[k]).toBe('function');
  });

  it('teaches the renderer’s library the film once, at the one exposure', () => {
    const library = fakeLibrary();
    const renderer = fakeRenderer(library);
    expect(nodes.filmOn(renderer)).toBe(true);
    expect(renderer.toneMapping).toBe(THREE.CustomToneMapping);
    expect(renderer.toneMappingExposure).toBe(EXPOSURE);
    expect(library.fns.get(THREE.CustomToneMapping)).toBe(nodes.filmNode);
    let adds = 0;
    library.addToneMapping = () => (adds += 1);
    nodes.filmOn(renderer);
    expect(adds).toBe(0);
  });

  it('falls back to three’s filmic where there is no library to teach', () => {
    const renderer = { toneMapping: 0, toneMappingExposure: 1 };
    expect(nodes.filmOn(renderer)).toBe(false);
    expect(renderer.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    expect(renderer.toneMappingExposure).toBe(EXPOSURE);
  });

  it('the same uniforms by name and value, and the same key, as the world’s state moves', () => {
    const a = world();
    const n = world();
    const pa = glsl.joinPicture({ renderer: fakeRenderer(), scene: a.scene, sun: a.sun, shadows: false, visibility: 9000, sunDir: new THREE.Vector3(1, 2, 0) });
    const pn = nodes.joinPicture({ renderer: fakeRenderer(), scene: n.scene, sun: n.sun, shadows: false, visibility: 9000, sunDir: new THREE.Vector3(1, 2, 0) });
    expect(Object.keys(pn.uniforms).sort()).toEqual(Object.keys(pa.uniforms).sort());
    const same = () => {
      for (const k of Object.keys(pa.uniforms)) expect(plain(pn.uniforms[k].value)).toEqual(plain(pa.uniforms[k].value));
      expect(n.sun.intensity).toBe(a.sun.intensity);
      expect(Object.keys(pn.info()).sort()).toEqual(Object.keys(pa.info()).sort());
      expect(pn.info().materials).toBe(pa.info().materials);
    };
    same();
    for (const p of [pa, pn]) p.set({ sunDir: new THREE.Vector3(0.2, 0.3, -1), cover: 0.4, visibility: 1200 });
    same();
    expect(n.sun.intensity).toBeCloseTo(keyLevel({ sinEl: 0.3 / Math.hypot(0.2, 0.3, 1), cover: 0.4 }), 6);
    expect(pn.uniforms.uPictureAir.value).toBeCloseTo(airSigma(1200), 12);
    expect(pn.exposure).toBe(pa.exposure);
  });

  it('in space is the classic’s space: the full key from below, no haze', () => {
    const a = world();
    const n = world();
    const opts = { shadows: false, space: true, visibility: 400, cover: 0.2, sunDir: new THREE.Vector3(0.1, -1, 0.2) };
    const pa = glsl.joinPicture({ renderer: fakeRenderer(), scene: a.scene, sun: a.sun, ...opts });
    const pn = nodes.joinPicture({ renderer: fakeRenderer(), scene: n.scene, sun: n.sun, ...opts });
    expect(n.sun.intensity).toBe(a.sun.intensity);
    expect(n.sun.intensity).toBeCloseTo(SUN * 0.8, 12);
    expect(pn.uniforms.uPictureAir.value).toBe(0);
    expect(pa.uniforms.uPictureAir.value).toBe(0);
  });

  it('leaves the tone map to a scene whose own post maps through the film', () => {
    const renderer = fakeRenderer();
    renderer.toneMapping = THREE.NoToneMapping;
    const { scene, sun } = world();
    const picture = nodes.joinPicture({ renderer, scene, sun, shadows: false, space: true, toneMap: false });
    expect(renderer.toneMapping).toBe(THREE.NoToneMapping);
    expect(renderer.toneMappingExposure).toBe(1.4);
    expect(renderer.library.fns.size).toBe(0);
    expect(picture.exposure).toBe(EXPOSURE);
  });

  it('puts the air on the scene as its fog node, and takes it off again', () => {
    const { scene, sun } = world();
    const renderer = fakeRenderer();
    const picture = nodes.joinPicture({ renderer, scene, sun, shadows: false, sunDir: new THREE.Vector3(0, 1, 0) });
    expect(scene.fogNode?.isNode).toBe(true);
    expect(sun.intensity).toBeCloseTo(SUN, 2);
    // (the air's uniforms are the render's group: three reads a fog node's own once and never again)
    for (const u of Object.values(picture.uniforms)) expect(u.groupNode.name).toBe('render');
    picture.dispose();
    expect(scene.fogNode ?? null).toBe(null);
    expect(renderer.toneMapping).toBe(THREE.NeutralToneMapping);
    expect(renderer.toneMappingExposure).toBe(1.4);
    expect(sun.intensity).toBe(9);
  });

  it('counts what it meets and patches nothing; a made material is a standard node one', () => {
    const { scene, sun, lit } = world();
    const picture = nodes.joinPicture({ renderer: fakeRenderer(), scene, sun, shadows: false });
    expect(picture.info().materials).toBe(2);
    expect(picture.adopt(scene)).toBe(0);
    expect(lit.children[0].material.isMeshStandardMaterial).toBe(true);
    const m = picture.material({ color: 0x336699 });
    expect(m.isMeshStandardNodeMaterial).toBe(true);
    expect(m.roughness).toBe(0.6);
    expect(picture.info().materials).toBe(3);
  });

  it('casts the key’s shadow as the classic does', () => {
    const { scene, sun, lit, sign } = world();
    const renderer = fakeRenderer();
    const picture = nodes.joinPicture({ renderer, scene, sun, tier: 'mid', sunDir: new THREE.Vector3(0.6, 0.64, 0.48) });
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(sun.shadow.mapSize.x).toBe(shadowPlan('mid').size);
    picture.cast(lit);
    picture.receive(sign);
    expect(lit.children.every((o) => o.castShadow)).toBe(true);
    expect(sign.receiveShadow).toBe(false);
    picture.follow(new THREE.Vector3(3, 0, 4));
    expect(sun.position.clone().sub(sun.target.position).normalize().y).toBeCloseTo(0.64, 5);
    picture.dispose();
    expect(sun.castShadow).toBe(false);
  });
});

describe('the read’s rows', () => {
  const { width, height } = MEASURE;
  const grid = (first) => {
    const px = new Float32Array(width * height * 4);
    for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) px.set([j, 0, 0, first === 'horizon' ? (j + 0.5) / height : 1 - (j + 0.5) / height], (j * width + i) * 4);
    return px;
  };
  it('are left alone when the horizon comes first', () => {
    const px = grid('horizon');
    expect(nodes.rowsUp(px)).toBe(px);
  });
  it('are turned over when the zenith comes first', () => {
    const out = nodes.rowsUp(grid('zenith'));
    expect(out[3]).toBeLessThan(out[(height - 1) * width * 4 + 3]);
    expect(out[0]).toBe(height - 1);
    expect(out[(height - 1) * width * 4]).toBe(0);
  });
  it('reads half floats', () => {
    const half = Uint16Array.from(grid('horizon'), (v) => THREE.DataUtils.toHalfFloat(v));
    const out = nodes.rowsUp(half);
    expect(out[4 * width]).toBeCloseTo(1, 3);
    expect(out[3]).toBeCloseTo(0.5 / height, 3);
  });
});

describe('a ramped material on the picture, as nodes', () => {
  it('is a standard node one whose lighting model is hooked, keyed by its levels', () => {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    scene.add(sun);
    const picture = nodes.joinPicture({ renderer: fakeRenderer(), scene, sun, shadows: false });
    const plain = picture.material({ color: 0xff8844 });
    const ramped = picture.material({ ramp: [0.1, 0.5, 1], color: 0xff8844 });
    expect(ramped.isMeshStandardNodeMaterial).toBe(true);
    expect(ramped.setupLightingModel).not.toBe(plain.setupLightingModel);
    expect(String(ramped.customProgramCacheKey())).toContain('ramp:0.10000000149011612,0.5,1');
    picture.dispose();
  });
});
