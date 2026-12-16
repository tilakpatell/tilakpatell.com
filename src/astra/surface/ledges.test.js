import { describe, expect, it } from 'vitest';
import { groundGLSL } from './ground.js';
import { BOTTOM, LEDGE, TOP, frameOf, ledgesGLSL, normalAt, pomHit, reliefAt, skyShare, sunShare } from './ledges.js';

// A cliff of beds 4 m apart: a soft shale from 0 to 2.5 m, a hard sandstone from 2.5 to 4 m, again and again.
const bedOf = (z) => {
  const base = Math.floor(z / 4) * 4, a = z - base;
  return a < 2.5 ? { bottom: base, thickness: 2.5, hard: 0 } : { bottom: base + 2.5, thickness: 1.5, hard: 1 };
};
// a vertical face looking down +x, the beds level
const face = frameOf([1, 0, 0], [0, 1, 0]);
// the sun at 25° over the horizon, straight onto the face
const rad = (d) => (d * Math.PI) / 180;
const sunAt = (deg, turn = 0) => [Math.cos(rad(deg)) * Math.cos(rad(turn)), Math.sin(rad(deg)), Math.cos(rad(deg)) * Math.sin(rad(turn))];

describe('the strata’s relief, from their hardness', () => {
  it('a hard bed stands out of the face and a soft one is cut back, within the bounds the march takes', () => {
    expect(reliefAt(4 + 2.5 + 0.75, bedOf)).toBeGreaterThan(0.3);
    expect(reliefAt(4 + 1.25, bedOf)).toBeLessThan(-0.2);
    for (let z = 0; z < 40; z += 0.01) {
      const r = reliefAt(z, bedOf);
      expect(r).toBeLessThanOrEqual(TOP + 1e-9);
      expect(r).toBeGreaterThanOrEqual(BOTTOM - 1e-9);
    }
  });
  it('a soft bed under a ledge is cut back deepest just under it: the undercut', () => {
    const r = (a) => reliefAt(4 + 2.5 * a, bedOf);
    expect(r(0.98)).toBeLessThan(r(0.5));
    expect(r(0.5)).toBeLessThan(r(0.1));
    // a soft bed with no ledge over it is cut back far less
    const soft = (z) => ({ bottom: Math.floor(z / 2) * 2, thickness: 2, hard: 0 });
    expect(reliefAt(1.96, soft)).toBeGreaterThan(r(0.98));
  });
  it('a bed thinner than about two pixels fades to the face, so a far cliff shows no relief it cannot resolve', () => {
    expect(reliefAt(4 + 3.2, bedOf, 0)).toBeGreaterThan(0.3);
    expect(reliefAt(4 + 3.2, bedOf, 3.5)).toBe(0);
    expect(reliefAt(4 + 1.2, bedOf, 6)).toBeCloseTo(0, 9);
  });
});

describe('the eye’s ray into the relief (parallax occlusion)', () => {
  // the first point along a ray that is inside the relief, by brute force
  const truth = (view, z0) => {
    const across = view[0], rise = view[1];
    for (let t = 0; t < 40; t += 1e-4) if (t * across <= reliefAt(z0 + t * rise, bedOf) - TOP) return t;
    return Infinity;
  };
  it('meets the profile where it is, at the first crossing, to a centimetre', () => {
    for (const [view, z0] of [[[-1, 0, 0], 5.0], [[-0.8, -0.6, 0], 7.3], [[-0.6, 0.8, 0], 1.1], [[-0.5, 0.3, 0.81], 9.9]]) {
      const v = view.map((x) => x / Math.hypot(...view)), t = pomHit(v, face, z0, bedOf, 0, 48);
      expect(Math.abs(t - truth(v, z0))).toBeLessThan(0.01);
    }
  });
  it('a ray from below meets the ledge’s underside before the cut-back bed above it', () => {
    // looking up at 45° from just under the ledge of the bed at 6.5..8 m: it stops at the ledge, short of the soft bed
    const v = [-Math.SQRT1_2, Math.SQRT1_2, 0], t = pomHit(v, face, 6.3, bedOf, 0, 48);
    const z = 6.3 + t * v[1];
    expect(z).toBeLessThan(8);
    expect(bedOf(z).hard).toBe(1);
  });
  it('a ray along the face, or out of it, does not go in', () => {
    expect(pomHit([0, 1, 0], face, 3, bedOf)).toBe(0);
    expect(pomHit([1, 0, 0], face, 3, bedOf)).toBe(0);
  });
});

