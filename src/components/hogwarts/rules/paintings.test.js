import { describe, expect, it } from 'vitest';
import { CATALOGUE, KINDS, PAPER, cellRect, frameFor, hang, plan, rand, salon, subjectOf } from './paintings';
import { SUBJECTS } from './portraits';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the castle’s pictures', () => {
  it('catalogues every kind, each picture once, each with a shape and a seed', () => {
    const ids = CATALOGUE.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of KINDS) expect(CATALOGUE.some((s) => s.kind === k), k).toBe(true);
    for (const s of CATALOGUE) {
      expect(s.aspect, s.id).toBeGreaterThan(0.4);
      expect(s.aspect, s.id).toBeLessThan(2.2);
      expect(Number.isFinite(s.seed), s.id).toBe(true);
    }
    expect(CATALOGUE.length).toBeGreaterThan(100);
  });

  it('paints every named sitter of the staircase, and the Fat Lady’s two faces', () => {
    for (const s of SUBJECTS) expect(subjectOf(s.id), s.id).not.toBeNull();
    for (const id of ['fatlady', 'fatladyBack', 'empty']) expect(subjectOf(id)).not.toBeNull();
  });

  it('turns a sitter’s eyes for a variant, and knows no variant of nothing', () => {
    expect(subjectOf('violet@-1')).toMatchObject({ id: 'violet@-1', look: -1, kind: 'portrait' });
    expect(subjectOf('violet@1').look).toBe(1);
    expect(subjectOf('nobody@1')).toBeNull();
    expect(subjectOf('violet@x')).toBeNull();
  });

  it('cuts a wall into pieces that stay inside it, never overlap, and are never too small', () => {
    const rect = { x: 0, y: 0, w: 3.4, h: 4.2 };
    for (let seed = 1; seed < 30; seed++) {
      const ps = salon(rect, rand(seed), { min: 0.6, max: 2, gap: 0.2 });
      expect(ps.length).toBeGreaterThan(0);
      for (const p of ps) {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.x + p.w).toBeLessThanOrEqual(rect.w + 1e-9);
        expect(p.y + p.h).toBeLessThanOrEqual(rect.h + 1e-9);
        expect(Math.min(p.w, p.h)).toBeGreaterThan(0.6 * 0.7 - 1e-9);
      }
      for (let i = 0; i < ps.length; i++)
        for (let j = i + 1; j < ps.length; j++) {
          const [a, b] = [ps[i], ps[j]];
          const apart = a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9;
          expect(apart).toBe(true);
        }
    }
  });

  it('hangs nothing twice within sight while the catalogue has enough, and fits each picture in its spot', () => {
    const spots = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, at: [(i % 10) * 1.5, 2 + Math.floor(i / 10) * 1.5, 0], w: 1.2, h: 1.4 }));
    const hung = hang(spots, { seed: 3, apart: 10, kinds: ['portrait', 'landscape'] });
    for (const h of hung) {
      expect(h.subject).toBeTruthy();
      expect(h.w).toBeLessThanOrEqual(1.2 + 1e-9);
      expect(h.h).toBeLessThanOrEqual(1.4 + 1e-9);
      expect(h.w / h.h).toBeCloseTo(subjectOf(h.subject).aspect, 6);
    }
    for (let i = 0; i < hung.length; i++) for (let j = i + 1; j < hung.length; j++) if (hung[i].subject === hung[j].subject) expect(dist(hung[i].at, hung[j].at)).toBeGreaterThanOrEqual(10);
  });

  it('never hangs a picture with writing on it mirrored, nor a named sitter by chance', () => {
    const spots = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, at: [i, 2, 0], w: 1, h: 1, kinds: KINDS }));
    const hung = hang(spots, { seed: 9, apart: 4 });
    for (const h of hung) {
      if (PAPER.has(subjectOf(h.subject).kind)) expect(h.flip, h.subject).toBe(false);
      expect(SUBJECTS.map((s) => s.id)).not.toContain(h.subject);
    }
    expect(hang([{ id: 'a', at: [0, 0, 0], w: 1, h: 1.3, subject: 'violet' }])[0]).toMatchObject({ subject: 'violet', flip: false });
  });

  it('frames a tapestry on a rod, paper in wood, the rest in gilt, oak, black or an oval', () => {
    const r = rand(5);
    expect(frameFor(subjectOf('t0'), r)).toBe('rod');
    expect(frameFor(subjectOf('m0'), r)).toBe('oak');
    expect(frameFor(subjectOf('b0'), r)).toBe('ebony');
    for (let i = 0; i < 40; i++) expect(['gilt', 'oak', 'ebony', 'oval']).toContain(frameFor(subjectOf(`p${i}`), r));
  });

  it('puts a frame’s other faces in its own atlas, and no atlas over its cells', () => {
    const named = ['cadogan', 'violet', 'quill', 'empty'];
    const frames = [
      ...named.slice(0, 3).map((s, i) => ({ id: `n${i}`, subject: s, fine: true, group: 'named', also: ['empty', 'cadogan'] })),
      ...Array.from({ length: 80 }, (_, i) => ({ id: `c${i}`, subject: `p${i % 60}` })),
    ];
    const { atlases, where } = plan(frames, { per: 16, coarsePer: 32 });
    for (const a of atlases) expect(a.ids.length).toBeLessThanOrEqual(a.fine ? 16 : 32);
    for (const f of frames) {
      const a = atlases[where[f.id]];
      expect(a.ids).toContain(f.subject);
      for (const o of f.also ?? []) expect(a.ids).toContain(o);
    }
    expect(atlases.filter((a) => !a.fine)).toHaveLength(2);
  });

  it('lays a picture inside its cell, its shape kept, a gutter round it', () => {
    for (const aspect of [0.6, 1, 1.7])
      for (let i = 0; i < 16; i++) {
        const r = cellRect(i, { grid: 4, size: 2048, aspect });
        const col = i % 4;
        const row = Math.floor(i / 4);
        expect(r.x).toBeGreaterThanOrEqual(col * 512 + 2.9);
        expect(r.y).toBeGreaterThanOrEqual(row * 512 + 2.9);
        expect(r.x + r.w).toBeLessThanOrEqual((col + 1) * 512 - 2.9);
        expect(r.y + r.h).toBeLessThanOrEqual((row + 1) * 512 - 2.9);
        expect(r.w / r.h).toBeCloseTo(aspect, 6);
        expect(r.uv[2]).toBeGreaterThan(0);
      }
  });
});
