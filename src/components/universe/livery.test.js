import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BIASED, biased, complement, createLivery } from './livery';
import { SPATIAL, setSpatialScale } from '../../lib/three/mipBias';
import { BACK, BACK_EDGE, EDGE_FROM } from './liveryCore';

const FIT = { mid: 0.4, marks: [0.5, 0.7], keep: 0.04 };
// what three hands a MeshStandardMaterial's onBeforeCompile
const compiled = (m) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader);
  return shader;
};

describe('the livery’s rim', () => {
  it('a painted material has the rim’s uniforms, and its light on its edges', () => {
    const m = new THREE.MeshStandardMaterial();
    const root = new THREE.Mesh(new THREE.BoxGeometry(), m);
    createLivery().apply(root, FIT);
    const shader = compiled(m);
    expect(shader.uniforms.uRimStrength.value).toBe(0.5);
    expect(shader.uniforms.uRimColour.value.isColor).toBe(true);
    expect(shader.uniforms.uRimDir.value.isVector3).toBe(true);
    expect(shader.fragmentShader).toContain('uRimColour * uRimStrength * edge');
    // (the paint is still there: the rim is another line, not a new hook)
    expect(shader.fragmentShader).toContain('paintOn');
  });

  it('rim writes its light and leaves the paint alone', () => {
    const m = new THREE.MeshStandardMaterial();
    const livery = createLivery();
    livery.apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    livery.set({ hull: '#336699', trim: '#ffcc00' });
    const shader = compiled(m);
    const hull = shader.uniforms.paintHull.value.clone();
    const on = shader.uniforms.paintOn.value;
    livery.rim({ colour: [0.2, 0.3, 0.9], dir: [0, 0, 1] });
    expect(shader.uniforms.uRimColour.value.toArray()).toEqual([0.2, 0.3, 0.9]);
    expect(shader.uniforms.uRimDir.value.toArray()).toEqual([0, 0, 1]);
    livery.rim({ colour: new THREE.Color(1, 0.5, 0), dir: new THREE.Vector3(1, 0, 0) });
    expect(shader.uniforms.uRimColour.value.toArray()).toEqual([1, 0.5, 0]);
    expect(shader.uniforms.paintHull.value.equals(hull)).toBe(true);
    expect(shader.uniforms.paintOn.value).toBe(on);
  });
});

const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

