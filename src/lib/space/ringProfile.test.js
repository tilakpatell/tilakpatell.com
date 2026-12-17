import { describe, expect, it } from 'vitest';
import { RING_PROFILE, ringPack, ringProfile, ringTauAt } from './ringProfile';

const W = 4096; // (a quarter of the strip: the same ring box-filtered, quick enough for a test)

describe('a ring’s structure from its seed', () => {
  it('is the same ring for the same seed and another for another', () => {
    const a = ringProfile(1234, { width: W });
    const b = ringProfile(1234, { width: W });
    const c = ringProfile(98765, { width: W });
    expect(Array.from(a.alpha)).toEqual(Array.from(b.alpha));
    expect(Array.from(a.alpha)).not.toEqual(Array.from(c.alpha));
  });
  it('gives every family, in about its share', () => {
    const seen = {};
    for (let s = 0; s < 400; s++) {
      // (the family is the stream's first draw: no need to build the ring to know it)
      const p = ringProfile(s * 2654435761, { width: 64 });
      seen[p.family] = (seen[p.family] ?? 0) + 1;
    }
    for (const [name, w] of Object.entries(RING_PROFILE.families)) expect(seen[name] / 400, name).toBeGreaterThan(w * 0.6);
  });
  it('holds what blocks light to [0, 1), τ finite and α = 1 − e^−τ', () => {
    for (const seed of [1, 2, 3, 77, 4242]) {
      const p = ringProfile(seed, { width: W });
      for (let i = 0; i < W; i += 7) {
        expect(p.alpha[i]).toBeGreaterThanOrEqual(0);
        expect(p.alpha[i]).toBeLessThan(1);
        expect(Number.isFinite(p.tau[i])).toBe(true);
        expect(1 - Math.exp(-p.tau[i])).toBeCloseTo(p.alpha[i], 5);
        for (const ch of ['bright', 'dust', 'tint']) expect(p[ch][i], ch).toBeGreaterThanOrEqual(0);
        expect(p.dust[i]).toBeLessThanOrEqual(1);
      }
    }
  });
  it('builds a Saturn-like ring: a dense zone, cleared gaps, ringlets and density waves resolved', () => {
    let seed = 0;
    let p;
    do p = ringProfile(++seed, { width: W });
    while (p.family !== 'icy' || p.waves.length === 0);
    let most = 0;
    for (const t of p.tau) most = Math.max(most, t);
    expect(most).toBeGreaterThan(1);
    expect(p.gaps.length).toBeGreaterThan(0);
    // (a gap's middle is near empty)
    const g = p.gaps[0];
    expect(ringTauAt(p, (g.a + g.b) / 2)).toBeLessThan(0.1 * most);
    // (a wave's last crest is no finer than one and a half of the finest feature)
    for (const w of p.waves) expect(w.L / w.cycles).toBeGreaterThanOrEqual(RING_PROFILE.finest * 1.5 - 1e-12);
    // (its brightest particles where it is dense: Saturn's B ring is its brightest)
    let iDense = 0;
    for (let i = 0; i < W; i++) if (p.tau[i] > p.tau[iDense]) iDense = i;
    expect(p.bright[iDense]).toBeGreaterThan(0.4);
  });
  it('bands its dense ring by its particles’ brightness, as Cassini saw the B ring lit', () => {
    // (thicker than τ ≈ 1 the lit face is as bright as its particles: its banding is theirs)
    const p = ringProfile(6, { width: W });
    expect(p.family).toBe('icy');
    const ln = [];
    for (let i = 0; i < W; i++) if (p.tau[i] > 1) ln.push(Math.log(p.bright[i]));
    const mean = ln.reduce((a, b) => a + b, 0) / ln.length;
    const sd = Math.sqrt(ln.reduce((a, b) => a + (b - mean) ** 2, 0) / ln.length);
    expect(sd).toBeGreaterThan(0.1);
    expect(sd).toBeLessThan(0.35);
    for (const b of p.bright) expect(b).toBeLessThanOrEqual(0.9);
  });
  it('gives the faint inner ring its plateaus and ringlets, and the division its own faint ringlets, at Cassini’s widths', () => {
    let seed = 0;
    let p;
    do p = ringProfile(++seed, { width: W });
    while (p.family !== 'icy' || !p.zones.some((z) => z.k === 'C') || !p.zones.some((z) => z.k === 'D'));
    const C = p.zones.find((z) => z.k === 'C');
    const D = p.zones.find((z) => z.k === 'D');
    const inside = (z, x) => x.a >= z.a && x.b <= z.b;
    // (a hundred km is 0.0016 of the span: no feature narrower than 20 km, none wider than 1,000)
    const cRinglets = p.ringlets.filter((r) => inside(C, r));
    expect(cRinglets.length).toBeGreaterThanOrEqual(2);
    for (const r of cRinglets) expect(r.b - r.a).toBeGreaterThanOrEqual(20 / 62000 - 1e-9);
    // (the division is never a clean black gap: τ there stays above nothing across most of it)
    const dRinglets = p.ringlets.filter((r) => inside(D, r));
    expect(dRinglets.length).toBeGreaterThanOrEqual(3);
    let lit = 0;
    let n = 0;
    for (let i = Math.ceil(D.a * W); i < Math.floor(D.b * W); i++, n++) if (p.tau[i] > 0.03) lit++;
    expect(lit / n).toBeGreaterThan(0.6);
  });
  it('is the same ring at a narrower strip, box-filtered', () => {
    const wide = ringProfile(31337, { width: 8192 });
    const narrow = ringProfile(31337, { width: 1024 });
    expect(narrow.mean).toBeCloseTo(wide.mean, 2);
  });
  it('packs alpha, albedo, dust and tint into a texel', () => {
    const p = ringProfile(5, { width: 256 });
    const d = ringPack(p);
    expect(d.length).toBe(256 * 4);
    expect([d[40], d[41], d[42], d[43]]).toEqual([p.alpha[10], p.bright[10], p.dust[10], p.tint[10]]);
    expect(ringTauAt(p, -0.1)).toBe(0);
    expect(ringTauAt(p, 1)).toBe(0);
  });
});
