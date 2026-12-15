import { describe, expect, it } from 'vitest';
import { SKY_STAR } from '../space/starSky';
import { ASTRA_SKY_LIGHT, STAR_FRAG, STAR_OUT, STAR_PROFILE, STAR_SPRITE, STAR_UNIFORMS, starDefines, starQuad, starUniforms } from './starLook';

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

  it('draws Astra’s point exactly: its two Gaussians across the sprite, a pixel at least, nothing else', () => {
    expect(STAR_OUT).toContain('vWant = size * uDpr * STAR_SPRITE;');
    // (the smallest star’s sprite is Astra’s smallest, 2.4 × 1.3 pixels)
    expect(SKY_STAR.size[0] * STAR_SPRITE).toBeCloseTo(2.4 * 1.3, 2);
    // (render.js: float r=length(gl_PointCoord-.5)*2.; float s=exp(-r*r*25.)+.13*exp(-r*r*5.5); gl_PointSize=max(1.,…))
    expect(STAR_PROFILE).toContain('float r = 2.0 * length(p) / max(across, 1.0);');
    expect(STAR_PROFILE).toContain('return exp(-r * r * 25.0) + 0.13 * exp(-r * r * 5.5);');
    expect(starQuad('x')).toBe('max(1.0, x)');
    expect(STAR_OUT).toContain(`vPx = ${starQuad('vWant')};`);
    expect(STAR_FRAG).toContain(STAR_PROFILE);
    expect(STAR_FRAG).toContain('gl_PointCoord - 0.5');
    // (no halo, no spikes, and no least width of the site’s own)
    expect(STAR_OUT + STAR_FRAG).not.toMatch(/halo|spikes|natural \/ width/);
  });

  it('takes a star’s amplitude through Astra’s decode, as its whole sky goes', () => {
    expect(ASTRA_SKY_LIGHT).toContain('.48 * pow(max(image, vec3(0.)), vec3(2.2)) + .009 * image');
    expect(STAR_FRAG).toContain('gl_FragColor = vec4(astraSkyLight(vColor * starProfile(p, vWant)), 1.0);');
    // (so a faint star is far fainter than a bright one: a tenth of the amplitude is under a hundredth of the light)
    const decode = (x) => 0.48 * x ** 2.2 + 0.009 * x;
    expect(decode(0.1) / decode(1)).toBeLessThan(0.01);
    expect(decode(2.1)).toBeCloseTo(2.47, 2);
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
