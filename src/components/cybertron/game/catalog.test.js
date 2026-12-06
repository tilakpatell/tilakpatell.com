import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELS, fileFor } from './catalog';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const onDisk = (url) => join(ROOT, 'public', url);

describe('Cybertron’s catalogue of models', () => {
  it('has every model’s file, and its lighter cut beside it', () => {
    for (const [kind, m] of Object.entries(MODELS)) {
      expect(existsSync(onDisk(m.file)), m.file).toBe(true);
      expect(m.file).toBe(`/models/cybertron/${kind}.glb`);
      if (m.also) continue;
      const lo = fileFor(kind, 'low');
      expect(lo).toBe(`/models/cybertron/${kind}.lo.glb`);
      expect(existsSync(onDisk(lo)), lo).toBe(true);
      // (never heavier than the model it stands in for)
      expect(statSync(onDisk(lo)).size, lo).toBeLessThanOrEqual(statSync(onDisk(m.file)).size);
    }
  });

  it('gives the model itself to a computer with a graphics chip, the lighter cut to anything less', () => {
    expect(fileFor('optimus-wfc', 'high')).toBe('/models/cybertron/optimus-wfc.glb');
    expect(fileFor('optimus-wfc')).toBe('/models/cybertron/optimus-wfc.glb');
    expect(fileFor('optimus-wfc', 'mid')).toBe('/models/cybertron/optimus-wfc.lo.glb');
    expect(fileFor('optimus-wfc', 'low')).toBe('/models/cybertron/optimus-wfc.lo.glb');
    expect(fileFor('nobody', 'low')).toBe(null);
  });

  it('leaves the universe map’s two as they are: the map loads them itself', () => {
    for (const kind of ['optimus-orbit', 'megatron-orbit']) expect(fileFor(kind, 'low')).toBe(MODELS[kind].file);
  });

  it('keeps every map at 2K or under, and a far landmark’s at 512', () => {
    for (const [kind, m] of Object.entries(MODELS)) {
      expect(m.tex, kind).toBeLessThanOrEqual(2048);
      if (m.role === 'landmark' && m.metres > 100) expect(m.tex, kind).toBeLessThanOrEqual(512);
    }
  });

  it('holds the whole cast to its download: 28 MB of models, 17 MB of lighter cuts', () => {
    let full = 0;
    let lo = 0;
    for (const [kind, m] of Object.entries(MODELS)) {
      full += statSync(onDisk(m.file)).size;
      if (!m.also) lo += statSync(onDisk(fileFor(kind, 'low'))).size;
    }
    expect(full).toBeLessThan(28 * 1048576);
    expect(lo).toBeLessThan(17 * 1048576);
  });
});
