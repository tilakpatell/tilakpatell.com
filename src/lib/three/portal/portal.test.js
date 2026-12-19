import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closure, glslSites } from '../../../runtime/shadingClosure';
import { PORTAL_HALF } from './core';
import { createPortalDroplets as plainDroplets, createPortalFunnelGeometry, createPortalTunnelGeometry, funnelDepth } from './geometry';
import * as FO from './face';
import * as FN from './faceNodes';
import { createPortalTunnelMaterial } from './tunnel';
import { createPortalTunnelNodeMaterial } from './tunnelNodes';
import { atlasRamp } from './assets';

const here = (name) => fileURLToPath(new URL(`./${name}.js`, import.meta.url));
const FLAGS = ['transparent', 'premultipliedAlpha', 'depthWrite', 'side', 'toneMapped', 'blending'];

describe('the funnel a portal face is drawn on', () => {
  it('is a sculpted throat, never a flat card: deep at the eye, level past the lip', () => {
    const geo = createPortalFunnelGeometry({ radius: 2, depth: 0.3 });
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    let deepest = 0;
    for (let i = 0; i < pos.count; i++) {
      deepest = Math.min(deepest, pos.getZ(i));
      // (uv maps x and y straight across, so the atlas lands where the lip is)
      expect(uv.getX(i)).toBeCloseTo(0.5 + pos.getX(i) / 4, 6);
      expect(uv.getY(i)).toBeCloseTo(0.5 + pos.getY(i) / 4, 6);
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      if (r > 2 / PORTAL_HALF + 0.2) expect(Math.abs(pos.getZ(i))).toBeLessThan(1e-3);
    }
    expect(deepest).toBeCloseTo(-0.6, 3);
    expect(funnelDepth(0)).toBe(-1);
    expect(geo.index.count / 3).toBeGreaterThan(4000);
    expect(geo.userData.portal.lip).toBeCloseTo(2 / PORTAL_HALF, 9);
    // (one smooth surface: every normal faces the viewer’s side, none of them flat-shaded copies)
    const n = geo.attributes.normal;
    for (let i = 0; i < n.count; i++) expect(n.getZ(i)).toBeGreaterThan(0.2);
  });

  it('throws round drops in front of its rim, grown with the opening', () => {
    const d = plainDroplets({ count: 9, radius: PORTAL_HALF, seed: 4 });
    expect(d.mesh.isInstancedMesh).toBe(true);
    expect(d.mesh.geometry.type).toBe('SphereGeometry');
    expect(d.mesh.geometry.parameters).toMatchObject({ widthSegments: 14, heightSegments: 10 });
    d.update(2, 1);
    const m = d.mesh.instanceMatrix.array;
    for (let i = 0; i < 9; i++) {
      const [x, y, z] = [m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14]];
      expect(Math.hypot(x, y)).toBeGreaterThan(0.95);
      expect(Math.hypot(x, y)).toBeLessThan(1.45);
      expect(z).toBeGreaterThan(0);
    }
    d.update(2, 0);
    expect(Math.max(...Array.from({ length: 9 }, (_, i) => Math.abs(m[i * 16])))).toBeLessThan(1e-9);
    d.dispose();
  });
});

describe('the tunnel’s tube', () => {
  it('narrows to its far mouth, its seam one, and is closed there in the mouth’s own light', () => {
    const geo = createPortalTunnelGeometry({ rad: 4, len: 100, segs: 32, rings: 16 });
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const n = geo.attributes.normal;
    // (the near ring wide, the far ring narrow)
    expect(Math.hypot(pos.getX(0), pos.getY(0))).toBeGreaterThan(3.6);
    const far = 16 * 33;
    expect(Math.hypot(pos.getX(far), pos.getY(far))).toBeLessThan(1.6);
    expect(pos.getZ(far)).toBeCloseTo(-100, 6);
    for (let i = 0; i <= 16; i++) {
      const a = i * 33;
      const b = a + 32;
      for (const get of ['getX', 'getY', 'getZ']) expect(pos[get](a)).toBeCloseTo(pos[get](b), 4);
      expect([n.getX(a), n.getY(a), n.getZ(a)]).toEqual([n.getX(b), n.getY(b), n.getZ(b)]);
      // (its outside the front, so a BackSide material draws it from within)
      expect(pos.getX(a) * n.getX(a) + pos.getY(a) * n.getY(a)).toBeGreaterThan(0);
    }
    // (the cap at v = 1: the far mouth’s light)
    for (let i = (16 + 1) * 33; i < uv.count; i++) expect(uv.getY(i)).toBe(1);
  });
});

