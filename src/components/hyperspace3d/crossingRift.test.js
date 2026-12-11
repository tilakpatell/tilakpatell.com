import { describe, expect, it } from 'vitest';
import { REALITIES, RIFT_FRAG } from './crossingRift';
import { BUBBLE_PALETTES } from '../curve/bubbles';
import PORTAL_DRAW from '../curve/portalDraw.js?raw';

const UNIFORMS = ['uView', 'uTime', 'uMouth', 'uEye', 'uShot', 'uFrameX', 'uFrameY', 'uJoin', 'uSee', 'uIn', 'uOut', 'uHome', 'uSeed'];
const vec3 = (hex) => [16, 8, 0].map((b) => ((parseInt(hex.slice(1), 16) >> b) & 255) / 255);

describe('the Rick and Morty crossings’ picture', () => {
  it('paints the Curve’s realities as its wall does', () => {
    expect(REALITIES).toEqual(BUBBLE_PALETTES.map((p) => [p.a, p.b, p.rim]));
  });

  it('takes every uniform the crossing’s scene sets', () => {
    for (const u of UNIFORMS) expect(RIFT_FRAG).toMatch(new RegExp(`uniform \\w+ ${u};`));
  });

  it('has each reality’s colours written into it', () => {
    // (sRGB to the shader's linear, three places each)
    expect(RIFT_FRAG.match(/if \(i < \d\.5\) return vec3/g)).toHaveLength(REALITIES.length * 3);
  });

  it('draws Rick’s portal home as the Curve draws it, in its own greens, so the mouth that takes it up is the same', () => {
    expect(RIFT_FRAG).toMatch(/vec4 curvePortal\(vec2 q, float t\)/);
    const greens = [...PORTAL_DRAW.matchAll(/new THREE\.Color\('(#[0-9a-f]{6})'\)/g)].map((m) => m[1]);
    expect(greens).toHaveLength(3);
    for (const hex of greens) expect(RIFT_FRAG).toContain(`vec3(${vec3(hex).map((v) => v.toFixed(3)).join(', ')})`);
    expect(RIFT_FRAG).toMatch(/vec2 qf = vec2\(dot\(uFrameX, qh\), dot\(uFrameY, qh\)\);/);
    expect(RIFT_FRAG).toMatch(/uHome > 0\.5 \? curvePortal\(qf, uTime\)/);
  });

  it('opens the Rift’s mouth going in on the page’s own portal too, in its frame, its lip inked there', () => {
    expect(RIFT_FRAG).toMatch(/: portal\(qf, uTime \* 1\.2, 1\.0, uSeed\)/);
    expect(RIFT_FRAG).toMatch(/float lipD = length\(qf\);/);
  });

  it('lets the page’s own goo show through its goo, where the map dived into its portal, but never through the gulp', () => {
    // (the owner: “just use the map one”)
    expect(RIFT_FRAG).toMatch(/vec4 col = vec4\(far, 1\.0\) \* \(1\.0 - goo\.a \* hole\) \+ goo \* hole \* \(1\.0 - uSee\);/);
    expect(RIFT_FRAG).toMatch(/col = uIn < 0\.0 \? goo \* \(1\.0 - uSee\) : col;/);
  });
});
