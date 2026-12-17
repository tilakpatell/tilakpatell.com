import { describe, expect, it } from 'vitest';
import { withRemote } from './remote.mjs';

const manifest = {
  rock: { metres: 2, cuts: { ultra: { file: 'rock.ultra.glb', bytes: 10 }, hq: { file: 'rock.hq.glb', bytes: 5 } } },
};
const index = { sand: { licence: 'CC0', files: [{ file: 'color.webp', px: 4096, bytes: 8 }, { file: 'color.2k.webp', px: 2048, bytes: 4 }] } };
const published = {
  'models/tatooine/rock.ultra.glb': { hash: 'aaaaaaaaaaaa', bytes: 10 },
  'textures/tatooine/sand/color.webp': { hash: 'bbbbbbbbbbbb', bytes: 8 },
};

describe('Tatooine’s files by their bucket address', () => {
  it('names each published file by its hashed address and leaves the committed cuts as they are', () => {
    const r = withRemote({ manifest, index, published, base: 'https://assets.example/' });
    expect(r.manifest.rock.cuts.ultra.url).toBe('https://assets.example/aaaaaaaaaaaa/models/tatooine/rock.ultra.glb');
    expect(r.manifest.rock.cuts.hq).toEqual({ file: 'rock.hq.glb', bytes: 5 });
    expect(r.index.sand.files[0].url).toBe('https://assets.example/bbbbbbbbbbbb/textures/tatooine/sand/color.webp');
    expect(r.index.sand.files[1].url).toBeUndefined();
    expect(r.named).toBe(2);
  });

  it('names nothing whose published size is not the manifest’s, and drops an old address', () => {
    const stale = { ...manifest, rock: { ...manifest.rock, cuts: { ultra: { file: 'rock.ultra.glb', bytes: 11, url: 'https://old/x' } } } };
    const r = withRemote({ manifest: stale, index: {}, published, base: 'https://assets.example' });
    expect(r.manifest.rock.cuts.ultra.url).toBeUndefined();
    expect(r.named).toBe(0);
  });
});