describe('the face’s material, on both renderers', () => {
  it('shares its uniforms by name, its flags and its aliases', () => {
    const a = FO.createPortalFaceMaterial({ seed: 3, blue: true, atlas: false, aliases: { t: 'uTime', open: 'uOpen' } });
    const b = FN.createPortalFaceNodeMaterial({ seed: 3, blue: true, atlas: false, aliases: { t: 'uTime', open: 'uOpen' } });
    expect(a.material.isShaderMaterial).toBe(true);
    expect(b.material.isNodeMaterial).toBe(true);
    expect(Object.keys(b.uniforms).sort()).toEqual(Object.keys(a.uniforms).sort());
    for (const k of FLAGS) expect([k, b.material[k]]).toEqual([k, a.material[k]]);
    expect(a.uniforms.t).toBe(a.uniforms.uTime);
    expect(b.uniforms.open).toBe(b.uniforms.uOpen);
    for (const m of [a, b]) {
      expect(m.uniforms.uSeed.value).toBe(3);
      expect(m.uniforms.uBlue.value).toBe(1);
      m.update(2.5, 0.4, { surge: 0.7, arc: 1, strike: 2, fade: 0.5, blue: false });
      expect([m.uniforms.uTime.value, m.uniforms.uOpen.value, m.uniforms.uSurge.value, m.uniforms.uArc.value, m.uniforms.uFade.value, m.uniforms.uBlue.value]).toEqual([2.5, 0.4, 0.7, 1, 0.5, 0]);
      m.dispose();
    }
  });

  it('draws the whole of the Houdini fluid, its relief heaved in 3D and eased off past the lip, under the hue-keeping shoulder', () => {
    const { material } = FO.createPortalFaceMaterial({ atlas: false });
    const vert = material.vertexShader;
    const frag = material.fragmentShader;
    expect(vert).toContain('p.z +=');
    expect(vert).toContain('1.0 - smoothstep(0.92, 1.1, dN)');
    expect(frag).toContain('sw_goo(luv, fr.x, fr.y, fr.z, glint)');
    expect(frag).toContain('smoothstep(0.10, 0.34, S.g)');
    expect(frag).toContain('sw_peak(col)');
    expect(FO.PORTAL_FACE_GLSL).toContain('const vec3 SW_G0 = vec3(0.001, 0.022, 0.003);');
    expect(FO.PORTAL_FACE_GLSL).toContain('const vec3 SW_G5 = vec3(0.95, 1.0, 0.42);');
    expect(FO.PORTAL_FACE_GLSL).toContain('#define SW_CEIL 1.45');
    material.dispose();
  });

  it('builds the face on its funnel with its drops, on both', () => {
    for (const F of [FO, FN]) {
      const p = F.createPortalFace({ lip: 2, atlas: false, droplets: 6, seed: 1 });
      expect(p.mesh.geometry.userData.portal.radius).toBeCloseTo(2 * PORTAL_HALF, 9);
      expect(p.mesh.children).toContain(p.droplets.mesh);
      expect(p.droplets.mesh.count).toBe(6);
      // (the drops wear the face’s fade and colour)
      expect(p.droplets.material.uniforms.uFade).toBe(p.uniforms.uFade);
      p.update(1, 1, { fade: 0.3 });
      expect(p.droplets.material.uniforms.uFade.value).toBe(0.3);
      p.dispose();
    }
  });

  it('fades its atlas in once it has come, from nothing', () => {
    const r = atlasRamp(100);
    expect(r.value).toBe(0);
    r.start(true);
    expect(r.value).toBe(1);
    r.value = 0;
    expect(r.value).toBe(0);
  });
});

describe('the tunnel’s material, on both renderers', () => {
  it('shares its uniforms by name and its flags, drawn from within', () => {
    const a = createPortalTunnelMaterial({ atlas: false, len: 120, mouth: 100 });
    const b = createPortalTunnelNodeMaterial({ atlas: false, len: 120, mouth: 100 });
    expect(Object.keys(b.uniforms).sort()).toEqual(Object.keys(a.uniforms).sort());
    for (const k of ['side', 'toneMapped']) expect([k, b.material[k]]).toEqual([k, a.material[k]]);
    for (const m of [a, b]) {
      expect(m.uniforms.uMouth.value).toBe(100);
      m.update(3, { fade: 0.5, exit: 0.25 });
      expect([m.uniforms.uTime.value, m.uniforms.uFade.value, m.uniforms.uExit.value]).toEqual([3, 0.5, 0.25]);
      m.dispose();
    }
    // (the wall rises to the far mouth’s light, so no dark ring shows between)
    expect(a.material.fragmentShader).toContain('smoothstep(uMouth * 0.5, uMouth, vZ)');
  });
});

describe('the node twins', () => {
  it('reach no GLSL', () => {
    for (const entry of ['faceNodes', 'tunnelNodes']) {
      const files = closure(here(entry), { read: (p) => readFileSync(p, 'utf8'), exists: existsSync });
      expect([...files].filter((f) => glslSites(readFileSync(f, 'utf8')).length)).toEqual([]);
    }
  });

  it('keep the classic side’s shader materials to two: the face’s and the tunnel’s', () => {
    const count = (name) => glslSites(readFileSync(here(name), 'utf8')).length;
    expect(['core', 'assets', 'geometry', 'shared', 'face', 'tunnel'].map(count)).toEqual([0, 0, 0, 0, 1, 1]);
  });
});
