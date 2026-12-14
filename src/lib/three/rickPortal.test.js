import { describe, expect, it } from 'vitest';
import { RICK_PORTAL_GLSL, RICK_PORTAL_KEY, RICK_PORTAL_LIGHT, RICK_PORTAL_LIGHT_DISPLAY, RICK_PORTAL_LIGHT_GLSL, RICK_PORTAL_NOISE } from './rickPortal';
import { exposureOf } from './filmTone';
import { KEY as MAP_KEY } from '../../components/universe/lighting';
import { KEY as CURVE_KEY } from '../../components/curve/look';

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
    // (and its core is far past what a picture holds: the lens burns it out)
    expect(RICK_PORTAL_LIGHT).toMatch(/exp\(-eye \* eye\) \* 10\.0/);
  });

  it('comes with its noise, or without for a shader that has it', () => {
    expect(RICK_PORTAL_LIGHT_GLSL).toContain(RICK_PORTAL_NOISE);
    expect(RICK_PORTAL_LIGHT_GLSL).toContain(RICK_PORTAL_LIGHT);
    expect(RICK_PORTAL_LIGHT).not.toContain('float rf_hash(vec2 p)');
  });

  it('is shown on a raw canvas at the exposure of the maps it stands in', () => {
    expect(RICK_PORTAL_KEY).toBe(MAP_KEY);
    expect(RICK_PORTAL_KEY).toBe(CURVE_KEY);
    expect(RICK_PORTAL_LIGHT_DISPLAY).toContain(`film(c.rgb * ${exposureOf(MAP_KEY).toFixed(6)})`);
  });
});