describe('the hull’s light ratio', () => {
  it('complement turns a warm key bluish at the same luminance', () => {
    const c = complement([1, 0.6, 0.3]);
    expect(c[2]).toBeGreaterThan(c[0]);
    expect(Math.abs(lum(c) - lum([1, 0.6, 0.3])) / lum([1, 0.6, 0.3])).toBeLessThan(0.05);
  });

  it('complement of a white key is a grey of its luminance, not black', () => {
    const c = complement([2, 2, 2]);
    expect(c[0]).toBeCloseTo(c[2], 6);
    expect(lum(c)).toBeCloseTo(2, 4);
  });

  it('with a key, the rim is half the fill and half the key’s complement', () => {
    const m = new THREE.MeshStandardMaterial();
    const livery = createLivery();
    livery.apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    const shader = compiled(m);
    const fill = [0.2, 0.3, 0.9];
    const key = [1, 0.6, 0.3];
    livery.rim({ colour: fill, dir: [0, 0, 1], key: new THREE.Color(...key) });
    const c = complement(key);
    const got = shader.uniforms.uRimColour.value.toArray();
    fill.forEach((f, i) => expect(got[i]).toBeCloseTo((f + c[i]) / 2, 5));
    // (without a key, the fill's colour as it always was)
    livery.rim({ colour: fill, dir: [0, 0, 1] });
    expect(shader.uniforms.uRimColour.value.toArray()).toEqual(fill);
  });

  it('lights no edge with the key’s complement where there is no fill to light it (`there` 0: one star, in space)', () => {
    // (the X-wing's wings glowed cyan between the foils: half the complement of a warm key, on faces grazing the eye,
    // from the way of a fill that was not there)
    const m = new THREE.MeshStandardMaterial();
    const livery = createLivery();
    livery.apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    const rim = compiled(m).uniforms.uRimColour.value;
    const key = new THREE.Color(1, 0.94, 0.87);
    const dark = new THREE.Color(0, 0, 0);
    livery.rim({ colour: dark, dir: [0, 0, 1], key, there: 0 });
    expect(rim.toArray()).toEqual([0, 0, 0]);
    livery.rim({ colour: dark, dir: [0, 0, 1], key, there: 0.5 });
    const half = rim.toArray();
    livery.rim({ colour: dark, dir: [0, 0, 1], key });
    const whole = rim.toArray();
    expect(whole[2]).toBeGreaterThan(0);
    half.forEach((v, c) => expect(v).toBeCloseTo(whole[c] / 2, 9));
  });

  it('with the key behind, its own light round the edges: the key’s colour, BACK of its strength', () => {
    const m = new THREE.MeshStandardMaterial();
    const livery = createLivery();
    livery.apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    const shader = compiled(m);
    // (a thin Fresnel edge in the hull's own colour: the last of grazing from EDGE_FROM, squared, times albedo and BACK_EDGE)
    expect(shader.fragmentShader).toContain(`float thin = smoothstep(${EDGE_FROM.toFixed(3)}, 1.0, graze);`);
    expect(shader.fragmentShader).toContain(`uBackColour * ${BACK_EDGE.toFixed(3)} * diffuseColor.rgb * thin * thin * saturate(-dot(backV, eyeV))`);
    // (bare metal takes it by 1 − metalness, its reflection already drawing that edge;
    // only a standard material has a metalness to read)
    expect(shader.fragmentShader).toMatch(/#ifdef STANDARD\s+backPaint = 1\.0 - metalnessFactor;\s+#endif/);
    const key = new THREE.Color(1, 0.5, 0.25);
    livery.rim({ colour: [0.2, 0.3, 0.9], dir: [0, 0, 1], key, back: { dir: [0, 1, 0], strength: 2 } });
    shader.uniforms.uBackColour.value.toArray().forEach((c, i) => expect(c).toBeCloseTo(key.toArray()[i] * BACK * 2, 6));
    expect(shader.uniforms.uBackDir.value.toArray()).toEqual([0, 1, 0]);
    // (the key handed in is not changed)
    expect(key.toArray()).toEqual([1, 0.5, 0.25]);
    // (none asked for, none: the galaxy's ships as they were)
    livery.rim({ colour: [0.2, 0.3, 0.9], dir: [0, 0, 1], key });
    expect(shader.uniforms.uBackColour.value.toArray()).toEqual([0, 0, 0]);
  });

  it('the rim is half strength and the fill 0.6, the fill found by its direction', () => {
    const m = new THREE.MeshStandardMaterial();
    createLivery().apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    const shader = compiled(m);
    expect(shader.uniforms.uRimStrength.value).toBe(0.5);
    expect(shader.uniforms.uFillScale.value).toBe(0.6);
    expect(shader.uniforms.uFillGrey.value).toBe(0); // (a hero ship takes the fill's colour whole)
    // the scale goes on the light the rim comes from, as its info is read
    // in the loop, which is left for other hooks to find
    expect(shader.fragmentShader).toMatch(/#include <lights_pars_begin>[\s\S]*il\.color = mix\(il\.color, [\s\S]*uFillGrey\) \* uFillScale[\s\S]*#define getDirectionalLightInfo/);
    expect(shader.fragmentShader).toContain('#include <lights_fragment_begin>');
  });

  it('the paint still reads its texel before the light is touched', () => {
    const m = new THREE.MeshStandardMaterial();
    createLivery().apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    const f = compiled(m).fragmentShader;
    expect(f.indexOf('paintOn > 0.0')).toBeLessThan(f.indexOf('#include <lights_fragment_begin>'));
  });

  it('a mesh marked noPaint is left alone', () => {
    const m = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), m);
    mesh.userData.noPaint = true;
    createLivery().apply(mesh, FIT);
    expect(m.userData.painted).toBeUndefined();
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(shader);
    expect(shader.uniforms.uFillScale).toBeUndefined();
  });
});

describe('a livery’s own light', () => {
  it('a hull can take the light its own way: its fill and its rim, the paint as it was', () => {
    const m = new THREE.MeshStandardMaterial();
    createLivery({ light: { key: 1, fill: 1.8, rim: 0.9 } }).apply(new THREE.Mesh(new THREE.BoxGeometry(), m), FIT);
    const shader = compiled(m);
    expect(shader.uniforms.uRimStrength.value).toBe(0.9);
    expect(shader.uniforms.uFillScale.value).toBeCloseTo(1.8, 12);
    // (and none given: a hero ship's, as ever)
    const plain = new THREE.MeshStandardMaterial();
    createLivery().apply(new THREE.Mesh(new THREE.BoxGeometry(), plain), FIT);
    expect(compiled(plain).uniforms.uFillScale.value).toBeCloseTo(0.6, 12);
  });
});

