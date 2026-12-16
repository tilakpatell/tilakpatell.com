import { describe, expect, it } from 'vitest';
import { RICK_PORTAL_CEILING, RICK_PORTAL_GLSL, RICK_PORTAL_KEY, RICK_PORTAL_LIGHT, RICK_PORTAL_LIGHT_DISPLAY, RICK_PORTAL_LIGHT_GLSL, RICK_PORTAL_NOISE } from './rickPortal';
import { METER, exposureOf, film, glareLine } from './filmTone';

// the lines that say where the lip is: a ship meets the portal there, and the crossing takes the face up there
const LIP = [
  'float lump = (rf_fbm(ring * 1.35 + vec2(seed * 3.1, t * 0.2)) - 0.5) * 0.2 * (1.0 + surge * 0.7);',
  'float splash = pow(rf_noise(ring * 3.4 + vec2(seed, t * 0.16)), 4.0) * 0.17;',
  'float ripple = 0.011 * sin(a * 17.0 + t * 2.3) + 0.006 * sin(a * 29.0 - t * 3.4);',
  'float swell = sin(burp * 3.14159) * 0.06 + surge * 0.045;',
  'float d = r / (1.0 + lump + splash + ripple + swell);',
  'float inside = rf_fall(1.012, 0.994, d);',
];

describe('Rick’s portal as light', () => {
  it('keeps the cel’s lip to the last number', () => {
    for (const line of LIP) {
      expect(RICK_PORTAL_GLSL, line).toContain(line);
      expect(RICK_PORTAL_LIGHT, line).toContain(line);
    }
  });

  it('takes the cel’s arguments, so a scene can wear either face', () => {
    const args = '(vec2 o, float t, float seed, float reach, float burp, float spinAngle, float surge, float arc, float strike)';
    expect(RICK_PORTAL_GLSL).toContain(`vec4 rickPortalFace${args}`);
    expect(RICK_PORTAL_LIGHT).toContain(`vec4 rickPortalLightFace${args}`);
    expect(RICK_PORTAL_LIGHT).toContain('vec4 rickPortalLight(vec2 p, float t)');
  });

  it('is light and not paint: no ink, no flat tone, no transfer of its own', () => {
    expect(RICK_PORTAL_LIGHT).not.toMatch(/rf_paint|RF_PIT|RF_ARM|RF_BODY|colorspace_fragment/);
  });

  it('holds its arms however near the lens comes: the gas under a ceiling the film draws short of white', () => {
    expect(RICK_PORTAL_LIGHT).toContain(`#define RF_CEILING ${RICK_PORTAL_CEILING.toFixed(2)}`);
    const eased = RICK_PORTAL_LIGHT.indexOf('light *= RF_CEILING * (1.0 - exp(-peak / RF_CEILING)) / max(peak, 1e-4);');
    expect(eased).toBeGreaterThan(0);
    // (at the maps' exposure the ceiling is a pale green with room over it, and no part of the gas is glare)
    const exposure = exposureOf(RICK_PORTAL_KEY);
    const shown = film(RICK_PORTAL_CEILING * exposure);
    expect(shown).toBeLessThan(METER.white - 0.02);
    expect(shown).toBeGreaterThan(0.8);
    expect(RICK_PORTAL_CEILING).toBeLessThan(glareLine(exposure));
    // every part of the gas is under it: the arms, the lip, the ring that runs out, the bolts' own light
    for (const part of ['1.45 * heat', 'exp(-ld * ld) * 1.2', 'shock * 9.0', 'halo * 1.4']) {
      const at = RICK_PORTAL_LIGHT.indexOf(part);
      expect(at, part).toBeGreaterThan(0);
      expect(at, part).toBeLessThan(eased);
    }
    // only a point of light at the bottom and the bolts' threads pass it, added after: a glare, never a field
    const core = RICK_PORTAL_LIGHT.indexOf('exp(-eye * eye) * 6.0');
    expect(core).toBeGreaterThan(eased);
    expect(RICK_PORTAL_LIGHT.indexOf('bolt * 8.0 * arc')).toBeGreaterThan(eased);
    expect(6 * 0.8).toBeGreaterThan(glareLine(exposure));
    expect(RICK_PORTAL_LIGHT).toContain('float eye = d / (0.05 * (1.0 + surge * 0.55));');
  });

  it('comes with its noise, or without for a shader that has it', () => {
    expect(RICK_PORTAL_LIGHT_GLSL).toContain(RICK_PORTAL_NOISE);
    expect(RICK_PORTAL_LIGHT_GLSL).toContain(RICK_PORTAL_LIGHT);
    expect(RICK_PORTAL_LIGHT).not.toContain('float rf_hash(vec2 p)');
  });

  it('is shown on a raw canvas through the film, at the exposure of its key', () => {
    // (that its key is the universe map's and the Curve's is held where they are: curve/draw.test.js)
    expect(RICK_PORTAL_LIGHT_DISPLAY).toContain(`film(c.rgb * ${exposureOf(RICK_PORTAL_KEY).toFixed(6)})`);
    expect(RICK_PORTAL_LIGHT_DISPLAY).toContain('vec3 film(vec3 x)');
  });
});
