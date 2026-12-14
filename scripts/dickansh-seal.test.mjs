import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { addPhotos, readFolder } from './dickansh-seal.mjs';
import { boxKey, seal, unseal, unsealBytes } from '../src/components/dickansh/seal.js';

// Made-up pictures only: a flat colour with a number on it, drawn here. The
// box is sealed with few iterations so the test is quick; the real one's are
// kept from it as the script keeps them.
const PASS = 'made up pass';
const dirs = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'dk-seal-'));
  dirs.push(d);
  return d;
};
const picture = (n, w, h, colour) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${colour}"/><text x="50%" y="55%" font-size="${Math.round(h / 3)}" text-anchor="middle" fill="#fff">${n}</text></svg>`))
    .jpeg()
    .withExif({ IFD0: { Make: 'MadeUpCam', ImageDescription: 'a made-up place' } })
    .toBuffer();

async function world({ photos = [] } = {}) {
  const root = temp();
  const sealed = join(root, 'sealed.json');
  const out = join(root, 'out');
  mkdirSync(out);
  const value = { museum: 'A made-up museum', exhibits: [{ id: 'a' }], photos, names: { king: 'King Madeup' } };
  const box = await seal(value, PASS, { salt: Buffer.from('0123456789abcdef').toString('base64'), iter: 1000 });
  writeFileSync(sealed, JSON.stringify(box));
  return { sealed, out };
}

describe('dickansh-seal --photos', () => {
  it('adds the folder’s photos under the same key, keeping what was sealed', async () => {
    const { sealed, out } = await world();
    const folder = temp();
    writeFileSync(join(folder, 'one.jpg'), await picture(1, 1200, 800, '#c33'));
    writeFileSync(join(folder, 'two.jpg'), await picture(2, 600, 900, '#36c'));
    writeFileSync(join(folder, 'three.jpg'), await picture(3, 900, 600, '#3a3'));
    writeFileSync(join(folder, 'notes.txt'), 'not a picture');
    writeFileSync(
      join(folder, 'captions.json'),
      JSON.stringify({ 'two.jpg': { caption: 'Made-up two', use: ['portrait', 'wall'], focus: [0.5, 0.3] }, 'three.jpg': { caption: 'With someone', crop: [0, 0, 0.5, 1], focus: [0.25, 0.5] }, 'one.jpg': { leave: true } }),
    );
    const before = JSON.parse(readFileSync(sealed, 'utf8'));
    const r = await addPhotos({ folder, password: PASS, sealed, out, sharp });
    expect(r).toEqual({ added: 2, again: 0, left: 1, total: 2 });
    const box = JSON.parse(readFileSync(sealed, 'utf8'));
    expect(box.salt).toBe(before.salt);
    const value = await unseal(box, PASS);
    expect(value.names).toEqual({ king: 'King Madeup' });
    expect(value.exhibits).toEqual([{ id: 'a' }]);
    expect(value.photos.map((p) => p.src)).toEqual(['/dickansh/sealed/01.bin', '/dickansh/sealed/02.bin']);
    expect(value.photos[0]).toMatchObject({ caption: 'Made-up two', use: ['portrait', 'wall'], focus: [0.5, 0.3], w: 600, h: 900 });
    // cropped to the left half: the focus read again in it, the picture half as wide
    expect(value.photos[1]).toMatchObject({ caption: 'With someone', use: ['wall'], focus: [0.5, 0.5], w: 450, h: 600 });
    const key = await boxKey(box, PASS);
    for (const f of ['01.bin', '02.bin']) {
      const plain = await unsealBytes(readFileSync(join(out, f)), key);
      expect(plain).not.toBeNull();
      const meta = await sharp(Buffer.from(plain)).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();
      expect(Buffer.from(plain).includes('MadeUpCam')).toBe(false);
    }
  });

  it('adds after the photos already there, never the same photo twice', async () => {
    const { sealed, out } = await world();
    const folder = temp();
    writeFileSync(join(folder, 'a.jpg'), await picture(1, 400, 400, '#933'));
    await addPhotos({ folder, password: PASS, sealed, out, sharp });
    writeFileSync(join(folder, 'b.png'), await sharp(await picture(2, 500, 300, '#393')).png().toBuffer());
    const r = await addPhotos({ folder, password: PASS, sealed, out, sharp });
    expect(r).toEqual({ added: 1, again: 1, left: 0, total: 2 });
    const value = await unseal(JSON.parse(readFileSync(sealed, 'utf8')), PASS);
    expect(value.photos.map((p) => p.src.split('/').pop())).toEqual(['01.bin', '02.bin']);
    expect(readdirSync(out).sort()).toEqual(['01.bin', '02.bin']);
    // the first still opens under the box as it is now
    expect(await unsealBytes(readFileSync(join(out, '01.bin')), await boxKey(JSON.parse(readFileSync(sealed, 'utf8')), PASS))).not.toBeNull();
  });

  it('refuses a wrong password and a malformed entry, saying neither a name nor a caption', async () => {
    const { sealed, out } = await world();
    const folder = temp();
    writeFileSync(join(folder, 'private-name.jpg'), await picture(1, 300, 300, '#333'));
    await expect(addPhotos({ folder, password: 'wrong', sealed, out, sharp })).rejects.toThrow(/does not open/);
    writeFileSync(join(folder, 'captions.json'), JSON.stringify({ 'private-name.jpg': { caption: 'Secret words', use: ['beach'] } }));
    const err = await addPhotos({ folder, password: PASS, sealed, out, sharp }).catch((e) => e.message);
    expect(err).toMatch(/photo 1 in order: `use`/);
    expect(err).not.toMatch(/private-name|Secret/);
  });

  it('reads the folder in captions.json’s order, then by name', async () => {
    const folder = temp();
    for (const f of ['c.jpg', 'a.jpg', 'b.jpg']) writeFileSync(join(folder, f), 'x');
    writeFileSync(join(folder, 'captions.json'), JSON.stringify({ 'b.jpg': 'Bee', 'gone.jpg': 'not there' }));
    const { photos } = await readFolder(folder);
    expect(photos.map((p) => basename(p.path))).toEqual(['b.jpg', 'a.jpg', 'c.jpg']);
    expect(photos[0].caption).toBe('Bee');
  });
});
