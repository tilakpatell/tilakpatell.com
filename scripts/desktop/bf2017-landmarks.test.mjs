import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REPO } from './lib.mjs';
import { BIG, MIN_DB, chipBytes, imageSize, keep, landmarks, mapsOf, readGlb, roles, toktxArgs } from './bf2017-landmarks.mjs';
import { ULTRA } from '../../src/components/galaxy/surface/catalog/ultra.js';

describe('the landmarks job', () => {
  it('reads an image’s size from its header: PNG, WebP (lossy, lossless, extended), JPEG', () => {
    const png = Buffer.alloc(32);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(8192, 16);
    png.writeUInt32BE(4096, 20);
    expect(imageSize(png)).toEqual({ width: 8192, height: 4096 });
    const x = Buffer.alloc(32);
    x.write('RIFF', 0, 'ascii');
    x.write('WEBPVP8X', 8, 'ascii');
    x.writeUIntLE(8191, 24, 3);
    x.writeUIntLE(8191, 27, 3);
    expect(imageSize(x)).toEqual({ width: 8192, height: 8192 });
    const l = Buffer.alloc(32);
    l.write('RIFF', 0, 'ascii');
    l.write('WEBPVP8L', 8, 'ascii');
    l.writeUInt32LE(4095 | (2047 << 14), 21);
    expect(imageSize(l)).toEqual({ width: 4096, height: 2048 });
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x08, 0x00, 0x10, 0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(imageSize(jpg)).toEqual({ width: 4096, height: 2048 });
    expect(imageSize(Buffer.from('nothing at all, not an image'))).toBe(null);
  });

  it('takes a map’s role from the slots that bind it: colour (sRGB) or data (linear)', () => {
    const json = {
      textures: [{ source: 0 }, { source: 1 }, { extensions: { EXT_texture_webp: { source: 2 } } }],
      materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } }, normalTexture: { index: 1 } }, { emissiveTexture: { index: 2 } }],
    };
    expect(Object.fromEntries(roles(json))).toEqual({ 0: 'colour', 1: 'data', 2: 'colour' });
  });

  it('asks toktx for UASTC at the map’s own size, never smaller', () => {
    expect(toktxArgs('m.png', 'o.ktx2', { role: 'colour' })).toEqual(['--t2', '--encode', 'uastc', '--uastc_quality', '4', '--zcmp', '18', '--genmipmap', '--assign_oetf', 'srgb', 'o.ktx2', 'm.png']);
    const data = toktxArgs('m.png', 'o.ktx2', { role: 'data', quality: 2, rdo: 1 });
    expect(data).toContain('linear');
    expect(data.slice(5, 7)).toEqual(['--uastc_rdo_l', '1']);
    expect(data).not.toContain('--resize');
  });

  it('keeps a landmark only at the dB and under the ultra cut’s bytes', () => {
    expect(keep({ worst: MIN_DB, bytes: ULTRA.bytes - 1 })).toBe(true);
    expect(keep({ worst: MIN_DB - 0.1, bytes: 1 })).toBe(false);
    expect(keep({ worst: 60, bytes: ULTRA.bytes })).toBe(false);
    expect(chipBytes(8192, 8192, 4)).toBe(357913941); // (341 MB as RGBA8 with mips)
    expect(chipBytes(8192, 8192, 1)).toBe(89478485); // (85 MB a byte a texel)
  });

  it('finds the repository’s landmarks and their maps over 4,096', () => {
    const all = landmarks(REPO);
    expect(all.length).toBe(17); // (#2813 adds Mos Eisley's arch, house, hut and tower at Ultra)
    const theed = all.find((l) => l.name === 'theed');
    expect(theed.big).toBeGreaterThan(0);
    const maps = mapsOf(readFileSync(`${REPO}/${theed.file}`));
    expect(maps.some((m) => Math.max(m.width, m.height) > BIG)).toBe(true);
    expect(readGlb(readFileSync(`${REPO}/${theed.file}`)).json.asset.version).toBe('2.0');
  });
});
