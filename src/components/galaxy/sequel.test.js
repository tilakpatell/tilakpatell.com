/* global process */
// The owner's rule: nothing of the sequel trilogy, no figure, place or name,
// anywhere the site shows. This reads every text file the site is built from
// and serves (src/, public/) and fails on any of sequel.js's names. Left out:
// the tests (they hold the lists of what is banned), and the 2017 game's own
// data and asset paths (src/data/bf2017/, src/lib/bf2017/, any bf2017/ under
// public/, src/data/galaxyAssets.json's file names), which its own filters
// keep off the screen (lib/bf2017/strings.js).
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SEQUEL_NAMES, SEQUEL_PLACES, sequelIn } from './sequel';

const ROOT = process.cwd();
const PLACES = ['src', 'public'];
const SKIP_DIRS = new Set(['node_modules', '.git', 'bf2017']);
const SKIP_FILES = new Set(['src/components/galaxy/sequel.js', 'src/data/galaxyAssets.json']);
const TEXT = /\.(m?js|jsx|cjs|ts|tsx|json|md|html|txt|css|svg|ya?ml)$/i;
const BIG = 40 * 1024 * 1024;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    const s = statSync(path);
    if (s.isDirectory()) yield* files(path);
    else if (TEXT.test(name) && !/\.test\.m?js$/.test(name) && s.size < BIG) yield path;
  }
}

describe('the sequel trilogy’s names', () => {
  it('are matched whole and as written, and nothing else is', () => {
    for (const name of [...SEQUEL_PLACES, ...SEQUEL_NAMES]) expect(sequelIn(`we flew to ${name}, then home`), name).toBe(name);
    // (a place as an id spells it, too: what lane 0 took out of the trade table)
    expect(sequelIn("ordmantell: 'frontier', jakku: 'frontier',")).toBe('jakku');
    expect(sequelIn("routeBetween('ahchto', 'hoth')")).toBe('ahchto');
    expect(sequelIn('His first order: arrest Rick')).toBe(null);
    expect(sequelIn('Supremacy on Felucia, Admiral Raddus at Scarif, Tatooine, Ilum')).toBe(null);
    expect(sequelIn('a Jakkurian')).toBe(null);
    expect(sequelIn(null)).toBe(null);
  });

  it('are nowhere the site is built from or serves', () => {
    const found = [];
    for (const top of PLACES) {
      for (const path of files(join(ROOT, top))) {
        const rel = relative(ROOT, path).split('\\').join('/');
        if (SKIP_FILES.has(rel)) continue;
        const text = readFileSync(path, 'utf8');
        const m = sequelIn(text);
        if (m) found.push(`${rel}: ${m}`);
      }
    }
    expect(found).toEqual([]);
  }, 120_000);
});
