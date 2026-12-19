import { describe, expect, it } from 'vitest';
import { REALITIES, RIFT_FRAG } from './crossingRift';
import { BUBBLE_PALETTES } from '../curve/bubbles';
import { RICK_PORTAL_LIGHT_DISPLAY } from '../../lib/three/rickPortal';
import { PORTAL_FACE_2D_GLSL, PORTAL_FACE_GLSL, PORTAL_GOO_GLSL } from '../../lib/three/portal/face';
import { PORTAL_TUNNEL_GLSL, PORTAL_WALL_GLSL } from '../../lib/three/portal/tunnel';
import { EXIT_GLSL } from './riftExit';

const UNIFORMS = ['uView', 'uTime', 'uMouth', 'uEye', 'uShot', 'uFrameX', 'uFrameY', 'uJoin', 'uSee', 'uIn', 'uOut', 'uHome', 'uSeed', 'uFaceTime', 'uFaceSeed', 'uFaceSpin', 'uFaceEffect'];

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

  it('draws the handed-off face and the far mouth with the unified Houdini fluid shader in both directions', () => {
    expect(RIFT_FRAG).toContain(PORTAL_FACE_GLSL);
    expect(RIFT_FRAG).toContain(PORTAL_GOO_GLSL);
    expect(RIFT_FRAG).toContain(PORTAL_FACE_2D_GLSL);
    expect(RIFT_FRAG).toContain(PORTAL_TUNNEL_GLSL);
    expect(RIFT_FRAG).toContain(PORTAL_WALL_GLSL);
    expect(RIFT_FRAG).toContain(RICK_PORTAL_LIGHT_DISPLAY);
    expect(RIFT_FRAG).toContain('vec2 qf = vec2(dot(uFrameX, qh), dot(uFrameY, qh));');
    expect(RIFT_FRAG).toContain('rickPortalLightDisplay(mouthFace(qf))');
    expect(RIFT_FRAG).toContain('rickPortalLightDisplay(portalFace2D(exitUV, uFaceTime, 2.3, 0.0, 0.0, uHasAtlas))');
  });

  it('rides the flume both ways, the exit down it in the flume’s own perspective', () => {
    // (the owner: “the portal back should also have a tunnel effect”)
    expect(RIFT_FRAG).toContain(EXIT_GLSL);
    expect(RIFT_FRAG).toContain('float De = exitDepth(s, uOut, corner);');
    expect(RIFT_FRAG).toContain('float depth = FLUME_LENS / r;');
    expect(RIFT_FRAG).toContain('vec3 c = flume(d, De, s);');
    expect(RIFT_FRAG).not.toMatch(/uHome < 0\.5 \? flume\(/);
  });

  it('draws the exit as a ring of goo with the map’s face down a funnel in it, and where it goes in its eye', () => {
    // (the owner: the tunnel’s end was “the portal but 2D”)
    expect(RIFT_FRAG).toContain('vec4 ex = exitView(farP, bendNow, De, R, s);');
    expect(RIFT_FRAG).toMatch(/vec2 exitUV = o - e \* \(1\.0 - clamp\(length\(o\), 0\.0, 1\.0\)\);/);
    expect(RIFT_FRAG).toContain('uHome < 0.5 ? curveSpace(');
    expect(RIFT_FRAG).toContain('col *= 1.0 - clear;');
  });

  it('lets the page’s own goo show through its goo, where the map dived into its portal, but never through the gulp', () => {
    // (the owner: “just use the map one”)
    expect(RIFT_FRAG).toMatch(/vec4 col = vec4\(far, 1\.0\) \* \(1\.0 - goo\.a \* hole\) \+ goo \* hole \* \(1\.0 - uSee\);/);
    expect(RIFT_FRAG).toMatch(/col = uIn < 0\.0 \? goo \* \(1\.0 - uSee\) : col;/);
  });
});
