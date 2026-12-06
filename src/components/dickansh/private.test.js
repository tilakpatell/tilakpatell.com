/* global process */
// The owner's rule (docs/health/RULES.md, "Nothing private in the public
// repo"): the world's private names and in-jokes are carried in the sealed
// value's `names` (./names.js), never written in the public repo. This test
// reads every text file in this world, the pages, the credits, the docs and
// the scripts, splits them into words and fails on any word whose hash is one
// of the known private words. Only the hashes are kept here, so the words themselves are not.
// To add one: the first 16 hex digits of SHA-256 of the word, lower-cased
// and NFC-normalised.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const PRIVATE = new Set([
  '8de83d5fc0423fad',
  'beb2ed6ab284cb83',
  'f29128e5c5fb1bf0',
  'ef3eb3d1d223b5cf',
  '242c722f10bb8768',
  '39b572a4adc535f9',
  'c5e500465d72a931',
  '5e4244b9d98c01e9',
  'b78a828e5a8d7799',
  'fa94e2115f17c6f1',
  '1d46333fe6c58f3a',
]);

const ROOT = process.cwd();
// public/games holds the credits (credits.json names what each model is for)
const PLACES = ['src/components/dickansh', 'src/pages', 'public/games', 'docs', 'scripts'];
// docs/research holds other people's words (a wiki's list of planets among them)
const SKIP = new Set(['node_modules', '.git', 'research']);
const TEXT = /\.(m?js|jsx|cjs|ts|tsx|json|md|py|css|html|txt|ya?ml|sh)$/i;

export const hashOf = (word) => createHash('sha256').update(word.normalize('NFC').toLowerCase()).digest('hex').slice(0, 16);
export const wordsOf = (text) => text.normalize('NFC').match(/[\p{L}\p{M}]+/gu) ?? [];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) yield* files(path);
    else if (TEXT.test(name) && st.size < 4_000_000) yield path;
  }
}

describe('nothing private in the public repo', () => {
  it('knows a word by its hash, and splits text into words', () => {
    expect(PRIVATE.has(hashOf('Testname'))).toBe(false);
    expect(hashOf('TESTNAME')).toBe(hashOf('testname'));
    expect(wordsOf('King Testname’s cousin · కింగ్')).toEqual(['King', 'Testname', 's', 'cousin', 'కింగ్']);
  });

  it('finds none of the private words in the world, the pages, the credits, the docs or the scripts', () => {
    const found = [];
    for (const place of PLACES)
      for (const path of files(join(ROOT, place))) {
        const lines = readFileSync(path, 'utf8').split('\n');
        lines.forEach((line, i) => {
          if (wordsOf(line).some((w) => PRIVATE.has(hashOf(w)))) found.push(`${relative(ROOT, path)}:${i + 1}`);
        });
      }
    expect(found, `a private word is in the public repo at ${found.join(', ')}: move it into the sealed names (src/components/dickansh/names.js, the --names command of scripts/dickansh-seal.mjs; docs/health/RULES.md, "Nothing private in the public repo")`).toEqual([]);
  }, 60000);
});
