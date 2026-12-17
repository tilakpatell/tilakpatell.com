import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { namedIndexText, worldFiles } from '../../../../../scripts/lib/named-index.mjs';
import { ROWS } from './index.js';

const dir = fileURLToPath(new URL('./', import.meta.url));

describe('the named worlds’ index', () => {
  it('is the one scripts/named-index.mjs makes from the folder (run it when a world is added)', () => {
    expect(readFileSync(new URL('./index.js', import.meta.url), 'utf8')).toBe(namedIndexText(dir));
  });
  it('holds a row a file, each file named by its row’s id', () => {
    expect(ROWS.map((r) => `${r.id}.js`)).toEqual(worldFiles(dir));
  });
});
