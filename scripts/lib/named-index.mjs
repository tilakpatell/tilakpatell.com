// The named worlds' index, as text, from the files of their folder (scripts/named-index.mjs writes it).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const NAMED_DIR = 'src/lib/land/flight/named';

/**
 * The world files of a folder: every .js but index.js and tests whose default export is a row, sorted. A world
 * prepared before it has a row (a named export, no default: named/coruscant.js) waits beside them, left out.
 */
export function worldFiles(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.js') && f !== 'index.js' && !f.endsWith('.test.js'))
    .filter((f) => /^export default /m.test(readFileSync(join(dir, f), 'utf8')))
    .sort();
}

const ident = (file) => `w_${file.slice(0, -3).replace(/[^a-z0-9]/gi, '_')}`;

/** index.js's text for a folder's world files. */
export function namedIndexText(dir) {
  const files = worldFiles(dir);
  return [
    '// Made by `node scripts/named-index.mjs` from the files beside it: never edited by hand (index.test.js holds it).',
    ...files.map((f) => `import ${ident(f)} from './${f}';`),
    '',
    `export const ROWS = Object.freeze([${files.map(ident).join(', ')}]);`,
    '',
  ].join('\n');
}
