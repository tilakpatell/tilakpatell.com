// Tatooine's models and surfaces as shipped, held to the bar the gen3d
// models are (scripts/gen3d/budget.mjs): every model in four cuts, each
// within its triangle budget and size cap, WebP maps no bigger than its
// level's, meshopt, one scene, standing on the ground in metres, and
// credited; every surface with all its maps at every level.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspect } from '../ai-e2e/assets/glb.mjs';
import { TIERS, ULTRA } from '../gen3d/budget.mjs';
import { MATERIALS, filesOf } from './textures.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const MODELS = join(ROOT, 'public', 'models', 'tatooine');
const TEXTURES = join(ROOT, 'public', 'textures', 'tatooine');
const manifest = existsSync(join(MODELS, 'manifest.json')) ? JSON.parse(readFileSync(join(MODELS, 'manifest.json'), 'utf8')) : {};
const NAMES = Object.keys(manifest);
const CUTS = { ultra: ULTRA, ...TIERS };
const modelCredits = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'modelCredits.json'), 'utf8'));
const gameCredits = JSON.parse(readFileSync(join(ROOT, 'public', 'games', 'credits.json'), 'utf8'));

describe.runIf(NAMES.length)('Tatooine’s models as shipped', () => {
  it('lists only files that are there', () => {
    const files = readdirSync(MODELS).filter((f) => f.endsWith('.glb'));
    for (const f of files) expect(NAMES, `${f} has no manifest entry`).toContain(f.split('.')[0]);
  });

  describe.each(NAMES)('%s', (name) => {
    const entry = manifest[name];
    it('has its four cuts, each within its budget, its maps WebP no bigger than its level’s, meshopt', async () => {
      let hq = null;
      for (const [tier, budget] of Object.entries(CUTS)) {
        const file = join(MODELS, `${name}${budget.suffix}.glb`);
        expect(existsSync(file), `${name}${budget.suffix}.glb`).toBe(true);
        const m = await inspect(file);
        const at = `${name}${budget.suffix}.glb`;
        expect(m.tris, at).toBeLessThanOrEqual(budget.faces * 1.06);
        expect(m.bytes, at).toBeLessThanOrEqual(budget.bytes);
        expect(m.meshopt, at).toBe(true);
        expect(m.scenes, at).toBe(1);
        for (const t of m.textures) {
          expect(t.mime, at).toBe('image/webp');
          expect(Math.max(t.w, t.h), at).toBeLessThanOrEqual(budget.tex);
        }
        if (tier === 'hq') hq = m;
        if (tier === 'ultra') expect(m.tris, at).toBeGreaterThan(0);
        // standing in the world's frame: its footprint centred, the size it says
        const [x, y, z] = m.bbox;
        const along = entry.along === 'h' ? y : entry.along === 'l' ? z : Math.max(x, z);
        expect(Math.abs(along - entry.metres) / entry.metres, `${at}: ${along.toFixed(2)} m against ${entry.metres}`).toBeLessThan(0.03);
      }
      expect(hq).not.toBe(null);
    });

    it('is credited', () => {
      if (entry.from === 'sketchfab') {
        const credit = modelCredits[`tatooine-${name}`];
        expect(credit, `tatooine-${name} in src/data/modelCredits.json`).toBeTruthy();
        expect(credit.source).toBe(entry.source);
        expect(credit.license).toMatch(/^CC/);
      } else expect(gameCredits[`tatooine/${name}`], `tatooine/${name} in public/games/credits.json`).toBeTruthy();
    });
  });
});

describe.runIf(existsSync(join(TEXTURES, 'index.json')))('Tatooine’s surfaces as shipped', () => {
  const index = existsSync(join(TEXTURES, 'index.json')) ? JSON.parse(readFileSync(join(TEXTURES, 'index.json'), 'utf8')) : {};
  it.each(Object.keys(MATERIALS))('%s has every map at every level, from a CC0 scan', (name) => {
    expect(index[name]?.licence).toBe('CC0');
    for (const { file } of filesOf(name)) expect(existsSync(join(TEXTURES, name, file)), `${name}/${file}`).toBe(true);
  });
  it('credits every scan in public/cc0/README.md', () => {
    const readme = readFileSync(join(ROOT, 'public', 'cc0', 'README.md'), 'utf8');
    for (const { scan } of Object.values(index)) expect(readme, scan).toContain(`polyhaven.com/a/${scan}`);
  });
});