describe('the hull’s maps at the picture’s mip bias', () => {
  it('biases every sample of three’s own chunks, and nothing else in them', () => {
    for (const chunk of BIASED) {
      const was = THREE.ShaderChunk[chunk];
      const now = biased(chunk);
      // (each chunk still has its sample to bias: a three that renames one fails here)
      expect(now).not.toBe(was);
      expect(now).not.toMatch(/texture2D\( (map|normalMap|roughnessMap|metalnessMap), v\w+Uv \)/);
      expect(now.replace(/, uMipBias \)/g, ' )')).toBe(was);
    }
  });

  it('a painted material samples its maps at the bias, the paint still after the colour, and its programs told apart', () => {
    const m = new THREE.MeshStandardMaterial();
    const root = new THREE.Mesh(new THREE.BoxGeometry(), m);
    createLivery().apply(root, FIT);
    const shader = compiled(m);
    expect(shader.uniforms.uMipBias).toBe(SPATIAL);
    expect(shader.fragmentShader).toContain('uniform float uMipBias;');
    for (const chunk of BIASED) expect(shader.fragmentShader).not.toContain(`#include <${chunk}>`);
    expect(shader.fragmentShader).toMatch(/texture2D\( map, vMapUv, uMipBias \)[\s\S]*paintOn/);
    expect(m.customProgramCacheKey()).toMatch(/\|paint\|bias$/);
  });

  it('follows the picture’s scale: none at the screen’s pixels, log2 of it below', () => {
    setSpatialScale(0.5);
    expect(SPATIAL.value).toBeCloseTo(-1, 9);
    setSpatialScale(1);
    expect(SPATIAL.value).toBe(0);
  });
  it('lights a hull’s shade with its own fill in space, and none elsewhere', async () => {
    const { HULL_FILL } = await import('./liveryCore');
    const livery = createLivery();
    const mat = new THREE.MeshStandardMaterial();
    const root = new THREE.Mesh(new THREE.BoxGeometry(), mat);
    livery.apply(root, { mid: 0.5, marks: [0.2, 0.4], keep: 0.1 });
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    mat.onBeforeCompile(shader, {});
    expect(shader.fragmentShader).toMatch(/totalEmissiveRadiance \+= diffuseColor\.rgb \* uHullFill \* saturate\(0\.5 \+ 0\.5 \* dot\(normal, rimV\)\)/);
    livery.rim({ colour: [0.2, 0.3, 0.9], dir: [0, -1, 0], shade: 1 });
    expect(shader.uniforms.uHullFill.value).toBeCloseTo(HULL_FILL / Math.PI, 12);
    livery.rim({ colour: [0.2, 0.3, 0.9], dir: [0, -1, 0] });
    expect(shader.uniforms.uHullFill.value).toBe(0);
  });
  it('shares space shadow fill with shade-only hull parts while keeping custom paint off them', async () => {
    const { HULL_FILL } = await import('./liveryCore');
    const livery = createLivery();
    const hull = new THREE.MeshStandardMaterial({ name: 'Painted alloy' });
    const galleries = new THREE.MeshStandardMaterial({ name: 'Service galleries' });
    const ports = new THREE.MeshStandardMaterial({ name: 'Warm lights' });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), hull), new THREE.Mesh(new THREE.BoxGeometry(), galleries), new THREE.Mesh(new THREE.BoxGeometry(), ports));
    livery.apply(root, FIT, { only: /^Painted alloy$/, shade: /^(Service galleries|Drive casings)$/ });
    livery.set({ hull: '#336699', trim: '#ffcc00' });
    livery.rim({ colour: [0.2, 0.3, 0.9], dir: [0, -1, 0], shade: 1 });
    const shHull = compiled(hull);
    const shGal = compiled(galleries);
    expect(shHull.uniforms.paintOn.value).toBe(1);
    expect(shGal.uniforms.paintOn.value).toBe(0);
    expect(shGal.uniforms.uHullFill.value).toBeCloseTo(HULL_FILL / Math.PI, 12);
    expect(ports.userData.painted).toBeUndefined();
  });
});

describe('a livery’s markings by red’s lead', () => {
  it('a fit that names it sets the band; one that does not leaves it past any texel (no ship changes)', () => {
    const red = new THREE.MeshStandardMaterial();
    createLivery().apply(new THREE.Mesh(new THREE.BoxGeometry(), red), { ...FIT, red: [0.18, 0.26] });
    const shader = compiled(red);
    expect(shader.uniforms.paintRed.value.toArray()).toEqual([0.18, 0.26]);
    expect(shader.fragmentShader).toMatch(/redLead[\s\S]*smoothstep\(paintRed\.x, paintRed\.y, redLead\)/);
    const plain = new THREE.MeshStandardMaterial();
    createLivery().apply(new THREE.Mesh(new THREE.BoxGeometry(), plain), FIT);
    // (red's lead is at most 1)
    expect(compiled(plain).uniforms.paintRed.value.x).toBeGreaterThan(1);
  });
});
