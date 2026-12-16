import { describe, expect, it } from 'vitest';
describe('a landmark part that names an ultra cut', () => {
  it('names a file that is there, beside its plain one', async () => {
    const { existsSync } = await import('node:fs');
    const { WORLDS } = await import('./planetTables.js');
    let n = 0;
    for (const w of WORLDS) for (const l of w.landmarks ?? []) for (const p of l.parts) {
      if (!p.ultra) continue;
      n++;
      expect(existsSync(`public/${p.ultra}`), `${w.id}: ${p.ultra}`).toBe(true);
      expect(p.ultra, w.id).toBe(p.url.replace(/^\//, '').replace(/\.glb$/, '.ultra.glb'));
    }
    expect(n).toBeGreaterThanOrEqual(3);
  });
});
