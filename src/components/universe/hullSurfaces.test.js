import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../../lib/three/built/roomRules';
import { sizeOf } from '../../lib/three/built/maps';
import { SURFACES as HOME } from './places/home/station/home/exterior';
import { BAKED, KINDS, bakedPaint, loadBaked, surfaceUrl } from './hullSurfaces';

const pub = (url) => fileURLToPath(new URL(`../../../public${url}`, import.meta.url));
const levelSizes = (name) => [...new Set(Object.values(LEVELS).map((l) => sizeOf(name, { tex: l.tex, deck: l.deck })))].sort((a, b) => a - b);

describe('the Home hull’s surfaces made ahead', () => {
  it('bakes every surface the Home hull asks for, at every size a level gives it', () => {
    expect(Object.keys(BAKED).sort()).toEqual([...HOME].sort());
    for (const name of HOME) expect([...BAKED[name]].sort((a, b) => a - b)).toEqual(levelSizes(name));
  });

  it('has each baked file on disk', () => {
    for (const [name, sizes] of Object.entries(BAKED)) for (const size of sizes) for (const kind of KINDS) expect(existsSync(pub(surfaceUrl(name, size, kind))), surfaceUrl(name, size, kind)).toBe(true);
  });

  it('loads the baked ones at the size asked for, and leaves out a size not baked or a file that fails', async () => {
    const fetch = vi.fn(async (url) => (url.includes('foil') ? { ok: false, status: 404 } : { ok: true, blob: async () => url }));
    const decode = vi.fn(async (blob) => `bitmap:${blob}`);
    const sizes = { plating: 1024, micro: 512, foil: 512, solar: 300 };
    const got = await loadBaked(['plating', 'micro', 'foil', 'solar', 'unknown'], (n) => sizes[n] ?? 512, { fetch, decode });
    expect([...got.keys()].sort()).toEqual(['micro', 'plating']);
    expect(got.get('plating')).toEqual({ size: 1024, colour: `bitmap:${surfaceUrl('plating', 1024, 'colour')}`, normal: `bitmap:${surfaceUrl('plating', 1024, 'normal')}`, orm: `bitmap:${surfaceUrl('plating', 1024, 'orm')}`, cut: null });
    expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('solar'));
  });

  it('paints what was not baked, or was baked at another size', () => {
    const baked = new Map([['plating', { size: 1024, colour: 'c' }]]);
    const paint = vi.fn((name, size) => ({ painted: `${name}-${size}` }));
    const p = bakedPaint(baked, paint);
    expect(p('plating', 1024)).toEqual({ size: 1024, colour: 'c' });
    expect(p('plating', 512)).toEqual({ painted: 'plating-512' });
    expect(p('foil', 512)).toEqual({ painted: 'foil-512' });
  });
});
