import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ASTRA_FLARE, ASTRA_FUSION, starNoise } from './astraFusion';
import { STAR_CALM, STAR_CORONA, STAR_CORONA_FRAG, STAR_CORONA_VERT, STAR_FRAG, STAR_SURFACE, STAR_VERT, createStarMaterial, starSeed, starShell, starTime } from './starSurface';

describe('a star’s surface', () => {
  it('is its own light in its own colour, over the bloom, tone mapped by no one', () => {
    const m = createStarMaterial({ colour: '#ffb56c', seed: [3, 4, 5], glow: 3 });
    expect(m.isShaderMaterial).toBe(true);
    expect(m.toneMapped).toBe(false);
    expect(m.transparent).toBe(false);
    expect(m.uniforms.uColor.value.getHexString()).toBe(new THREE.Color('#ffb56c').getHexString());
    expect(m.uniforms.uGlow.value).toBe(3);
    expect(m.uniforms.uSeed.value.toArray()).toEqual([3, 4, 5]);
    expect(m.uniforms.uTime.value).toBe(0);
    m.dispose();
  });

  it('is one program for every star: the colour and the seed are uniforms, never text', () => {
    const a = createStarMaterial({ colour: '#ffb56c', seed: starSeed('A') });
    const b = createStarMaterial({ colour: '#aaccff', seed: starSeed('B'), glow: 2 });
    expect(a.fragmentShader).toBe(b.fragmentShader);
    expect(a.vertexShader).toBe(b.vertexShader);
    expect(a.fragmentShader).toBe(STAR_FRAG);
    expect(a.vertexShader).toBe(STAR_VERT);
    a.dispose();
    b.dispose();
  });

  it('shares the sky’s two adjacent noise slices and a single texture across all stellar materials', () => {
    const texture = starNoise();
    const { data, width, height } = texture.image;
    expect([width, height]).toEqual([512, 512]);
    expect(texture.format).toBe(THREE.RGFormat);
    expect([texture.wrapS, texture.wrapT]).toEqual([THREE.RepeatWrapping, THREE.RepeatWrapping]);
    expect([texture.minFilter, texture.magFilter]).toEqual([THREE.LinearFilter, THREE.LinearFilter]);
    // The green of one slice must interpolate to the red of the next,
    // including when either coordinate wraps at a texture edge.
    for (const [x, y] of [[0, 0], [16, 14], [487, 499], [511, 511]]) {
      expect(data[2 * (y * width + x) + 1]).toBe(data[2 * (((y + 17) % height) * width + (x + 37) % width)]);
    }
    for (const corona of [false, true]) {
      const m = createStarMaterial({ corona });
      expect(m.uniforms.uTerrainNoise.value).toBe(texture);
      m.dispose();
    }
  });

  it('filters each octave of Astra’s three granulation scales before it can alias on the disc', () => {
    for (const shader of [STAR_FRAG, STAR_CORONA_FRAG]) {
      expect(shader).toContain(ASTRA_FUSION);
      expect(shader).toContain('astraFusion(P, mu, foot, uTime, uSeed, uColor, -1.0)');
      expect(shader).toContain('if (footprint >= 1.2) break');
      for (const scale of [12, 43, 254]) expect(shader).toContain(`foot * ${scale}.0`);
    }
    expect(STAR_CORONA_FRAG).toContain(ASTRA_FLARE);
    // (seen from its own radii away, whatever its size: the far disc it takes over from is flat)
    expect(STAR_VERT).toContain('length(modelMatrix[0].xyz)');
    expect(STAR_SURFACE.far[1]).toBeGreaterThan(STAR_SURFACE.far[0]);
  });

  it('gives a star its own stretch of the noise, the same every time', () => {
    expect(starSeed('E:1,0:256')).toEqual(starSeed('E:1,0:256'));
    expect(starSeed('E:1,0:256')).not.toEqual(starSeed('E:1,0:257'));
    for (const id of ['', 'a', 'E:-3,7:12:c1']) for (const v of starSeed(id)) expect(Number.isInteger(v) && v >= 0 && v < 256, id).toBe(true);
  });

  // a clock in seconds since long ago, added to a point on a unit ball, leaves
  // a 32-bit float nothing of the point: the noise went to slabs
  it('keeps its clock small enough for a float to hold the surface too', () => {
    expect(starTime(0)).toBe(0);
    expect(starTime(12.5)).toBe(12.5);
    expect(starTime(1.7e9 + 12.5)).toBeCloseTo((1.7e9 + 12.5) % STAR_SURFACE.wrap, 6);
    for (const t of [-5, 1e12, 3599.9, NaN, undefined]) {
      const x = starTime(t);
      expect(x >= 0 && x < STAR_SURFACE.wrap, String(t)).toBe(true);
    }
    // Rotation remains precise down to a cell of the finest visible octave.
    expect(STAR_SURFACE.wrap * 0.065 * 254 * 2.07 ** 4).toBeLessThan(2 ** 24);
  });

  it('with a corona is still one draw: the same surface, the light round it added, its own depth written', () => {
    const a = createStarMaterial({ colour: '#ffb56c', seed: starSeed('A'), corona: true });
    const b = createStarMaterial({ colour: '#aaccff', seed: starSeed('B'), corona: true });
    expect(a.fragmentShader).toBe(STAR_CORONA_FRAG);
    expect(a.vertexShader).toBe(STAR_CORONA_VERT);
    expect(a.fragmentShader).toBe(b.fragmentShader);
    // (the surface is the plain star's own text, not a copy that could drift)
    const surface = STAR_FRAG.slice(STAR_FRAG.indexOf('vec3 astraFusion('), STAR_FRAG.indexOf('void main()'));
    expect(surface.length).toBeGreaterThan(500);
    expect(STAR_CORONA_FRAG).toContain(surface);
    expect(STAR_CORONA_FRAG).toContain('gl_FragDepth');
    expect(STAR_CORONA_FRAG).not.toContain('varying vec3 vObj');
    expect(a.transparent).toBe(true);
    expect(a.depthWrite).toBe(true);
    expect(a.side).toBe(THREE.BackSide);
    expect([a.blendSrc, a.blendDst]).toEqual([THREE.OneFactor, THREE.OneMinusSrcAlphaFactor]);
    expect(a.toneMapped).toBe(false);
    // (the streamers are a define, so a phone's tier has the one text too, and an even glow)
    const plain = createStarMaterial({ corona: true, streamers: false });
    expect(a.defines).toEqual({ STREAMERS: 1 });
    expect(plain.defines ?? {}).toEqual({});
    expect(plain.fragmentShader).toBe(a.fragmentShader);
    expect(STAR_CORONA_FRAG).toContain('#ifdef STREAMERS');
    plain.dispose();
    a.dispose();
    b.dispose();
  });

  it('draws a corona’d star on a shell past the light’s reach, even at its flat faces’ middles, with fewer triangles than the ball had', () => {
    const g = starShell();
    expect(starShell()).toBe(g);
    expect(g.boundingSphere.radius).toBeCloseTo(STAR_CORONA.shell, 6);
    // (a face's middle dips to the cosine of half its span, across both ways round)
    expect(STAR_CORONA.shell * Math.cos(Math.PI / 24) * Math.cos(Math.PI / 24)).toBeGreaterThan(STAR_CORONA.reach);
    expect(g.index.count / 3).toBeLessThan(32 * 20 * 2);
  });

  it('stills a dead star’s face by a uniform: a white dwarf and a neutron star on every other star’s program', () => {
    const sun = createStarMaterial({ corona: true });
    const dwarf = createStarMaterial({ corona: true, calm: STAR_CALM['white dwarf'] });
    expect(sun.uniforms.uCalm.value).toBe(0);
    expect(dwarf.uniforms.uCalm.value).toBeGreaterThan(0.5);
    expect(STAR_CALM.neutron).toBe(1);
    expect(dwarf.fragmentShader).toBe(sun.fragmentShader);
    expect(STAR_FRAG).toContain('uCalm');
    for (const c of ['O', 'B', 'A', 'F', 'G', 'K', 'M']) expect(STAR_CALM[c] ?? 0).toBe(0);
    sun.dispose();
    dwarf.dispose();
  });
});