describe('the sun past the ledges (soft self-shadow)', () => {
  // the ledge of the bed from 6.5 to 8 m stands over the soft bed from 4 to 6.5 m
  it('in a sun at 25°, the bed just under a ledge is in its shadow and the ledge’s own face is lit', () => {
    expect(sunShare(6.4, sunAt(25), face, bedOf)).toBeLessThan(0.05);
    expect(sunShare(7.3, sunAt(25), face, bedOf)).toBeGreaterThan(0.95);
  });
  it('the shadow is as tall as the ledge stands out times the sun’s rise: it grows as the sun climbs', () => {
    const band = (deg) => {
      let z = 6.49;
      while (z > 4 && sunShare(z, sunAt(deg), face, bedOf, 0, 48) < 0.5) z -= 0.01;
      return 6.5 - z;
    };
    const low = band(25), high = band(55);
    expect(high).toBeGreaterThan(low);
    // the ledge stands out 0.45 m over a bed cut back to it: the shadow of a 25° sun is 0.2 to 1.2 m tall
    expect(low).toBeGreaterThan(0.2);
    expect(low).toBeLessThan(1.2);
  });
  it('a sun behind the face leaves it in its own shade; a sun under the beds’ horizon casts no ledge’s shadow', () => {
    expect(sunShare(7, sunAt(25, 180), face, bedOf)).toBe(0);
    expect(sunShare(6.4, [1, -0.1, 0], face, bedOf)).toBe(1);
  });
  it('a sun to one side throws the same shadow by its rise against the face alone', () => {
    // turned 50° along the face, the sun’s rise over the face is steeper, so the shadow under a ledge is longer
    expect(sunShare(6.0, sunAt(25, 50), face, bedOf)).toBeLessThanOrEqual(sunShare(6.0, sunAt(25, 0), face, bedOf) + 1e-9);
  });
});

describe('the sky under the overhang', () => {
  it('an undercut loses most of its upper half; a ledge’s top and an open face see it all', () => {
    expect(skyShare(6.45, face, bedOf)).toBeLessThan(0.45);
    expect(skyShare(7.9, face, bedOf)).toBeGreaterThan(0.99);
    expect(skyShare(1, frameOf([1, 0, 0], [0, 1, 0]), () => ({ bottom: 0, thickness: 4, hard: 0 }))).toBe(1);
  });
  it('is never below the bounce (the lower half is open) or above 1', () => {
    for (let z = 0; z < 20; z += 0.05) {
      const s = skyShare(z, face, bedOf);
      expect(s).toBeGreaterThanOrEqual(LEDGE.bounce);
      expect(s).toBeLessThanOrEqual(1);
    }
  });
});

describe('the profile’s normal', () => {
  it('faces out on a ledge’s face and down on its underside', () => {
    const out = normalAt(7.3, face, bedOf), under = normalAt(6.5 + 0.04, face, bedOf, 0.02);
    expect(out[0]).toBeGreaterThan(0.95);
    expect(under[1]).toBeLessThan(-0.5);
  });
});

describe('the GLSL twin', () => {
  it('carries the same rules and the interface the composite calls', () => {
    expect(ledgesGLSL).toMatch(/struct LedgeOut\{[^}]*vec3 offset;[^}]*vec3 normal;[^}]*float sun;[^}]*float sky;/s);
    expect(ledgesGLSL).toContain('LedgeOut lgLedges(vec3 rel,vec3 n,vec3 u,float z,vec3 sun,float foot,float face,int steps)');
    expect(ledgesGLSL).toContain('lgBed(');
    const lit = (x) => { const t = String(x); return /[.e]/.test(t) ? t : `${t}.`; };
    for (const k of ['standMax', 'stand', 'cutMax', 'cut', 'penumbra', 'reach', 'lip', 'open', 'shelf']) expect(ledgesGLSL).toContain(lit(LEDGE[k]));
    expect(ledgesGLSL.replace(/\/\/.*$/gm, '')).not.toMatch(/\b(patch|sample|filter|input|output|common|partition|active|resource|out)\b(?!_)/);
  });
});

describe('in the ground’s composite', () => {
  it('reads the scans where the eye’s ray met the relief, and hands the ledges’ sun and sky to the light', () => {
    expect(groundGLSL).toContain('vec4 lgBed(float z){return cbBed(');
    expect(groundGLSL).toMatch(/LedgeOut L=lgLedges\(g\.rel,geo,g\.up,g\.height\+g\.lift,/);
    expect(groundGLSL).toContain('gsScan(k0,tile,');
    expect(groundGLSL).toMatch(/struct GroundOut\{[^}]*float sun;/);
    expect(groundGLSL).toContain('o.sun=L.sun;');
    expect(groundGLSL).toMatch(/o\.ao=[^;]*L\.sky\*/);
  });
});
