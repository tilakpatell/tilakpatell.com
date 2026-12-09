import { describe, expect, it } from 'vitest';
import { SHIMMER, SKY_STAR } from '../space/starSky';
import { STAR_FRAG, STAR_OUT, STAR_UNIFORMS, starDefines, starUniforms } from './starLook';
import { STAR_SHIFT_GLSL } from './starShift';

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
    expect(Number(d.STAR_AMP)).toBe(SHIMMER.amp);
    expect([d.STAR_W0, d.STAR_W1].map(Number)).toEqual([...SHIMMER.rate]);
    expect(Number(d.STAR_HUE)).toBe(SHIMMER.hue);
    // (starSeen’s sums, in the shader’s words)
    expect(STAR_OUT).toContain('clamp(STAR_B0 + STAR_B1 * stops, 0.0, STAR_B2)');
    expect(STAR_OUT).toContain('clamp(STAR_S0 + STAR_S1 * max(stops, 0.0), STAR_S0, STAR_S2)');
    expect(STAR_OUT).toContain('smoothstep(STAR_BIG0, STAR_BIG1, size)');
    // (starHue’s: toward the mean of its channels by how faint it is, from bright before the focus lifts it)
    expect(STAR_OUT).toContain('mix(vec3((tint.r + tint.g + tint.b) / 3.0), tint, mix(STAR_SAT0, STAR_SAT1, smoothstep(0.0, STAR_B2, bright)))');
    expect(STAR_OUT.indexOf('vec3 hue')).toBeLessThan(STAR_OUT.indexOf('float focus'));
    expect(STAR_OUT).toContain('vec3 c = hue *');
    // (and shimmerAt’s: the two sines of a star’s own)
    for (const sum of ['fract(seed * 7.31 + 0.17)', 'fract(seed * 13.7 + 0.61)', 'mix(STAR_W0, STAR_W1, a)', '(1.618 + 0.4 * b)', 'seed * 40.0', 'b * 40.0']) expect(STAR_OUT).toContain(sum);
  });

  it('declares its four uniforms, and hands out fresh ones (and the Starlight shift’s, at rest)', () => {
    const names = ['uDpr', 'uTime', 'uLive', 'uFocus'];
    for (const name of names) expect(STAR_UNIFORMS).toContain(`uniform float ${name};`);
    expect(STAR_UNIFORMS.match(/\buniform\b/g)).toHaveLength(names.length);
    const a = starUniforms();
    const b = starUniforms();
    expect(Object.keys(a).sort()).toEqual([...names, 'uStarBeta', 'uStarFwd'].sort());
    expect(a.uStarBeta.value).toBe(0);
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
    // (the boost's Starlight shift: each star where its light is seen, coloured there; ./starShift.js)
    expect(STAR_OUT).toContain(STAR_SHIFT_GLSL);
    expect(STAR_OUT).toContain('mv.xyz = starlit(mv.xyz);');
    expect(STAR_OUT).toContain('vColor *= starTint(mv.xyz);');
    expect(STAR_OUT).not.toContain('void main');
    expect(STAR_FRAG).toContain('void main()');
    expect(STAR_FRAG).toContain('#include <colorspace_fragment>');
    // (a star is worked out, not looked up)
    expect(STAR_FRAG).not.toMatch(/texture2D|sampler/);
  });

  it('never draws a star under three pixels, and dims one too small for them rather than widening it', () => {
    expect(STAR_OUT).toContain('vWant = size * uDpr;');
    expect(STAR_OUT).toContain('max(vWant, 3.0)');
    expect(STAR_FRAG).toMatch(/float natural = [\d.]+ \* vWant;/);
    expect(STAR_FRAG).toMatch(/float sigma = max\(natural, [\d.]+\);/);
    expect(STAR_FRAG).toMatch(/min\(1\.0, natural \/ [\d.]+/);
    // (a round light with a soft edge, never a lit square)
    expect(STAR_FRAG).toContain('gl_PointCoord - 0.5');
    expect(STAR_FRAG).toMatch(/1\.0 - smoothstep\([\d.]+, [\d.]+, r \/ unit\)/);
  });

  it('hides a star with no light, off the screen and not drawn black', () => {
    expect(STAR_OUT).toMatch(/gl_Position = bright > 0\.0 \? .+ : vec4\(2\.0, 2\.0, 2\.0, 1\.0\);/);
    // (a star faded to nought has none)
    expect(STAR_OUT).toMatch(/float bright = .+ \* fade;/);
  });

  it('holds every star still when told to, and has the one the nose is on beat only while they move', () => {
    // (uLive multiplies the whole waver, and the beat: at 0 neither the light nor the colour moves)
    const lean = STAR_OUT.match(/float lean = (.+);/)[1];
    expect(lean).toMatch(/^\(.+\) \* uLive$/);
    expect(STAR_OUT).toContain('STAR_HUE * lean');
    expect(STAR_OUT).toContain('STAR_AMP * lean');
    expect(STAR_OUT.match(/\buLive\b/g)).toHaveLength(2);
    expect(STAR_OUT).toContain('abs(float(gl_VertexID) - uFocus)');
    expect(STAR_OUT).toMatch(/float beat = focus \* .*sin\(uTime[^;]*\) \* uLive\);/);
  });
});
