// Seals the private part of the net centre's computer (its notes and its
// searches: src/components/dickansh/pcbox.js) with the secret world's
// password, into src/components/dickansh/sealedPc.json. The plain JSON
// stays out of the repo: keep it somewhere of your own.
//
//   node scripts/dickansh-seal-pc.mjs <pc.json> "<password>"
//
// The password must be the one that opens the world (it is checked against
// the sealed exhibits), since the computer opens this box with the same one.

import { readFile, writeFile } from 'node:fs/promises';
import { seal, unseal } from '../src/components/dickansh/seal.js';
import { extrasOf } from '../src/components/dickansh/pcbox.js';

const [from, password] = process.argv.slice(2);
if (!from || !password) {
  console.error('usage: node scripts/dickansh-seal-pc.mjs <pc.json> "<password>"');
  process.exit(1);
}
const here = (p) => new URL(`../src/components/dickansh/${p}`, import.meta.url);
const world = JSON.parse(await readFile(here('sealed.json'), 'utf8'));
if (!(await unseal(world, password))) {
  console.error('that password does not open the world: nothing sealed');
  process.exit(1);
}
const value = extrasOf(JSON.parse(await readFile(from, 'utf8')));
const box = await seal(value, password);
if (JSON.stringify(await unseal(box, password)) !== JSON.stringify(value)) throw new Error('the sealed box did not open again');
await writeFile(here('sealedPc.json'), `${JSON.stringify(box, null, 2)}\n`);
console.log(`sealed ${value.notes.length} notes and ${value.searches.length} searches, ${box.data.length} characters`);
