import { describe, expect, it } from 'vitest';
import { SKY_STAR } from '../space/starSky';
import { STAR_FRAG, STAR_OUT, STAR_PROFILE, STAR_SPRITE, STAR_UNIFORMS, STAR_WIDTH, starDefines, starQuad, starUniforms } from './starLook';

const FLOAT = /^-?\d+\.\d+$/;
const named = (src) => [...new Set(src.match(/\bSTAR_[A-Z0-9_]+\b/g) ?? [])];
const VARYINGS = ['vec3 vColor', 'float vBig', 'float vPx', 'float vWant'];

describe('a sky’s stars, drawn', () => {
  it('defines every number its two shaders name, each a float in the GLSL', () => {
    const d = starDefines(5096);
    const used = named(STAR_OUT + STAR_FRAG);
    expect(used.length).toBeGreaterThan(8);
    for (const name of used) expect(d).toHaveProperty(name);
    // (and none that neither reads: a define is a promise)
    for (const name of Object.keys(d)) expect(used).toContain(name);
    // (an int where a float is meant fails to link on a strict driver)
    for (const v of Object.values(d)) expect(v).toMatch(FLOAT);
    expect(d.STAR_R).toBe('5096.0');
    expect(starDefines(0.5).STAR_R).toBe('0.5');
    expect(starDefines(3).STAR_R).toBe('3.0');
  });

  it('draws by the numbers the pure half is tested with', () => {
    const d = starDefines(5096);
    expect([d.STAR_B0, d.STAR_B1, d.STAR_B2].map(Number)).toEqual([...SKY_STAR.bright]);
    expect([d.STAR_S0, d.STAR_S1, d.STAR_S2].map(Number)).toEqual([...SKY_STAR.size]);
    expect([d.STAR_BIG0, d.STAR_BIG1].map(Number)).toEqual([...SKY_STAR.big]);
    expect([d.STAR_SAT0, d.STAR_SAT1].map(Number)).toEqual([...SKY_STAR.sat]);
    expect(Number(d.STAR_SPRITE)).toBe(STAR_SPRITE);
    // (starSeen’s sums, in the shader’s words)
    expect(STAR_OUT).toContain('clamp(STAR_B0 + STAR_B1 * stops, 0.0, STAR_B2)');
    expect(STAR_OUT).toContain('clamp(STAR_S0 + STAR_S1 * max(stops, 0.0), STAR_S0, STAR_S2)');
    expect(STAR_OUT).toContain('smoothstep(STAR_BIG0, STAR_BIG1, size)');
    // (starHue’s: toward the mean of its channels by how faint it is, from bright before the focus lifts it)
    expect(STAR_OUT).toContain('mix(vec3((tint.r + tint.g + tint.b) / 3.0), tint, mix(STAR_SAT0, STAR_SAT1, smoothstep(0.0, STAR_B2, bright)))');
    expect(STAR_OUT.indexOf('vec3 hue')).toBeLessThan(STAR_OUT.indexOf('float focus'));
    expect(STAR_OUT).toContain('vColor = max(hue, 0.0) * bright');
  });

  it('declares its four uniforms, and hands out fresh ones', () => {
    const names = ['uDpr', 'uTime', 'uLive', 'uFocus'];
    for (const name of names) expect(STAR_UNIFORMS).toContain(`uniform float ${name};`);
    expect(STAR_UNIFORMS.match(/\buniform\b/g)).toHaveLength(names.length);
    const a = starUniforms();
    const b = starUniforms();
    expect(Object.keys(a).sort()).toEqual([...names].sort());
    for (const name of names) {
      expect(typeof a[name].value).toBe('number');
      expect(a[name]).not.toBe(b[name]);
    }
    a.uTime.value = 9;
    expect(b.uTime.value).toBe(0);
    // (until told otherwise: alive, and the nose on none)
    expect(a.uLive.value).toBe(1);
    expect(a.uFocus.value).toBe(-1);
  });

  it('gives a world’s vertex shader one way out, its varyings the fragment shader’s own', () => {
    expect(STAR_OUT).toContain('void starOut(vec3 dir, float stops, vec3 tint, float seed, float fade)');
    for (const v of VARYINGS) for (const src of [STAR_OUT, STAR_FRAG]) expect(src).toContain(`varying ${v};`);
    expect(STAR_OUT).toContain('gl_PointSize = vPx;');
    expect(STAR_OUT).toContain('dir * STAR_R');
    expect(STAR_OUT).not.toContain('void main');
    expect(STAR_FRAG).toContain('void main()');
    expect(STAR_FRAG).toContain('#include <colorspace_fragment>');
    // (a star is worked out, not looked up)
    expect(STAR_FRAG).not.toMatch(/texture2D|sampler/);
  });

  it('draws Astra’s point: two Gaussians across the sprite, with no halo and no spikes', () => {
    expect(STAR_OUT).toContain('vWant = size * uDpr * STAR_SPRITE;');
    // (the smallest star’s sprite is Astra’s smallest, 2.4 × 1.3 pixels)
    expect(SKY_STAR.size[0] * STAR_SPRITE).toBeCloseTo(2.4 * 1.3, 2);
    // (exp(-25 r²) + 0.13 exp(-5.5 r²) with r 0 … 1 across half the sprite: e-folding radii² of across²/100 and across²/22)
    expect(STAR_PROFILE).toContain('across * across / vec2(100.0, 22.0)');
    expect(STAR_PROFILE).toContain('return lobes.x + 0.13 * lobes.y;');
    expect(STAR_FRAG).toContain(STAR_PROFILE);
    expect(STAR_FRAG).toContain('starProfile(p, vWant)');
    expect(STAR_FRAG).toContain('gl_PointCoord - 0.5');
    expect(STAR_OUT + STAR_FRAG).not.toMatch(/halo|spikes|vBig\)/);
    // (a resolved star is Astra’s to the last digit)
    const astra = (r) => Math.exp(-r * r * 25) + 0.13 * Math.exp(-r * r * 5.5);
    const ours = (px, across) => {
      const natural = [across ** 2 / 100, across ** 2 / 22];
      const width = natural.map((n) => Math.max(STAR_WIDTH ** 2, n));
      return (natural[0] / width[0]) * Math.exp(-(px * px) / width[0]) + 0.13 * (natural[1] / width[1]) * Math.exp(-(px * px) / width[1]);
    };
    for (const r of [0, 0.2, 0.5, 0.9]) expect(ours((r * 14) / 2, 14)).toBeCloseTo(astra(r), 12);
  });

  it('dims a core too narrow for the pixels by what it covers, and never widens the star to be seen', () => {
    // (the widened core carries the light the true one would: its peak falls by the ratio of their areas)
    expect(STAR_PROFILE).toContain('vec2 lobes = natural / width * exp(-dot(p, p) / width);');
    expect(STAR_PROFILE).toContain(`max(vec2(${(STAR_WIDTH ** 2).toFixed(4)}), natural)`);
    // (the quad alone has a floor, to hold that core whole: under a thousandth of its light at the edge)
    const quad = Number(starQuad('x').match(/max\(x, ([\d.]+)\)/)[1]);
    expect(STAR_OUT).toContain(`vPx = ${starQuad('vWant')};`);
    expect(Math.exp(-((quad / 2) ** 2) / STAR_WIDTH ** 2)).toBeLessThan(1e-3);
    expect(quad).toBeLessThanOrEqual(4);
    // (panned through a pixel, the summed light of an unresolved star holds within two parts in a hundred:
    // it does not twinkle as the ship turns)
    const flux = Array.from({ length: 65 }, (_, step) => {
      let sum = 0;
      for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) sum += Math.exp(-((x - step / 64) ** 2 + (y - step / 64) ** 2) / STAR_WIDTH ** 2);
      return sum;
    });
    expect(Math.max(...flux) / Math.min(...flux)).toBeLessThan(1.04);
  });

  it('hides a star with no light, off the screen and not drawn black', () => {
    expect(STAR_OUT).toMatch(/gl_Position = bright > 0\.0 \? .+ : vec4\(2\.0, 2\.0, 2\.0, 1\.0\);/);
    // (a star faded to nought has none)
    expect(STAR_OUT).toMatch(/float bright = .+ \* fade;/);
  });

  it('holds every star steady, and has the one the nose is on beat only while they move', () => {
    // (no waver: a star in a vacuum does not twinkle. uLive is the beat’s alone)
    expect(STAR_OUT).not.toMatch(/lean|STAR_AMP|STAR_HUE|STAR_W0/);
    expect(STAR_OUT.match(/\buTime\b/g)).toHaveLength(1);
    expect(STAR_OUT.match(/\buLive\b/g)).toHaveLength(1);
    expect(STAR_OUT).toContain('abs(float(gl_VertexID) - uFocus)');
    expect(STAR_OUT).toMatch(/float beat = focus \* .*sin\(uTime[^;]*\) \* uLive\);/);
  });
});
