import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ANGLES, KINDS, childArgs, runsOf } from './astra-ground-layers-proof.mjs';
import { SUBJECTS, plan } from './astra-cover-proof.mjs';

describe('the ground in layers proof', () => {
  it('runs one subject a kind, each to its own folder, with the four heights and standing', () => {
    const runs = runsOf({ OUT: 'out' });
    expect(runs.map((r) => r.subject)).toEqual(KINDS.map((k) => `layers-${k}`));
    for (const r of runs) {
      expect(SUBJECTS[r.subject]).toBeTruthy();
      expect(r.env.OUT.replace(/\\/g, '/')).toBe(`out/${r.subject}`);
      const rows = plan(r.subject, r.env.ONLY.split(','));
      expect(rows.filter((x) => x.level === 'ultra').map((x) => x.name)).toEqual(ANGLES);
      expect(rows.filter((x) => x.level === 'low').map((x) => x.km)).toEqual([2, 0.2, 0.02, 0.002]);
    }
  });
  it('takes the kinds asked for and refuses one it does not know', () => {
    expect(runsOf({ KINDS: 'ice' }).map((r) => r.subject)).toEqual(['layers-ice']);
    expect(() => runsOf({ KINDS: 'swamp' })).toThrow(/no such kind/);
  });
  it('passes its own node flags to each run, so the desktop’s hook (which puts the browser on the chip) reaches it', () => {
    const args = childArgs(['--import', 'file:///C:/runner/proof-hook.mjs'], 'layers-ice');
    expect(args.slice(0, 2)).toEqual(['--import', 'file:///C:/runner/proof-hook.mjs']);
    expect(args[2].replace(/\\/g, '/')).toMatch(/scripts\/astra-cover-proof\.mjs$/);
    expect(args[3]).toBe('layers-ice');
  });
  it('is a script the desktop can run: it starts node by its own path, not a POSIX shell', () => {
    const text = readFileSync(new URL('./astra-ground-layers-proof.mjs', import.meta.url), 'utf8');
    expect(text).toMatch(/process\.execPath/);
    expect(text).not.toMatch(/shell:\s*true/);
  });
});
