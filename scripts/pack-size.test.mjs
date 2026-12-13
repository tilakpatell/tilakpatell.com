import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACKS } from '../src/components/worlds/packs.js';
import { listedBytes, publicFiles } from './pack-check.mjs';

const PUBLIC = join(import.meta.dirname, '..', 'public');
const MB = 1024 * 1024;
const FIT = 0.9; // the list at least this share of what is declared: a size left behind as files go is caught too

describe('a pack’s declared install size', () => {
  const all = publicFiles(PUBLIC);
  const declared = Object.values(PACKS).filter((p) => p.mb != null);

  it('is declared by C-137’s pack, the one whose list outgrew its world’s figure', () => {
    expect(declared.map((p) => p.id)).toContain('/c-137');
  });

  it.each(declared.map((p) => [p.id, p]))('agrees with what %s lists under public/', (_, pack) => {
    const mb = listedBytes(pack, PUBLIC, all) / MB;
    expect(mb, `${pack.id} lists ${mb.toFixed(1)} MB against the ${pack.mb} it declares`).toBeLessThanOrEqual(pack.mb);
    expect(mb, `${pack.id} lists ${mb.toFixed(1)} MB, under ${FIT * 100} % of the ${pack.mb} it declares`).toBeGreaterThanOrEqual(FIT * pack.mb);
  });

  it('counts each listed file once, a url a glob also takes included, and nothing for a file not there', () => {
    const site = join(import.meta.dirname, 'fixtures/packs/site');
    const files = publicFiles(site);
    const one = listedBytes({ urls: ['/models/w/tree.glb'] }, site, files);
    expect(one).toBeGreaterThan(0);
    expect(listedBytes({ urls: ['/models/w/tree.glb'], globs: ['/models/w/tree.glb'] }, site, files)).toBe(one);
    expect(listedBytes({ globs: ['/models/w/*.glb'] }, site, files)).toBe(one + listedBytes({ urls: ['/models/w/plane.glb'] }, site, files));
    expect(listedBytes({ urls: ['/not/there.glb'] }, site, files)).toBe(0);
  });
});
